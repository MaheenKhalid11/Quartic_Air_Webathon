import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import i18n from '../i18n/index.js';
import { api, getToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());
  const qc = useQueryClient();

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { user } = await api('/auth/me');
      setUser(user);
      return user;
    } catch {
      setToken(null);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = useCallback(
    ({ token, user }) => {
      setToken(token);
      setUser(user);
      qc.clear();
      if (user.language && user.language !== i18n.language) i18n.changeLanguage(user.language);
    },
    [qc],
  );

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    qc.clear();
  }, [qc]);

  const value = useMemo(() => ({ user, loading, signIn, signOut, refresh, setUser }), [user, loading, signIn, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export function RequireAuth({ children, role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="mx-auto max-w-6xl px-4 py-24 text-ink-3">Loading…</div>;
  if (!user) {
    const signin = role === 'doctor' ? '/doctor/signin' : '/signin';
    return <Navigate to={`${signin}?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  if (role && !(Array.isArray(role) ? role : [role]).includes(user.role)) return <Navigate to={homeFor(user)} replace />;
  return children;
}

export function homeFor(user) {
  if (!user) return '/';
  if (user.role === 'admin') return '/admin';
  if (user.role === 'doctor') return '/doctor';
  return '/app';
}
