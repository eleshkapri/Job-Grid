import { ApplicationModel } from '../models/application.model.js';
import { applicationsToCsv } from '../services/csv.service.js';
import { emitToUser } from '../services/ws.service.js';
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
    const total = items.length;
    res.setHeader('X-Total-Count', String(total));

    if (req.query.page !== undefined || req.query.limit !== undefined) {
      const limit = Math.min(Math.max(1, Number.parseInt(req.query.limit, 10) || 20), 100);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const page = Math.min(Math.max(1, Number.parseInt(req.query.page, 10) || 1), totalPages);
      const start = (page - 1) * limit;
      res.setHeader('X-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      res.setHeader('X-Total-Pages', String(totalPages));
      res.setHeader('X-Has-More', String(start + limit < total));
      return res.status(200).json(items.slice(start, start + limit));
    }

    res.setHeader('X-Page', '1');
    res.setHeader('X-Limit', String(total));
    res.setHeader('X-Total-Pages', '1');
    res.setHeader('X-Has-More', 'false');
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
    emitToUser(req.user.id, 'application:created', {
      id: created.id,
      job_title: created.job_title,
      company: created.company,
      status: created.status,
    });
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
    emitToUser(req.user.id, 'application:updated', {
      id: updated.id,
      status: updated.status,
    });
    return res.status(200).json(updated);
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export function deleteApplicationController(req, res) {
  try {
    ApplicationModel.deleteOwned(req.application.id, req.user.id);
    emitToUser(req.user.id, 'application:deleted', { id: req.application.id });
    return res.status(200).json({ success: true, message: 'Application deleted successfully.' });
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}
