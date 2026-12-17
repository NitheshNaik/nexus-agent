import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CircleAlert, FileCheck, FileUp, History, LoaderCircle, Sparkles } from 'lucide-react';
import Pipeline from './components/Pipeline';
import Result from './components/Result';
import HistoryDialog from './components/HistoryDialog';
import HeroSheet from './components/HeroSheet';
import { LimitBadge, LimitMeter } from './components/Limits';
import ResumeView from './components/ResumeView';
import { parseResume } from './resume';
import { useLimits } from './limits';
import { runPipeline, uploadResume } from './api';
import { addToHistory, clearAll, loadHistory, loadResume, saveResume } from './storage';
import { SAMPLE_JOB, SAMPLE_RESUME } from './sample';

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_RESUME_CHARS = 30000;
const EXTENSIONS = ['pdf', 'docx', 'md', 'txt'];

function ErrorNote({ children }) {
  return (
    <p role="alert" className="flex gap-2 rounded-lg bg-tomato-tint p-3 text-sm text-tomato-deep">
      <CircleAlert size={18} className="mt-px shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export default function App() {
  const [resume, setResume] = useState(loadResume); // { name, text }
  const [jobMode, setJobMode] = useState('url'); // 'url' | 'text'
  const [jobUrl, setJobUrl] = useState('');
  const [jobText, setJobText] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [run, setRun] = useState({ status: 'idle', stages: {}, logs: [], startedAt: 0, error: '' });
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState(loadHistory);
  const [showHistory, setShowHistory] = useState(false);
  const { status: limits, update: updateLimits } = useLimits();

  const fileInput = useRef(null);
  const controller = useRef(null);
  const resultRef = useRef(null);
  const pipelineRef = useRef(null);
  const isRunning = run.status === 'running';

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    if (!result) return;
    resultRef.current?.scrollIntoView?.({ block: 'start' });
    document.getElementById('result-heading')?.focus({ preventScroll: true });
  }, [result]);

  const updateResume = (next) => {
    setResume(next);
    saveResume(next);
  };

  const handleFile = async (file) => {
    if (!file || isUploading || isRunning) return;
    setUploadError('');
    if (!EXTENSIONS.includes(file.name.split('.').pop().toLowerCase())) {
      setUploadError('Please choose a PDF, DOCX, MD or TXT file.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError('That file is over the 4 MB limit.');
      return;
    }
    setIsUploading(true);
    try {
      const { filename, text, truncated } = await uploadResume(file);
      updateResume({ name: filename, text });
      if (truncated) setUploadError('That resume is very long, so only the first 30,000 characters will be used.');
    } catch (err) {
      setUploadError(err.message === 'Failed to fetch' ? 'Could not reach the server. Please try again.' : err.message);
    } finally {
      setIsUploading(false);
    }
  };

  const loadSample = () => {
    setUploadError('');
    updateResume({ name: 'Sample resume (fictional)', text: SAMPLE_RESUME });
    setJobMode('text');
    setJobText(SAMPLE_JOB);
  };

  const handleEvent = (event) => {
    if (event.type === 'limits') {
      updateLimits(event.data);
      return;
    }
    setRun((prev) => {
      if (event.type === 'log') {
        return { ...prev, logs: [...prev.logs, { id: prev.logs.length, agent: event.agent, text: event.text }] };
      }
      const stages = { ...prev.stages, [event.stage]: event.status };
      // The critic can send the draft back, so it is waiting again while the tailor rewrites.
      if (event.stage === 'tailor' && event.status === 'running') delete stages.critic;
      return { ...prev, stages };
    });
  };

  const finishEarly = (status, error) =>
    setRun((prev) => ({
      ...prev,
      status,
      error,
      stages: Object.fromEntries(Object.entries(prev.stages).map(([id, s]) => [id, s === 'running' ? 'error' : s])),
    }));

  const start = async (e) => {
    e.preventDefault();
    if (isRunning || limits?.blocked) return;
    const abort = new AbortController();
    controller.current = abort;
    setResult(null);
    // The agents are above the form, so bring them into view while they work.
    pipelineRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    document.getElementById('agents-heading')?.focus({ preventScroll: true });
    setRun({ status: 'running', stages: {}, logs: [], startedAt: Date.now(), error: '' });
    try {
      const job = jobMode === 'url' ? { jobUrl: jobUrl.trim() } : { jobText: jobText.trim() };
      const data = await runPipeline({ resume: resume.text, ...job }, { signal: abort.signal, onEvent: handleEvent });
      setRun((prev) => ({ ...prev, status: 'done' }));
      setHistory(addToHistory(loadHistory(), data));
      setResult(data);
    } catch (err) {
      updateLimits(err.limits);
      if (abort.signal.aborted) finishEarly('idle', '');
      else finishEarly('error', err instanceof TypeError ? 'Lost the connection to the server. Please try again.' : err.message);
    }
  };

  const clearSaved = () => {
    clearAll();
    setResume(null);
    setHistory([]);
    setShowHistory(false);
  };

  const hasJob = jobMode === 'url' ? jobUrl.trim() : jobText.trim();
  const canRun = Boolean(resume?.text.trim() && hasJob) && !isUploading;
  const missing = !resume?.text.trim() ? 'Add your resume to continue.' : !hasJob ? 'Add a job to continue.' : '';

  return (
    <>
      <div className="flex min-h-screen flex-col print:hidden">
        <header className="on-dark sticky top-0 z-10 border-b border-gunmetal-soft bg-gunmetal">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
            <p className="text-lg font-semibold tracking-tight text-white">
              Nexus Agent<span className="text-tomato">.</span>
            </p>
            <div className="flex items-center gap-4 sm:gap-5">
              <LimitBadge status={limits} isRunning={isRunning} />
              <button type="button" onClick={() => setShowHistory(true)} className="btn-on-dark">
                <History size={16} aria-hidden="true" /> History
              </button>
            </div>
          </div>
        </header>

        <main className="flex-grow pb-16">
          <div className="on-dark bg-gunmetal text-platinum">
            <div className="mx-auto max-w-6xl px-4 pb-5 sm:px-6">
              <div className="flex items-center justify-between gap-12 pb-6 pt-8">
                <div className="max-w-2xl animate-rise">
                  <h1 className="text-balance text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                    Tailor your resume to any job
                  </h1>
                  <p className="mt-4 leading-relaxed text-mist">
                    Five AI agents read the posting, find your strongest evidence, and write a resume and outreach message. A critic checks
                    each draft against your original to catch anything made up.
                  </p>
                  <button type="button" onClick={loadSample} disabled={isRunning} className="btn-on-dark group mt-5">
                    <Sparkles
                      size={16}
                      aria-hidden="true"
                      className="text-sandy transition-transform duration-300 group-hover:rotate-12 group-hover:scale-125"
                    />
                    Fill in sample data
                  </button>
                </div>
                <HeroSheet />
              </div>
              <div ref={pipelineRef} className="scroll-mt-16 border-t border-gunmetal-soft pt-2">
                <Pipeline
                  stages={run.stages}
                  logs={run.logs}
                  startedAt={run.startedAt}
                  isRunning={isRunning}
                  onStop={() => controller.current.abort()}
                />
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
            {run.error && <ErrorNote>{run.error}</ErrorNote>}
            <form onSubmit={start}>
              <div className="grid items-stretch gap-6 lg:grid-cols-2">
                <fieldset disabled={isRunning} className="card" aria-labelledby="resume-heading">
                  <h2 id="resume-heading" className="text-lg font-semibold">
                    Your resume
                  </h2>
                  <button
                    type="button"
                    onClick={() => fileInput.current.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      handleFile(e.dataTransfer.files[0]);
                    }}
                    className={`group mt-4 flex w-full items-center gap-4 rounded-xl border-2 border-dashed p-6 text-left transition duration-200 disabled:opacity-60 ${
                      isDragging
                        ? 'scale-[1.02] border-tomato bg-tomato-tint'
                        : resume
                          ? 'border-sandy bg-sandy-tint/40 enabled:hover:bg-sandy-tint'
                          : 'border-gunmetal-line enabled:hover:border-tomato enabled:hover:bg-tomato-tint/50'
                    }`}
                  >
                    {isUploading ? (
                      <LoaderCircle size={30} className="shrink-0 text-tomato motion-safe:animate-spin" aria-hidden="true" />
                    ) : resume ? (
                      <FileCheck key={resume.name} size={30} className="shrink-0 animate-pop" aria-hidden="true" />
                    ) : (
                      <FileUp
                        size={30}
                        className="shrink-0 text-tomato transition-transform duration-200 group-hover:-translate-y-1"
                        aria-hidden="true"
                      />
                    )}
                    <span className="min-w-0">
                      <span className="block break-words font-medium">
                        {isUploading ? 'Reading your file' : resume ? resume.name : 'Drop your resume here, or browse'}
                      </span>
                      <span className="block text-sm text-gunmetal-muted">
                        {resume && !isUploading ? 'Click or drop a file to replace it' : 'PDF, DOCX, MD or TXT, up to 4 MB'}
                      </span>
                    </span>
                  </button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".pdf,.docx,.md,.txt"
                    aria-label="Resume file"
                    className="hidden"
                    onChange={(e) => {
                      handleFile(e.target.files[0]);
                      e.target.value = ''; // lets the same file be chosen again
                    }}
                  />
                  {uploadError && (
                    <div className="mt-3">
                      <ErrorNote>{uploadError}</ErrorNote>
                    </div>
                  )}
                  {resume && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-medium hover:text-tomato-deep">Review or edit the text</summary>
                      <textarea
                        aria-label="Resume text"
                        value={resume.text}
                        maxLength={MAX_RESUME_CHARS}
                        onChange={(e) => updateResume({ ...resume, text: e.target.value })}
                        className="field mt-2 h-64 font-mono text-sm"
                      />
                    </details>
                  )}
                </fieldset>

                <fieldset disabled={isRunning} className="card" aria-labelledby="job-heading">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="job-heading" className="text-lg font-semibold">
                      The job
                    </h2>
                    <div className="relative inline-grid grid-cols-2 rounded-lg bg-platinum p-1">
                      <span
                        aria-hidden="true"
                        className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md bg-gunmetal transition-transform duration-200 ease-out ${jobMode === 'text' ? 'translate-x-full' : ''}`}
                      />
                      {[
                        ['url', 'Link'],
                        ['text', 'Paste text'],
                      ].map(([mode, label]) => (
                        <label key={mode} className="relative cursor-pointer text-center">
                          <input
                            type="radio"
                            name="job-mode"
                            value={mode}
                            checked={jobMode === mode}
                            onChange={() => setJobMode(mode)}
                            className="peer sr-only"
                          />
                          <span className="block rounded-md px-4 py-1.5 text-sm font-medium transition-colors peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-gunmetal peer-focus-visible:ring-offset-2">
                            {label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                  {jobMode === 'url' ? (
                    <div key="url" className="mt-4 animate-fade">
                      <label htmlFor="job-url" className="text-sm font-medium">
                        Job posting link
                      </label>
                      <input
                        id="job-url"
                        type="url"
                        placeholder="https://company.com/careers/role"
                        value={jobUrl}
                        onChange={(e) => setJobUrl(e.target.value)}
                        className="field mt-1"
                      />
                      <p className="mt-2 text-sm text-gunmetal-muted">
                        Sites that need a login, such as LinkedIn, often block this. Paste the text instead.
                      </p>
                    </div>
                  ) : (
                    <div key="text" className="mt-4 animate-fade">
                      <label htmlFor="job-text" className="text-sm font-medium">
                        Job description
                      </label>
                      <textarea
                        id="job-text"
                        value={jobText}
                        maxLength={30000}
                        onChange={(e) => setJobText(e.target.value)}
                        className="field mt-1 h-48"
                      />
                    </div>
                  )}
                </fieldset>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
                <button type="submit" disabled={!canRun || isRunning || limits?.blocked} className="btn-primary group">
                  {isRunning ? 'Agents are working' : 'Tailor my resume'}
                  {!isRunning && (
                    <ArrowRight
                      size={18}
                      aria-hidden="true"
                      className="transition-transform duration-200 group-enabled:group-hover:translate-x-1"
                    />
                  )}
                </button>
                {!isRunning && !limits?.blocked && missing && <p className="text-sm text-gunmetal-muted">{missing}</p>}
                <div className="sm:ml-auto">{!isRunning && <LimitMeter status={limits} />}</div>
              </div>
            </form>

            {result && (
              <div ref={resultRef} className="scroll-mt-20">
                <Result key={`${result.job.title}-${result.resume.length}`} data={result} />
              </div>
            )}
          </div>
        </main>

        <footer className="bg-linen">
          <p className="mx-auto max-w-6xl px-4 py-6 text-sm sm:px-6">
            Your resume is saved in this browser, not on our server. Its text is sent to Google Gemini to generate results, and job links
            are read by Firecrawl.
          </p>
        </footer>
      </div>

      {result && (
        <div className="hidden print:block">
          <ResumeView doc={parseResume(result.resume)} />
        </div>
      )}

      {showHistory && (
        <HistoryDialog
          history={history}
          onSelect={(data) => {
            setResult(data);
            setShowHistory(false);
          }}
          onClear={clearSaved}
          onClose={() => setShowHistory(false)}
        />
      )}
    </>
  );
}
