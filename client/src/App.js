import React, { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';

const API_BASE = 'http://localhost:5001';

// ─── Icon Components ───────────────────────────────────────────────
const Icon = ({ name, filled = false, className = '' }) => (
  <span
    className={`material-symbols-outlined select-none ${className}`}
    style={{ fontVariationSettings: `'FILL' ${filled ? 1 : 0}` }}
  >
    {name}
  </span>
);

// ─── Log type config ────────────────────────────────────────────────
const LOG_STYLES = {
  system:    { label: '[system]',    color: 'text-[#569cd6]' },
  upload:    { label: '[upload]',    color: 'text-[#4ec9b0]' },
  scout:     { label: '[scout]',     color: 'text-[#ce9178]' },
  matchmaker:{ label: '[match]',     color: 'text-[#c586c0]' },
  stitcher:  { label: '[stitcher]',  color: 'text-[#c586c0]' },
  critic:    { label: '[critic]',    color: 'text-[#dcdcaa]' },
  ghost:     { label: '[ghost]',     color: 'text-[#b5cea8]' },
  error:     { label: '[error]',     color: 'text-[#f44747]' },
  success:   { label: '[done]',      color: 'text-[#4ec9b0]' },
  info:      { label: '[info]',      color: 'text-[#9cdcfe]' },
};

function detectLogType(line) {
  const lower = line.toLowerCase();
  if (lower.includes('[upload]') || lower.includes('loaded') || lower.includes('parsed')) return 'upload';
  if (lower.includes('[system]') || lower.includes('initialized') || lower.includes('standing by')) return 'system';
  if (lower.includes('scout') || lower.includes('scraping') || lower.includes('research')) return 'scout';
  if (lower.includes('matchmaker') || lower.includes('match')) return 'matchmaker';
  if (lower.includes('stitcher') || lower.includes('tailor') || lower.includes('aligning')) return 'stitcher';
  if (lower.includes('critic') || lower.includes('scoring') || lower.includes('score')) return 'critic';
  if (lower.includes('ghost') || lower.includes('outreach')) return 'ghost';
  if (lower.includes('error') || lower.includes('failed') || lower.includes('❌')) return 'error';
  if (lower.includes('success') || lower.includes('done') || lower.includes('✅') || lower.includes('complete')) return 'success';
  return 'info';
}

// ─── Main App ───────────────────────────────────────────────────────
export default function App() {
  const [jobUrl, setJobUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState([
    { type: 'system', text: 'Nexus Agent initialized. Standing by.' },
  ]);
  const [result, setResult] = useState(null); // final Markdown resume
  const [showResult, setShowResult] = useState(false);
  const [agentStatus, setAgentStatus] = useState('online'); // 'online' | 'running' | 'done' | 'error'

  const logEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const eventSourceRef = useRef(null);

  // Auto-scroll terminal to bottom on every new log
  useEffect(() => {
    const el = logEndRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  // Cleanup SSE on unmount
  useEffect(() => () => eventSourceRef.current?.close(), []);

  const addLog = useCallback((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const type = detectLogType(trimmed);
    setLogs(prev => [...prev, { type, text: trimmed, timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }) }]);
  }, []);

  // ── File Upload ──
  const handleFiles = useCallback(async (files) => {
    const file = files[0];
    if (!file) return;

    const ext = file.name.split('.').pop().toLowerCase();
    if (!['pdf', 'docx', 'md', 'txt'].includes(ext)) {
      addLog('[error] Unsupported file type. Please upload a PDF, DOCX, or Markdown file.');
      return;
    }

    setIsUploading(true);
    addLog(`[upload] Uploading ${file.name} (${(file.size / 1024).toFixed(1)}kb)...`);

    const formData = new FormData();
    formData.append('resume', file);

    try {
      const res = await axios.post(`${API_BASE}/api/upload`, formData);
      setUploadedFile(file.name);
      addLog(`[upload] ${res.data.message}`);
    } catch (err) {
      addLog(`[error] Upload failed: ${err.response?.data?.error || err.message}`);
    } finally {
      setIsUploading(false);
    }
  }, [addLog]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const handleFileInput = (e) => handleFiles(e.target.files);

  // ── Scout / Run Pipeline ──
  const handleScout = useCallback(async () => {
    if (!jobUrl.trim()) {
      addLog('[error] Please enter a job URL before scouting.');
      return;
    }
    if (!uploadedFile) {
      addLog('[error] Please upload your master_resume.md first.');
      return;
    }
    if (isRunning) return;

    // Reset result
    setResult(null);
    setShowResult(false);
    setIsRunning(true);
    setAgentStatus('running');
    addLog(`[system] Launching Nexus pipeline for: ${jobUrl}`);

    // Close any existing SSE
    eventSourceRef.current?.close();

    const encodedUrl = encodeURIComponent(jobUrl);
    const es = new EventSource(`${API_BASE}/api/scout?jobUrl=${encodedUrl}`);
    eventSourceRef.current = es;

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === 'log') {
          addLog(data.text);
        } else if (data.type === 'result') {
          setResult(data.text);
          setAgentStatus('done');
          setIsRunning(false);
          addLog('[done] ✅ Application package generated. Click "View Result" to see your resume.');
          es.close();
        } else if (data.type === 'error') {
          addLog(`[error] ${data.text}`);
          setAgentStatus('error');
          setIsRunning(false);
          es.close();
        }
      } catch {
        addLog(e.data);
      }
    };

    es.onerror = () => {
      if (isRunning) {
        addLog('[error] Connection to agent lost. Check that the server is running.');
      }
      setIsRunning(false);
      setAgentStatus('error');
      es.close();
    };
  }, [jobUrl, uploadedFile, isRunning, addLog]);

  // ── Status Badge ──
  const statusConfig = {
    online:  { dot: 'bg-primary-container', label: 'Agent Online' },
    running: { dot: 'bg-primary-container animate-pulse', label: 'Agent Running' },
    done:    { dot: 'bg-[#4ec9b0]', label: 'Job Complete' },
    error:   { dot: 'bg-error', label: 'Agent Error' },
  };
  const status = statusConfig[agentStatus];

  return (
    <div className="min-h-screen bg-background text-on-surface font-sans flex flex-col">

      {/* ── Google Fonts & Material Symbols ── */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
      />

      {/* ─────────────────── HEADER ─────────────────── */}
      <header className="bg-surface-container-lowest border-b border-secondary-fixed sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-gutter h-14 flex justify-between items-center w-full">
          {/* Logo */}
          <div className="flex items-center gap-unit-2">
            <h1 className="text-[18px] font-semibold tracking-tight text-on-surface">
              Nexus Agent<span className="text-primary-container">.</span>
            </h1>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-unit-4">
            {/* Status badge */}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-secondary-fixed text-on-surface text-label-sm font-medium tracking-wider uppercase">
              <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`}></span>
              {status.label}
            </span>

            {/* Icon buttons */}
            <div className="flex items-center gap-unit-1">
              <button
                id="settings-btn"
                className="p-unit-2 rounded text-secondary hover:bg-surface-container hover:text-on-surface transition-colors"
                title="Settings"
              >
                <Icon name="settings" />
              </button>
              <button
                id="account-btn"
                className="p-unit-2 rounded text-secondary hover:bg-surface-container hover:text-on-surface transition-colors"
                title="Account"
              >
                <Icon name="account_circle" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ─────────────────── MAIN ─────────────────── */}
      <main className="flex-grow max-w-7xl mx-auto w-full px-gutter py-unit-8 grid grid-cols-1 lg:grid-cols-12 gap-gutter">

        {/* ── Left: Inputs (8 cols) ── */}
        <div className="lg:col-span-8 flex flex-col gap-unit-8">

          {/* ── Knowledge Base ── */}
          <section className="bg-surface-container-lowest border border-secondary-fixed rounded-lg p-unit-8 flex flex-col gap-unit-4">
            <div className="flex items-center gap-unit-2">
              <Icon name="psychology" filled className="text-primary-container text-[22px]" />
              <h2 className="text-headline-md font-semibold text-on-surface">Knowledge Base</h2>
            </div>

            {/* Upload zone */}
            <div
              id="drop-zone"
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragEnter={() => setIsDragging(true)}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`
                group relative border-2 border-dashed rounded-lg p-12
                flex flex-col items-center justify-center gap-unit-4
                cursor-pointer transition-all duration-200
                ${isDragging
                  ? 'border-primary-container bg-[#fff5f0]'
                  : uploadedFile
                    ? 'border-[#4ec9b0] bg-[#f0fdf9]'
                    : 'border-secondary-fixed bg-surface-container-low hover:border-primary-container hover:bg-[#fff9f7]'}
              `}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.md,.txt"
                className="hidden"
                onChange={handleFileInput}
                id="file-input"
              />

              <div className={`
                p-4 rounded-lg border transition-colors duration-200
                ${uploadedFile ? 'border-[#4ec9b0] bg-[#f0fdf9]' : 'border-secondary-fixed bg-surface-container-lowest group-hover:border-primary-container'}
              `}>
                {isUploading ? (
                  <Icon name="sync" className="text-3xl text-primary-container animate-spin" />
                ) : uploadedFile ? (
                  <Icon name="check_circle" filled className="text-3xl text-[#4ec9b0]" />
                ) : (
                  <Icon name="upload_file" className="text-3xl text-secondary group-hover:text-primary-container transition-colors" />
                )}
              </div>

              <div className="text-center">
                {uploadedFile ? (
                  <>
                    <p className="text-body-lg font-medium text-on-surface">{uploadedFile}</p>
                    <p className="text-body-md text-secondary mt-1">Click to replace file</p>
                  </>
                ) : (
                  <>
                    <p className="text-body-lg text-on-surface font-medium">Drag and drop your master resume</p>
                    <p className="text-body-md text-secondary mt-1">or click to browse — accepts PDF, DOCX, or Markdown</p>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* ── Job Scout ── */}
          <section className="bg-surface-container-lowest border border-secondary-fixed rounded-lg p-unit-8 flex flex-col gap-unit-4">
            <div className="flex items-center gap-unit-2">
              <Icon name="radar" filled className="text-primary-container text-[22px]" />
              <h2 className="text-headline-md font-semibold text-on-surface">Job Scout</h2>
            </div>

            <div className="flex flex-col gap-unit-2">
              <label
                htmlFor="job-url"
                className="text-label-sm uppercase tracking-wider font-medium text-on-surface-variant"
              >
                Target Job URL
              </label>
              <div className="flex flex-col sm:flex-row gap-unit-4">
                <input
                  id="job-url"
                  type="url"
                  placeholder="https://..."
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleScout()}
                  disabled={isRunning}
                  className="
                    flex-grow bg-surface-container-lowest border border-secondary-fixed rounded px-4 py-3
                    text-body-md text-on-surface placeholder:text-secondary
                    focus:outline-none focus:border-primary-container focus:ring-1 focus:ring-primary-container
                    disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150
                  "
                />
                <button
                  id="stitch-btn"
                  onClick={handleScout}
                  disabled={isRunning || !jobUrl.trim()}
                  className="
                    bg-primary-container text-on-primary text-label-sm font-medium uppercase tracking-wider
                    rounded px-6 py-3 flex items-center justify-center gap-unit-2
                    hover:bg-primary transition-colors duration-150 whitespace-nowrap
                    disabled:opacity-50 disabled:cursor-not-allowed active:scale-95
                  "
                >
                  {isRunning ? (
                    <>
                      <Icon name="sync" className="text-[18px] animate-spin" />
                      Running...
                    </>
                  ) : (
                    <>
                      <Icon name="design_services" filled className="text-[18px]" />
                      Stitch My Resume
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Validation hints */}
            {!uploadedFile && (
              <p className="text-label-sm text-on-surface-variant flex items-center gap-1">
                <Icon name="info" className="text-[14px]" />
                Upload your master resume (PDF, DOCX, or Markdown) above before scouting.
              </p>
            )}
          </section>

          {/* ── Result Panel (appears after completion) ── */}
          {result && (
            <section className="bg-surface-container-lowest border border-secondary-fixed rounded-lg overflow-hidden">
              {/* Panel header */}
              <div className="bg-surface-container-high border-b border-secondary-fixed px-unit-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-unit-2">
                  <Icon name="description" filled className="text-[#4ec9b0] text-[18px]" />
                  <span className="text-label-sm font-medium uppercase tracking-wider text-on-surface">
                    Generated Resume
                  </span>
                </div>
                <div className="flex items-center gap-unit-2">
                  <button
                    id="toggle-result-btn"
                    onClick={() => setShowResult(v => !v)}
                    className="text-label-sm text-secondary hover:text-on-surface transition-colors flex items-center gap-1"
                  >
                    <Icon name={showResult ? 'expand_less' : 'expand_more'} className="text-[18px]" />
                    {showResult ? 'Collapse' : 'Expand'}
                  </button>
                  <button
                    id="copy-result-btn"
                    onClick={() => navigator.clipboard.writeText(result)}
                    className="text-label-sm text-secondary hover:text-on-surface transition-colors flex items-center gap-1"
                  >
                    <Icon name="content_copy" className="text-[16px]" />
                    Copy
                  </button>
                  <a
                    id="download-result-btn"
                    href={`data:text/markdown;charset=utf-8,${encodeURIComponent(result)}`}
                    download="tailored_resume.md"
                    className="text-label-sm text-primary-container hover:text-primary transition-colors flex items-center gap-1"
                  >
                    <Icon name="download" className="text-[16px]" />
                    Download .md
                  </a>
                </div>
              </div>

              {showResult && (
                <div className="p-unit-8 prose prose-sm max-w-none text-on-surface overflow-y-auto max-h-[60vh]">
                  <ReactMarkdown>{result}</ReactMarkdown>
                </div>
              )}
            </section>
          )}
        </div>

        {/* ── Right: Live Logs (4 cols) ── */}
        <div className="lg:col-span-4 flex flex-col">
          <section className="bg-surface-container-lowest border border-secondary-fixed rounded-lg flex flex-col overflow-hidden sticky top-[72px]">
            {/* Terminal header */}
            <div className="bg-surface-container-high border-b border-secondary-fixed px-unit-4 py-3 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-unit-2">
                <Icon name="terminal" className="text-secondary text-[18px]" />
                <span className="text-label-sm font-medium uppercase tracking-wider text-on-surface">Live Logs</span>
              </div>
              <button
                id="clear-logs-btn"
                onClick={() => setLogs([{ type: 'system', text: 'Nexus Agent initialized. Standing by.' }])}
                className="text-label-sm text-secondary hover:text-on-surface transition-colors"
                title="Clear logs"
              >
                <Icon name="delete_sweep" className="text-[16px]" />
              </button>
            </div>

            {/* Terminal body — fixed height, auto-scrolls to bottom */}
            <div
              ref={logEndRef}
              className="bg-[#1e1e1e] text-[#d4d4d4] font-mono text-[12.5px] p-4 overflow-y-auto terminal-scroll flex flex-col gap-1.5 leading-relaxed"
              style={{ height: '480px' }}
            >
              {logs.map((log, i) => {
                const style = LOG_STYLES[log.type] || LOG_STYLES.info;
                return (
                  <div key={i} className="flex items-start gap-2">
                    {log.timestamp && (
                      <span className="text-[#555] shrink-0 text-[11px] mt-[1px]">{log.timestamp}</span>
                    )}
                    <span className={`shrink-0 ${style.color}`}>{style.label}</span>
                    <span className="break-all">{log.text}</span>
                  </div>
                );
              })}

              {/* Blinking cursor */}
              {isRunning && (
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[#555]">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
                  <span className="w-2 h-4 bg-[#d4d4d4] animate-pulse inline-block rounded-sm" />
                </div>
              )}
            </div>

            {/* Terminal footer: log count */}
            <div className="bg-[#1e1e1e] border-t border-[#333] px-4 py-1.5 flex-shrink-0">
              <span className="text-[11px] text-[#555] font-mono">{logs.length} event{logs.length !== 1 ? 's' : ''}</span>
            </div>
          </section>
        </div>
      </main>

      {/* ─────────────────── FOOTER ─────────────────── */}
      <footer className="bg-surface-container-lowest border-t border-secondary-fixed py-unit-8 mt-auto">
        <div className="max-w-7xl mx-auto px-gutter flex flex-col md:flex-row justify-between items-center gap-unit-4">
          <p className="text-label-sm text-secondary uppercase tracking-wider">
            Powered by Gemini 2.0 Flash &amp; Firecrawl
          </p>
          <nav className="flex gap-6">
            {[
              { label: 'Update Master Resume', action: () => fileInputRef.current?.click() },
              { label: 'Usage History', action: null },
              { label: 'API Status', action: null },
            ].map(({ label, action }) => (
              <button
                key={label}
                onClick={action}
                className="text-label-sm text-secondary uppercase tracking-wider hover:text-primary-container transition-colors"
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}