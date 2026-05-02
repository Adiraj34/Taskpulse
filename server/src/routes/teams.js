import { Router } from 'express';
import crypto from 'node:crypto';
import { db, tx } from '../db/index.js';
import { requireAuth, requireTeamRole } from '../middleware/auth.js';

export const teamRoutes = Router();
teamRoutes.use(requireAuth);

teamRoutes.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT t.id, t.name, t.created_at, m.role
    FROM teams t
    JOIN memberships m ON m.team_id = t.id
    WHERE m.user_id = ?
    ORDER BY t.created_at DESC
  `).all(req.user.id);
  res.json({ teams: rows });
});

teamRoutes.post('/', (req, res) => {
  const name = (req.body?.name || '').trim();
  if (name.length < 2) return res.status(400).json({ error: 'Team name too short.' });

  const teamId = tx(() => {
    const t = db.prepare('INSERT INTO teams (name, created_by) VALUES (?, ?)').run(name, req.user.id);
    db.prepare(
      "INSERT INTO memberships (team_id, user_id, role) VALUES (?, ?, 'admin')"
    ).run(t.lastInsertRowid, req.user.id);
    return Number(t.lastInsertRowid);
  });

  res.json({ team: { id: teamId, name, role: 'admin' } });
});

teamRoutes.get('/:teamId/members', requireTeamRole('member'), (req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.display_name, u.email, m.role, m.joined_at
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    WHERE m.team_id = ?
    ORDER BY (m.role = 'admin') DESC, u.display_name ASC
  `).all(req.params.teamId);
  res.json({ members: rows });
});

// Direct add by email — useful when the admin already knows the user is signed up.
teamRoutes.post('/:teamId/members', requireTeamRole('admin'), (req, res) => {
  const email = (req.body?.email || '').trim();
  const role = req.body?.role === 'admin' ? 'admin' : 'member';
  if (!email) return res.status(400).json({ error: 'Email required.' });

  const u = db.prepare('SELECT id, display_name FROM users WHERE email = ?').get(email);
  if (!u) return res.status(404).json({ error: 'No user with that email yet — share an invite link instead.' });

  const dup = db.prepare(
    'SELECT id FROM memberships WHERE team_id = ? AND user_id = ?'
  ).get(req.params.teamId, u.id);
  if (dup) return res.status(409).json({ error: 'Already a member.' });

  db.prepare(
    'INSERT INTO memberships (team_id, user_id, role) VALUES (?, ?, ?)'
  ).run(req.params.teamId, u.id, role);

  res.json({ ok: true, member: { id: u.id, display_name: u.display_name, role } });
});

// ---------------- invite links ----------------

// Tokens are 12 url-safe characters. Plenty of entropy for short-lived
// invites and they fit in a typed URL if needed.
function makeToken() {
  return crypto.randomBytes(9).toString('base64url');  // ~12 chars
}

// List active invites for a team (admin-only).
teamRoutes.get('/:teamId/invites', requireTeamRole('admin'), (req, res) => {
  const rows = db.prepare(`
    SELECT i.id, i.token, i.role, i.created_at, i.expires_at, i.uses_left,
           u.display_name AS created_by_name
    FROM invite_tokens i
    JOIN users u ON u.id = i.created_by
    WHERE i.team_id = ?
    ORDER BY i.created_at DESC
  `).all(req.params.teamId);
  res.json({ invites: rows });
});

// Create an invite. Body: { role?, days_valid?, max_uses? }
teamRoutes.post('/:teamId/invites', requireTeamRole('admin'), (req, res) => {
  const role = req.body?.role === 'admin' ? 'admin' : 'member';
  const days = Math.min(30, Math.max(1, Number(req.body?.days_valid) || 7));
  const maxUses = Math.min(50, Math.max(1, Number(req.body?.max_uses) || 1));

  const expires = new Date(Date.now() + days * 86400_000).toISOString();
  const token = makeToken();

  db.prepare(`
    INSERT INTO invite_tokens (team_id, token, role, created_by, expires_at, uses_left)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(req.params.teamId, token, role, req.user.id, expires, maxUses);

  res.json({ token, role, expires_at: expires, uses_left: maxUses });
});

teamRoutes.delete('/:teamId/invites/:inviteId', requireTeamRole('admin'), (req, res) => {
  db.prepare('DELETE FROM invite_tokens WHERE id = ? AND team_id = ?')
    .run(req.params.inviteId, req.params.teamId);
  res.json({ ok: true });
});

// Look up an invite (any signed-in user). Used by the join page to show
// "you're being invited to <Team> as <role>" before accepting.
teamRoutes.get('/invites/:token', (req, res) => {
  const row = db.prepare(`
    SELECT i.token, i.role, i.uses_left, i.expires_at,
           t.id AS team_id, t.name AS team_name
    FROM invite_tokens i
    JOIN teams t ON t.id = i.team_id
    WHERE i.token = ?
  `).get(req.params.token);

  if (!row) return res.status(404).json({ error: 'Invite not found or already used up.' });
  if (row.uses_left <= 0) return res.status(410).json({ error: 'Invite already used up.' });
  if (row.expires_at && new Date(row.expires_at) < new Date()) {
    return res.status(410).json({ error: 'Invite has expired.' });
  }
  res.json({ invite: row });
});

// Accept invite — joins the team. Decrements uses_left atomically.
teamRoutes.post('/invites/:token/accept', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Sign in to accept.' });

  const result = tx(() => {
    const inv = db.prepare(`
      SELECT id, team_id, role, uses_left, expires_at
      FROM invite_tokens WHERE token = ?
    `).get(req.params.token);

    if (!inv) return { error: 'Invite not found.', status: 404 };
    if (inv.uses_left <= 0) return { error: 'Invite already used up.', status: 410 };
    if (inv.expires_at && new Date(inv.expires_at) < new Date()) {
      return { error: 'Invite has expired.', status: 410 };
    }

    const existing = db.prepare(
      'SELECT id FROM memberships WHERE team_id = ? AND user_id = ?'
    ).get(inv.team_id, req.user.id);
    if (existing) return { error: 'You are already in this team.', status: 409, team_id: inv.team_id };

    db.prepare(
      'INSERT INTO memberships (team_id, user_id, role) VALUES (?, ?, ?)'
    ).run(inv.team_id, req.user.id, inv.role);

    db.prepare('UPDATE invite_tokens SET uses_left = uses_left - 1 WHERE id = ?').run(inv.id);
    return { team_id: inv.team_id };
  });

  if (result.error) return res.status(result.status).json(result);
  res.json({ ok: true, team_id: result.team_id });
});
