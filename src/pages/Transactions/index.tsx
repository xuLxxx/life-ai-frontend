import {
  DeleteOutlined,
  EditOutlined,
  MoneyCollectOutlined,
  PlusOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import type { TableColumnsType, TablePaginationConfig } from 'antd';
import {
  App,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import {
  createTransaction,
  deleteTransaction,
  getTransactions,
  type Transaction,
  type TransactionPayload,
  updateTransaction,
} from '@/services/transactions';

type TransactionFormValues = Omit<TransactionPayload, 'transactionDate'> & {
  transactionDate: Dayjs;
};

const typeLabels = { income: '收入', expense: '支出' };

const TransactionsPage: React.FC = () => {
  const [searchForm] = Form.useForm();
  const [editorForm] = Form.useForm<TransactionFormValues>();
  const [items, setItems] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [filters, setFilters] = useState<Record<string, string | undefined>>(
    {},
  );
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 10,
    total: 0,
  });
  const { message } = App.useApp();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getTransactions({
        ...filters,
        page: pagination.current,
        pageSize: pagination.pageSize,
      } as Parameters<typeof getTransactions>[0]);
      setItems(result.items);
      setPagination((current) => ({
        ...current,
        current: result.page,
        pageSize: result.pageSize,
        total: result.total,
      }));
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.current, pagination.pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    editorForm.resetFields();
    editorForm.setFieldsValue({ type: 'expense', transactionDate: undefined });
    setModalOpen(true);
  };

  const openEdit = (record: Transaction) => {
    setEditing(record);
    editorForm.setFieldsValue({
      type: record.type,
      amount: record.amount,
      category: record.category,
      note: record.note,
      transactionDate: dayjs(record.transactionDate),
    });
    setModalOpen(true);
  };

  const submit = async (values: TransactionFormValues) => {
    const payload: TransactionPayload = {
      ...values,
      transactionDate: values.transactionDate.format('YYYY-MM-DD'),
      note: values.note?.trim() || null,
    };
    setSaving(true);
    try {
      if (editing) {
        await updateTransaction(editing.id, payload);
        message.success('记账记录已更新');
      } else {
        await createTransaction(payload);
        message.success('记账记录已添加');
      }
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record: Transaction) => {
    await deleteTransaction(record.id);
    message.success('记账记录已删除');
    if (items.length === 1 && pagination.current > 1) {
      setPagination((current) => ({
        ...current,
        current: current.current - 1,
      }));
    } else {
      load();
    }
  };

  const columns: TableColumnsType<Transaction> = [
    {
      title: '日期',
      dataIndex: 'transactionDate',
      width: 130,
      fixed: 'left',
    },
    {
      title: '类型',
      dataIndex: 'type',
      width: 90,
      render: (value: Transaction['type']) => (
        <Tag color={value === 'income' ? 'green' : 'volcano'}>
          {typeLabels[value]}
        </Tag>
      ),
    },
    { title: '分类', dataIndex: 'category', width: 140 },
    {
      title: '金额',
      dataIndex: 'amount',
      align: 'right',
      width: 150,
      render: (value: number, record) => (
        <span
          className={
            record.type === 'income'
              ? 'font-semibold text-emerald-600'
              : 'font-semibold text-rose-500'
          }
        >
          {record.type === 'income' ? '+' : '-'}¥
          {value.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      title: '备注',
      dataIndex: 'note',
      ellipsis: true,
      render: (value: string | null) =>
        value || <span className="text-text-secondary">—</span>,
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 150,
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定删除这条记账记录吗？"
            onConfirm={() => remove(record)}
          >
            <Button type="link" danger size="small" icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const handlePagination = (next: TablePaginationConfig) => {
    setPagination((current) => ({
      ...current,
      current: next.current || 1,
      pageSize: next.pageSize || 10,
    }));
  };

  return (
    <PageContainer title="记账" subTitle="管理日常收入与支出记录">
      <Card className="mb-4">
        <Form
          form={searchForm}
          layout="inline"
          className="gap-y-3"
          onFinish={(values) => {
            const dateRange = values.dateRange;
            setFilters({
              type: values.type,
              category: values.category?.trim() || undefined,
              startDate: dateRange?.[0]?.format('YYYY-MM-DD'),
              endDate: dateRange?.[1]?.format('YYYY-MM-DD'),
            });
            setPagination((current) => ({ ...current, current: 1 }));
          }}
        >
          <Form.Item name="type">
            <Select
              className="min-w-28"
              allowClear
              placeholder="全部类型"
              options={[
                { value: 'income', label: '收入' },
                { value: 'expense', label: '支出' },
              ]}
            />
          </Form.Item>
          <Form.Item name="category">
            <Input className="w-40 max-w-full" allowClear placeholder="分类" />
          </Form.Item>
          <Form.Item name="dateRange">
            <DatePicker.RangePicker className="max-w-full" />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button htmlType="submit" icon={<SearchOutlined />}>
                查询
              </Button>
              <Button
                onClick={() => {
                  searchForm.resetFields();
                  setFilters({});
                  setPagination((current) => ({ ...current, current: 1 }));
                }}
              >
                重置
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card
        title={
          <Space>
            <MoneyCollectOutlined className="text-primary-500" />
            <Typography.Text strong>记账记录</Typography.Text>
          </Space>
        }
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            添加记录
          </Button>
        }
        classNames={{ body: '!px-0 sm:!px-6' }}
      >
        <Table
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          scroll={{ x: 900 }}
          pagination={{
            ...pagination,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条`,
          }}
          onChange={handlePagination}
        />
      </Card>

      <Modal
        title={editing ? '编辑记账记录' : '添加记账记录'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => editorForm.submit()}
        okText={editing ? '保存' : '添加'}
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form<TransactionFormValues>
          form={editorForm}
          layout="vertical"
          onFinish={submit}
          preserve={false}
          className="pt-3"
        >
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item
              label="类型"
              name="type"
              rules={[{ required: true, message: '请选择类型' }]}
            >
              <Select
                options={[
                  { value: 'expense', label: '支出' },
                  { value: 'income', label: '收入' },
                ]}
              />
            </Form.Item>
            <Form.Item
              label="金额"
              name="amount"
              rules={[{ required: true, message: '请输入金额' }]}
            >
              <InputNumber
                min={0.01}
                max={999999999999.99}
                precision={2}
                prefix="¥"
                className="w-full"
                placeholder="0.00"
              />
            </Form.Item>
          </div>
          <Form.Item
            label="分类"
            name="category"
            rules={[{ required: true, message: '请输入分类' }, { max: 80 }]}
          >
            <Input placeholder="例如：餐饮、交通、工资" />
          </Form.Item>
          <Form.Item
            label="日期"
            name="transactionDate"
            rules={[{ required: true, message: '请选择日期' }]}
          >
            <DatePicker className="w-full" />
          </Form.Item>
          <Form.Item
            label="备注"
            name="note"
            rules={[{ max: 500, message: '备注不能超过 500 个字符' }]}
          >
            <Input.TextArea
              rows={3}
              showCount
              maxLength={500}
              placeholder="可选，补充记录说明"
            />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default TransactionsPage;
