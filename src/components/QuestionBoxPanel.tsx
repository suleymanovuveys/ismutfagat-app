import React, { useEffect, useState } from 'react';
import { EyeOff, Flag, MessageSquarePlus, Send, Trash2 } from 'lucide-react';
import type { PublicProfile, QuestionAnswerMediaType, QuestionItem } from '../types';
import { formatRelativeTime, validateUploadedFile, compressImageToDataUrl } from '../lib/mediaUtils';
import { moderateContent } from '../lib/uveysAiEngine';
import { checkActionRateLimit, checkFakeOrSpamContent, type ReportTargetType } from '../lib/securityService';
import {
  answerQuestion,
  deleteQuestion,
  fetchProfileQuestions,
  hideQuestion,
  sendQuestion,
} from '../lib/socialHubService';

interface QuestionBoxPanelProps {
  profileUid: string;
  profileName: string;
  isOwner: boolean;
  isOpen: boolean;
  currentUser: PublicProfile | null;
  onRequireAuth: () => void;
  onReportTarget?: (payload: {
    targetType: ReportTargetType;
    targetId: string;
    targetAuthorId?: string;
    targetLabel: string;
  }) => void;
  onNotify: (msg: string) => void;
}

export const QuestionBoxPanel: React.FC<QuestionBoxPanelProps> = ({
  profileUid,
  profileName,
  isOwner,
  isOpen,
  currentUser,
  onRequireAuth,
  onReportTarget,
  onNotify,
}) => {
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [questionText, setQuestionText] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [answerMediaType, setAnswerMediaType] = useState<QuestionAnswerMediaType>('none');
  const [answerMediaUrl, setAnswerMediaUrl] = useState('');
  const [answerPublic, setAnswerPublic] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetchProfileQuestions({ recipientId: profileUid, viewerUid: currentUser?.uid || null })
      .then(setQuestions)
      .catch(() => setQuestions([]))
      .finally(() => setLoading(false));
  }, [profileUid, currentUser?.uid]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const clean = questionText.trim();
    if (!clean) return;
    const mod = moderateContent([clean]);
    if (!mod.allowed) {
      onNotify(mod.reason || 'Qaydalara zidd sual bloklandı.');
      return;
    }
    const spam = checkFakeOrSpamContent([clean]);
    if (spam.suspicious) {
      onNotify(spam.reason || 'Spam şübhəsi.');
      return;
    }
    const rate = checkActionRateLimit(`qst_${currentUser.uid}`, 10, 3600_000);
    if (!rate.allowed) {
      onNotify(`Limit: ${rate.retryAfterSec} san gözləyin.`);
      return;
    }
    setBusy(true);
    try {
      const created = await sendQuestion({
        recipientId: profileUid,
        sender: currentUser,
        questionText: clean,
        isAnonymous,
      });
      setQuestions((prev) => [created, ...prev]);
      setQuestionText('');
      onNotify('Sual göndərildi! Sahibi cavabladıqda burada görünəcək.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sual göndərilmədi.');
    } finally {
      setBusy(false);
    }
  };

  const handleAnswerSubmit = async (q: QuestionItem) => {
    const clean = answerText.trim();
    if (!clean && !answerMediaUrl) return;
    const mod = moderateContent([clean, answerMediaUrl]);
    if (!mod.allowed) {
      onNotify(mod.reason || 'Qaydalara zidd cavab bloklandı.');
      return;
    }
    setBusy(true);
    try {
      await answerQuestion({
        questionId: q.id,
        answerText: clean,
        answerMediaType: answerMediaUrl ? answerMediaType : 'none',
        answerMediaUrl,
        isPublic: answerPublic,
      });
      setQuestions((prev) =>
        prev.map((item) =>
          item.id === q.id
            ? {
                ...item,
                answerText: clean,
                answerMediaType: answerMediaUrl ? answerMediaType : 'none',
                answerMediaUrl,
                status: 'answered',
                isPublic: answerPublic,
              }
            : item
        )
      );
      setAnsweringId(null);
      setAnswerText('');
      setAnswerMediaType('none');
      setAnswerMediaUrl('');
      onNotify(answerPublic ? 'Cavab ictimai paylaşıldı!' : 'Cavab gizli olaraq saxlanıldı.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cavab saxlanılmadı.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Ask Box */}
      {!isOwner && (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <MessageSquarePlus className="w-4 h-4 text-[#38bdf8]" />
            <span>{profileName} üçün sual qutusu</span>
          </div>
          {!isOpen ? (
            <p className="text-xs text-[#8b95a7]">Bu istifadəçi sual qutusunu müvəqqəti bağlayıb.</p>
          ) : (
            <form onSubmit={handleSend} className="space-y-2.5">
              <textarea
                rows={2}
                maxLength={300}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Sualınızı yazın..."
                className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs sm:text-sm text-white placeholder:text-[#6f7b91] focus:outline-none resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[11px] text-[#cbd5e1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    className="accent-white"
                  />
                  <span>Anonim göstər</span>
                </label>
                <button
                  type="submit"
                  disabled={busy || !questionText.trim()}
                  className="min-h-[36px] px-4 rounded-full bg-white text-[#0a0e17] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Göndər</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* List */}
      {loading ? (
        <p className="text-xs text-[#8b95a7] text-center py-6">Yüklənir...</p>
      ) : questions.length === 0 ? (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-10 text-center text-xs text-[#8b95a7]">
          {isOwner ? 'Hələ sizə sual göndərilməyib.' : 'Hələ cavablanmış sual yoxdur.'}
        </div>
      ) : (
        questions.map((q) => {
          const isPending = q.status === 'pending';
          const isHidden = q.status === 'hidden';
          return (
            <div
              key={q.id}
              className={`rounded-2xl border p-4 space-y-2.5 ${
                isHidden
                  ? 'bg-[#0f131c] border-white/[0.05] opacity-70'
                  : 'bg-[#131823] border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#8b95a7]">
                <span>
                  {q.isAnonymous || !q.senderName ? 'Anonim izləyici' : q.senderName} ·{' '}
                  {formatRelativeTime(q.createdAt)}
                  {isOwner && isPending && ' · Cavab gözləyir'}
                  {isOwner && isHidden && ' · Gizlədilib'}
                  {isOwner && q.status === 'answered' && !q.isPublic && ' · Şəxsi'}
                </span>
                <div className="flex items-center gap-2">
                  {isOwner && !isHidden && (
                    <button
                      onClick={async () => {
                        await hideQuestion(q.id);
                        setQuestions((prev) =>
                          prev.map((x) => (x.id === q.id ? { ...x, status: 'hidden', isPublic: false } : x))
                        );
                      }}
                      title="Gizlət"
                      className="text-[#8b95a7] hover:text-amber-300 cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {(isOwner || currentUser?.uid === q.senderId) && (
                    <button
                      onClick={async () => {
                        await deleteQuestion(q.id);
                        setQuestions((prev) => prev.filter((x) => x.id !== q.id));
                      }}
                      title="Sil"
                      className="text-[#8b95a7] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {!isOwner && onReportTarget && (
                    <button
                      onClick={() =>
                        onReportTarget({
                          targetType: 'question',
                          targetId: q.id,
                          targetAuthorId: q.recipientId,
                          targetLabel: q.questionText,
                        })
                      }
                      title="Şikayət"
                      className="text-[#8b95a7] hover:text-rose-400 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm font-semibold text-white leading-snug">{q.questionText}</p>

              {q.status === 'answered' && (
                <div className="rounded-xl bg-[#0a0e17] border border-white/[0.06] p-3 space-y-2">
                  {q.answerText && (
                    <p className="text-xs sm:text-sm text-[#e2e8f0] leading-relaxed">{q.answerText}</p>
                  )}
                  {q.answerMediaType === 'photo' && q.answerMediaUrl && (
                    <img src={q.answerMediaUrl} alt="" className="rounded-xl max-h-56 object-cover" />
                  )}
                  {q.answerMediaType === 'video' && q.answerMediaUrl && (
                    <video src={q.answerMediaUrl} controls className="w-full rounded-xl max-h-56 bg-black" />
                  )}
                </div>
              )}

              {isOwner && answeringId === q.id && (
                <div className="space-y-2 pt-1">
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="Cavabınızı yazın..."
                    className="w-full p-2.5 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white focus:outline-none resize-none"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <label className="px-2.5 py-1.5 rounded-lg bg-[#1a2234] text-white cursor-pointer">
                      Şəkil əlavə et
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          const chk = await validateUploadedFile(f, 'image');
                          if (!chk.ok) {
                            onNotify(chk.reason || 'Şəkil bloklandı.');
                            return;
                          }
                          const data = await compressImageToDataUrl(f, 700);
                          setAnswerMediaType('photo');
                          setAnswerMediaUrl(data);
                        }}
                      />
                    </label>
                    <input
                      value={answerMediaType === 'video' ? answerMediaUrl : ''}
                      onChange={(e) => {
                        setAnswerMediaType(e.target.value.trim() ? 'video' : 'none');
                        setAnswerMediaUrl(e.target.value.trim());
                      }}
                      placeholder="Video URL (istəyə bağlı)"
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-[#0a0e17] border border-white/10 text-[11px] text-white focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] text-[#cbd5e1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={answerPublic}
                        onChange={(e) => setAnswerPublic(e.target.checked)}
                        className="accent-white"
                      />
                      <span>Profildə ictimai göstər</span>
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setAnsweringId(null)}
                        className="px-3 py-1.5 rounded-full text-xs text-[#8b95a7] cursor-pointer"
                      >
                        Ləğv et
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAnswerSubmit(q)}
                        className="px-4 py-1.5 rounded-full bg-white text-[#0a0e17] text-xs font-semibold cursor-pointer"
                      >
                        Cavabla
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {isOwner && answeringId !== q.id && !isHidden && (
                <button
                  onClick={() => {
                    setAnsweringId(q.id);
                    setAnswerText(q.answerText || '');
                    setAnswerPublic(q.status === 'pending' ? true : q.isPublic);
                  }}
                  className="text-xs font-semibold text-[#38bdf8] hover:underline cursor-pointer"
                >
                  {isPending ? 'Cavab ver' : 'Cavabı yenilə'}
                </button>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
