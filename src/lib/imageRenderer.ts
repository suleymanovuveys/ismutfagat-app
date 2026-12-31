export type ArtStyle = 'cinema' | 'neon' | 'minimal' | 'gold' | 'nature' | 'space';
export type AspectKey = '1:1' | '16:9' | '9:16';
export type PhotoFilter = 'none' | 'bw' | 'warm' | 'cool' | 'cinema' | 'vintage';

export const STYLE_PALETTES: Record<
  ArtStyle,
  { label: string; bg: [string, string, string]; accent: string }
> = {
  cinema: { label: 'Kino', bg: ['#070b14', '#162447', '#1f4068'], accent: '#38bdf8' },
  neon: { label: 'Neon', bg: ['#050814', '#0c2340', '#0369a1'], accent: '#22d3ee' },
  minimal: { label: 'Minimal', bg: ['#0f172a', '#1e293b', '#334155'], accent: '#e2e8f0' },
  gold: { label: 'Qızılı', bg: ['#120f0b', '#2b2113', '#5c4319'], accent: '#fbbf24' },
  nature: { label: 'Təbiət', bg: ['#071915', '#0f3d33', '#1d6f5f'], accent: '#6ee7b7' },
  space: { label: 'Kosmos', bg: ['#03050c', '#0b1936', '#1e3a8a'], accent: '#7dd3fc' },
};

export const PHOTO_FILTER_LIST: { id: PhotoFilter; label: string }[] = [
  { id: 'none', label: 'Orijinal' },
  { id: 'cinema', label: 'Kino' },
  { id: 'warm', label: 'İsti' },
  { id: 'cool', label: 'Soyuq' },
  { id: 'bw', label: 'Ağ-qara' },
  { id: 'vintage', label: 'Vintage' },
];

