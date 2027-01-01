import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Inbox,
  Mail,
  PenSquare,
  RefreshCw,
  Reply,
  Send,
  Trash2,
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

  // Optional custom @umail.com edit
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

  if (!isAuthenticated) {
    return (
      <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Back"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <UmailLogo size={28} />
          <h1 className="font-display text-lg font-bold text-white">Umail</h1>
        </div>

        <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-6 text-center space-y-4">
          <div className="flex justify-center">
            <UmailLogo size={64} className="shadow-lg shadow-sky-500/20 rounded-[18px]" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">Umail qutunu aç</h2>
            <p className="text-xs text-[#8b95a7] max-w-xs mx-auto leading-relaxed">
              Sadə @umail.com və şifrə ilə daxil olun — təsdiq kodu yoxdur. Gələn məktubları buradan oxuya bilərsiniz.
            </p>
          </div>
          <button
            onClick={onOpenAuth}
            className="min-h-[44px] px-6 rounded-xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
          >
            Daxil ol / Umail yarat
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            onClick={() => (selected ? setSelected(null) : onBack())}
            aria-label="Back"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <UmailLogo size={28} />
          <h1 className="font-display text-lg font-bold text-white">Umail</h1>
        </div>
        <button
          onClick={() => void loadMailbox()}
          disabled={loading}
          aria-label="Yenilə"
          className="min-h-[36px] px-3 rounded-xl bg-[#151c2b] border border-white/10 text-xs font-medium text-[#d8e0ef] flex items-center gap-1.5 hover:bg-white/[0.06] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Yenilə</span>
        </button>
      </div>

      {/* Address Card */}
      <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#8b95a7]">Sizin Umail ünvanınız</div>
            <div className="text-sm font-bold text-[#38bdf8] truncate">
              {mailbox?.umail || 'Yüklənir...'}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setNewHandle(formatUmailPreview(mailbox?.umail || ''));
                setEditingAddr((v) => !v);
              }}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#1a2234] border border-white/10 text-[11px] font-semibold text-[#d8e0ef] hover:bg-white/[0.08] cursor-pointer"
            >
              Dəyiş
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#2563eb] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          </div>
        </div>

        {editingAddr && (
          <form onSubmit={handleSaveAddress} className="flex items-center gap-2 pt-1">
            <div className="flex-1 flex items-center rounded-xl bg-[#0a0e17] border border-white/12 overflow-hidden">
              <input
                value={newHandle}
                onChange={(e) => setNewHandle(formatUmailPreview(e.target.value))}
                placeholder="yeni.ad"
                className="flex-1 min-w-0 min-h-[38px] px-3 bg-transparent text-xs text-white focus:outline-none"
              />
              <span className="px-2.5 text-[11px] font-semibold text-[#38bdf8] border-l border-white/10">
                @umail.com
              </span>
            </div>
            <button
              type="submit"
              disabled={savingAddr}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2563eb] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Saxla
            </button>
          </form>
        )}
      </div>

      {mailbox?.storageMode === 'local' && (
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 px-3 py-2 text-[11px] text-sky-200 leading-relaxed">
          Umail bu cihazda aktivdir. Başqa cihazlardan və istifadəçilərdən məktub sinxronizasiyası üçün tam server versiyası tələb olunur.
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Tabs */}
      {!selected && (
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#131823] border border-white/[0.08]">
          <button
            onClick={() => setTab('inbox')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'inbox' ? 'bg-[#2563eb] text-white' : 'text-[#9aa4b5] hover:text-white'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Gələn</span>
            {(mailbox?.unreadCount || 0) > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                {mailbox?.unreadCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setTab('sent')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'sent' ? 'bg-[#2563eb] text-white' : 'text-[#9aa4b5] hover:text-white'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Göndərilən</span>
          </button>
          <button
            onClick={() => setTab('compose')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'compose' ? 'bg-[#2563eb] text-white' : 'text-[#9aa4b5] hover:text-white'
            }`}
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>Yaz</span>
          </button>
        </div>
      )}

      {/* Reader view */}
      {selected ? (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-4">
          <div className="space-y-1.5 border-b border-white/[0.07] pb-3">
            <h2 className="text-base font-bold text-white leading-snug">{selected.subject}</h2>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8b95a7]">
              <div>
                <span className="text-[#cbd5e1] font-medium">{selected.fromName}</span>{' '}
                <span className="text-[#38bdf8]">&lt;{selected.fromUmail}&gt;</span>
              </div>
              <span>{new Date(selected.createdAtMs).toLocaleString('az-AZ')}</span>
            </div>
            <div className="text-[11px] text-[#6f7b91]">Kimə: {selected.toUmail}</div>
          </div>

          <p className="text-sm text-[#e2e8f0] whitespace-pre-wrap leading-relaxed min-h-[100px]">
            {selected.body}
          </p>

          <div className="flex items-center gap-2 pt-2 border-t border-white/[0.07]">
            {selected.fromUmail !== mailbox?.umail && (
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
              className="min-h-[42px] px-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Sil</span>
            </button>
          </div>
        </div>
      ) : tab === 'compose' ? (
        <form
          onSubmit={handleSend}
          className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-3.5"
        >
          <div className="space-y-1.5">
            <label className="text-xs text-[#8b95a7]">Kimə</label>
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
              <span className="px-3 text-xs font-semibold text-[#38bdf8] bg-white/[0.04] border-l border-white/10">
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
            <label className="text-xs text-[#8b95a7]">Mövzu</label>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Məktubun mövzusu"
              maxLength={120}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/12 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#8b95a7]">Mesaj</label>
            <textarea
              required
              rows={5}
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
        <div className="rounded-2xl bg-[#131823] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
          {((tab === 'inbox' ? mailbox?.inbox : mailbox?.sent) || []).length === 0 ? (
            <div className="p-8 text-center space-y-2.5">
              <div className="flex justify-center opacity-60">
                <UmailLogo size={42} />
              </div>
              <p className="text-xs text-[#8b95a7]">
                {tab === 'inbox'
                  ? 'Hələ gələn məktub yoxdur.'
                  : 'Hələ göndərilən məktub yoxdur.'}
              </p>
            </div>
          ) : (
            ((tab === 'inbox' ? mailbox?.inbox : mailbox?.sent) || []).map((msg) => {
              const unread = tab === 'inbox' && !msg.readByRecipient;
              return (
                <button
                  key={msg.id}
                  onClick={() => void handleOpenMessage(msg)}
                  className="w-full px-4 py-3.5 text-left hover:bg-white/[0.04] transition-colors flex items-start gap-3 cursor-pointer"
                >
                  <span
                    className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                      unread ? 'bg-[#38bdf8]' : 'bg-transparent'
                    }`}
                  />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          unread ? 'font-bold text-white' : 'font-medium text-[#cbd5e1]'
                        }`}
                      >
                        {tab === 'inbox' ? msg.fromUmail : `Kimə: ${msg.toUmail}`}
                      </span>
                      <span className="text-[11px] text-[#6f7b91] shrink-0">
                        {formatMailTime(msg.createdAtMs)}
                      </span>
                    </div>
                    <div
                      className={`text-sm truncate ${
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
