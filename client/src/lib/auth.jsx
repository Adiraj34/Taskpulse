import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/api/auth/me')
      .then(d => setUser(d.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const value = {
    user,
    loading,
    login: async (email, password) => {
      const d = await api.post('/api/auth/login', { email, password });
      setUser(d.user);
    },
    signup: async (email, password, display_name) => {
      const d = await api.post('/api/auth/signup', { email, password, display_name });
      setUser(d.user);
    },
    logout: async () => {
      await api.post('/api/auth/logout');
      setUser(null);
    },
  };

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  return useContext(AuthCtx);
}