export const ASPECT_DIMS: Record<AspectKey, { w: number; h: number }> = {
  '1:1': { w: 1080, h: 1080 },
  '16:9': { w: 1280, h: 720 },
  '9:16': { w: 720, h: 1280 },
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number) {
  let s = seed || 1234567;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function pickStyleFromPrompt(prompt: string): ArtStyle {
  const lower = prompt.toLowerCase();
  if (/kosmos|ulduz|qalaktika|planet|space|galaxy/.test(lower)) return 'space';
  if (/qizil|qızıl|gunes|günəş|sunset|gold|sari|sarı/.test(lower)) return 'gold';
  if (/tebiet|təbiət|mese|meşə|dag|dağ|yasil|yaşıl|nature|forest/.test(lower)) return 'nature';
  if (/neon|kiber|cyber|gece|gecə|baki|bakı|seher|şəhər|city/.test(lower)) return 'neon';
  if (/minimal|sade|sadə|loqo|logo|ag|ağ/.test(lower)) return 'minimal';
  return 'cinema';
}

export function drawGeneratedArtwork(
  canvas: HTMLCanvasElement,
  prompt: string,
  style: ArtStyle,
  aspect: AspectKey,
  overlayText: string
) {
  const { w, h } = ASPECT_DIMS[aspect];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pal = STYLE_PALETTES[style];
  const lower = prompt.toLowerCase();
  const rng = makeRng(hashSeed(`${prompt}_${style}_${aspect}`));

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, w * 0.6, h);
  grad.addColorStop(0, pal.bg[0]);
  grad.addColorStop(0.55, pal.bg[1]);
  grad.addColorStop(1, pal.bg[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Atmospheric glow orbs
  for (let i = 0; i < 4; i++) {
    const gx = rng() * w;
    const gy = rng() * h * 0.75;
    const gr = (0.18 + rng() * 0.28) * Math.max(w, h);
    const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    rg.addColorStop(0, `${pal.accent}33`);
    rg.addColorStop(1, 'transparent');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  // Stars / ambient dust
  if (
    style === 'space' ||
    style === 'neon' ||
    /gece|gecə|kosmos|ulduz|ay|night|star|sky/.test(lower)
  ) {
    for (let i = 0; i < 120; i++) {
      const sx = rng() * w;
      const sy = rng() * h * 0.85;
      const sr = 0.6 + rng() * 2.1;
      ctx.fillStyle = `rgba(255,255,255,${0.25 + rng() * 0.7})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sun / Moon disc
  const showDisc =
    style === 'gold' ||
    style === 'space' ||
    style === 'nature' ||
    /gunes|günəş|ay|baki|bakı|dag|dağ|deniz|dəniz|sunset|sun|moon/.test(lower);
  if (showDisc) {
    const dx = w * (0.35 + rng() * 0.3);
    const dy = h * (0.28 + rng() * 0.14);
    const dr = Math.min(w, h) * 0.13;
    const halo = ctx.createRadialGradient(dx, dy, dr * 0.2, dx, dy, dr * 2.4);
    halo.addColorStop(0, `${pal.accent}88`);
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(dx, dy, dr * 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = style === 'gold' ? '#fde68a' : '#f8fafc';
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Layered mountains or city skyline
  const isCity = /seher|şəhər|baki|bakı|bina|city|neon/.test(lower) || style === 'neon';
  if (isCity) {
    const baseLine = h * 0.84;
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = layer === 0 ? 'rgba(10,16,30,0.65)' : 'rgba(5,9,18,0.92)';
      let x = 0;
      while (x < w) {
        const bw = (0.04 + rng() * 0.06) * w;
        const bh = (layer === 0 ? 0.14 : 0.09 + rng() * 0.18) * h + rng() * h * 0.1;
        ctx.fillRect(x, baseLine - bh, bw - 3, h - (baseLine - bh));
        if (layer === 1) {
          ctx.fillStyle = `${pal.accent}66`;
          for (let wy = baseLine - bh + 16; wy < baseLine - 16; wy += 20) {
            for (let wx = x + 8; wx < x + bw - 12; wx += 14) {
              if (rng() > 0.55) ctx.fillRect(wx, wy, 5, 8);
            }
          }
          ctx.fillStyle = 'rgba(5,9,18,0.92)';
        }
        x += bw;
      }
    }
  } else {
    for (let layer = 0; layer < 3; layer++) {
      const yBase = h * (0.58 + layer * 0.11);
      ctx.fillStyle =
        layer === 0
          ? 'rgba(15,23,42,0.45)'
          : layer === 1
            ? 'rgba(10,15,28,0.72)'
            : 'rgba(6,10,20,0.94)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const px = (i / steps) * w;
        const py = yBase - Math.sin(i * 0.9 + layer * 2 + rng()) * (h * 0.08) - rng() * (h * 0.06);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Subtle accent ring
  if (style === 'minimal' || /loqo|logo|abstrakt|dizayn|icon/.test(lower)) {
    ctx.strokeStyle = `${pal.accent}55`;
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.008);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.25, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft vignette
  const vig = ctx.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.3,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.72
  );
  vig.addColorStop(0, 'transparent');
  vig.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Overlay text
  const caption = overlayText.trim();
  if (caption) {
    const fontSize = Math.max(28, Math.round(Math.min(w, h) * 0.072));
    ctx.font = `800 ${fontSize}px Manrope, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    const words = caption.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > w * 0.82 && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    const lineHeight = fontSize * 1.18;
    const startY = h / 2 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, i) => ctx.fillText(line, w / 2, startY + i * lineHeight));
    ctx.shadowBlur = 0;
  }

  // Subtle watermark
  ctx.font = '600 18px Manrope, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.fillText('UveysAI', w - 22, h - 18);
}

export interface PhotoEditOptions {
  brightness: number;
  contrast: number;
  saturate: number;
  filter: PhotoFilter;
  flipH: boolean;
  rotation: number;
  editText: string;
}

export function drawEditedPhoto(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  opts: PhotoEditOptions
) {
  const rotated = opts.rotation % 180 !== 0;
  const cw = rotated ? img.naturalHeight : img.naturalWidth;
  const ch = rotated ? img.naturalWidth : img.naturalHeight;
  const maxDim = 1280;
  const scale = Math.min(1, maxDim / Math.max(cw, ch));
  canvas.width = Math.max(1, Math.round(cw * scale));
  canvas.height = Math.max(1, Math.round(ch * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const filterCss: string[] = [
    `brightness(${opts.brightness}%)`,
    `contrast(${opts.contrast}%)`,
    `saturate(${opts.saturate}%)`,
  ];
  if (opts.filter === 'bw') filterCss.push('grayscale(100%)');
  if (opts.filter === 'warm') filterCss.push('sepia(35%) saturate(130%)');
  if (opts.filter === 'cool') filterCss.push('contrast(106%) saturate(92%) brightness(102%)');
  if (opts.filter === 'cinema') filterCss.push('contrast(118%) saturate(90%) brightness(95%)');
  if (opts.filter === 'vintage') filterCss.push('sepia(55%) contrast(92%) brightness(106%)');

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.filter = filterCss.join(' ');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((opts.rotation * Math.PI) / 180);
  if (opts.flipH) ctx.scale(-1, 1);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (opts.filter === 'cool') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  const caption = opts.editText.trim();
  if (caption) {
    const fs = Math.max(22, Math.round(Math.min(canvas.width, canvas.height) * 0.064));
    ctx.font = `800 ${fs}px Manrope, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0,0,0,0.72)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffff';

    const maxWidth = canvas.width * 0.88;
    const words = caption.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);

    const lineHeight = fs * 1.18;
    const bottomY = canvas.height - Math.round(fs * 0.6);
    lines.forEach((line, i) => {
      const y = bottomY - (lines.length - 1 - i) * lineHeight;
      ctx.fillText(line, canvas.width / 2, y);
    });
    ctx.shadowBlur = 0;
  }
}
