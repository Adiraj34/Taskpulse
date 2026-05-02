import { useState } from 'react';
import { useAuth } from '../lib/auth.jsx';

export function AuthPage() {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: '', password: '', display_name: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
      } else {
        await signup(form.email, form.password, form.display_name);
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="brand">
          Task<em>Pulse</em><span className="brand-dot" />
        </div>
        <h1>{mode === 'login' ? 'Welcome back.' : 'Make an account.'}</h1>
        <p className="lead">
          {mode === 'login'
            ? 'Pick up where your team left off.'
            : 'Two minutes and you\'re running.'}
        </p>

        {err && <div className="err" style={{ marginBottom: 14 }}>{err}</div>}

        {mode === 'signup' && (
          <div style={{ marginBottom: 14 }}>
            <label>Display name</label>
            <input
              autoFocus
              value={form.display_name}
              onChange={e => setForm({ ...form, display_name: e.target.value })}
              placeholder="Priya Mehta"
            />
          </div>
        )}

        <div style={{ marginBottom: 14 }}>
          <label>Email</label>
          <input
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={e => setForm({ ...form, email: e.target.value })}
            placeholder="you@work.com"
          />
        </div>

        <div style={{ marginBottom: 18 }}>
          <label>Password</label>
          <input
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={form.password}
            onChange={e => setForm({ ...form, password: e.target.value })}
            placeholder={mode === 'signup' ? '8+ characters' : ''}
          />
        </div>

        <button className="lime" type="submit" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Hold on…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>

        <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13, color: 'var(--ink-3)' }}>
          {mode === 'login' ? (
            <>
              No account?{' '}
              <a href="#" onClick={e => { e.preventDefault(); setMode('signup'); setErr(null); }}>
                Sign up
              </a>
            </>
          ) : (
            <>
              Have one?{' '}
              <a href="#" onClick={e => { e.preventDefault(); setMode('login'); setErr(null); }}>
                Sign in
              </a>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
