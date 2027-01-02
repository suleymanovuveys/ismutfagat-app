import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Inbox,
  Pencil,
  PenSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  claimUmailAddress,
  deleteUmailMessage,
  fetchUmailMailbox,
  formatUmailPreview,
  markUmailRead,
  sendUmailMessage,
  type UmailMailboxData,
  type UmailMessageItem,
} from '../lib/umailClient';
import { UmailLogo } from './UmailLogo';

interface UmailViewProps {
  isAuthenticated: boolean;
  onOpenAuth: () => void;
  onNotify?: (msg: string) => void;
  onUnreadChange?: (count: number, umail: string) => void;
  onBack: () => void;
}

type MailTab = 'inbox' | 'sent' | 'compose';

function formatMailTime(ms: number): string {
  try {
    const d = new Date(ms);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) {
      return d.toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('az-AZ', { day: '2-digit', month: 'short' });
  } catch {
    return '';
  }
}

function getInitial(nameOrEmail: string): string {
  const clean = (nameOrEmail || 'U').trim();
  return clean.charAt(0).toUpperCase();
}

export const UmailView: React.FC<UmailViewProps> = ({
  isAuthenticated,
  onOpenAuth,
  onNotify,
  onUnreadChange,
  onBack,
}) => {
  const [tab, setTab] = useState<MailTab>('inbox');
  const [mailbox, setMailbox] = useState<UmailMailboxData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<UmailMessageItem | null>(null);
  const [copied, setCopied] = useState(false);
  const [search, setSearch] = useState('');

  // Custom @umail.com edit
  const [editingAddr, setEditingAddr] = useState(false);
  const [newHandle, setNewHandle] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  // Compose state
  const [toHandle, setToHandle] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const loadMailbox = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError('');
    const res = await fetchUmailMailbox();
    setLoading(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setMailbox(res.data);
    onUnreadChange?.(res.data.unreadCount, res.data.umail);
  }, [isAuthenticated, onUnreadChange]);

  useEffect(() => {
    void loadMailbox();
  }, [loadMailbox]);

  const handleCopy = async () => {
    if (!mailbox?.umail) return;
    try {
      await navigator.clipboard.writeText(mailbox.umail);
      setCopied(true);
      onNotify?.('Umail ünvanı kopyalandı');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.(mailbox.umail);
    }
  };

  const handleOpenMessage = async (msg: UmailMessageItem) => {
    setSelected(msg);
    if (tab === 'inbox' && !msg.readByRecipient) {
      await markUmailRead(msg.id);
      setMailbox((prev) => {
        if (!prev) return prev;
        const inbox = prev.inbox.map((m) =>
          m.id === msg.id ? { ...m, readByRecipient: true } : m
        );
        const unreadCount = inbox.filter((m) => !m.readByRecipient).length;
        onUnreadChange?.(unreadCount, prev.umail);
        return { ...prev, inbox, unreadCount };
      });
    }
  };

  const handleDelete = async (msg: UmailMessageItem) => {
    const ok = await deleteUmailMessage(msg.id);
    if (!ok) {
      onNotify?.('Məktub silinə bilmədi');
      return;
    }
    setSelected(null);
    onNotify?.('Məktub silindi');
    await loadMailbox();
  };

  const handleReply = (msg: UmailMessageItem) => {
    setSelected(null);
    setToHandle(formatUmailPreview(msg.fromUmail));
    setSubject(msg.subject.startsWith('Re: ') ? msg.subject : `Re: ${msg.subject}`);
    setBody('');
    setTab('compose');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const local = formatUmailPreview(toHandle);
    if (local.length < 2) {
      onNotify?.('Düzgün @umail.com alıcı ünvanı yazın');
      return;
    }
    if (!body.trim()) {
      onNotify?.('Məktub mətni boş ola bilməz');
      return;
    }
    setSending(true);
    const res = await sendUmailMessage({
      to: `${local}@umail.com`,
      subject: subject.trim(),
      body: body.trim(),
    });
    setSending(false);
    if (!res.ok) {
      onNotify?.(res.message);
      return;
    }
    onNotify?.(
      res.deliveredToRegistered
        ? 'Məktub çatdırıldı'
        : 'Məktub göndərilənlərə yazıldı'
    );
    setToHandle('');
    setSubject('');
    setBody('');
    setTab('sent');
    await loadMailbox();
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const local = formatUmailPreview(newHandle);
    if (local.length < 2) {
      onNotify?.('Umail adı ən azı 2 simvol olmalıdır');
      return;
    }
    setSavingAddr(true);
    const res = await claimUmailAddress(local);
    setSavingAddr(false);
    if (!res.ok) {
      onNotify?.(res.message);
      return;
    }
    setEditingAddr(false);
    onNotify?.(`Yeni Umail ünvanınız: ${res.umail}`);
    await loadMailbox();
  };

  const visibleMessages = useMemo(() => {
    const list = (tab === 'inbox' ? mailbox?.inbox : mailbox?.sent) || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.subject.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.fromUmail.toLowerCase().includes(q) ||
        m.fromName.toLowerCase().includes(q) ||
        m.toUmail.toLowerCase().includes(q)
    );
  }, [mailbox, tab, search]);

  if (!isAuthenticated) {
    return (
      <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-5">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBack}
            aria-label="Back"
            className="w-10 h-10 rounded-xl bg-[#131823] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <UmailLogo size={32} />
          <div>
            <h1 className="font-display text-lg font-bold text-white leading-tight">Umail</h1>
            <p className="text-[11px] text-[#8b95a7] leading-tight">@umail.com şəxsi poçt</p>
          </div>
        </div>

        <div className="rounded-3xl bg-[#131823] border border-white/[0.08] p-7 text-center space-y-4">
          <div className="flex justify-center">
            <UmailLogo size={68} className="shadow-xl shadow-black/50 rounded-[18px]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-white">Umail qutunu aç</h2>
            <p className="text-xs text-[#8b95a7] max-w-xs mx-auto leading-relaxed">
              Sadə @umail.com və şifrə ilə dərhal daxil olun — təsdiq kodu yoxdur.
            </p>
          </div>
          <button
            onClick={onOpenAuth}
            className="min-h-[46px] px-7 rounded-2xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
          >
            Daxil ol / Umail yarat
          </button>
        </div>
      </div>
    );
  }

  const unreadCount = mailbox?.unreadCount || 0;

  return (
    <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-3.5">
      {/* Clean Top Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => (selected ? setSelected(null) : onBack())}
            aria-label="Geri"
            className="w-10 h-10 rounded-xl bg-[#131823] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer hover:bg-[#1a2234] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <UmailLogo size={34} />
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-white leading-tight">Umail</h1>
            <p className="text-[11px] text-[#8b95a7] leading-tight truncate">
              {unreadCount > 0 ? `${unreadCount} oxunmamış məktub` : 'Poçt qutusu yenilənib'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadMailbox()}
            disabled={loading}
            aria-label="Yenilə"
            title="Yenilə"
            className="w-9 h-9 rounded-xl bg-[#131823] border border-white/[0.08] text-[#cbd5e1] flex items-center justify-center hover:bg-[#1a2234] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {tab !== 'compose' && !selected && (
            <button
              type="button"
              onClick={() => setTab('compose')}
              className="h-9 px-3 rounded-xl qz-blue-btn text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>Yaz</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Address Card */}
      <div className="rounded-2xl bg-[#131823] border border-white/[0.07] px-3.5 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#6f7b91]">
              Ünvanınız
            </div>
            <div className="text-[13.5px] font-semibold text-white truncate">
              {mailbox?.umail || 'Yüklənir...'}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setNewHandle(formatUmailPreview(mailbox?.umail || ''));
                setEditingAddr((v) => !v);
              }}
              aria-label="Ünvanı dəyiş"
              title="Ünvanı dəyiş"
              className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                editingAddr
                  ? 'bg-white/15 border-white/25 text-white'
                  : 'bg-[#0a0e17] border-white/10 text-[#cbd5e1] hover:text-white'
              }`}
            >
              {editingAddr ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="Kopyala"
              title="Kopyala"
              className="h-8 px-2.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Oldu' : 'Kopyala'}</span>
            </button>
          </div>
        </div>

        {editingAddr && (
          <form onSubmit={handleSaveAddress} className="flex items-center gap-2 pt-0.5">
            <div className="flex-1 flex items-center rounded-xl bg-[#0a0e17] border border-white/12 focus-within:border-[#38bdf8] overflow-hidden">
              <input
                value={newHandle}
                onChange={(e) => setNewHandle(formatUmailPreview(e.target.value))}
                placeholder="yeni.ad"
                className="flex-1 min-w-0 min-h-[38px] px-3 bg-transparent text-xs text-white focus:outline-none"
              />
              <span className="px-2.5 text-[11px] font-semibold text-[#8b95a7] border-l border-white/10">
                @umail.com
              </span>
            </div>
            <button
              type="submit"
              disabled={savingAddr}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2563eb] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingAddr ? '...' : 'Saxla'}
            </button>
          </form>
        )}
      </div>

      {mailbox?.storageMode === 'local' && (
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/20 px-3 py-2 text-[11px] text-sky-200 leading-relaxed">
          Umail bu cihazda aktivdir. Başqa cihazlarla sinxronizasiya üçün server bağlantısı tələb olunur.
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Segmented Tabs + Search */}
      {!selected && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#131823] border border-white/[0.07]">
            <button
              onClick={() => setTab('inbox')}
              className={`min-h-[38px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'inbox' ? 'bg-white text-[#0a0e17]' : 'text-[#9aa4b5] hover:text-white'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>Gələn</span>
              {unreadCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    tab === 'inbox' ? 'bg-[#0a0e17] text-white' : 'bg-[#2563eb] text-white'
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setTab('sent')}
              className={`min-h-[38px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'sent' ? 'bg-white text-[#0a0e17]' : 'text-[#9aa4b5] hover:text-white'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Göndərilən</span>
            </button>
            <button
              onClick={() => setTab('compose')}
              className={`min-h-[38px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'compose' ? 'bg-white text-[#0a0e17]' : 'text-[#9aa4b5] hover:text-white'
              }`}
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>Yeni məktub</span>
            </button>
          </div>

          {tab !== 'compose' && (
            <div className="relative">
              <Search className="w-4 h-4 text-[#6f7b91] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Məktub, ünvan və ya mövzu axtar..."
                className="w-full min-h-[40px] pl-10 pr-8 rounded-xl bg-[#131823] border border-white/[0.07] text-xs text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#38bdf8]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Təmizlə"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6f7b91] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Reader View */}
      {selected ? (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-5 space-y-4">
          <div className="space-y-3 border-b border-white/[0.07] pb-4">
            <h2 className="text-[17px] font-bold text-white leading-snug">{selected.subject}</h2>
            <div className="flex items-start gap-3">
              {selected.fromUmail === 'sistem@umail.com' ? (
                <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                  <Shield className="w-4 h-4 text-amber-400" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full bg-[#1e293b] border border-white/10 text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {getInitial(selected.fromName || selected.fromUmail)}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white truncate">
                    {selected.fromName || selected.fromUmail}
                  </span>
                  <span className="text-[11px] text-[#6f7b91] shrink-0">
                    {formatMailTime(selected.createdAtMs)}
                  </span>
                </div>
                <div className="text-[11px] text-[#8b95a7] truncate">{selected.fromUmail}</div>
                <div className="text-[11px] text-[#64748b] mt-0.5 truncate">
                  Kimə: {selected.toUmail}
                </div>
              </div>
            </div>
          </div>

          <p className="text-[13.5px] text-[#e2e8f0] whitespace-pre-wrap leading-relaxed min-h-[120px]">
            {selected.body}
          </p>

          <div className="flex items-center gap-2 pt-3 border-t border-white/[0.07]">
            {selected.fromUmail !== mailbox?.umail && selected.fromUmail !== 'sistem@umail.com' && (
              <button
                type="button"
                onClick={() => handleReply(selected)}
                className="flex-1 min-h-[42px] rounded-xl qz-blue-btn text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Reply className="w-4 h-4" />
                <span>Cavabla</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDelete(selected)}
              className={`min-h-[42px] px-4 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                selected.fromUmail === mailbox?.umail || selected.fromUmail === 'sistem@umail.com'
                  ? 'flex-1'
                  : ''
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>Məktubu sil</span>
            </button>
          </div>
        </div>
      ) : tab === 'compose' ? (
        <form
          onSubmit={handleSend}
          className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-3.5"
        >
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-[#8b95a7]">Kimə</label>
            <div className="flex items-center rounded-xl bg-[#0a0e17] border border-white/12 focus-within:border-[#38bdf8] overflow-hidden">
              <input
                required
                value={toHandle}
                onChange={(e) => setToHandle(formatUmailPreview(e.target.value))}
                placeholder="istifadeci"
                autoCapitalize="none"
                autoCorrect="off"
                className="flex-1 min-w-0 min-h-[44px] px-3.5 bg-transparent text-sm text-white placeholder:text-[#64748b] focus:outline-none"
              />
              <span className="px-3 text-xs font-semibold text-[#8b95a7] bg-white/[0.03] border-l border-white/10">
                @umail.com
              </span>
            </div>
            {(mailbox?.directory.length || 0) > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {mailbox!.directory.slice(0, 6).map((d) => (
                  <button
                    key={d.umail}
                    type="button"
                    onClick={() => setToHandle(formatUmailPreview(d.umail))}
                    className="px-2.5 py-1 rounded-full bg-[#1a2234] border border-white/10 text-[11px] text-[#cbd5e1] hover:border-[#38bdf8] cursor-pointer"
                  >
                    {d.umail}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-[#8b95a7]">Mövzu</label>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Məktubun mövzusu"
              maxLength={120}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/12 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-[#8b95a7]">Mesaj</label>
            <textarea
              required
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Məktubunuzu bura yazın..."
              maxLength={4000}
              className="w-full px-3.5 py-3 rounded-xl bg-[#0a0e17] border border-white/12 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8] resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="w-full min-h-[46px] rounded-xl qz-blue-btn text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Göndərilir...' : 'Məktubu göndər'}</span>
          </button>
        </form>
      ) : (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
          {visibleMessages.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-3">
              <div className="flex justify-center opacity-75">
                <UmailLogo size={46} />
              </div>
              <p className="text-xs text-[#8b95a7]">
                {search.trim()
                  ? 'Axtarışa uyğun məktub tapılmadı.'
                  : tab === 'inbox'
                  ? 'Hələ gələn məktub yoxdur.'
                  : 'Hələ göndərilən məktub yoxdur.'}
              </p>
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const unread = tab === 'inbox' && !msg.readByRecipient;
              const isSystem = msg.fromUmail === 'sistem@umail.com';
              const primaryLabel =
                tab === 'inbox' ? msg.fromName || msg.fromUmail : `Kimə: ${msg.toUmail}`;
              return (
                <button
                  key={msg.id}
                  onClick={() => void handleOpenMessage(msg)}
                  className={`w-full px-3.5 py-3.5 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                    unread ? 'bg-[#2563eb]/[0.07] hover:bg-[#2563eb]/[0.12]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  {isSystem && tab === 'inbox' ? (
                    <div className="w-10 h-10 rounded-full bg-amber-500/18 border border-amber-400/35 flex items-center justify-center shrink-0 mt-0.5">
                      <Shield className="w-4 h-4 text-amber-400" />
                    </div>
                  ) : (
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 mt-0.5 border ${
                        unread
                          ? 'bg-[#2563eb]/20 border-[#38bdf8]/40 text-[#93c5fd]'
                          : 'bg-[#1a2234] border-white/10 text-[#cbd5e1]'
                      }`}
                    >
                      {getInitial(tab === 'inbox' ? primaryLabel : msg.toUmail)}
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate flex items-center gap-1.5 ${
                          unread ? 'font-bold text-white' : 'font-medium text-[#cbd5e1]'
                        }`}
                      >
                        {unread && <span className="w-2 h-2 rounded-full bg-[#38bdf8] shrink-0" />}
                        <span className="truncate">{primaryLabel}</span>
                      </span>
                      <span className="text-[10.5px] text-[#6f7b91] shrink-0 tabular-nums">
                        {formatMailTime(msg.createdAtMs)}
                      </span>
                    </div>
                    <div
                      className={`text-[13.5px] truncate ${
                        unread ? 'font-semibold text-white' : 'text-[#dbe4f0]'
                      }`}
                    >
                      {msg.subject}
                    </div>
                    <div className="text-xs text-[#8b95a7] truncate">{msg.body}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
