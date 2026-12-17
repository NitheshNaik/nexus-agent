const test = require('node:test');
const assert = require('node:assert/strict');
const { runPipeline, hasTerm } = require('../lib/pipeline');
const { chunkResume, retrieve } = require('../lib/retrieval');
const { validateJobUrl } = require('../lib/scrape');
const { parseResume } = require('../lib/parseResume');
const { getLimits, takeRun } = require('../lib/rateLimit');
const { isBlocked, quotaWaitMs, recordQuotaError } = require('../lib/quota');

const RESUME = 'Ada Example. Python developer who built data tools. '.repeat(5);
const JOB = {
  isJobPosting: true,
  title: 'Dev',
  company: 'Acme',
  mission: 'm',
  requirements: ['Python'],
  keywords: ['Python', 'Go'],
};

/** A fake model: routes on the system prompt and returns the queued reviews in order. */
function fakeLlm(reviews, job = JOB) {
  const prompts = [];
  let drafts = 0;
  return {
    prompts,
    async generate({ system, prompt }) {
      prompts.push(prompt);
      if (system.includes('analyze job')) return job;
      if (system.includes('match a candidate')) return { matches: [{ title: 't', evidence: 'e', reason: 'r' }] };
      if (system.includes('resume writer')) {
        drafts += 1;
        return `\`\`\`markdown\n# Draft ${drafts} Python\n\`\`\``;
      }
      if (system.includes('reviewer')) return reviews.shift();
      return 'Hi, hello.';
    },
  };
}

const review = (score, unsupportedClaims = []) => ({ score, fit: 50, feedback: 'tighten it', unsupportedClaims, gaps: ['Go'] });

async function run(llm, input = { resume: RESUME, jobText: 'job' }, options = {}) {
  const events = [];
  const data = await runPipeline(input, {
    emit: (e) => events.push(e),
    signal: new AbortController().signal,
    deadline: Date.now() + 280_000,
    llm,
    search: async () => ({ passages: ['p'], total: 1, method: 'all' }),
    ...options,
  });
  return { data, events };
}

test('a good first draft goes straight to the ghostwriter', async () => {
  const { data, events } = await run(fakeLlm([review(92)]));
  assert.equal(data.attempts, 1);
  assert.equal(data.fit, 50);
  assert.deepEqual(data.gaps, ['Go']);
  assert.equal(data.resume, '# Draft 1 Python');
  assert.deepEqual(data.keywords, [
    { term: 'Python', found: true },
    { term: 'Go', found: false },
  ]);
  assert.deepEqual(
    events.filter((e) => e.status === 'done').map((e) => e.stage),
    ['scout', 'matchmaker', 'tailor', 'critic', 'ghostwriter'],
  );
});

test('unsupported claims force a rewrite that receives the feedback', async () => {
  const llm = fakeLlm([review(99, ['Invented a PhD']), review(90)]);
  const { data } = await run(llm);
  assert.equal(data.attempts, 2);
  assert.equal(data.resume, '# Draft 2 Python');
  assert.ok(llm.prompts.some((p) => p.includes('Invented a PhD') && p.includes('tighten it')));
});

test('stops after three attempts and keeps the best draft', async () => {
  const { data } = await run(fakeLlm([review(70), review(80), review(60)]));
  assert.equal(data.attempts, 3);
  assert.equal(data.score, 80);
  assert.equal(data.resume, '# Draft 2 Python');
});

test('does not start a rewrite when time is short', async () => {
  const { data } = await run(fakeLlm([review(50)]), undefined, { deadline: Date.now() + 10_000 });
  assert.equal(data.attempts, 1);
});

test('rejects pages that are not a job posting', async () => {
  const llm = fakeLlm([], { ...JOB, isJobPosting: false });
  await assert.rejects(run(llm, { resume: RESUME, jobUrl: 'https://example.com/' }, { scrape: async () => 'login' }), {
    name: 'UserError',
    message: /No job posting was found/,
  });
});

test('hasTerm matches whole technical terms', () => {
  assert.ok(hasTerm('Built with C++, Node.js and .NET.', 'c++'));
  assert.ok(hasTerm('Built with C++, Node.js and .NET.', '.NET'));
  assert.ok(!hasTerm('JavaScript', 'Java'));
  assert.ok(!hasTerm('C++', 'C'));
});

