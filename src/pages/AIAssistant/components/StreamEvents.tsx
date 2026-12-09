import { RobotOutlined, WarningOutlined } from '@ant-design/icons';
import { Bubble, Think } from '@ant-design/x';
import XMarkdown from '@ant-design/x-markdown';
import { Alert, Avatar, Button, Card, Descriptions, Space, Tag } from 'antd';
import type {
  AiMessage,
  AiOperation,
  OperationResult,
  WarningState,
} from '@/services/ai';

export function UserMessage({ message }: { message: AiMessage }) {
  return (
    <Bubble
      content={message.content}
      placement="end"
      variant="filled"
      shape="round"
      styles={{ content: { background: '#7B5BEC', color: '#fff' } }}
    />
  );
}

export function AssistantMessage({
  message,
  streaming = false,
}: {
  message: AiMessage;
  streaming?: boolean;
}) {
  return (
    <Bubble
      content={<XMarkdown streaming={streaming}>{message.content}</XMarkdown>}
      placement="start"
      variant="shadow"
      shape="round"
      streaming={streaming}
      avatar={
        <Avatar size={32} icon={<RobotOutlined />} className="bg-primary-500" />
      }
      styles={{ content: { background: '#fff' } }}
    />
  );
}

export function DeltaMessage({ content }: { content: string }) {
  return content ? (
    <AssistantMessage
      streaming
      message={{
        id: 'stream',
        conversationId: '',
        role: 'assistant',
        content,
        tokenCount: 0,
        createdAt: '',
        updatedAt: '',
      }}
    />
  ) : (
    <ThinkingMessage />
  );
}

export function ThinkingMessage() {
  return (
    <div className="flex items-start gap-3">
      <Avatar size={32} icon={<RobotOutlined />} className="bg-primary-500" />
      <Think title="正在思考" loading blink classNames={{ root: 'mt-1' }}>
        正在理解你的问题并组织回复…
      </Think>
    </div>
  );
}

export function WarningMessage({
  warning,
  onNewConversation,
  onContinue,
}: {
  warning: WarningState;
  onNewConversation: () => void;
  onContinue: () => void;
}) {
  if (!warning.messageCountExceeded && !warning.tokenLimitApproaching)
    return null;
  const tokenPercent = warning.tokenLimit
    ? Math.round((warning.tokenCount / warning.tokenLimit) * 100)
    : 0;
  return (
    <Alert
      type="warning"
      showIcon
      icon={<WarningOutlined />}
      message="对话上下文较长"
      description={
        warning.message ??
        `当前已有 ${warning.messageCount} 条消息${warning.tokenLimitApproaching ? `，上下文约占 ${tokenPercent}%` : ''}，建议新建会话以降低成本。`
      }
      action={
        <Space>
          <Button size="small" onClick={onNewConversation}>
            新建会话
          </Button>
          <Button size="small" type="primary" onClick={onContinue}>
            继续
          </Button>
        </Space>
      }
    />
  );
}

export function OperationMessage({
  operation,
  loading,
  onDecision,
}: {
  operation: AiOperation;
  loading: boolean;
  onDecision: (approve: boolean) => void;
}) {
  return (
    <Card size="small" className="border-amber-200 bg-amber-50">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="font-semibold">{operation.title}</span>
        <Tag
          color={
            operation.status === 'pending'
              ? 'warning'
              : operation.status === 'approved'
                ? 'success'
                : 'default'
          }
        >
          {operation.status === 'pending'
            ? '待确认'
            : operation.status === 'approved'
              ? '已确认'
              : '已取消'}
        </Tag>
      </div>
      <p className="mb-3 text-sm text-text-secondary">
        {operation.description}
      </p>
      <Descriptions
        size="small"
        column={1}
        bordered
        items={Object.entries(operation.payload ?? {}).map(([key, value]) => ({
          key,
          label: key,
          children: typeof value === 'string' ? value : JSON.stringify(value),
        }))}
      />
      {operation.status === 'pending' && (
        <div className="mt-4 flex justify-end gap-2">
          <Button disabled={loading} onClick={() => onDecision(false)}>
            取消
          </Button>
          <Button
            type="primary"
            loading={loading}
            onClick={() => onDecision(true)}
          >
            确认执行
          </Button>
        </div>
      )}
    </Card>
  );
}

export function OperationResultMessage({
  result,
}: {
  result: OperationResult;
}) {
  return (
    <Alert
      type={result.status === 'approved' ? 'success' : 'info'}
      showIcon
      message={
        result.status === 'approved'
          ? '操作已确认，正在继续执行…'
          : '操作已取消'
      }
    />
  );
}

export function ErrorMessage({ text }: { text: string }) {
  return <Alert type="error" showIcon message="发送失败" description={text} />;
}
