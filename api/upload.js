const { parseResume } = require('../server/lib/parseResume');
const { UserError } = require('../server/lib/errors');

// POST /api/upload?filename=resume.pdf with the raw file as an application/octet-stream body.
// The extracted text goes straight back to the browser. Nothing is stored on the server.
module.exports = async function upload(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  try {
    const filename = String(req.query.filename || '');
    if (!Buffer.isBuffer(req.body)) throw new UserError('No file was received.');
    const { text, truncated } = await parseResume(req.body, filename);
    return res.status(200).json({ filename, text, truncated });
  } catch (err) {
    if (err instanceof UserError) return res.status(err.status).json({ error: err.message });
    console.error('Upload failed:', err);
    return res.status(500).json({ error: 'Something went wrong while reading that file.' });
  }
};
