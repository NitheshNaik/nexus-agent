// Resumes and results live only in this browser. Storage can be blocked or full, so failures are ignored.
const RESUME_KEY = 'nexus.resume';
const HISTORY_KEY = 'nexus.history';
const MAX_HISTORY = 8;

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The app still works for this visit.
  }
}

export const loadResume = () => read(RESUME_KEY, null);
export const saveResume = (resume) => write(RESUME_KEY, resume);
export const loadHistory = () => read(HISTORY_KEY, []);

export function addToHistory(history, data) {
  const next = [{ id: Date.now(), data }, ...history].slice(0, MAX_HISTORY);
  write(HISTORY_KEY, next);
  return next;
}

export function clearAll() {
  try {
    localStorage.removeItem(RESUME_KEY);
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Nothing was stored.
  }
}
