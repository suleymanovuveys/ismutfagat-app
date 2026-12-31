import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { Camera, Check, Copy, Download, QrCode, Upload, X } from 'lucide-react';
import type { PublicProfile } from '../types';

interface ProfileQrModalProps {
  open: boolean;
  profile: PublicProfile;
  allProfiles: PublicProfile[];
  onOpenProfileByUid: (uid: string) => void;
  onClose: () => void;
}

export const ProfileQrModal: React.FC<ProfileQrModalProps> = ({
  open,
  profile,
  allProfiles,
  onOpenProfileByUid,
  onClose,
}) => {
  const [tab, setTab] = useState<'myqr' | 'scan'>('myqr');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [scanError, setScanError] = useState('');
  const [manualHandle, setManualHandle] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const profileLink = `${window.location.origin}/?profile=${encodeURIComponent(
    profile.handle || profile.uid
  )}`;

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(profileLink, {
      width: 320,
      margin: 2,
      color: { dark: '#0a0e17', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, profileLink]);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open || tab !== 'scan') stopCamera();
    return () => stopCamera();
  }, [open, tab]);

  if (!open) return null;

  const resolveScannedText = (raw: string): boolean => {
    const clean = raw.trim();
    if (!clean) return false;
    let key = clean;
    try {
      const parsed = new URL(clean);
      const fromParam = parsed.searchParams.get('profile') || parsed.searchParams.get('channel');
      if (fromParam) key = fromParam;
    } catch {
      key = clean.replace(/^@/, '');
    }
    const lower = key.toLowerCase();
    const match = allProfiles.find(
      (p) => p.uid === key || p.handle.toLowerCase() === lower || p.displayName.toLowerCase() === lower
    );
    if (match) {
      stopCamera();
      onOpenProfileByUid(match.uid);
      onClose();
      return true;
    }
    setScanError(`"${key}" adlı istifadəçi tapılmadı.`);
    return false;
  };

  const startCameraScan = async () => {
    setScanError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        const tick = () => {
          const vid = videoRef.current;
          const canvas = canvasRef.current;
          if (!vid || !canvas || !streamRef.current) return;
          if (vid.readyState >= 2) {
            canvas.width = vid.videoWidth;
            canvas.height = vid.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code?.data) {
                if (resolveScannedText(code.data)) return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      });
    } catch {
      setScanError('Kamera icazəsi verilmədi. Şəkildən QR yükləyə və ya @istifadəçi adını yaza bilərsiniz.');
    }
  };

  const handleImageScan = (file: File) => {
    setScanError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height);
        if (!code?.data) {
          setScanError('Şəkildə etibarlı QR kod tapılmadı.');
          return;
        }
        resolveScannedText(code.data);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#121826] border border-white/10 p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-white" />
            <h2 className="font-display text-base font-bold text-white">Profil QR</h2>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-[#8b95a7] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0a0e17] rounded-xl">
          <button
            onClick={() => setTab('myqr')}
            className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'myqr' ? 'bg-white text-[#0a0e17]' : 'text-[#8b95a7]'
            }`}
          >
            QR Kodum
          </button>
          <button
            onClick={() => setTab('scan')}
            className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'scan' ? 'bg-white text-[#0a0e17]' : 'text-[#8b95a7]'
            }`}
          >
            QR Oxut
          </button>
        </div>

        {tab === 'myqr' ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto w-56 h-56 rounded-2xl bg-white p-3 flex items-center justify-center">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`QR @${profile.handle}`} className="w-full h-full object-contain" />
              ) : (
                <span className="text-xs text-[#0a0e17]">Hazırlanır...</span>
              )}
            </div>
            <div>
              <div className="text-sm font-bold text-white">{profile.displayName}</div>
              <div className="text-xs text-[#8b95a7]">@{profile.handle}</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(profileLink);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="min-h-[40px] rounded-xl bg-[#1a2234] border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Kopyalandı' : 'Linki kopyala'}</span>
              </button>
              <a
                href={qrDataUrl || undefined}
                download={`ismutfagat-${profile.handle || 'profile'}.png`}
                className="min-h-[40px] rounded-xl bg-white text-[#0a0e17] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Yüklə</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) handleImageScan(f);
              }}
            />

            {cameraActive ? (
              <div className="relative aspect-square rounded-2xl overflow-hidden bg-black border border-white/15">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                <canvas ref={canvasRef} className="hidden" />
                <div className="absolute inset-8 border-2 border-white/70 rounded-2xl pointer-events-none" />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={startCameraScan}
                  className="min-h-[84px] rounded-2xl bg-[#182135] border border-white/10 text-xs font-semibold text-white flex flex-col items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-5 h-5" />
                  <span>Kameranı aç</span>
                </button>
                <button
                  onClick={() => fileRef.current?.click()}
                  className="min-h-[84px] rounded-2xl bg-[#182135] border border-white/10 text-xs font-semibold text-white flex flex-col items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-5 h-5" />
                  <span>Şəkildən seç</span>
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                resolveScannedText(manualHandle);
              }}
              className="flex gap-2"
            >
              <input
                value={manualHandle}
                onChange={(e) => setManualHandle(e.target.value)}
                placeholder="@istifadəçi və ya profil linki"
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#0a0e17] text-xs font-semibold cursor-pointer"
              >
                Aç
              </button>
            </form>

            {scanError && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                {scanError}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
