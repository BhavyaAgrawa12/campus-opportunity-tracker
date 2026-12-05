import React, { useState, useEffect } from 'react';
import { api } from '../api/client';

function formatRelativeTime(isoString) {
  if (!isoString) return '24h Auto';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export default function UrgencyTicker({
  canSync = false,
  opportunities = [],
  onSelectOpportunity,
  onSyncCompleted,
}) {
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(seconds => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState('Idle');
  const [lastSyncTime, setLastSyncTime] = useState('24h Auto');

  useEffect(() => {
    api.getScraperStatus()
      .then((res) => {
        if (res?.last_run_at) {
          setLastSyncTime(formatRelativeTime(res.last_run_at));
        }
      })
      .catch(() => {});
  }, []);

  // Find opportunities with nearest deadlines
  const urgentItems = opportunities
    .filter((opp) => opp.deadline)
    .map((opp) => {
      const today = new Date();
      const deadDate = new Date(opp.deadline);
      const diffMs = deadDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      const diffHours = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60)));
      return { ...opp, diffDays, diffHours, diffMs };
    })
    .filter((opp) => opp.diffMs > 0)
    .sort((a, b) => a.diffMs - b.diffMs)
    .slice(0, 4);

  const handleInstantSync = async () => {
    setSyncing(true);
    setSyncStatus('Scraping...');
    try {
      const result = await api.triggerScrape();
      if (result.status === "in_progress") {
        setSyncStatus("Sync already running");
        setCooldown(10);
        return;
      }
      setCooldown(result.cooldown_seconds ?? 300);
      setSyncStatus('Updated');
      setLastSyncTime('Just now');
      if (onSyncCompleted) onSyncCompleted();
    } catch (err) {
      if (err.status === 429) setCooldown(err.retryAfter || 300);
      setSyncStatus(err.status === 401 ? 'Sign in req' : err.status === 429 ? 'Cooling down' : 'Sync error');
    } finally {
      setTimeout(() => {
        setSyncing(false);
        setSyncStatus('Idle');
      }, 3000);
    }
  };

  return (
    <section
      aria-label="Upcoming deadlines ticker"
      className="w-full max-w-full bg-surface-container-lowest border-y border-hairline px-3 sm:px-4 lg:px-8 py-2 overflow-hidden"
    >
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2.5 sm:gap-3 w-full min-w-0">
        {/* Left side: Live Countdown Ticker Chips */}
        <div role="region" tabIndex={0} aria-label="Upcoming deadlines" className="flex items-center gap-2 overflow-x-auto w-full lg:w-auto lg:flex-1 min-w-0 py-0.5">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-surface-container-high text-primary flex-shrink-0 border border-hairline text-xs">
            <span className="material-symbols-outlined text-[14px] animate-pulse">
              timer
            </span>
            <span className="font-mono-micro text-mono-micro uppercase tracking-wider font-semibold whitespace-nowrap">
              T-MINUS:
            </span>
          </div>

          {urgentItems.length === 0 ? (
            <div className="text-body-sm text-on-surface-variant font-mono-micro px-2 py-1 truncate min-w-0">
              All deadlines stable. Monitoring feeds...
            </div>
          ) : (
            urgentItems.map((item) => {
              const isCrit = item.diffDays <= 2;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectOpportunity && onSelectOpportunity(item)}
                  className="group flex items-center gap-2 px-2.5 py-1 rounded-lg bg-surface-container-low hover:bg-surface-container transition-all cursor-pointer flex-shrink-0 border border-hairline shadow-sm max-w-[230px] sm:max-w-[260px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  <span className="flex h-2 w-2 relative flex-shrink-0">
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full ${
                        isCrit ? 'bg-primary-container' : 'bg-secondary'
                      } opacity-75`}
                    ></span>
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        isCrit ? 'bg-primary-container' : 'bg-secondary'
                      }`}
                    ></span>
                  </span>
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span className="font-body-sm text-xs sm:text-body-sm font-medium text-on-surface group-hover:text-primary transition truncate">
                      {item.title}
                    </span>
                    {isCrit && (
                      <span className="font-mono-micro text-[10px] px-1 py-0.5 rounded bg-primary-container text-on-primary font-bold flex-shrink-0 leading-none">
                        URGENT
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono-code text-xs font-bold tracking-tight flex-shrink-0 whitespace-nowrap ${
                      isCrit ? 'text-primary' : 'text-on-surface-variant'
                    }`}
                  >
                    {item.diffDays <= 1
                      ? `${item.diffHours}h left`
                      : `${item.diffDays}d left`}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Right side: Sync engine status & instant trigger button */}
        <div className="flex items-center justify-between lg:justify-end gap-2.5 sm:gap-3.5 w-full lg:w-auto flex-shrink-0 pt-1.5 lg:pt-0 border-t border-hairline/40 lg:border-t-0">
          <div className="flex items-center gap-1.5 px-2 py-0.5 sm:py-1 rounded bg-surface-container-low border border-hairline text-xs min-w-0">
            <span className="relative flex h-2 w-2 flex-shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-tertiary"></span>
            </span>
            <span className="font-mono-micro text-mono-micro text-on-surface-variant truncate">
              {syncStatus !== 'Idle' ? (
                <span className={syncStatus.includes('err') || syncStatus.includes('Sign') ? 'text-error font-semibold' : 'text-primary font-semibold'}>
                  {syncStatus}
                </span>
              ) : (
                <>
                  Synced <span className="text-tertiary font-semibold">{lastSyncTime}</span>
                </>
              )}
            </span>
          </div>

          {canSync && (<button
            type="button"
            onClick={handleInstantSync}
            disabled={syncing || cooldown > 0}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-primary border border-hairline transition-all text-mono-micro font-mono-micro uppercase text-xs whitespace-nowrap flex-shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            title="Refresh public web sources"
          >
            <span
              className={`material-symbols-outlined text-[14px] ${
                syncing ? 'animate-spin text-primary' : 'text-secondary'
              }`}
            >
              sync
            </span>
            <span>{syncing ? 'Ingesting...' : cooldown ? `Sync in ${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, '0')}` : 'Refresh web sources'}</span>
          </button>)}
        </div>
      </div>
    </section>
  );
}
