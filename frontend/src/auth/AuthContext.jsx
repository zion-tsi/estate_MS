import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('estateEaseToken'));
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem('estateEaseToken');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => clearSession();
    window.addEventListener('estate-ease:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('estate-ease:unauthorized', handleUnauthorized);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    const loadUser = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.get('/auth/me');
        if (active) setUser(data.user);
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    };
    loadUser();
    return () => { active = false; };
  }, [token, clearSession]);

  const applyAuthResponse = useCallback((data) => {
    localStorage.setItem('estateEaseToken', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const login = useCallback(async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    return applyAuthResponse(data);
  }, [applyAuthResponse]);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return applyAuthResponse(data);
  }, [applyAuthResponse]);

  const logout = useCallback(() => clearSession(), [clearSession]);

  const value = useMemo(() => ({
    user,
    token,
    loading,
    isAuthenticated: Boolean(user && token),
    login,
    register,
    logout,
    refreshUser: async () => {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      return data.user;
    },
  }), [user, token, loading, login, register, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
