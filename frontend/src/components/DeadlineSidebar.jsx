import React from 'react';

export default function DeadlineSidebar({ opportunities = [], onSelectOpportunity }) {
  // Filter and sort items with valid deadlines
  const upcoming = opportunities
    .filter((opp) => opp.deadline)
    .map((opp) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const deadDate = new Date(opp.deadline);
      deadDate.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((deadDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return { ...opp, diffDays };
    })
    .filter((opp) => opp.diffDays >= 0)
    .sort((a, b) => a.diffDays - b.diffDays)
    .slice(0, 6);

  return (
    <aside
      aria-label="Upcoming deadlines"
      className="bg-surface-container-low border border-hairline rounded-xl p-4 sm:p-5 shadow-sm space-y-3 w-full max-w-full min-w-0 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-hairline min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-lg bg-primary-container/20 text-primary border border-primary-container/30 flex items-center justify-center flex-shrink-0">
            <span className="material-symbols-outlined text-[16px]">timer</span>
          </div>
          <div className="min-w-0">
            <h3 className="font-headline-md text-body-md font-bold text-on-surface break-words">
              Upcoming Deadlines
            </h3>
            <p className="font-mono-micro text-mono-micro text-on-surface-variant break-words">
              Expiring opportunities radar
            </p>
          </div>
        </div>
        <span className="font-mono-micro text-mono-micro px-1.5 py-0.5 rounded bg-surface-container-high text-primary flex-shrink-0 border border-hairline">
          RADAR
        </span>
      </div>

      {upcoming.length === 0 ? (
        <div className="py-8 text-center text-mono-micro text-on-surface-variant text-[12px]">
          No deadlines approaching in the next 30 days.
        </div>
      ) : (
        <div className="space-y-2 min-w-0">
          {upcoming.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectOpportunity(item)}
              className="w-full text-left group p-2.5 rounded-lg border border-hairline hover:border-hairline/80 hover:bg-surface-container transition cursor-pointer flex items-center justify-between gap-2 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <div className="pr-1 min-w-0 flex-1">
                <p className="text-body-sm font-semibold text-on-surface group-hover:text-primary transition break-words">
                  {item.title}
                </p>
                <p className="font-mono-micro text-mono-micro text-on-surface-variant break-words mt-0.5">
                  {item.organization}
                </p>
              </div>

              <div className="text-right flex-shrink-0">
                <span
                  className={`inline-block px-2 py-0.5 rounded font-mono-micro text-mono-micro font-bold whitespace-nowrap ${
                    item.diffDays <= 2
                      ? 'bg-primary-container text-on-primary animate-pulse'
                      : item.diffDays <= 5
                      ? 'bg-primary-container/20 text-primary border border-primary-container/40'
                      : 'bg-surface-container-high text-on-surface-variant border border-hairline'
                  }`}
                >
                  {item.diffDays === 0
                    ? 'Today'
                    : `${item.diffDays}d left`}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
