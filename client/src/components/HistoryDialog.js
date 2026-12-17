import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function HistoryDialog({ history, onSelect, onClear, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="history-heading"
      className="w-[min(32rem,calc(100vw-2rem))] rounded-xl p-0 text-gunmetal shadow-xl backdrop:bg-gunmetal-deep/60"
    >
      <div className="p-6">
        <div className="flex items-center justify-between">
          <h2 id="history-heading" className="text-lg font-semibold">
            Past results
          </h2>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="btn-ghost">
            <X size={18} />
          </button>
        </div>
        <p className="mt-1 text-sm text-gunmetal-muted">Saved in this browser only.</p>

        {history.length === 0 ? (
          <p className="py-8 text-sm">Nothing yet. Finished resumes will show up here.</p>
        ) : (
          <ul className="mt-4 max-h-80 divide-y divide-platinum overflow-y-auto">
            {history.map(({ id, data }) => (
              <li key={id}>
                <button type="button" onClick={() => onSelect(data)} className="w-full rounded px-2 py-3 text-left hover:bg-linen-light">
                  <span className="block font-medium">
                    {data.job.title}
                    {data.job.company && `, ${data.job.company}`}
                  </span>
                  <span className="text-sm text-gunmetal-muted">{new Date(id).toLocaleString()}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <button type="button" onClick={onClear} className="mt-4 text-sm font-medium text-tomato-deep hover:underline">
          Delete saved resume and results
        </button>
      </div>
    </dialog>
  );
}
