import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileDown, LoaderCircle, TriangleAlert } from 'lucide-react';
import ResumeView from './ResumeView';
import ScoreRing from './ScoreRing';
import { parseResume, toMarkdown } from '../resume';
import { canEmbed, downloadPdf } from '../pdf';
import { canHighlight, highlightTerm } from '../highlight';

const TABS = [
  { id: 'resume', label: 'Resume' },
  { id: 'outreach', label: 'Outreach' },
  { id: 'analysis', label: 'Match analysis' },
];

function CopyButton({ text }) {
  const [state, setState] = useState('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 2000);
  };
  const label = { idle: 'Copy', done: 'Copied', failed: 'Copy failed' }[state];
  return (
    <button type="button" onClick={copy} className="btn-secondary">
      {state === 'done' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      <span aria-live="polite">{label}</span>
    </button>
  );
}

const slug = (data) =>
  `${data.job.title}-${data.job.company}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

function downloadMarkdown(data, markdown) {
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `resume-${slug(data)}.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function printResume(data) {
  const title = document.title;
  document.title = `resume-${slug(data)}`; // browsers use the title as the default PDF name
  window.print();
  document.title = title;
}

function PdfButton({ data, doc }) {
  const [state, setState] = useState('idle');
  const download = async () => {
    // Scripts outside the embedded font, such as Devanagari or Chinese, go through the browser's print dialog.
    if (!canEmbed(toMarkdown(doc))) {
      printResume(data);
      return;
    }
    setState('busy');
    try {
      await downloadPdf(doc, `resume-${slug(data)}.pdf`);
      setState('idle');
    } catch (err) {
      console.error('PDF failed:', err);
      setState('failed');
    }
  };
  return (
    <button type="button" onClick={download} disabled={state === 'busy'} className="btn-primary !px-4 !py-2 !text-sm">
      {state === 'busy' ? (
        <LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden="true" />
      ) : (
        <FileDown size={16} aria-hidden="true" />
      )}
      <span aria-live="polite">{{ idle: 'Download PDF', busy: 'Preparing PDF', failed: 'PDF failed, try again' }[state]}</span>
    </button>
  );
}

function Keywords({ keywords, active, onPick }) {
  if (!keywords.length) return null;
  const sorted = [...keywords].sort((a, b) => b.found - a.found);
  return (
    <div>
      <p className="text-sm">
        <span className="font-semibold">
          {keywords.filter((k) => k.found).length} of {keywords.length} job keywords
        </span>{' '}
        are in this resume.
        {canHighlight && ' Select one to see where.'}
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {sorted.map(({ term, found }, i) => (
          <li key={term} className="animate-rise" style={{ animationDelay: `${i * 35}ms` }}>
            {found ? (
              <button
                type="button"
                disabled={!canHighlight}
                aria-pressed={active === term}
                onClick={() => onPick(active === term ? null : term)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium transition-colors ${
                  active === term ? 'bg-gunmetal text-white' : 'bg-sandy-tint enabled:hover:bg-sandy'
                }`}
              >
                <Check size={14} aria-hidden="true" /> {term}
              </button>
            ) : (
              <span className="inline-block rounded-full border border-dashed border-gunmetal-line px-3 py-1 text-sm text-gunmetal-muted">
                {term}
                <span className="sr-only"> (not in your resume)</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Analysis({ data }) {
  return (
    <div className="space-y-8">
      <div>
        <h3 className="font-semibold">Why you match</h3>
        <ul className="mt-3 space-y-4">
          {data.matches.map((match, i) => (
            <li key={i} className="rounded-lg bg-linen-light p-4">
              <p className="font-medium">{match.title}</p>
              <p className="mt-1 text-sm">{match.evidence}</p>
              <p className="mt-1 text-sm text-gunmetal-muted">{match.reason}</p>
            </li>
          ))}
          {!data.matches.length && <li className="text-sm text-gunmetal-muted">No strong matches were found for this role.</li>}
        </ul>
      </div>

      {data.gaps.length > 0 && (
        <div>
          <h3 className="font-semibold">Gaps to prepare for</h3>
          <p className="mt-1 text-sm text-gunmetal-muted">
            The job asks for these, but your resume does not show them. They were not added.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {data.gaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </div>
      )}

      {data.feedback && (
        <div>
          <h3 className="font-semibold">Critic's notes</h3>
          <p className="mt-1 text-sm">{data.feedback}</p>
        </div>
      )}
    </div>
  );
}

export default function Result({ data }) {
  const [tab, setTab] = useState('resume');
  const [keyword, setKeyword] = useState(null);
  const resumeRef = useRef(null);
  const doc = useMemo(() => parseResume(data.resume), [data.resume]);
  const markdown = useMemo(() => toMarkdown(doc), [doc]);

  useEffect(() => {
    const range = highlightTerm(resumeRef.current, tab === 'resume' ? keyword : null);
    range?.startContainer.parentElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return () => highlightTerm(null);
  }, [keyword, tab]);

  const pickKeyword = (term) => {
    setKeyword(term);
    if (term) setTab('resume'); // the highlight is only visible there
  };

  const onTabKey = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const index = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(index + step + TABS.length) % TABS.length].id;
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <section
      aria-labelledby="result-heading"
      className="grid animate-rise overflow-hidden rounded-2xl bg-white lg:grid-cols-[19rem_minmax(0,1fr)]"
    >
      <div className="space-y-7 p-5 sm:p-7">
        <h2 id="result-heading" tabIndex={-1} className="text-balance text-xl font-semibold outline-none">
          {data.job.title}
          {data.job.company && `, ${data.job.company}`}
        </h2>
        <div className="flex flex-wrap gap-x-10 gap-y-5">
          <ScoreRing
            label="Draft quality"
            colour="stroke-tomato"
            value={data.score}
            help={data.attempts === 1 ? 'First draft' : `Best of ${data.attempts} drafts`}
          />
          <ScoreRing label="Job fit" colour="stroke-sandy" value={data.fit} help="Your background vs. the role" />
        </div>
        <Keywords keywords={data.keywords} active={keyword} onPick={pickKeyword} />
      </div>

      <div className="min-w-0 bg-linen p-4 sm:p-7">
        {data.unsupportedClaims.length > 0 && (
          <div role="alert" className="mb-5 flex gap-3 rounded-lg bg-sandy-tint p-4 text-sm">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Check these before you send it. Your original resume may not support them:</p>
              <ul className="mt-1 list-disc pl-5">
                {data.unsupportedClaims.map((claim) => (
                  <li key={claim}>{claim}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Result" className="-ml-3 flex" onKeyDown={onTabKey}>
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                id={`tab-${id}`}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-controls="result-panel"
                tabIndex={tab === id ? 0 : -1}
                onClick={() => setTab(id)}
                className={`relative px-3 py-2 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-center after:bg-tomato after:transition-transform after:duration-200 ${
                  tab === id ? 'after:scale-x-100' : 'text-gunmetal-muted after:scale-x-0 hover:text-gunmetal-deep'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab !== 'analysis' && (
            <div className="flex flex-wrap gap-2">
              <CopyButton key={tab} text={tab === 'resume' ? markdown : data.outreach} />
              {tab === 'resume' && (
                <>
                  <button type="button" onClick={() => downloadMarkdown(data, markdown)} className="btn-secondary">
                    <Download size={16} aria-hidden="true" /> Markdown
                  </button>
                  <PdfButton data={data} doc={doc} />
                </>
              )}
            </div>
          )}
        </div>

        <div
          id="result-panel"
          key={tab}
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          tabIndex={0}
          className="mt-5 animate-fade rounded-sm bg-white p-5 shadow-md shadow-gunmetal/10 sm:p-9"
        >
          {tab === 'resume' && (
            <div ref={resumeRef}>
              <ResumeView doc={doc} />
            </div>
          )}
          {tab === 'outreach' && <p className="max-w-prose whitespace-pre-wrap leading-relaxed">{data.outreach}</p>}
          {tab === 'analysis' && <Analysis data={data} />}
        </div>
      </div>
    </section>
  );
}