test('chunking keeps all text and respects the size limit', () => {
  const source = `${'x'.repeat(1000)}\n\nShort block\n\n${'a line here\n'.repeat(60)}`;
  const chunks = chunkResume(source);
  const squash = (s) => s.replace(/\s/g, '');
  assert.ok(chunks.every((c) => c.length <= 360));
  assert.equal(squash(chunks.join('')), squash(source));
});

test('retrieval falls back to keywords when embeddings fail', async () => {
  const resume = ['alpha', 'kubernetes cluster', 'beta'].map((w) => `${w} `.padEnd(300, 'z')).join('\n\n');
  const embedder = async () => {
    throw new Error('quota');
  };
  const result = await retrieve(resume, ['kubernetes'], 1, { embedder });
  assert.equal(result.method, 'keywords');
  assert.match(result.passages[0], /kubernetes/);
});

test('job links must be public http(s) URLs', () => {
  assert.equal(validateJobUrl(' https://a.co/x '), 'https://a.co/x');
  for (const bad of ['nope', 'ftp://a.co', 'javascript:alert(1)', 'http://localhost:3000']) {
    assert.throws(() => validateJobUrl(bad), { name: 'UserError' });
  }
});

test('resume parsing validates type, size and content', async () => {
  assert.match((await parseResume(Buffer.from(RESUME), 'cv.txt')).text, /Ada Example/);
  await assert.rejects(parseResume(Buffer.from(RESUME), 'cv.exe'), /Unsupported/);
  await assert.rejects(parseResume(Buffer.from('hi'), 'cv.md'), /Very little text/);
  await assert.rejects(parseResume(Buffer.from('not a pdf'), 'cv.pdf'), /Could not read/);
  await assert.rejects(parseResume(Buffer.alloc(5 * 1024 * 1024), 'cv.pdf'), /4 MB/);
});

const MINUTE = 60_000;
const fakeRes = () => ({
  headers: {},
  setHeader(name, value) {
    this.headers[name] = value;
  },
});
const visitor = (ip, cookie) => ({ headers: cookie ? { cookie } : {}, socket: { remoteAddress: ip } });

test('limits count down, block at zero, and reset ten minutes after the first run', () => {
  const req = visitor('9.9.9.1');
  assert.deepEqual(getLimits(req, 1000), { limit: 6, remaining: 6, resetInMs: 0 });
  for (let i = 1; i <= 6; i += 1) {
    const { allowed, limits } = takeRun(req, fakeRes(), 1000 + i * MINUTE);
    assert.ok(allowed);
    assert.equal(limits.remaining, 6 - i);
  }
  const blocked = takeRun(req, fakeRes(), 1000 + 7 * MINUTE);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.limits.resetInMs, 4 * MINUTE);
  assert.equal(getLimits(req, 1000 + 11 * MINUTE).remaining, 6);
  assert.ok(takeRun(req, fakeRes(), 1000 + 11 * MINUTE).allowed);
});

test('the signed cookie carries the count to another server instance, and forgeries are ignored', () => {
  const res = fakeRes();
  takeRun(visitor('9.9.9.2'), res, 5000);
  takeRun(visitor('9.9.9.2'), res, 5000);
  const cookie = res.headers['Set-Cookie'].split(';')[0];
  assert.equal(getLimits(visitor('9.9.9.3', `other=1; ${cookie}`), 6000).remaining, 4);
  assert.equal(getLimits(visitor('9.9.9.3', cookie.replace('.2.', '.0.')), 6000).remaining, 6);
});

test('AI quota waits use the retry delay, or midnight Pacific for daily limits', () => {
  const now = Date.UTC(2026, 11, 17, 20, 0, 0); // noon in Los Angeles
  recordQuotaError('a', [{ retryDelay: '30.5s' }], now);
  recordQuotaError('b', [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }, { retryDelay: '5s' }], now);
  assert.equal(quotaWaitMs(['a'], now), 30_500);
  assert.equal(quotaWaitMs(['b'], now), 12 * 60 * MINUTE);
  assert.equal(quotaWaitMs(['a', 'b'], now), 30_500);
  assert.equal(quotaWaitMs(['a', 'unused'], now), 0);
  assert.ok(isBlocked('b', now + MINUTE) && !isBlocked('a', now + MINUTE));
});
