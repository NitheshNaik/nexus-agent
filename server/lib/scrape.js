const { UserError } = require('./errors');

const PASTE_HINT = 'Paste the job description text instead.';

function validateJobUrl(value) {
  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    throw new UserError('That does not look like a valid link. It should start with https://');
  }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || url.href.length > 2000) {
    throw new UserError('Please enter a public job posting link that starts with https://');
  }
  return url.href;
}

/** Fetch a job posting as Markdown. Firecrawl does the fetching, so this server never requests user URLs itself. */
async function scrapeJob(url, { signal } = {}) {
  const key = (process.env.FIRECRAWL_API_KEY || '').trim();
  if (!key) throw new UserError(`Reading job links is not set up on this server. ${PASTE_HINT}`, 503);

  const timeout = AbortSignal.timeout(60_000);
  let res;
  let data;
  try {
    res = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ url, formats: ['markdown'], onlyMainContent: true, timeout: 45_000 }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    data = await res.json().catch(() => ({}));
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    console.error('Firecrawl request failed:', err.message);
    throw new UserError(`The job page took too long to load. ${PASTE_HINT}`, 502);
  }

  const markdown = data?.data?.markdown?.trim();
  const pageStatus = data?.data?.metadata?.statusCode;
  if (pageStatus >= 400) {
    throw new UserError(`That job page returned an error (HTTP ${pageStatus}). It may have been removed. ${PASTE_HINT}`, 502);
  }
  if (!res.ok || !data.success || !markdown) {
    console.error('Firecrawl error:', res.status, data?.error);
    throw new UserError(`Could not read that job page. Some sites block automated access. ${PASTE_HINT}`, 502);
  }
  return markdown;
}

module.exports = { scrapeJob, validateJobUrl };
