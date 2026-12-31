import React, { useEffect, useState } from 'react';
import {
  Crown,
  Download,
  Film,
  Loader2,
  Lock,
  Sparkles,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';

type VideoStyleId = 'cinema' | 'neon' | 'sunset' | 'emerald' | 'minimal';

interface GeneratedVideoItem {
  id: string;
  title: string;
  prompt: string;
  durationSec: number;
  aspect: '16:9' | '9:16';
  style: VideoStyleId;
  url: string;
  scenes: Array<{ heading: string; caption: string }>;
  createdAtMs: number;
}

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number;
  priceAzn: number;
  isUnlimited: boolean;
}

interface UveysVideoStudioModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPro?: () => void;
  onNotify?: (msg: string) => void;
}

const DURATIONS = [10, 15, 30, 60] as const;
const STYLES: Array<{ id: VideoStyleId; label: string; swatch: string }> = [
  { id: 'cinema', label: 'Kino', swatch: 'linear-gradient(135deg,#0a0f1c,#2563eb)' },
  { id: 'neon', label: 'Neon', swatch: 'linear-gradient(135deg,#09061a,#7c3aed,#22d3ee)' },
  { id: 'sunset', label: 'Gün batımı', swatch: 'linear-gradient(135deg,#1d0f18,#e11d48,#f59e0b)' },
  { id: 'emerald', label: 'Təbiət', swatch: 'linear-gradient(135deg,#071a16,#059669,#2dd4bf)' },
  { id: 'minimal', label: 'Minimal', swatch: 'linear-gradient(135deg,#0b0d10,#64748b)' },
];

