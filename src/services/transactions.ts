import { request } from '@umijs/max';

export type TransactionType = 'income' | 'expense';

export type Transaction = {
  id: string;
  type: TransactionType;
  amount: number;
  category: string;
  note?: string | null;
  transactionDate: string;
  createdAt: string;
  updatedAt: string;
};

export type TransactionPayload = {
  type: TransactionType;
  amount: number;
  category: string;
  note?: string | null;
  transactionDate: string;
};

export type TransactionQuery = {
  page?: number;
  pageSize?: number;
  type?: TransactionType;
  category?: string;
  startDate?: string;
  endDate?: string;
};

export type TransactionList = {
  items: Transaction[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export function getTransactions(params: TransactionQuery) {
  return request<TransactionList>('/api/transactions', {
    method: 'GET',
    params,
  });
}

export function createTransaction(data: TransactionPayload) {
  return request<Transaction>('/api/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    data,
  });
}

export function updateTransaction(id: string, data: Partial<TransactionPayload>) {
  return request<Transaction>(`/api/transactions/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    data,
  });
}

export function deleteTransaction(id: string) {
  return request<null>(`/api/transactions/${id}`, { method: 'DELETE' });
}
