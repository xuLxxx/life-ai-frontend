import {
  DeleteOutlined,
  EditOutlined,
  MessageOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { Button, Dropdown, Empty, Input, List, Modal, Spin } from 'antd';
import { useState } from 'react';
import type { AiConversation } from '@/services/ai';

type Props = {
  conversations: AiConversation[];
  activeId?: string;
  loading: boolean;
  hasMore: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onLoadMore: () => void;
  onRename: (conversation: AiConversation, title: string) => Promise<void>;
  onDelete: (conversation: AiConversation) => void;
};

export default function ConversationSidebar(props: Props) {
  const [renaming, setRenaming] = useState<AiConversation | null>(null);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-100 bg-white md:w-72">
      <div className="border-b border-slate-100 p-4">
        <Button
          type="primary"
          icon={<PlusOutlined />}
          block
          onClick={props.onCreate}
        >
          新建会话
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {props.loading && !props.conversations.length ? (
          <div className="grid h-40 place-items-center">
            <Spin />
          </div>
        ) : props.conversations.length ? (
          <List
            dataSource={props.conversations}
            renderItem={(conversation) => (
              <List.Item className="border-0! px-2! py-1!">
                <Dropdown
                  menu={{
                    items: [
                      {
                        key: 'rename',
                        icon: <EditOutlined />,
                        label: '重命名',
                        onClick: () => {
                          setRenaming(conversation);
                          setTitle(conversation.title);
                        },
                      },
                      {
                        key: 'delete',
                        icon: <DeleteOutlined />,
                        label: '删除',
                        danger: true,
                        onClick: () => props.onDelete(conversation),
                      },
                    ],
                  }}
                  trigger={['contextMenu']}
                >
                  <button
                    type="button"
                    className={`w-full rounded-lg px-3 py-3 text-left transition-colors ${props.activeId === conversation.id ? 'bg-primary-50 text-primary-700' : 'text-text hover:bg-slate-50'}`}
                    onClick={() => props.onSelect(conversation.id)}
                  >
                    <div className="flex items-center gap-2">
                      <MessageOutlined className="shrink-0" />
                      <span className="truncate font-medium">
                        {conversation.title}
                      </span>
                    </div>
                    <div className="mt-1 truncate pl-6 text-xs text-text-secondary">
                      {conversation.messageCount} 条消息
                    </div>
                  </button>
                </Dropdown>
              </List.Item>
            )}
          />
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="暂无会话"
            className="mt-16"
          />
        )}
        {props.hasMore && (
          <Button
            block
            type="text"
            onClick={props.onLoadMore}
            loading={props.loading}
            className="mt-2"
          >
            加载更多
          </Button>
        )}
      </div>
      <Modal
        title="修改会话标题"
        open={Boolean(renaming)}
        confirmLoading={saving}
        onCancel={() => setRenaming(null)}
        onOk={async () => {
          if (!renaming || !title.trim()) return;
          setSaving(true);
          try {
            await props.onRename(renaming, title.trim());
            setRenaming(null);
          } finally {
            setSaving(false);
          }
        }}
      >
        <Input
          value={title}
          maxLength={80}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="输入会话标题"
        />
      </Modal>
    </aside>
  );
}
