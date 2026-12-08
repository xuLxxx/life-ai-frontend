import { request } from '@umijs/max';

export type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type ChatPayload = {
  threadId?: string;
  messages: ChatMessage[];
};

export type ChatResponse = {
  content: string;
  threadId: string;
  model: string;
};

export function sendChatMessage(data: ChatPayload) {
  return request<ChatResponse>('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    data,
  });
}
