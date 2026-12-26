import { act, renderHook } from '@testing-library/react';
import { createTwinSocket } from './twinSocket';
import { WebSocketProvider, useWebSocketContext } from './WebSocketContext';

jest.mock('../../features/auth/AuthContext', () => ({ useAuth: () => ({ user: { verified: true } }) }));
jest.mock('./twinSocket', () => ({ createTwinSocket: jest.fn() }));

test('tracks requests by session, sends cancellation, and clears interrupted runs on disconnect', () => {
  localStorage.setItem('token', 'test-auth-token');
  const socket = { client: { connected: true }, sendChat: jest.fn(), cancel: jest.fn(), disconnect: jest.fn() };
  const create = createTwinSocket as jest.Mock;
  create.mockReturnValue(socket);
  const { result, unmount } = renderHook(() => useWebSocketContext(), { wrapper: WebSocketProvider });
  const callbacks = create.mock.calls[0][0];
  const handler = jest.fn();
  const unsubscribe = result.current.subscribe(handler);

  act(() => callbacks.onConnect());
  expect(result.current.connectionReady).toBe(true);
  act(() => { expect(result.current.sendChat({ userQuestion: 'hello', clientMessageId: 'request' })).toBe(true); });
  act(() => callbacks.onEvent({ type: 'SESSION_CREATED', clientMessageId: 'request', sessionId: 'session-id' }));
  act(() => callbacks.onEvent({ type: 'DELTA', clientMessageId: 'request', sessionId: 'session-id', delta: 'partial' }));
  expect(result.current.getPendingChat('session-id')?.aiResponse).toBe('partial');
  expect(result.current.cancelChat('request')).toBe(true);
  expect(socket.cancel).toHaveBeenCalledWith('request');

  act(() => callbacks.onDisconnect());
  expect(result.current.connectionReady).toBe(false);
  expect(result.current.getPendingChat('session-id')).toBeUndefined();
  expect(handler).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'ERROR', errorCode: 'CHAT_DISCONNECTED', clientMessageId: 'request' }));
  const eventCount = handler.mock.calls.length;
  act(() => callbacks.onEvent({ type: 'DONE', clientMessageId: 'request', fullText: 'late' }));
  expect(handler).toHaveBeenCalledTimes(eventCount);
  act(() => callbacks.onConnect());
  expect(result.current.connectionReady).toBe(true);
  expect(socket.sendChat).toHaveBeenCalledTimes(1);
  unsubscribe();
  unmount();
  localStorage.removeItem('token');
});
