import { ensureAccessToken } from '@/utils/auth';
import { request } from '@umijs/max';

export type AiMessage = {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  tokenCount: number;
  createdAt: string;
  updatedAt: string;
};

export type AiConversation = {
  id: string;
  title: string;
  messageCount: number;
  lastMessageAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CursorPage<T> = {
  items: T[];
  nextCursor?: string | null;
  hasMore: boolean;
};

export type WarningState = {
  messageCount: number;
  tokenCount: number;
  tokenLimit: number;
  messageCountExceeded: boolean;
  tokenLimitApproaching: boolean;
  message?: string | null;
};

export type AiOperation = {
  id: string;
  conversationId: string;
  tool: string;
  operationType: string;
  title: string;
  description: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'cancelled';
  allowedDecisions: ('approve' | 'reject')[];
};

export type OperationResult = {
  id: string;
  conversationId: string;
  status: 'approved' | 'cancelled';
};

export type AiStreamEvent =
  | { type: 'warning'; data: WarningState }
  | { type: 'user'; data: AiMessage }
  | { type: 'delta'; data: string }
  | { type: 'operation'; data: AiOperation }
  | { type: 'operation_result'; data: OperationResult }
  | { type: 'message'; data: AiMessage; title?: string | null };

export function listConversations(params?: { limit?: number; cursor?: string }) {
  return request<CursorPage<AiConversation>>('/api/ai/conversations', { method: 'GET', params });
}

export function createConversation(title = '新对话') {
  return request<AiConversation>('/api/ai/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    data: { title },
  });
}

export function updateConversation(id: string, title: string) {
  return request<AiConversation>(`/api/ai/conversations/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    data: { title },
  });
}

export function deleteConversation(id: string) {
  return request<null>(`/api/ai/conversations/${id}`, { method: 'DELETE' });
}

export function listMessages(id: string, params: { limit?: number; cursor?: string; updatedSince?: string }) {
  return request<CursorPage<AiMessage>>(`/api/ai/conversations/${id}/messages`, {
    method: 'GET',
    params,
  });
}

export type StreamHandlers = {
  onEvent: (event: AiStreamEvent) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
  signal?: AbortSignal;
};

async function parseSse(response: Response, handlers: StreamHandlers) {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message ?? `请求失败：${response.status}`);
  }
  if (!response.body) throw new Error('浏览器不支持 SSE 流式响应');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const processBlock = (block: string) => {
    const lines = block.replace(/\r/g, '').split('\n');
    const event = lines.find((line) => line.startsWith('event:'))?.slice(6).trim();
    const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
    if (event === 'done' || data === '[DONE]') {
      handlers.onDone?.();
      return;
    }
    if (event === 'error') {
      const error = JSON.parse(data || '{}') as { message?: string };
      handlers.onError?.(error.message || 'AI 服务暂时不可用');
      return;
    }
    if (event && data) handlers.onEvent(JSON.parse(data) as AiStreamEvent);
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      processBlock(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf('\n\n');
    }
  }
  if (buffer.trim()) processBlock(buffer);
}

async function postSse(url: string, data: unknown, handlers: StreamHandlers) {
  const token = await ensureAccessToken();
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    signal: handlers.signal,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(data),
  });
  await parseSse(response, handlers);
}

export function streamChat(conversationId: string, content: string, handlers: StreamHandlers) {
  return postSse('/api/ai/chat/stream', { conversationId, content }, handlers);
}

export function resumeOperation(
  input: { conversationId: string; interruptId: string; approve: boolean; message?: string },
  handlers: StreamHandlers,
) {
  return postSse('/api/ai/operations/resume', input, handlers);
}
