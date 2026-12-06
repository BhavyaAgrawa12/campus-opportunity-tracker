import React from 'react';

const CATEGORIES = [
  { id: '', label: 'All Roles' },
  { id: 'job', label: 'Jobs' },
  { id: 'internship', label: 'Internships' },
  { id: 'hackathon', label: 'Hackathons' },
  { id: 'scholarship', label: 'Scholarships' },
  { id: 'nomination', label: 'Nominations' },
];

export default function FiltersBar({
  canViewNominations,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  selectedDomain,
  setSelectedDomain,
  selectedLocation,
  isPaidOnly,
  setIsPaidOnly,
  statusFilter = 'live',
  setStatusFilter,
  sortBy,
  setSortBy,
  onResetFilters,
}) {
  const hasActiveFilters =
    searchQuery ||
    selectedCategory ||
    selectedDomain ||
    selectedLocation ||
    isPaidOnly ||
    statusFilter !== 'live' ||
    sortBy !== 'posted_at';

  return (
    <div className="board-filters bg-surface-container-low border border-hairline rounded-xl p-3 sm:p-4 shadow-sm space-y-2.5 sm:space-y-3 w-full max-w-full min-w-0 overflow-hidden">
      {/* Top row: Search input + Sorting + Live/Expired Filter */}
      <div className="flex flex-col md:flex-row gap-2.5 sm:gap-3 items-stretch md:items-center justify-between w-full min-w-0">
        {/* Search */}
        <div className="relative flex-1 w-full min-w-0">
          <span className="material-symbols-outlined text-[17px] text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
            search
          </span>
          <input
            type="text"
            aria-label="Search opportunities by role, company, or skill"
            placeholder="Search roles, companies, or skills..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-w-0 pl-9 pr-9 py-2 text-xs sm:text-body-sm bg-surface-container border border-hairline rounded-lg text-on-surface focus:outline-none focus:border-secondary placeholder:text-on-surface-variant/60"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface transition rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <span className="material-symbols-outlined text-[16px] block">close</span>
            </button>
          )}
        </div>

        {/* Status Pills: Live vs All vs Expired */}
        <div
          role="group"
          aria-label="Opportunity status filter"
          className="flex items-center gap-1 bg-surface-container-highest p-1 rounded-lg border border-hairline w-full md:w-auto justify-between sm:justify-center flex-shrink-0 min-w-0"
        >
          <button
            type="button"
            aria-pressed={statusFilter === 'live'}
            onClick={() => setStatusFilter('live')}
            className={`flex-1 sm:flex-none px-2 sm:px-3 py-1 rounded font-mono-micro text-[11px] sm:text-mono-micro uppercase transition text-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              statusFilter === 'live'
                ? 'bg-secondary-container text-on-secondary font-bold shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Live Only
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'all'}
            onClick={() => setStatusFilter('all')}
            className={`flex-1 sm:flex-none px-2 sm:px-3 py-1 rounded font-mono-micro text-[11px] sm:text-mono-micro uppercase transition text-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              statusFilter === 'all'
                ? 'bg-surface-container-high text-on-surface font-bold'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            All Feeds
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'expired'}
            onClick={() => setStatusFilter('expired')}
            className={`flex-1 sm:flex-none px-2 sm:px-3 py-1 rounded font-mono-micro text-[11px] sm:text-mono-micro uppercase transition text-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              statusFilter === 'expired'
                ? 'bg-surface-container-high text-on-surface font-bold'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Expired
          </button>
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-1.5 sm:gap-2 w-full md:w-auto flex-shrink-0 min-w-0">
          <label
            htmlFor="feed-sort-select"
            className="font-mono-micro text-[11px] sm:text-mono-micro text-on-surface-variant uppercase hidden sm:inline flex-shrink-0"
          >
            Sort:
          </label>
          <select
            id="feed-sort-select"
            aria-label="Sort opportunities"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full md:w-auto min-w-0 px-2.5 py-2 text-xs sm:text-body-sm bg-surface-container border border-hairline rounded-lg text-on-surface focus:outline-none focus:border-secondary font-mono-micro"
          >
            <option value="posted_at" className="bg-surface-container">Recently Ingested</option>
            <option value="match" className="bg-surface-container">Best Profile Match</option>
            <option value="deadline" className="bg-surface-container">Closing Soonest</option>
            <option value="title" className="bg-surface-container">Role Title (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Bottom row: Category chips + Paid toggle + Clear filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-hairline w-full min-w-0">
        {/* Category Pills (horizontally scrollable on mobile) */}
        <div role="region" tabIndex={0} aria-label="Category filters" className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto min-w-0 pb-1 sm:pb-0">
          {CATEGORIES.filter(cat => canViewNominations || cat.id !== 'nomination').map((cat) => {
            const isCatActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isCatActive}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] sm:text-mono-micro font-mono-micro uppercase transition flex-shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                  isCatActive
                    ? 'bg-primary-container text-on-primary font-bold shadow-sm'
                    : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-hairline'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Filters control options */}
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 w-full sm:w-auto flex-shrink-0">
          {selectedDomain && (
            <button
              type="button"
              onClick={() => setSelectedDomain && setSelectedDomain('')}
              className="px-2 py-1 rounded-md bg-secondary-container/20 border border-secondary/40 text-secondary font-mono-micro text-[10px] sm:text-mono-micro flex items-center gap-1 max-w-full truncate"
              title="Clear domain filter"
            >
              <span className="truncate">Domain: {selectedDomain}</span>
              <span className="material-symbols-outlined text-[13px] flex-shrink-0">close</span>
            </button>
          )}
          {/* Paid / Stipend toggle */}
          <label className="flex items-center gap-2 text-xs sm:text-body-sm text-on-surface-variant hover:text-on-surface cursor-pointer select-none min-h-8">
            <input
              type="checkbox"
              checked={isPaidOnly}
              onChange={(e) => setIsPaidOnly(e.target.checked)}
              className="w-4 h-4 rounded bg-surface-container border-hairline text-secondary focus:ring-2 focus:ring-secondary cursor-pointer"
            />
            <span className="font-mono-micro text-[11px] sm:text-mono-micro uppercase whitespace-nowrap">
              Paid Only
            </span>
          </label>

          {/* Reset button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-[11px] sm:text-mono-micro text-primary hover:underline flex items-center gap-1 flex-shrink-0 min-h-8 px-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <span className="material-symbols-outlined text-[14px]">refresh</span>
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
