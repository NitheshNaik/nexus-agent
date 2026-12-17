import { parseInline, parseResume, toMarkdown } from './resume';
import { buildDefinition, canEmbed } from './pdf';

const section = (body) => parseResume(`# Ada\na@b.co • 555 0100\n\n## Experience\n${body}`).sections[0].items;
const bullets = (items) => items.filter((i) => i.type === 'bullet').map((i) => i.text);

test.each([
  ['glyphs on separate lines', '• Built X\n• Built Y'],
  ['glyphs on one line', '• Built X • Built Y'],
  ['glyphs without a space', '•Built X\n●Built Y'],
  ['markdown', '- Built X\n* Built Y'],
  ['Word symbol font', '\uf0b7 Built X\n\uf0b7 Built Y'],
  ['dashes', '– Built X\n— Built Y'],
])('every bullet becomes its own item: %s', (_name, body) => {
  expect(bullets(section(body))).toEqual(['Built X', 'Built Y']);
});

test('bullet characters used as separators are left alone', () => {
  const doc = parseResume('# Ada\na@b.co • 555 0100\n\n## Skills\nReact • Node.js • SQL');
  expect(doc.contact).toEqual(['a@b.co • 555 0100']);
  expect(doc.sections[0].items).toEqual([{ type: 'text', text: 'React • Node.js • SQL' }]);
});

test.each([
  ['### Engineer, Acme (Mar 2023 - Present)', 'Engineer, Acme', 'Mar 2023 - Present'],
  ['### Engineer, Acme | 2021 – 2023', 'Engineer, Acme', '2021 – 2023'],
  ['**Engineer, Acme** | Jun 2021 to Feb 2023', 'Engineer, Acme', 'Jun 2021 to Feb 2023'],
  ['### Engineer\n*Mar 2023 - Present*', 'Engineer', 'Mar 2023 - Present'],
  ['### Trail-Notes (React, FastAPI)', 'Trail-Notes (React, FastAPI)', ''],
])('splits dates from the entry title: %s', (line, title, dates) => {
  expect(section(line)).toEqual([{ type: 'entry', title, dates }]);
});

test('bold labels stay as text and separate lines stay separate', () => {
  const items = section('**Languages:** Python\n**Tools:** Docker');
  expect(items.map((i) => i.type)).toEqual(['text', 'text']);
  expect(parseInline(items[0].text)).toEqual([{ text: 'Languages:', bold: true }, { text: ' Python' }]);
});

test('markdown output is standard and stable', () => {
  const markdown = toMarkdown(parseResume('# Ada\na@b.co\n## Work\n### Dev (2020 - 2021)\n• One\n• Two'));
  expect(markdown).toBe('# Ada\n\na@b.co\n\n## Work\n\n### Dev | 2020 - 2021\n\n- One\n- Two\n');
  expect(toMarkdown(parseResume(markdown))).toBe(markdown);
});

test('the PDF has one list item per bullet and keeps headings with their content', () => {
  const { content } = buildDefinition(parseResume('# Ada\n## Work\n### Dev | 2020\n• One\n• Two'));
  expect(content[1].unbreakable).toBe(true);
  expect(content[1].stack).toHaveLength(3); // section heading, entry, first bullet
  expect(content[2].ul).toHaveLength(1);
  expect(canEmbed('Zoë Ødegård, €5 – C++ • Москва')).toBe(true);
  expect(canEmbed('नितेश')).toBe(false);
});
