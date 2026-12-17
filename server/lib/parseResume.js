const path = require('path');
const { UserError } = require('./errors');

const MAX_FILE_BYTES = 4 * 1024 * 1024; // Vercel rejects request bodies over 4.5 MB
const MAX_RESUME_CHARS = 30_000;
const MIN_RESUME_CHARS = 100;

async function extract(buffer, ext) {
  if (ext === '.pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: false });
    return text.join('\n\n');
  }
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    return (await mammoth.extractRawText({ buffer })).value;
  }
  return buffer.toString('utf-8').replace(/^\uFEFF/, '');
}

async function parseResume(buffer, filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (!['.pdf', '.docx', '.md', '.txt'].includes(ext)) {
    throw new UserError('Unsupported file type. Please upload a PDF, DOCX, MD or TXT file.');
  }
  if (!buffer?.length) throw new UserError('That file is empty.');
  if (buffer.length > MAX_FILE_BYTES) throw new UserError('That file is over the 4 MB limit.', 413);

  let text;
  try {
    text = await extract(buffer, ext);
  } catch (err) {
    console.error('Resume parse failed:', err.message);
    throw new UserError('Could not read that file. It may be damaged or password protected.', 422);
  }

  text = text
    .replace(/\r\n?/g, '\n')
    .replaceAll('\0', '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text.length < MIN_RESUME_CHARS) {
    throw new UserError('Very little text was found. If this is a scanned PDF, upload a text version instead.', 422);
  }
  return { text: text.slice(0, MAX_RESUME_CHARS), truncated: text.length > MAX_RESUME_CHARS };
}

module.exports = { parseResume, MAX_RESUME_CHARS, MIN_RESUME_CHARS };
