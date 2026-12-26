import { useCallback, useRef, type MutableRefObject } from 'react';
import type { Message } from '../types';
import type { TwinWebSocketEvent } from '../../../shared/websocket/types';
import { updateMessageById } from '../messageUtils';
import toast from 'react-hot-toast';
import { CHATS } from '../../../shared/constants/text';

export type ActiveChatRequest = { clientMessageId: string; sessionId?: string };

interface UseMessageHandlerOptions {
  activeRequest: MutableRefObject<ActiveChatRequest | null>;
  onSessionCreated: (sessionId: string) => void;
  onStreamingStart: () => void;
  onStreamingEnd: (event: TwinWebSocketEvent) => void;
}

export const useMessageHandler = (options: UseMessageHandlerOptions) => {
  const latest = useRef(options);
  latest.current = options;

  const handleWsEvent = useCallback((event: TwinWebSocketEvent,
    setMessages: (updater: (prev: Message[]) => Message[]) => void) => {
    const { activeRequest, onSessionCreated, onStreamingStart, onStreamingEnd } = latest.current;
    const active = activeRequest.current;
    if (!active || event.clientMessageId !== active.clientMessageId ||
        (active.sessionId && event.sessionId && event.sessionId !== active.sessionId)) return;

    if (event.sessionId) active.sessionId = event.sessionId;
    switch (event.type) {
      case 'SESSION_CREATED':
        if (!event.sessionId) return;
        setMessages(prev => updateMessageById(prev, event.clientMessageId, msg => ({ ...msg, sessionId: event.sessionId })));
        onSessionCreated(event.sessionId);
        break;
      case 'START':
        onStreamingStart();
        break;
      case 'DELTA':
        setMessages(prev => updateMessageById(prev, event.clientMessageId, msg => ({
          ...msg, aiResponse: (msg.aiResponse ?? '') + (event.delta ?? ''),
        })));
        break;
      case 'DONE':
        activeRequest.current = null;
        setMessages(prev => updateMessageById(prev, event.clientMessageId, msg => ({
          ...msg, aiResponse: event.fullText ?? msg.aiResponse, statusMessage: undefined,
        })));
        onStreamingEnd(event);
        break;
      case 'ERROR': {
        activeRequest.current = null;
        const error = event.error || CHATS.RESPONSE_FAILURE;
        if (event.errorCode !== 'CHAT_CANCELLED') toast.error(error);
        setMessages(prev => updateMessageById(prev, event.clientMessageId, msg => ({ ...msg, statusMessage: error })));
        onStreamingEnd(event);
        break;
      }
    }
  }, []);

  return { handleWsEvent };
};
