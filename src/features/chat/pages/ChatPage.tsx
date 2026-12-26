import type { Message } from '../types';
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from "react-router-dom";
import { Bot } from 'lucide-react';
import { useWebSocketContext } from '../../../shared/websocket/WebSocketContext';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { getChatHistory } from '../chatApi';
import MessageList from '../components/MessageList';
import ChatInput from '../components/ChatInput';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import toast from 'react-hot-toast';
import { CHATS } from '../../../shared/constants/text';
import type { PendingChat, TwinWsQuestionRequest, TwinWebSocketEvent } from '../../../shared/websocket/types';
import { useMessageHandler, type ActiveChatRequest } from '../hooks/useMessageHandler';
import {
  createOptimisticMessage,
  generateClientMessageId,
  updateMessageById,
} from '../messageUtils';

// Constants
const CONSTANTS = {
  HISTORY_PAGE_SIZE: 30,
  SCROLL_THRESHOLD: 120,
  TEXTAREA_LINE_HEIGHT: 24,
  TEXTAREA_MAX_HEIGHT: 120,
  TEXTAREA_CHAR_THRESHOLD: 135,
  ERROR_MESSAGE_NOT_CONNECTED: 'Not connected to server. Please try again.',
} as const;

const pendingMessage = (pending: PendingChat): Message => ({
  clientMessageId: pending.clientMessageId, sessionId: pending.sessionId,
  question: pending.question, aiResponse: pending.aiResponse, timestamp: pending.timestamp,
});

