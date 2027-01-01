import type { ChatMessage, ConversationItem } from '../types';
import { toMillis } from './mediaUtils';

const STORAGE_KEY = 'ismutfagat_local_chats_v1';

interface LocalChatStore {
  conversations: ConversationItem[];
  messagesByConv: Record<string, ChatMessage[]>;
}

function readStore(): LocalChatStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { conversations: [], messagesByConv: {} };
    const parsed = JSON.parse(raw) as Partial<LocalChatStore>;
    return {
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      messagesByConv:
        parsed.messagesByConv && typeof parsed.messagesByConv === 'object'
          ? parsed.messagesByConv
          : {},
    };
  } catch {
    return { conversations: [], messagesByConv: {} };
  }
}

function writeStore(data: LocalChatStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalConversations(uid: string): ConversationItem[] {
  const data = readStore();
  return data.conversations
    .filter((c) => Array.isArray(c.participantIds) && c.participantIds.includes(uid))
    .sort((a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt));
}

export function upsertLocalConversation(conv: ConversationItem): void {
  const data = readStore();
  const next = [conv, ...data.conversations.filter((c) => c.id !== conv.id)].slice(0, 80);
  data.conversations = next;
  writeStore(data);
}

export function loadLocalMessages(convId: string): ChatMessage[] {
  const data = readStore();
  const list = data.messagesByConv[convId];
  return Array.isArray(list)
    ? [...list].sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt))
    : [];
}

export function appendLocalMessage(
  convId: string,
  msg: ChatMessage,
  previewText: string
): void {
  const data = readStore();
  const existing = Array.isArray(data.messagesByConv[convId]) ? data.messagesByConv[convId] : [];
  data.messagesByConv[convId] = [...existing.filter((m) => m.id !== msg.id), msg].slice(-200);
  data.conversations = data.conversations.map((c) =>
    c.id === convId
      ? {
          ...c,
          lastMessageText: previewText,
          lastMessageType: msg.type,
          lastMessageSenderId: msg.senderId,
          lastMessageAt: msg.createdAt,
        }
      : c
  );
  writeStore(data);
}

export function removeLocalMessage(convId: string, msgId: string): void {
  const data = readStore();
  const existing = data.messagesByConv[convId];
  if (!Array.isArray(existing)) return;
  data.messagesByConv[convId] = existing.filter((m) => m.id !== msgId);
  writeStore(data);
}

export function mergeConversations(
  remote: ConversationItem[],
  local: ConversationItem[]
): ConversationItem[] {
  if (local.length === 0) return remote;
  const byId = new Map<string, ConversationItem>();
  for (const c of local) byId.set(c.id, c);
  for (const c of remote) byId.set(c.id, c);
  return Array.from(byId.values()).sort(
    (a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt)
  );
}

export function mergeMessages(remote: ChatMessage[], local: ChatMessage[]): ChatMessage[] {
  if (local.length === 0) return remote;
  const byId = new Map<string, ChatMessage>();
  for (const m of local) byId.set(m.id, m);
  for (const m of remote) byId.set(m.id, m);
  return Array.from(byId.values()).sort(
    (a, b) => toMillis(a.createdAt) - toMillis(b.createdAt)
  );
}
