import { useDialogFocus } from '../utils/useDialogFocus';
import React, { useState, useEffect } from 'react';
import { safeHttpUrl } from '../utils/url';

const STATUS_OPTIONS = [
  { value: 'saved', label: 'Saved / Radar' },
  { value: 'applied', label: 'Applied' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'interview', label: 'Interview' },
  { value: 'selected', label: 'Selected / Offer' },
  { value: 'rejected', label: 'Rejected / Archived' },
];

export default function OpportunityDetailModal({
  opportunity,
  onClose,
  isSaved,
  onToggleSave,
  application,
  onSaveApplication,
  user,
  onDeleteOpportunity,
  matchScore = 0,
  matchedSkills = [],
}) {
  const dialogFocus = useDialogFocus();
  const [currentStatus, setCurrentStatus] = useState(application ? application.status : 'saved');
  const [notes, setNotes] = useState(application ? application.notes || '' : '');
  const [savingTracking, setSavingTracking] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setCurrentStatus(application ? application.status : 'saved');
    setNotes(application ? application.notes || '' : '');
    setSuccessMessage('');
    setErrorMessage('');
    setConfirmDelete(false);
  }, [opportunity?.id, application]);

  useEffect(() => {
    if (!opportunity) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [opportunity, onClose]);

  if (!opportunity) return null;

  const {
    id,
    title,
    organization,
    category,
    description,
    domain,
    location,
    deadline,
    event_date,
    skills = [],
    is_paid,
    eligibility,
    prize,
    team_size,
    mode,
    source,
    application_url,
    source_url,
  } = opportunity;
  const collegeMail = opportunity.source === 'college_email';
  const eligible = user?.role === 'student' && user.email.toLowerCase().endsWith('@poornima.edu.in');
  const applyUrl = collegeMail ? `/api/opportunities/${opportunity.id}/college-mail` : safeHttpUrl(application_url);


  const handleDelete = async () => {
    setDeleting(true);
    setErrorMessage('');
    try {
      if (onDeleteOpportunity) {
        await onDeleteOpportunity(id);
      }
      onClose();
    } catch (err) {
      setErrorMessage(err.message || 'Failed to delete opportunity');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleUpdateApplication = async () => {
    setSavingTracking(true);
    setSuccessMessage('');
    setErrorMessage('');
    try {
      if (onSaveApplication) {
        await onSaveApplication(id, currentStatus, notes);
      }
      setSuccessMessage('Pipeline status updated.');
      setTimeout(() => setSuccessMessage(''), 2500);
    } catch (err) {
      console.error('Failed to save application status:', err);
      setErrorMessage(err.message || 'Could not update pipeline status.');
    } finally {
      setSavingTracking(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
    >
      <div
        ref={dialogFocus} tabIndex={-1} role="dialog"
        aria-modal="true"
        aria-labelledby="opp-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-low border border-hairline rounded-2xl max-w-3xl w-full p-4 sm:p-7 shadow-2xl relative max-h-[92vh] overflow-y-auto overflow-x-hidden"
      >
        {/* Top Header Bar */}
        <div className="flex items-start justify-between gap-3 sm:gap-4 pb-4 border-b border-hairline min-w-0">
          <div className="flex flex-col gap-1 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded font-mono-micro text-mono-micro uppercase tracking-wider font-semibold bg-surface-container-high text-secondary border border-hairline">
                OP-{id ? String(id).slice(0, 6) : 'SPEC'}
              </span>
              <span className="px-2 py-0.5 rounded font-mono-micro text-mono-micro uppercase font-semibold bg-primary-container/20 text-primary border border-primary-container/40">
                {category}
              </span>
              {source && (
                <span className="px-1.5 py-0.5 rounded font-mono-micro text-mono-micro bg-surface-container-highest text-on-surface-variant border border-hairline uppercase">
                  SRC: {source}
                </span>
              )}
              {matchScore > 0 && (
                <span className="px-2 py-0.5 rounded-full font-mono-micro text-mono-micro font-bold bg-secondary-container/20 text-secondary border border-secondary/40 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]">auto_awesome</span>
                  <span>{matchScore}% Profile Match</span>
                </span>
              )}
            </div>

            <h2
              id="opp-detail-title"
              className="font-headline-lg text-lg sm:text-headline-lg font-bold text-on-surface mt-1.5 wrap-anywhere leading-snug"
            >
              {title}
            </h2>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-on-surface-variant text-xs sm:text-body-sm font-medium min-w-0">
              <span className="flex items-center gap-1 min-w-0 max-w-full">
                <span className="material-symbols-outlined text-[16px] sm:text-[17px] text-secondary flex-shrink-0">
                  corporate_fare
                </span>
                <span className="text-on-surface font-semibold truncate">{organization}</span>
              </span>
              <span className="text-on-surface-variant/60" aria-hidden="true">•</span>
              <span className="flex items-center gap-1 min-w-0 max-w-full">
                <span className="material-symbols-outlined text-[15px] sm:text-[16px] text-on-surface-variant flex-shrink-0">
                  pin_drop
                </span>
                <span className="truncate">{location || 'Remote / Hybrid'}</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close opportunity details"
            className="min-h-9 min-w-9 p-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface border border-hairline transition flex-shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* High-Density Spec Strip */}
        <div className="my-4 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 min-w-0">
          <div className="p-2.5 sm:p-3 rounded-xl bg-surface-container border border-hairline flex flex-col min-w-0 overflow-hidden">
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase truncate">
              COMP / PRIZE
            </span>
            <span
              className="font-mono-code text-xs sm:text-mono-code text-secondary font-bold truncate mt-0.5"
              title={prize ? prize : is_paid ? 'Paid' : 'Unpaid / Open'}
            >
              {prize ? prize : is_paid ? 'Paid' : 'Unpaid / Open'}
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-surface-container border border-hairline flex flex-col min-w-0 overflow-hidden">
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase truncate">
              DEADLINE
            </span>
            <span className="font-mono-code text-xs sm:text-mono-code text-primary font-bold truncate mt-0.5">
              {deadline || 'Rolling / Open'}
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-surface-container border border-hairline flex flex-col min-w-0 overflow-hidden">
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase truncate">
              EVENT DATE
            </span>
            <span className="font-mono-code text-xs sm:text-mono-code text-on-surface font-medium truncate mt-0.5">
              {event_date || 'N/A'}
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-surface-container border border-hairline flex flex-col min-w-0 overflow-hidden">
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase truncate">
              TEAM / MODE
            </span>
            <span className="font-mono-code text-xs sm:text-mono-code text-on-surface font-medium truncate mt-0.5">
              {team_size || mode || 'Individual'}
            </span>
          </div>
        </div>

        {/* Match Breakdown Callout if user profile exists */}
        {user && matchScore > 0 && (
          <div className="mb-4 p-3.5 rounded-xl bg-surface-container-high/60 border border-secondary/30 flex flex-col gap-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <span className="font-mono-micro text-mono-micro text-secondary font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] flex-shrink-0">psychology</span>
                <span>Candidate Profile Alignment</span>
              </span>
              <span className="font-mono-code text-mono-code text-secondary font-bold flex-shrink-0">
                {matchScore} / 100 PTS
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-body-sm">
              <span className="text-on-surface-variant font-mono-micro text-[11px]">
                Matched Skills:
              </span>
              {matchedSkills.length > 0 ? (
                matchedSkills.map((s, i) => (
                  <span
                    key={i}
                    className="font-mono-micro text-mono-micro px-2 py-0.5 rounded bg-secondary-container/20 text-secondary border border-secondary/30 font-semibold max-w-full truncate"
                  >
                    {s}
                  </span>
                ))
              ) : (
                <span className="font-mono-micro text-mono-micro text-on-surface-variant">
                  General domain match ({domain || user.domain})
                </span>
              )}
            </div>
          </div>
        )}

        {/* Eligibility & Skills */}
        {(eligibility || (skills && skills.length > 0)) && (
          <div className="mb-4 space-y-2.5 min-w-0">
            {eligibility && (
              <div className="text-body-sm min-w-0">
                <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase block mb-0.5">
                  Eligibility Criteria:
                </span>
                <p className="text-on-surface font-medium wrap-anywhere">{eligibility}</p>
              </div>
            )}

            {skills && skills.length > 0 && (
              <div className="min-w-0">
                <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase block mb-1">
                  Required / Tagged Skills:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {skills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="font-mono-micro text-mono-micro px-2.5 py-0.5 rounded-md bg-surface-container-high text-on-surface border border-hairline max-w-full truncate"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Full Opportunity Description */}
        <div className="mb-5 space-y-1.5 min-w-0">
          <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase tracking-wider block">
            Opportunity Description &amp; Requirements:
          </span>
          <div className="p-3.5 sm:p-4 rounded-xl bg-surface-container border border-hairline text-on-surface font-body-md text-xs sm:text-body-md whitespace-pre-line leading-relaxed max-h-60 overflow-y-auto overflow-x-hidden wrap-anywhere">
            {description || 'No detailed description provided by crawler.'}
          </div>
        </div>

        {/* Pipeline & Application Tracking Box */}
        <div className="mb-5 p-3.5 sm:p-4 rounded-xl bg-surface-container-high/40 border border-hairline space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <span className="font-mono-micro text-mono-micro text-primary font-bold uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">view_kanban</span>
              <span>Application Pipeline Status</span>
            </span>
            {successMessage && (
              <span className="font-mono-micro text-mono-micro text-tertiary">
                {successMessage}
              </span>
            )}
          </div>

          {errorMessage && (
            <div role="alert" className="p-2.5 rounded-lg bg-error-container/20 border border-error/40 text-error text-xs wrap-anywhere">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
            <div className="min-w-0">
              <label htmlFor="detail-stage-select" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                Stage
              </label>
              <select
                id="detail-stage-select"
                value={currentStatus}
                onChange={(e) => setCurrentStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-surface-container-highest border border-hairline text-on-surface text-body-sm focus:outline-none focus:border-secondary capitalize"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 min-w-0">
              <label htmlFor="detail-notes-input" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                Memo / Personal Notes
              </label>
              <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                <input
                  id="detail-notes-input"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Applied via referral, round 1 pending..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-surface-container-highest border border-hairline text-on-surface text-body-sm focus:outline-none focus:border-secondary"
                />
                <button
                  type="button"
                  onClick={handleUpdateApplication}
                  disabled={savingTracking}
                  className="px-3.5 py-2 rounded-lg bg-primary-container text-on-primary font-semibold text-body-sm hover:brightness-110 transition flex-shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  {savingTracking ? 'Saving...' : 'Update'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-hairline min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleSave(opportunity)}
              className={`flex items-center gap-1.5 min-h-9 px-3.5 py-2 rounded-lg border border-hairline transition text-xs sm:text-body-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                isSaved
                  ? 'bg-secondary-container/20 text-secondary border-secondary/40'
                  : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">
                {isSaved ? 'bookmark_added' : 'bookmark'}
              </span>
              <span>{isSaved ? 'Saved in Cockpit' : 'Save to Radar'}</span>
            </button>

            {user?.role === 'admin' && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="min-h-9 px-3 py-2 rounded-lg bg-error-container text-on-error-container font-semibold text-xs sm:text-body-sm hover:brightness-110 transition disabled:opacity-60"
                  >
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-9 px-2.5 py-2 rounded-lg bg-surface-container-high text-on-surface-variant text-xs sm:text-body-sm"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex items-center gap-1.5 min-h-9 px-3 py-2 rounded-lg bg-error-container/20 text-error hover:bg-error-container/30 border border-error/30 transition text-xs sm:text-body-sm"
                  title="Remove invalid or stale scraped record"
                >
                  <span className="material-symbols-outlined text-[16px]">delete</span>
                  <span>Delete</span>
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {!collegeMail && safeHttpUrl(source_url) && (
              <a
                href={safeHttpUrl(source_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-on-surface-variant hover:text-on-surface text-xs sm:text-body-sm font-mono-micro flex items-center gap-1 transition py-1.5"
              >
                <span>Raw Source</span>
                <span className="material-symbols-outlined text-[14px]">open_in_new</span>
              </a>
            )}

            {applyUrl && (
              <a
                href={applyUrl}
                onClick={event => {
                event.stopPropagation();
                if (collegeMail && !eligible) {
                  event.preventDefault();
                  window.alert('Only students with a @poornima.edu.in email can apply to college nominations. Sign in with your college email.');
                }
              }}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 min-h-9 px-4 sm:px-5 py-2 rounded-lg bg-primary-container text-on-primary font-bold text-xs sm:text-body-sm hover:brightness-110 active:scale-95 transition shadow-glow-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                <span>{collegeMail ? "Open college Gmail" : "Direct Application Portal"}</span>
                <span className="material-symbols-outlined text-[17px]">arrow_outward</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
