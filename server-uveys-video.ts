import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { resolveAuthenticatedCaller } from './server-recovery.js';

const FREE_VIDEO_LIMIT = 10;
const MAX_VIDEO_DURATION_SEC = 60;
const MIN_VIDEO_DURATION_SEC = 5;
const PREMIUM_PRICE_AZN = 5;
const PRIMARY_ADMIN_EMAIL = 'sulleymanovuveys@gmail.com';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const VIDEOS_DIR = path.join(DATA_DIR, 'uveys-videos');
const QUOTA_FILE = path.join(DATA_DIR, 'uveys-video-quota.json');

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FFMPEG_BIN = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';

export type VideoStyleId = 'cinema' | 'neon' | 'sunset' | 'emerald' | 'minimal';

interface StylePalette {
  label: string;
  base: string;
  accent: string;
  accent2: string;
  text: string;
  subtext: string;
  chord: string;
}

const STYLE_PALETTES: Record<VideoStyleId, StylePalette> = {
  cinema: {
    label: 'Kino',
    base: '0x0a0f1c',
    accent: '0x2563eb',
    accent2: '0x0ea5e9',
    text: 'white',
    subtext: '0xcbd5e1',
    chord: '0.03*sin(2*PI*220*t)+0.025*sin(2*PI*261.63*t)+0.02*sin(2*PI*329.63*t)',
  },
  neon: {
    label: 'Neon',
    base: '0x09061a',
    accent: '0x7c3aed',
    accent2: '0x22d3ee',
    text: 'white',
    subtext: '0xe0f2fe',
    chord: '0.03*sin(2*PI*196*t)+0.025*sin(2*PI*293.66*t)+0.02*sin(2*PI*392*t)',
  },
  sunset: {
    label: 'Gün batımı',
    base: '0x1d0f18',
    accent: '0xe11d48',
    accent2: '0xf59e0b',
    text: 'white',
    subtext: '0xfde68a',
    chord: '0.03*sin(2*PI*174.61*t)+0.025*sin(2*PI*220*t)+0.02*sin(2*PI*261.63*t)',
  },
  emerald: {
    label: 'Təbiət',
    base: '0x071a16',
    accent: '0x059669',
    accent2: '0x2dd4bf',
    text: 'white',
    subtext: '0xd1fae5',
    chord: '0.03*sin(2*PI*246.94*t)+0.02*sin(2*PI*293.66*t)+0.02*sin(2*PI*369.99*t)',
  },
  minimal: {
    label: 'Minimal',
    base: '0x0b0d10',
    accent: '0x475569',
    accent2: '0x94a3b8',
    text: 'white',
    subtext: '0xe2e8f0',
    chord: '0.028*sin(2*PI*220*t)+0.02*sin(2*PI*329.63*t)',
  },
};

export interface StoryboardScene {
  heading: string;
  caption: string;
}

export interface GeneratedVideoRecord {
  id: string;
  uid: string;
  title: string;
  prompt: string;
  durationSec: number;
  aspect: '16:9' | '9:16';
  style: VideoStyleId;
  scenes: StoryboardScene[];
  createdAtMs: number;
  fileSizeBytes: number;
}

interface QuotaStore {
  users: Record<
    string,
    {
      used: number;
      videos: GeneratedVideoRecord[];
    }
  >;
}

const activeRenders = new Set<string>();

function ensureDirs() {
  if (!fs.existsSync(VIDEOS_DIR)) {
    fs.mkdirSync(VIDEOS_DIR, { recursive: true });
  }
}

