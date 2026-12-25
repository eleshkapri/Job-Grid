import { useEffect, useRef, useState } from 'react';
import DashboardLayout from '../../../layouts/DashboardLayout';
import StatusPill from '../../../components/StatusPill';
import { useAuth } from '../../Auth/hooks/useAuth';
import { profileApi } from '../profile.api';

const POPULAR_LOCATIONS = [
  'Remote',
  'Bangalore, India',
  'Delhi NCR, India',
  'Mumbai, India',
  'Hyderabad, India',
  'Pune, India',
  'United States',
  'United Kingdom',
];

const INITIAL = {
  name: '',
  email: '',
  phone: '',
  location: '',
  preferred_location: '',
  remote_only: false,
  headline: '',
  summary: '',
  skills: [],
  linkedin_url: '',
  portfolio_url: '',
  education: [],
  experience: [],
  has_resume: false,
  resume_original_name: '',
};

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState(INITIAL);
  const [newSkill, setNewSkill] = useState('');
  const [customLoc, setCustomLoc] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState({ tone: 'signal', text: '' });
  const fileRef = useRef(null);

  const notify = (text, tone = 'signal') => {
    setMessage({ tone, text });
    setTimeout(() => setMessage({ tone: 'signal', text: '' }), 4000);
  };

  useEffect(() => {
    profileApi.get().then((res) => {
      if (res.ok && res.data) {
        setProfile({
          ...INITIAL,
          ...res.data,
          name: res.data.name || user?.name || '',
          email: res.data.email || user?.email || '',
          skills: Array.isArray(res.data.skills) ? res.data.skills : [],
          education: Array.isArray(res.data.education) ? res.data.education : [],
          experience: Array.isArray(res.data.experience) ? res.data.experience : [],
          remote_only: Boolean(res.data.remote_only),
        });
      }
    });
  }, [user?.name, user?.email]);

  const setField = (key, value) => setProfile((prev) => ({ ...prev, [key]: value }));

  const addSkill = (e) => {
    e.preventDefault();
    const clean = newSkill.trim();
    if (!clean) return;
    if (profile.skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setNewSkill('');
      return;
    }
    setProfile((prev) => ({ ...prev, skills: [...prev.skills, clean] }));
    setNewSkill('');
  };

  const handleSave = async () => {
    setSaving(true);
    const res = await profileApi.update({
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      location: profile.location,
      preferred_location: profile.preferred_location,
      remote_only: profile.remote_only,
      headline: profile.headline,
      summary: profile.summary,
      skills: profile.skills,
      education: profile.education,
      experience: profile.experience,
      linkedin_url: profile.linkedin_url,
      portfolio_url: profile.portfolio_url,
    });
    if (res.ok && res.data) {
      setProfile((prev) => ({ ...prev, ...res.data }));
      if (updateUser) updateUser({ name: res.data.name, email: res.data.email });
      notify('Profile saved securely to SQLite.');
    } else {
      notify(res.error || 'Failed to save profile.', 'danger');
    }
    setSaving(false);
  };

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const res = await profileApi.uploadResume(file);
    if (res.ok && res.data) {
      setProfile((prev) => ({
        ...prev,
        has_resume: true,
        resume_original_name: res.data.resume_original_name || file.name,
      }));
      notify('Resume passed magic-byte validation and saved to your private vault.');
    } else {
      notify(res.error || 'Resume upload rejected.', 'danger');
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleDownloadResume = async () => {
    const res = await profileApi.downloadResume(profile.resume_original_name || 'resume.pdf');
    if (!res.ok) notify(res.error || 'Download failed.', 'danger');
  };

  const handleDeleteResume = async () => {
    const res = await profileApi.deleteResume();
    if (res.ok) {
      setProfile((prev) => ({ ...prev, has_resume: false, resume_original_name: '' }));
      notify('Resume deleted from private vault.');
    } else {
      notify(res.error || 'Could not remove resume.', 'danger');
    }
  };

  const initials = (profile.name || user?.name || 'U').trim().charAt(0).toUpperCase();

  return (
    <DashboardLayout>
      {message.text && (
        <div
          className="fixed bottom-6 right-4 sm:right-6 z-50 jg-card px-4 py-3 text-xs font-medium shadow-[var(--shadow-lg)] max-w-[90vw]"
          style={{
            borderColor: message.tone === 'danger' ? 'var(--danger-border)' : 'var(--accent-border)',
            color: message.tone === 'danger' ? 'var(--danger)' : 'var(--text-primary)',
          }}
        >
          {message.text}
        </div>
      )}

      <div className="max-w-4xl mx-auto space-y-6">
        {/* Profile Header */}
        <div className="jg-card p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-5">
          <div className="w-20 h-20 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center text-2xl font-bold shrink-0">
            {initials}
          </div>
          <div className="text-center sm:text-left flex-1 min-w-0 space-y-1.5">
            <h1 className="text-2xl font-bold text-[var(--text-primary)] truncate">
              {profile.name || 'Candidate Profile'}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] truncate">
              {profile.headline || 'Add your target role headline'}
            </p>
            <div className="flex flex-wrap gap-2 justify-center sm:justify-start pt-1">
              {profile.preferred_location && <StatusPill tone="accent">{profile.preferred_location}</StatusPill>}
              {profile.remote_only && <StatusPill tone="warn">Remote Only</StatusPill>}
              {profile.has_resume && <StatusPill tone="signal">Resume Verified</StatusPill>}
            </div>
          </div>
        </div>

        {/* Personal Details */}
        <section className="jg-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">Personal Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="jg-label">Full Name</label>
              <input className="jg-input" value={profile.name} onChange={(e) => setField('name', e.target.value)} />
            </div>
            <div>
              <label className="jg-label">Email</label>
              <input type="email" className="jg-input" value={profile.email} onChange={(e) => setField('email', e.target.value)} />
            </div>
            <div>
              <label className="jg-label">Phone</label>
              <input className="jg-input" value={profile.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="+91 98765 43210" />
            </div>
            <div>
              <label className="jg-label">Current City</label>
              <input className="jg-input" value={profile.location} onChange={(e) => setField('location', e.target.value)} placeholder="Bangalore, India" />
            </div>
          </div>
        </section>

        {/* Preferred Work Location */}
        <section className="jg-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">Preferred Work Location</h2>
              <p className="text-xs text-[var(--text-secondary)]">Pre-fills filters on Jobs, LinkedIn, and Naukri.</p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] cursor-pointer">
              <input
                type="checkbox"
                checked={profile.remote_only}
                onChange={(e) => setField('remote_only', e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Remote Only
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {POPULAR_LOCATIONS.map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setField('preferred_location', loc)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  profile.preferred_location === loc
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                }`}
              >
                {loc}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              className="jg-input flex-1 text-xs"
              placeholder="Or type any city / country..."
              value={customLoc}
              onChange={(e) => setCustomLoc(e.target.value)}
            />
            <button
              type="button"
              onClick={() => {
                if (customLoc.trim()) {
                  setField('preferred_location', customLoc.trim());
                  setCustomLoc('');
                }
              }}
              className="jg-btn-secondary text-xs"
            >
              Set
            </button>
          </div>
        </section>

        {/* Professional Summary & URLs */}
        <section className="jg-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">Professional Summary &amp; Links</h2>
          <div>
            <label className="jg-label">Headline</label>
            <input
              className="jg-input"
              value={profile.headline}
              onChange={(e) => setField('headline', e.target.value)}
              placeholder="Full Stack Engineer | React, Node.js, SQLite"
            />
          </div>
          <div>
            <label className="jg-label">Summary</label>
            <textarea
              rows={3}
              className="jg-input resize-y"
              value={profile.summary}
              onChange={(e) => setField('summary', e.target.value)}
              placeholder="Concise summary of your engineering background..."
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="jg-label">LinkedIn URL (http/https)</label>
              <input
                type="url"
                className="jg-input"
                value={profile.linkedin_url}
                onChange={(e) => setField('linkedin_url', e.target.value)}
                placeholder="https://linkedin.com/in/username"
              />
            </div>
            <div>
              <label className="jg-label">Portfolio / GitHub URL</label>
              <input
                type="url"
                className="jg-input"
                value={profile.portfolio_url}
                onChange={(e) => setField('portfolio_url', e.target.value)}
                placeholder="https://github.com/username"
              />
            </div>
          </div>
        </section>

        {/* Skills */}
        <section className="jg-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">Skills</h2>
          <div className="flex flex-wrap gap-2">
            {profile.skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] px-3 py-1 text-xs font-semibold"
              >
                {skill}
                <button
                  type="button"
                  onClick={() => setField('skills', profile.skills.filter((s) => s !== skill))}
                  className="hover:text-[var(--danger)] cursor-pointer font-bold"
                  aria-label={`Remove ${skill}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <form onSubmit={addSkill} className="flex gap-2">
            <input
              className="jg-input flex-1 text-xs"
              placeholder="Add skill (e.g. React, TypeScript, Docker)..."
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
            />
            <button type="submit" className="jg-btn-secondary text-xs">
              Add Skill
            </button>
          </form>
        </section>

        {/* Education */}
        <section className="jg-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Education</h2>
            <button
              type="button"
              onClick={() =>
                setField('education', [...profile.education, { school: '', degree: '', year: '' }])
              }
              className="jg-btn-ghost text-xs"
            >
              + Add Education
            </button>
          </div>
          <div className="space-y-3">
            {profile.education.map((edu, idx) => (
              <div key={idx} className="jg-panel p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  className="jg-input text-xs"
                  placeholder="University"
                  value={edu.school || ''}
                  onChange={(e) =>
                    setField(
                      'education',
                      profile.education.map((row, i) => (i === idx ? { ...row, school: e.target.value } : row))
                    )
                  }
                />
                <input
                  className="jg-input text-xs"
                  placeholder="Degree"
                  value={edu.degree || ''}
                  onChange={(e) =>
                    setField(
                      'education',
                      profile.education.map((row, i) => (i === idx ? { ...row, degree: e.target.value } : row))
                    )
                  }
                />
                <div className="flex gap-2">
                  <input
                    className="jg-input text-xs flex-1"
                    placeholder="Year"
                    value={edu.year || ''}
                    onChange={(e) =>
                      setField(
                        'education',
                        profile.education.map((row, i) => (i === idx ? { ...row, year: e.target.value } : row))
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setField('education', profile.education.filter((_, i) => i !== idx))}
                    className="text-xs font-mono text-[var(--danger)] px-2 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Experience */}
        <section className="jg-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Experience</h2>
            <button
              type="button"
              onClick={() =>
                setField('experience', [...profile.experience, { company: '', role: '', duration: '' }])
              }
              className="jg-btn-ghost text-xs"
            >
              + Add Experience
            </button>
          </div>
          <div className="space-y-3">
            {profile.experience.map((exp, idx) => (
              <div key={idx} className="jg-panel p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  className="jg-input text-xs"
                  placeholder="Company"
                  value={exp.company || ''}
                  onChange={(e) =>
                    setField(
                      'experience',
                      profile.experience.map((row, i) => (i === idx ? { ...row, company: e.target.value } : row))
                    )
                  }
                />
                <input
                  className="jg-input text-xs"
                  placeholder="Role"
                  value={exp.role || ''}
                  onChange={(e) =>
                    setField(
                      'experience',
                      profile.experience.map((row, i) => (i === idx ? { ...row, role: e.target.value } : row))
                    )
                  }
                />
                <div className="flex gap-2">
                  <input
                    className="jg-input text-xs flex-1"
                    placeholder="Duration"
                    value={exp.duration || ''}
                    onChange={(e) =>
                      setField(
                        'experience',
                        profile.experience.map((row, i) => (i === idx ? { ...row, duration: e.target.value } : row))
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setField('experience', profile.experience.filter((_, i) => i !== idx))}
                    className="text-xs font-mono text-[var(--danger)] px-2 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Private Resume Vault */}
        <section className="jg-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">Private Resume Vault</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Magic-byte checked (PDF, DOC, DOCX · max 5 MB). Stored outside public URLs and downloaded only via authenticated session.
              </p>
            </div>
            <StatusPill tone="signal">Private Storage</StatusPill>
          </div>

          <div
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-[var(--border-strong)] rounded-2xl p-8 text-center cursor-pointer hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/40 transition-colors"
          >
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {uploading
                ? 'Validating magic bytes & saving...'
                : profile.has_resume
                  ? `Stored: ${profile.resume_original_name || 'resume.pdf'}`
                  : 'Click to upload your resume'}
            </p>
            <p className="text-xs text-[var(--text-tertiary)] mt-1 font-mono">
              Only genuine PDF, DOC, or DOCX headers accepted
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={handleResumeUpload}
              className="hidden"
            />
          </div>

          {profile.has_resume && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleDownloadResume} className="jg-btn-secondary text-xs py-2 px-4">
                Download Privately
              </button>
              <button
                type="button"
                onClick={handleDeleteResume}
                className="inline-flex items-center justify-center rounded-full border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-semibold px-4 py-2 cursor-pointer"
              >
                Remove Resume
              </button>
            </div>
          )}
        </section>

        {/* Save Bar */}
        <div className="flex justify-end pb-8">
          <button type="button" onClick={handleSave} disabled={saving} className="jg-btn-primary px-8 py-3">
            {saving ? 'Saving securely...' : 'Save Profile Changes'}
          </button>
        </div>
      </div>
    </DashboardLayout>
  );
}