export const UveysVideoStudioModal: React.FC<UveysVideoStudioModalProps> = ({
  open,
  onClose,
  onOpenPro,
  onNotify,
}) => {
  const [prompt, setPrompt] = useState('');
  const [durationSec, setDurationSec] = useState<number>(15);
  const [aspect, setAspect] = useState<'16:9' | '9:16'>('16:9');
  const [style, setStyle] = useState<VideoStyleId>('cinema');
  const [generating, setGenerating] = useState(false);
  const [loadingQuota, setLoadingQuota] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [premiumGate, setPremiumGate] = useState(false);
  const [quota, setQuota] = useState<QuotaInfo>({
    used: 0,
    limit: 10,
    remaining: 10,
    priceAzn: 5,
    isUnlimited: false,
  });
  const [history, setHistory] = useState<GeneratedVideoItem[]>([]);
  const [activeVideo, setActiveVideo] = useState<GeneratedVideoItem | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadQuota = async () => {
      const user = auth.currentUser;
      if (!user) {
        setError('Video yaratmaq üçün əvvəlcə hesaba daxil olun.');
        return;
      }
      setLoadingQuota(true);
      setError(null);
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/uveys/video/quota', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (cancelled) return;
        if (data?.ok) {
          setQuota({
            used: data.used ?? 0,
            limit: data.limit ?? 10,
            remaining: data.remaining ?? 10,
            priceAzn: data.priceAzn ?? 5,
            isUnlimited: Boolean(data.isUnlimited),
          });
          setHistory(Array.isArray(data.videos) ? data.videos : []);
          if (!data.isUnlimited && (data.used ?? 0) >= (data.limit ?? 10)) {
            setPremiumGate(true);
          } else {
            setPremiumGate(false);
          }
          if (Array.isArray(data.videos) && data.videos.length > 0 && !activeVideo) {
            setActiveVideo(data.videos[0]);
          }
        }
      } catch {
        // non-blocking
      } finally {
        if (!cancelled) setLoadingQuota(false);
      }
    };
    void loadQuota();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = prompt.trim();
    if (clean.length < 3) {
      setError('Zəhmət olmasa video üçün qısa təsvir yazın.');
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      setError('Video yaratmaq üçün əvvəlcə hesaba daxil olun.');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/uveys/video/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: clean,
          durationSec,
          aspect,
          style,
        }),
      });
      const data = await res.json();
      if (res.status === 402 || data?.code === 'PREMIUM_REQUIRED') {
        setPremiumGate(true);
        setError(data?.message || '10 pulsuz video limitiniz bitdi. UveysAI Premium: 5 AZN.');
        return;
      }
      if (!res.ok || !data?.ok) {
        setError(data?.message || 'Video yaradıla bilmədi.');
        return;
      }
      const created = data.video as GeneratedVideoItem;
      setActiveVideo(created);
      setHistory((prev) => [created, ...prev.filter((v) => v.id !== created.id)].slice(0, 12));
      if (data.quota) {
        setQuota(data.quota);
        if (!data.quota.isUnlimited && data.quota.used >= data.quota.limit) {
          setPremiumGate(true);
        }
      }
      setPrompt('');
      onNotify?.('MP4 video hazırdır!');
    } catch {
      setError('Serverlə əlaqə alınmadı. Yenidən cəhd edin.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/80 flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] rounded-3xl bg-[#0e1420] border border-white/12 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-[#111929]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2563eb] to-[#22d3ee] flex items-center justify-center shrink-0">
              <Film className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white truncate">
                UveysAI Video Studio
              </h2>
              <p className="text-[11px] text-[#94a3b8] tabular-nums">
                {quota.isUnlimited
                  ? 'Admin: limitsiz · 60 san-dək real MP4'
                  : loadingQuota
                  ? 'Limit yoxlanılır...'
                  : `${quota.remaining}/${quota.limit} pulsuz şans · maks. 1 dəqiqə · sonrası ${quota.priceAzn} AZN`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#94a3b8] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Active video preview */}
          {activeVideo && (
            <div className="rounded-2xl bg-[#090d16] border border-white/[0.08] overflow-hidden">
              <div
                className={`relative bg-black flex items-center justify-center ${
                  activeVideo.aspect === '9:16' ? 'max-h-[380px]' : 'aspect-video'
                }`}
              >
                <video
                  key={activeVideo.id}
                  src={activeVideo.url}
                  controls
                  playsInline
                  className={
                    activeVideo.aspect === '9:16'
                      ? 'h-[360px] w-auto object-contain'
                      : 'w-full h-full object-contain'
                  }
                />
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3 border-t border-white/[0.06]">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{activeVideo.title}</div>
                  <div className="text-[11px] text-[#8b95a7] tabular-nums">
                    {activeVideo.durationSec} san · {activeVideo.aspect} · Real MP4 (H.264)
                  </div>
                </div>
                <a
                  href={`${activeVideo.url}?download=1`}
                  download={`uveysai-${activeVideo.id.slice(0, 8)}.mp4`}
                  className="h-9 px-3.5 rounded-xl bg-[#2563eb] hover:bg-[#3b82f6] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Yüklə</span>
                </a>
              </div>
            </div>
          )}

          {/* 5 AZN Premium Gate when 10 free videos are used */}
          {premiumGate && !quota.isUnlimited && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-400/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-amber-200">
                    10 pulsuz video limitiniz bitdi
                  </h3>
                  <p className="text-xs text-amber-100/80 mt-0.5 leading-relaxed">
                    Limitsiz 1 dəqiqəlik AI video yaratmaq üçün <strong>UveysAI Premium (5 AZN)</strong>{' '}
                    paketini aktiv edin.
                  </p>
                </div>
              </div>
              {onOpenPro && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPro();
                  }}
                  className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0a0e17] text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>5 AZN Pro</span>
                </button>
              )}
            </div>
          )}

          {/* Generator Form */}
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#cbd5e1]">
                Video mövzusu və ya ssenari təsviri
              </label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                maxLength={400}
                placeholder="Məs: Bakının gecə işıqları, Alov Qüllələri və Xəzər sahili haqqında ilhamverici 30 saniyəlik video..."
                className="w-full rounded-2xl bg-[#131a29] border border-white/12 px-4 py-3 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]/60 resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Duration */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-[#94a3b8]">Müddət (maks. 60 san)</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDurationSec(sec)}
                      className={`h-9 rounded-xl text-xs font-semibold tabular-nums cursor-pointer border transition-colors ${
                        durationSec === sec
                          ? 'bg-[#2563eb] border-[#3b82f6] text-white'
                          : 'bg-[#131a29] border-white/[0.08] text-[#cbd5e1] hover:bg-white/[0.06]'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Aspect Ratio */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-[#94a3b8]">Format</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: '16:9', label: '16:9 (YouTube)' },
                      { id: '9:16', label: '9:16 (Shorts)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAspect(opt.id)}
                      className={`h-9 rounded-xl text-xs font-semibold cursor-pointer border transition-colors ${
                        aspect === opt.id
                          ? 'bg-[#2563eb] border-[#3b82f6] text-white'
                          : 'bg-[#131a29] border-white/[0.08] text-[#cbd5e1] hover:bg-white/[0.06]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Visual Style */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[#94a3b8]">Vizual stil</label>
              <div className="flex flex-wrap gap-2">
                {STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStyle(st.id)}
                    className={`h-9 pl-2 pr-3 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer border transition-colors ${
                      style === st.id
                        ? 'bg-white/12 border-[#38bdf8] text-white'
                        : 'bg-[#131a29] border-white/[0.08] text-[#cbd5e1]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-md border border-white/20 shrink-0"
                      style={{ background: st.swatch }}
                    />
                    <span>{st.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={generating || (premiumGate && !quota.isUnlimited)}
              className="w-full h-11 rounded-2xl bg-gradient-to-r from-[#2563eb] to-[#0ea5e9] hover:opacity-95 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Video hazırlanır ({durationSec} san MP4)...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Pulsuz video yarat ({durationSec} san)</span>
                </>
              )}
            </button>
          </form>

          {/* Recent Generated Videos */}
          {history.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              <h3 className="text-xs font-bold text-[#cbd5e1]">Hazırlanan videolarım ({history.length})</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveVideo(item)}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                      activeVideo?.id === item.id
                        ? 'bg-[#2563eb]/15 border-[#38bdf8]/60'
                        : 'bg-[#131a29] border-white/[0.07] hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="text-xs font-bold text-white truncate">{item.title}</div>
                    <div className="text-[11px] text-[#8b95a7] tabular-nums mt-0.5">
                      {item.durationSec}s · {item.aspect}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
