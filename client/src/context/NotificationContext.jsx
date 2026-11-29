import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import api from '../lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { connectSocket, getSocket } from '../lib/socket';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [loading, setLoading] = useState(false);
  const loadedFor = useRef(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [notes, msg] = await Promise.all([
        api.get('/notifications', { params: { limit: 12 } }),
        api.get('/conversations/unread-count').catch(() => null),
      ]);
      setNotifications(notes.data.data || []);
      setUnread(notes.data.meta?.unread ?? notes.data.unread ?? 0);
      if (msg) setUnreadMessages(msg.data.data?.unread ?? msg.data.data?.count ?? 0);
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnread(0);
      setUnreadMessages(0);
      loadedFor.current = null;
      return;
    }
    if (loadedFor.current !== user._id) {
      loadedFor.current = user._id;
      load();
    }
  }, [user, load]);

  useEffect(() => {
    if (!user) return undefined;
    const socket = getSocket() || connectSocket();
    if (!socket) return undefined;

    const onNotification = (payload) => {
      const note = payload?.notification || payload;
      if (!note || !note.title) return;
      setNotifications((list) => [note, ...list].slice(0, 20));
      setUnread((n) => n + 1);
      toast.info(note.message || note.title, { title: note.title });
    };
    const onMessage = (payload) => {
      const msg = payload?.message || payload;
      if (!msg) return;
      setUnreadMessages((n) => n + 1);
    };
    socket.on('notification:new', onNotification);
    socket.on('message:new', onMessage);
    return () => {
      socket.off('notification:new', onNotification);
      socket.off('message:new', onMessage);
    };
  }, [user, toast]);

  const markRead = useCallback(async (id) => {
    setNotifications((list) => list.map((n) => (n._id === id ? { ...n, read: true } : n)));
    setUnread((n) => Math.max(0, n - 1));
    await api.patch(`/notifications/${id}/read`).catch(() => {});
  }, []);

  const markAllRead = useCallback(async () => {
    setNotifications((list) => list.map((n) => ({ ...n, read: true })));
    setUnread(0);
    await api.patch('/notifications/read-all').catch(() => {});
  }, []);

  const remove = useCallback(async (id) => {
    setNotifications((list) => list.filter((n) => n._id !== id));
    await api.delete(`/notifications/${id}`).catch(() => {});
  }, []);

  const clearRead = useCallback(async () => {
    setNotifications((list) => list.filter((n) => !n.read));
    await api.delete('/notifications/clear-read').catch(() => {});
  }, []);

  const value = useMemo(
    () => ({
      notifications,
      unread,
      unreadMessages,
      loading,
      refresh: load,
      markRead,
      markAllRead,
      remove,
      clearRead,
      setUnreadMessages,
    }),
    [notifications, unread, unreadMessages, loading, load, markRead, markAllRead, remove, clearRead]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}

export default NotificationContext;
