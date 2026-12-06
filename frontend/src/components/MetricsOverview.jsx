import React from 'react';

export default function MetricsOverview({
  counts = {},
  activeCategory,
  onSelectCategory,
  statusFilter = 'live',
}) {
  const getCount = (liveVal, totalVal, expiredVal) => {
    if (statusFilter === 'live') return liveVal ?? totalVal ?? 0;
    if (statusFilter === 'expired') return expiredVal ?? 0;
    return totalVal ?? 0;
  };

  const cards = [
    {
      id: null,
      label: 'All Opportunities',
      count: getCount(counts.liveTotal, counts.total, counts.expiredTotal),
      icon: 'explore',
      color: 'text-secondary',
      accentBg: 'bg-secondary',
    },
    {
      id: 'hackathon',
      label: 'Hackathons',
      count: getCount(counts.liveHackathons, counts.hackathons, counts.expiredHackathons),
      icon: 'trophy',
      color: 'text-purple-800',
      accentBg: 'bg-purple-500',
    },
    {
      id: 'internship',
      label: 'Internships',
      count: getCount(counts.liveInternships, counts.internships, counts.expiredInternships),
      icon: 'auto_awesome',
      color: 'text-tertiary',
      accentBg: 'bg-tertiary',
    },
    {
      id: 'job',
      label: 'Full-time Jobs',
      count: getCount(counts.liveJobs, counts.jobs, counts.expiredJobs),
      icon: 'work',
      color: 'text-primary',
      accentBg: 'bg-primary-container',
    },
    {
      id: 'scholarship',
      label: 'Scholarships',
      count: getCount(counts.liveScholarships, counts.scholarships, counts.expiredScholarships),
      icon: 'school',
      color: 'text-amber-800',
      accentBg: 'bg-amber-500',
    },
  ];

  const total = cards[0].count;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px rounded-xl overflow-hidden border border-hairline bg-surface-container-high sm:gap-3 sm:overflow-visible sm:border-0 sm:bg-transparent w-full max-w-full min-w-0">
      {cards.map((card, idx) => {
        const isSelected =
          activeCategory === card.id || (!activeCategory && card.id === null);
        const isFirst = idx === 0;

        return (
          <button
            key={card.label}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectCategory(card.id)}
            className={`px-2.5 py-1.5 sm:p-4 sm:rounded-xl sm:border text-left transition-all relative overflow-hidden group flex gap-x-2 flex-wrap items-center justify-between sm:flex-col sm:items-stretch min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              isFirst ? 'col-span-2 sm:col-span-1' : ''
            } ${
              isSelected
                ? 'bg-surface-container border-secondary/50 sm:shadow-glow-secondary'
                : 'bg-surface-container-low hover:bg-surface-container border-hairline'
            }`}
          >
            <div className="flex items-center justify-between min-w-0 gap-1 sm:w-full">
              <span className="font-mono-micro text-[11px] sm:text-mono-micro uppercase sm:tracking-wider text-on-surface-variant group-hover:text-on-surface transition min-w-0">
                {card.label}
              </span>
              <span className={`material-symbols-outlined hidden sm:inline-block text-[18px] ${card.color} flex-shrink-0`}>
                {card.icon}
              </span>
            </div>

            <div className="flex items-baseline gap-1.5 sm:gap-2 sm:mt-2 min-w-0">
              <span className="font-mono-metric text-lg sm:text-mono-metric font-bold text-on-surface">
                {card.count}
              </span>
              <span className="hidden sm:inline font-mono-micro text-mono-micro text-on-surface-variant capitalize truncate">
                {statusFilter}
              </span>
            </div>

            {/* Glowing Accent Indicator Stripe */}
            <div className="w-full bg-surface-container-highest h-0.5 rounded-full overflow-hidden mt-1 sm:mt-3">
              <div
                className={`h-full transition-[width] ${card.accentBg}`}
                style={{ width: total > 0 ? `${Math.min(100, 100 * card.count / total)}%` : '0%' }}
              ></div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
