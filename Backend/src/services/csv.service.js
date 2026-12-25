const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Escapes CSV fields per RFC-4180 and neutralizes Excel/Sheets formula injection.
 */
export function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function applicationsToCsv(applications = []) {
  const headers = ['ID', 'Job Title', 'Company', 'Status', 'Source', 'Applied At', 'URL', 'Notes'];
  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const app of applications) {
    lines.push(
      [
        app.id,
        app.job_title,
        app.company,
        app.status,
        app.source || 'Manual',
        app.applied_at || '',
        app.source_url || '',
        app.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