function readQuotaStore(): QuotaStore {
  ensureDirs();
  try {
    if (!fs.existsSync(QUOTA_FILE)) return { users: {} };
    const raw = fs.readFileSync(QUOTA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as QuotaStore;
    if (parsed && typeof parsed === 'object' && parsed.users) return parsed;
  } catch {
    // ignore corrupt file
  }
  return { users: {} };
}

function writeQuotaStore(store: QuotaStore) {
  ensureDirs();
  const tmp = `${QUOTA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, QUOTA_FILE);
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      cur = w.slice(0, maxCharsPerLine);
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines.join('\n');
}

function isUnlimitedUser(email?: string | null): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

async function generateStoryboard(
  prompt: string,
  durationSec: number
): Promise<{ title: string; scenes: StoryboardScene[] }> {
  const sceneCount = durationSec >= 40 ? 4 : durationSec >= 20 ? 3 : 2;
  const fallbackScenes: StoryboardScene[] = Array.from({ length: sceneCount }, (_, idx) => {
    const labels = ['Başlanğıc', 'İnkişaf', 'Əsas məqam', 'Final'];
    return {
      heading: labels[idx] || `Səhnə ${idx + 1}`,
      caption:
        idx === 0
          ? prompt
          : idx === sceneCount - 1
          ? 'UveysAI ilə yaradıldı — yeni ideyalar üçün hazırdır.'
          : `${prompt.slice(0, 68)}`,
    };
  });
  const fallbackTitle = prompt.length > 44 ? `${prompt.slice(0, 41)}...` : prompt;

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey) {
    return { title: fallbackTitle, scenes: fallbackScenes };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input:
        `Azərbaycan dilində qısa video ssenarisi hazırla. Mövzu: "${prompt}". ` +
        `Dəqiq ${sceneCount} səhnə yaz. Yalnız təmiz JSON qaytar (markdown olmadan):\n` +
        `{"title":"qısa başlıq (max 42 simvol)","scenes":[{"heading":"2-3 söz","caption":"1 cümlə (max 90 simvol)"}]}`,
    });
    const rawText = (interaction.output_text || '').trim();
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { title: fallbackTitle, scenes: fallbackScenes };
    const parsed = JSON.parse(jsonMatch[0]) as {
      title?: string;
      scenes?: Array<{ heading?: string; caption?: string }>;
    };
    const title =
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 52)
        : fallbackTitle;
    const scenes = Array.isArray(parsed.scenes)
      ? parsed.scenes
          .slice(0, sceneCount)
          .map((s, idx) => ({
            heading:
              typeof s?.heading === 'string' && s.heading.trim()
                ? s.heading.trim().slice(0, 32)
                : fallbackScenes[idx]?.heading || `Səhnə ${idx + 1}`,
            caption:
              typeof s?.caption === 'string' && s.caption.trim()
                ? s.caption.trim().slice(0, 120)
                : fallbackScenes[idx]?.caption || prompt.slice(0, 90),
          }))
      : fallbackScenes;
    return { title, scenes: scenes.length >= 2 ? scenes : fallbackScenes };
  } catch {
    return { title: fallbackTitle, scenes: fallbackScenes };
  }
}

function escapeDrawtextPath(p: string): string {
  // Escape characters special to ffmpeg filtergraph option parsing
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function runFfmpeg(args: string[], timeoutMs = 90_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore
      }
      reject(new Error('Video hazırlanması vaxt limitini keçdi.'));
    }, timeoutMs);

    proc.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 4000) stderr += chunk.toString('utf8');
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg xətası (${code}): ${stderr.slice(-260)}`));
    });
  });
}

