import { useState } from 'react';
import { BotAvatar } from '../avatar/BotAvatar';
import { api } from '../lib/api';
import { useStore } from '../store';

const HERO = [
  { shape: 'dome', color: 'cyan', size: 48 },
  { shape: 'bean', color: 'magenta', size: 40, mood: 'happy' as const },
  { shape: 'tv', color: 'orange', size: 48 },
  { shape: 'hex', color: 'green', size: 40 },
];

export function SignIn() {
  const devLogin = useStore((s) => s.devLogin);
  const google = useStore((s) => s.google);
  const checkAuth = useStore((s) => s.checkAuth);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    new URLSearchParams(location.search).get('login') === 'failed' ? 'Sign-in didn’t finish. Try again.' : null,
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Enter your name'); return; }
    if (!email.includes('@')) { setError('Enter a valid email'); return; }
    setBusy(true);
    setError(null);
    try {
      await api.devLogin(email.trim(), name.trim());
      await checkAuth();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="signin">
      <div className="signin__card">
        <div className="signin__crew">
          {HERO.map((h, i) => (
            <BotAvatar key={i} shape={h.shape} color={h.color} size={h.size} mood={h.mood} />
          ))}
        </div>
        <h1 className="signin__title">Welcome to Crew</h1>
        <p className="signin__sub">AI teammates you hand real work to.</p>
        {devLogin && (
          <form className="signin__form" onSubmit={submit}>
            <input className="text-input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" autoFocus />
            <input className="text-input" type="email" placeholder="Work email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Work email" />
            <button type="submit" className="btn btn--primary" disabled={busy || !name.trim() || !email.trim()}>
              {busy ? 'Signing in…' : 'Continue'}
            </button>
          </form>
        )}
        {google && (
          <>
            {devLogin && <div className="signin__divider"><span>or</span></div>}
            <a className="btn btn--secondary signin__google" href="/api/auth/google/start">
              <GoogleG /> Continue with Google
            </a>
          </>
        )}
        {error && <div className="card__error signin__error">{error}</div>}
        <p className="signin__foot">
          {google ? 'By continuing you agree to the Terms and Privacy Policy.' : 'Local sign-in for development. Google sign-in turns on with app connections.'}
        </p>
      </div>
    </div>
  );
}

function GoogleG() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
