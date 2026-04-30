const express    = require('express');
const cors       = require('cors');
const dotenv     = require('dotenv');
const multer     = require('multer');
const path       = require('path');
const fs         = require('fs');
const { spawn }  = require('child_process');
const mongoose   = require('mongoose');
const pdfParse   = require('pdf-parse');
const mammoth    = require('mammoth');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

// ─── Models ──────────────────────────────────────────────────────────
const User   = require('./models/User');
const Resume = require('./models/Resume');

const app  = express();
const PORT = 5001;

// ─── Middleware ───────────────────────────────────────────────────────
app.use(cors({ origin: 'http://localhost:3000' }));
app.use(express.json());

// ─── Data Directory (Python reads from here) ──────────────────────────
const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ─── MongoDB Connection ───────────────────────────────────────────────
const MONGODB_URI = process.env.MONGODB_URI;

async function connectDB() {
  if (!MONGODB_URI || MONGODB_URI.includes('<username>')) {
    console.warn('⚠️  MONGODB_URI not configured in .env — skipping database connection.');
    console.warn('   Resume uploads will still be saved to disk as a fallback.');
    return false;
  }
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ MongoDB connected');
    return true;
  } catch (err) {
    console.error('❌ MongoDB connection error:', err.message);
    return false;
  }
}

// ─── Seed: ensure a default user always exists ───────────────────────
async function ensureDefaultUser() {
  const existing = await User.findOne({ email: 'default@nexus.local' });
  if (!existing) {
    await User.create({ name: 'Default User', email: 'default@nexus.local' });
    console.log('👤 Default user created in MongoDB.');
  }
  return User.findOne({ email: 'default@nexus.local' });
}

// ─── Multer — Memory storage (we parse in-process, then save to Mongo) ──
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'text/markdown',
    ];
    const ext = path.extname(file.originalname).toLowerCase();
    const extOk = ['.pdf', '.docx', '.md', '.txt'].includes(ext);
    if (allowed.includes(file.mimetype) || extOk) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Please upload a PDF, DOCX, or Markdown file.'));
    }
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

// ─── Helper: parse file buffer → plain text ───────────────────────────
async function extractText(buffer, mimetype, originalname) {
  const ext = path.extname(originalname).toLowerCase();

  if (ext === '.pdf' || mimetype === 'application/pdf') {
    const data = await pdfParse(buffer);
    return data.text;
  }

  if (
    ext === '.docx' ||
    mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  // Markdown / plain-text
  return buffer.toString('utf-8');
}

// ─── Helper: get file type label ─────────────────────────────────────
function getFileType(originalname, mimetype) {
  const ext = path.extname(originalname).toLowerCase();
  if (ext === '.pdf' || mimetype === 'application/pdf') return 'pdf';
  if (ext === '.docx') return 'docx';
  return 'md';
}

// ─── POST /api/upload ──────────────────────────────────────────────
app.post('/api/upload', (req, res) => {
  upload.single('resume')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided.' });
    }

    try {
      // 1. Parse text content from the uploaded file
      const content = await extractText(
        req.file.buffer,
        req.file.mimetype,
        req.file.originalname
      );

      if (!content || content.trim().length < 50) {
        return res
          .status(400)
          .json({ error: 'Could not extract meaningful text from the file. Is it a scanned image PDF?' });
      }

      // 2. Always write the extracted text to disk so Python can read it
      const diskPath = path.join(DATA_DIR, 'master_resume.txt');
      fs.writeFileSync(diskPath, content, 'utf-8');

      // 3. Save to MongoDB (if connected)
      let savedToMongo = false;
      if (mongoose.connection.readyState === 1) {
        const defaultUser = await User.findOne({ email: 'default@nexus.local' });
        if (defaultUser) {
          await Resume.create({
            user:      defaultUser._id,
            filename:  req.file.originalname,
            fileType:  getFileType(req.file.originalname, req.file.mimetype),
            content,
            sizeBytes: req.file.size,
            isActive:  true,
          });
          savedToMongo = true;
        }
      }

      const sizeKb = (req.file.size / 1024).toFixed(1);
      return res.json({
        message: `${req.file.originalname} uploaded and parsed (${sizeKb} kb). ${
          savedToMongo ? 'Saved to MongoDB ✅' : 'Saved to disk only (MongoDB not connected).'
        } Memory engine will index on next run.`,
        filename: req.file.originalname,
        size: req.file.size,
        savedToMongo,
      });
    } catch (parseErr) {
      console.error('File parse error:', parseErr);
      return res.status(500).json({ error: `Failed to parse file: ${parseErr.message}` });
    }
  });
});

