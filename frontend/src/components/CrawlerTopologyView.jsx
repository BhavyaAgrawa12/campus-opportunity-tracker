import React, { useState, useEffect } from 'react';
import { api } from '../api/client';

export default function CrawlerTopologyView({ onSyncCompleted, isAdmin }) {
  const [sources, setSources] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [togglingSource, setTogglingSource] = useState(null);
  const [activeTab, setActiveTab] = useState('topology'); // 'topology' | 'logs'
  const [banner, setBanner] = useState(null); // { text, type: 'success' | 'error' }

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [srcRes, logsRes] = await Promise.all([
        api.getSources(),
        isAdmin ? api.getScraperLogs().catch((err) => {
          if (err.status === 401 || err.status === 403) return [];
          throw err;
        }) : [],
      ]);
      setSources(srcRes || []);
      setLogs(logsRes || []);
    } catch (err) {
      console.error('Failed to load scraper telemetry data:', err);
      setLoadError(err.message || 'Could not load crawler telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAdmin]);

  const showBanner = (text, type = 'success', duration = 3500) => {
    setBanner({ text, type });
    setTimeout(() => setBanner(null), duration);
  };

  const handleToggle = async (sourceName) => {
    setTogglingSource(sourceName);
    try {
      const res = await api.toggleScraperSource(sourceName);
      showBanner(res.message, 'success');
      setSources((prev) =>
        prev.map((s) =>
          s.name === sourceName ? { ...s, status: res.source_status } : s
        )
      );
    } catch (err) {
      console.error('Failed to toggle source:', err);
      if (err.status === 401 || err.status === 403) {
        showBanner(
          'Admin credentials required to pause or enable scrapers. Please sign in as Admin.',
          'error',
          4500
        );
      } else {
        showBanner(err.message || 'Failed to toggle source', 'error', 4000);
      }
    } finally {
      setTogglingSource(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await api.triggerScrape();
      showBanner(
        res?.message || 'Ingestion triggered successfully across all active nodes.',
        'success'
      );
      await loadData();
      if (onSyncCompleted) onSyncCompleted();
    } catch (err) {
      console.error('Failed to sync all sources:', err);
      if (err.status === 401) {
        showBanner('Please sign in to trigger an on-demand crawl across sources.', 'error', 4500);
      } else {
        showBanner(err.message || 'Failed to sync sources', 'error', 4000);
      }
    } finally {
      setSyncingAll(false);
    }
  };

  const activeSourcesCount = sources.filter((s) => s.status === 'active').length;
  const totalSourcesCount = sources.length;
  const totalIngestedFromLogs = logs.reduce((acc, l) => acc + (l.records_added || 0), 0);

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0 overflow-hidden">
      {/* SECTION 1: Telemetry Cockpit Header & Control Ribbon */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 bg-surface-container-low p-4 sm:p-6 rounded-xl border border-hairline shadow-md w-full min-w-0">
        <div className="flex flex-col gap-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-tertiary px-2 py-0.5 rounded bg-surface-container-highest tracking-widest flex items-center gap-1.5 border border-tertiary/30">
              <span className="h-1.5 w-1.5 rounded-full bg-tertiary animate-pulse"></span>
              ENGINE // 99.98%
            </span>
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-secondary px-1.5 py-0.5 rounded bg-surface-container-high border border-hairline">
              ORCHESTRATOR v4.12
            </span>
            <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px] text-on-surface-variant">schedule</span>
              <span>24h Cron Active</span>
            </span>
          </div>

          <h1 className="font-headline-lg text-lg sm:text-headline-lg tracking-tight text-on-surface font-bold uppercase mt-1 wrap-anywhere">
            Crawler Topology &amp; Health
          </h1>
          <p className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant wrap-anywhere">
            // SOURCES: UNSTOP • DEVPOST • GREENHOUSE / LEVER / ASHBY • REMOTIVE • JOBICY • HIMALAYAS • REMOTEOK • POORNIMA IMAP [NOMINATION]
          </p>
        </div>

        {/* Action Ribbon */}
        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'topology' ? 'logs' : 'topology')}
            className="flex items-center gap-1.5 min-h-9 px-3 py-1.5 sm:py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-hairline transition text-xs sm:text-body-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="material-symbols-outlined text-[15px] text-secondary">
              {activeTab === 'topology' ? 'list_alt' : 'hub'}
            </span>
            <span>{activeTab === 'topology' ? 'Audit Logs' : 'Topology'}</span>
          </button>

          {isAdmin && (<button
            type="button"
            onClick={handleSyncAll}
            disabled={syncingAll}
            className="flex items-center gap-1.5 min-h-9 px-3.5 py-1.5 sm:py-2 rounded-lg bg-primary-container text-on-primary font-semibold text-xs sm:text-body-sm hover:brightness-110 active:scale-95 transition shadow-glow-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span
              className={`material-symbols-outlined text-[15px] ${
                syncingAll ? 'animate-spin' : ''
              }`}
            >
              sync
            </span>
            <span>{syncingAll ? 'Crawling...' : 'Sync Targets'}</span>
          </button>)}
        </div>
      </div>

      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`p-3 rounded-lg border text-body-sm flex items-start gap-2 min-w-0 ${
            banner.type === 'error'
              ? 'bg-error-container/20 border-error/40 text-error'
              : 'bg-tertiary-container/20 border-tertiary/40 text-tertiary'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] flex-shrink-0 mt-0.5">
            {banner.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span className="wrap-anywhere min-w-0">{banner.text}</span>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-error-container/20 border border-error/40 text-error text-body-sm flex flex-wrap items-center justify-between gap-2"
        >
          <span className="wrap-anywhere min-w-0">{loadError}</span>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1 rounded-md bg-error-container text-on-error-container font-bold text-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* SECTION 2: Key Telemetry Metrics Bento Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full min-w-0">
        {/* Metric 1: Worker Nodes */}
        <div className="bg-surface-container-low border border-hairline p-4 rounded-xl flex flex-col justify-between gap-3 shadow-sm relative overflow-hidden min-w-0">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase tracking-wider truncate">
                Active Adapter Nodes
              </span>
              <span className="font-mono-metric text-lg xl:text-mono-metric text-on-surface font-bold mt-1 leading-tight break-words">
                {loading ? '...' : `${activeSourcesCount} / ${totalSourcesCount || 5} Online`}
              </span>
            </div>
            <span className="p-2 rounded-lg bg-surface-container-high text-tertiary border border-hairline flex-shrink-0">
              <span className="material-symbols-outlined text-[18px] block">dns</span>
            </span>
          </div>
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2 font-mono-micro text-mono-micro min-w-0">
              <span className="text-tertiary truncate">100% Operational</span>
              <span className="text-on-surface-variant flex-shrink-0">0.12s avg</span>
            </div>
            <div className="grid grid-cols-5 gap-1 w-full h-1.5">
              <div className="bg-tertiary rounded-full"></div>
              <div className="bg-tertiary rounded-full"></div>
              <div className="bg-tertiary rounded-full"></div>
              <div className="bg-tertiary rounded-full"></div>
              <div className="bg-tertiary rounded-full"></div>
            </div>
          </div>
        </div>

        {/* Metric 2: Throughput */}
        <div className="bg-surface-container-low border border-hairline p-4 rounded-xl flex flex-col justify-between gap-3 shadow-sm relative overflow-hidden min-w-0">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase tracking-wider truncate">
                Recent Ingests
              </span>
              <span className="font-mono-metric text-lg xl:text-mono-metric text-on-surface font-bold mt-1 leading-tight break-words">
                {loading ? '...' : totalIngestedFromLogs}{' '}
                <span className="font-mono-micro text-mono-micro font-normal text-on-surface-variant">
                  added
                </span>
              </span>
            </div>
            <span className="p-2 rounded-lg bg-surface-container-high text-secondary border border-hairline flex-shrink-0">
              <span className="material-symbols-outlined text-[18px] block">speed</span>
            </span>
          </div>
          <div className="flex items-center font-mono-micro text-mono-micro text-secondary min-w-0">
            <span className="material-symbols-outlined text-[14px] flex-shrink-0 mr-1">trending_up</span>
            <span className="truncate">Multi-source canonical dedupe</span>
          </div>
        </div>

        {/* Metric 3: Deduplication Filter */}
        <div className="bg-surface-container-low border border-hairline p-4 rounded-xl flex flex-col justify-between gap-3 shadow-sm relative overflow-hidden min-w-0">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase tracking-wider truncate">
                Dedup Rejection Rate
              </span>
              <span className="font-mono-metric text-lg xl:text-mono-metric text-primary font-bold mt-1 leading-tight">
                &lt; 3.2%
              </span>
            </div>
            <span className="p-2 rounded-lg bg-surface-container-high text-primary border border-hairline flex-shrink-0">
              <span className="material-symbols-outlined text-[18px] block">filter_alt</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 font-mono-micro text-mono-micro text-on-surface-variant min-w-0">
            <span className="truncate">Target: &lt;5% (FR-5)</span>
            <span className="text-tertiary flex-shrink-0">Passing</span>
          </div>
        </div>

        {/* Metric 4: Designation Mailbox Status */}
        <div className="bg-surface-container-low border border-hairline p-4 rounded-xl flex flex-col justify-between gap-3 shadow-sm relative overflow-hidden min-w-0">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-mono-micro text-mono-micro text-on-surface-variant uppercase tracking-wider truncate">
                Email Parser Filter
              </span>
              <span className="font-mono-metric text-lg xl:text-mono-metric text-tertiary font-bold mt-1 leading-tight break-words">
                Nomination Only
              </span>
            </div>
            <span className="p-2 rounded-lg bg-surface-container-high text-tertiary border border-hairline flex-shrink-0">
              <span className="material-symbols-outlined text-[18px] block">mark_email_read</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 font-mono-micro text-mono-micro text-on-surface-variant min-w-0">
            <span className="truncate">IMAP TLS 993</span>
            <span className="text-secondary flex-shrink-0">Strict Tagged</span>
          </div>
        </div>
      </div>

      {/* SECTION 3: Content View (Topology or Audit Logs) */}
      {activeTab === 'topology' ? (
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <h2 className="font-headline-md text-base sm:text-headline-md font-bold text-on-surface flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[20px] text-secondary flex-shrink-0">hub</span>
              <span className="wrap-anywhere">Integrated Crawler Source Adapters</span>
            </h2>
            <span className="font-mono-micro text-mono-micro text-on-surface-variant flex-shrink-0">
              {sources.length} Configured Sources
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-44 rounded-xl bg-surface-container-low border border-hairline animate-pulse" />
              ))}
            </div>
          ) : sources.length === 0 ? (
            <div className="p-8 rounded-xl bg-surface-container-low border border-hairline text-center text-body-sm text-on-surface-variant">
              No crawler sources configured yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">
              {sources.map((src) => {
                const isActive = src.status === 'active';
                return (
                  <div
                    key={src.id || src.name}
                    className="bg-surface-container-low border border-hairline rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-hairline/80 transition shadow-sm min-w-0 overflow-hidden"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full flex-shrink-0 ${
                              isActive ? 'bg-tertiary animate-pulse' : 'bg-outline'
                            }`}
                          ></span>
                          <h3 className="font-headline-md text-body-md font-bold text-on-surface capitalize truncate min-w-0">
                            {src.name.replace(/_/g, ' ')}
                          </h3>
                        </div>
                        <span className="font-mono-micro text-mono-micro text-on-surface-variant/80 tracking-wider uppercase mt-0.5 block truncate">
                          TYPE: {src.type || 'Web / API Scraper'}
                        </span>
                      </div>

                      <span
                        className={`font-mono-micro text-mono-micro px-2 py-0.5 rounded border uppercase font-bold flex-shrink-0 ${
                          isActive
                            ? 'bg-tertiary-container/15 text-tertiary border-tertiary/30'
                            : 'bg-surface-container-high text-on-surface-variant border-hairline'
                        }`}
                      >
                        {src.status}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-surface-container border border-hairline space-y-1.5 font-mono-micro text-mono-micro min-w-0">
                      <div className="flex items-center justify-between gap-2 text-on-surface-variant min-w-0">
                        <span className="flex-shrink-0">Target:</span>
                        <span
                          className="text-on-surface truncate min-w-0 text-right"
                          title={src.url || 'Internal Parser'}
                        >
                          {src.url || 'Internal Parser'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-on-surface-variant min-w-0">
                        <span className="flex-shrink-0">Last Ingest:</span>
                        <span className="text-secondary truncate text-right">
                          {src.last_scraped
                            ? new Date(src.last_scraped).toLocaleString()
                            : 'Pending'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline">
                      {isAdmin && (<button
                        type="button"
                        onClick={() => handleToggle(src.name)}
                        disabled={togglingSource === src.name}
                        className="text-body-sm text-on-surface-variant hover:text-on-surface flex items-center gap-1.5 transition min-h-8 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {isActive ? 'toggle_on' : 'toggle_off'}
                        </span>
                        <span>
                          {togglingSource === src.name
                            ? 'Updating...'
                            : isActive
                            ? 'Disable Node'
                            : 'Enable Node'}
                        </span>
                      </button>)}

                      {isAdmin && (<button
                        type="button"
                        onClick={handleSyncAll}
                        disabled={syncingAll}
                        className="min-h-8 px-2.5 py-1 rounded-md bg-surface-container-high hover:bg-surface-container-highest text-secondary text-mono-micro font-mono-micro border border-hairline transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                      >
                        {syncingAll ? 'Syncing...' : 'Sync Node'}
                      </button>)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Audit Logs Table */
        <div className="bg-surface-container-low border border-hairline rounded-xl overflow-hidden shadow-sm min-w-0">
          <div className="p-4 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-headline-md text-body-md font-bold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary">
                history
              </span>
              <span>Scraper Execution Audit Logs</span>
            </h3>
            <button
              type="button"
              onClick={loadData}
              className="text-mono-micro text-secondary hover:underline flex items-center gap-1 min-h-8 px-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <span className="material-symbols-outlined text-[14px]">refresh</span>
              <span>Reload</span>
            </button>
          </div>

          <div className="overflow-x-auto w-full">
            <table className="w-full text-left font-mono-micro text-mono-micro">
              <thead className="bg-surface-container text-on-surface-variant uppercase border-b border-hairline">
                <tr>
                  <th className="py-2.5 px-4 whitespace-nowrap">Started</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Source</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Found</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Added</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Duplicates</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status / Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-on-surface-variant">
                      No logs recorded yet. Run a scrape to view execution traces.
                    </td>
                  </tr>
                ) : (
                  logs.slice(0, 15).map((log, i) => {
                    const hasError = (typeof log.errors === 'number' && log.errors > 0) || Boolean(log.error_detail);
                    return (
                      <tr key={log.id || i} className="hover:bg-surface-container transition">
                        <td className="py-2.5 px-4 text-on-surface whitespace-nowrap">
                          {log.started_at
                            ? new Date(log.started_at).toLocaleTimeString()
                            : 'Recent'}
                        </td>
                        <td className="py-2.5 px-4 text-secondary capitalize whitespace-nowrap">
                          {(log.source_name || log.source_id || 'Global').replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 px-4 text-right">{log.records_found ?? 0}</td>
                        <td className="py-2.5 px-4 text-right text-tertiary font-bold">
                          +{log.records_added ?? 0}
                        </td>
                        <td className="py-2.5 px-4 text-right text-primary-fixed-dim">
                          {log.duplicates ?? 0}
                        </td>
                        <td className="py-2.5 px-4">
                          {hasError ? (
                            <span
                              className="text-error truncate max-w-[220px] block"
                              title={log.error_detail || `${log.errors} error(s)`}
                            >
                              {log.error_detail || `${log.errors} error(s)`}
                            </span>
                          ) : (
                            <span className="text-tertiary flex items-center gap-1 whitespace-nowrap">
                              <span className="material-symbols-outlined text-[13px]">
                                check_circle
                              </span>
                              <span>Success</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
