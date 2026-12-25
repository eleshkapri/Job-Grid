import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { getUploadRoot } from '../config/env.js';
import { detectResumeExtension, isSafeStoredFilename, sanitizeText } from '../utils/security.js';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXT_RE = /\.(pdf|doc|docx)$/i;
const DANGEROUS_DOUBLE_EXT_RE = /\.(php\d?|phtml|phar|exe|bat|cmd|sh|js|mjs|cjs|html?|svg|xml|jsp|aspx?|cgi|py|rb)\./i;
const LEGACY_FILENAME_RE = /^resume-\d+-[0-9a-f]{16,64}\.(pdf|doc|docx)$/i;

function resumeFileFilter(_req, file, cb) {
  const original = String(file.originalname || '');
  if (
    original.includes('\0') ||
    DANGEROUS_DOUBLE_EXT_RE.test(original) ||
    !ALLOWED_MIME_TYPES.has(file.mimetype) ||
    !ALLOWED_EXT_RE.test(original)
  ) {
    const err = new Error('Invalid file format. Only PDF, DOC, and DOCX files are allowed.');
    err.statusCode = 400;
    return cb(err);
  }
  return cb(null, true);
}

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
    files: 1,
  },
  fileFilter: resumeFileFilter,
});

export function handleResumeUpload(req, res, next) {
  resumeUpload.single('resume')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Resume file size exceeds the 5 MB limit.' });
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'Only a single resume file under field "resume" is allowed.' });
    }
    return res.status(err.statusCode || 400).json({ error: err.message || 'Invalid resume upload.' });
  });
}

export async function saveValidatedResume(file) {
  if (!file || !file.buffer) {
    const err = new Error('No resume file provided.');
    err.statusCode = 400;
    throw err;
  }

  // Magic-byte signature check prevents disguised executables/HTML/SVG files
  const detected = detectResumeExtension(file.buffer);
  if (!detected) {
    const err = new Error('File contents do not match a valid PDF, DOC, or DOCX document.');
    err.statusCode = 400;
    throw err;
  }

  const uploadRoot = getUploadRoot();
  await fs.promises.mkdir(uploadRoot, { recursive: true });

  const storedFilename = `${crypto.randomUUID()}${detected.ext}`;
  const fullPath = path.join(uploadRoot, storedFilename);
  await fs.promises.writeFile(fullPath, file.buffer, { mode: 0o600 });

  const cleanOriginal = path.basename(sanitizeText(file.originalname || `resume${detected.ext}`, 160))
    .replace(/[^a-zA-Z0-9._ -]/g, '_');

  return {
    storedFilename,
    originalName: cleanOriginal || `resume${detected.ext}`,
    mime: detected.mime,
  };
}

export function resolveStoredResumePath(storedPathOrName) {
  if (!storedPathOrName || typeof storedPathOrName !== 'string') return null;
  const baseName = path.basename(storedPathOrName.trim());
  if (!isSafeStoredFilename(baseName) && !LEGACY_FILENAME_RE.test(baseName)) {
    return null;
  }
  const uploadRoot = path.resolve(getUploadRoot());
  const fullPath = path.resolve(uploadRoot, baseName);
  if (!fullPath.startsWith(`${uploadRoot}${path.sep}`)) {
    return null;
  }
  return fullPath;
}

export async function deleteStoredResume(storedPathOrName) {
  const fullPath = resolveStoredResumePath(storedPathOrName);
  if (!fullPath) return;
  try {
    await fs.promises.unlink(fullPath);
  } catch {
    // ignore missing file cleanup
  }
}
