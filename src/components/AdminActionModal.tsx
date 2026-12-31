import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert, Trash2, X } from 'lucide-react';

export interface AdminActionTarget {
  mode: 'warn' | 'delete';
  targetType: 'video' | 'short' | 'channel';
  targetId: string;
  targetLabel: string;
  recipientId: string;
}

interface AdminActionModalProps {
  target: AdminActionTarget | null;
  onClose: () => void;
  onConfirm: (target: AdminActionTarget, reason: string) => Promise<void>;
}

const PRESET_REASONS = [
  'İcma qaydalarını pozur',
  'Spam və ya aldadıcı məzmun',
  'Təhqir və ya uyğunsuz ifadə',
  'Müəllif hüququ pozuntusu',
];

export const AdminActionModal: React.FC<AdminActionModalProps> = ({
  target,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setReason('');
    setErr(null);
    setSubmitting(false);
  }, [target]);

  if (!target) return null;

  const isDelete = target.mode === 'delete';
  const typeLabel =
    target.targetType === 'channel'
      ? 'Kanal'
      : target.targetType === 'short'
      ? 'Shorts'
      : 'Video';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reason.trim();
    if (!isDelete && !clean) {
      setErr('Zəhmət olmasa xəbərdarlıq səbəbini yazın.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onConfirm(target, clean || 'Admin tərəfindən qayda pozuntusuna görə silindi');
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Əməliyyat alınmadı.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#121826] border border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 ${
            isDelete ? 'bg-rose-500/12' : 'bg-amber-500/12'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isDelete
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/35'
                  : 'bg-amber-500/20 text-amber-400 border border-amber-500/35'
              }`}
            >
              {isDelete ? <Trash2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                {isDelete ? `${typeLabel} sil (Admin)` : `${typeLabel} üçün xəbərdarlıq`}
              </h3>
              <p className="text-[11px] text-[#94a3b8] truncate">{target.targetLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-[#94a3b8] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {isDelete && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2.5 text-xs text-rose-200">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>
                Bu əməliyyat geri qaytarılmır. <strong>{target.targetLabel}</strong> bazadan tam
                silinəcək.
              </span>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#cbd5e1]">
              {isDelete ? 'Silinmə səbəbi (ixtiyari)' : 'Xəbərdarlıq mesajı'}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={200}
              placeholder={
                isDelete
                  ? 'Məs: İcma qaydalarını pozduğu üçün silindi...'
                  : 'İstifadəçiyə gedəcək xəbərdarlıq mətni...'
              }
              className="w-full rounded-xl bg-[#0d121d] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-amber-400/60 resize-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] text-[#cbd5e1] cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {err && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
              {err}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-10 px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-[#e2e8f0] cursor-pointer"
            >
              Ləğv et
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`h-10 px-5 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-60 ${
                isDelete
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-amber-500 hover:bg-amber-400 text-[#0a0e17]'
              }`}
            >
              {submitting ? 'Gözləyin...' : isDelete ? 'Bəli, sil' : 'Xəbərdarlıq göndər'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
