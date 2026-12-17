import React from 'react';

// Decorative: a resume whose key lines get marked up, one at a time.
const LINES = [
  { width: 'w-full' },
  { width: 'w-4/5', mark: 'bg-sandy', delay: '300ms' },
  { width: 'w-full' },
  { width: 'w-3/5', mark: 'bg-tomato', delay: '600ms' },
  { width: 'w-11/12', mark: 'bg-sandy', delay: '900ms' },
  { width: 'w-full' },
  { width: 'w-2/3', mark: 'bg-tomato', delay: '1200ms' },
  { width: 'w-5/6', mark: 'bg-sandy', delay: '1500ms' },
];

export default function HeroSheet() {
  return (
    <div
      aria-hidden="true"
      className="hidden w-44 shrink-0 rotate-3 rounded-lg bg-linen-light p-4 shadow-xl shadow-gunmetal-deep/40 transition-transform duration-300 ease-out hover:-translate-y-1 hover:rotate-0 lg:block"
    >
      <span className="block h-3 w-1/2 rounded bg-gunmetal" />
      <span className="mt-2 block h-1.5 w-1/3 rounded bg-mist" />
      <span className="mt-4 block space-y-2">
        {LINES.map(({ width, mark, delay }, i) => (
          <span key={i} className={`block h-2 overflow-hidden rounded bg-linen ${width}`}>
            {mark && <span className={`block h-full origin-left animate-mark ${mark}`} style={{ animationDelay: delay }} />}
          </span>
        ))}
      </span>
    </div>
  );
}
