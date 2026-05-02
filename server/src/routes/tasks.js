import { Router } from 'express';
import { db } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { canTransition, transitionError } from '../lib/taskRules.js';

export const taskRoutes = Router();
taskRoutes.use(requireAuth);

function loadTaskCtx(taskId, userId) {
  return db.prepare(`
    SELECT t.*, p.team_id, m.role AS my_role
    FROM tasks t
    JOIN projects p ON p.id = t.project_id
    LEFT JOIN memberships m ON m.team_id = p.team_id AND m.user_id = ?
    WHERE t.id = ?
  `).get(userId, taskId);
}

function writeEvent(projectId, taskId, actorId, kind, payload) {
  db.prepare(`
    INSERT INTO events (project_id, task_id, actor_id, kind, payload)
    VALUES (?, ?, ?, ?, ?)
  `).run(projectId, taskId, actorId, kind, payload ? JSON.stringify(payload) : null);
}

taskRoutes.post('/', (req, res) => {
  const { project_id, title, details, priority, due_at, assignee_id } = req.body || {};
  if (!project_id || !title || title.trim().length < 2) {
    return res.status(400).json({ error: 'project_id and a real title are required.' });
  }
  const proj = db.prepare(`
    SELECT p.team_id, m.role
    FROM projects p
    LEFT JOIN memberships m ON m.team_id = p.team_id AND m.user_id = ?
    WHERE p.id = ?
  `).get(req.user.id, project_id);
  const projRole = proj?.role || null;
  if (!proj || !projRole) return res.status(403).json({ error: 'Not your project.' });

  const wantedAssignee = assignee_id ? Number(assignee_id) : null;
  // Custom rule: members can only create tasks assigned to themselves (or unassigned).
  if (wantedAssignee && wantedAssignee !== req.user.id && projRole !== 'admin') {
    return res.status(403).json({ error: 'Only team admins can assign tasks to others.' });
  }
  if (wantedAssignee) {
    const ok = db.prepare(
      'SELECT 1 FROM memberships WHERE team_id = ? AND user_id = ?'
    ).get(proj.team_id, wantedAssignee);
    if (!ok) return res.status(400).json({ error: 'Assignee is not in this team.' });
  }

  const r = db.prepare(`
    INSERT INTO tasks (project_id, title, details, priority, assignee_id, due_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    project_id,
    title.trim(),
    details?.trim() || null,
    Math.max(1, Math.min(4, Number(priority) || 2)),
    wantedAssignee,
    due_at || null,
    req.user.id
  );

  const taskId = Number(r.lastInsertRowid);
  writeEvent(project_id, taskId, req.user.id, 'task.created', { title: title.trim() });
  if (wantedAssignee) {
    writeEvent(project_id, taskId, req.user.id, 'task.assigned', { to: wantedAssignee });
  }

  res.json({ task: { id: taskId } });
});

taskRoutes.patch('/:id', (req, res) => {
  const ctx = loadTaskCtx(req.params.id, req.user.id);
  if (!ctx) return res.status(404).json({ error: 'Task not found.' });
  const myRole = ctx.my_role || null;
  if (!myRole) return res.status(403).json({ error: 'Not your team.' });

  const updates = [];
  const values = [];
  const events = [];

  if (req.body.status && req.body.status !== ctx.status) {
    if (!canTransition(ctx.status, req.body.status)) {
      return res.status(400).json({ error: transitionError(ctx.status, req.body.status) });
    }
    if (myRole !== 'admin' && ctx.assignee_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only update tasks assigned to you.' });
    }
    updates.push('status = ?');
    values.push(req.body.status);
    events.push(['task.status', { from: ctx.status, to: req.body.status }]);
  }

  if ('assignee_id' in req.body) {
    if (myRole !== 'admin') {
      return res.status(403).json({ error: 'Only admins can reassign tasks.' });
    }
    const newAssignee = req.body.assignee_id ? Number(req.body.assignee_id) : null;
    if (newAssignee !== ctx.assignee_id) {
      updates.push('assignee_id = ?');
      values.push(newAssignee);
      events.push(['task.assigned', { from: ctx.assignee_id, to: newAssignee }]);
    }
  }

  if ('due_at' in req.body && req.body.due_at !== ctx.due_at) {
    updates.push('due_at = ?');
    values.push(req.body.due_at || null);
    events.push(['task.due_changed', { from: ctx.due_at, to: req.body.due_at || null }]);
  }

  if ('priority' in req.body) {
    const p = Math.max(1, Math.min(4, Number(req.body.priority)));
    if (p !== ctx.priority) {
      updates.push('priority = ?');
      values.push(p);
      events.push(['task.priority', { from: ctx.priority, to: p }]);
    }
  }

  if (typeof req.body.title === 'string' && req.body.title.trim() !== ctx.title) {
    updates.push('title = ?');
    values.push(req.body.title.trim());
  }

  if (typeof req.body.details === 'string' && req.body.details !== (ctx.details || '')) {
    updates.push('details = ?');
    values.push(req.body.details);
  }

  if (!updates.length) return res.json({ ok: true, unchanged: true });

  updates.push("updated_at = datetime('now')");
  values.push(req.params.id);
  db.prepare(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`).run(...values);

  for (const [kind, payload] of events) {
    writeEvent(ctx.project_id, ctx.id, req.user.id, kind, payload);
  }

  res.json({ ok: true });
});

taskRoutes.delete('/:id', (req, res) => {
  const ctx = loadTaskCtx(req.params.id, req.user.id);
  if (!ctx) return res.status(404).json({ error: 'Task not found.' });
  const myRole = ctx.my_role || null;
  if (myRole !== 'admin') {
    return res.status(403).json({ error: 'Only admins can delete tasks.' });
  }
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  writeEvent(ctx.project_id, null, req.user.id, 'task.deleted', { title: ctx.title });
  res.json({ ok: true });
});

// ---------------- comments ----------------

// Per-task feed: the events specific to one task. Used by the task modal.
taskRoutes.get('/:id/feed', (req, res) => {
  const ctx = loadTaskCtx(req.params.id, req.user.id);
  if (!ctx) return res.status(404).json({ error: 'Task not found.' });
  if (!ctx.my_role) return res.status(403).json({ error: 'Not your team.' });

  const rows = db.prepare(`
    SELECT e.id, e.kind, e.payload, e.created_at,
           u.display_name AS actor_name, u.id AS actor_id
    FROM events e
    JOIN users u ON u.id = e.actor_id
    WHERE e.task_id = ?
    ORDER BY e.created_at ASC, e.id ASC
  `).all(req.params.id).map(e => ({
    ...e,
    payload: e.payload ? JSON.parse(e.payload) : null,
  }));

  res.json({ feed: rows });
});

taskRoutes.post('/:id/comments', (req, res) => {
  const ctx = loadTaskCtx(req.params.id, req.user.id);
  if (!ctx) return res.status(404).json({ error: 'Task not found.' });
  if (!ctx.my_role) return res.status(403).json({ error: 'Not your team.' });

  const body = (req.body?.body || '').trim();
  if (body.length < 1) return res.status(400).json({ error: 'Comment is empty.' });
  if (body.length > 2000) return res.status(400).json({ error: 'Comment too long (2000 max).' });

  writeEvent(ctx.project_id, ctx.id, req.user.id, 'task.commented', { body });
  res.json({ ok: true });
});
