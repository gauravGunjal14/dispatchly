'use client';

import { io } from 'socket.io-client';
import { getApiBaseUrl } from './api';

const ACCESS_TOKEN_KEY = 'dispatchly_access_token';
const REFRESH_TOKEN_KEY = 'dispatchly_refresh_token';
const BACKOFF_MS = [1000, 2000, 4000];
const MAX_REFRESH_ATTEMPTS = BACKOFF_MS.length;

let socket = null;
let currentToken = null;
let storageHooked = false;
let refreshInFlight = null;
let refreshAttempts = 0;

const socketListeners = new Set();

function notifySocketListeners() {
  socketListeners.forEach((cb) => {
    try {
      cb(socket);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export const subscribeSocketChange = (listener) => {
  socketListeners.add(listener);
  return () => {
    socketListeners.delete(listener);
  };
};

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

function forceSignOut() {
  disconnectSocket();
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    window.dispatchEvent(new CustomEvent('dispatchly:auth-signout'));
  }
}

async function refreshAccessTokenAndReconnect() {
  if (typeof window === 'undefined') return null;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    if (refreshAttempts >= MAX_REFRESH_ATTEMPTS) {
      forceSignOut();
      return null;
    }

    const refreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refreshToken) {
      forceSignOut();
      return null;
    }

    const delayMs = BACKOFF_MS[refreshAttempts] || BACKOFF_MS[BACKOFF_MS.length - 1];
    refreshAttempts += 1;
    await new Promise((resolve) => setTimeout(resolve, delayMs));

    try {
      const apiBase = getApiBaseUrl();
      const res = await fetch(`${apiBase}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      const data = await res.json().catch(() => ({}));
      const newAccessToken = data?.data?.tokens?.accessToken;
      const newRefreshToken = data?.data?.tokens?.refreshToken;

      if (!res.ok || !newAccessToken) {
        if (res.status === 401 || res.status === 403 || refreshAttempts >= MAX_REFRESH_ATTEMPTS) {
          forceSignOut();
        }
        return null;
      }

      window.localStorage.setItem(ACCESS_TOKEN_KEY, newAccessToken);
      if (newRefreshToken) {
        window.localStorage.setItem(REFRESH_TOKEN_KEY, newRefreshToken);
      }

      return reconnectSocket(newAccessToken);
    } catch {
      if (refreshAttempts >= MAX_REFRESH_ATTEMPTS) {
        forceSignOut();
      }
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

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
    refreshAttempts = 0;
    console.log('[Socket] Connected to Dispatchly real-time gateway:', socket.id);
  });

  socket.on('auth:expired', () => {
    refreshAccessTokenAndReconnect();
  });

  socket.on('connect_error', (err) => {
    if (err?.message === 'unauthorized') {
      refreshAccessTokenAndReconnect();
    }
  });

  socket.on('disconnect', (reason) => {
    console.log('[Socket] Disconnected:', reason);
  });

  notifySocketListeners();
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
  notifySocketListeners();
  return socket;
};

export const disconnectSocket = () => {
  currentToken = null;
  refreshAttempts = 0;
  if (socket) {
    socket.disconnect();
    socket = null;
    notifySocketListeners();
  }
};
