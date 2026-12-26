import React, { createContext, useContext, useEffect, useRef, useCallback, useState } from 'react';
import { createTwinSocket } from './twinSocket';
import type { PendingChat, TwinWebSocketEvent, TwinWsQuestionRequest } from './types';
import { getAuthToken } from '../../features/auth/jwtUtils';
import { useAuth } from '../../features/auth/AuthContext';
import { clearChatSessionsCache } from '../../features/chat/chatApi';

const WS_URL = (process.env.REACT_APP_WS_URL || "/ws").trim();

function notifyChatSessionsUpdated() {
  clearChatSessionsCache();
  window.dispatchEvent(new Event('chatSessionsUpdated'));
}

interface WebSocketContextType {
  connectionReady: boolean;
  isConnected: () => boolean;
  sendChat: (payload: TwinWsQuestionRequest) => boolean;
  cancelChat: (clientMessageId: string) => boolean;
  getPendingChat: (sessionId?: string) => PendingChat | undefined;
  subscribe: (handler: (event: TwinWebSocketEvent) => void) => () => void; // Returns unsubscribe function
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

/**
 * WebSocket Context Provider
 * 
 * Manages a single WebSocket connection per logged-in user
 * - Creates connection when user logs in
 * - Reuses connection across Chat component mounts/switches
 * - Properly cleans up on logout with race condition prevention
 * - Supports multiple event subscribers (e.g., multiple Chat instances)
 * - Auto-cleanup on provider unmount
 */
export const WebSocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const token = user?.verified ? getAuthToken() : '';
  
  const socketRef = useRef<ReturnType<typeof createTwinSocket> | null>(null);
  const [wsReady, setWsReady] = useState(false);
  const pendingRef = useRef(new Map<string, PendingChat>());
  
  // Multiple components can subscribe to events
  // Each subscription gets a unique ID for easy unsubscribing
  const subscribersRef = useRef<Map<string, (event: TwinWebSocketEvent) => void>>(new Map());
  const subscriberCounterRef = useRef(0);
  
  /**
   * Handler that broadcasts events to all subscribers
   */
  const handleBroadcastEvent = useCallback((event: TwinWebSocketEvent) => {
    const pending = pendingRef.current.get(event.clientMessageId);
    if (!pending || (pending.sessionId && event.sessionId && pending.sessionId !== event.sessionId)) return;

    const updated: PendingChat = { ...pending, sessionId: event.sessionId ?? pending.sessionId };
    if (event.type === 'START') updated.started = true;
    if (event.type === 'DELTA') updated.aiResponse += event.delta ?? '';
    const terminal = event.type === 'DONE' || event.type === 'ERROR';
    if (terminal) pendingRef.current.delete(event.clientMessageId);
    else pendingRef.current.set(event.clientMessageId, updated);
    if (event.type === 'SESSION_CREATED' || event.type === 'DONE') notifyChatSessionsUpdated();

    subscribersRef.current.forEach((handler) => {
      try {
        handler(event);
      } catch (error) {
        console.error('Error in WebSocket event handler:', error);
      }
    });
  }, []);

  const interruptPending = useCallback(() => {
    for (const pending of Array.from(pendingRef.current.values())) {
      handleBroadcastEvent({
        type: 'ERROR', clientMessageId: pending.clientMessageId, sessionId: pending.sessionId,
        errorCode: 'CHAT_DISCONNECTED', error: 'Connection lost. History will refresh when reconnected.',
        timestamp: Date.now(),
      });
    }
  }, [handleBroadcastEvent]);

  /**
   * Initialize WebSocket when user logs in
   * Clean up when user logs out
   */
  useEffect(() => {
    setWsReady(false);
    if (!token) return;

    let active = true;
    const connectionPendingChats = pendingRef.current;
    const socket = createTwinSocket({
      wsUrl: WS_URL,
      token,
      onEvent: (event) => {
        if (active && getAuthToken() === token) handleBroadcastEvent(event);
      },
      onConnect: () => {
        if (active && getAuthToken() === token) {
          setWsReady(true);
          notifyChatSessionsUpdated();
        }
      },
      onDisconnect: () => {
        if (active && getAuthToken() === token) {
          setWsReady(false);
          interruptPending();
        }
      },
      onStompError: (msg) => {
        if (active) {
          console.error('[WebSocket] STOMP error:', msg);
          setWsReady(false);
          if (getAuthToken() === token) interruptPending();
        }
      },
    });
    socketRef.current = socket;
    return () => {
      active = false;
      socketRef.current = null;
      connectionPendingChats.clear();
      void socket.disconnect();
    };
  }, [token, handleBroadcastEvent, interruptPending]);

  /**
   * Send a chat message via WebSocket
   */
  const sendChat = useCallback((payload: TwinWsQuestionRequest) => {
    if (token && getAuthToken() === token && socketRef.current?.client?.connected) {
      if (pendingRef.current.has(payload.clientMessageId) || Array.from(pendingRef.current.values())
          .some(pending => pending.sessionId === payload.sessionId)) return false;
      pendingRef.current.set(payload.clientMessageId, {
        clientMessageId: payload.clientMessageId, sessionId: payload.sessionId,
        question: payload.userQuestion, aiResponse: '', timestamp: new Date().toISOString(), started: false,
      });
      try {
        socketRef.current.sendChat(payload);
        return true;
      } catch (error) {
        pendingRef.current.delete(payload.clientMessageId);
        throw error;
      }
    }
    console.warn('[WebSocket] Not connected, cannot send chat');
    return false;
  }, [token]);

  const cancelChat = useCallback((clientMessageId: string) => {
    if (!token || getAuthToken() !== token || !socketRef.current?.client?.connected
        || !pendingRef.current.has(clientMessageId)) return false;
    try {
      socketRef.current.cancel(clientMessageId);
      return true;
    } catch {
      return false;
    }
  }, [token]);

  const getPendingChat = useCallback((sessionId?: string) =>
    Array.from(pendingRef.current.values()).find(pending => pending.sessionId === sessionId), []);

  /**
   * Check if WebSocket is connected and ready
   */
  const isConnected = useCallback(() => {
    return Boolean(token) && getAuthToken() === token && wsReady && (socketRef.current?.client?.connected ?? false);
  }, [token, wsReady]);

  /**
   * Subscribe to WebSocket events
   * Returns unsubscribe function
   */
  const subscribe = useCallback((handler: (event: TwinWebSocketEvent) => void) => {
    const subscriberId = `sub_${++subscriberCounterRef.current}`;
    subscribersRef.current.set(subscriberId, handler);

    // Return unsubscribe function
    return () => {
      subscribersRef.current.delete(subscriberId);
    };
  }, []);

  const value: WebSocketContextType = {
    connectionReady: wsReady,
    isConnected,
    sendChat,
    cancelChat,
    getPendingChat,
    subscribe,
  };

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
};

/**
 * Hook to use WebSocket context
 */
export const useWebSocketContext = (): WebSocketContextType => {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocketContext must be used within a WebSocketProvider');
  }
  return context;
};
