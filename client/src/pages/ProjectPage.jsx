import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { api, fmtDue, timeAgo } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { describeEvent, eventClass } from '../components/eventCopy.jsx';
import { TaskModal } from '../components/TaskModal.jsx';

const STATUSES = [
  { key: 'todo',   label: 'To-do' },
  { key: 'doing',  label: 'In progress' },
  { key: 'review', label: 'In review' },
  { key: 'done',   label: 'Done' },
];

export function ProjectPage() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [editing, setEditing] = useState(null);
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | mine | risky

  const refresh = useCallback(async () => {
    try {
      const d = await api.get(`/api/projects/${projectId}`);
      setData(d);
      const m = await api.get(`/api/teams/${d.project.team_id}/members`);
      setMembers(m.members);
    } catch (e) { setErr(e.message); }
  }, [projectId]);

  useEffect(() => { refresh(); }, [refresh]);

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    let out = data.tasks;
    if (filter === 'mine') out = out.filter(t => t.assignee_id === user.id);
    if (filter === 'risky') out = out.filter(t => t.risk === 'overdue' || t.risk === 'at_risk');
    if (search.trim()) {
      const q = search.toLowerCase();
      out = out.filter(t => t.title.toLowerCase().includes(q));
    }
    return out;
  }, [data, filter, search, user.id]);

  if (err) return <div className="err">{err}</div>;
  if (!data) {
    return (
      <div className="stack">
        <div className="skeleton" style={{ height: 44, width: 320 }} />
        <div className="skeleton sk-line" style={{ width: 400 }} />
        <div className="grid-2" style={{ marginTop: 22 }}>
          <div className="skeleton sk-block" />
          <div className="skeleton sk-block" />
        </div>
      </div>
    );
  }

  const { project, role, feed } = data;
  const isAdmin = role === 'admin';
  const groups = STATUSES.map(s => ({ ...s, items: filteredTasks.filter(t => t.status === s.key) }));
  const overdueOrRisk = data.tasks.filter(t => t.risk === 'overdue' || t.risk === 'at_risk').length;

  return (
    <div>
      <h1>{project.name}</h1>
      <p className="lead">
        {project.team_name} · you are <strong>{role}</strong>
        {project.blurb ? ` · ${project.blurb}` : ''}
      </p>

      {overdueOrRisk > 0 && (
        <div className="alert-banner amber">
          <span style={{ fontSize: 18 }}>⚡</span>
          <div>
            <span className="strong">{overdueOrRisk} {overdueOrRisk === 1 ? 'task needs' : 'tasks need'} attention</span>
            {' '}— overdue or at-risk on this project.
          </div>
        </div>
      )}

      <div className="row-w" style={{ marginBottom: 18 }}>
        <button className="lime" onClick={() => setEditing('new')}>+ New task</button>
      </div>

      <div className="grid-2">
        <section>
          <div className="toolbar">
            <input
              className="search-input"
              placeholder="Search tasks…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <button className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
            <button className="chip" aria-pressed={filter === 'mine'} onClick={() => setFilter('mine')}>Mine</button>
            <button className="chip" aria-pressed={filter === 'risky'} onClick={() => setFilter('risky')}>At risk</button>
          </div>

          {data.tasks.length === 0 ? (
            <div className="empty">
              <span className="em-icon">+</span>
              No tasks here yet.
              <div className="tiny" style={{ marginTop: 6 }}>Click <strong>New task</strong> above to get started.</div>
            </div>
          ) : groups.every(g => g.items.length === 0) ? (
            <div className="empty tiny">No tasks match your search.</div>
          ) : (
            groups.map(g => (
              <div key={g.key} style={{ marginBottom: 18 }}>
                <h2>
                  <span className={`dot ${g.key}`} />
                  {g.label}
                  <span className="tiny muted mono">({g.items.length})</span>
                </h2>
                {g.items.length === 0 ? (
                  <div className="tiny muted" style={{ paddingLeft: 18 }}>—</div>
                ) : g.items.map(t => (
                  <div
                    key={t.id}
                    className="task"
                    data-priority={t.priority}
                    onClick={() => setEditing(t)}
                  >
                    <span className={`dot ${t.status}`} />
                    <div>
                      <div className="title">{t.title}</div>
                      <div className="meta">
                        P{t.priority} · {fmtDue(t.due_at)} · {t.assignee_name || 'unassigned'}
                      </div>
                    </div>
                    {t.risk === 'overdue' && <span className="pill bad">overdue</span>}
                    {t.risk === 'at_risk' && <span className="pill warn">at risk</span>}
                    {t.risk === 'soon' && <span className="pill">soon</span>}
                    {t.risk === 'on_track' && t.status !== 'done' && <span className="pill dim">on track</span>}
                    {t.status === 'done' && <span className="pill good">done</span>}
                  </div>
                ))}
              </div>
            ))
          )}
        </section>

        <section>
          <h2>Activity</h2>
          {feed.length === 0 ? (
            <div className="empty tiny">Nothing has happened here yet.</div>
          ) : (
            <div className="feed">
              {feed.map(e => {
                const { line, body } = describeEvent(e);
                return (
                  <div className={eventClass(e)} key={e.id}>
                    <div className="when">{timeAgo(e.created_at)}</div>
                    <div className="what">{line}</div>
                    {body && <div className="body">{body}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {editing && (
        <TaskModal
          task={editing === 'new' ? null : editing}
          projectId={Number(projectId)}
          members={members}
          isAdmin={isAdmin}
          currentUserId={user.id}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await refresh(); }}
        />
      )}
    </div>
  );
}
