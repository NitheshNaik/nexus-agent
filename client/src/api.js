// Same-origin in production. In development CRA proxies /api to the local server (see "proxy" in package.json).
async function readError(res, fallback) {
  const data = await res.json().catch(() => null);
  const error = new Error(data?.error || (res.status === 413 ? 'That upload is too large.' : fallback));
  error.limits = data?.limits;
  return error;
}

/** How many runs are left, or null if the server cannot say. */
export async function fetchLimits() {
  try {
    const res = await fetch('/api/run', { cache: 'no-store' });
    const data = res.ok ? await res.json() : null;
    return typeof data?.remaining === 'number' ? data : null;
  } catch {
    return null;
  }
}

export async function uploadResume(file) {
  const res = await fetch(`/api/upload?filename=${encodeURIComponent(file.name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) throw await readError(res, 'Upload failed. Check your connection and try again.');
  return res.json();
}

/** Start a run and call `onEvent` for each server event. Resolves with the final result. */
export async function runPipeline(payload, { signal, onEvent }) {
  const res = await fetch('/api/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) throw await readError(res, 'Could not start the agents. Please try again.');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Error('The connection ended before the resume was finished. Please try again.');
    buffer += decoder.decode(value, { stream: true });
    const messages = buffer.split('\n\n');
    buffer = messages.pop();
    for (const message of messages) {
      if (message.startsWith('data: ')) {
        const event = JSON.parse(message.slice(6));
        if (event.type === 'result') return event.data;
        if (event.type === 'error') throw new Error(event.text);
        onEvent(event);
      }
    }
  }
}
