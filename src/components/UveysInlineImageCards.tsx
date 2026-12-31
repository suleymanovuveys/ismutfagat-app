import React, { useEffect, useRef, useState } from 'react';
import { Download, FlipHorizontal, RotateCcw, RotateCw, RefreshCw, Type } from 'lucide-react';
import {
  type ArtStyle,
  type AspectKey,
  PHOTO_FILTER_LIST,
  type PhotoFilter,
  STYLE_PALETTES,
  drawEditedPhoto,
  drawGeneratedArtwork,
} from '../lib/imageRenderer';

interface InlineGeneratedImageCardProps {
  prompt: string;
  initialStyle: ArtStyle;
  initialAspect: AspectKey;
  initialOverlayText: string;
  initialSeed?: number;
  onNotify?: (text: string) => void;
}

export const InlineGeneratedImageCard: React.FC<InlineGeneratedImageCardProps> = ({
  prompt,
  initialStyle,
  initialAspect,
  initialOverlayText,
  initialSeed = 0,
  onNotify,
}) => {
  const [style, setStyle] = useState<ArtStyle>(initialStyle);
  const [aspect, setAspect] = useState<AspectKey>(initialAspect);
  const [overlayText, setOverlayText] = useState(initialOverlayText || '');
  const [seed, setSeed] = useState(initialSeed);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    drawGeneratedArtwork(canvasRef.current, `${prompt}_${seed}`, style, aspect, overlayText);
  }, [prompt, seed, style, aspect, overlayText]);

  const handleDownload = () => {
    if (!canvasRef.current) return;
    try {
      const link = document.createElement('a');
      link.download = `uveysai-${Date.now()}.png`;
      link.href = canvasRef.current.toDataURL('image/png');
      link.click();
      onNotify?.('Şəkil yükləndi');
    } catch {
      onNotify?.('Şəkli yükləmək alınmadı');
    }
  };

  return (
    <div className="mt-2.5 space-y-2.5">
      <div className="rounded-xl overflow-hidden bg-[#0a0e17] border border-white/[0.08] flex items-center justify-center">
        <canvas ref={canvasRef} className="w-full max-h-72 object-contain block" />
      </div>

      {/* Style chips */}
      <div className="flex flex-wrap gap-1">
        {(Object.keys(STYLE_PALETTES) as ArtStyle[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setStyle(key)}
            className={`h-6 px-2 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
              style === key
                ? 'bg-[#2563eb] text-white keep-white'
                : 'bg-[#0a0e17] border border-white/[0.08] text-[#cbd5e1]'
            }`}
          >
            {STYLE_PALETTES[key].label}
          </button>
        ))}
      </div>

      {/* Aspect + Overlay + Actions */}
      <div className="flex items-center gap-1.5">
        {(['1:1', '16:9', '9:16'] as AspectKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setAspect(key)}
            className={`h-7 px-2 rounded-lg text-[10px] font-semibold cursor-pointer ${
              aspect === key
                ? 'bg-white/15 text-white border border-white/25'
                : 'bg-[#0a0e17] border border-white/[0.08] text-[#8b95a7]'
            }`}
          >
            {key}
          </button>
        ))}
        <div className="flex-1 min-w-0 relative">
          <Type className="w-3 h-3 text-[#6f7b91] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={overlayText}
            onChange={(e) => setOverlayText(e.target.value)}
            placeholder="Şəkil üstü yazı..."
            className="w-full h-7 pl-6 pr-2 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[10px] text-white placeholder:text-[#6f7b91] outline-none focus:border-[#3b82f6]"
          />
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSeed((s) => s + 1)}
          className="h-8 px-3 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[11px] font-semibold text-[#e2e8f0] hover:border-[#3b82f6]/60 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Yenidən</span>
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="flex-1 h-8 px-3 rounded-lg qz-blue-btn text-white keep-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Yüklə (PNG)</span>
        </button>
      </div>
    </div>
  );
};

interface InlinePhotoEditorCardProps {
  photoUrl: string;
  onNotify?: (text: string) => void;
}

