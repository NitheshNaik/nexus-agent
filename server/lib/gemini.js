const { UserError } = require('./errors');
const { isBlocked, quotaWaitMs, recordQuotaError } = require('./quota');

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Tried in order. Google retires model names regularly, so one 404 must not take the app down.
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest'];
const EMBED_MODEL = 'gemini-embedding-001';

const CALL_TIMEOUT_MS = 45_000;
const RETRY_DELAY_MS = 8_000;
const MAX_QUOTA_WAIT_MS = 45_000; // wait out a per-minute quota, but not a daily one

function modelChain() {
  const preferred = (process.env.GEMINI_MODEL || '').trim();
  return [...new Set([preferred, ...DEFAULT_MODELS].filter(Boolean))];
}

function apiKey() {
  const key = (process.env.GOOGLE_API_KEY || '').trim();
  if (!key) throw new UserError('The server is missing GOOGLE_API_KEY. Add it to the environment and redeploy.', 503);
  return key;
}

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

async function post(path, body, signal) {
  const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey() },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error?.message || `Gemini returned HTTP ${res.status}`);
    err.status = res.status;
    err.details = data.error?.details;
    throw err;
  }
  return data;
}

function readText(data) {
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .filter((p) => !p.thought)
    .map((p) => p.text || '')
    .join('')
    .trim();
  if (!text) {
    throw new Error(`Empty response (${candidate?.finishReason || data.promptFeedback?.blockReason || 'unknown reason'})`);
  }
  if (candidate.finishReason === 'MAX_TOKENS') throw new Error('Response was cut off');
  return text;
}

/**
 * Generate text, or a parsed object when `schema` is given.
 * Falls through the model chain, then waits and tries the chain once more.
 */
async function generate({ system, prompt, schema, temperature = 0.3 }, { signal, onNotice } = {}) {
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature,
      maxOutputTokens: 8192,
      ...(schema && { responseMimeType: 'application/json', responseSchema: schema }),
    },
  };

  let lastError;
  for (let round = 0; round < 2; round += 1) {
    const quotaWait = quotaWaitMs(modelChain());
    if (quotaWait > MAX_QUOTA_WAIT_MS) break;
    if (round > 0 || quotaWait > 0) {
      const wait = Math.max(round > 0 ? RETRY_DELAY_MS : 0, quotaWait + 500);
      onNotice?.(`All models are busy. Retrying in ${Math.ceil(wait / 1000)} seconds`);
      await sleep(wait, signal);
    }
    for (const model of modelChain()) {
      if (isBlocked(model)) continue;
      try {
        const text = readText(await post(`${model}:generateContent`, body, signal));
        return schema ? JSON.parse(text) : text;
      } catch (err) {
        if (signal?.aborted) throw signal.reason;
        if (err instanceof UserError) throw err;
        if (err.status === 401 || err.status === 403 || /api key/i.test(err.message)) {
          console.error('Gemini auth error:', err.message);
          throw new UserError('Gemini rejected the server API key. Check GOOGLE_API_KEY.', 503);
        }
        if (err.status === 429) recordQuotaError(model, err.details);
        console.error(`Gemini ${model} failed:`, err.status || err.name, err.message);
        onNotice?.(`${model} is unavailable (${err.status || err.name}). Trying another model`);
        lastError = err;
      }
    }
  }
  if (quotaWaitMs(modelChain()) > 0 || lastError?.status === 429) {
    throw new UserError('The AI service has reached its usage limit for now.', 429);
  }
  throw new UserError('Gemini is not responding right now. Please try again shortly.', 502);
}

async function embed(texts, taskType, { signal } = {}) {
  const data = await post(
    `${EMBED_MODEL}:batchEmbedContents`,
    {
      requests: texts.map((text) => ({
        model: `models/${EMBED_MODEL}`,
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: 768,
      })),
    },
    signal,
  );
  return data.embeddings.map((e) => e.values);
}

module.exports = { generate, embed, modelChain };
