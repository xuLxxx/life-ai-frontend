import { ClearOutlined, RobotOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Bubble, Sender, Think, XProvider } from '@ant-design/x';
import { App, Avatar, Button, Card, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { type ChatMessage, sendChatMessage } from '@/services/ai';

type DisplayMessage = ChatMessage & { key: string };

const initialMessages: DisplayMessage[] = [
  {
    key: 'welcome',
    role: 'assistant',
    content:
      '你好，我是 Life AI 助手。你可以和我聊聊日常规划、生活问题或想法。',
  },
];

const createKey = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const AIAssistantPage: React.FC = () => {
  const [messages, setMessages] = useState<DisplayMessage[]>(initialMessages);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [threadId, setThreadId] = useState<string>();
  const [model, setModel] = useState('DeepSeek');
  const contentRef = useRef<HTMLDivElement>(null);
  const { message } = App.useApp();

  useEffect(() => {
    const element = contentRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages, loading]);

  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || loading) return;

    const userMessage: DisplayMessage = {
      key: createKey(),
      role: 'user',
      content: trimmed,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const result = await sendChatMessage({
        threadId,
        messages: nextMessages.map(({ role, content: text }) => ({
          role,
          content: text,
        })),
      });
      setThreadId(result.threadId);
      setModel(result.model);
      setMessages((current) => [
        ...current,
        { key: createKey(), role: 'assistant', content: result.content },
      ]);
    } catch {
      message.error('消息发送失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const clearConversation = () => {
    setMessages(initialMessages);
    setThreadId(undefined);
    setInput('');
  };

  return (
    <PageContainer title="AI 助手" subTitle="与 DeepSeek 一起处理日常问题">
      <XProvider theme={{ token: { colorPrimary: '#7B5BEC' } }}>
        <Card
          className="overflow-hidden"
          classNames={{ body: '!p-0' }}
          title={
            <div className="flex items-center gap-3">
              <Avatar
                icon={<RobotOutlined />}
                className="bg-linear-to-br from-primary-400 to-primary-700"
              />
              <div>
                <Typography.Text strong>Life AI</Typography.Text>
                <div className="text-xs font-normal text-text-secondary">
                  {model} · 在线
                </div>
              </div>
            </div>
          }
          extra={
            <Button
              type="text"
              icon={<ClearOutlined />}
              onClick={clearConversation}
              disabled={loading}
            >
              新对话
            </Button>
          }
        >
          <div className="flex h-[calc(100vh-320px)] min-h-125 flex-col bg-linear-to-b from-[#faf9ff] to-white">
            <div
              ref={contentRef}
              className="flex-1 overflow-y-auto px-4 py-6 sm:px-8"
            >
              <div className="mx-auto max-w-4xl space-y-5">
                {messages.map((item) => (
                  <Bubble
                    key={item.key}
                    content={item.content}
                    placement={item.role === 'user' ? 'end' : 'start'}
                    variant={item.role === 'user' ? 'filled' : 'shadow'}
                    shape="round"
                    avatar={
                      item.role === 'assistant' ? (
                        <Avatar
                          size={32}
                          icon={<RobotOutlined />}
                          className="bg-primary-500"
                        />
                      ) : undefined
                    }
                    styles={
                      item.role === 'user'
                        ? { content: { background: '#7B5BEC', color: '#fff' } }
                        : { content: { background: '#fff' } }
                    }
                  />
                ))}
                {loading && (
                  <div className="flex items-start gap-3">
                    <Avatar
                      size={32}
                      icon={<RobotOutlined />}
                      className="bg-primary-500"
                    />
                    <Think
                      title="正在思考"
                      loading
                      blink
                      classNames={{ root: 'mt-1' }}
                    >
                      正在理解你的问题并组织回复…
                    </Think>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 bg-white px-4 py-4 sm:px-8">
              <div className="mx-auto max-w-4xl">
                <Sender
                  value={input}
                  onChange={setInput}
                  onSubmit={submit}
                  loading={loading}
                  placeholder="输入你的问题，按 Enter 发送，Shift + Enter 换行"
                  autoSize={{ minRows: 2, maxRows: 5 }}
                  className="rounded-2xl shadow-[0_8px_30px_rgba(55,43,106,0.08)]"
                />
                <Typography.Text
                  type="secondary"
                  className="mt-2 block text-center text-xs"
                >
                  AI 回复仅供参考，请核实重要信息。
                </Typography.Text>
              </div>
            </div>
          </div>
        </Card>
      </XProvider>
    </PageContainer>
  );
};

export default AIAssistantPage;
