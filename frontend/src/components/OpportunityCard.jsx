import { useAuth } from '../context/AuthContext';
import React from 'react';
import { safeHttpUrl } from '../utils/url';

const CATEGORY_COLORS = {
  hackathon: 'bg-purple-200 text-purple-950 border-purple-800/40',
  job: 'bg-blue-200 text-blue-950 border-blue-800/40',
  internship: 'bg-emerald-200 text-emerald-950 border-emerald-800/40',
  scholarship: 'bg-amber-200 text-amber-950 border-amber-800/40',
  nomination: 'bg-rose-200 text-rose-950 border-rose-800/40',
  workshop: 'bg-cyan-200 text-cyan-950 border-cyan-800/40',
  competition: 'bg-indigo-200 text-indigo-950 border-indigo-800/40',
  default: 'bg-surface-container text-on-surface-variant border-hairline',
};

const STAGE_OPTIONS = [
  { id: 'saved', label: 'Saved' },
  { id: 'applied', label: 'Applied' },
  { id: 'shortlisted', label: 'Shortlisted' },
  { id: 'interview', label: 'Interview' },
  { id: 'selected', label: 'Selected' },
  { id: 'rejected', label: 'Rejected' },
];

export default function OpportunityCard({
  opportunity,
  isSaved,
  onToggleSave,
  onSelect,
  applicationStatus,
  onUpdateStatus,
  matchScore = 0,
  matchedSkills = [],
}) {
  const { user } = useAuth();
  const {
    title,
    organization,
    category,
    location,
    deadline,
    skills = [],
    is_paid,
    prize,
    source,
    application_url,
  } = opportunity;
  const collegeMail = opportunity.source === 'college_email';
  const eligible = user?.role === 'student' && user.email.toLowerCase().endsWith('@poornima.edu.in');
  const applyUrl = collegeMail ? `/api/opportunities/${opportunity.id}/college-mail` : safeHttpUrl(application_url);


  // Days remaining calculation
  let daysRemaining = null;
  let isClosingSoon = false;
  let isPast = false;

  if (deadline) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const deadDate = new Date(deadline);
    deadDate.setHours(0, 0, 0, 0);
    const diffTime = deadDate.getTime() - today.getTime();
    daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (daysRemaining < 0) {
      isPast = true;
    } else if (daysRemaining <= 7) {
      isClosingSoon = true;
    }
  }

  const categoryStyle = CATEGORY_COLORS[category] || CATEGORY_COLORS.default;

  return (
    <article className="opportunity-card group relative bg-surface-container-low hover:bg-surface-container rounded-xl border border-hairline hover:border-hairline/80 p-3.5 sm:p-5 shadow-sm hover:shadow-bento-card transition-all duration-200 flex flex-col justify-between w-full max-w-full min-w-0 overflow-hidden">
      <div className="min-w-0 w-full">
        {/* Top Header: Source, Category, Match Score & Bookmark */}
        <div className="flex items-start justify-between gap-2 mb-2.5 sm:mb-3 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
            <span
              className={`px-2 py-0.5 text-[10px] sm:text-mono-micro font-mono-micro rounded border capitalize font-semibold flex-shrink-0 ${categoryStyle}`}
            >
              {category}
            </span>

            {source && (
              <span className="px-1.5 py-0.5 text-[10px] sm:text-mono-micro font-mono-micro rounded bg-surface-container-high text-on-surface-variant border border-hairline uppercase truncate max-w-[100px]">
                {source}
              </span>
            )}

            {isClosingSoon && (
              <span className="px-1.5 py-0.5 text-[10px] sm:text-mono-micro font-mono-micro font-bold bg-primary-container/20 text-primary border border-primary-container/40 rounded flex items-center gap-1 flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-container animate-ping" />
                <span>{daysRemaining === 0 ? 'Today' : `${daysRemaining}d left`}</span>
              </span>
            )}

            {isPast && (
              <span className="px-1.5 py-0.5 text-[10px] sm:text-mono-micro font-mono-micro rounded bg-surface-container-highest text-on-surface-variant border border-hairline flex-shrink-0">
                Expired
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {matchScore > 0 && (
              <div
                className="flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full bg-secondary-container/15 border border-secondary/30 text-secondary font-mono-micro text-[10px] sm:text-mono-micro font-bold flex-shrink-0"
                title={`${matchScore}% Match`}
              >
                <span className="material-symbols-outlined text-[12px] sm:text-[13px]">
                  auto_awesome
                </span>
                <span>{matchScore}%</span>
              </div>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(opportunity);
              }}
              aria-label={isSaved ? `Remove ${title} from saved` : `Save ${title}`}
              aria-pressed={isSaved}
              className={`min-h-8 min-w-8 p-1.5 rounded-lg border transition flex-shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                isSaved
                  ? 'bg-secondary-container/20 text-secondary border-secondary/40'
                  : 'bg-surface-container-high border-hairline text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest'
              }`}
              title={isSaved ? 'Remove from saved' : 'Save opportunity'}
            >
              <span className="material-symbols-outlined text-[16px] sm:text-[17px]">
                {isSaved ? 'bookmark_added' : 'bookmark'}
              </span>
            </button>
          </div>
        </div>

        {/* Title & Organization */}
        <button
          type="button"
          onClick={() => onSelect(opportunity)}
          className="cursor-pointer group/title w-full text-left min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <h3 className="font-headline-md text-sm sm:text-headline-md font-bold text-on-surface group-hover/title:text-primary transition line-clamp-2 leading-snug wrap-anywhere">
            {title}
          </h3>
          <div className="flex items-center gap-1.5 text-on-surface-variant text-xs sm:text-body-sm mt-1 min-w-0 w-full">
            <span className="material-symbols-outlined text-[14px] sm:text-[15px] text-secondary flex-shrink-0">
              corporate_fare
            </span>
            <span className="font-medium text-on-surface truncate min-w-0">
              {organization}
            </span>
          </div>
        </button>

        {/* Location, Mode & Compensation Spec Row */}
        <div className="grid grid-cols-2 gap-2 my-3 p-2 rounded-lg bg-surface-container border border-hairline text-body-sm min-w-0 w-full">
          <div className="flex flex-col min-w-0 overflow-hidden">
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase truncate">
              Location
            </span>
            <div className="flex items-center gap-1 mt-0.5 min-w-0">
              <span className="material-symbols-outlined text-[14px] text-on-surface-variant flex-shrink-0">
                pin_drop
              </span>
              <span
                className="font-body-sm text-xs sm:text-body-sm text-on-surface truncate font-medium min-w-0"
                title={location || 'Remote / Hybrid'}
              >
                {location || 'Remote / Hybrid'}
              </span>
            </div>
          </div>

          <div className="flex flex-col min-w-0 overflow-hidden">
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase truncate">
              Comp / Value
            </span>
            <span
              className="font-mono-code text-xs sm:text-mono-code text-secondary font-semibold truncate block mt-0.5 min-w-0"
              title={prize ? prize : is_paid ? 'Paid' : 'Open / Unpaid'}
            >
              {prize ? prize : is_paid ? 'Paid' : 'Open / Unpaid'}
            </span>
          </div>
        </div>

        {/* Skills Chips */}
        {skills && skills.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3 min-w-0 w-full overflow-hidden">
            {skills.slice(0, 4).map((skill, index) => {
              const isMatch = (matchedSkills || []).some(
                (ms) => ms.toLowerCase() === skill.toLowerCase()
              );
              return (
                <span
                  key={index}
                  className={`px-2 py-0.5 text-[10px] sm:text-mono-micro font-mono-micro rounded border transition truncate max-w-[160px] ${
                    isMatch
                      ? 'bg-secondary-container/20 text-secondary border-secondary/40 font-semibold'
                      : 'bg-surface-container-high text-on-surface-variant border-hairline'
                  }`}
                >
                  {skill}
                </span>
              );
            })}
            {skills.length > 4 && (
              <span className="px-1.5 py-0.5 text-[10px] sm:text-mono-micro font-mono-micro text-on-surface-variant">
                +{skills.length - 4}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer: Pipeline Status Selector & Direct Action */}
      <div className="pt-3 border-t border-outline/40 flex flex-wrap items-center justify-between gap-2 min-w-0 w-full">
        {/* Quick Pipeline Status Dropdown */}
        <div className="flex items-center gap-1.5 flex-none max-w-full">
          <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase hidden sm:inline flex-shrink-0">
            Status:
          </span>
          <select
            aria-label={`Pipeline status for ${title}`}
            value={applicationStatus || ''}
            onChange={(e) => {
              e.stopPropagation();
              if (onUpdateStatus && e.target.value) {
                onUpdateStatus(opportunity.id, e.target.value);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="text-[11px] sm:text-mono-micro font-mono-micro py-1.5 px-2 bg-surface-container-high border border-hairline rounded-md text-on-surface focus:outline-none focus:border-secondary cursor-pointer capitalize min-w-[12ch] max-w-full"
          >
            <option value="" disabled className="bg-surface-container text-on-surface-variant">
              Pipeline...
            </option>
            {STAGE_OPTIONS.map((st) => (
              <option
                key={st.id}
                value={st.id}
                className="bg-surface-container text-on-surface"
              >
                {st.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => onSelect(opportunity)}
            className="min-h-8 px-2.5 py-1 rounded-md bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs sm:text-body-sm font-medium border border-hairline transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            Details
          </button>

          <a
            href={
              applyUrl ||
              safeHttpUrl(opportunity.source_url) ||
              `https://www.google.com/search?q=${encodeURIComponent(`${title} ${organization} careers`)}`
            }
            target="_blank"
            rel="noopener noreferrer"
            onClick={event => {
                event.stopPropagation();
                if (collegeMail && !eligible) {
                  event.preventDefault();
                  window.alert('Only students with a @poornima.edu.in email can apply to college nominations. Sign in with your college email.');
                }
              }}
            aria-label={`Open application portal for ${title}`}
            className="apply-link min-h-8 min-w-8 p-1.5 rounded-md bg-surface-container-high hover:bg-primary-container hover:text-on-primary text-secondary border border-hairline transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            title="Open application portal"
          >
            <strong className="px-1 text-xs">Apply</strong>
            <span className="material-symbols-outlined text-[16px] block">
              arrow_outward
            </span>
          </a>
        </div>
      </div>
    </article>
  );
}
