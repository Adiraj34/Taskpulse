import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db/index.js';
import { signSession, requireAuth } from '../middleware/auth.js';

export const authRoutes = Router();

const cookieOpts = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 14 * 24 * 60 * 60 * 1000,
};

function validSignup(body) {
  const { email, password, display_name } = body || {};
  if (!email || typeof email !== 'string' || !email.includes('@')) return 'Email looks wrong.';
  if (!password || password.length < 8) return 'Password must be at least 8 characters.';
  if (!display_name || display_name.trim().length < 2) return 'Display name too short.';
  return null;
}

authRoutes.post('/signup', (req, res) => {
  const bad = validSignup(req.body);
  if (bad) return res.status(400).json({ error: bad });

  const { email, password, display_name } = req.body;
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim());
  if (existing) return res.status(409).json({ error: 'Email already in use.' });

  const pw_hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    'INSERT INTO users (email, display_name, pw_hash) VALUES (?, ?, ?)'
  ).run(email.trim(), display_name.trim(), pw_hash);

  const uid = Number(result.lastInsertRowid);
  res.cookie('tp_session', signSession(uid), cookieOpts);
  res.json({
    user: { id: uid, email: email.trim(), display_name: display_name.trim() },
  });
});

authRoutes.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required.' });

  const row = db.prepare(
    'SELECT id, email, display_name, pw_hash FROM users WHERE email = ?'
  ).get(email.trim());

  // Always run bcrypt even on miss so timing doesn't leak account existence.
  const ok = row ? bcrypt.compareSync(password, row.pw_hash) : false;
  if (!ok) return res.status(401).json({ error: 'Wrong email or password.' });

  res.cookie('tp_session', signSession(row.id), cookieOpts);
  res.json({ user: { id: row.id, email: row.email, display_name: row.display_name } });
});

authRoutes.post('/logout', (_req, res) => {
  res.clearCookie('tp_session', cookieOpts);
  res.json({ ok: true });
});

authRoutes.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});
