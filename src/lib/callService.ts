import { getBearerToken } from './accountRecoveryClient';

export type CallKind = 'audio' | 'video';
export type PhoneVisibility = 'everyone' | 'hidden';

export interface MyPhoneRecord {
  phone: string;
  telUri: string;
  visibility: PhoneVisibility;
  updatedAtMs: number;
}

export interface IncomingCallEvent {
  callId: string;
  kind: CallKind;
  fromUid: string;
  fromName: string;
  fromAvatar: string;
  createdAtMs: number;
}

export interface CallSignalEvent {
  callId: string;
  type: 'offer' | 'answer' | 'ice';
  fromUid: string;
  payload: Record<string, unknown>;
}

export interface CallEndedEvent {
  callId: string;
  reason: 'hangup' | 'declined' | 'timeout';
}

export interface CallStreamHandlers {
  onIncoming?: (ev: IncomingCallEvent) => void;
  onAccepted?: (ev: { callId: string; fromUid: string }) => void;
  onSignal?: (ev: CallSignalEvent) => void;
  onEnded?: (ev: CallEndedEvent) => void;
}

async function authFetch(url: string, init: RequestInit = {}): Promise<Response | null> {
  const token = await getBearerToken(false);
  if (!token) return null;
  const resp = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });
  if (resp.status === 401) {
    const fresh = await getBearerToken(true);
    if (!fresh) return resp;
    return fetch(url, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${fresh}`,
      },
    });
  }
  return resp;
}

export function subscribeCallEvents(handlers: CallStreamHandlers): () => void {
  let closed = false;
  let es: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let retryDelayMs = 3500;

  const scheduleReconnect = () => {
    if (closed) return;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    const wait = retryDelayMs;
    retryDelayMs = Math.min(20000, Math.round(retryDelayMs * 1.6));
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      void connect();
    }, wait);
  };

  const connect = async () => {
    if (closed) return;
    const token = await getBearerToken(false);
    if (!token || closed) return;

    try {
      es = new EventSource(`/api/calls/events?token=${encodeURIComponent(token)}`);

      es.onopen = () => {
        retryDelayMs = 3500;
      };

      es.addEventListener('call-invite', (raw) => {
        try {
          const data = JSON.parse((raw as MessageEvent).data) as IncomingCallEvent;
          handlers.onIncoming?.(data);
        } catch {
          // ignore malformed event
        }
      });

      es.addEventListener('call-accepted', (raw) => {
        try {
          const data = JSON.parse((raw as MessageEvent).data) as { callId: string; fromUid: string };
          handlers.onAccepted?.(data);
        } catch {
          // ignore
        }
      });

      es.addEventListener('call-signal', (raw) => {
        try {
          const data = JSON.parse((raw as MessageEvent).data) as CallSignalEvent;
          handlers.onSignal?.(data);
        } catch {
          // ignore
        }
      });

      es.addEventListener('call-ended', (raw) => {
        try {
          const data = JSON.parse((raw as MessageEvent).data) as CallEndedEvent;
          handlers.onEnded?.(data);
        } catch {
          // ignore
        }
      });

      es.onerror = () => {
        es?.close();
        es = null;
        scheduleReconnect();
      };
    } catch {
      scheduleReconnect();
    }
  };

  void connect();

  return () => {
    closed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (es) {
      es.close();
      es = null;
    }
  };
}

export async function inviteCall(params: {
  targetUid: string;
  targetName: string;
  callerName: string;
  callerAvatar: string;
  kind: CallKind;
}): Promise<
  | {
      ok: true;
      recipientOnline: boolean;
      callId?: string;
      targetPhone?: { phone: string; telUri: string } | null;
      message?: string;
    }
  | { ok: false; message: string }
> {
  try {
    const resp = await authFetch('/api/calls/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!resp) return { ok: false, message: 'Zəng etmək üçün əvvəlcə daxil olun.' };
    const data = (await resp.json()) as {
      ok?: boolean;
      recipientOnline?: boolean;
      callId?: string;
      targetPhone?: { phone: string; telUri: string } | null;
      message?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, message: data.message || 'Zəng göndərilmədi.' };
    }
    return {
      ok: true,
      recipientOnline: Boolean(data.recipientOnline),
      callId: data.callId,
      targetPhone: data.targetPhone || null,
      message: data.message,
    };
  } catch {
    return { ok: false, message: 'Şəbəkə xətası: zəng qoşulmadı.' };
  }
}

export async function sendCallSignal(
  callId: string,
  type: 'accept' | 'decline' | 'offer' | 'answer' | 'ice',
  payload?: Record<string, unknown>
): Promise<boolean> {
  try {
    const resp = await authFetch('/api/calls/signal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callId, type, payload }),
    });
    return Boolean(resp && resp.ok);
  } catch {
    return false;
  }
}

export async function hangupCall(callId: string): Promise<void> {
  try {
    await authFetch('/api/calls/hangup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callId }),
    });
  } catch {
    // best-effort hangup
  }
}

export async function getMyPhone(): Promise<MyPhoneRecord | null> {
  try {
    const resp = await authFetch('/api/calls/phone/me');
    if (!resp || !resp.ok) return null;
    const data = (await resp.json()) as { ok?: boolean; record?: MyPhoneRecord | null };
    return data.ok ? data.record || null : null;
  } catch {
    return null;
  }
}

export async function saveMyPhone(
  phone: string,
  visibility: PhoneVisibility
): Promise<{ ok: true; record: MyPhoneRecord | null } | { ok: false; message: string }> {
  try {
    const resp = await authFetch('/api/calls/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, visibility }),
    });
    if (!resp) return { ok: false, message: 'Əvvəlcə daxil olun.' };
    const data = (await resp.json()) as {
      ok?: boolean;
      record?: MyPhoneRecord | null;
      message?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, message: data.message || 'Nömrə yadda saxlanmadı.' };
    }
    return { ok: true, record: data.record || null };
  } catch {
    return { ok: false, message: 'Şəbəkə xətası: nömrə yadda saxlanmadı.' };
  }
}

export async function getUserPhone(
  uid: string
): Promise<{ phone: string | null; telUri: string | null; online: boolean }> {
  try {
    const resp = await authFetch(`/api/calls/phone/${encodeURIComponent(uid)}`);
    if (!resp || !resp.ok) return { phone: null, telUri: null, online: false };
    const data = (await resp.json()) as {
      ok?: boolean;
      phone?: string | null;
      telUri?: string | null;
      online?: boolean;
    };
    if (!data.ok) return { phone: null, telUri: null, online: false };
    return {
      phone: data.phone || null,
      telUri: data.telUri || null,
      online: Boolean(data.online),
    };
  } catch {
    return { phone: null, telUri: null, online: false };
  }
}
