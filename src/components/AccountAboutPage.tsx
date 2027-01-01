import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Eye, EyeOff, Lock, Pencil, X } from 'lucide-react';
import {
  fetchAccountAbout,
  revealMyRecoveryCode,
  updateAccountRealName,
} from '../lib/accountRecoveryClient';
import { auth } from '../lib/firebase';
import { toMillis } from '../lib/mediaUtils';
import type { PublicProfile } from '../types';
import { Avatar } from './Avatar';

interface AccountAboutPageProps {
  currentUser: PublicProfile | null;
  channelName?: string;
  channelCreatedAt?: number | { toMillis?: () => number };
  fallbackEmail?: string | null;
  onOpenAuth: () => void;
  onBack: () => void;
}

function formatDotDate(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '—';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export const AccountAboutPage: React.FC<AccountAboutPageProps> = ({
  currentUser,
  channelName,
  channelCreatedAt,
  fallbackEmail,
  onOpenAuth,
  onBack,
}) => {
  const [loading, setLoading] = useState(Boolean(currentUser));
  const [email, setEmail] = useState(fallbackEmail || auth.currentUser?.email || '');
  const [realName, setRealName] = useState('');
  const [joinedAtMs, setJoinedAtMs] = useState<number | null>(() => {
    const chMs = channelCreatedAt ? toMillis(channelCreatedAt as Parameters<typeof toMillis>[0]) : 0;
    const prMs = currentUser?.createdAt ? toMillis(currentUser.createdAt) : 0;
    const fbMs = auth.currentUser?.metadata.creationTime
      ? Date.parse(auth.currentUser.metadata.creationTime)
      : 0;
    const candidates = [chMs, prMs, fbMs].filter((x) => Number.isFinite(x) && x > 0);
    return candidates.length > 0 ? Math.min(...candidates) : null;
  });

  // Recovery code is strictly hidden by default and only decrypted server-side on click
  const [revealedCode, setRevealedCode] = useState<string | null>(null);
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [copied, setCopied] = useState(false);

  // Optional real name editor
  const [editingRealName, setEditingRealName] = useState(false);
  const [realNameDraft, setRealNameDraft] = useState('');
  const [savingRealName, setSavingRealName] = useState(false);
  const [statusError, setStatusError] = useState('');

  const buildHints = () => {
    if (!currentUser) return undefined;
    return {
      uid: currentUser.uid,
      email: email || fallbackEmail || auth.currentUser?.email || '',
      displayName: channelName || currentUser.displayName,
      handle: currentUser.handle,
      avatarUrl: currentUser.avatarUrl,
      joinedAtMs: joinedAtMs && joinedAtMs > 0 ? joinedAtMs : undefined,
    };
  };

  useEffect(() => {
    setRevealedCode(null);
    setCodeError('');
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!currentUser) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setStatusError('');
    fetchAccountAbout({
      uid: currentUser.uid,
      email: fallbackEmail || auth.currentUser?.email || '',
      displayName: channelName || currentUser.displayName,
      handle: currentUser.handle,
      avatarUrl: currentUser.avatarUrl,
      joinedAtMs: joinedAtMs && joinedAtMs > 0 ? joinedAtMs : undefined,
    }).then((res) => {
      if (!active) return;
      if (res.ok) {
        setEmail(res.account.email || fallbackEmail || auth.currentUser?.email || '');
        setRealName(res.account.realName || '');
        if (res.account.joinedAtMs > 0) {
          setJoinedAtMs((prev) =>
            prev && prev > 0 ? Math.min(prev, res.account.joinedAtMs) : res.account.joinedAtMs
          );
        }
      } else {
        setStatusError(res.message);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [currentUser, channelName, fallbackEmail]);

  const handleToggleCode = async () => {
    if (revealedCode) {
      setRevealedCode(null);
      setCodeError('');
      return;
    }
    setCodeBusy(true);
    setCodeError('');
    const res = await revealMyRecoveryCode(buildHints());
    setCodeBusy(false);
    if (res.ok) {
      setRevealedCode(res.recoveryCode);
    } else {
      setCodeError(res.message);
    }
  };

  const handleCopyCode = async () => {
    if (!revealedCode) return;
    try {
      await navigator.clipboard.writeText(revealedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveRealName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRealName(true);
    setStatusError('');
    const res = await updateAccountRealName(realNameDraft, buildHints());
    setSavingRealName(false);
    if (res.ok) {
      setRealName(res.realName);
      setEditingRealName(false);
    } else {
      setStatusError(res.message);
    }
  };

  const shownChannelName = channelName || currentUser?.displayName || 'ismutfagat Üzvü';

  return (
    <div className="qz-page-enter max-w-xl mx-auto px-4 pt-3 pb-24 space-y-3.5">
      {/* 1. Back button and title */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Geri"
          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-lg font-bold text-white">Hesab haqqında</h1>
      </div>

      {!currentUser ? (
        <div className="rounded-[28px] bg-[#131823] border border-white/[0.08] p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-white/[0.07] mx-auto flex items-center justify-center text-[#94a3b8]">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">Hesaba daxil olun</h2>
            <p className="text-xs text-[#8b95a7]">
              E-poçt ünvanını və gizli bərpa kodunu yalnız hesab sahibi görə bilər.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[42px] px-6 rounded-2xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
          >
            Daxil ol
          </button>
        </div>
      ) : (
        <>
          {/* 2–4. Compact dark slate account card */}
          <div className="rounded-3xl bg-[#4a5261] text-white p-4 sm:p-5 space-y-4 shadow-sm">
            {/* 2. Gmail address */}
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-medium text-white/85 truncate keep-white">
                {email || 'E-poçt qeyd edilməyib'}
              </p>
              {!editingRealName && (
                <button
                  type="button"
                  onClick={() => {
                    setRealNameDraft(realName || '');
                    setEditingRealName(true);
                  }}
                  title="Gerçək adı düzəlt"
                  aria-label="Gerçək adı düzəlt"
                  className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 keep-white"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 3. Round avatar, channel name, optional real name (hidden if empty) */}
            <div className="flex items-center gap-3.5">
              <Avatar
                src={currentUser.avatarUrl}
                name={shownChannelName}
                size="lg"
                className="w-16 h-16 text-xl shrink-0 ring-2 ring-white/20 keep-white"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <h2 className="font-display text-xl font-bold text-white leading-tight truncate keep-white">
                  {shownChannelName}
                </h2>
                {editingRealName ? (
                  <form onSubmit={handleSaveRealName} className="flex items-center gap-1.5 pt-1">
                    <input
                      value={realNameDraft}
                      onChange={(e) => setRealNameDraft(e.target.value)}
                      maxLength={60}
                      placeholder="Gerçək ad (istəyə bağlı)"
                      className="min-w-0 flex-1 min-h-[32px] px-2.5 rounded-lg bg-black/25 border border-white/25 text-xs text-white placeholder:text-white/55 focus:outline-none focus:border-white keep-white"
                    />
                    <button
                      type="submit"
                      disabled={savingRealName}
                      aria-label="Saxla"
                      className="min-h-[32px] min-w-[32px] rounded-lg bg-white text-[#0f172a] flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRealName(false)}
                      aria-label="Ləğv et"
                      className="min-h-[32px] min-w-[32px] rounded-lg bg-white/15 text-white flex items-center justify-center cursor-pointer keep-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : realName.trim() ? (
                  <p className="text-xs sm:text-sm text-white/85 truncate keep-white">{realName}</p>
                ) : null}
              </div>
            </div>

            {/* 4. Join date + immutable masked recovery code badge */}
            <div className="flex flex-wrap items-end justify-between gap-3 pt-0.5">
              <div className="space-y-0.5 keep-white">
                <p className="text-[11px] text-white/75">Qoşulub</p>
                <p className="text-xs sm:text-sm font-semibold text-white tabular-nums">
                  {loading && !joinedAtMs ? '...' : formatDotDate(joinedAtMs)}
                </p>
              </div>

              <div className="rounded-xl bg-[#f8fafc] border border-black/5 px-3 py-2 min-w-[192px] shadow-sm">
                <span className="block text-[10px] font-medium text-[#475569] leading-none mb-1 whitespace-nowrap">
                  Bərpa kodu · dəyişmir
                </span>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-[15px] font-extrabold tracking-[0.09em] text-[#0f172a] tabular-nums select-all whitespace-nowrap">
                    {revealedCode || '•••• ••••'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {revealedCode && (
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        aria-label="Kodu kopyala"
                        title="Kopyala"
                        className="p-1 rounded-lg text-[#475569] hover:text-[#0f172a] hover:bg-slate-200/70 cursor-pointer"
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={codeBusy}
                      onClick={handleToggleCode}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0f172a]/[0.08] hover:bg-[#0f172a]/[0.14] text-[#0f172a] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {revealedCode ? (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>Gizlət</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>{codeBusy ? '...' : 'Göstər'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {(codeError || statusError) && (
              <p className="text-xs text-amber-100 bg-black/25 border border-white/15 rounded-xl px-3 py-2 leading-relaxed">
                {codeError || statusError}
              </p>
            )}
          </div>

          {/* 5. Balanced placeholder area ("Yaxında") */}
          <div className="rounded-3xl bg-[#131823] border border-white/[0.07] min-h-[210px] sm:min-h-[240px] flex flex-col items-center justify-center text-center px-6 py-10 space-y-2.5">
            <Lock className="w-9 h-9 text-[#2563eb]" strokeWidth={1.9} />
            <h2 className="font-display text-xl font-bold text-white">Yaxında</h2>
            <p className="text-xs sm:text-sm text-[#8b95a7]">Bu bölmə hazırlanır</p>
          </div>
        </>
      )}
    </div>
  );
};
