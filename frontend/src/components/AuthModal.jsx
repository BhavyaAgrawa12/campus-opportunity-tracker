import { useDialogFocus } from '../utils/useDialogFocus';
import React, { useState, useEffect, useRef } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function AuthModal({ isOpen, onClose }) {
  const dialogFocus = useDialogFocus('#auth-email');
  const backdropPress = useRef(false);
  const { login, register } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [reset, setReset] = useState(false);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [sending, setSending] = useState(false);

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [skills, setSkills] = useState('');
  const [education] = useState('');
  const [location, setLocation] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (new URLSearchParams(window.location.search).get('signin') === 'retry') {
      setError('Google sign-in could not finish. Try again with a Gmail or Google Workspace account, or use email below.');
      window.history.replaceState(null, '', window.location.pathname);
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function switchForm(mode) {
    setIsRegister(mode === 'register');
    setReset(mode === 'reset');
    setEmail('');
    setPassword('');
    setCode('');
    setName('');
    setDomain('');
    setSkills('');
    setLocation('');
    setError('');
    setNotice('');
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (reset) {
        await api.resetPassword({email, password, verification_code: code});
        switchForm("login");
        setNotice("Password reset complete. Sign in with your new password.");
        return;
      }
      if (isRegister) {
        const skillsArray = skills
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);

        await register({
          verification_code: code,
          name,
          email,
          password,
          domain: domain || null,
          skills: skillsArray,
          education: education || null,
          location: location || null,
          preferred_role: domain || null,
        });
      } else {
        await login(email, password);
      }
      onClose?.();
    } catch (err) {
      setError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onPointerDownCapture={event => { backdropPress.current = event.target === event.currentTarget; }}
      onClick={event => {
        if (backdropPress.current && event.target === event.currentTarget) onClose?.();
        backdropPress.current = false;
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md"
    >
      <div
        ref={dialogFocus} tabIndex={-1} role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-surface-container-low border border-hairline rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-4 border-b border-hairline min-w-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 font-semibold text-secondary">
              <img src="/campus-radar.png" alt="" width="24" height="24" /> Campus Radar
            </div>
            <h2 id="auth-modal-title" className="mt-3 text-2xl font-display font-extrabold tracking-tight">
              {reset ? 'Reset your password' : isRegister ? 'Create your account' : 'Welcome back'}
            </h2>
          </div>
          {onClose && <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="min-h-9 min-w-9 p-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface border border-hairline transition flex-shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>}
        </div>

        {/* Form Body */}
        <form autoComplete="off" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-body-sm">
          {!reset && <div className="space-y-3">
            <a href="/api/auth/google/start" className="flex min-h-11 items-center justify-center rounded-lg border border-secondary bg-secondary text-white font-bold">Continue with Google</a>
            <p className="text-center text-xs text-on-surface-variant">or use your email and password</p>
          </div>}
          {error && (
            <div role="alert" className="p-3 text-xs bg-error-container/20 border border-error/40 text-error rounded-xl wrap-anywhere">
              {error}
            </div>
          )}

          {isRegister && (
            <div>
              <label htmlFor="auth-name" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bhavya Agrawal"
                className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              autoComplete="off"
              onChange={(e) => { setEmail(e.target.value); setCode(""); setNotice(""); }}
              placeholder="e.g. student@example.org"
              className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary"
            />
          </div>

          {(isRegister || reset) && (
            <section className="rounded-xl border border-hairline bg-surface p-3 space-y-2">
              <label htmlFor="auth-code" className="block font-semibold">Email verification code</label>
              <div className="flex flex-wrap gap-2">
                <input required id="auth-code" autoComplete="one-time-code" placeholder="Enter code" value={code}
                  onChange={e => setCode(e.target.value)}
                  className="min-w-0 flex-[1_1_9rem] rounded-lg border border-hairline bg-surface-container-lowest px-3 py-2 font-mono focus:outline-secondary" />
                <button type="button" disabled={loading || sending} onClick={async e => {
                  const input = e.currentTarget.form.elements.namedItem('auth-email');
                  if (!input.reportValidity()) return;
                  setSending(true); setError(''); setNotice('');
                  try { await api.requestCode(email, reset ? 'reset' : 'register'); setNotice('Code sent. Check your inbox or Spam folder.'); }
                  catch (err) { setError(err.message); } finally { setSending(false); }
                }} className="min-h-11 rounded-lg border border-secondary px-3 font-semibold text-secondary disabled:opacity-60">
                  {sending ? 'Sending…' : 'Email me a code'}
                </button>
              </div>
            </section>
          )}
          {notice && <p role="status" className="rounded-lg bg-secondary-container/30 px-3 py-2 text-secondary">{notice}</p>}
          <div>
            <label htmlFor="auth-password" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
              {reset ? "New password" : "Password"}
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={reset || isRegister ? "new-password" : "off"}
              required
              minLength={isRegister || reset ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isRegister || reset ? 'At least 8 characters' : '••••••••'}
              className="w-full px-3.5 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary"
            />
          </div>

          {!isRegister && <button type="button" disabled={sending || loading}
            className="block text-sm font-semibold text-secondary underline underline-offset-4"
            onClick={() => switchForm(reset ? "login" : "reset")}>
            {reset ? "Back to sign in" : "Forgot password?"}
          </button>}
          {isRegister && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                <div className="min-w-0">
                  <label htmlFor="auth-domain" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                    Primary Domain
                  </label>
                  <select
                    id="auth-domain"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary text-xs"
                  >
                    <option value="">Select primary domain</option>
                    <option value="Computer Science & Engineering">Computer Science &amp; Engineering</option>
                    <option value="Software Development">Software Development</option>
                    <option value="Web Development">Web Development</option>
                    <option value="Frontend Development">Frontend Development</option>
                    <option value="Backend Development">Backend Development</option>
                    <option value="Artificial Intelligence / ML">AI / ML</option>
                    <option value="Data Science & Analytics">Data Science</option>
                    <option value="Cyber Security">Cyber Security</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label htmlFor="auth-location" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                    Campus Location
                  </label>
                  <input
                    id="auth-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Jaipur"
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary text-xs"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-skills" className="block font-mono-micro text-mono-micro text-on-surface-variant uppercase mb-1">
                  Skills (comma separated)
                </label>
                <input
                  id="auth-skills"
                  type="text"
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  placeholder="React, Python, SQL"
                  className="w-full px-3 py-2 rounded-lg bg-surface-container border border-hairline text-on-surface focus:outline-none focus:border-secondary text-xs font-mono-micro"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading || sending}
            className="w-full py-2.5 rounded-lg bg-primary-container text-on-primary font-bold text-body-sm hover:brightness-110 active:scale-95 transition shadow-glow-primary flex items-center justify-center gap-2 mt-2 disabled:opacity-60"
          >
            <span>{loading ? 'Processing...' : reset ? 'Reset password' : isRegister ? 'Create Profile & Sign In' : 'Sign in'}</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
          <nav aria-label="Account information" className="flex justify-center gap-4 text-xs text-secondary underline">
            <a href="/privacy">Privacy policy</a><a href="/terms">Terms of use</a><a href="/help">Help</a>
          </nav>
        </form>

        {/* Footer Toggle */}
        <div className="px-5 sm:px-6 py-4 bg-surface-container-lowest border-t border-hairline text-center text-mono-micro text-on-surface-variant">
          {isRegister ? (
            <p>
              Already registered?{' '}
              <button
                type="button"
                disabled={sending || loading}
                onClick={() => switchForm("login")}
                className="text-secondary font-bold hover:underline ml-1"
              >
                Sign in
              </button>
            </p>
          ) : (
            <p>
              New to Campus Radar?{' '}
              <button
                type="button"
                disabled={sending || loading}
                onClick={() => switchForm("register")}
                className="text-secondary font-bold hover:underline ml-1"
              >
                Create an account
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
