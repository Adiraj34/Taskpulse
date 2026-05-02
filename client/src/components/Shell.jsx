import { NavLink } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';

export function Shell({ children }) {
  const { user, logout } = useAuth();
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          Task<em>Pulse</em><span className="brand-dot" />
        </div>
        <nav>
          <NavLink to="/" end className={({ isActive }) => isActive ? 'active' : ''}>
            Dashboard
          </NavLink>
          <NavLink to="/teams" className={({ isActive }) => isActive ? 'active' : ''}>
            Teams
          </NavLink>
        </nav>
        <div className="who">
          <div className="label">Signed in</div>
          <div className="name">{user.display_name}</div>
          <button className="ghost tiny" style={{ marginTop: 8 }} onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
