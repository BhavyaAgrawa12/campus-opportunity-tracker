import { useDialogFocus } from '../utils/useDialogFocus';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function EmailSyncModal({ isOpen, onClose, onSyncComplete }) {
  const dialogFocus = useDialogFocus();
  const { user } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [syncingDemo, setSyncingDemo] = useState(false);
  const [syncingAccountId, setSyncingAccountId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [submittingAccount, setSubmittingAccount] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  // New account form
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    email: user?.email || '',
    username: user?.email || '',
    password: '',
    provider: 'gmail',
    imap_server: 'imap.gmail.com',
    imap_port: 993,
    mailbox_folder: 'Nomination',
  });

  useEffect(() => {
    if (!isOpen) return;
    setMessage(null);
    setError(null);
    setConfirmDeleteId(null);
    loadAccounts();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, user, onClose]);

  const loadAccounts = async () => {
    try {
      setLoading(true);
      setRequiresAuth(false);
      const data = await api.getEmailAccounts();
      setAccounts(data || []);
    } catch (err) {
      if (err.status === 401) {
        setRequiresAuth(true);
        setAccounts([]);
      } else {
        console.error('Failed to load email accounts:', err);
        setError(err.message || 'Could not load connected email accounts.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSync = async () => {
    setSyncingDemo(true);
    setMessage(null);
    setError(null);
    try {
      const res = await api.syncDemoEmail();
      const added = res?.data?.records_added ?? res?.ingested ?? 0;
      const dups = res?.data?.duplicates ?? 0;
      setMessage(
        res?.message ||
          `Simulation Ingested: ${added} new (${dups} duplicates) opportunities parsed strictly from Poornima [Nomination] tagged emails.`
      );
      if (onSyncComplete) onSyncComplete();
    } catch (err) {
      if (err.status === 401) {
        setError('Please sign in first to ingest placement mailbox emails.');
      } else {
        setError(err.message || 'Failed to simulate email ingest');
      }
    } finally {
      setSyncingDemo(false);
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmittingAccount(true);
    try {
      await api.createEmailAccount(formData);
      setShowForm(false);
      setFormData({
        email: '',
        username: '',
        password: '',
        provider: 'gmail',
        imap_server: 'imap.gmail.com',
        imap_port: 993,
        mailbox_folder: 'Nomination',
      });
      setMessage('Mailbox connected. Tag filter set to [Nomination].');
      loadAccounts();
    } catch (err) {
      if (err.status === 401) {
        setError('Please sign in first to connect an IMAP mailbox.');
      } else {
        setError(err.message || 'Failed to connect email account');
      }
    } finally {
      setSubmittingAccount(false);
    }
  };

  const handleDeleteAccount = async (id) => {
    setError(null);
    try {
      await api.deleteEmailAccount(id);
      setConfirmDeleteId(null);
      setMessage('Mailbox disconnected.');
      loadAccounts();
    } catch (err) {
      setError(err.message || 'Failed to delete account');
    }
  };

  const handleSyncAccount = async (id) => {
    setSyncingAccountId(id);
    setMessage(null);
    setError(null);
    try {
      const res = await api.syncEmailAccount(id);
      const count = res?.data?.records_added ?? res?.ingested ?? 0;
      setMessage(
        res?.message || `Mailbox synced: Ingested ${count} new [Nomination] tagged opportunities.`
      );
      if (onSyncComplete) onSyncComplete();
      loadAccounts();
    } catch (err) {
      setError(err.message || 'Failed to fetch from IMAP mailbox');
    } finally {
      setSyncingAccountId(null);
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
        aria-labelledby="email-sync-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-low border border-hairline rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto overflow-x-hidden"
      >
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 pb-4 border-b border-hairline min-w-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-tertiary-container/20 border border-tertiary/30 text-tertiary flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-[20px]">mark_email_read</span>
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="email-sync-title" className="font-headline-md text-base sm:text-headline-md font-bold text-on-surface wrap-anywhere">
                Designated Mailbox Ingestion
              </h2>
              <p className="font-mono-micro text-[10px] sm:text-mono-micro text-on-surface-variant wrap-anywhere">
                PRD §FR-4: Restricted Tracking Strictly to [Nomination] Tagged Emails
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mailbox modal"
            className="min-h-9 min-w-9 p-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface border border-hairline transition flex-shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Status Notification */}
        {message && (
          <div role="status" className="mt-4 p-3 bg-tertiary-container/20 border border-tertiary/40 text-tertiary rounded-xl text-body-sm flex items-start gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] flex-shrink-0 mt-0.5">check_circle</span>
            <span className="wrap-anywhere min-w-0">{message}</span>
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4 p-3 bg-error-container/20 border border-error/40 text-error rounded-xl text-body-sm wrap-anywhere">
            {error}
          </div>
        )}

        {/* Security & Tag Filter Callout */}
        <div className="mt-4 p-3.5 rounded-xl bg-surface-container border border-hairline flex items-start gap-3 min-w-0">
          <span className="material-symbols-outlined text-[18px] text-primary flex-shrink-0 mt-0.5">
            verified_user
          </span>
          <div className="text-body-sm min-w-0 flex-1">
            <p className="font-semibold text-on-surface wrap-anywhere">
              Strict Tag Filter Active: <span className="text-primary font-mono-code font-bold">[Nomination]</span>
            </p>
            <p className="text-[12px] text-on-surface-variant mt-0.5 wrap-anywhere">
              Only emails tagged with &ldquo;Nomination&rdquo; in subject, labels, or body are extracted. All credentials stored with Fernet AES-256 encryption.
            </p>
          </div>
        </div>

        {/* Simulation / Demo Ingest Button */}
        <div className="mt-4 p-4 rounded-xl bg-surface-container-high/40 border border-secondary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
          <div className="min-w-0 flex-1">
            <span className="font-mono-micro text-mono-micro text-secondary font-bold uppercase tracking-wider block">
              POORNIMA PLACEMENT CELL SIMULATOR
            </span>
            <p className="text-body-sm text-on-surface font-medium mt-0.5 wrap-anywhere">
              Import sample circulars for a demo. For recent college emails, use Sync on your connected mailbox below.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDemoSync}
            disabled={syncingDemo}
            className="px-4 py-2 rounded-lg bg-secondary-container text-on-secondary font-bold text-body-sm hover:brightness-110 active:scale-95 transition shadow-glow-secondary flex items-center justify-center gap-1.5 flex-shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span
              className={`material-symbols-outlined text-[16px] ${
                syncingDemo ? 'animate-spin' : ''
              }`}
            >
              sync
            </span>
            <span>{syncingDemo ? 'Ingesting...' : 'Ingest Nomination Emails'}</span>
          </button>
        </div>

        {/* Accounts List */}
        <div className="mt-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mono-micro text-mono-micro text-on-surface-variant uppercase tracking-wider">
              Connected IMAP Accounts ({accounts.length})
            </h3>
            {!showForm && !requiresAuth && (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="text-mono-micro text-primary hover:underline flex items-center gap-1 flex-shrink-0"
              >
                <span className="material-symbols-outlined text-[14px]">add</span>
                <span>Connect Account</span>
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-6 text-center text-mono-micro text-on-surface-variant">
              Loading accounts...
            </div>
          ) : requiresAuth ? (
            <div className="p-4 rounded-xl bg-surface-container border border-hairline text-center text-body-sm text-on-surface-variant">
              Sign in with your student account to view or connect personal and college IMAP mailboxes.
            </div>
          ) : accounts.length === 0 && !showForm ? (
            <div className="p-4 rounded-xl bg-surface-container border border-hairline text-center text-body-sm text-on-surface-variant">
              No IMAP accounts connected. You can use the Poornima Placement Cell Simulator above, or connect your student email.
            </div>
          ) : (
            accounts.map((acc) => (
              <div
                key={acc.id}
                className="p-3.5 rounded-xl bg-surface-container border border-hairline flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 min-w-0"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="material-symbols-outlined text-[20px] text-secondary flex-shrink-0">
                    mail
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-body-sm font-semibold text-on-surface truncate">
                      {acc.email}
                    </p>
                    <p className="font-mono-micro text-mono-micro text-on-surface-variant truncate">
                      {acc.imap_server}:{acc.imap_port} • Tag: {acc.mailbox_folder || 'Nomination'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSyncAccount(acc.id)}
                    disabled={syncingAccountId === acc.id}
                    className="px-2.5 py-1 rounded-md bg-surface-container-high hover:bg-surface-container-highest text-secondary text-mono-micro border border-hairline transition disabled:opacity-50"
                  >
                    {syncingAccountId === acc.id ? 'Syncing...' : 'Sync'}
                  </button>
                  {confirmDeleteId === acc.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteAccount(acc.id)}
                        className="px-2 py-1 rounded-md bg-error-container text-on-error-container text-[11px] font-semibold"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-1.5 py-1 rounded-md bg-surface-container-high text-on-surface-variant text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(acc.id)}
                      aria-label={`Disconnect ${acc.email}`}
                      className="p-1.5 rounded-md text-on-surface-variant hover:text-error transition"
                      title="Disconnect account"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Add Account Form */}
        {showForm && (
          <form
            onSubmit={handleCreateAccount}
            className="mt-4 p-4 rounded-xl bg-surface-container border border-hairline space-y-3 text-body-sm"
          >
            <h4 className="font-headline-md text-body-md font-bold text-on-surface">
              Connect Google Workspace / IMAP Mailbox
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="min-w-0">
                <label htmlFor="imap-email" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                  Email Address
                </label>
                <input
                  id="imap-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value, username: e.target.value })
                  }
                  required
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary"
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="imap-password" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                  App Password / Token
                </label>
                <input
                  id="imap-password"
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="16-character app password"
                  required
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
              <div className="min-w-0">
                <label htmlFor="imap-server" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                  IMAP Server
                </label>
                <input
                  id="imap-server"
                  type="text"
                  value={formData.imap_server}
                  onChange={(e) => setFormData({ ...formData, imap_server: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary font-mono-micro"
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="imap-port" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                  Port
                </label>
                <input
                  id="imap-port"
                  type="number"
                  value={formData.imap_port}
                  onChange={(e) =>
                    setFormData({ ...formData, imap_port: parseInt(e.target.value, 10) || 993 })
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-highest border border-hairline text-on-surface focus:outline-none focus:border-secondary font-mono-micro"
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="imap-tag" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                  Mailbox Tag Filter
                </label>
                <input
                  id="imap-tag"
                  type="text"
                  value={formData.mailbox_folder}
                  onChange={(e) => setFormData({ ...formData, mailbox_folder: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-highest border border-hairline text-primary focus:outline-none focus:border-secondary font-mono-micro font-bold"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface-variant hover:text-on-surface text-body-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingAccount}
                className="px-4 py-1.5 rounded-lg bg-primary-container text-on-primary font-bold text-body-sm hover:brightness-110 shadow-glow-primary disabled:opacity-60"
              >
                {submittingAccount ? 'Encrypting...' : 'Connect & Encrypt'}
              </button>
            </div>
          </form>
        )}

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
