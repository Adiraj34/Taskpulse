import { Router } from 'express';
import { db } from '../db/index.js';
import { requireAuth, requireTeamRole } from '../middleware/auth.js';
import { riskFor } from '../lib/taskRules.js';

export const projectRoutes = Router();
projectRoutes.use(requireAuth);

projectRoutes.get('/team/:teamId', requireTeamRole('member'), (req, res) => {
  const rows = db.prepare(`
    SELECT p.id, p.name, p.blurb, p.created_at,
           (SELECT COUNT(*) FROM tasks WHERE project_id = p.id AND status != 'done') AS open_count,
           (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) AS total_count
    FROM projects p
    WHERE p.team_id = ?
    ORDER BY p.created_at DESC
  `).all(req.params.teamId);
  res.json({ projects: rows });
});

projectRoutes.post('/team/:teamId', requireTeamRole('admin'), (req, res) => {
  const name = (req.body?.name || '').trim();
  const blurb = (req.body?.blurb || '').trim() || null;
  if (name.length < 2) return res.status(400).json({ error: 'Project name too short.' });

  const r = db.prepare(
    'INSERT INTO projects (team_id, name, blurb, created_by) VALUES (?, ?, ?, ?)'
  ).run(req.params.teamId, name, blurb, req.user.id);

  const projectId = Number(r.lastInsertRowid);
  db.prepare(
    "INSERT INTO events (project_id, actor_id, kind, payload) VALUES (?, ?, 'project.created', ?)"
  ).run(projectId, req.user.id, JSON.stringify({ name }));

  res.json({ project: { id: projectId, name, blurb } });
});

projectRoutes.get('/:projectId', (req, res) => {
  const project = db.prepare(`
    SELECT p.*, t.name AS team_name
    FROM projects p JOIN teams t ON t.id = p.team_id
    WHERE p.id = ?
  `).get(req.params.projectId);
  if (!project) return res.status(404).json({ error: 'Not found.' });

  const m = db.prepare(
    'SELECT role FROM memberships WHERE team_id = ? AND user_id = ?'
  ).get(project.team_id, req.user.id);
  if (!m) return res.status(403).json({ error: 'Not your team.' });

  const tasks = db.prepare(`
    SELECT t.*, u.display_name AS assignee_name
    FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
    WHERE t.project_id = ?
    ORDER BY
      CASE t.status WHEN 'doing' THEN 0 WHEN 'review' THEN 1 WHEN 'todo' THEN 2 ELSE 3 END,
      t.priority DESC,
      CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END,
      t.due_at ASC
  `).all(req.params.projectId).map(t => ({ ...t, risk: riskFor(t) }));

  // 50 most recent events on this project — feeds the activity sidebar.
  const feed = db.prepare(`
    SELECT e.id, e.kind, e.payload, e.created_at, e.task_id,
           u.display_name AS actor_name, u.id AS actor_id
    FROM events e JOIN users u ON u.id = e.actor_id
    WHERE e.project_id = ?
    ORDER BY e.created_at DESC, e.id DESC
    LIMIT 50
  `).all(req.params.projectId).map(e => ({
    ...e,
    payload: e.payload ? JSON.parse(e.payload) : null,
  }));

  res.json({ project, role: m.role, tasks, feed });
});