export const InlinePhotoEditorCard: React.FC<InlinePhotoEditorCardProps> = ({
  photoUrl,
  onNotify,
}) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<PhotoFilter>('none');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [flipH, setFlipH] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [editText, setEditText] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    setImg(null);
    setLoadError(false);
    const image = new Image();
    image.onload = () => {
      if (active) setImg(image);
    };
    image.onerror = () => {
      if (active) {
        setImg(null);
        setLoadError(true);
      }
    };
    image.src = photoUrl;
    return () => {
      active = false;
    };
  }, [photoUrl]);

  useEffect(() => {
    if (!canvasRef.current || !img) return;
    drawEditedPhoto(canvasRef.current, img, {
      brightness,
      contrast,
      saturate,
      filter,
      flipH,
      rotation,
      editText,
    });
  }, [img, brightness, contrast, saturate, filter, flipH, rotation, editText]);

  const handleReset = () => {
    setFilter('none');
    setBrightness(100);
    setContrast(100);
    setSaturate(100);
    setFlipH(false);
    setRotation(0);
    setEditText('');
  };

  const handleDownload = () => {
    if (!canvasRef.current || !img) return;
    try {
      const link = document.createElement('a');
      link.download = `uveysai-edit-${Date.now()}.png`;
      link.href = canvasRef.current.toDataURL('image/png');
      link.click();
      onNotify?.('Düzəldilmiş şəkil yükləndi');
    } catch {
      onNotify?.('Şəkli yükləmək alınmadı');
    }
  };

  return (
    <div className="mt-2.5 space-y-2.5">
      <div className="rounded-xl overflow-hidden bg-[#0a0e17] border border-white/[0.08] flex items-center justify-center min-h-[140px]">
        {loadError ? (
          <span className="text-[11px] text-rose-400 px-3 text-center">
            Şəkil açılmadı — başqa JPG və ya PNG faylı seç.
          </span>
        ) : img ? (
          <canvas ref={canvasRef} className="w-full max-h-72 object-contain block" />
        ) : (
          <span className="text-[11px] text-[#8b95a7]">Şəkil yüklənir...</span>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1">
        {PHOTO_FILTER_LIST.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`h-6 px-2 rounded-md text-[10px] font-semibold cursor-pointer ${
              filter === f.id
                ? 'bg-[#2563eb] text-white keep-white'
                : 'bg-[#0a0e17] border border-white/[0.08] text-[#cbd5e1]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Sliders */}
      <div className="grid grid-cols-3 gap-2 text-[10px] text-[#8b95a7]">
        <label className="space-y-1">
          <span>İşıq {brightness}%</span>
          <input
            type="range"
            min={50}
            max={160}
            value={brightness}
            onChange={(e) => setBrightness(Number(e.target.value))}
            className="w-full accent-[#2563eb]"
          />
        </label>
        <label className="space-y-1">
          <span>Kontrast {contrast}%</span>
          <input
            type="range"
            min={60}
            max={160}
            value={contrast}
            onChange={(e) => setContrast(Number(e.target.value))}
            className="w-full accent-[#2563eb]"
          />
        </label>
        <label className="space-y-1">
          <span>Rəng {saturate}%</span>
          <input
            type="range"
            min={0}
            max={180}
            value={saturate}
            onChange={(e) => setSaturate(Number(e.target.value))}
            className="w-full accent-[#2563eb]"
          />
        </label>
      </div>

      {/* Caption */}
      <div className="relative">
        <Type className="w-3 h-3 text-[#6f7b91] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={editText}
          onChange={(e) => setEditText(e.target.value)}
          placeholder="Şəklin üzərinə yazı yaz..."
          className="w-full h-8 pl-7 pr-2.5 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[11px] text-white placeholder:text-[#6f7b91] outline-none focus:border-[#3b82f6]"
        />
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setRotation((r) => (r + 90) % 360)}
          title="Fırlat"
          className="w-8 h-8 rounded-lg bg-[#0a0e17] border border-white/[0.08] flex items-center justify-center text-[#cbd5e1] cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setFlipH((v) => !v)}
          title="Güzgü"
          className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
            flipH
              ? 'bg-[#2563eb]/20 border-[#3b82f6] text-[#38bdf8]'
              : 'bg-[#0a0e17] border-white/[0.08] text-[#cbd5e1]'
          }`}
        >
          <FlipHorizontal className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleReset}
          title="Sıfırla"
          className="w-8 h-8 rounded-lg bg-[#0a0e17] border border-white/[0.08] flex items-center justify-center text-[#8b95a7] hover:text-white cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleDownload}
          disabled={!img || loadError}
          className="flex-1 h-8 px-3 rounded-lg qz-blue-btn text-white keep-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Yüklə (PNG)</span>
        </button>
      </div>
    </div>
  );
};
