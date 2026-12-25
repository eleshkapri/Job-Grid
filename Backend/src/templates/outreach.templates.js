export function buildColdEmails({ candidateName, roleTitle, companyLabel, matchedSkills, jobUrl, portfolioUrl, linkedinUrl }) {
  const proofSkills = matchedSkills.slice(0, 3).join(', ') || 'React, Node.js, and SQLite';
  const safeName = candidateName || 'Candidate';
  const linksLine = [portfolioUrl && `Portfolio/GitHub: ${portfolioUrl}`, linkedinUrl && `LinkedIn: ${linkedinUrl}`]
    .filter(Boolean)
    .join(' | ');
  const roleRef = jobUrl ? `${roleTitle} (${jobUrl})` : roleTitle;

  return {
    referral: {
      label: 'Cold Referral Request',
      tip: 'Keep under 110 words. Lead with the exact role/ID, 2 proof points, and give them an easy out so busy engineers actually reply.',
      subject: `Quick referral ask — ${roleTitle} at ${companyLabel}`,
      body: [
        'Hi [First Name],',
        '',
        `I hope your week is going well. I noticed the ${roleRef} opening at ${companyLabel} and saw you work on the engineering team there.`,
        '',
        `Quick snapshot of my fit:`,
        `• Hands-on experience with ${proofSkills} across full-stack production apps.`,
        `• Recently built Job Grid (React, Express 5, SQLite WAL, Chrome MV3) with full OWASP-style auth, CSRF, magic-byte uploads, and automated security tests.`,
        linksLine ? `• ${linksLine}` : '• Happy to send my resume PDF and GitHub repo immediately.',
        '',
        `If it looks like a fit, would you be open to putting in a referral? Totally understand if you are swamped—either way, thanks for reading.`,
        '',
        `Best,`,
        safeName,
      ].join('\n'),
    },
    hiringManager: {
      label: 'Hiring Manager / Recruiter',
      tip: 'Lead with value and direct keyword overlap with the JD—never paste your whole resume.',
      subject: `${roleTitle} applicant — ${proofSkills}`,
      body: [
        'Hi [Name],',
        '',
        `I just applied for the ${roleRef} role at ${companyLabel} and wanted to briefly share why my background overlaps strongly with what your team is hiring for.`,
        '',
        `Most recently I engineered a full-stack platform using ${proofSkills}—focusing on clean modular architecture, security hardening (timing-safe auth, token revocation, strict server-side validation), and responsive UI parity.`,
        linksLine ? linksLine : 'My resume and GitHub project walkthrough are attached for quick review.',
        '',
        'Would love to connect for a quick 10-minute chat if my profile matches what you need.',
        '',
        'Regards,',
        safeName,
      ].join('\n'),
    },
    followUp: {
      label: '5-Day Polite Follow-Up',
      tip: 'Short, warm bump replying in the same email thread—zero guilt language.',
      subject: `Re: Quick referral ask — ${roleTitle} at ${companyLabel}`,
      body: [
        'Hi [First Name],',
        '',
        `Just floating this back up briefly in case it got buried during the week. I am still very excited about the ${roleTitle} opening at ${companyLabel}${jobUrl ? ` (${jobUrl})` : ''}.`,
        '',
        `No worries at all if now is not a good time—appreciate your help either way!`,
        '',
        'Best,',
        safeName,
      ].join('\n'),
    },
  };
}

export function formatReportAsMarkdown(report) {
  const lines = [
    `# ATS & Interview Prep Report — ${report.title}`,
    report.company ? `**Company:** ${report.company}` : null,
    `**Match Score:** ${report.match_score}%`,
    report.used_resume_name ? `**Resume Analyzed:** ${report.used_resume_name}` : null,
    `**Generated:** ${report.created_at}`,
    '',
    '## Matched Skills',
    report.matched_skills.length > 0 ? report.matched_skills.map((s) => `- ${s}`).join('\n') : '_None matched yet._',
    '',
    '## Skill Gaps (By Severity)',
    report.skill_gaps.length > 0
      ? report.skill_gaps.map((g) => `- **[${g.severity.toUpperCase()}]** ${g.skill} — ${g.recommendation}`).join('\n')
      : '_Zero gaps flagged._',
    '',
    '## Technical Interview Questions',
    ...report.technical_questions.map(
      (q, i) => `### Q${i + 1}: ${q.question}\n- **Intention:** ${q.intention}\n- **Model Answer:** ${q.answer}\n`
    ),
    '## Behavioral Questions',
    ...report.behavioral_questions.map(
      (q, i) => `### Q${i + 1}: ${q.question}\n- **Intention:** ${q.intention}\n- **Model Answer:** ${q.answer}\n`
    ),
    '## Preparation Roadmap',
    ...report.preparation_plan.map(
      (d) => `### Day ${d.day}: ${d.focus}\n${d.tasks.map((t) => `- ${t}`).join('\n')}\n`
    ),
    '## Cold Referral Email Draft',
    report.cold_emails?.referral
      ? `**Subject:** ${report.cold_emails.referral.subject}\n\n${report.cold_emails.referral.body}\n`
      : '',
  ].filter((item) => item !== null);

  return lines.join('\n');
}
