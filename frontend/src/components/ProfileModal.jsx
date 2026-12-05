import { useDialogFocus } from '../utils/useDialogFocus';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

const DOMAIN_OPTIONS = [
  'Computer Science & Engineering',
  'Software Development',
  'Web Development',
  'Frontend Development',
  'Backend Development',
  'Artificial Intelligence / ML',
  'Data Science & Analytics',
  'Cloud & DevOps',
  'Mobile App Development',
  'Cyber Security',
  'UI/UX Design',
];

export default function ProfileModal({ isOpen, onClose }) {
  const dialogFocus = useDialogFocus();
  const { user, updateProfile, logout } = useAuth();

  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [skills, setSkills] = useState('');
  const [education, setEducation] = useState('');
  const [location, setLocation] = useState('');
  const [preferredRole, setPreferredRole] = useState('');
  const [remotePreference, setRemotePreference] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setDomain(user.domain || '');
      setSkills(Array.isArray(user.skills) ? user.skills.join(', ') : '');
      setEducation(user.education || '');
      setLocation(user.location || '');
      setPreferredRole(user.preferred_role || user.domain || '');
      setRemotePreference(user.remote_preference ?? true);
      setError('');
      setSuccess('');
    }
  }, [user, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const skillsArray = skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await updateProfile({
        name,
        domain,
        skills: skillsArray,
        education,
        location,
        preferred_role: preferredRole,
        remote_preference: remotePreference,
      });

      setSuccess('Profile updated successfully! Algorithmic match scores recalculated.');
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err) {
      console.error('Failed to update profile:', err);
      setError(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      onClose();
    } catch {
      setError('Sign-out could not be confirmed. Please try again.');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
    >
      <div
        ref={dialogFocus} tabIndex={-1} role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-low border border-hairline rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto overflow-x-hidden"
      >
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 pb-4 border-b border-hairline min-w-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-secondary-container/20 border border-secondary/30 text-secondary flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-[20px]">psychology</span>
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="profile-modal-title" className="font-headline-md text-base sm:text-headline-md font-bold text-on-surface wrap-anywhere">
                Student Profile &amp; Match Matrix
              </h2>
              <p className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant wrap-anywhere">
                PRD §FR-1: Powers Algorithmic Recommendations &amp; Scoring
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="min-h-9 min-w-9 p-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface border border-hairline transition flex-shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {error && (
          <div role="alert" className="mt-4 p-3 bg-error-container/20 border border-error/40 text-error rounded-xl text-body-sm wrap-anywhere">
            {error}
          </div>
        )}

        {success && (
          <div role="status" className="mt-4 p-3 bg-tertiary-container/20 border border-tertiary/40 text-tertiary rounded-xl text-body-sm flex items-start gap-2 min-w-0">
            <span className="material-symbols-outlined text-[16px] flex-shrink-0 mt-0.5">check_circle</span>
            <span className="wrap-anywhere min-w-0">{success}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-body-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
            <div className="min-w-0">
              <label htmlFor="profile-name" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                Full Name
              </label>
              <input
                id="profile-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary"
                required
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="profile-domain" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                Primary Domain / Specialization
              </label>
              <select
                id="profile-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary"
              >
                {DOMAIN_OPTIONS.map((d) => (
                  <option key={d} value={d} className="bg-surface-container">
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="profile-skills" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
              Skills (comma-separated tags)
            </label>
            <input
              id="profile-skills"
              type="text"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="e.g. Python, React, FastAPI, Docker, PyTorch"
              className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary font-mono-micro"
            />
            <span className="font-mono-micro text-mono-micro text-on-surface-variant mt-1 block">
              Used to compute direct percentage overlap on job &amp; hackathon cards.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
            <div className="min-w-0">
              <label htmlFor="profile-education" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                College / Institution
              </label>
              <input
                id="profile-education"
                type="text"
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="profile-location" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                Base Location / City
              </label>
              <input
                id="profile-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
            <div className="min-w-0">
              <label htmlFor="profile-role" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                Preferred Target Role
              </label>
              <input
                id="profile-role"
                type="text"
                value={preferredRole}
                onChange={(e) => setPreferredRole(e.target.value)}
                placeholder="e.g. Full Stack Engineer, ML Intern"
                className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary"
              />
            </div>

            <div className="flex items-center pt-1 sm:pt-6 min-w-0">
              <label className="flex items-center gap-2.5 cursor-pointer text-body-sm text-on-surface">
                <input
                  type="checkbox"
                  checked={remotePreference}
                  onChange={(e) => setRemotePreference(e.target.checked)}
                  className="w-4 h-4 rounded bg-surface-container border-hairline text-secondary focus:ring-2 focus:ring-secondary cursor-pointer flex-shrink-0"
                />
                <span className="font-mono-micro text-mono-micro uppercase">
                  Prioritize Remote &amp; Hybrid
                </span>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-error-container/20 hover:bg-error-container/30 text-error border border-error/30 transition text-body-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
            >
              <span className="material-symbols-outlined text-[16px]">logout</span>
              <span>Sign Out</span>
            </button>

            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface border border-hairline transition text-body-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-primary-container text-on-primary font-bold text-body-sm hover:brightness-110 active:scale-95 transition shadow-glow-primary disabled:opacity-60"
              >
                {saving ? 'Updating...' : 'Save Profile'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
