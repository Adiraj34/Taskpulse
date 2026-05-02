import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './lib/auth.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { Shell } from './components/Shell.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { TeamsPage } from './pages/TeamsPage.jsx';
import { TeamPage } from './pages/TeamPage.jsx';
import { ProjectPage } from './pages/ProjectPage.jsx';
import { JoinPage } from './pages/JoinPage.jsx';

export function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ padding: 60, display: 'grid', placeItems: 'center', height: '100vh' }}>
        <div className="muted mono tiny">loading session…</div>
      </div>
    );
  }

  // Join links work either logged in or out. If logged out, JoinPage shows
  // a sign-in nudge but still describes the team being joined.
  if (!user) {
    return (
      <Routes>
        <Route path="/join/:token" element={<JoinPage />} />
        <Route path="*" element={<AuthPage />} />
      </Routes>
    );
  }

  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/teams" element={<TeamsPage />} />
        <Route path="/teams/:teamId" element={<TeamPage />} />
        <Route path="/projects/:projectId" element={<ProjectPage />} />
        <Route path="/join/:token" element={<JoinPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}
