const { runPipeline } = require('../server/lib/pipeline');
const { validateJobUrl } = require('../server/lib/scrape');
const { getLimits, takeRun } = require('../server/lib/rateLimit');
const { modelChain } = require('../server/lib/gemini');
const { quotaWaitMs } = require('../server/lib/quota');
const { UserError } = require('../server/lib/errors');
const { MAX_RESUME_CHARS, MIN_RESUME_CHARS } = require('../server/lib/parseResume');

const TIME_LIMIT_MS = 280_000; // just under Vercel's 300 s cap, so the visitor gets a real message
const MAX_JOB_TEXT = 30_000;

function readInput(req) {
  let body;
  try {
    body = req.body; // Vercel parses lazily and throws here on malformed JSON
  } catch {
    throw new UserError('The request was not valid JSON.');
  }
  const resume = typeof body?.resume === 'string' ? body.resume.trim() : '';
  const jobText = typeof body?.jobText === 'string' ? body.jobText.trim() : '';
  if (resume.length < MIN_RESUME_CHARS) throw new UserError('Please add your resume first.');
  if (resume.length > MAX_RESUME_CHARS) throw new UserError('That resume is too long.', 413);
  if (jobText) {
    if (jobText.length < 100) throw new UserError('That job description is too short. Please paste the full posting.');
    if (jobText.length > MAX_JOB_TEXT) throw new UserError('That job description is too long.', 413);
    return { resume, jobText };
  }
  if (!body?.jobUrl) throw new UserError('Please add a job link or paste the job description.');
  return { resume, jobUrl: validateJobUrl(body.jobUrl) };
}

const withAi = (limits) => ({ ...limits, aiRetryInMs: quotaWaitMs(modelChain()) });

// GET /api/run -> { limit, remaining, resetInMs, aiRetryInMs }. It shares this file so it can see the same counters.
// POST /api/run { resume, jobUrl | jobText } -> text/event-stream of limits, stage, log, result and error events.
module.exports = async function run(req, res) {
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(withAi(getLimits(req)));
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Use GET or POST.' });
  }

  let input;
  let limits;
  try {
    input = readInput(req);
    // A run that cannot succeed should not use up one of the visitor's runs.
    if (quotaWaitMs(modelChain()) > 60_000) throw new UserError('The AI service has reached its usage limit for now.', 429);
    const run = takeRun(req, res);
    limits = run.limits;
    if (!run.allowed) throw new UserError('You have used all your runs for now.', 429);
  } catch (err) {
    if (err instanceof UserError) return res.status(err.status).json({ error: err.message, limits: withAi(limits || getLimits(req)) });
    throw err;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform'); // no-transform stops proxies from buffering to compress
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const cancel = new AbortController();
  const timeout = AbortSignal.timeout(TIME_LIMIT_MS);
  res.on('close', () => cancel.abort(new Error('Client disconnected')));

  const write = (chunk) => {
    if (!res.writableEnded && !res.destroyed) res.write(chunk);
  };
  const emit = (event) => write(`data: ${JSON.stringify(event)}\n\n`);
  const heartbeat = setInterval(() => write(': ping\n\n'), 15_000);

  emit({ type: 'limits', data: withAi(limits) });
  try {
    const data = await runPipeline(input, {
      emit,
      signal: AbortSignal.any([cancel.signal, timeout]),
      deadline: Date.now() + TIME_LIMIT_MS,
    });
    emit({ type: 'result', data });
  } catch (err) {
    if (!cancel.signal.aborted) {
      const known = err instanceof UserError;
      if (!known) console.error('Pipeline failed:', err);
      const fallback = timeout.aborted
        ? 'The AI service was too slow this time. Please try again.'
        : 'Something went wrong. Please try again.';
      emit({ type: 'limits', data: withAi(getLimits(req)) });
      emit({ type: 'error', text: known ? err.message : fallback });
    }
  } finally {
    clearInterval(heartbeat);
    if (!res.writableEnded) res.end();
  }
};