const ChatPage: React.FC = () => {
  // Hooks & Context
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { isConnected, connectionReady, sendChat, cancelChat, getPendingChat, subscribe } = useWebSocketContext();
  const { isListening, supportsSTT, interimText, toggleMic, setOnFinalTranscript } =
    useSpeechRecognition('en-IN');

  // Refs
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null!);
  const textareaRef = useRef<HTMLTextAreaElement>(null!);
  const messageCountRef = useRef<number>(0);
  const skipNextHistoryLoadRef = useRef(false);
  const activeRequestRef = useRef<ActiveChatRequest | null>(null);
  const historyRequestRef = useRef<AbortController | null>(null);
  const paginationRequestRef = useRef<AbortController | null>(null);
  const wasConnectedRef = useRef(connectionReady);

  // State - UI & Content
  const [userText, setUserText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);

  // State - Pagination
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(sessionId);

  // WebSocket & Message Handling Hooks
  const { handleWsEvent } = useMessageHandler({
    activeRequest: activeRequestRef,
    onSessionCreated: (newSessionId) => {
      setActiveSessionId(newSessionId);
      if (!sessionId || !sessionId.trim()) {
        skipNextHistoryLoadRef.current = true;
        navigate(`/chat/${newSessionId}`, { replace: true });
      }
    },
    onStreamingStart: () => setIsStreaming(true),
    onStreamingEnd: (event) => {
      setIsStreaming(false);
      setIsTyping(false);
      setIsCancelling(false);
      if (event.type === 'DONE') {
        if (historyRequestRef.current) {
          historyRequestRef.current.abort();
          setHistoryRefresh(value => value + 1);
        }
      }
    },
  });


  // Restore the active request, including when returning to a stream after navigation.
  useLayoutEffect(() => {
    const pending = getPendingChat(sessionId);
    activeRequestRef.current = pending ? { clientMessageId: pending.clientMessageId, sessionId: pending.sessionId } : null;
    setActiveSessionId(sessionId);
    setIsStreaming(Boolean(pending?.started));
    setIsTyping(Boolean(pending));
    setIsCancelling(false);
  }, [sessionId, getPendingChat]);

  // Effects - Subscribe to WebSocket events
  useLayoutEffect(() => {
    const eventHandler = (event: TwinWebSocketEvent) => {
      handleWsEvent(event, setMessages);
    };

    // Subscribe to WebSocket events using the shared connection
    return subscribe(eventHandler);
  }, [handleWsEvent, subscribe]);

  useEffect(() => {
    if (connectionReady && !wasConnectedRef.current && sessionId) {
      setHistoryRefresh(value => value + 1);
    }
    wasConnectedRef.current = connectionReady;
  }, [connectionReady, sessionId]);


  // Effects - Resize textarea based on content
  const resizeTextarea = useCallback((text: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (text.trim().length <= CONSTANTS.TEXTAREA_CHAR_THRESHOLD) return;

    textarea.style.height = `${CONSTANTS.TEXTAREA_LINE_HEIGHT}px`;
    textarea.style.height = `${Math.min(textarea.scrollHeight, CONSTANTS.TEXTAREA_MAX_HEIGHT)}px`;
  }, []);


  // Effects - Load initial chat history
  useEffect(() => {
    paginationRequestRef.current?.abort();
    paginationRequestRef.current = null;
    setIsLoadingMore(false);
    if (skipNextHistoryLoadRef.current) {
      skipNextHistoryLoadRef.current = false;
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    historyRequestRef.current = controller;
    const pending = getPendingChat(sessionId);
    setMessages(pending ? [pendingMessage(pending)] : []);
    const loadHistory = async () => {
      try {
        setIsLoading(true);
        setPage(0);
        setHasMore(false);

        if (sessionId?.trim()) {
          const data = await getChatHistory(sessionId, 0, CONSTANTS.HISTORY_PAGE_SIZE, controller.signal);
          if (controller.signal.aborted) return;
          const history = Array.isArray(data.messages) ? data.messages : [];
          const currentPending = getPendingChat(sessionId);
          setMessages(prev => [...history, ...(currentPending ? [pendingMessage(currentPending)]
            : prev.filter(msg => msg.clientMessageId && msg.sessionId === sessionId && msg.statusMessage))]);
          setHasMore(!!data.hasMore);
        }

        messageCountRef.current = 0;
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Failed to load chats:', error);
        toast.error('Failed to load chats');
        setHasMore(false);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
        if (historyRequestRef.current === controller) historyRequestRef.current = null;
      }
    };

    loadHistory();
    return () => {
      controller.abort();
      if (historyRequestRef.current === controller) historyRequestRef.current = null;
      paginationRequestRef.current?.abort();
      paginationRequestRef.current = null;
    };
  }, [sessionId, historyRefresh, getPendingChat]);


  // Effects - Auto-scroll to latest messages
  useEffect(() => {
    if (messages.length === 0) return;

    if (messageCountRef.current === 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    } else if (messages.length > messageCountRef.current && !isLoadingMore) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }

    messageCountRef.current = messages.length;
  }, [messages, isLoadingMore]);


  // Callback - Load older messages when scrolled to top
  const handleLoadOlder = useCallback(async () => {
    if (!sessionId?.trim() || !hasMore || isLoadingMore || paginationRequestRef.current) return;

    const container = messagesContainerRef.current;
    if (!container) return;

    const controller = new AbortController();
    paginationRequestRef.current = controller;
    try {
      setIsLoadingMore(true);

      const prevScrollHeight = container.scrollHeight;
      const prevScrollTop = container.scrollTop;
      const nextPage = page + 1;

      const data = await getChatHistory(sessionId, nextPage, CONSTANTS.HISTORY_PAGE_SIZE, controller.signal);
      if (controller.signal.aborted) return;

      setMessages((prev) => {
        if (!Array.isArray(data.messages) || data.messages.length === 0) return prev;
        return [...data.messages, ...prev];
      });

      setPage(nextPage);
      setHasMore(!!data.hasMore);

      // Maintain scroll position after loading older messages
      requestAnimationFrame(() => {
        if (controller.signal.aborted) return;
        const newScrollHeight = container.scrollHeight;
        const heightDiff = newScrollHeight - prevScrollHeight;
        container.scrollTop = prevScrollTop + heightDiff;
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('Failed to load older messages:', error);
      toast.error('Failed to load older messages');
    } finally {
      if (paginationRequestRef.current === controller) {
        paginationRequestRef.current = null;
        setIsLoadingMore(false);
      }
    }
  }, [sessionId, hasMore, isLoadingMore, page]);


  // Callback - Handle scroll event for infinite scroll
  const handleScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container || isLoadingMore || !hasMore) return;

    if (container.scrollTop <= CONSTANTS.SCROLL_THRESHOLD) {
      handleLoadOlder();
    }
  }, [isLoadingMore, hasMore, handleLoadOlder]);

  // Callback - Handle message submission
  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (activeRequestRef.current || isLoading) return;

      const currentMessage = userText.trim();
      if (!currentMessage) return;
      if (currentMessage.length > 2000) {
        toast.error('Question cannot exceed 2000 characters.');
        return;
      }

      setIsStreaming(false);
      setIsCancelling(false);
      const clientMessageId = generateClientMessageId();
      activeRequestRef.current = { clientMessageId, sessionId: activeSessionId };

      // Clear input and disable further submissions
      setUserText('');
      setIsTyping(true);
      resizeTextarea('');

      // Optimistically add message to UI
      setMessages((prev) => [
        ...prev,
        createOptimisticMessage(currentMessage, clientMessageId, activeSessionId),
      ]);

      const payload: TwinWsQuestionRequest = {
        sessionId: activeSessionId?.trim() ? activeSessionId : undefined,
        userQuestion: currentMessage,
        clientMessageId,
      };

      try {
        // Try WebSocket streaming first
        if (isConnected() && sendChat(payload)) {
          return; // isTyping will be set to false on DONE/ERROR events
        }

        // Fallback: WebSocket not ready
        toast.error('Connection not ready. Please refresh and try again.');
        setIsStreaming(false);
        setIsTyping(false);
        activeRequestRef.current = null;

        setMessages(prev => updateMessageById(prev, clientMessageId, msg => ({
          ...msg, statusMessage: CONSTANTS.ERROR_MESSAGE_NOT_CONNECTED,
        })));
      } catch (error) {
        console.error('Chat failed:', error);
        toast.error('Chat failed. Please try again.');

        setMessages(prev => updateMessageById(prev, clientMessageId, msg => ({
          ...msg, statusMessage: CHATS.RESPONSE_FAILURE,
        })));

        setIsStreaming(false);
        setIsTyping(false);
        activeRequestRef.current = null;
      }
    },
    [activeSessionId, isLoading, resizeTextarea, userText, isConnected, sendChat]
  );

  const handleCancel = useCallback(() => {
    const active = activeRequestRef.current;
    if (!active || isCancelling) return;
    if (cancelChat(active.clientMessageId)) {
      setIsCancelling(true);
    } else {
      toast.error('Unable to send a stop request. Please check your connection.');
    }
  }, [cancelChat, isCancelling]);

  // Callbacks - Input handling
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.nativeEvent?.isComposing) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit]
  );

  const handleTextareaChange = useCallback(
    (value: string) => {
      setUserText(value);
      resizeTextarea(value);
    },
    [resizeTextarea]
  );

  const handleSuggestedQuestion = useCallback(
    (question: string) => {
      setUserText(question);
      if (textareaRef.current) {
        textareaRef.current.focus();
        resizeTextarea(question);
      }
    },
    [resizeTextarea]
  );

  // Effects - Handle speech-to-text final transcript
  useEffect(() => {
    setOnFinalTranscript((finalText) => {
      setUserText((prev) => {
        const updated = prev ? `${prev} ${finalText}` : finalText;
        resizeTextarea(updated);
        return updated;
      });
    });
  }, [resizeTextarea, setOnFinalTranscript]);

  // Memoized props for child components
  const messageListProps = useMemo(
    () => ({
      messages,
      isTyping,
      isStreaming,
      onSuggest: handleSuggestedQuestion,
      endRef: messagesEndRef,
    }),
    [messages, isTyping, isStreaming, handleSuggestedQuestion]
  );

  const chatInputProps = useMemo(
    () => ({
      textareaRef,
      value: userText,
      interim: interimText,
      disabled: isTyping || isLoading,
      isGenerating: isTyping,
      isCancelling,
      onCancel: handleCancel,
      onChange: handleTextareaChange,
      onKeyDown: handleKeyDown,
      onSubmit: handleSubmit,
      stt: {
        isListening,
        supportsSTT,
        toggleMic,
      },
    }),
    [userText, interimText, isTyping, isLoading, isCancelling, handleCancel, handleTextareaChange, handleKeyDown, handleSubmit, isListening, supportsSTT, toggleMic]
  );

  // Render
  return (
    <div className="h-screen flex flex-col bg-white dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4 flex-shrink-0">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full flex items-center justify-center">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
              {CHATS.NAVBAR_HEADING}
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {CHATS.NAVBAR_TITLE}
            </p>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={messagesContainerRef}
        onScroll={handleScroll}
        className="custom-scrollbar flex-1 min-h-0 overflow-y-auto bg-gray-50 dark:bg-gray-900"
      >
        <div className="mx-auto w-full max-w-4xl px-4 md:px-8 py-10">
          {isLoading ? (
            <div className="flex items-center justify-center h-[50vh]">
              <LoadingSpinner />
            </div>
          ) : (
            <MessageList {...messageListProps} />
          )}
        </div>
      </div>

      {/* Input */}
      <div className="px-4 md:px-8 pb-6 pt-3 flex-shrink-0 bg-transparent">
        <div className="mx-auto w-full max-w-4xl">
          <ChatInput {...chatInputProps} />
        </div>
      </div>
    </div>
  );
};

export default ChatPage;