// ─── GET /api/scout ────────────────────────────────────────────────
// SSE endpoint: ensures resume is on disk, then spawns nexus_graph.py
app.get('/api/scout', async (req, res) => {
  const { jobUrl } = req.query;

  if (!jobUrl) {
    return res.status(400).json({ error: 'jobUrl query parameter is required.' });
  }

  const diskResumePath = path.join(DATA_DIR, 'master_resume.txt');

  // ── If MongoDB is connected, always refresh the disk file from the DB ──
  if (mongoose.connection.readyState === 1) {
    try {
      const defaultUser = await User.findOne({ email: 'default@nexus.local' });
      if (defaultUser) {
        const latest = await Resume.findOne({ user: defaultUser._id, isActive: true })
          .sort({ createdAt: -1 });
        if (latest) {
          fs.writeFileSync(diskResumePath, latest.content, 'utf-8');
          console.log(`📄 Resume refreshed from MongoDB (${latest.filename})`);
        }
      }
    } catch (dbErr) {
      console.error('Could not refresh resume from MongoDB:', dbErr.message);
    }
  }

  // Fall back: check if the file exists on disk
  if (!fs.existsSync(diskResumePath)) {
    return res.status(400).json({
      error: 'No resume found. Please upload your resume first.',
    });
  }

  // ── SSE Headers ──
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const send = (type, text) => {
    res.write(`data: ${JSON.stringify({ type, text })}\n\n`);
  };

  send('log', `[system] Starting Nexus pipeline for: ${jobUrl}`);

  // ── Spawn Python ──
  const projectRoot       = path.join(__dirname, '..');
  const pythonExecutable  = process.platform === 'win32'
    ? path.join(projectRoot, '.venv', 'Scripts', 'python.exe')
    : path.join(projectRoot, '.venv', 'bin', 'python');

  const scriptPath = path.join(projectRoot, 'nexus_graph.py');

  const pythonProcess = spawn(pythonExecutable, [scriptPath, jobUrl], {
    cwd: projectRoot,
    env: { ...process.env },
  });

  let resultBuffer   = '';
  let capturingResult = false;

  // ── Stream stdout line by line ──
  let stdoutBuffer = '';
  pythonProcess.stdout.on('data', (chunk) => {
    stdoutBuffer += chunk.toString();
    const lines = stdoutBuffer.split('\n');
    stdoutBuffer = lines.pop();

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;

      if (trimmed === '===RESUME_START===') { capturingResult = true;  return; }
      if (trimmed === '===RESUME_END===')   {
        capturingResult = false;
        send('result', resultBuffer.trim());
        return;
      }

      if (capturingResult) {
        resultBuffer += line + '\n';
      } else {
        send('log', trimmed);
      }
    });
  });

  // ── Stream stderr (CrewAI verbose output) ──
  let stderrBuffer = '';
  pythonProcess.stderr.on('data', (chunk) => {
    stderrBuffer += chunk.toString();
    const lines = stderrBuffer.split('\n');
    stderrBuffer = lines.pop();
    lines.forEach((line) => {
      const trimmed = line.trim();
      if (trimmed) send('log', trimmed);
    });
  });

  // ── Process exit ──
  pythonProcess.on('close', (code) => {
    if (stdoutBuffer.trim()) send('log', stdoutBuffer.trim());
    if (stderrBuffer.trim()) send('log', stderrBuffer.trim());

    if (code !== 0 && !resultBuffer) {
      send('error', `Python process exited with code ${code}. Check server logs.`);
    } else if (!resultBuffer) {
      send('result', '[No structured result returned. Check Live Logs for output.]');
    }
    res.end();
  });

  pythonProcess.on('error', (err) => {
    send('error', `Failed to start Python process: ${err.message}`);
    res.end();
  });

  req.on('close', () => { pythonProcess.kill(); res.end(); });
});

// ─── GET /api/resume ─ current active resume info ──────────────────
app.get('/api/resume', async (_req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.json({ connected: false, resume: null });
  }
  try {
    const defaultUser = await User.findOne({ email: 'default@nexus.local' });
    const resume = defaultUser
      ? await Resume.findOne({ user: defaultUser._id, isActive: true }).sort({ createdAt: -1 })
      : null;
    res.json({
      connected: true,
      resume: resume
        ? { filename: resume.filename, fileType: resume.fileType, sizeBytes: resume.sizeBytes, uploadedAt: resume.createdAt }
        : null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Health Check ──────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({
    status:    'ok',
    timestamp: new Date().toISOString(),
    db:        mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

// ─── Global Error Handler ──────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

// ─── Start ────────────────────────────────────────────────────────
(async () => {
  const dbConnected = await connectDB();
  if (dbConnected) await ensureDefaultUser();

  app.listen(PORT, () => {
    console.log(`✅ Nexus Server running on http://localhost:${PORT}`);
    console.log(`   Data directory: ${DATA_DIR}`);
  });
})();
