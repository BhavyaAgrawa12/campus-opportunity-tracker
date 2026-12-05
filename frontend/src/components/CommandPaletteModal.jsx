import { useDialogFocus } from '../utils/useDialogFocus';
import React, { useState, useEffect, useRef } from 'react';

export default function CommandPaletteModal({
  isOpen,
  onClose,
  opportunities = [],
  onSelectOpportunity,
}) {
  const dialogFocus = useDialogFocus('input');
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
    }
  }, [isOpen]);

  // Escape handler (⌘K toggle is handled in App.jsx)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filtered = opportunities
    .filter((opp) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      const text = `${opp.title} ${opp.organization} ${(opp.skills || []).join(' ')} ${opp.category} ${opp.domain || ''}`.toLowerCase();
      return text.includes(q);
    })
    .slice(0, 8);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-start justify-center pt-8 sm:pt-20 p-3 sm:p-4"
    >
      <div
        ref={dialogFocus} tabIndex={-1} role="dialog"
        aria-modal="true"
        aria-label="Quick search opportunities"
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-low border border-hairline rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Search Input Bar */}
        <div className="p-3.5 sm:p-4 border-b border-hairline flex items-center gap-2.5 sm:gap-3 min-w-0">
          <span className="material-symbols-outlined text-[20px] text-secondary flex-shrink-0">
            search
          </span>
          <input
            ref={inputRef}
            type="text"
            aria-label="Search opportunities by role, company, or skill"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a role, company, or skill (e.g. Stripe, AI, Python)..."
            className="flex-1 min-w-0 bg-transparent text-on-surface font-body-md text-sm sm:text-body-md focus:outline-none placeholder:text-on-surface-variant/60"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="font-mono-micro text-mono-micro px-2 py-0.5 rounded bg-surface-container-highest text-on-surface-variant border border-hairline flex-shrink-0 hover:text-on-surface"
          >
            ESC
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-96 overflow-y-auto overflow-x-hidden p-2 divide-y divide-hairline">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-on-surface-variant font-mono-micro text-body-sm wrap-anywhere px-4">
              No matching opportunities found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((opp) => (
              <button
                key={opp.id}
                type="button"
                onClick={() => {
                  onSelectOpportunity(opp);
                  onClose();
                }}
                className="w-full text-left p-3 rounded-lg hover:bg-surface-container transition cursor-pointer flex items-center justify-between gap-3 group min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-body-sm font-semibold text-on-surface group-hover:text-primary transition truncate min-w-0">
                      {opp.title}
                    </span>
                    <span className="font-mono-micro text-[10px] px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant uppercase flex-shrink-0">
                      {opp.category}
                    </span>
                  </div>
                  <span className="text-[12px] text-on-surface-variant truncate mt-0.5">
                    {opp.organization} • {opp.location || 'Remote'}
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {opp.matchScore > 0 && (
                    <span className="font-mono-micro text-mono-micro px-2 py-0.5 rounded-full bg-secondary-container/20 text-secondary border border-secondary/30 font-bold">
                      {opp.matchScore}%
                    </span>
                  )}
                  {opp.deadline && (
                    <span className="hidden sm:inline font-mono-micro text-mono-micro text-primary">
                      {opp.deadline}
                    </span>
                  )}
                  <span className="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:text-on-surface group-hover:translate-x-0.5 transition">
                    chevron_right
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer Hotkey Info */}
        <div className="p-2.5 bg-surface-container-lowest border-t border-hairline flex flex-wrap items-center justify-between gap-2 font-mono-micro text-mono-micro text-on-surface-variant px-4">
          <span>Click or press Enter to inspect</span>
          <span>{filtered.length} results displayed</span>
        </div>
      </div>
    </div>
  );
}
