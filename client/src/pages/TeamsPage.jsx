import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';

export function TeamsPage() {
  const [teams, setTeams] = useState(null);
  const [err, setErr] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [showNew, setShowNew] = useState(false);

  async function refresh() {
    try {
      const d = await api.get('/api/teams');
      setTeams(d.teams);
    } catch (e) { setErr(e.message); }
  }
  useEffect(() => { refresh(); }, []);

  async function createTeam(e) {
    e.preventDefault();
    if (name.trim().length < 2) return;
    setBusy(true);
    try {
      await api.post('/api/teams', { name: name.trim() });
      setName('');
      setShowNew(false);
      await refresh();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="spread" style={{ alignItems: 'flex-end', marginBottom: 6 }}>
        <h1>Teams</h1>
        <button className="lime" onClick={() => setShowNew(s => !s)}>
          {showNew ? 'Cancel' : '+ New team'}
        </button>
      </div>
      <p className="lead">A team groups people and the projects they collaborate on.</p>

      {showNew && (
        <div className="card" style={{ marginBottom: 22 }}>
          <form className="row" onSubmit={createTeam}>
            <input
              autoFocus
              placeholder="Team name (e.g. Marketing Squad)"
              value={name}
              onChange={e => setName(e.target.value)}
            />
            <button className="lime" disabled={busy}>Create</button>
          </form>
        </div>
      )}

      {err && <div className="err" style={{ marginBottom: 12 }}>{err}</div>}

      {teams === null ? (
        <div className="stack">
          {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 64 }} />)}
        </div>
      ) : teams.length === 0 ? (
        <div className="empty">
          <span className="em-icon">⌒</span>
          No teams yet.
          <div className="tiny" style={{ marginTop: 6 }}>Create one above to get started.</div>
        </div>
      ) : (
        <div className="stack">
          {teams.map(t => (
            <Link key={t.id} to={`/teams/${t.id}`} style={{ textDecoration: 'none' }}>
              <div className="card spread">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 16 }}>{t.name}</div>
                  <div className="tiny muted" style={{ marginTop: 2 }}>
                    Your role: <strong style={{ color: 'var(--ink-2)' }}>{t.role}</strong>
                  </div>
                </div>
                <span className="tag">open →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
