export type ProCurrency = 'AZN' | 'USD' | 'EUR';

export interface ProPriceOption {
  code: ProCurrency;
  symbol: string;
  amount: string;
  label: string;
}

export const UVEYS_PRO_PRICES: Record<ProCurrency, ProPriceOption> = {
  AZN: { code: 'AZN', symbol: '₼', amount: '5', label: '5 ₼ / ay (AZN)' },
  USD: { code: 'USD', symbol: '$', amount: '2.94', label: '$2.94 / ay (USD)' },
  EUR: { code: 'EUR', symbol: '€', amount: '2.70', label: '€2.70 / ay (EUR)' },
};

export interface ScheduledAiMessage {
  id: string;
  recipientUid: string;
  recipientName: string;
  recipientHandle: string;
  text: string;
  sendAtMs: number;
  status: 'pending' | 'sent';
  sentAtMs?: number;
  conversationId?: string;
  lastError?: string;
  createdAtMs: number;
}

const PRO_STATE_KEY = 'uveysai_pro_state_v1';
const SCHEDULED_KEY = 'uveysai_scheduled_messages_v1';

export interface UveysProState {
  isPro: boolean;
  currency: ProCurrency;
  activatedAtMs?: number;
}

export function loadProState(): UveysProState {
  try {
    const raw = localStorage.getItem(PRO_STATE_KEY);
    if (!raw) return { isPro: false, currency: 'AZN' };
    const parsed = JSON.parse(raw) as Partial<UveysProState>;
    const currency: ProCurrency =
      parsed.currency === 'USD' || parsed.currency === 'EUR' ? parsed.currency : 'AZN';
    return {
      isPro: Boolean(parsed.isPro),
      currency,
      activatedAtMs: typeof parsed.activatedAtMs === 'number' ? parsed.activatedAtMs : undefined,
    };
  } catch {
    return { isPro: false, currency: 'AZN' };
  }
}

export function saveProState(state: UveysProState): void {
  try {
    localStorage.setItem(PRO_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadScheduledMessages(): ScheduledAiMessage[] {
  try {
    const raw = localStorage.getItem(SCHEDULED_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as ScheduledAiMessage[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveScheduledMessages(list: ScheduledAiMessage[]): void {
  try {
    localStorage.setItem(SCHEDULED_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    // ignore
  }
}
