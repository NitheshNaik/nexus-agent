import React from 'react';
import { parseInline } from '../resume';

function Inline({ text }) {
  return parseInline(text).map((run, i) => {
    if (run.link)
      return (
        <a key={i} href={run.link} target="_blank" rel="noreferrer">
          {run.text}
        </a>
      );
    if (run.bold) return <strong key={i}>{run.text}</strong>;
    if (run.italic) return <em key={i}>{run.text}</em>;
    return <React.Fragment key={i}>{run.text}</React.Fragment>;
  });
}

/** Group consecutive bullets so each run of them becomes one real list. */
function groupItems(items) {
  const groups = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (item.type === 'bullet' && last?.type === 'list') last.bullets.push(item);
    else groups.push(item.type === 'bullet' ? { type: 'list', bullets: [item] } : item);
  }
  return groups;
}

export default function ResumeView({ doc }) {
  return (
    <div className="resume">
      {doc.name && <h1>{doc.name}</h1>}
      {doc.contact.map((line, i) => (
        <p key={i} className="resume-contact">
          <Inline text={line} />
        </p>
      ))}
      {doc.sections.map((section, s) => (
        <section key={s}>
          <h2>{section.title}</h2>
          {groupItems(section.items).map((item, i) => {
            if (item.type === 'list') {
              return (
                <ul key={i}>
                  {item.bullets.map((bullet, b) => (
                    <li key={b} className={bullet.level ? 'ml-5' : ''}>
                      <Inline text={bullet.text} />
                    </li>
                  ))}
                </ul>
              );
            }
            if (item.type === 'entry') {
              return (
                <h3 key={i}>
                  <span>
                    <Inline text={item.title} />
                  </span>
                  {item.dates && <span className="resume-dates">{item.dates}</span>}
                </h3>
              );
            }
            return (
              <p key={i}>
                <Inline text={item.text} />
              </p>
            );
          })}
        </section>
      ))}
    </div>
  );
}
