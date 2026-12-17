// Turns the model's Markdown into one structure that the page, the .md file and the PDF all share.
// Models copy bullet glyphs and line breaks from the source resume, which plain Markdown would run together.

const GLYPHS = '•●▪◦‣∙○■□➢➤►·\uf0b7\uf0a7';
const BULLET = new RegExp(`^(\\s*)(?:[${GLYPHS}]\\s*|[-*+–—]\\s+)(.*)$`);
const INLINE_BULLET = new RegExp(`\\s+[${GLYPHS}]\\s+`);

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const POINT = `(?:(?:${MONTH}|\\d{1,2}\\s*/|spring|summer|fall|autumn|winter)\\s*)?(?:19|20)\\d{2}`;
const DATES = `${POINT}(?:\\s*(?:-|–|—|to)\\s*(?:${POINT}|present|current|now|ongoing))?`;
const ONLY_DATES = new RegExp(`^${DATES}$`, 'i');
const IN_BRACKETS = new RegExp(`^(.+?)\\s*[|,–—-]?\\s*[([](${DATES})[)\\]]$`, 'i');
const AT_END = new RegExp(`^(.+?)(?:\\s*[|,–—]\\s*|\\s+-\\s+|\\s+)(${DATES})$`, 'i');

const unwrap = (text) => text.replace(/\*\*|__/g, '').trim();
const unemphasize = (text) => text.replace(/^[*_]+|[*_]+$/g, '').trim();

function makeEntry(text) {
  const clean = unwrap(text);
  const match = clean.match(IN_BRACKETS) || clean.match(AT_END);
  return { type: 'entry', title: match ? match[1].trim() : clean, dates: match ? match[2].trim() : '' };
}

/** Parse Markdown into { name, contact: [line], sections: [{ title, items }] }. */
export function parseResume(markdown) {
  const doc = { name: '', contact: [], sections: [] };
  let section = null;

  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || /^([-*_]\s*){3,}$/.test(line)) continue;

    const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*$/);
    if (heading) {
      const level = heading[1].length;
      if (level === 1 && !doc.name && !section) doc.name = unwrap(heading[2]);
      else if (level <= 2 || !section) doc.sections.push((section = { title: unwrap(heading[2]).replace(/:$/, ''), items: [] }));
      else section.items.push(makeEntry(heading[2]));
      continue;
    }

    if (!section) {
      doc.contact.push(line.replace(/^[-*]\s+/, ''));
      continue;
    }

    const { items } = section;
    const bullet = line.startsWith('**') ? null : raw.replace(/\t/g, '    ').match(BULLET);
    if (bullet) {
      const level = bullet[1].length >= 2 && items.some((item) => item.type === 'bullet') ? 1 : 0;
      for (const text of bullet[2].split(INLINE_BULLET)) if (text.trim()) items.push({ type: 'bullet', level, text: text.trim() });
      continue;
    }

    // Sentences joined by bullet glyphs are a list. Short pieces ("React • Node") are just separators.
    const pieces = line.split(INLINE_BULLET);
    if (pieces.length > 1 && pieces.every((piece) => piece.length > 40)) {
      pieces.forEach((text) => items.push({ type: 'bullet', level: 0, text }));
      continue;
    }

    const last = items[items.length - 1];
    if (last?.type === 'entry' && !last.dates && ONLY_DATES.test(unemphasize(line))) {
      last.dates = unemphasize(line);
    } else if (/^\*\*[^*]+[^*:]\*\*(\s*[|(,–—-].*)?$/.test(line)) {
      items.push(makeEntry(line)); // an entry title written in bold instead of as a heading
    } else {
      items.push({ type: 'text', text: line });
    }
  }
  return doc;
}

/** Write the structure back out as clean, standard Markdown. */
export function toMarkdown({ name, contact, sections }) {
  const blocks = [];
  if (name) blocks.push(`# ${name}`);
  if (contact.length) blocks.push(contact.join('  \n'));
  for (const { title, items } of sections) {
    blocks.push(`## ${title}`);
    let previous = null;
    for (const item of items) {
      const line = {
        entry: () => `### ${item.title}${item.dates ? ` | ${item.dates}` : ''}`,
        bullet: () => `${'  '.repeat(item.level)}- ${item.text}`,
        text: () => item.text,
      }[item.type]();
      if (item.type === previous && item.type !== 'entry') {
        blocks[blocks.length - 1] += `${item.type === 'text' ? '  ' : ''}\n${line}`;
      } else {
        blocks.push(line);
      }
      previous = item.type;
    }
  }
  return `${blocks.join('\n\n')}\n`;
}

const INLINE = /\*\*(.+?)\*\*|__(.+?)__|\*([^*\s](?:[^*]*[^*\s])?)\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g;

/** Split text into runs of { text, bold, italic, link }. */
export function parseInline(text) {
  const runs = [];
  let end = 0;
  const plain = (value) => {
    if (value) runs.push({ text: value.replace(/\\([\\*_`|[\]()#+.-])/g, '$1') });
  };
  for (const match of text.matchAll(INLINE)) {
    plain(text.slice(end, match.index));
    const [, bold, bold2, italic, code, label, link] = match;
    if (bold || bold2) runs.push({ text: bold || bold2, bold: true });
    else if (italic) runs.push({ text: italic, italic: true });
    else if (code) runs.push({ text: code });
    else runs.push({ text: label, link });
    end = match.index + match[0].length;
  }
  plain(text.slice(end));
  return runs;
}
