import { CanceledError } from 'axios';

type CacheEntry = { data: any; timestamp: number };
export type PrivateCache = Map<string, CacheEntry>;

type AuthScope = {
  token: string | null;
  chat: PrivateCache;
};

let currentScope: AuthScope | undefined;

export function getAuthScope(): AuthScope {
  const token = localStorage.getItem('token');
  if (!currentScope || currentScope.token !== token) {
    currentScope = { token, chat: new Map() };
  }
  return currentScope;
}

export function clearPrivateCaches() {
  currentScope = undefined;
}

export function checkAuthScope(scope: AuthScope) {
  if (getAuthScope() !== scope) {
    throw new CanceledError('Authentication session changed');
  }
}
