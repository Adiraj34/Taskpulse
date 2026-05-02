import jwt from 'jsonwebtoken';
import { db } from '../db/index.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-change-me-in-prod';

export function signSession(userId) {
  return jwt.sign({ uid: userId }, SECRET, { expiresIn: '14d' });
}

export function loadUser(req, _res, next) {
  const token = req.cookies?.tp_session;
  if (!token) return next();
  try {
    const { uid } = jwt.verify(token, SECRET);
    const user = db.prepare(
      'SELECT id, email, display_name FROM users WHERE id = ?'
    ).get(uid);
    if (user) req.user = { id: user.id, email: user.email, display_name: user.display_name };
  } catch {
    // bad/expired token — treat as anonymous
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Sign in required.' });
  next();
}

// Verifies caller is a member of the team. role='admin' enforces admin role too.
export function requireTeamRole(role) {
  return (req, res, next) => {
    const teamId = Number(req.params.teamId || req.body.team_id);
    if (!teamId) return res.status(400).json({ error: 'team_id missing.' });

    const m = db.prepare(
      'SELECT role FROM memberships WHERE team_id = ? AND user_id = ?'
    ).get(teamId, req.user.id);

    if (!m) return res.status(403).json({ error: 'Not a member of this team.' });
    if (role === 'admin' && m.role !== 'admin') {
      return res.status(403).json({ error: 'Team admins only.' });
    }
    req.membership = { role: m.role };
    next();
  };
}
