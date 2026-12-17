import { parseInline } from './resume';

const PAGE_WIDTH = 595.28; // A4, in points
const MARGIN_X = 46;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

// Symbols the embedded font lacks, swapped for close equivalents.
const SWAPS = {
  '→': '->',
  '←': '<-',
  '⇒': '=>',
  '↑': '+',
  '↓': '-',
  '✓': '-',
  '✔': '-',
  '★': '*',
  '☆': '*',
  '▪': '•',
  '◦': '•',
  '‣': '•',
  '□': '•',
  '\u202f': ' ',
};
const clean = (text) =>
  text
    .replace(/[→←⇒↑↓✓✔★☆▪◦‣□\u202f]/g, (c) => SWAPS[c])
    .replace(/[\p{Extended_Pictographic}\ufe0f\u200b-\u200d]/gu, (c) => (/[©®™]/.test(c) ? c : ''));

/** The embedded font covers Latin, Greek and Cyrillic. Other scripts need the browser's own fonts. */
export const canEmbed = (text) =>
  !/[^\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]/u.test(text);

const inline = (text) =>
  parseInline(text).map((run) => ({
    text: clean(run.text),
    ...(run.bold && { bold: true }),
    ...(run.italic && { italics: true }),
    ...(run.link && { link: run.link }),
  }));

/** Build a single-column resume: centred name, ruled section headings, dates on the right, hanging bullets. */
export function buildDefinition(doc) {
  const blocks = []; // { node, glue }: a glued block must stay on the same page as the next one
  const add = (node, glue = false) => blocks.push({ node, glue });

  if (doc.name) add({ text: clean(doc.name), style: 'name' });
  doc.contact.forEach((line) => add({ text: inline(line), style: 'contact' }));

  for (const { title, items } of doc.sections) {
    add(
      {
        stack: [
          { text: clean(title).toUpperCase(), style: 'section' },
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.7, lineColor: '#444444' }] },
        ],
        margin: [0, 10, 0, 4],
      },
      items.length > 0,
    );
    items.forEach((item, i) => {
      if (item.type === 'entry') {
        add(
          {
            columns: [
              { text: inline(item.title), bold: true, width: '*' },
              ...(item.dates ? [{ text: clean(item.dates), width: 'auto', noWrap: true }] : []),
            ],
            columnGap: 12,
            margin: [0, i ? 5 : 0, 0, 1],
          },
          i < items.length - 1,
        );
      } else if (item.type === 'bullet') {
        add({ ul: [{ text: inline(item.text) }], margin: [item.level ? 20 : 8, 0, 0, 1.5] });
      } else {
        add({ text: inline(item.text), margin: [0, 0, 0, 2] });
      }
    });
  }

  const content = [];
  let group = [];
  for (const { node, glue } of blocks) {
    group.push(node);
    if (!glue) {
      content.push(group.length > 1 ? { stack: group, unbreakable: true } : node);
      group = [];
    }
  }
  content.push(...group);

  return {
    pageSize: 'A4',
    pageMargins: [MARGIN_X, 40, MARGIN_X, 40],
    info: { title: doc.name ? `${doc.name} - Resume` : 'Resume', author: doc.name || undefined },
    content,
    // Ligatures (fi, ffl) are off because they come out garbled when resume scanners extract the text.
    defaultStyle: { font: 'Roboto', fontFeatures: { liga: false }, fontSize: 10, lineHeight: 1.15, color: '#111111' },
    styles: {
      name: { fontSize: 20, bold: true, alignment: 'center', margin: [0, 0, 0, 2] },
      contact: { fontSize: 9.5, alignment: 'center' },
      section: { fontSize: 11, bold: true, characterSpacing: 0.6 },
    },
  };
}

/** Download the resume as a PDF with selectable text. The PDF library loads only when it is needed. */
export async function downloadPdf(doc, filename) {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  pdfMake.addVirtualFileSystem(fonts);
  await pdfMake.createPdf(buildDefinition(doc)).download(filename);
}
