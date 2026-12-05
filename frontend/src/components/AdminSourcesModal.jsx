import { useDialogFocus } from '../utils/useDialogFocus';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';

export default function AdminSourcesModal({ isOpen, onClose }) {
  const dialogFocus = useDialogFocus();
  const [activeTab, setActiveTab] = useState('sources'); // 'sources' | 'logs'
  const [sources, setSources] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [togglingSource, setTogglingSource] = useState(null);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    loadData();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeTab, onClose]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === 'sources') {
        const data = await api.getSources();
        setSources(data || []);
      } else {
        const logData = await api.getScraperLogs();
        setLogs(logData || []);
      }
    } catch (err) {
      console.error('Failed to load scraper admin data:', err);
      setError(err.message || 'Could not load admin telemetry.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (sourceName) => {
    setTogglingSource(sourceName);
    setError(null);
    try {
      const res = await api.toggleScraperSource(sourceName);
      setMessage(res.message);
      setSources((prev) =>
        prev.map((s) =>
          s.name === sourceName ? { ...s, status: res.source_status } : s
        )
      );
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error('Failed to toggle source:', err);
      if (err.status === 401 || err.status === 403) {
        setError('Admin permissions are required to enable or pause crawler sources.');
      } else {
        setError(err.message || 'Failed to update source state.');
      }
    } finally {
      setTogglingSource(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
    >
      <div
        ref={dialogFocus} tabIndex={-1} role="dialog"
        aria-modal="true"
        aria-labelledby="admin-console-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-low border border-hairline rounded-2xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto overflow-x-hidden"
      >
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 pb-4 border-b border-hairline min-w-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-primary-container/20 border border-primary-container/30 text-primary flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-[20px]">shield</span>
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="admin-console-title" className="font-headline-md text-base sm:text-headline-md font-bold text-on-surface wrap-anywhere">
                Admin Console &amp; Crawler Governance
              </h2>
              <p className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant wrap-anywhere">
                PRD §FR-9: Administrative Controls &amp; Execution Logs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin console"
            className="min-h-9 min-w-9 p-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface border border-hairline transition flex-shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap gap-2 mt-4 pb-2 border-b border-hairline">
          <button
            type="button"
            onClick={() => setActiveTab('sources')}
            className={`px-3 py-1.5 rounded-lg font-mono-micro text-mono-micro uppercase transition ${
              activeTab === 'sources'
                ? 'bg-surface-container-high text-primary font-bold border border-hairline'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Sources Governance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-3 py-1.5 rounded-lg font-mono-micro text-mono-micro uppercase transition ${
              activeTab === 'logs'
                ? 'bg-surface-container-high text-primary font-bold border border-hairline'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Audit History Logs
          </button>
        </div>

        {message && (
          <div role="status" className="mt-3 p-3 bg-tertiary-container/20 border border-tertiary/40 text-tertiary rounded-xl text-body-sm flex items-start gap-2 min-w-0">
            <span className="material-symbols-outlined text-[16px] flex-shrink-0 mt-0.5">check_circle</span>
            <span className="wrap-anywhere min-w-0">{message}</span>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-3 p-3 bg-error-container/20 border border-error/40 text-error rounded-xl text-body-sm flex items-start gap-2 min-w-0">
            <span className="material-symbols-outlined text-[16px] flex-shrink-0 mt-0.5">error</span>
            <span className="wrap-anywhere min-w-0">{error}</span>
          </div>
        )}

        {/* Body */}
        <div className="mt-4 min-w-0">
          {loading ? (
            <div className="py-12 text-center text-mono-micro text-on-surface-variant">
              Loading administration telemetry...
            </div>
          ) : activeTab === 'sources' ? (
            <div className="space-y-3 min-w-0">
              {sources.map((src) => {
                const isActive = src.status === 'active';
                return (
                  <div
                    key={src.id || src.name}
                    className="p-3.5 sm:p-4 rounded-xl bg-surface-container border border-hairline flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full flex-shrink-0 ${
                            isActive ? 'bg-tertiary animate-pulse' : 'bg-outline'
                          }`}
                        />
                        <h4 className="font-body-md font-bold text-on-surface capitalize truncate">
                          {src.name.replace(/_/g, ' ')}
                        </h4>
                        <span className="font-mono-micro text-mono-micro px-1.5 py-0.5 rounded bg-surface-container-highest text-on-surface-variant border border-hairline uppercase flex-shrink-0">
                          {src.type}
                        </span>
                      </div>
                      <p className="font-mono-micro text-mono-micro text-on-surface-variant mt-1 truncate max-w-full">
                        {src.url || 'Internal RFC822 IMAP Extractor'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggle(src.name)}
                      disabled={togglingSource === src.name}
                      className={`px-3 py-1.5 rounded-lg font-mono-micro text-mono-micro font-bold border transition flex-shrink-0 disabled:opacity-60 ${
                        isActive
                          ? 'bg-tertiary-container/20 text-tertiary border-tertiary/40'
                          : 'bg-surface-container-high text-on-surface-variant border-hairline'
                      }`}
                    >
                      {togglingSource === src.name ? 'SAVING...' : isActive ? 'ENABLED' : 'PAUSED'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto w-full">
              <table className="w-full text-left font-mono-micro text-mono-micro">
                <thead className="bg-surface-container text-on-surface-variant uppercase border-b border-hairline sticky top-0">
                  <tr>
                    <th className="py-2 px-3 whitespace-nowrap">Time</th>
                    <th className="py-2 px-3 whitespace-nowrap">Source</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Found</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Added</th>
                    <th className="py-2 px-3 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {logs.map((log, i) => {
                    const hasError = (typeof log.errors === 'number' && log.errors > 0) || Boolean(log.error_detail);
                    return (
                      <tr key={log.id || i} className="hover:bg-surface-container transition">
                        <td className="py-2 px-3 text-on-surface whitespace-nowrap">
                          {log.started_at ? new Date(log.started_at).toLocaleTimeString() : 'N/A'}
                        </td>
                        <td className="py-2 px-3 text-secondary capitalize whitespace-nowrap">
                          {(log.source_name || log.source_id || 'System').replace(/_/g, ' ')}
                        </td>
                        <td className="py-2 px-3 text-right">{log.records_found ?? 0}</td>
                        <td className="py-2 px-3 text-right text-tertiary">+{log.records_added ?? 0}</td>
                        <td className="py-2 px-3">
                          {hasError ? (
                            <span
                              className="text-error truncate max-w-[160px] block"
                              title={log.error_detail || `${log.errors} error(s)`}
                            >
                              {log.error_detail || `${log.errors} error(s)`}
                            </span>
                          ) : (
                            <span className="text-tertiary whitespace-nowrap">Success</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-hairline flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-hairline transition text-body-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
