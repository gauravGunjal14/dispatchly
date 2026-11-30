'use client';

import { useState, useEffect, useRef } from 'react';
import { getSocket, subscribeSocketChange } from '@/lib/socket';

/**
 * Returns the current authenticated Socket.IO client (or null before login).
 * Re-renders whenever the socket is created, recreated on token refresh, or disconnected.
 */
export function useSocket() {
  const [socket, setSocket] = useState(() => getSocket());

  useEffect(() => {
    setSocket(getSocket());
    const unsubscribe = subscribeSocketChange((nextSocket) => {
      setSocket(nextSocket);
    });
    return unsubscribe;
  }, []);

  return socket;
}

/**
 * Subscribes to a Socket.IO event safely even if the socket starts as null or is recreated.
 * Uses a ref for the handler so listeners do not churn across renders and clean up cleanly.
 */
export function useSocketEvent(eventName, handler) {
  const socket = useSocket();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!socket || !eventName) return undefined;

    const listener = (...args) => {
      if (typeof handlerRef.current === 'function') {
        handlerRef.current(...args);
      }
    };

    socket.on(eventName, listener);
    return () => {
      socket.off(eventName, listener);
    };
  }, [socket, eventName]);
}

/**
 * Runs a room-join callback immediately when connected AND on every subsequent reconnect.
 */
export function useSocketRoom(onJoin, deps = []) {
  const socket = useSocket();
  const onJoinRef = useRef(onJoin);
  onJoinRef.current = onJoin;

  useEffect(() => {
    if (!socket) return undefined;

    const handleConnect = () => {
      if (typeof onJoinRef.current === 'function') {
        onJoinRef.current(socket);
      }
    };

    if (socket.connected) {
      handleConnect();
    }

    socket.on('connect', handleConnect);
    return () => {
      socket.off('connect', handleConnect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, ...deps]);
}
