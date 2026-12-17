import React, { useEffect, useState } from 'react';

const RADIUS = 34;
const LENGTH = 2 * Math.PI * RADIUS;
const DURATION = 900;

/** Counts from 0 to `target` once, or jumps straight there when reduced motion is on. */
function useCountUp(target) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / DURATION));
      setValue(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

export default function ScoreRing({ label, help, value, colour }) {
  const shown = useCountUp(value);
  return (
    <div className="flex items-center gap-4">
      <div role="img" aria-label={`${label}: ${value} out of 100`} className="relative h-20 w-20 shrink-0">
        <svg viewBox="0 0 80 80" className="-rotate-90" aria-hidden="true">
          <circle cx="40" cy="40" r={RADIUS} fill="none" strokeWidth="7" className="stroke-platinum" />
          <circle
            cx="40"
            cy="40"
            r={RADIUS}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={LENGTH}
            strokeDashoffset={LENGTH * (1 - shown / 100)}
            className={shown ? colour : 'stroke-transparent'}
          />
        </svg>
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-xl font-semibold tabular-nums">
          {shown}
        </span>
      </div>
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-sm text-gunmetal-muted">{help}</p>
      </div>
    </div>
  );
}
