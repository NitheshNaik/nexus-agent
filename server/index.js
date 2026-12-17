// Runs the same handlers Vercel uses in /api, plus the built client, as one ordinary Node server.
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const express = require('express');

const app = express();
const PORT = process.env.PORT || 5001;
const BUILD_DIR = path.join(__dirname, '..', 'client', 'build');

app.disable('x-powered-by');
app.all('/api/health', require('../api/health'));
app.all('/api/upload', express.raw({ type: 'application/octet-stream', limit: '4mb' }), require('../api/upload'));
app.all('/api/run', express.json({ limit: '300kb' }), require('../api/run'));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

if (fs.existsSync(BUILD_DIR)) app.use(express.static(BUILD_DIR));

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const messages = { 400: 'The request was not valid.', 413: 'That upload is too large.' };
  res.status(status).json({ error: messages[status] || 'Something went wrong.' });
});

app.listen(PORT, (err) => {
  if (err) {
    console.error(`Could not start on port ${PORT}: ${err.message}`);
    process.exit(1);
  }
  console.log(`Nexus Agent server on http://localhost:${PORT}`);
  if (!process.env.GOOGLE_API_KEY) console.warn('GOOGLE_API_KEY is not set: runs will fail.');
  if (!process.env.FIRECRAWL_API_KEY) console.warn('FIRECRAWL_API_KEY is not set: job links will not work, pasted text will.');
});
