const crypto = require('crypto');

// Each visitor gets a number of runs per window, and the window starts with their first run.
// Serverless instances do not share memory, so the count also travels in a signed cookie. That keeps the number
// a visitor sees correct. Someone could clear the cookie, so this slows abuse down rather than preventing it.
const WINDOW_MS = 10 * 60 * 1000;
const COOKIE = 'nexus_runs';
const windows = new Map(); // ip -> { start, count }

const maxRuns = () => Math.max(1, Math.floor(Number(process.env.RUNS_PER_10_MIN)) || 6);

function clientIp(req) {
  // Vercel overwrites this header at its edge. Elsewhere a client could forge it, so it is ignored.
  const forwarded = process.env.VERCEL ? req.headers['x-forwarded-for'] : null;
  return String(forwarded || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
}

const sign = (value) =>
  crypto
    .createHmac('sha256', `nexus-runs:${process.env.GOOGLE_API_KEY || ''}`)
    .update(value)
    .digest('base64url')
    .slice(0, 24);

function readCookie(req) {
  const match = String(req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{1,15})\\.(\\d{1,6})\\.([\\w-]{24})(?:;|$)`));
  if (!match) return null;
  const [, start, count, signature] = match;
  const valid = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(`${start}.${count}`)));
  return valid ? { start: Number(start), count: Number(count) } : null;
}

/** The visitor's open window, or null. When memory and cookie disagree, the one with more runs wins. */
function currentWindow(req, now) {
  const open = [windows.get(clientIp(req)), readCookie(req)].filter((w) => w && w.start <= now && now - w.start < WINDOW_MS);
  return open.sort((a, b) => b.count - a.count || a.start - b.start)[0] || null;
}

const describe = (window, now) => ({
  limit: maxRuns(),
  remaining: Math.max(0, maxRuns() - (window?.count || 0)),
  resetInMs: window ? window.start + WINDOW_MS - now : 0,
});

/** { limit, remaining, resetInMs } without using up a run. Durations avoid trusting the visitor's clock. */
function getLimits(req, now = Date.now()) {
  return describe(currentWindow(req, now), now);
}

/** Use one run. Returns { allowed, limits } and sets the cookie when the run is allowed. */
function takeRun(req, res, now = Date.now()) {
  for (const [ip, window] of windows) {
    if (now - window.start >= WINDOW_MS) windows.delete(ip);
  }
  const window = currentWindow(req, now);
  if (window && window.count >= maxRuns()) return { allowed: false, limits: describe(window, now) };

  const next = { start: window?.start ?? now, count: (window?.count || 0) + 1 };
  windows.set(clientIp(req), next);
  const value = `${next.start}.${next.count}`;
  const maxAge = Math.ceil((next.start + WINDOW_MS - now) / 1000);
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${value}.${sign(value)}; Path=/api; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${process.env.VERCEL ? '; Secure' : ''}`,
  );
  return { allowed: true, limits: describe(next, now) };
}

module.exports = { getLimits, takeRun };
