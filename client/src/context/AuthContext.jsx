import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import api, { getToken, setToken } from '../lib/api';
import { clearChatHistory } from '../lib/chatHistory';
import { connectSocket, disconnectSocket } from '../lib/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [integrations, setIntegrations] = useState(null);
  const userRef = useRef(null);
  userRef.current = user;

  const clearSessionChat = useCallback(() => {
    const current = userRef.current;
    clearChatHistory(current?._id || current?.email);
  }, []);

  const hydrate = useCallback(async () => {
    if (!getToken()) {
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data.user);
      connectSocket();
      return res.data.data.user;
    } catch {
      setToken(null);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrate();
    api
      .get('/auth/integrations')
      .then((res) => setIntegrations(res.data.data))
      .catch(() => setIntegrations(null));

    const onLogout = () => {
      clearSessionChat();
      setUser(null);
      setToken(null);
      disconnectSocket();
    };
    window.addEventListener('propertyhub:logout', onLogout);
    return () => window.removeEventListener('propertyhub:logout', onLogout);
  }, [hydrate, clearSessionChat]);

  const login = useCallback(async (credentials) => {
    const res = await api.post('/auth/login', credentials);
    const { user: nextUser, accessToken } = res.data.data;
    setToken(accessToken);
    setUser(nextUser);
    connectSocket();
    return nextUser;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await api.post('/auth/register', payload);
    const data = res.data.data;
    if (data?.accessToken) {
      setToken(data.accessToken);
      setUser(data.user);
      connectSocket();
    }
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* ignore */
    }
    clearSessionChat();
    setToken(null);
    setUser(null);
    disconnectSocket();
  }, [clearSessionChat]);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    setUser(res.data.data.user);
    return res.data.data.user;
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const res = await api.patch('/auth/profile', payload);
    setUser(res.data.data.user || res.data.data);
    return res.data;
  }, []);

  const value = useMemo(
    () => ({
      user,
      setUser,
      loading,
      integrations,
      isAuthenticated: Boolean(user),
      role: user?.role,
      login,
      register,
      logout,
      refreshUser,
      updateProfile,
      hasRole: (...roles) => Boolean(user && roles.includes(user.role)),
    }),
    [user, loading, integrations, login, register, logout, refreshUser, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export default AuthContext;