async function renderRealMp4(params: {
  outPath: string;
  title: string;
  scenes: StoryboardScene[];
  durationSec: number;
  aspect: '16:9' | '9:16';
  style: VideoStyleId;
}): Promise<void> {
  const pal = STYLE_PALETTES[params.style] || STYLE_PALETTES.cinema;
  const width = params.aspect === '9:16' ? 540 : 854;
  const height = params.aspect === '9:16' ? 960 : 480;
  const fps = 24;
  const maxCharsTitle = params.aspect === '9:16' ? 20 : 30;
  const maxCharsCap = params.aspect === '9:16' ? 28 : 44;
  const titleSize = params.aspect === '9:16' ? 40 : 42;
  const headSize = params.aspect === '9:16' ? 30 : 32;
  const capSize = params.aspect === '9:16' ? 23 : 24;
  const brandSize = params.aspect === '9:16' ? 18 : 16;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uveys-vid-'));
  const cleanupFiles: string[] = [];

  try {
    const makeTxt = (name: string, content: string) => {
      const f = path.join(tmpDir, `${name}.txt`);
      fs.writeFileSync(f, content, 'utf8');
      cleanupFiles.push(f);
      return escapeDrawtextPath(f);
    };

    const hasBold = fs.existsSync(FONT_BOLD);
    const hasReg = fs.existsSync(FONT_REG);
    const boldOpt = hasBold ? `fontfile=${escapeDrawtextPath(FONT_BOLD)}:` : '';
    const regOpt = hasReg ? `fontfile=${escapeDrawtextPath(FONT_REG)}:` : boldOpt;

    const titleFile = makeTxt('title', wrapText(params.title, maxCharsTitle, 2));
    const brandFile = makeTxt('brand', 'UveysAI · ismutfagat');
    const segDur = params.durationSec / params.scenes.length;

    const filterParts: string[] = [];
    // Smooth dark architectural background with soft animated accent glows
    filterParts.push(
      `color=c=${pal.base}:s=${width}x${height}:r=${fps}:d=${params.durationSec}[bg]`
    );
    filterParts.push(
      `color=c=${pal.accent}@0.28:s=${Math.round(width * 0.7)}x${Math.round(height * 0.7)}:r=${fps}:d=${params.durationSec}[orb1]`
    );
    filterParts.push(
      `color=c=${pal.accent2}@0.22:s=${Math.round(width * 0.55)}x${Math.round(height * 0.55)}:r=${fps}:d=${params.durationSec}[orb2]`
    );
    filterParts.push(
      `[bg][orb1]overlay=x='(W-w)/2+sin(t*0.55)*${Math.round(width * 0.2)}':y='(H-h)/2+cos(t*0.4)*${Math.round(height * 0.16)}'[l1]`
    );
    filterParts.push(
      `[l1][orb2]overlay=x='(W-w)/2+cos(t*0.48)*${Math.round(width * 0.22)}':y='(H-h)/2+sin(t*0.62)*${Math.round(height * 0.18)}'[l2]`
    );

    // Subtle film vignette + clean frame accent bar
    const vfChain: string[] = [
      `vignette=PI/4`,
      `drawbox=x=0:y=0:w=iw:h=3:color=${pal.accent}@0.75:t=fill`,
      `drawbox=x=0:y=ih-6:w='iw*t/${params.durationSec}':h=6:color=${pal.accent2}@0.95:t=fill`,
      `drawtext=${boldOpt}textfile=${brandFile}:fontcolor=${pal.subtext}@0.8:fontsize=${brandSize}:x=36:y=30`,
      `drawtext=${boldOpt}textfile=${titleFile}:fontcolor=${pal.text}:fontsize=${titleSize}:line_spacing=10:x=(w-text_w)/2:y=${Math.round(height * 0.22)}:alpha='min(1,t/0.7)'`,
    ];

    params.scenes.forEach((sc, idx) => {
      const start = Number((idx * segDur).toFixed(2));
      const end = Number(((idx + 1) * segDur).toFixed(2));
      const idxFile = makeTxt(`idx${idx}`, `${idx + 1} / ${params.scenes.length}`);
      const hFile = makeTxt(`h${idx}`, wrapText(sc.heading, 24, 1));
      const cFile = makeTxt(`c${idx}`, wrapText(sc.caption, maxCharsCap, 3));
      const alphaExpr = `if(lt(t,${start}),0,if(lt(t,${end}),min(1,min((t-${start})/0.5,(${end}-t)/0.45)),0))`;
      vfChain.push(
        `drawtext=${boldOpt}textfile=${idxFile}:fontcolor=${pal.accent2}@0.85:fontsize=${brandSize}:x=w-text_w-36:y=30:alpha='${alphaExpr}'`
      );
      vfChain.push(
        `drawtext=${boldOpt}textfile=${hFile}:fontcolor=${pal.accent2}:fontsize=${headSize}:x=(w-text_w)/2:y=${Math.round(height * 0.49)}:alpha='${alphaExpr}'`
      );
      vfChain.push(
        `drawtext=${regOpt}textfile=${cFile}:fontcolor=${pal.subtext}:fontsize=${capSize}:line_spacing=8:x=(w-text_w)/2:y=${Math.round(height * 0.58)}:alpha='${alphaExpr}'`
      );
    });

    const fadeOutStart = Math.max(0.5, params.durationSec - 0.8).toFixed(2);
    vfChain.push(`fade=t=out:st=${fadeOutStart}:d=0.8`);

    const fullFilter = `${filterParts.join(';')};[l2]${vfChain.join(',')}[vout]`;

    const audioExpr = `(${pal.chord})`;

    await runFfmpeg([
      '-y',
      '-filter_complex',
      fullFilter,
      '-f',
      'lavfi',
      '-t',
      String(params.durationSec),
      '-i',
      `aevalsrc=${audioExpr}:s=44100:c=stereo`,
      '-map',
      '[vout]',
      '-map',
      '0:a',
      '-af',
      `afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeOutStart}:d=0.8`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '26',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '96k',
      '-shortest',
      '-movflags',
      '+faststart',
      params.outPath,
    ]);
  } finally {
    try {
      for (const f of cleanupFiles) {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
      fs.rmdirSync(tmpDir);
    } catch {
      // ignore
    }
  }
}

export async function handleGetUveysVideoQuota(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Hesaba daxil olun.' });
    return;
  }
  const store = readQuotaStore();
  const userRec = store.users[caller.uid] || { used: 0, videos: [] };
  const unlimited = isUnlimitedUser(caller.email);
  res.json({
    ok: true,
    used: userRec.used,
    limit: FREE_VIDEO_LIMIT,
    remaining: unlimited ? 999 : Math.max(0, FREE_VIDEO_LIMIT - userRec.used),
    priceAzn: PREMIUM_PRICE_AZN,
    maxDurationSec: MAX_VIDEO_DURATION_SEC,
    isUnlimited: unlimited,
    videos: userRec.videos.slice(0, 12).map((v) => ({
      ...v,
      url: `/api/uveys/video/stream/${v.id}`,
    })),
  });
}

