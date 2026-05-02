import express from 'express';
import cookieParser from 'cookie-parser';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import cors from 'cors';

import { loadUser } from './middleware/auth.js';
import { authRoutes } from './routes/auth.js';
import { teamRoutes } from './routes/teams.js';
import { projectRoutes } from './routes/projects.js';
import { taskRoutes } from './routes/tasks.js';
import { dashRoutes } from './routes/dashboard.js';

const here = dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(loadUser);

app.get('/api/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

app.use('/api/auth', authRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/dashboard', dashRoutes);

const clientBuild = join(here, '../../client/build');
if (existsSync(clientBuild)) {
  app.use(express.static(clientBuild));
  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(join(clientBuild, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[err]', err);
  res.status(500).json({ error: 'Something broke on our end.' });
});

const port = Number(process.env.PORT) || 5000;
app.listen(port, () => {
  console.log(`taskpulse listening on :${port}`);
});
