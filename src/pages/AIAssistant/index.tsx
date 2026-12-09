import { RobotOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Sender, XProvider } from '@ant-design/x';
import {
  Alert,
  App,
  Avatar,
  Button,
  Card,
  Drawer,
  Empty,
  Typography,
} from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type AiConversation,
  type AiMessage,
  type AiOperation,
  type AiStreamEvent,
  createConversation,
  deleteConversation,
  listConversations,
  listMessages,
  type OperationResult,
  resumeOperation,
  streamChat,
  updateConversation,
  type WarningState,
} from '@/services/ai';
import {
  deleteLocalConversation,
  readLocalConversations,
  readLocalMessages,
  saveLocalConversations,
  saveLocalMessages,
} from '@/services/aiStorage';
import ConversationSidebar from './components/ConversationSidebar';
import {
  AssistantMessage,
  DeltaMessage,
  ErrorMessage,
  OperationMessage,
  OperationResultMessage,
  UserMessage,
  WarningMessage,
} from './components/StreamEvents';

const INITIAL_LIMIT = 30;
const createTemporaryId = () =>
  `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;

function mergeMessages(current: AiMessage[], incoming: AiMessage[]) {
  const byId = new Map(current.map((item) => [item.id, item]));
  incoming.forEach((item) => {
    const previous = byId.get(item.id);
    if (!previous || previous.updatedAt <= item.updatedAt)
      byId.set(item.id, item);
  });
  return [...byId.values()].sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.id.localeCompare(right.id),
  );
}

const AIAssistantPage: React.FC = () => {
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [conversationCursor, setConversationCursor] = useState<string | null>(
    null,
  );
  const [conversationsHasMore, setConversationsHasMore] = useState(false);
  const [activeId, setActiveId] = useState<string>();
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [streamContent, setStreamContent] = useState('');
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [operationLoading, setOperationLoading] = useState(false);
  const [warning, setWarning] = useState<WarningState | null>(null);
  const [warningAccepted, setWarningAccepted] = useState(false);
  const [operations, setOperations] = useState<AiOperation[]>([]);
  const [operationResults, setOperationResults] = useState<OperationResult[]>(
    [],
  );
  const [streamError, setStreamError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const streamControllerRef = useRef<AbortController | null>(null);
  const { message, modal } = App.useApp();

  const activeConversation = conversations.find((item) => item.id === activeId);

  const rememberMessages = useCallback(async (items: AiMessage[]) => {
    await saveLocalMessages(items).catch(() => undefined);
  }, []);

  const updateConversationState = useCallback((next: AiConversation) => {
    setConversations((current) => {
      const others = current.filter((item) => item.id !== next.id);
      return [next, ...others].sort((left, right) =>
        right.updatedAt.localeCompare(left.updatedAt),
      );
    });
    saveLocalConversations([next]).catch(() => undefined);
  }, []);

  const loadConversations = useCallback(async (cursor?: string) => {
    setConversationLoading(true);
    try {
      if (!cursor) {
        const local = await readLocalConversations().catch(() => []);
        if (local.length) {
          setConversations(local);
          setActiveId((current) => current ?? local[0].id);
        }
      }
      if (navigator.onLine) {
        const cloud = await listConversations({ limit: 20, cursor });
        setConversations((current) => {
          const merged = new Map(current.map((item) => [item.id, item]));
          cloud.items.forEach((item) => {
            merged.set(item.id, item);
          });
          return [...merged.values()].sort((left, right) =>
            right.updatedAt.localeCompare(left.updatedAt),
          );
        });
        setConversationCursor(
          typeof cloud.nextCursor === 'string' ? cloud.nextCursor : null,
        );
        setConversationsHasMore(cloud.hasMore);
        setActiveId((current) => current ?? cloud.items[0]?.id);
        await saveLocalConversations(cloud.items).catch(() => undefined);
      }
    } catch {
      // 本地缓存已优先渲染；在线失败由全局错误配置提示。
    } finally {
      setConversationLoading(false);
    }
  }, []);

  const loadConversationMessages = useCallback(
    async (conversationId: string) => {
      setMessagesLoading(true);
      setMessages([]);
      setHistoryCursor(null);
      setHistoryHasMore(false);
      setStreamContent('');
      setWarning(null);
      setOperations([]);
      setOperationResults([]);
      setStreamError(null);

      try {
        const local = await readLocalMessages(conversationId, INITIAL_LIMIT);
        setMessages(local);
        if (!navigator.onLine) return;

        const recent = await listMessages(conversationId, { limit: 20 });
        const recentItems = [...recent.items].reverse();
        setMessages((current) => mergeMessages(current, recentItems));
        setHistoryCursor(
          typeof recent.nextCursor === 'string' ? recent.nextCursor : null,
        );
        setHistoryHasMore(recent.hasMore);
        await rememberMessages(recentItems);

        const latest = [...local, ...recentItems].reduce<string | undefined>(
          (value, item) => {
            return !value || item.updatedAt > value ? item.updatedAt : value;
          },
          undefined,
        );
        if (latest) {
          let cursor: string | undefined;
          do {
            const updated = await listMessages(conversationId, {
              limit: 50,
              updatedSince: latest,
              cursor,
            });
            setMessages((current) => mergeMessages(current, updated.items));
            await rememberMessages(updated.items);
            cursor =
              updated.hasMore && typeof updated.nextCursor === 'string'
                ? updated.nextCursor
                : undefined;
          } while (cursor);
        }
      } catch {
        // 离线或网络失败时保留本地消息。
      } finally {
        setMessagesLoading(false);
      }
    },
    [rememberMessages],
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (activeId) loadConversationMessages(activeId);
  }, [activeId, loadConversationMessages]);

  useEffect(() => {
    const element = contentRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages, streamContent, operations, operationResults]);

  const createNewConversation = async () => {
    const conversation = await createConversation('新会话');
    updateConversationState(conversation);
    setActiveId(conversation.id);
    setSidebarOpen(false);
    return conversation;
  };

  const loadOlderMessages = async () => {
    if (!activeId || !historyCursor || messagesLoading) return;
    setMessagesLoading(true);
    try {
      const page = await listMessages(activeId, {
        limit: 20,
        cursor: historyCursor,
      });
      setMessages((current) => mergeMessages(page.items.reverse(), current));
      setHistoryCursor(
        typeof page.nextCursor === 'string' ? page.nextCursor : null,
      );
      setHistoryHasMore(page.hasMore);
      await rememberMessages(page.items);
    } finally {
      setMessagesLoading(false);
    }
  };

  const handleStreamEvent = useCallback(
    (event: AiStreamEvent) => {
      switch (event.type) {
        case 'warning':
          setWarning(event.data);
          setWarningAccepted(false);
          break;
        case 'user':
          setMessages((current) =>
            mergeMessages(
              current.filter((item) => !item.id.startsWith('local-')),
              [event.data],
            ),
          );
          rememberMessages([event.data]);
          break;
        case 'delta':
          setStreamContent((current) => current + event.data);
          break;
        case 'message':
          setMessages((current) => mergeMessages(current, [event.data]));
          setStreamContent('');
          rememberMessages([event.data]);
          if (event.title && activeConversation) {
            updateConversationState({
              ...activeConversation,
              title: event.title,
              messageCount: (activeConversation.messageCount || 0) + 2,
              updatedAt: event.data.updatedAt,
            });
          }
          break;
        case 'operation':
          setOperations((current) => [
            ...current.filter((item) => item.id !== event.data.id),
            event.data,
          ]);
          setStreamContent('');
          break;
        case 'operation_result':
          setOperationResults((current) => [...current, event.data]);
          setOperations((current) =>
            current.map((item) =>
              item.id === event.data.id
                ? { ...item, status: event.data.status }
                : item,
            ),
          );
          break;
      }
    },
    [activeConversation, rememberMessages, updateConversationState],
  );

  const runStream = async (
    task: (handlers: Parameters<typeof streamChat>[2]) => Promise<void>,
  ) => {
    const controller = new AbortController();
    streamControllerRef.current?.abort();
    streamControllerRef.current = controller;
    setStreamError(null);
    setStreaming(true);
    try {
      await task({
        signal: controller.signal,
        onEvent: handleStreamEvent,
        onDone: () => undefined,
        onError: (text) => setStreamError(text),
      });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        setStreamError((error as Error).message || '消息发送失败，请稍后重试');
      }
    } finally {
      if (streamControllerRef.current === controller) {
        setStreaming(false);
        streamControllerRef.current = null;
        await loadConversations();
      }
    }
  };

  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || streaming || operationLoading) return;
    let conversationId = activeId;
    if (!conversationId) {
      const conversation = await createNewConversation();
      conversationId = conversation.id;
    }
    if (!conversationId) {
      message.error('无法创建会话，请稍后重试');
      return;
    }
    if (warning && !warningAccepted) {
      message.warning('请先在预警提示中选择“新建会话”或“继续”');
      return;
    }

    const now = new Date().toISOString();
    const optimistic: AiMessage = {
      id: createTemporaryId(),
      conversationId,
      role: 'user',
      content: trimmed,
      tokenCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    setMessages((current) => [...current, optimistic]);
    setInput('');
    setStreamContent('');
    setStreamError(null);
    await runStream((handlers) =>
      streamChat(conversationId, trimmed, handlers),
    );
  };

  const decideOperation = async (operation: AiOperation, approve: boolean) => {
    if (!activeId) return;
    setOperationLoading(true);
    setOperations((current) =>
      current.map((item) =>
        item.id === operation.id
          ? { ...item, status: approve ? 'approved' : 'cancelled' }
          : item,
      ),
    );
    try {
      await runStream((handlers) =>
        resumeOperation(
          {
            conversationId: activeId,
            interruptId: operation.id,
            approve,
            message: approve ? undefined : '用户取消操作，不要重试相同操作。',
          },
          handlers,
        ),
      );
    } finally {
      setOperationLoading(false);
    }
  };

  const rename = async (conversation: AiConversation, title: string) => {
    const updated = await updateConversation(conversation.id, title);
    updateConversationState(updated);
    message.success('标题已更新');
  };

  const removeConversation = (conversation: AiConversation) => {
    modal.confirm({
      title: '删除会话',
      content: `确定删除“${conversation.title}”及其全部消息吗？`,
      okButtonProps: { danger: true },
      onOk: async () => {
        await deleteConversation(conversation.id);
        await deleteLocalConversation(conversation.id);
        setConversations((current) =>
          current.filter((item) => item.id !== conversation.id),
        );
        if (activeId === conversation.id) {
          const fallback = conversations.find(
            (item) => item.id !== conversation.id,
          );
          setActiveId(fallback?.id);
        }
        message.success('会话已删除');
      },
    });
  };

  const sidebar = (
    <ConversationSidebar
      conversations={conversations}
      activeId={activeId}
      loading={conversationLoading}
      hasMore={conversationsHasMore}
      onSelect={(id) => {
        setActiveId(id);
        setSidebarOpen(false);
      }}
      onCreate={createNewConversation}
      onLoadMore={() => loadConversations(conversationCursor ?? undefined)}
      onRename={rename}
      onDelete={removeConversation}
    />
  );

  return (
    <PageContainer title="AI 助手" subTitle="与 DeepSeek 对话并处理生活事务">
      <XProvider theme={{ token: { colorPrimary: '#7B5BEC' } }}>
        <Card className="overflow-hidden" classNames={{ body: '!p-0' }}>
          <div className="flex h-[calc(100vh-280px)] min-h-140 flex-col md:flex-row">
            <div className="hidden shrink-0 md:block">{sidebar}</div>
            <Drawer
              title="会话"
              placement="left"
              open={sidebarOpen}
              onClose={() => setSidebarOpen(false)}
              styles={{ body: { padding: 0 } }}
              className="md:hidden"
            >
              {sidebar}
            </Drawer>
            <section className="flex min-w-0 flex-1 flex-col bg-linear-to-b from-[#faf9ff] to-white">
              <header className="flex items-center justify-between border-b border-slate-100 bg-white px-4 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <Button
                    className="md:hidden"
                    onClick={() => setSidebarOpen(true)}
                  >
                    会话
                  </Button>
                  <Avatar
                    icon={<RobotOutlined />}
                    className="bg-linear-to-br from-primary-400 to-primary-700"
                  />
                  <div className="min-w-0">
                    <Typography.Text strong className="block truncate">
                      {activeConversation?.title || '新会话'}
                    </Typography.Text>
                    <div className="text-xs text-text-secondary">
                      {streaming ? '正在回复…' : 'DeepSeek · 在线'}
                    </div>
                  </div>
                </div>
              </header>

              <div
                ref={contentRef}
                className="flex-1 overflow-y-auto px-4 py-6 sm:px-8"
              >
                <div className="mx-auto max-w-4xl space-y-5">
                  {warning && !warningAccepted && (
                    <WarningMessage
                      warning={warning}
                      onNewConversation={createNewConversation}
                      onContinue={() => {
                        setWarningAccepted(true);
                        setWarning(null);
                      }}
                    />
                  )}
                  {historyHasMore && (
                    <Button
                      block
                      type="text"
                      loading={messagesLoading}
                      onClick={loadOlderMessages}
                    >
                      加载更早消息
                    </Button>
                  )}
                  {messages.length
                    ? messages.map((item) =>
                        item.role === 'user' ? (
                          <UserMessage key={item.id} message={item} />
                        ) : (
                          <AssistantMessage key={item.id} message={item} />
                        ),
                      )
                    : !messagesLoading && (
                        <Empty
                          description="输入消息，开始新的对话"
                          className="mt-24"
                        />
                      )}
                  {streaming && <DeltaMessage content={streamContent} />}
                  {operations.map((operation) => (
                    <OperationMessage
                      key={operation.id}
                      operation={operation}
                      loading={operationLoading}
                      onDecision={(approve) =>
                        decideOperation(operation, approve)
                      }
                    />
                  ))}
                  {operationResults.map((result, index) => (
                    <OperationResultMessage
                      key={`${result.id}-${index}`}
                      result={result}
                    />
                  ))}
                  {streamError && <ErrorMessage text={streamError} />}
                </div>
              </div>

              <div className="border-t border-slate-100 bg-white px-4 py-4 sm:px-8">
                <div className="mx-auto max-w-4xl">
                  {!navigator.onLine && (
                    <Alert
                      className="mb-3"
                      type="warning"
                      showIcon
                      message="当前离线，已显示本地缓存"
                    />
                  )}
                  <Sender
                    value={input}
                    onChange={setInput}
                    onSubmit={submit}
                    loading={streaming || operationLoading}
                    disabled={!navigator.onLine || !activeId}
                    placeholder="输入你的问题，按 Enter 发送，Shift + Enter 换行"
                    autoSize={{ minRows: 2, maxRows: 5 }}
                    className="rounded-2xl shadow-[0_8px_30px_rgba(55,43,106,0.08)]"
                  />
                  <Typography.Text
                    type="secondary"
                    className="mt-2 block text-center text-xs"
                  >
                    AI 回复及操作建议仅供参考，请核实重要信息。
                  </Typography.Text>
                </div>
              </div>
            </section>
          </div>
        </Card>
      </XProvider>
    </PageContainer>
  );
};

export default AIAssistantPage;