export async function handleGenerateUveysVideo(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Video yaratmaq üçün daxil olun.' });
    return;
  }

  if (activeRenders.has(caller.uid)) {
    res.status(429).json({
      ok: false,
      code: 'BUSY',
      message: 'Əvvəlki video hazırlanır, zəhmət olmasa gözləyin.',
    });
    return;
  }

  const body = (req.body || {}) as {
    prompt?: unknown;
    durationSec?: unknown;
    aspect?: unknown;
    style?: unknown;
  };
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 400) : '';
  if (prompt.length < 3) {
    res.status(400).json({ ok: false, code: 'INVALID_PROMPT', message: 'Video üçün təsvir yazın (min. 3 simvol).' });
    return;
  }
  const rawDur = Number(body.durationSec);
  const durationSec = Math.round(
    Math.min(MAX_VIDEO_DURATION_SEC, Math.max(MIN_VIDEO_DURATION_SEC, Number.isFinite(rawDur) ? rawDur : 15))
  );
  const aspect: '16:9' | '9:16' = body.aspect === '9:16' ? '9:16' : '16:9';
  const styleRaw = typeof body.style === 'string' ? body.style : 'cinema';
  const style: VideoStyleId = (styleRaw in STYLE_PALETTES ? styleRaw : 'cinema') as VideoStyleId;

  const store = readQuotaStore();
  const userRec = store.users[caller.uid] || { used: 0, videos: [] };
  const unlimited = isUnlimitedUser(caller.email);

  if (!unlimited && userRec.used >= FREE_VIDEO_LIMIT) {
    res.status(402).json({
      ok: false,
      code: 'PREMIUM_REQUIRED',
      used: userRec.used,
      limit: FREE_VIDEO_LIMIT,
      priceAzn: PREMIUM_PRICE_AZN,
      message: `10 pulsuz video limitiniz bitdi. Davam etmək üçün UveysAI Premium (${PREMIUM_PRICE_AZN} AZN) aktiv edin.`,
    });
    return;
  }

  activeRenders.add(caller.uid);
  const videoId = `uv_${crypto.randomBytes(12).toString('hex')}`;
  const outPath = path.join(VIDEOS_DIR, `${videoId}.mp4`);

  try {
    ensureDirs();
    const storyboard = await generateStoryboard(prompt, durationSec);
    await renderRealMp4({
      outPath,
      title: storyboard.title,
      scenes: storyboard.scenes,
      durationSec,
      aspect,
      style,
    });
    const stat = fs.statSync(outPath);

    const record: GeneratedVideoRecord = {
      id: videoId,
      uid: caller.uid,
      title: storyboard.title,
      prompt,
      durationSec,
      aspect,
      style,
      scenes: storyboard.scenes,
      createdAtMs: Date.now(),
      fileSizeBytes: stat.size,
    };

    const freshStore = readQuotaStore();
    const freshRec = freshStore.users[caller.uid] || { used: 0, videos: [] };
    freshRec.used += 1;
    freshRec.videos = [record, ...freshRec.videos].slice(0, 20);
    freshStore.users[caller.uid] = freshRec;
    writeQuotaStore(freshStore);

    res.json({
      ok: true,
      video: {
        ...record,
        url: `/api/uveys/video/stream/${record.id}`,
      },
      quota: {
        used: freshRec.used,
        limit: FREE_VIDEO_LIMIT,
        remaining: unlimited ? 999 : Math.max(0, FREE_VIDEO_LIMIT - freshRec.used),
        priceAzn: PREMIUM_PRICE_AZN,
        isUnlimited: unlimited,
      },
    });
  } catch (err) {
    try {
      if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
    } catch {
      // ignore
    }
    res.status(500).json({
      ok: false,
      code: 'RENDER_FAILED',
      message: err instanceof Error ? err.message : 'Video hazırlanmadı.',
    });
  } finally {
    activeRenders.delete(caller.uid);
  }
}

export async function handleStreamUveysVideo(req: Request, res: Response): Promise<void> {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  if (!/^uv_[a-f0-9]{24}$/.test(id)) {
    res.status(400).json({ ok: false, message: 'Yanlış video ID.' });
    return;
  }
  const filePath = path.join(VIDEOS_DIR, `${id}.mp4`);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ ok: false, message: 'Video tapılmadı.' });
    return;
  }
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const wantDownload = req.query.download === '1';

  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (wantDownload) {
    res.setHeader('Content-Disposition', `attachment; filename="uveysai-${id.slice(0, 10)}.mp4"`);
  }

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = Number.parseInt(parts[0] || '0', 10);
    const end = parts[1] ? Number.parseInt(parts[1], 10) : total - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    const clampedEnd = Math.min(end, total - 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${clampedEnd}/${total}`);
    res.setHeader('Content-Length', String(clampedEnd - start + 1));
    fs.createReadStream(filePath, { start, end: clampedEnd }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(total));
  fs.createReadStream(filePath).pipe(res);
}
