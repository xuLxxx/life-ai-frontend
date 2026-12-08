import type { AiConversation, AiMessage } from './ai';

const DB_NAME = 'life-ai-chat';
const DB_VERSION = 1;
const MESSAGES = 'messages';
const CONVERSATIONS = 'conversations';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(MESSAGES)) {
        const store = database.createObjectStore(MESSAGES, { keyPath: 'id' });
        store.createIndex('conversationId', 'conversationId');
        store.createIndex('conversationCreated', ['conversationId', 'createdAt']);
      }
      if (!database.objectStoreNames.contains(CONVERSATIONS)) {
        database.createObjectStore(CONVERSATIONS, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveLocalMessages(messages: AiMessage[]) {
  if (!messages.length) return;
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(MESSAGES, 'readwrite');
    const store = transaction.objectStore(MESSAGES);
    messages.forEach((message) => store.put(message));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

export async function readLocalMessages(
  conversationId: string,
  limit = 30,
): Promise<AiMessage[]> {
  const database = await openDatabase();
  const transaction = database.transaction(MESSAGES, 'readonly');
  const index = transaction.objectStore(MESSAGES).index('conversationId');
  const messages = await requestResult(index.getAll(conversationId));
  database.close();
  return messages
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
    .slice(-limit);
}

export async function deleteLocalConversation(conversationId: string) {
  const database = await openDatabase();
  const transaction = database.transaction([MESSAGES, CONVERSATIONS], 'readwrite');
  const messageStore = transaction.objectStore(MESSAGES);
  const index = messageStore.index('conversationId');
  const keys = await requestResult(index.getAllKeys(conversationId));
  keys.forEach((key) => messageStore.delete(key));
  transaction.objectStore(CONVERSATIONS).delete(conversationId);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

export async function saveLocalConversations(conversations: AiConversation[]) {
  if (!conversations.length) return;
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(CONVERSATIONS, 'readwrite');
    const store = transaction.objectStore(CONVERSATIONS);
    conversations.forEach((conversation) => store.put(conversation));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

export async function readLocalConversations(): Promise<AiConversation[]> {
  const database = await openDatabase();
  const conversations = await requestResult(
    database.transaction(CONVERSATIONS, 'readonly').objectStore(CONVERSATIONS).getAll(),
  );
  database.close();
  return conversations.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}
