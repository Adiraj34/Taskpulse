import { useEffect, useState } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

export function JoinPage() {
  const { token } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/api/teams/invites/${token}`)
      .then(d => setInvite(d.invite))
      .catch(e => setErr(e.message));
  }, [token]);

  async function accept() {
    setBusy(true);
    setErr(null);
    try {
      const d = await api.post(`/api/teams/invites/${token}/accept`);
      navigate(`/teams/${d.team_id}`);
    } catch (e) {
      // 409 (already a member) is friendly — bounce them to the team.
      if (e.status === 409 && e.body?.team_id) {
        navigate(`/teams/${e.body.team_id}`);
        return;
      }
      setErr(e.message);
      setBusy(false);
    }
  }

  if (err && !invite) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h1>Hmm.</h1>
          <p className="lead">{err}</p>
          <button className="lime" onClick={() => navigate('/')}>Go home</button>
        </div>
      </div>
    );
  }

  if (!invite) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <div className="skeleton" style={{ height: 32, marginBottom: 12 }} />
          <div className="skeleton sk-line" />
        </div>
      </div>
    );
  }

  // Logged out — pop the auth screen with a note. After they auth they'll
  // be sent back here (we just store the URL via redirect).
  if (!user) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h1>You're invited.</h1>
          <p className="lead">
            Join <strong>{invite.team_name}</strong> as a <strong>{invite.role}</strong>.
          </p>
          <p className="tiny muted" style={{ marginBottom: 18 }}>
            Sign in or make an account first — we'll bring you back here automatically.
          </p>
          <button
            className="lime"
            style={{ width: '100%' }}
            onClick={() => {
              // Park the join URL so the auth page can return after login.
              sessionStorage.setItem('tp_after_auth', `/join/${token}`);
              navigate('/');
            }}
          >
            Sign in to accept
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '60px 24px', maxWidth: 520, margin: '0 auto' }}>
      <div className="card" style={{ padding: 32 }}>
        <h1 style={{ fontSize: 32 }}>You're invited.</h1>
        <p className="lead">
          Join <strong>{invite.team_name}</strong> as a <strong>{invite.role}</strong>.
        </p>
        {err && <div className="err" style={{ marginBottom: 14 }}>{err}</div>}
        <div className="row" style={{ marginTop: 8 }}>
          <button className="lime" onClick={accept} disabled={busy}>
            {busy ? 'Joining…' : 'Accept invite'}
          </button>
          <button className="ghost" onClick={() => navigate('/')} disabled={busy}>
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}
