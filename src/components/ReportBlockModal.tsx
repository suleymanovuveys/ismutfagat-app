import React, { useState } from 'react';
import { Ban, CheckCircle2, Flag, ShieldAlert, X } from 'lucide-react';
import {
  REPORT_REASON_LABELS,
  type ReportReason,
  type ReportTargetType,
} from '../lib/securityService';

interface ReportBlockModalProps {
  open: boolean;
  targetType: ReportTargetType;
  targetId: string;
  targetAuthorId?: string;
  targetLabel: string;
  isBlocked?: boolean;
  canBlock?: boolean;
  onSubmitReport: (payload: {
    targetType: ReportTargetType;
    targetId: string;
    targetAuthorId?: string;
    targetLabel: string;
    reason: ReportReason;
    details: string;
  }) => Promise<void>;
  onToggleBlock?: () => Promise<void>;
  onClose: () => void;
}

const REASON_KEYS: ReportReason[] = [
  'spam',
  'fake_account',
  'adult_content',
  'harassment',
  'malicious_link',
  'other',
];

export const ReportBlockModal: React.FC<ReportBlockModalProps> = ({
  open,
  targetType,
  targetId,
  targetAuthorId,
  targetLabel,
  isBlocked = false,
  canBlock = false,
  onSubmitReport,
  onToggleBlock,
  onClose,
}) => {
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmitReport({
        targetType,
        targetId,
        targetAuthorId,
        targetLabel,
        reason,
        details: details.trim(),
      });
      setSubmitted(true);
      setDetails('');
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Şikayət göndərilə bilmədi. Yenidən cəhd edin.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBlock = async () => {
    if (!onToggleBlock) return;
    setBusy(true);
    setError('');
    try {
      await onToggleBlock();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Əməliyyat alınmadı. Yenidən cəhd edin.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#121826] border border-white/10 p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Flag className="w-4 h-4 text-rose-400 shrink-0" />
            <h2 className="font-display text-base font-bold text-white truncate">
              Şikayət və Qorunma
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Bağla"
            className="text-[#8b95a7] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-[#8b95a7] truncate">{targetLabel}</p>

        {submitted ? (
          <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/25 p-4 text-center space-y-2">
            <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
            <p className="text-xs text-emerald-200 font-medium">
              Şikayətiniz təhlükəsiz formada qeydə alındı və moderasiyaya göndərildi.
            </p>
            <button
              onClick={() => {
                setSubmitted(false);
                onClose();
              }}
              className="mt-2 min-h-[38px] px-5 rounded-xl bg-white/10 text-white text-xs font-semibold cursor-pointer"
            >
              Bağla
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[#9aa4b5]">Səbəb seçin</label>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                {REASON_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReason(key)}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs font-medium border transition-colors cursor-pointer ${
                      reason === key
                        ? 'bg-rose-500/15 border-rose-500/40 text-white'
                        : 'bg-[#0a0e17] border-white/[0.08] text-[#9aa4b5] hover:text-white'
                    }`}
                  >
                    {REPORT_REASON_LABELS[key]}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              maxLength={400}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Əlavə izah (istəyə bağlı)..."
              className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-rose-500/50 resize-none"
            />

            {error && (
              <div className="flex items-start gap-2 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl p-2.5">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 keep-white"
            >
              {busy ? 'Göndərilir...' : 'Şikayət göndər'}
            </button>
          </form>
        )}

        {canBlock && onToggleBlock && (
          <div className="pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              disabled={busy}
              onClick={handleBlock}
              className={`w-full min-h-[40px] rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer border disabled:opacity-50 ${
                isBlocked
                  ? 'bg-[#151c2b] border-white/15 text-emerald-400'
                  : 'bg-[#1b141a] border-rose-500/25 text-rose-400'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{isBlocked ? 'Blokdan çıxar' : 'İstifadəçini blokla'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
