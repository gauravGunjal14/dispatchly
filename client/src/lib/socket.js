'use client';

import { io } from 'socket.io-client';

const ACCESS_TOKEN_KEY = 'dispatchly_access_token';
let socket = null;
let currentToken = null;
let storageHooked = false;

export const getSocketUrl = () => {
  if (process.env.NEXT_PUBLIC_SOCKET_URL) {
    return process.env.NEXT_PUBLIC_SOCKET_URL.replace(/\/+$/, '');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'NEXT_PUBLIC_SOCKET_URL environment variable is missing in production! Please configure it in your Vercel deployment settings.'
    );
  }
  return 'http://localhost:5000';
};

function ensureStorageListener() {
  if (typeof window === 'undefined' || storageHooked) return;
  storageHooked = true;

  // Detect same-tab token refreshes written by apiClient to localStorage
  const origSetItem = window.localStorage.setItem.bind(window.localStorage);
  window.localStorage.setItem = (key, value) => {
    origSetItem(key, value);
    if (key === ACCESS_TOKEN_KEY && value && value !== currentToken) {
      reconnectSocket(value);
    }
  };

  // Detect cross-tab token refreshes or logouts
  window.addEventListener('storage', (event) => {
    if (event.key !== ACCESS_TOKEN_KEY) return;
    if (event.newValue && event.newValue !== currentToken) {
      reconnectSocket(event.newValue);
    } else if (!event.newValue) {
      disconnectSocket();
    }
  });
}

function createSocketInstance(token) {
  const SOCKET_URL = getSocketUrl();
  currentToken = token;

  socket = io(SOCKET_URL, {
    autoConnect: true,
    transports: ['websocket', 'polling'],
    auth: { token },
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
  });

  socket.on('connect', () => {
    console.log('[Socket] Connected to Dispatchly real-time gateway:', socket.id);
  });

  socket.on('auth:expired', () => {
    const latest = typeof window !== 'undefined' ? window.localStorage.getItem(ACCESS_TOKEN_KEY) : null;
    if (latest && latest !== currentToken) {
      reconnectSocket(latest);
    }
  });

  socket.on('disconnect', (reason) => {
    console.log('[Socket] Disconnected:', reason);
  });

  return socket;
}

export const getSocket = () => {
  if (typeof window === 'undefined') return null;
  ensureStorageListener();

  const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) {
    return null;
  }

  if (!socket) {
    return createSocketInstance(token);
  }

  if (token !== currentToken) {
    return reconnectSocket(token);
  }

  return socket;
};

export const reconnectSocket = (newToken) => {
  if (typeof window === 'undefined') return null;
  ensureStorageListener();

  const token = newToken || window.localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) {
    disconnectSocket();
    return null;
  }

  if (!socket) {
    return createSocketInstance(token);
  }

  currentToken = token;
  socket.auth = { token };
  if (socket.connected) {
    socket.disconnect();
  }
  socket.connect();
  return socket;
};

export const disconnectSocket = () => {
  currentToken = null;
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
