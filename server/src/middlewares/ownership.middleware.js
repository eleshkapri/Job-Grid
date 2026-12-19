import { ApplicationModel } from '../models/application.model.js';
import { AtsReportModel } from '../models/atsReport.model.js';

/**
 * Enforces strict server-side ownership checks for application resources.
 */
export function verifyApplicationOwnership(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid application identifier.' });
  }

  const application = ApplicationModel.findById(id);
  if (!application) {
    return res.status(404).json({ error: 'Application not found.' });
  }

  if (Number(application.user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'You do not have permission to access this application.' });
  }

  req.application = application;
  return next();
}

/**
 * Enforces strict server-side ownership checks for saved ATS & interview prep reports.
 */
export function verifyAtsReportOwnership(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid report identifier.' });
  }

  const report = AtsReportModel.findById(id);
  if (!report) {
    return res.status(404).json({ error: 'ATS report not found.' });
  }

  if (Number(report.user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'You do not have permission to access this report.' });
  }

  req.atsReport = report;
  return next();
}
