import { useCallback, useEffect, useState } from 'react';
import { fetchLimits } from './api';

const AI_KEY = 'nexus.aiRetryAt';

const readAiRetryAt = () => {
  try {
    return Number(localStorage.getItem(AI_KEY)) || 0;
  } catch {
    return 0;
  }
};

const writeAiRetryAt = (value) => {
  try {
    localStorage.setItem(AI_KEY, String(value));
  } catch {
    // Only affects whether the timer survives a reload.
  }
};

/** "45s", "7:05" or "3h 20m" */
export function formatWait(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  if (total < 60) return `${total}s`;
  if (total < 3600) return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  return `${Math.floor(total / 3600)}h ${Math.floor((total % 3600) / 60)}m`;
}

/**
 * Tracks how many runs this visitor has left and counts down to the reset.
 * `status` is null until the server has answered; the app stays usable without it.
 */
export function useLimits() {
  const [limits, setLimits] = useState(null); // { limit, remaining, resetAt }
  const [aiRetryAt, setAiRetryAt] = useState(readAiRetryAt);
  const [now, setNow] = useState(Date.now);

  const update = useCallback((data) => {
    if (!data) return;
    const time = Date.now();
    setNow(time);
    setLimits({ limit: data.limit, remaining: data.remaining, resetAt: data.resetInMs ? time + data.resetInMs : 0 });
    if (data.aiRetryInMs > 0) {
      setAiRetryAt(time + data.aiRetryInMs);
      writeAiRetryAt(time + data.aiRetryInMs);
    }
  }, []);

  // Read the count on load, and again when the visitor comes back to this tab.
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.visibilityState !== 'hidden') fetchLimits().then((data) => active && update(data));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [update]);

  const nextChange = Math.max(limits?.resetAt || 0, aiRetryAt);
  const ticking = nextChange > now;
  useEffect(() => {
    if (!ticking) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);

  const windowOpen = (limits?.resetAt || 0) > now;
  const remaining = limits && (windowOpen ? limits.remaining : limits.limit);
  const aiBlocked = aiRetryAt > now;
  const outOfRuns = remaining === 0;
  const blockedUntil = Math.max(aiBlocked ? aiRetryAt : 0, outOfRuns ? limits.resetAt : 0);

  const status = limits && {
    limit: limits.limit,
    remaining,
    resetInMs: windowOpen ? limits.resetAt - now : 0,
    blocked: blockedUntil > now,
    blockedByAi: aiBlocked && blockedUntil === aiRetryAt,
    blockedUntil,
    blockedForMs: Math.max(0, blockedUntil - now),
  };
  return { status, update };
}
