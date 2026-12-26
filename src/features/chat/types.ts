export interface Message {
  sessionId: string | undefined;
  clientMessageId?: string;
  question: string;
  aiResponse: string;
  timestamp?: string;
  statusMessage?: string;
}

export interface ChatSession {
    id: string;
    title: string;
    messageCount: number;
    updatedAt: string;
}
