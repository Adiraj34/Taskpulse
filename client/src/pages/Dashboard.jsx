import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDue, timeAgo } from '../lib/api.js';
import { describeEvent, eventClass } from '../components/eventCopy.jsx';
import { StatusDonut, StatusLegend, ActivitySpark } from '../components/charts.jsx';

// Loading skeleton — gives the page a visible shape while data arrives.
function DashboardSkeleton() {
  return (
    <div>
      <div className="skeleton" style={{ height: 44, width: 280, marginBottom: 8 }} />
      <div className="skeleton sk-line" style={{ width: 360 }} />
      <div className="grid-3" style={{ marginTop: 28, marginBottom: 24 }}>
        <div className="skeleton sk-block" />
        <div className="skeleton sk-block" />
        <div className="skeleton sk-block" />
      </div>
      <div className="grid-2">
        <div className="skeleton" style={{ height: 240 }} />
        <div className="skeleton" style={{ height: 240 }} />
      </div>
    </div>
  );
}

export function Dashboard() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [filter, setFilter] = useState('all'); // all | overdue | at_risk | soon
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/api/dashboard').then(setData).catch(e => setErr(e.message));
  }, []);

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    let out = data.my_tasks;
    if (filter !== 'all') out = out.filter(t => t.risk === filter);
    if (search.trim()) {
      const q = search.toLowerCase();
      out = out.filter(t =>
        t.title.toLowerCase().includes(q) ||
        t.project_name.toLowerCase().includes(q)
      );
    }
    return out;
  }, [data, filter, search]);

  if (err) return <div className="err">{err}</div>;
  if (!data) return <DashboardSkeleton />;

  const { overdue_count, at_risk_count, soon_count, status_mix, activity_7d, recent_activity } = data;
  const inFlight = (status_mix.doing || 0) + (status_mix.review || 0);
  const totalActivity = activity_7d.reduce((s, b) => s + b.count, 0);

  return (
    <div>
      <h1>Today, <span className="it">at a glance.</span></h1>
      <p className="lead">Your work and your team's pulse — without the noise.</p>

      {/* Deadline alert banner — only shows if you have overdue or at-risk work */}
      {overdue_count > 0 && (
        <div className="alert-banner">
          <span style={{ fontSize: 18 }}>⏰</span>
          <div>
            <span className="strong">{overdue_count} {overdue_count === 1 ? 'task is' : 'tasks are'} overdue.</span>
            {' '}They've passed their deadline and need attention now.
          </div>
        </div>
      )}
      {overdue_count === 0 && at_risk_count > 0 && (
        <div className="alert-banner amber">
          <span style={{ fontSize: 18 }}>⚡</span>
          <div>
            <span className="strong">{at_risk_count} at-risk {at_risk_count === 1 ? 'task' : 'tasks'}.</span>
            {' '}Due within 24 hours and not started yet.
          </div>
        </div>
      )}

      <div className="grid-3" style={{ marginBottom: 28 }}>
        <div className={`kpi ${overdue_count ? 'bad' : ''}`}>
          <div className="num">{overdue_count}</div>
          <div className="lab">Overdue · yours</div>
        </div>
        <div className={`kpi ${at_risk_count ? 'warn' : ''}`}>
          <div className="num">{at_risk_count}</div>
          <div className="lab">At risk · &lt;24h, not started</div>
        </div>
        <div className="kpi">
          <div className="num">{inFlight}</div>
          <div className="lab">In flight · across your teams</div>
        </div>
      </div>

      {/* charts row */}
      <div className="grid-2-equal" style={{ marginBottom: 28 }}>
        <div className="chart-card">
          <h3>Status across your teams</h3>
          <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginTop: 8 }}>
            <StatusDonut mix={status_mix} />
            <div style={{ flex: 1 }}>
              <StatusLegend mix={status_mix} />
            </div>
          </div>
        </div>
        <div className="chart-card">
          <h3>Activity, last 7 days <span className="muted tiny">— {totalActivity} events</span></h3>
          <div style={{ marginTop: 14 }}>
            <ActivitySpark buckets={activity_7d} />
          </div>
        </div>
      </div>

      <div className="grid-2">
        <section>
          <h2>Your open work</h2>

          {data.my_tasks.length > 0 && (
            <div className="toolbar">
              <input
                className="search-input"
                placeholder="Search by title or project…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <button
                className="chip"
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
              >All</button>
              <button
                className="chip"
                aria-pressed={filter === 'overdue'}
                onClick={() => setFilter('overdue')}
              >Overdue</button>
              <button
                className="chip"
                aria-pressed={filter === 'at_risk'}
                onClick={() => setFilter('at_risk')}
              >At risk</button>
              <button
                className="chip"
                aria-pressed={filter === 'soon'}
                onClick={() => setFilter('soon')}
              >Due soon</button>
            </div>
          )}

          {data.my_tasks.length === 0 ? (
            <div className="empty">
              <span className="em-icon">∅</span>
              Nothing assigned to you right now.
              <div className="tiny" style={{ marginTop: 4 }}>Enjoy the breathing room.</div>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="empty tiny">No tasks match those filters.</div>
          ) : (
            <div>
              {filteredTasks.map(t => (
                <Link
                  key={t.id}
                  to={`/projects/${t.project_id}`}
                  style={{ textDecoration: 'none', display: 'block' }}
                >
                  <div className="task" data-priority={t.priority}>
                    <span className={`dot ${t.status}`} title={t.status} />
                    <div>
                      <div className="title">{t.title}</div>
                      <div className="meta">
                        {t.project_name} · P{t.priority} · {fmtDue(t.due_at)}
                      </div>
                    </div>
                    <span className="tag">{t.status}</span>
                    {t.risk === 'overdue' && <span className="pill bad">overdue</span>}
                    {t.risk === 'at_risk' && <span className="pill warn">at risk</span>}
                    {t.risk === 'soon' && <span className="pill">soon</span>}
                    {t.risk === 'on_track' && <span className="pill dim">on track</span>}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2>Pulse</h2>
          {recent_activity.length === 0 ? (
            <div className="empty tiny">No activity yet.</div>
          ) : (
            <div className="feed">
              {recent_activity.map(e => {
                const { line, body } = describeEvent(e);
                return (
                  <div className={eventClass(e)} key={e.id}>
                    <div className="when">{timeAgo(e.created_at)} · {e.project_name}</div>
                    <div className="what">{line}</div>
                    {body && <div className="body">{body}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
