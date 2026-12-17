const { embed } = require('./gemini');

const MAX_CHUNK = 350;
const MAX_CHUNKS = 100; // also the Gemini batch embedding limit

/** Split a resume into passages, keeping blank-line blocks and bullets intact where possible. */
function chunkResume(text) {
  const chunks = [];
  let current = '';
  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };

  for (const block of text.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    if (current.length + block.length > MAX_CHUNK) flush();
    if (block.length <= MAX_CHUNK) {
      current += `${block}\n\n`;
      continue;
    }
    for (const line of block.split('\n')) {
      // A single very long line (common in PDF text) is hard-split.
      for (let i = 0; i < line.length; i += MAX_CHUNK) {
        const piece = line.slice(i, i + MAX_CHUNK);
        if (current.length + piece.length > MAX_CHUNK) flush();
        current += `${piece}\n`;
      }
    }
    flush();
  }
  flush();
  return chunks.slice(0, MAX_CHUNKS);
}

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

const words = (s) => new Set(s.toLowerCase().match(/[a-z0-9+#.]{2,}/g) || []);

function keywordScore(chunk, query) {
  const have = words(chunk);
  const want = [...words(query)];
  return want.filter((w) => have.has(w)).length / (want.length || 1);
}

/** Return the `k` passages that best cover the queries. Uses embeddings, or keywords if those fail. */
async function retrieve(resume, queries, k, { signal, embedder = embed } = {}) {
  const chunks = chunkResume(resume);
  if (chunks.length <= k) return { passages: chunks, total: chunks.length, method: 'all' };

  let method = 'embeddings';
  let score;
  try {
    const [docs, qs] = await Promise.all([
      embedder(chunks, 'RETRIEVAL_DOCUMENT', { signal }),
      embedder(queries, 'RETRIEVAL_QUERY', { signal }),
    ]);
    score = (i, q) => cosine(docs[i], qs[q]);
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    console.error('Embedding failed, using keyword search:', err.message);
    method = 'keywords';
    score = (i, q) => keywordScore(chunks[i], queries[q]);
  }

  // Take turns between queries so one dominant requirement cannot fill every slot.
  const rankings = queries.map((_, q) =>
    chunks
      .map((_c, i) => ({ i, value: score(i, q) }))
      .sort((a, b) => b.value - a.value)
      .map(({ i }) => i),
  );
  const picked = new Set();
  for (let rank = 0; rank < chunks.length && picked.size < k; rank += 1) {
    for (const ranking of rankings) {
      if (picked.size < k) picked.add(ranking[rank]);
    }
  }
  const passages = [...picked].sort((a, b) => a - b).map((i) => chunks[i]);
  return { passages, total: chunks.length, method };
}

module.exports = { chunkResume, retrieve };
