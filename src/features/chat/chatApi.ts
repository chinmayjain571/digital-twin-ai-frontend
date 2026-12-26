import api from '../../shared/api/axios';
import { checkAuthScope, getAuthScope, PrivateCache } from '../../shared/api/privateCache';

const CACHE_TTL = 60 * 1000; // 1 minute

const getCache = (cache: PrivateCache, key: string) => {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() - item.timestamp > CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  return item.data;
};

const setCache = (cache: PrivateCache, key: string, data: any) => {
  cache.set(key, { data, timestamp: Date.now() });
};

// Get Chat History
export const getChatHistory = async (sessionId: string, page = 0, size = 30, signal?: AbortSignal) => {
  const scope = getAuthScope();
  const response = await api.get(`twin/chat/${sessionId}`, {
    params: {page, size}, signal
  });
  checkAuthScope(scope);
  // { messages: Message[], hasMore: boolean }
  return response.data;
};

// Get Chat Session History
export const getAllChatSessions = async (searchQuery: string, signal?: AbortSignal) => {
  const scope = getAuthScope();
  const cache = scope.chat;
  const cacheKey = `chat_sessions_${searchQuery || 'all'}`;
  const cached = getCache(cache, cacheKey);
  if (cached) return cached;

  const response = await api.get('twin/chat/sessions', {
    params: searchQuery ? { searchQuery } : {},
    signal
  });
  checkAuthScope(scope);
  setCache(cache, cacheKey, response.data);
  return response.data;
}

// Clearing old chat session for layout update
export const clearChatSessionsCache = () => {
  getAuthScope().chat = new Map();
};

// Delete a Chat Session
export const deleteChatSession = async (sessionId: string) => {
  const scope = getAuthScope();
  const response = await api.delete(`twin/chat/session/${sessionId}`);
  checkAuthScope(scope);
  clearChatSessionsCache();
  return response.data;
};

