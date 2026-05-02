import { Router } from 'express';
import { db } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { riskFor } from '../lib/taskRules.js';

export const dashRoutes = Router();
dashRoutes.use(requireAuth);

dashRoutes.get('/', (req, res) => {
  const uid = req.user.id;

  const myTasks = db.prepare(`
    SELECT t.*, p.name AS project_name, p.id AS project_id
    FROM tasks t
    JOIN projects p ON p.id = t.project_id
    WHERE t.assignee_id = ? AND t.status != 'done'
    ORDER BY
      CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END,
      t.due_at ASC,
      t.priority DESC
    LIMIT 50
  `).all(uid).map(t => ({ ...t, risk: riskFor(t) }));

  const mix = db.prepare(`
    SELECT t.status, COUNT(*) AS n
    FROM tasks t
    JOIN projects p ON p.id = t.project_id
    JOIN memberships m ON m.team_id = p.team_id AND m.user_id = ?
    GROUP BY t.status
  `).all(uid);
  const statusMix = { todo: 0, doing: 0, review: 0, done: 0 };
  for (const r of mix) statusMix[r.status] = r.n;

  // Activity per day for the last 7 days. Returns an array of 7 buckets,
  // oldest first, so the sparkline can plot them directly.
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const buckets = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (6 - i));
    return { date: d.toISOString().slice(0, 10), count: 0 };
  });
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const activityRows = db.prepare(`
    SELECT substr(e.created_at, 1, 10) AS day, COUNT(*) AS n
    FROM events e
    JOIN projects p ON p.id = e.project_id
    JOIN memberships m ON m.team_id = p.team_id AND m.user_id = ?
    WHERE e.created_at >= ?
    GROUP BY day
  `).all(uid, sevenDaysAgo.toISOString().slice(0, 10) + ' 00:00:00');

  const dayMap = Object.fromEntries(activityRows.map(r => [r.day, r.n]));
  for (const b of buckets) b.count = dayMap[b.date] || 0;

  const recent = db.prepare(`
    SELECT e.id, e.kind, e.payload, e.created_at, e.task_id, e.project_id,
           p.name AS project_name, u.display_name AS actor_name, u.id AS actor_id
    FROM events e
    JOIN projects p ON p.id = e.project_id
    JOIN memberships m ON m.team_id = p.team_id AND m.user_id = ?
    JOIN users u ON u.id = e.actor_id
    ORDER BY e.created_at DESC, e.id DESC
    LIMIT 20
  `).all(uid).map(e => ({
    ...e,
    payload: e.payload ? JSON.parse(e.payload) : null,
  }));

  res.json({
    my_tasks: myTasks,
    overdue_count: myTasks.filter(t => t.risk === 'overdue').length,
    at_risk_count: myTasks.filter(t => t.risk === 'at_risk').length,
    soon_count: myTasks.filter(t => t.risk === 'soon').length,
    status_mix: statusMix,
    activity_7d: buckets,
    recent_activity: recent,
  });
});
