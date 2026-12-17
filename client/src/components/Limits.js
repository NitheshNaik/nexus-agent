import React from 'react';
import { Clock } from 'lucide-react';
import { formatWait } from '../limits';

/** "at 3:42 PM", or "tomorrow at 1:30 PM" when the wait runs past midnight (waits are never longer than a day). */
function returnTime(timestamp) {
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `${date.toDateString() === new Date().toDateString() ? '' : 'tomorrow '}at ${time}`;
}

/** Always visible in the header. */
export function LimitBadge({ status, isRunning }) {
  if (!status) return null;
  const blocked = status.blocked && !isRunning; // the current run still finishes, so do not send anyone away yet
  return (
    <p className="flex items-center gap-1.5 text-sm text-platinum">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${blocked ? 'bg-tomato' : 'bg-sandy'}`} />
      {blocked ? (
        <span className="tabular-nums">
          Next<span className="hidden sm:inline"> run</span> in {formatWait(status.blockedForMs)}
        </span>
      ) : (
        <span>
          {status.remaining} <span className="hidden sm:inline">of {status.limit} </span>runs left
        </span>
      )}
    </p>
  );
}

/** Full detail beside the main button. */
export function LimitMeter({ status }) {
  if (!status) return null;
  const { limit, remaining, resetInMs, blocked, blockedByAi, blockedUntil, blockedForMs } = status;

  if (blocked) {
    return (
      <div className="flex animate-fade items-start gap-3 rounded-xl bg-sandy-tint px-4 py-3">
        <Clock size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          {/* The clock time is announced once. The ticking number is not, so screen readers stay quiet. */}
          <p className="font-semibold" role="status">
            {blockedByAi ? 'The AI service has reached its limit.' : `You have used all ${limit} runs.`} Come back{' '}
            {returnTime(blockedUntil)}.
          </p>
          <p className="text-sm tabular-nums">You can create your next resume in {formatWait(blockedForMs)}.</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="text-sm font-medium">
        {remaining} of {limit} runs left
      </p>
      {limit <= 12 && (
        <span aria-hidden="true" className="mt-1.5 flex gap-1">
          {Array.from({ length: limit }, (_, i) => (
            <span key={i} className={`h-1.5 w-5 rounded-full transition-colors duration-300 ${i < remaining ? 'bg-sandy' : 'bg-mist'}`} />
          ))}
        </span>
      )}
      <p className="mt-1.5 text-sm tabular-nums text-gunmetal-muted">
        {resetInMs ? `Resets to ${limit} in ${formatWait(resetInMs)}` : 'Each resume uses one run'}
      </p>
    </div>
  );
}
