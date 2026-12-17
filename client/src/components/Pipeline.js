import React, { useEffect, useRef, useState } from 'react';
import { Check, Square, X } from 'lucide-react';
import { AGENTS, agentById } from '../agents';

const STATUS_TEXT = { idle: 'waiting', running: 'in progress', done: 'done', error: 'stopped' };

const BADGE = {
  idle: 'bg-gunmetal-soft text-platinum group-hover:bg-gunmetal-muted',
  running: 'bg-tomato text-gunmetal-deep',
  done: 'bg-sandy text-gunmetal-deep',
  error: 'bg-tomato-tint text-tomato-deep',
};

function Elapsed({ startedAt }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="tabular-nums">{Math.max(0, Math.floor((now - startedAt) / 1000))}s</span>;
}

function Stage({ agent, status, latest, isLast, isOpen, onToggle }) {
  const Icon = { done: Check, error: X }[status] || agent.icon;
  return (
    <li className="relative min-w-0 flex-1">
      {!isLast && (
        <span
          aria-hidden="true"
          className="absolute left-[calc(50%+1.75rem)] right-[calc(-50%+1.75rem)] top-7 h-0.5 overflow-hidden rounded bg-gunmetal-soft"
        >
          <span
            className={`block h-full origin-left bg-sandy transition-transform duration-500 ease-out ${status === 'done' ? 'scale-x-100' : 'scale-x-0'}`}
          />
        </span>
      )}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`group flex h-full w-full flex-col items-center rounded-xl pb-3 pt-2 text-center transition-colors sm:px-3 ${isOpen ? 'bg-gunmetal-soft/50' : 'hover:bg-gunmetal-soft/50'}`}
      >
        <span className="relative grid h-10 w-10 place-items-center">
          {status === 'running' && <span aria-hidden="true" className="absolute inset-0 animate-halo rounded-full bg-tomato" />}
          <span className={`relative grid h-10 w-10 place-items-center rounded-full transition-colors duration-300 ${BADGE[status]}`}>
            {/* The key restarts the pop when the icon changes */}
            <Icon key={status} size={19} aria-hidden="true" className={status === 'idle' ? '' : 'animate-pop'} />
          </span>
        </span>
        <span className="mt-2 block text-[11px] font-semibold text-white sm:text-sm">
          {agent.name}
          <span className="sr-only">: {STATUS_TEXT[status]}</span>
        </span>
        <span key={status === 'running' ? latest : 'task'} className="mt-0.5 hidden animate-fade text-sm leading-snug text-mist md:block">
          {(status === 'running' && latest) || agent.task}
        </span>
      </button>
    </li>
  );
}

export default function Pipeline({ stages, logs, startedAt, isRunning, onStop }) {
  const [openId, setOpenId] = useState(null);
  const logRef = useRef(null);
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  return (
    <section aria-labelledby="agents-heading">
      <div className="flex min-h-9 items-center justify-between">
        <h2 id="agents-heading" tabIndex={-1} className="text-sm font-medium text-mist outline-none">
          {isRunning ? (
            <>
              Working, <Elapsed startedAt={startedAt} />. This usually takes about a minute.
            </>
          ) : (
            'Select an agent to see what it does'
          )}
        </h2>
        {isRunning && (
          <button type="button" onClick={onStop} className="btn-on-dark">
            <Square size={13} aria-hidden="true" /> Stop
          </button>
        )}
      </div>

      <ol className="mt-1 flex sm:gap-1">
        {AGENTS.map((agent, i) => (
          <Stage
            key={agent.id}
            agent={agent}
            status={stages[agent.id] || 'idle'}
            latest={logs.filter((log) => log.agent === agent.id).pop()?.text}
            isLast={i === AGENTS.length - 1}
            isOpen={openId === agent.id}
            onToggle={() => setOpenId(openId === agent.id ? null : agent.id)}
          />
        ))}
      </ol>

      {openId && (
        <p key={openId} className="mt-2 animate-fade rounded-xl bg-gunmetal-soft/50 px-5 py-4 text-sm leading-relaxed text-platinum">
          <span className="font-semibold text-sandy">{agentById[openId].name}. </span>
          {agentById[openId].detail}
        </p>
      )}

      {logs.length > 0 && (
        <ul
          ref={logRef}
          role="log"
          aria-live="polite"
          aria-label="Agent activity"
          tabIndex={0}
          className="mt-4 max-h-36 space-y-1.5 overflow-y-auto border-t border-gunmetal-soft pt-4 text-sm text-platinum"
        >
          {logs.map((log) => (
            <li key={log.id} className="flex animate-rise gap-3">
              <span className="w-24 shrink-0 text-sandy">{agentById[log.agent]?.name}</span>
              <span className="min-w-0 break-words">{log.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
