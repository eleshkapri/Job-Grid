import fs from 'fs';
import { ProfileModel } from '../models/profile.model.js';
import { UserModel } from '../models/user.model.js';
import {
  deleteStoredResume,
  resolveStoredResumePath,
  saveValidatedResume,
} from '../middlewares/upload.middleware.js';
import { validateProfileUpdate } from '../validators/profile.validator.js';

export function getProfileController(req, res) {
  try {
    const profile = ProfileModel.getFullByUserId(req.user.id);
    return res.status(200).json(profile);
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export function updateProfileController(req, res) {
  try {
    const parsed = validateProfileUpdate(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const data = parsed.data;
    if (data.email && UserModel.existsByEmail(data.email, req.user.id)) {
      return res.status(409).json({ error: 'That email address is already registered to another account.' });
    }

    if (data.name !== undefined || data.email !== undefined) {
      UserModel.updateBasic(req.user.id, { name: data.name, email: data.email });
    }

    const updated = ProfileModel.update(req.user.id, data);
    return res.status(200).json(updated);
  } catch (err) {
    if (String(err?.code || '').includes('SQLITE_CONSTRAINT')) {
      return res.status(409).json({ error: 'That email address is already in use.' });
    }
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export async function uploadResumeController(req, res) {
  let saved = null;
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No resume file provided.' });
    }

    saved = await saveValidatedResume(req.file);
    const { previousFilename, profile } = ProfileModel.updateResume(req.user.id, saved);

    if (previousFilename && previousFilename !== saved.storedFilename) {
      await deleteStoredResume(previousFilename);
    }

    return res.status(200).json({
      message: 'Resume uploaded securely.',
      has_resume: true,
      resume_original_name: saved.originalName,
      resume_mime: saved.mime,
      profile,
    });
  } catch (err) {
    if (saved?.storedFilename) {
      await deleteStoredResume(saved.storedFilename);
    }
    return res.status(err?.statusCode || 500).json({
      error: err?.statusCode ? err.message : 'Unable to save resume file.',
    });
  }
}

export function downloadResumeController(req, res) {
  try {
    const raw = ProfileModel.getRawByUserId(req.user.id);
    if (!raw?.resume_path) {
      return res.status(404).json({ error: 'No resume uploaded yet.' });
    }

    const fullPath = resolveStoredResumePath(raw.resume_path);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Resume file not found on server.' });
    }

    const downloadName = (raw.resume_original_name || 'resume.pdf').replace(/[^a-zA-Z0-9._ -]/g, '_');
    const mime = raw.resume_mime || 'application/octet-stream';

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    return res.sendFile(fullPath);
  } catch {
    return res.status(500).json({ error: 'Unable to download resume.' });
  }
}

export async function deleteResumeController(req, res) {
  try {
    const { previousFilename } = ProfileModel.updateResume(req.user.id, {
      storedFilename: null,
      originalName: null,
      mime: null,
    });
    if (previousFilename) {
      await deleteStoredResume(previousFilename);
    }
    return res.status(200).json({ success: true, message: 'Resume removed.' });
  } catch {
    return res.status(500).json({ error: 'Unable to remove resume.' });
  }
}
