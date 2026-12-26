import { useRef, useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import type { Message } from '../types';
import type { TwinWebSocketEvent } from '../../../shared/websocket/types';
import { useMessageHandler, type ActiveChatRequest } from './useMessageHandler';

jest.mock('react-hot-toast', () => ({ __esModule: true, default: { error: jest.fn() } }));

function setup() {
  const onSessionCreated = jest.fn();
  const onStreamingStart = jest.fn();
  const onStreamingEnd = jest.fn();
  const { result } = renderHook(() => {
    const activeRequest = useRef<ActiveChatRequest | null>({ clientMessageId: 'request' });
    const [messages, setMessages] = useState<Message[]>([
      { sessionId: undefined, clientMessageId: 'request', question: 'hello', aiResponse: '' },
      { sessionId: 'other-session', clientMessageId: 'other', question: 'other', aiResponse: 'untouched' },
    ]);
    const { handleWsEvent } = useMessageHandler({ activeRequest, onSessionCreated, onStreamingStart, onStreamingEnd });
    return { messages, activeRequest, receive: (event: TwinWebSocketEvent) => handleWsEvent(event, setMessages) };
  });
  const receive = (event: TwinWebSocketEvent) => act(() => result.current.receive(event));
  return { result, receive, onSessionCreated, onStreamingStart, onStreamingEnd };
}

test('correlates session creation and deltas and ignores unrelated or late events', () => {
  const { result, receive, onSessionCreated, onStreamingStart, onStreamingEnd } = setup();
  receive({ type: 'SESSION_CREATED', clientMessageId: 'other', sessionId: 'foreign' });
  receive({ type: 'START', clientMessageId: 'other', sessionId: 'foreign' });
  expect(onSessionCreated).not.toHaveBeenCalled();
  expect(onStreamingStart).not.toHaveBeenCalled();

  receive({ type: 'SESSION_CREATED', clientMessageId: 'request', sessionId: 'session-id' });
  receive({ type: 'START', clientMessageId: 'request', sessionId: 'session-id' });
  receive({ type: 'DELTA', clientMessageId: 'request', sessionId: 'session-id', delta: 'Hello' });
  receive({ type: 'DELTA', clientMessageId: 'request', sessionId: 'wrong', delta: 'wrong' });
  receive({ type: 'DELTA', clientMessageId: 'request', sessionId: 'session-id', delta: ' world' });
  receive({ type: 'DONE', clientMessageId: 'request', sessionId: 'session-id', fullText: 'Hello world' });
  receive({ type: 'DELTA', clientMessageId: 'request', sessionId: 'session-id', delta: 'late' });
  receive({ type: 'ERROR', clientMessageId: 'request', sessionId: 'session-id', error: 'late' });

  expect(result.current.messages[0]).toMatchObject({ sessionId: 'session-id', aiResponse: 'Hello world' });
  expect(result.current.messages[1].aiResponse).toBe('untouched');
  expect(onStreamingEnd).toHaveBeenCalledTimes(1);
  expect(result.current.activeRequest.current).toBeNull();
});

test('intentional cancellation retains partial text and terminates the matching request once', () => {
  const { result, receive, onStreamingEnd } = setup();
  receive({ type: 'DELTA', clientMessageId: 'request', delta: 'partial' });
  receive({ type: 'ERROR', clientMessageId: 'request', errorCode: 'CHAT_CANCELLED', error: 'Generation cancelled.' });
  receive({ type: 'DONE', clientMessageId: 'request', fullText: 'late' });
  expect(result.current.messages[0]).toMatchObject({ aiResponse: 'partial', statusMessage: 'Generation cancelled.' });
  expect(onStreamingEnd).toHaveBeenCalledTimes(1);
});
