// Google has no endpoint for "quota left", but a 429 says which quota ran out and when to retry. Remember that per model.
const blockedUntil = new Map(); // model -> timestamp

/** Free daily quotas reset at midnight Pacific time. */
function msUntilPacificMidnight(now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hourCycle: 'h23',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return (86_400 - (get('hour') * 3600 + get('minute') * 60 + get('second'))) * 1000;
}

/** Record a 429, using the error details from the Gemini API when they are there. */
function recordQuotaError(model, details, now = Date.now()) {
  const list = Array.isArray(details) ? details : [];
  const daily = list.some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId || '')));
  const seconds = parseFloat(list.find((d) => d.retryDelay)?.retryDelay);
  const wait = daily ? msUntilPacificMidnight(now) : (seconds > 0 ? seconds : 60) * 1000;
  blockedUntil.set(model, now + wait);
}

const isBlocked = (model, now = Date.now()) => (blockedUntil.get(model) || 0) > now;

/** Milliseconds until any of the models can be used again. 0 means at least one is usable now. */
function quotaWaitMs(models, now = Date.now()) {
  return Math.max(0, Math.min(...models.map((m) => blockedUntil.get(m) || 0)) - now);
}

module.exports = { recordQuotaError, isBlocked, quotaWaitMs };
