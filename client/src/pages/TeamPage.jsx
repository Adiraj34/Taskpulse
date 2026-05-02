import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, timeAgo } from '../lib/api.js';

export function TeamPage() {
  const { teamId } = useParams();
  const [projects, setProjects] = useState(null);
  const [members, setMembers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [myRole, setMyRole] = useState(null);
  const [err, setErr] = useState(null);

  // Forms
  const [pname, setPname] = useState('');
  const [pblurb, setPblurb] = useState('');
  const [showNewProject, setShowNewProject] = useState(false);
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteDays, setInviteDays] = useState(7);
  const [inviteMaxUses, setInviteMaxUses] = useState(1);
  const [copied, setCopied] = useState(null);

  async function refresh() {
    try {
      const [p, m, all] = await Promise.all([
        api.get(`/api/projects/team/${teamId}`),
        api.get(`/api/teams/${teamId}/members`),
        api.get('/api/teams'),
      ]);
      setProjects(p.projects);
      setMembers(m.members);
      const mine = all.teams.find(t => String(t.id) === String(teamId));
      setMyRole(mine?.role || null);

      // Invites only visible to leads
      if (mine?.role === 'admin') {
        const i = await api.get(`/api/teams/${teamId}/invites`);
        setInvites(i.invites);
      }
    } catch (e) { setErr(e.message); }
  }
  useEffect(() => { refresh(); }, [teamId]);

  async function createProject(e) {
    e.preventDefault();
    setErr(null);
    try {
      await api.post(`/api/projects/team/${teamId}`, {
        name: pname.trim(),
        blurb: pblurb.trim(),
      });
      setPname(''); setPblurb('');
      setShowNewProject(false);
      await refresh();
    } catch (e) { setErr(e.message); }
  }

  async function createInvite(e) {
    e.preventDefault();
    setErr(null);
    try {
      await api.post(`/api/teams/${teamId}/invites`, {
        role: inviteRole,
        days_valid: Number(inviteDays),
        max_uses: Number(inviteMaxUses),
      });
      await refresh();
    } catch (e) { setErr(e.message); }
  }

  async function deleteInvite(id) {
    try {
      await api.del(`/api/teams/${teamId}/invites/${id}`);
      await refresh();
    } catch (e) { setErr(e.message); }
  }

  function inviteUrl(token) {
    return `${window.location.origin}/join/${token}`;
  }

  function copy(token) {
    navigator.clipboard.writeText(inviteUrl(token));
    setCopied(token);
    setTimeout(() => setCopied(null), 1600);
  }

  if (projects === null) return (
    <div className="stack">
      <div className="skeleton" style={{ height: 44, width: 280 }} />
      <div className="skeleton sk-line" style={{ width: 360 }} />
      <div className="grid-2" style={{ marginTop: 22 }}>
        <div className="skeleton sk-block" />
        <div className="skeleton sk-block" />
      </div>
    </div>
  );

  const isAdmin = myRole === 'admin';

  return (
    <div>
      <h1>Team workspace</h1>
      <p className="lead">
        {isAdmin
          ? <>You're an <strong>admin</strong> here — you can create projects, assign tasks, and invite people.</>
          : <>You're a <strong>member</strong> of this team.</>}
      </p>

      {err && <div className="err" style={{ marginBottom: 14 }}>{err}</div>}

      <div className="grid-2">
        {/* Projects column */}
        <section>
          <div className="spread">
            <h2 style={{ margin: 0 }}>Projects</h2>
            {isAdmin && (
              <button className="ghost tiny" onClick={() => setShowNewProject(s => !s)}>
                {showNewProject ? 'Cancel' : '+ New project'}
              </button>
            )}
          </div>

          {showNewProject && (
            <div className="card" style={{ marginTop: 14 }}>
              <form onSubmit={createProject} className="stack">
                <div>
                  <label>Project name</label>
                  <input
                    autoFocus
                    value={pname}
                    onChange={e => setPname(e.target.value)}
                    placeholder="Q4 launch site"
                  />
                </div>
                <div>
                  <label>Blurb (optional)</label>
                  <input
                    value={pblurb}
                    onChange={e => setPblurb(e.target.value)}
                    placeholder="What this project is about"
                  />
                </div>
                <div><button className="lime">Create</button></div>
              </form>
            </div>
          )}

          <div style={{ marginTop: 14 }}>
            {projects.length === 0 ? (
              <div className="empty">
                <span className="em-icon">∘</span>
                No projects yet.
                {isAdmin && <div className="tiny" style={{ marginTop: 6 }}>Create one above to get started.</div>}
              </div>
            ) : (
              <div className="stack">
                {projects.map(p => (
                  <Link key={p.id} to={`/projects/${p.id}`} style={{ textDecoration: 'none' }}>
                    <div className="card spread">
                      <div>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div className="tiny muted">{p.blurb || 'No description'}</div>
                      </div>
                      <div className="tiny mono muted">
                        {p.open_count} open / {p.total_count} total
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Members + invites column */}
        <section>
          <div className="spread">
            <h2 style={{ margin: 0 }}>Members</h2>
            {isAdmin && (
              <button className="ghost tiny" onClick={() => setShowInviteForm(s => !s)}>
                {showInviteForm ? 'Cancel' : '+ Invite link'}
              </button>
            )}
          </div>

          {isAdmin && showInviteForm && (
            <div className="card" style={{ marginTop: 14 }}>
              <form onSubmit={createInvite}>
                <div className="row-w" style={{ marginBottom: 10 }}>
                  <div style={{ flex: 1, minWidth: 110 }}>
                    <label>Role</label>
                    <select value={inviteRole} onChange={e => setInviteRole(e.target.value)}>
                      <option value="member">member</option>
                      <option value="admin">admin</option>
                    </select>
                  </div>
                  <div style={{ flex: 1, minWidth: 110 }}>
                    <label>Valid for (days)</label>
                    <input
                      type="number" min={1} max={30}
                      value={inviteDays}
                      onChange={e => setInviteDays(e.target.value)}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 110 }}>
                    <label>Max uses</label>
                    <input
                      type="number" min={1} max={50}
                      value={inviteMaxUses}
                      onChange={e => setInviteMaxUses(e.target.value)}
                    />
                  </div>
                </div>
                <button className="lime">Generate link</button>
              </form>
            </div>
          )}

          {/* Active invites */}
          {isAdmin && invites.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="tiny muted" style={{ marginBottom: 6 }}>
                Active invite links · {invites.length}
              </div>
              <div className="stack-tight">
                {invites.map(inv => {
                  const url = inviteUrl(inv.token);
                  const expired = inv.expires_at && new Date(inv.expires_at) < new Date();
                  const dead = inv.uses_left <= 0 || expired;
                  return (
                    <div key={inv.id} className="card" style={{ padding: 12 }}>
                      <div className="invite-link" style={{ opacity: dead ? 0.5 : 1 }}>
                        <input readOnly value={url} onFocus={e => e.target.select()} />
                        <button
                          type="button"
                          className="lime tiny"
                          onClick={() => copy(inv.token)}
                          disabled={dead}
                        >
                          {copied === inv.token ? '✓ Copied' : 'Copy'}
                        </button>
                      </div>
                      <div className="row-w tiny muted" style={{ marginTop: 8, justifyContent: 'space-between' }}>
                        <span>
                          <span className="tag">{inv.role}</span>
                          {' · '}
                          {dead
                            ? <strong style={{ color: 'var(--rust)' }}>{expired ? 'expired' : 'used up'}</strong>
                            : <>{inv.uses_left} use{inv.uses_left === 1 ? '' : 's'} left</>}
                        </span>
                        <button
                          type="button"
                          className="ghost tiny"
                          onClick={() => deleteInvite(inv.id)}
                        >Revoke</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ marginTop: 18 }}>
            <div className="tiny muted" style={{ marginBottom: 6 }}>
              {members.length} member{members.length === 1 ? '' : 's'}
            </div>
            <div className="stack-tight">
              {members.map(m => (
                <div key={m.id} className="card spread" style={{ padding: 12 }}>
                  <div>
                    <div style={{ fontWeight: 500 }}>{m.display_name}</div>
                    <div className="tiny muted mono">{m.email}</div>
                  </div>
                  <span className="tag">{m.role}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
