import { io } from 'socket.io-client';
import { getToken } from './api';

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost'
    ? window.location.origin
    : 'http://localhost:5000');

let socket = null;

export function connectSocket({ anonymous = false } = {}) {
  const token = getToken();
  if (!token && !anonymous) return null;
  const auth = token ? { token } : {};

  if (socket) {
    const needsAuthUpdate = token && socket.auth?.token !== token;
    if (needsAuthUpdate) {
      socket.auth = auth;
      if (socket.connected) socket.disconnect().connect();
      else socket.connect();
      return socket;
    }
    if (!socket.connected) socket.connect();
    return socket;
  }

  socket = io(SOCKET_URL, {
    auth,
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 8,
    reconnectionDelay: 1500,
  });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function emitTyping(conversationId, isTyping) {
  if (socket?.connected) socket.emit(isTyping ? 'typing:start' : 'typing:stop', { conversationId });
}

export default { connectSocket, getSocket, disconnectSocket, emitTyping };
