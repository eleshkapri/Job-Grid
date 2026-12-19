import fs from 'fs';
import path from 'path';
import { ProfileModel } from '../models/profile.model.js';
import { AtsReportModel } from '../models/atsReport.model.js';
import { resolveStoredResumePath } from '../middlewares/upload.middleware.js';
import { detectResumeExtension, sanitizeText } from '../utils/security.js';
import { extractResumeText } from '../utils/resumeText.js';
import { getCachedJobsStats } from '../services/jobs.service.js';
import {
  analyzeCandidateMatch,
  buildProfileOptimization,
  formatReportAsMarkdown,
  generateFullAtsReport,
} from '../services/ai.service.js';
import {
  validateAnalyzeMatch,
  validateCreateAtsReport,
  validateOptimizeProfile,
} from '../validators/ai.validator.js';

export function getAiStatusController(_req, res) {
  try {
    const jobsMeta = getCachedJobsStats();
    return res.status(200).json({
      status: 'operational',
      engine: 'Job Grid ATS & Prep Engine',
      atsParsers: ['Greenhouse', 'Lever', 'Ashby', 'Workable', 'LinkedIn', 'Naukri'],
      liveIndexedJobs: jobsMeta.cachedCount,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(500).json({ error: 'Service check failed.' });
  }
}

export function analyzeMatchController(req, res) {
  try {
    const parsed = validateAnalyzeMatch(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const profile = ProfileModel.getFullByUserId(req.user.id);
    const result = analyzeCandidateMatch({
      user: req.user,
      profile,
      jobTitle: parsed.data.job_title,
      company: parsed.data.company,
      jobDescription: parsed.data.job_description,
    });
    return res.status(200).json(result);
  } catch {
    return res.status(500).json({ error: 'Failed to analyze job match.' });
  }
}

export function optimizeProfileController(req, res) {
  try {
    const parsed = validateOptimizeProfile(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const current = ProfileModel.getFullByUserId(req.user.id);
    const optimization = buildProfileOptimization({
      existingSkills: current.skills,
      targetRole: parsed.data.targetRole,
    });
    const updated = ProfileModel.updateOptimization(req.user.id, optimization);

    return res.status(200).json({
      success: true,
      message: 'Profile headline, summary, and skills updated in SQLite.',
      ...optimization,
      profile: updated,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to optimize profile.' });
  }
}

export async function createAtsReportController(req, res) {
  try {
    const parsed = validateCreateAtsReport(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const profile = ProfileModel.getFullByUserId(req.user.id);
    let resumeText = '';
    let resumeName = '';

    if (req.file?.buffer) {
      // Strictly verify magic bytes on inline report uploads too
      const detected = detectResumeExtension(req.file.buffer);
      if (!detected) {
        return res.status(400).json({
          error: 'Uploaded file contents do not match a valid PDF, DOC, or DOCX document.',
        });
      }
      resumeText = extractResumeText(req.file.buffer, detected.mime);
      resumeName = path.basename(sanitizeText(req.file.originalname || `resume${detected.ext}`, 160));
    } else if (parsed.data.use_saved_resume) {
      const raw = ProfileModel.getRawByUserId(req.user.id);
      if (raw?.resume_path) {
        const fullPath = resolveStoredResumePath(raw.resume_path);
        if (fullPath && fs.existsSync(fullPath)) {
          const buf = await fs.promises.readFile(fullPath);
          resumeText = extractResumeText(buf, raw.resume_mime || '');
          resumeName = raw.resume_original_name || 'Saved Resume';
        }
      }
    }

    const hasProfileContext =
      (Array.isArray(profile.skills) && profile.skills.length > 0) ||
      Boolean(profile.headline) ||
      Boolean(profile.summary);

    if (!resumeText && !parsed.data.self_description && !hasProfileContext) {
      return res.status(400).json({
        error: 'Upload a resume, add a quick self-description, or save skills in your Profile first.',
      });
    }

    const generated = generateFullAtsReport({
      user: req.user,
      profile,
      title: parsed.data.title,
      company: parsed.data.company,
      jobUrl: parsed.data.job_url,
      jobDescription: parsed.data.job_description,
      selfDescription: parsed.data.self_description,
      resumeText,
      resumeName,
    });

    const saved = AtsReportModel.create(req.user.id, generated);
    return res.status(201).json({ report: saved });
  } catch {
    return res.status(500).json({ error: 'Unable to generate ATS report.' });
  }
}

export function listAtsReportsController(req, res) {
  try {
    const reports = AtsReportModel.listSummariesByUser(req.user.id);
    return res.status(200).json({ reports });
  } catch {
    return res.status(500).json({ error: 'Unable to fetch saved reports.' });
  }
}

export function getAtsReportByIdController(req, res) {
  return res.status(200).json({ report: req.atsReport });
}

export function deleteAtsReportController(req, res) {
  try {
    AtsReportModel.deleteOwned(req.atsReport.id, req.user.id);
    return res.status(200).json({ success: true, message: 'Report deleted.' });
  } catch {
    return res.status(500).json({ error: 'Unable to delete report.' });
  }
}

export function exportAtsReportController(req, res) {
  try {
    const md = formatReportAsMarkdown(req.atsReport);
    const slug = sanitizeText(req.atsReport.title || 'report', 48)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'report';

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="job-grid-ats-${slug}.md"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).send(md);
  } catch {
    return res.status(500).json({ error: 'Unable to export prep sheet.' });
  }
}
