import { ApplicationModel } from '../models/application.model.js';
import { applicationsToCsv } from '../services/csv.service.js';
import { sanitizeText } from '../utils/security.js';
import {
  validateCreateApplication,
  validateStatusFilter,
  validateUpdateApplication,
} from '../validators/application.validator.js';

export function listApplicationsController(req, res) {
  try {
    const status = validateStatusFilter(req.query.status);
    if (status === null) {
      return res.status(400).json({ error: 'Invalid status filter.' });
    }
    const search = sanitizeText(req.query.search || '', 120);
    const items = ApplicationModel.listByUser(req.user.id, { status, search });
    return res.status(200).json(items);
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export function getApplicationSummaryController(req, res) {
  try {
    const summary = ApplicationModel.getSummaryByUser(req.user.id);
    return res.status(200).json(summary);
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export function exportApplicationsCsvController(req, res) {
  try {
    const status = validateStatusFilter(req.query.status);
    if (status === null) {
      return res.status(400).json({ error: 'Invalid status filter.' });
    }
    const search = sanitizeText(req.query.search || '', 120);
    const items = ApplicationModel.listByUser(req.user.id, { status, search });
    const csv = applicationsToCsv(items);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="job-grid-applications.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(csv);
  } catch {
    return res.status(500).json({ error: 'Unable to export applications.' });
  }
}

export function createApplicationController(req, res) {
  try {
    const parsed = validateCreateApplication(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }
    const created = ApplicationModel.create(req.user.id, parsed.data);
    return res.status(201).json(created);
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export function updateApplicationController(req, res) {
  try {
    const parsed = validateUpdateApplication(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }
    const updated = ApplicationModel.updateOwned(req.application.id, req.user.id, parsed.data);
    return res.status(200).json(updated);
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export function deleteApplicationController(req, res) {
  try {
    ApplicationModel.deleteOwned(req.application.id, req.user.id);
    return res.status(200).json({ success: true, message: 'Application deleted successfully.' });
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}
