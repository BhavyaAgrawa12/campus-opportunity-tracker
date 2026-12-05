import { useDialogFocus } from '../utils/useDialogFocus';
import React, { useState, useEffect } from 'react';

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

const STAGES = [
  { id: 'saved', label: 'Saved / Radar', dotColor: 'bg-outline' },
  { id: 'applied', label: 'Applied', dotColor: 'bg-secondary' },
  { id: 'shortlisted', label: 'Shortlisted', dotColor: 'bg-primary' },
  { id: 'interview', label: 'Technical / Interview', dotColor: 'bg-primary-container' },
  { id: 'selected', label: 'Selected / Offer', dotColor: 'bg-tertiary' },
  { id: 'rejected', label: 'Archived / Rejected', dotColor: 'bg-error' },
];

export default function ApplicationTracker({
  applications = [],
  onUpdateStatus,
  onDeleteApplication,
  onSelectOpportunity,
  onCreateManualEntry,
}) {
  const memoDialog = useDialogFocus();
  const manualDialog = useDialogFocus();
  const [editingId, setEditingId] = useState(null);
  const [notesText, setNotesText] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualError, setManualError] = useState('');
  const [submittingManual, setSubmittingManual] = useState(false);
  const [manualData, setManualData] = useState({
    title: '',
    organization: '',
    category: 'job',
    status: 'applied',
    notes: '',
  });

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (editingId) setEditingId(null);
        if (manualModalOpen) {
          setManualModalOpen(false);
          setManualError('');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingId, manualModalOpen]);

  const handleStartEdit = (app) => {
    setEditingId(app.id);
    setNotesText(app.notes || '');
  };

  const handleSaveNotes = async (appId) => {
    setSavingNotes(true);
    try {
      await onUpdateStatus(appId, null, notesText);
      setEditingId(null);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleExportCSV = () => {
    if (applications.length === 0) return;
    const headers = ['Company', 'Opportunity Title', 'Category', 'Stage', 'Applied Date', 'Notes', 'Link'];
    const rows = applications.map((app) => {
      const opp = app.opportunity || {};
      return [
        opp.organization, opp.title, opp.category, app.status,
        app.applied_at ? new Date(app.applied_at).toLocaleDateString('en-IN') : '',
        app.notes, opp.application_url,
      ].map(csvCell).join(',');
    });
    const csv = [headers.join(','), ...rows].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `campus-applications-pipeline-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Group applications by stage
  const grouped = {};
  STAGES.forEach((s) => {
    grouped[s.id] = [];
  });
  applications.forEach((app) => {
    const s = app.status || 'saved';
    if (grouped[s]) {
      grouped[s].push(app);
    } else {
      grouped['saved'].push(app);
    }
  });

  // Calculate metrics
  const totalInFlight = applications.length;
  const activeInterviews = grouped['interview']?.length || 0;
  const offersSelected = grouped['selected']?.length || 0;
  const appliedCount = grouped['applied']?.length || 0;

  // Move stage left/right
  const handleShiftStage = (app, direction) => {
    const stageIds = STAGES.map((s) => s.id);
    const currentIndex = stageIds.indexOf(app.status || 'saved');
    const nextIndex = currentIndex + direction;
    if (nextIndex >= 0 && nextIndex < stageIds.length) {
      onUpdateStatus(app.id, stageIds[nextIndex]);
    }
  };

  const handleSubmitManual = async (e) => {
    e.preventDefault();
    if (!manualData.title.trim() || !manualData.organization.trim()) {
      setManualError('Please provide both a role title and company/organizer.');
      return;
    }
    setManualError('');
    setSubmittingManual(true);
    try {
      if (onCreateManualEntry) {
        await onCreateManualEntry({
          ...manualData,
          title: manualData.title.trim(),
          organization: manualData.organization.trim(),
        });
      }
      setManualModalOpen(false);
      setManualData({
        title: '',
        organization: '',
        category: 'job',
        status: 'applied',
        notes: '',
      });
    } catch (err) {
      setManualError(err.message || 'Could not create entry. Please try again.');
    } finally {
      setSubmittingManual(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0 overflow-hidden">
      {/* COCKPIT PIPELINE METRICS & ACTIONS HEADER */}
      <section className="flex flex-col gap-3 sm:gap-4 w-full min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-hairline w-full min-w-0">
          <div className="flex flex-col gap-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono-micro text-[10px] sm:text-mono-micro px-2 py-0.5 rounded-full bg-secondary/15 text-secondary tracking-widest uppercase flex items-center gap-1.5 border border-secondary/30">
                <span className="h-1.5 w-1.5 rounded-full bg-secondary animate-pulse"></span>
                Pipeline Stream
              </span>
              <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant">
                // SPRINT &apos;25
              </span>
            </div>
            <h1 className="font-headline-xl text-xl sm:text-headline-xl tracking-tight text-on-surface font-extrabold flex flex-wrap items-baseline gap-2 wrap-anywhere">
              <span>APPLICATION PIPELINE</span>
              <span className="font-mono-code text-primary font-normal text-sm sm:text-lg">
                v2.54
              </span>
            </h1>
          </div>

          {/* Action Control Group */}
          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                setManualError('');
                setManualModalOpen(true);
              }}
              className="flex items-center gap-1.5 min-h-9 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-primary-container text-on-primary font-semibold text-xs sm:text-body-sm hover:brightness-110 active:scale-95 transition shadow-glow-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <span className="material-symbols-outlined text-[16px] sm:text-[18px]">add</span>
              <span>New Entry</span>
            </button>

            {applications.length > 0 && (
              <button
                type="button"
                onClick={handleExportCSV}
                className="flex items-center gap-1.5 min-h-9 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-hairline transition text-xs sm:text-body-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                title="Export Pipeline CSV"
              >
                <span className="material-symbols-outlined text-[16px] sm:text-[18px] text-secondary">
                  download
                </span>
                <span>CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Bento Telemetry Metrics Quadrants */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 w-full min-w-0">
          {/* Metric 1: Total In Flight */}
          <div className="p-3 sm:p-4 rounded-xl bg-surface-container-low border border-hairline flex flex-col gap-1.5 sm:gap-2 relative overflow-hidden group hover:bg-surface-container transition-all min-w-0">
            <div className="flex items-center justify-between gap-1 min-w-0">
              <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase tracking-wider truncate min-w-0">
                Total In Flight
              </span>
              <span className="material-symbols-outlined text-[16px] sm:text-[18px] text-secondary flex-shrink-0">
                flight_takeoff
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 min-w-0">
              <span className="font-mono-metric text-lg sm:text-mono-metric font-bold text-on-surface">
                {totalInFlight}
              </span>
              <span className="font-mono-micro text-[10px] sm:text-mono-micro text-tertiary">
                active
              </span>
            </div>
            <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
              <div
                className="bg-secondary h-full transition-all"
                style={{ width: `${Math.min(100, totalInFlight * 10)}%` }}
              ></div>
            </div>
          </div>

          {/* Metric 2: Active Interviews */}
          <div className="p-3 sm:p-4 rounded-xl bg-surface-container-low border border-hairline flex flex-col gap-1.5 sm:gap-2 relative overflow-hidden group hover:bg-surface-container transition-all min-w-0">
            <div className="flex items-center justify-between gap-1 min-w-0">
              <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase tracking-wider truncate min-w-0">
                Interviews
              </span>
              <span className="h-2 w-2 rounded-full bg-primary-container animate-ping flex-shrink-0"></span>
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 min-w-0">
              <span className="font-mono-metric text-lg sm:text-mono-metric font-bold text-primary">
                {activeInterviews.toString().padStart(2, '0')}
              </span>
              <span className="font-mono-micro text-[10px] sm:text-mono-micro text-primary">
                Active
              </span>
            </div>
            <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
              <div
                className="bg-primary-container h-full transition-all"
                style={{ width: `${Math.min(100, activeInterviews * 25)}%` }}
              ></div>
            </div>
          </div>

          {/* Metric 3: Offers / Selected */}
          <div className="p-3 sm:p-4 rounded-xl bg-surface-container-low border border-hairline flex flex-col gap-1.5 sm:gap-2 relative overflow-hidden group hover:bg-surface-container transition-all min-w-0">
            <div className="flex items-center justify-between gap-1 min-w-0">
              <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase tracking-wider truncate min-w-0">
                Offers
              </span>
              <span className="material-symbols-outlined text-[16px] sm:text-[18px] text-tertiary flex-shrink-0">
                military_tech
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 min-w-0">
              <span className="font-mono-metric text-lg sm:text-mono-metric font-bold text-tertiary">
                {offersSelected.toString().padStart(2, '0')}
              </span>
              <span className="font-mono-micro text-[10px] sm:text-mono-micro px-1.5 py-0.5 rounded bg-tertiary-container/30 text-tertiary">
                Selected
              </span>
            </div>
            <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
              <div
                className="bg-tertiary h-full transition-all"
                style={{ width: `${Math.min(100, offersSelected * 33)}%` }}
              ></div>
            </div>
          </div>

          {/* Metric 4: Applied Velocity */}
          <div className="p-3 sm:p-4 rounded-xl bg-surface-container-low border border-hairline flex flex-col gap-1.5 sm:gap-2 relative overflow-hidden group hover:bg-surface-container transition-all min-w-0">
            <div className="flex items-center justify-between gap-1 min-w-0">
              <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant uppercase tracking-wider truncate min-w-0">
                Submissions
              </span>
              <span className="material-symbols-outlined text-[16px] sm:text-[18px] text-on-surface-variant flex-shrink-0">
                speed
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 min-w-0">
              <span className="font-mono-metric text-lg sm:text-mono-metric font-bold text-on-surface">
                {appliedCount}
              </span>
              <span className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant">
                sent
              </span>
            </div>
            <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
              <div
                className="bg-secondary-container h-full transition-all"
                style={{ width: `${Math.min(100, appliedCount * 15)}%` }}
              ></div>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile Swipe Hint */}
      <div className="xl:hidden flex flex-wrap items-center justify-between gap-2 text-mono-micro text-[11px] text-on-surface-variant px-1">
        <span className="flex items-center gap-1">
          <span className="material-symbols-outlined text-[14px]">swipe</span>
          <span>Swipe horizontally across 6 stage lanes</span>
        </span>
        <span>{applications.length} applications</span>
      </div>

      {/* 6 Kanban Columns (Horizontal Swipable on mobile, Grid on desktop) */}
      <div role="region" tabIndex={0} aria-label="Application stages" className="flex xl:grid xl:grid-cols-6 gap-3 items-start overflow-x-auto pb-4 snap-x snap-mandatory w-full max-w-full min-w-0">
        {STAGES.map((stage, stageIdx) => {
          const items = grouped[stage.id] || [];
          return (
            <div
              key={stage.id}
              className="bg-surface-container-lowest border border-hairline rounded-xl flex flex-col w-[84vw] sm:w-[300px] xl:w-auto flex-shrink-0 snap-center min-w-0 overflow-hidden"
            >
              {/* Lane Header */}
              <div className="p-3 border-b border-hairline flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${stage.dotColor}`}></span>
                  <span className="font-mono-micro text-mono-micro font-bold uppercase tracking-wider text-on-surface truncate min-w-0">
                    {stage.label}
                  </span>
                </div>
                <span className="font-mono-micro text-mono-micro px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant flex-shrink-0">
                  {items.length}
                </span>
              </div>

              {/* Lane Body Cards */}
              <div className="p-2 space-y-2.5 min-h-[140px] max-h-[700px] overflow-y-auto overflow-x-hidden">
                {items.length === 0 ? (
                  <div className="py-8 text-center text-mono-micro text-on-surface-variant text-[11px]">
                    No items in this lane
                  </div>
                ) : (
                  items.map((app) => {
                    const opp = app.opportunity || {};
                    const isFirstLane = stageIdx === 0;
                    const isLastLane = stageIdx === STAGES.length - 1;
                    return (
                      <div
                        key={app.id}
                        className="p-3 rounded-lg bg-surface-container-low hover:bg-surface-container border border-hairline transition shadow-sm flex flex-col justify-between group min-w-0 w-full overflow-hidden"
                      >
                        <div className="min-w-0 w-full">
                          {/* Role Title */}
                          <button
                            type="button"
                            disabled={!opp.id}
                            onClick={() => onSelectOpportunity && opp.id && onSelectOpportunity(opp)}
                            className="w-full text-left font-body-sm font-semibold text-on-surface hover:text-primary transition cursor-pointer line-clamp-2 leading-snug wrap-anywhere rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                          >
                            {opp.title || 'Untitled Role'}
                          </button>

                          {/* Company */}
                          <div className="flex items-center gap-1.5 text-on-surface-variant text-[11px] mt-1 font-mono-micro min-w-0 w-full">
                            <span className="material-symbols-outlined text-[13px] text-secondary flex-shrink-0">
                              corporate_fare
                            </span>
                            <span className="truncate min-w-0">{opp.organization || 'Direct'}</span>
                          </div>

                          {/* Notes Preview */}
                          {app.notes && (
                            <div className="mt-2 p-1.5 rounded bg-surface-container-highest/60 text-on-surface-variant text-[11px] italic line-clamp-2 border border-hairline wrap-anywhere">
                              &ldquo;{app.notes}&rdquo;
                            </div>
                          )}
                        </div>

                        {/* Bottom Actions: Stage shift arrows + Memo button + Delete */}
                        <div className="pt-2.5 mt-2 border-t border-hairline flex items-center justify-between gap-1">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={isFirstLane}
                              onClick={() => handleShiftStage(app, -1)}
                              aria-label="Move application to previous stage"
                              className="min-h-7 min-w-7 p-1 rounded hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                              title="Shift lane left"
                            >
                              <span className="material-symbols-outlined text-[15px]">
                                arrow_back
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isLastLane}
                              onClick={() => handleShiftStage(app, 1)}
                              aria-label="Move application to next stage"
                              className="min-h-7 min-w-7 p-1 rounded hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                              title="Shift lane right"
                            >
                              <span className="material-symbols-outlined text-[15px]">
                                arrow_forward
                              </span>
                            </button>
                          </div>

                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(app)}
                              aria-label="Edit notes"
                              className="min-h-7 min-w-7 p-1 rounded hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                              title="Edit memo / notes"
                            >
                              <span className="material-symbols-outlined text-[15px]">
                                edit_note
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onDeleteApplication(app.id)}
                              aria-label="Remove application from pipeline"
                              className="min-h-7 min-w-7 p-1 rounded hover:bg-surface-container-high text-on-surface-variant hover:text-error transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                              title="Remove from tracking"
                            >
                              <span className="material-symbols-outlined text-[15px]">
                                delete
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Memo Notes Modal */}
      {editingId && (
        <div
          onClick={() => setEditingId(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            ref={memoDialog} tabIndex={-1} role="dialog"
            aria-modal="true"
            aria-labelledby="memo-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-low border border-hairline rounded-xl max-w-md w-full p-5 shadow-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden"
          >
            <h3 id="memo-modal-title" className="text-body-md font-bold text-on-surface mb-2 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-secondary">
                edit_note
              </span>
              <span>Application Memo & Interview Notes</span>
            </h3>
            <textarea
              rows={4}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder="e.g. Completed online assessment, interview scheduled for Friday 3 PM..."
              className="w-full p-3 rounded-lg bg-surface-container-highest border border-hairline text-on-surface text-body-sm focus:outline-none focus:border-secondary resize-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface-variant text-body-sm hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingNotes}
                onClick={() => handleSaveNotes(editingId)}
                className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary font-semibold text-body-sm hover:brightness-110 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                {savingNotes ? 'Saving...' : 'Save Memo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Entry Modal */}
      {manualModalOpen && (
        <div
          onClick={() => {
            setManualModalOpen(false);
            setManualError('');
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            ref={manualDialog} tabIndex={-1} role="dialog"
            aria-modal="true"
            aria-labelledby="manual-entry-title"
            onSubmit={handleSubmitManual}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-low border border-hairline rounded-xl max-w-md w-full p-5 shadow-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden"
          >
            <h3 id="manual-entry-title" className="text-body-md font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary">
                add_task
              </span>
              <span>Record Manual Application Entry</span>
            </h3>

            {manualError && (
              <div role="alert" className="mb-3 p-2.5 rounded-lg bg-error-container/20 border border-error/40 text-error text-xs wrap-anywhere">
                {manualError}
              </div>
            )}

            <div className="space-y-3 text-body-sm">
              <div>
                <label htmlFor="manual-role-title" className="block text-mono-micro text-on-surface-variant uppercase mb-1">
                  Role / Opportunity Title *
                </label>
                <input
                  id="manual-role-title"
                  type="text"
                  required
                  value={manualData.title}
                  onChange={(e) => setManualData({ ...manualData, title: e.target.value })}
                  placeholder="e.g. Associate Software Engineer"
                  className="w-full px-3 py-2 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary"
                />
              </div>

              <div>
                <label htmlFor="manual-org" className="block text-mono-micro text-on-surface-variant uppercase mb-1">
                  Company / Organizer *
                </label>
                <input
                  id="manual-org"
                  type="text"
                  required
                  value={manualData.organization}
                  onChange={(e) => setManualData({ ...manualData, organization: e.target.value })}
                  placeholder="e.g. Google India / Unstop Hackathon"
                  className="w-full px-3 py-2 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label htmlFor="manual-category" className="block text-mono-micro text-on-surface-variant uppercase mb-1">
                    Category
                  </label>
                  <select
                    id="manual-category"
                    value={manualData.category}
                    onChange={(e) => setManualData({ ...manualData, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary"
                  >
                    <option value="job">Job</option>
                    <option value="internship">Internship</option>
                    <option value="hackathon">Hackathon</option>
                    <option value="scholarship">Scholarship</option>
                    <option value="nomination">Nomination</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label htmlFor="manual-stage" className="block text-mono-micro text-on-surface-variant uppercase mb-1">
                    Initial Stage
                  </label>
                  <select
                    id="manual-stage"
                    value={manualData.status}
                    onChange={(e) => setManualData({ ...manualData, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary"
                  >
                    {STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="manual-notes" className="block text-mono-micro text-on-surface-variant uppercase mb-1">
                  Memo / Tracking Notes
                </label>
                <textarea
                  id="manual-notes"
                  rows={2}
                  value={manualData.notes}
                  onChange={(e) => setManualData({ ...manualData, notes: e.target.value })}
                  placeholder="e.g. Applied via college drive portal..."
                  className="w-full px-3 py-2 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary resize-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setManualModalOpen(false);
                  setManualError('');
                }}
                className="px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface-variant text-body-sm hover:text-on-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingManual}
                className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary font-semibold text-body-sm hover:brightness-110 disabled:opacity-60"
              >
                {submittingManual ? 'Creating...' : 'Create Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
