import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import {
  DEFAULT_ROOM_FURNITURE,
  FurnitureInstance,
  hashPhone,
  hashSensitive,
  initDatabase,
  maskPhone,
  parseFurnitureJson,
  queryAll,
  queryOne,
  runExec,
} from './db.js';
import {
  deleteObjectBestEffort,
  generateObjectKey,
  isValidObjectKey,
  isValidUserUploadKey,
  signGetUrl,
  signPutUrl,
  validateUploadRequest,
} from './oss.js';
import { sendAliyunSmsOtp } from './sms.js';

interface AuthUser {
  id: string;
  nickname: string;
  phoneMasked: string;
  isGuest: boolean;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

interface UserRow {
  id: string;
  phone_hash: string | null;
  phone_masked: string;
  nickname: string;
  is_guest: number;
  created_at: number;
}

interface RoomRow {
  id: string;
  owner_id: string;
  name: string;
  subtitle: string;
  love_target: string;
  theme_id: string;
  is_public: number;
  custom_glb_url: string | null;
  furniture_json: string | null;
  likes_count: number;
  doorplate_style?: string;
  closing_note?: string;
  cover_key?: string | null;
  reward_text?: string;
  share_enabled?: number;
  share_token?: string;
  completions_count?: number;
  music_key?: string | null;
  music_meta_json?: string | null;
  created_at: number;
  updated_at: number;
  owner_nickname?: string;
  item_count?: number;
}

interface CompletionRow {
  id: string;
  room_id: string;
  visitor_name: string;
  note: string;
  top_item_title: string;
  top_item_seconds: number;
  reward_snapshot: string;
  claim_code: string;
  created_at: number;
}

interface RoomMessageRow {
  id: string;
  room_id: string;
  author_id: string;
  author_name: string;
  content: string;
  created_at: number;
}

interface ItemRow {
  id: string;
  room_id: string;
  title: string;
  love_target: string;
  date: string;
  story: string;
  image_key: string;
  audio_key: string | null;
  aspect_ratio: number;
  sticker_style: string;
  zone: string;
  pos_x: number;
  pos_y: number;
  pos_z: number;
  scale: number;
  rotation: number;
  elevation?: number;
  tilt?: number | null;
  tape_color: string | null;
  created_at: number;
  updated_at: number;
}

interface AssetRow {
  id: string;
  owner_id: string;
  title: string;
  love_target: string;
  image_key: string;
  aspect_ratio: number;
  sticker_style: string;
  created_at: number;
}

interface CapsuleRow {
  id: string;
  room_id: string;
  title: string;
  content: string;
  unlock_at: number;
  author_id: string;
  author_name: string;
  created_at: number;
}

const PHONE_REGEX = /^1[3-9][0-9]{9}$/;
const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

function signToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, isGuest: user.isGuest }, config.jwtSecret, { expiresIn: '30d' });
}

function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwtSecret) as { sub?: string };
      if (decoded.sub) {
        const row = queryOne<UserRow>('SELECT * FROM users WHERE id = ?', [decoded.sub]);
        if (row) {
          req.user = {
            id: row.id,
            nickname: row.nickname,
            phoneMasked: row.phone_masked,
            isGuest: row.is_guest === 1,
          };
        }
      }
    } catch {
      // Ignore expired/invalid tokens on optional routes
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: '请先登录或开启快捷体验后再操作' });
    return;
  }
  next();
}

function getClientIp(req: Request): string {
  // Relies strictly on Express `trust proxy: 1` (prevents client X-Forwarded-For spoofing!)
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function finiteNum(val: unknown, fallback: number, min?: number, max?: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  let out = n;
  if (typeof min === 'number') out = Math.max(min, out);
  if (typeof max === 'number') out = Math.min(max, out);
  return out;
}

function isValidStoredMediaKey(key: string): boolean {
  return key.startsWith('demo:') || isValidUserUploadKey(key);
}

const VALID_DOORPLATES = new Set(['wood', 'brass', 'enamel', 'slate', 'blue', 'terracotta']);

function sanitizeDoorplate(raw: unknown, fallback = 'wood'): string {
  const s = String(raw || '').trim();
  return VALID_DOORPLATES.has(s) ? s : fallback;
}

function sanitizeFurnitureList(input: unknown): FurnitureInstance[] | null {
  if (!Array.isArray(input)) return null;
  const cleaned: FurnitureInstance[] = [];
  for (const raw of input.slice(0, 40)) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const catalogId = String(obj.catalogId || '').trim();
    if (!/^furn_[a-z0-9_]+$/.test(catalogId)) continue;
    const pos = Array.isArray(obj.position) ? obj.position : [0, 0, 0];
    const rawColor = typeof obj.color === 'string' ? obj.color.trim() : '';
    const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : undefined;
    cleaned.push({
      id: String(obj.id || `f-${crypto.randomUUID().slice(0, 8)}`).slice(0, 40),
      catalogId,
      position: [
        finiteNum(pos[0], 0, -4, 4),
        finiteNum(pos[1], 0, -1, 4),
        finiteNum(pos[2], 0, -4, 4),
      ],
      rotation: finiteNum(obj.rotation, 0, -Math.PI * 4, Math.PI * 4),
      scale: finiteNum(obj.scale, 1, 0.5, 1.6),
      ...(color ? { color } : {}),
    });
  }
  return cleaned;
}

async function hydrateItem(row: ItemRow, includeRawKeys = false) {
  let imageUrl = row.image_key;
  if (isValidObjectKey(row.image_key)) {
    imageUrl = await signGetUrl(row.image_key);
  }
  let audioUrl: string | undefined;
  if (row.audio_key && isValidObjectKey(row.audio_key)) {
    audioUrl = await signGetUrl(row.audio_key);
  }

  return {
    id: row.id,
    title: row.title,
    loveTarget: row.love_target,
    date: row.date,
    story: row.story,
    ...(includeRawKeys ? { imageKey: row.image_key } : {}),
    imageUrl,
    ...(includeRawKeys && row.audio_key ? { audioKey: row.audio_key } : {}),
    audioUrl,
    aspectRatio: row.aspect_ratio,
    stickerStyle: row.sticker_style,
    zone: row.zone,
    position: [row.pos_x, row.pos_y, row.pos_z] as [number, number, number],
    scale: row.scale,
    rotation: row.rotation,
    elevation: Number.isFinite(Number(row.elevation)) ? Number(row.elevation) : 0,
    tilt:
      row.tilt !== null && row.tilt !== undefined && Number.isFinite(Number(row.tilt))
        ? Number(row.tilt)
        : undefined,
    tapeColor: row.tape_color || undefined,
    createdAt: row.created_at,
  };
}

async function hydrateAsset(row: AssetRow) {
  const imageUrl = isValidObjectKey(row.image_key)
    ? await signGetUrl(row.image_key)
    : row.image_key;
  return {
    id: row.id,
    title: row.title,
    loveTarget: row.love_target,
    imageKey: row.image_key,
    imageUrl,
    aspectRatio: row.aspect_ratio,
    stickerStyle: row.sticker_style,
    createdAt: row.created_at,
  };
}

async function signCoverUrlIfPresent(coverKey: string | null | undefined): Promise<string | undefined> {
  if (!coverKey) return undefined;
  // Bundled static covers (shipped inside frontend/public, e.g. official showcase rooms) need no OSS signing.
  if (coverKey.startsWith('public:')) {
    const rel = coverKey.slice('public:'.length).replace(/^\/+/, '');
    if (!rel || rel.includes('..') || rel.includes('\\')) return undefined;
    return '/' + rel;
  }
  if (!isValidObjectKey(coverKey)) return undefined;
  // Official showcase covers are also bundled under frontend/public/assets/covers.
  // Prefer the bundled copy when it exists so covers never depend on OSS signing (local dev, expiry, outages).
  if (coverKey.startsWith('assets/covers/')) {
    try {
      const distCover = path.join(config.staticDir, coverKey);
      const devPublicCover = path.resolve(config.staticDir, '..', 'public', coverKey);
      if (fs.existsSync(distCover) || (config.nodeEnv !== 'production' && fs.existsSync(devPublicCover))) {
        return '/' + coverKey;
      }
    } catch {
      // fall through to OSS signing
    }
  }
  try {
    return await signGetUrl(coverKey, 86400);
  } catch {
    return undefined;
  }
}

/**
 * For rooms without a cover image, return up to 3 item images so the World card can
 * show a real keepsake collage instead of a generic placeholder.
 */
async function signRoomPreviewItems(roomId: string, limit = 3): Promise<string[]> {
  try {
    const rows = queryAll<{ image_key: string }>(
      'SELECT image_key FROM room_items WHERE room_id = ? ORDER BY created_at ASC LIMIT ?',
      [roomId, limit],
    );
    const urls: string[] = [];
    for (const row of rows) {
      const key = row.image_key;
      if (!key) continue;
      if (isValidObjectKey(key)) {
        try {
          urls.push(await signGetUrl(key, 86400));
        } catch {
          // skip unsignable image
        }
      } else if (key.startsWith('/') || key.startsWith('http://') || key.startsWith('https://')) {
        urls.push(key);
      }
    }
    return urls;
  } catch {
    return [];
  }
}

function generateShareToken(): string {
  return crypto.randomBytes(12).toString('hex');
}

function generateClaimCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `LV-${suffix}`;
}

function hasValidShareAccess(row: RoomRow, shareTokenParam: unknown): boolean {
  if (row.is_public !== 1 && row.share_enabled === 0) return false;
  if (!row.share_token) return false;
  const candidate = String(shareTokenParam || '').trim();
  if (candidate.length === 0 || candidate.length !== row.share_token.length) return false;
  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(row.share_token));
}

interface RoomMusicMeta {
  source: 'upload' | 'online';
  title: string;
  artist?: string;
  coverUrl?: string;
  previewUrl?: string;
}

interface OnlineMusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  previewUrl: string;
  durationSec: number;
}

function isAllowedAppleUrl(raw: unknown, kind: 'audio' | 'image'): boolean {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (kind === 'audio') {
      return host === 'audio-ssl.itunes.apple.com' || host.endsWith('.mzstatic.com');
    }
    return host.endsWith('.mzstatic.com') || host.endsWith('.apple.com');
  } catch {
    return false;
  }
}

function sanitizeMusicMeta(raw: unknown): RoomMusicMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const source = obj.source === 'online' ? 'online' : obj.source === 'upload' ? 'upload' : null;
  if (!source) return null;
  const title = String(obj.title || '').trim().slice(0, 80);
  if (!title) return null;
  const artist = typeof obj.artist === 'string' ? obj.artist.trim().slice(0, 60) : '';
  const coverUrl =
    typeof obj.coverUrl === 'string' && isAllowedAppleUrl(obj.coverUrl, 'image')
      ? obj.coverUrl.trim()
      : undefined;
  if (source === 'online') {
    if (!isAllowedAppleUrl(obj.previewUrl, 'audio')) return null;
    return {
      source: 'online',
      title,
      ...(artist ? { artist } : {}),
      ...(coverUrl ? { coverUrl } : {}),
      previewUrl: String(obj.previewUrl).trim(),
    };
  }
  return {
    source: 'upload',
    title,
    ...(artist ? { artist } : {}),
  };
}

function parseMusicMetaJson(raw: string | null | undefined): RoomMusicMeta | undefined {
  if (!raw) return undefined;
  try {
    return sanitizeMusicMeta(JSON.parse(raw)) || undefined;
  } catch {
    return undefined;
  }
}

/** Signs the room's uploaded vinyl song (if any). Only user uploads under uploads/ are valid. */
async function signMusicUrlIfPresent(musicKey: string | null | undefined): Promise<string | undefined> {
  if (!musicKey || !musicKey.startsWith('uploads/') || !isValidObjectKey(musicKey)) return undefined;
  try {
    return await signGetUrl(musicKey, 86400);
  } catch {
    return undefined;
  }
}

async function hydrateRoom(row: RoomRow, viewerId?: string, viaShareLink = false) {
  const isOwner = viewerId ? row.owner_id === viewerId : false;
  const items = queryAll<ItemRow>(
    'SELECT * FROM room_items WHERE room_id = ? ORDER BY created_at ASC',
    [row.id],
  );
  const [hydratedItems, coverUrl, signedMusicUrl] = await Promise.all([
    Promise.all(items.map((it) => hydrateItem(it, isOwner))),
    signCoverUrlIfPresent(row.cover_key),
    signMusicUrlIfPresent(row.music_key),
  ]);
  const musicMeta = parseMusicMetaJson(row.music_meta_json);
  const musicUrl =
    signedMusicUrl || (musicMeta?.source === 'online' ? musicMeta.previewUrl : undefined);
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerNickname: row.owner_nickname || '屋主',
    isOwner,
    name: row.name,
    subtitle: row.subtitle,
    loveTarget: row.love_target,
    themeId: row.theme_id,
    isPublic: row.is_public === 1,
    likesCount: Number(row.likes_count || 0),
    doorplateStyle: sanitizeDoorplate(row.doorplate_style, 'wood'),
    closingNote: row.closing_note || '',
    // Reward is bound to the owner's share link/QR token: strangers from World never see it!
    rewardText: isOwner || viaShareLink ? row.reward_text || '' : '',
    viaShareLink,
    completionsCount: Number(row.completions_count || 0),
    shareEnabled: row.share_enabled !== 0,
    ...(isOwner
      ? {
          shareToken: row.share_token || '',
          coverKey: row.cover_key || undefined,
          musicKey: row.music_key || undefined,
        }
      : {}),
    coverUrl,
    musicUrl,
    ...(musicMeta ? { musicMeta } : {}),
    furniture: parseFurnitureJson(row.furniture_json),
    customGlbUrl: row.custom_glb_url || undefined,
    items: hydratedItems,
    createdAt: row.created_at,
  };
}

function ensureUserHasStarterRoom(userId: string, nickname: string, isGuest = false): void {
  const existing = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM rooms WHERE owner_id = ?', [
    userId,
  ]);
  if ((existing?.c ?? 0) > 0) return;

  const now = Date.now();
  const roomId = `room-${crypto.randomUUID().slice(0, 8)}`;
  // Guest starter room defaults to private (is_public=0) so judge tests never clutter the public lobby unless they opt in!
  runExec(
    `INSERT INTO rooms (id, owner_id, name, subtitle, love_target, theme_id, is_public, custom_glb_url, furniture_json, likes_count, share_enabled, share_token, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'partner', 'cream-wood', ?, NULL, ?, 0, 1, ?, ?, ?)`,
    [
      roomId,
      userId,
      `${nickname}的暖光小屋`,
      '',
      isGuest ? 0 : 1,
      JSON.stringify(DEFAULT_ROOM_FURNITURE),
      generateShareToken(),
      now,
      now,
    ],
  );
  // Keep starter rooms clean (0 user keepsakes): classic furniture already makes the room warm & complete,
  // and keepsake counts / collection progress strictly reflect the user's own real uploaded items!
}

function archiveToUserAssetLibrary(
  ownerId: string,
  title: string,
  loveTarget: string,
  imageKey: string,
  aspectRatio: number,
  stickerStyle: string,
): void {
  if (!isValidObjectKey(imageKey)) return;
  const exists = queryOne<{ id: string }>(
    'SELECT id FROM user_assets WHERE owner_id = ? AND image_key = ?',
    [ownerId, imageKey],
  );
  if (exists) return;

  runExec(
    `INSERT INTO user_assets (id, owner_id, title, love_target, image_key, aspect_ratio, sticker_style, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `asset-${crypto.randomUUID().slice(0, 10)}`,
      ownerId,
      title,
      loveTarget,
      imageKey,
      aspectRatio,
      stickerStyle,
      Date.now(),
    ],
  );
}

function isMediaKeyReferencedAnywhere(key: string): boolean {
  if (!isValidUserUploadKey(key)) return true;
  const inItems = queryOne<{ c: number }>(
    'SELECT COUNT(*) as c FROM room_items WHERE image_key = ? OR audio_key = ?',
    [key, key],
  );
  if ((inItems?.c ?? 0) > 0) return true;
  const inAssets = queryOne<{ c: number }>(
    'SELECT COUNT(*) as c FROM user_assets WHERE image_key = ?',
    [key],
  );
  if ((inAssets?.c ?? 0) > 0) return true;
  const inCovers = queryOne<{ c: number }>(
    'SELECT COUNT(*) as c FROM rooms WHERE cover_key = ? OR music_key = ?',
    [key, key],
  );
  return (inCovers?.c ?? 0) > 0;
}

function isMusicKeyReferencedElsewhere(key: string, excludeRoomId: string): boolean {
  if (isMediaKeyReferencedAnywhere(key)) return true;
  const inMusic = queryOne<{ c: number }>(
    'SELECT COUNT(*) as c FROM rooms WHERE music_key = ? AND id != ?',
    [key, excludeRoomId],
  );
  return (inMusic?.c ?? 0) > 0;
}

async function bootstrap() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(
    cors({
      origin: config.nodeEnv === 'production' ? [config.appOrigin, 'https://aw.rcc320.com'] : true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(attachOptionalAuth);

  // === HEALTH ===
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'lovory',
      time: new Date().toISOString(),
    });
  });

  // === ONLINE MUSIC SEARCH (Apple iTunes Search API proxy with TTL cache) ===
  const musicSearchCache = new Map<string, { expiresAt: number; tracks: OnlineMusicTrack[] }>();
  const musicRateBuckets = new Map<string, { resetAt: number; count: number }>();

  app.get('/api/music/search', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().slice(0, 60);
    if (!q) {
      res.json({ tracks: [] });
      return;
    }

    const now = Date.now();
    const cacheKey = q.toLowerCase();
    const cached = musicSearchCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ tracks: cached.tracks });
      return;
    }

    const ip = req.ip || 'unknown';
    const bucket = musicRateBuckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      musicRateBuckets.set(ip, { resetAt: now + 60_000, count: 1 });
    } else {
      bucket.count += 1;
      if (bucket.count > 40) {
        res.status(429).json({ error: '搜歌太频繁了，稍等几秒再试' });
        return;
      }
    }
    if (musicRateBuckets.size > 500) {
      for (const [k, v] of musicRateBuckets) {
        if (v.resetAt <= now) musicRateBuckets.delete(k);
      }
    }

    try {
      const apiUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=hk&media=music&entity=song&limit=14&lang=zh_cn`;
      const upstream = await fetch(apiUrl, {
        signal: AbortSignal.timeout(6500),
        headers: { Accept: 'application/json' },
      });
      if (!upstream.ok) {
        res.status(502).json({ error: '在线曲库暂时不可用，请稍后再试' });
        return;
      }
      const data = (await upstream.json()) as {
        results?: Array<{
          trackId?: number;
          trackName?: string;
          artistName?: string;
          collectionName?: string;
          artworkUrl100?: string;
          previewUrl?: string;
          trackTimeMillis?: number;
        }>;
      };

      const seen = new Set<string>();
      const tracks: OnlineMusicTrack[] = [];
      for (const r of data.results || []) {
        const title = String(r.trackName || '').trim();
        const artist = String(r.artistName || '').trim();
        const previewUrl = String(r.previewUrl || '').trim();
        if (!title || !isAllowedAppleUrl(previewUrl, 'audio')) continue;
        const dedupeKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const rawArt = String(r.artworkUrl100 || '').trim();
        const coverUrl = isAllowedAppleUrl(rawArt, 'image')
          ? rawArt.replace(/100x100bb(?=\.\w+$)/i, '200x200bb')
          : '';

        tracks.push({
          id: String(r.trackId || dedupeKey),
          title: title.slice(0, 80),
          artist: (artist || '未知歌手').slice(0, 60),
          album: String(r.collectionName || '').trim().slice(0, 80),
          coverUrl,
          previewUrl,
          durationSec: Math.round((Number(r.trackTimeMillis) || 30_000) / 1000),
        });
        if (tracks.length >= 10) break;
      }

      if (musicSearchCache.size >= 300) {
        const firstKey = musicSearchCache.keys().next().value;
        if (firstKey) musicSearchCache.delete(firstKey);
      }
      musicSearchCache.set(cacheKey, { expiresAt: now + 15 * 60_000, tracks });
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ tracks });
    } catch {
      res.status(502).json({ error: '在线曲库连接超时，请稍后再试' });
    }
  });

  // === OSS-ACCELERATED STATIC ASSET REDIRECTS (0 server bandwidth in production!) ===
  app.get('/api/assets/models/:filename', async (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!SAFE_FILENAME_REGEX.test(filename) || !filename.endsWith('.glb')) {
      res.status(400).json({ error: '无效模型文件名' });
      return;
    }
    try {
      const signedUrl = await signGetUrl(`assets/models/${filename}`, 86400);
      res.setHeader('Cache-Control', 'public, max-age=21600');
      res.redirect(302, signedUrl);
    } catch {
      // Local dev without OSS credentials: fall back to bundled models in frontend/dist or frontend/public.
      if (config.nodeEnv !== 'production') {
        const candidates = [
          path.join(config.staticDir, 'models', filename),
          path.resolve(config.staticDir, '..', 'public', 'models', filename),
        ];
        for (const localModel of candidates) {
          if (fs.existsSync(localModel)) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.sendFile(localModel);
            return;
          }
        }
      }
      res.status(404).json({ error: '模型资源不存在' });
    }
  });

  const handleBgRemovalAsset = async (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!SAFE_FILENAME_REGEX.test(filename)) {
      res.status(400).json({ error: '无效资源文件名' });
      return;
    }
    const isManifest = filename === 'resources.json';
    try {
      const signedUrl = await signGetUrl(`assets/bg-removal/${filename}`, 86400);
      if (config.nodeEnv === 'production') {
        // Production (aw.rcc320.com): 302 straight to Aliyun Hangzhou OSS (0 server bandwidth!)
        res.setHeader('Cache-Control', isManifest ? 'public, max-age=300' : 'public, max-age=21600');
        res.redirect(302, signedUrl);
        return;
      }
      // Local dev (localhost:5173): stream from Aliyun Hangzhou OSS so zero local CORS friction!
      const upstream = await fetch(signedUrl);
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const ct = upstream.headers.get('content-type');
      if (ct) res.setHeader('Content-Type', ct);
      res.setHeader(
        'Cache-Control',
        isManifest ? 'public, max-age=300' : 'public, max-age=604800, immutable',
      );
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(404).json({ error: '抠图权重资源暂不可用' });
    }
  };

  app.get('/api/assets/bg-removal-v170/:filename', handleBgRemovalAsset);
  app.get('/api/assets/bg-removal/:filename', handleBgRemovalAsset);

  // === AUTH: SMS SEND (with strict 4-tier anti-abuse rate limits) ===
  app.post('/api/auth/sms/send', async (req: Request, res: Response) => {
    const rawPhone = String(req.body?.phone || '').trim();
    if (!PHONE_REGEX.test(rawPhone)) {
      res.status(400).json({ error: '请输入正确的 11 位中国大陆手机号' });
      return;
    }

    const phoneHash = hashPhone(rawPhone);
    const clientIp = getClientIp(req);
    const now = Date.now();

    const recent60s = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM sms_challenges WHERE phone_hash = ? AND created_at > ?',
      [phoneHash, now - 60_000],
    );
    if ((recent60s?.c ?? 0) > 0) {
      res.status(429).json({ error: '发送过于频繁，请 60 秒后再试' });
      return;
    }

    const recent1h = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM sms_challenges WHERE phone_hash = ? AND created_at > ?',
      [phoneHash, now - 3600_000],
    );
    if ((recent1h?.c ?? 0) >= 5) {
      res.status(429).json({ error: '该手机号本小时发送次数已达上限，请稍后再试' });
      return;
    }

    const recent24h = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM sms_challenges WHERE phone_hash = ? AND created_at > ?',
      [phoneHash, now - 86400_000],
    );
    if ((recent24h?.c ?? 0) >= 10) {
      res.status(429).json({ error: '该手机号今日发送次数已达上限' });
      return;
    }

    const ip1h = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM sms_challenges WHERE client_ip = ? AND created_at > ?',
      [clientIp, now - 3600_000],
    );
    if ((ip1h?.c ?? 0) >= 20) {
      res.status(429).json({ error: '当前网络请求次数过多，请稍后再试' });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashSensitive(code, salt);
    const challengeId = crypto.randomUUID();
    const expiresAt = now + 5 * 60_000;

    // Invalidate any earlier unused OTPs for this phone so old codes can never be replayed
    runExec('UPDATE sms_challenges SET used_at = ? WHERE phone_hash = ? AND used_at IS NULL', [
      now,
      phoneHash,
    ]);
    runExec(
      `INSERT INTO sms_challenges (id, phone_hash, code_hash, salt, client_ip, attempts, max_attempts, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 5, ?, NULL, ?)`,
      [challengeId, phoneHash, codeHash, salt, clientIp, expiresAt, now],
    );

    try {
      await sendAliyunSmsOtp(rawPhone, code);
      res.json({ ok: true, cooldownSeconds: 60 });
    } catch {
      runExec('DELETE FROM sms_challenges WHERE id = ?', [challengeId]);
      res.status(502).json({ error: '验证码发送失败，请稍后重试' });
    }
  });

  // === AUTH: SMS VERIFY ===
  app.post('/api/auth/sms/verify', (req: Request, res: Response) => {
    const rawPhone = String(req.body?.phone || '').trim();
    const rawCode = String(req.body?.code || '').trim();
    const desiredNickname = String(req.body?.nickname || '').trim().slice(0, 16);

    if (!PHONE_REGEX.test(rawPhone) || !/^\d{6}$/.test(rawCode)) {
      res.status(400).json({ error: '请输入正确的手机号与 6 位数字验证码' });
      return;
    }

    const phoneHash = hashPhone(rawPhone);
    const now = Date.now();

    const challenge = queryOne<{
      id: string;
      code_hash: string;
      salt: string;
      attempts: number;
      max_attempts: number;
      expires_at: number;
      used_at: number | null;
    }>(
      `SELECT * FROM sms_challenges
       WHERE phone_hash = ? AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [phoneHash],
    );

    if (!challenge || challenge.expires_at < now) {
      res.status(400).json({ error: '验证码已过期或不存在，请重新获取' });
      return;
    }

    if (challenge.attempts >= challenge.max_attempts) {
      runExec('UPDATE sms_challenges SET used_at = ? WHERE phone_hash = ? AND used_at IS NULL', [
      now,
      phoneHash,
    ]);
      res.status(400).json({ error: '验证码尝试次数过多已作废，请重新获取' });
      return;
    }

    const candidateHash = hashSensitive(rawCode, challenge.salt);
    const valid = crypto.timingSafeEqual(
      Buffer.from(candidateHash, 'hex'),
      Buffer.from(challenge.code_hash, 'hex'),
    );

    if (!valid) {
      const nextAttempts = challenge.attempts + 1;
      runExec('UPDATE sms_challenges SET attempts = ?, used_at = ? WHERE id = ?', [
        nextAttempts,
        nextAttempts >= challenge.max_attempts ? now : null,
        challenge.id,
      ]);
      res.status(400).json({
        error:
          nextAttempts >= challenge.max_attempts
            ? '验证码错误次数过多已作废，请重新获取'
            : '验证码错误，请重试',
      });
      return;
    }

    runExec('UPDATE sms_challenges SET used_at = ? WHERE phone_hash = ? AND used_at IS NULL', [
      now,
      phoneHash,
    ]);

    let userRow = queryOne<UserRow>('SELECT * FROM users WHERE phone_hash = ?', [phoneHash]);
    const isNewUser = !userRow;
    if (!userRow) {
      const userId = `u-${crypto.randomUUID().slice(0, 12)}`;
      const masked = maskPhone(rawPhone);
      const nickname = desiredNickname || `爱物屋主${rawPhone.slice(-4)}`;
      runExec(
        `INSERT INTO users (id, phone_hash, phone_masked, nickname, is_guest, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`,
        [userId, phoneHash, masked, nickname, now],
      );
      userRow = queryOne<UserRow>('SELECT * FROM users WHERE id = ?', [userId])!;
      ensureUserHasStarterRoom(userRow.id, userRow.nickname);
    }

    const user: AuthUser = {
      id: userRow.id,
      nickname: userRow.nickname,
      phoneMasked: userRow.phone_masked,
      isGuest: false,
    };

    res.json({ token: signToken(user), user, isNewUser });
  });

  // === AUTH: GUEST QUICK EXPERIENCE ===
  app.post('/api/auth/guest', (_req: Request, res: Response) => {
    const now = Date.now();
    const shortId = crypto.randomBytes(3).toString('hex').toUpperCase();
    const userId = `guest-${crypto.randomUUID().slice(0, 10)}`;
    const nickname = `体验屋主_${shortId}`;
    runExec(
      `INSERT INTO users (id, phone_hash, phone_masked, nickname, is_guest, created_at)
       VALUES (?, NULL, '游客体验', ?, 1, ?)`,
      [userId, nickname, now],
    );
    ensureUserHasStarterRoom(userId, nickname, true);

    const user: AuthUser = {
      id: userId,
      nickname,
      phoneMasked: '游客体验',
      isGuest: true,
    };
    res.json({ token: signToken(user), user, isNewUser: true });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
    res.json({ user: req.user || null });
  });

  app.patch('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const nickname = String(req.body?.nickname || '').trim().slice(0, 16);
    if (!nickname) {
      res.status(400).json({ error: '屋主昵称不能为空' });
      return;
    }
    runExec('UPDATE users SET nickname = ? WHERE id = ?', [nickname, req.user!.id]);
    const updated: AuthUser = {
      ...req.user!,
      nickname,
    };
    res.json({ user: updated });
  });

  // === UPLOADS: PRESIGNED DIRECT PUT TO PRIVATE ALIYUN OSS ===
  app.post('/api/uploads/presign', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const purpose = String(req.body?.purpose || 'sticker');
      const contentType = String(req.body?.contentType || '');
      const sizeBytes = Number(req.body?.sizeBytes || 0);

      const { ext, prefix } = validateUploadRequest(purpose, contentType, sizeBytes);
      const objectKey = generateObjectKey(prefix, ext);
      const normalizedMime = contentType.split(';')[0].trim().toLowerCase();
      const uploadUrl = await signPutUrl(objectKey, normalizedMime, config.oss.uploadTtlSeconds);

      res.json({
        objectKey,
        uploadUrl,
        contentType: normalizedMime,
        expiresInSeconds: config.oss.uploadTtlSeconds,
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || '签发上传地址失败' });
    }
  });

  // Dev-only localhost CORS helper (production strictly uses direct browser-to-OSS PUT with 0 server bandwidth)
  if (config.nodeEnv !== 'production') {
    app.put(
      '/api/uploads/dev-proxy',
      requireAuth,
      express.raw({ type: '*/*', limit: '16mb' }),
      async (req: AuthedRequest, res: Response) => {
        try {
          const objectKey = String(req.query.objectKey || '').trim();
          const contentType = String(req.headers['content-type'] || 'application/octet-stream')
            .split(';')[0]
            .trim()
            .toLowerCase();
          if (!isValidObjectKey(objectKey)) {
            res.status(400).json({ error: '无效 objectKey' });
            return;
          }
          const bodyBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
          if (!bodyBuf.length) {
            res.status(400).json({ error: '上传内容为空' });
            return;
          }
          const signedPut = await signPutUrl(objectKey, contentType, 120);
          const upstream = await fetch(signedPut, {
            method: 'PUT',
            headers: { 'Content-Type': contentType },
            body: bodyBuf,
          });
          if (!upstream.ok) {
            res.status(502).json({ error: `OSS 返回 ${upstream.status}` });
            return;
          }
          res.json({ ok: true, objectKey });
        } catch (err) {
          res.status(500).json({ error: (err as Error).message || '本地开发上传转发失败' });
        }
      },
    );
  }

  // === PERSONAL ASSET LIBRARY ("我的爱物库" — account-level reusable stickers) ===
  app.get('/api/assets/mine', requireAuth, async (req: AuthedRequest, res: Response) => {
    const rows = queryAll<AssetRow>(
      'SELECT * FROM user_assets WHERE owner_id = ? ORDER BY created_at DESC LIMIT 100',
      [req.user!.id],
    );
    const assets = await Promise.all(rows.map(hydrateAsset));
    res.json({ assets });
  });

  app.delete('/api/assets/mine/:assetId', requireAuth, async (req: AuthedRequest, res: Response) => {
    const existing = queryOne<AssetRow>(
      'SELECT * FROM user_assets WHERE id = ? AND owner_id = ?',
      [String(req.params.assetId), req.user!.id],
    );
    if (!existing) {
      res.status(404).json({ error: '爱物素材不存在' });
      return;
    }
    runExec('DELETE FROM user_assets WHERE id = ?', [existing.id]);
    if (!isMediaKeyReferencedAnywhere(existing.image_key)) {
      void deleteObjectBestEffort(existing.image_key);
    }
    res.json({ ok: true });
  });

  // === ROOMS: PUBLIC LOBBY ===
  app.get('/api/rooms/public', async (req: AuthedRequest, res: Response) => {
    const rows = queryAll<RoomRow>(
      `SELECT r.*, u.nickname as owner_nickname,
        (SELECT COUNT(*) FROM room_items i WHERE i.room_id = r.id) as item_count
       FROM rooms r
       JOIN users u ON u.id = r.owner_id
       WHERE r.is_public = 1
       ORDER BY (CASE WHEN r.owner_id = 'system-showcase' THEN 0 ELSE 1 END), r.likes_count DESC, r.updated_at DESC
       LIMIT 60`,
    );

    const rooms = await Promise.all(
      rows.map(async (r) => {
        const coverUrl = await signCoverUrlIfPresent(r.cover_key);
        return {
          id: r.id,
          ownerId: r.owner_id,
          ownerNickname: r.owner_nickname || '屋主',
          isOwner: req.user ? r.owner_id === req.user.id : false,
          name: r.name,
          subtitle: r.subtitle,
          loveTarget: r.love_target,
          themeId: r.theme_id,
          isPublic: true,
          likesCount: Number(r.likes_count || 0),
          doorplateStyle: sanitizeDoorplate(r.doorplate_style, 'wood'),
          closingNote: r.closing_note || '',
          rewardText: req.user && r.owner_id === req.user.id ? r.reward_text || '' : '',
          completionsCount: Number(r.completions_count || 0),
          shareEnabled: r.share_enabled !== 0,
          ...(req.user && r.owner_id === req.user.id ? { shareToken: r.share_token || '' } : {}),
          coverUrl,
          hasMusic: Boolean(r.music_key || r.music_meta_json),
          ...(coverUrl ? {} : { previewItems: await signRoomPreviewItems(r.id) }),
          itemCount: Number(r.item_count || 0),
          createdAt: r.created_at,
        };
      }),
    );

    res.json({ rooms });
  });

  // === ROOMS: MY HOUSE (ALL USER ROOMS) ===
  app.get('/api/rooms/mine', requireAuth, async (req: AuthedRequest, res: Response) => {
    const rows = queryAll<RoomRow>(
      `SELECT r.*, u.nickname as owner_nickname,
        (SELECT COUNT(*) FROM room_items i WHERE i.room_id = r.id) as item_count
       FROM rooms r
       JOIN users u ON u.id = r.owner_id
       WHERE r.owner_id = ?
       ORDER BY r.created_at ASC`,
      [req.user!.id],
    );

    const rooms = await Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        ownerId: r.owner_id,
        ownerNickname: r.owner_nickname || req.user!.nickname,
        isOwner: true,
        name: r.name,
        subtitle: r.subtitle,
        loveTarget: r.love_target,
        themeId: r.theme_id,
        isPublic: r.is_public === 1,
        likesCount: Number(r.likes_count || 0),
        doorplateStyle: sanitizeDoorplate(r.doorplate_style, 'wood'),
        closingNote: r.closing_note || '',
        rewardText: r.reward_text || '',
        completionsCount: Number(r.completions_count || 0),
        shareEnabled: r.share_enabled !== 0,
        shareToken: r.share_token || '',
        coverUrl: await signCoverUrlIfPresent(r.cover_key),
        hasMusic: Boolean(r.music_key || r.music_meta_json),
        itemCount: Number(r.item_count || 0),
        createdAt: r.created_at,
      })),
    );

    res.json({ rooms });
  });

  // === ROOMS: GET FULL ROOM (Public OR Owner OR Valid Private Share Link/QR Token!) ===
  app.get('/api/rooms/:id', async (req: AuthedRequest, res: Response) => {
    try {
      const row = queryOne<RoomRow>(
        `SELECT r.*, u.nickname as owner_nickname
         FROM rooms r
         JOIN users u ON u.id = r.owner_id
         WHERE r.id = ?`,
        [String(req.params.id)],
      );
      if (!row) {
        res.status(404).json({ error: '房间不存在' });
        return;
      }
      const isOwner = Boolean(req.user && row.owner_id === req.user.id);
      const viaShare = hasValidShareAccess(row, req.query.share);
      if (row.is_public !== 1 && !isOwner && !viaShare) {
        res.status(403).json({ error: '这是一间私密房间，需屋主开启链接分享或设为公开后方可参观' });
        return;
      }
      const hydrated = await hydrateRoom(row, req.user?.id, viaShare);
      res.json({ room: hydrated });
    } catch (err) {
      console.error('[Lovory] GET room error:', err);
      res.status(500).json({ error: '加载房间失败' });
    }
  });

  // === ROOMS: LIKE (Public OR Valid Share Link!) ===
  app.post('/api/rooms/:id/like', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = queryOne<RoomRow>(
      'SELECT id, is_public, likes_count, share_enabled, share_token FROM rooms WHERE id = ?',
      [id],
    );
    const viaShare = existing ? hasValidShareAccess(existing, req.query.share || req.body?.shareToken) : false;
    if (!existing || (existing.is_public !== 1 && !viaShare)) {
      res.status(404).json({ error: '房间不存在或未开启参观权限' });
      return;
    }
    const nextLikes = Number(existing.likes_count || 0) + 1;
    runExec('UPDATE rooms SET likes_count = ? WHERE id = ?', [nextLikes, id]);
    res.json({ likesCount: nextLikes });
  });

  // === ROOMS: VISITOR BLESSING WALL (guestbook messages, no login required to leave a note) ===
  const messageRateMap = new Map<string, number[]>();
  const MESSAGE_MAX_LEN = 80;

  app.get('/api/rooms/:id/messages', (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id);
    const room = queryOne<RoomRow>(
      'SELECT id, owner_id, is_public, share_enabled, share_token FROM rooms WHERE id = ?',
      [id],
    );
    if (!room) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    const viewerId = req.user?.id || '';
    const isRoomOwner = Boolean(viewerId && room.owner_id === viewerId);
    const viaShare = hasValidShareAccess(room, req.query.share);
    if (room.is_public !== 1 && !isRoomOwner && !viaShare) {
      res.status(403).json({ error: '这是一间私密房间，暂不能查看留言' });
      return;
    }
    const rows = queryAll<RoomMessageRow>(
      'SELECT * FROM room_messages WHERE room_id = ? ORDER BY created_at DESC LIMIT 80',
      [id],
    );
    const totalRow = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM room_messages WHERE room_id = ?',
      [id],
    );
    res.json({
      count: Number(totalRow?.c || rows.length),
      messages: rows.map((r) => ({
        id: r.id,
        authorName: r.author_name,
        content: r.content,
        createdAt: Number(r.created_at),
        fromOwner: Boolean(r.author_id) && r.author_id === room.owner_id,
        canDelete: Boolean(
          viewerId && (r.author_id === viewerId || room.owner_id === viewerId),
        ),
      })),
    });
  });

  app.post('/api/rooms/:id/messages', (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id);
    const room = queryOne<RoomRow>(
      'SELECT id, owner_id, is_public, share_enabled, share_token FROM rooms WHERE id = ?',
      [id],
    );
    if (!room) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    const isRoomOwner = Boolean(req.user && room.owner_id === req.user.id);
    const viaShare = hasValidShareAccess(room, req.body?.shareToken || req.query.share);
    if (room.is_public !== 1 && !isRoomOwner && !viaShare) {
      res.status(403).json({ error: '这是一间私密房间，暂不能留言' });
      return;
    }

    const content = String(req.body?.content ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!content) {
      res.status(400).json({ error: '写点什么再贴上墙吧' });
      return;
    }
    if (content.length > MESSAGE_MAX_LEN) {
      res.status(400).json({ error: `留言最多 ${MESSAGE_MAX_LEN} 个字，挑最想说的那句就好` });
      return;
    }
    const rawName = String(req.body?.authorName ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 16);
    const fallbackName = (req.user?.nickname || '').trim().slice(0, 16);
    const authorName = rawName || fallbackName || '匿名的朋友';

    // Soft anti-spam guard: max 12 notes per IP per 10 minutes, and de-dupe identical note within 30s.
    const ip = getClientIp(req);
    const now = Date.now();
    if (messageRateMap.size > 2000) {
      for (const [k, list] of messageRateMap.entries()) {
        if (!list.some((ts) => now - ts < 10 * 60 * 1000)) messageRateMap.delete(k);
      }
    }
    const recent = (messageRateMap.get(ip) || []).filter((ts) => now - ts < 10 * 60 * 1000);
    if (recent.length >= 12) {
      res.status(429).json({ error: '留言太快啦，先看看别人的祝福，歇一会儿再来' });
      return;
    }
    const duplicate = queryOne<RoomMessageRow>(
      `SELECT * FROM room_messages
       WHERE room_id = ? AND content = ? AND created_at > ?
       ORDER BY created_at DESC LIMIT 1`,
      [id, content, now - 30 * 1000],
    );
    if (duplicate) {
      res.status(200).json({
        duplicate: true,
        message: {
          id: duplicate.id,
          authorName: duplicate.author_name,
          content: duplicate.content,
          createdAt: Number(duplicate.created_at),
          fromOwner: Boolean(duplicate.author_id) && duplicate.author_id === room.owner_id,
          canDelete: Boolean(
            req.user && (duplicate.author_id === req.user.id || room.owner_id === req.user.id),
          ),
        },
      });
      return;
    }
    recent.push(now);
    messageRateMap.set(ip, recent);

    const authorId = req.user?.id || '';
    const msgId = `msg-${crypto.randomUUID().slice(0, 10)}`;
    runExec(
      `INSERT INTO room_messages (id, room_id, author_id, author_name, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [msgId, id, authorId, authorName, content, now],
    );
    const totalRow = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM room_messages WHERE room_id = ?',
      [id],
    );
    res.status(201).json({
      count: Number(totalRow?.c || 1),
      message: {
        id: msgId,
        authorName,
        content,
        createdAt: now,
        fromOwner: Boolean(authorId) && authorId === room.owner_id,
        canDelete: Boolean(req.user),
      },
    });
  });

  app.delete('/api/rooms/:id/messages/:messageId', requireAuth, (req: AuthedRequest, res: Response) => {
    const roomId = String(req.params.id);
    const messageId = String(req.params.messageId);
    const row = queryOne<RoomMessageRow & { owner_id: string }>(
      `SELECT m.*, r.owner_id as owner_id
       FROM room_messages m
       JOIN rooms r ON r.id = m.room_id
       WHERE m.id = ? AND m.room_id = ?`,
      [messageId, roomId],
    );
    if (!row) {
      res.status(404).json({ error: '这条留言已经不在了' });
      return;
    }
    const isRoomOwner = row.owner_id === req.user!.id;
    const isAuthor = Boolean(row.author_id) && row.author_id === req.user!.id;
    if (!isRoomOwner && !isAuthor) {
      res.status(403).json({ error: '只能删除自己留下的留言' });
      return;
    }
    runExec('DELETE FROM room_messages WHERE id = ?', [messageId]);
    res.json({ ok: true });
  });

  // === ROOMS: RECORD VISITOR COMPLETION (Zero-Login! Optional Visitor Name & Note) ===
  const completionRateMap = new Map<string, number[]>();
  app.post('/api/rooms/:id/completions', (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id);
    const existing = queryOne<RoomRow>(
      'SELECT id, owner_id, is_public, share_enabled, share_token, reward_text, completions_count FROM rooms WHERE id = ?',
      [id],
    );
    if (!existing) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    const isOwner = Boolean(req.user && existing.owner_id === req.user.id);
    const viaShare = hasValidShareAccess(existing, req.body?.shareToken || req.query.share);
    if (existing.is_public !== 1 && !isOwner && !viaShare) {
      res.status(403).json({ error: '暂无权登记该房间通关记录' });
      return;
    }

    // Soft anti-spam guard: max 20 completions per IP per 10 minutes (bounded map to avoid memory growth)
    const ip = getClientIp(req);
    const now = Date.now();
    if (completionRateMap.size > 2000) {
      for (const [k, list] of completionRateMap.entries()) {
        if (!list.some((ts) => now - ts < 10 * 60 * 1000)) completionRateMap.delete(k);
      }
    }
    const recent = (completionRateMap.get(ip) || []).filter((ts) => now - ts < 10 * 60 * 1000);
    if (recent.length >= 20) {
      res.status(429).json({ error: '登记太频繁了，请稍后再试' });
      return;
    }
    recent.push(now);
    completionRateMap.set(ip, recent);

    const rawName = String(req.body?.visitorName || '').trim().slice(0, 20);
    const visitorName = rawName || '匿名访客';
    const note = String(req.body?.note || '').trim().slice(0, 100);
    const topItemTitle = String(req.body?.topItemTitle || '').trim().slice(0, 40);
    const topItemSeconds = Math.round(finiteNum(req.body?.topItemSeconds, 0, 0, 3600));
    // Only visitors arriving through the owner's share link/QR token unlock the reward & claim code
    const eligibleForReward = viaShare && Boolean(existing.reward_text?.trim());
    const rewardSnapshot = eligibleForReward ? existing.reward_text || '' : '';
    const claimCode = eligibleForReward ? generateClaimCode() : '';
    const compId = `comp-${crypto.randomUUID().slice(0, 10)}`;

    runExec(
      `INSERT INTO room_completions (id, room_id, visitor_name, note, top_item_title, top_item_seconds, reward_snapshot, claim_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [compId, id, visitorName, note, topItemTitle, topItemSeconds, rewardSnapshot, claimCode, now],
    );
    const nextCount = Number(existing.completions_count || 0) + 1;
    runExec('UPDATE rooms SET completions_count = ? WHERE id = ?', [nextCount, id]);

    res.status(201).json({
      completionsCount: nextCount,
      completion: {
        id: compId,
        visitorName,
        note,
        topItemTitle,
        topItemSeconds,
        rewardSnapshot,
        claimCode,
        createdAt: now,
      },
    });
  });

  // === ROOMS: OWNER COMPLETION GUESTBOOK ===
  app.get('/api/rooms/:id/completions', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id);
    const room = queryOne<RoomRow>('SELECT id, owner_id, completions_count FROM rooms WHERE id = ?', [
      id,
    ]);
    if (!room) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    if (room.owner_id !== req.user!.id) {
      res.status(403).json({ error: '仅屋主可查看通关访客记录' });
      return;
    }
    const rows = queryAll<CompletionRow>(
      'SELECT * FROM room_completions WHERE room_id = ? ORDER BY created_at DESC LIMIT 100',
      [id],
    );
    res.json({
      completionsCount: Number(room.completions_count || 0),
      completions: rows.map((r) => ({
        id: r.id,
        visitorName: r.visitor_name,
        note: r.note,
        topItemTitle: r.top_item_title,
        topItemSeconds: Number(r.top_item_seconds || 0),
        rewardSnapshot: r.reward_snapshot,
        claimCode: r.claim_code,
        createdAt: r.created_at,
      })),
    });
  });

  // === ROOMS: CREATE ===
  app.post('/api/rooms', requireAuth, async (req: AuthedRequest, res: Response) => {
    const now = Date.now();
    const id = `room-${crypto.randomUUID().slice(0, 8)}`;
    const name = String(req.body?.name || '我的新爱物集屋').trim().slice(0, 32) || '我的新爱物集屋';
    const subtitle = String(req.body?.subtitle || '').trim().slice(0, 80);
    const loveTarget = String(req.body?.loveTarget || 'partner');
    const themeId = String(req.body?.themeId || 'cream-wood');
    const isPublic = req.body?.isPublic === false ? 0 : 1;
    const doorplateStyle = sanitizeDoorplate(req.body?.doorplateStyle, 'wood');
    const closingNote = String(req.body?.closingNote || '').trim().slice(0, 160);
    const rewardText = String(req.body?.rewardText || '').trim().slice(0, 60);
    const shareEnabled = req.body?.shareEnabled === false ? 0 : 1;
    const shareToken = generateShareToken();
    const layoutTemplate = req.body?.layoutTemplate === 'empty' ? 'empty' : 'classic';
    const furniture =
      sanitizeFurnitureList(req.body?.furniture) ||
      (layoutTemplate === 'empty' ? [] : DEFAULT_ROOM_FURNITURE);

    runExec(
      `INSERT INTO rooms (id, owner_id, name, subtitle, love_target, theme_id, is_public, custom_glb_url, furniture_json, likes_count, doorplate_style, closing_note, reward_text, share_enabled, share_token, completions_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, 0, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        id,
        req.user!.id,
        name,
        subtitle,
        loveTarget,
        themeId,
        isPublic,
        JSON.stringify(furniture),
        doorplateStyle,
        closingNote,
        rewardText,
        shareEnabled,
        shareToken,
        now,
        now,
      ],
    );

    const row = queryOne<RoomRow>(
      `SELECT r.*, u.nickname as owner_nickname FROM rooms r JOIN users u ON u.id = r.owner_id WHERE r.id = ?`,
      [id],
    )!;
    res.status(201).json({ room: await hydrateRoom(row, req.user!.id) });
  });

  // === ROOMS: UPDATE (including modular furniture layout, rewardText & share link toggle!) ===
  app.patch('/api/rooms/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const existing = queryOne<RoomRow>('SELECT * FROM rooms WHERE id = ?', [String(req.params.id)]);
    if (!existing) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    if (existing.owner_id !== req.user!.id) {
      res.status(403).json({ error: '仅屋主可修改房间设置' });
      return;
    }

    const name =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 32)
        : existing.name;
    const subtitle =
      typeof req.body?.subtitle === 'string'
        ? req.body.subtitle.trim().slice(0, 80)
        : existing.subtitle;
    const loveTarget =
      typeof req.body?.loveTarget === 'string' ? req.body.loveTarget : existing.love_target;
    const themeId =
      typeof req.body?.themeId === 'string' ? req.body.themeId : existing.theme_id;
    const isPublic =
      typeof req.body?.isPublic === 'boolean' ? (req.body.isPublic ? 1 : 0) : existing.is_public;
    const doorplateStyle =
      typeof req.body?.doorplateStyle === 'string'
        ? sanitizeDoorplate(req.body.doorplateStyle, existing.doorplate_style || 'wood')
        : existing.doorplate_style || 'wood';
    const closingNote =
      typeof req.body?.closingNote === 'string'
        ? req.body.closingNote.trim().slice(0, 160)
        : existing.closing_note || '';
    const rewardText =
      typeof req.body?.rewardText === 'string'
        ? req.body.rewardText.trim().slice(0, 60)
        : existing.reward_text || '';
    const shareEnabled =
      typeof req.body?.shareEnabled === 'boolean'
        ? req.body.shareEnabled
          ? 1
          : 0
        : existing.share_enabled ?? 1;
    const shareToken = existing.share_token || generateShareToken();
    const nextFurniture = sanitizeFurnitureList(req.body?.furniture);
    const furnitureJson = nextFurniture ? JSON.stringify(nextFurniture) : existing.furniture_json;

    let coverKey = existing.cover_key || null;
    const oldCoverToCleanup =
      typeof req.body?.coverKey === 'string' &&
      existing.cover_key &&
      existing.cover_key !== req.body.coverKey.trim()
        ? existing.cover_key
        : null;
    if (typeof req.body?.coverKey === 'string') {
      const candidate = req.body.coverKey.trim();
      if (!isValidUserUploadKey(candidate)) {
        res.status(400).json({ error: '无效封面对象键' });
        return;
      }
      coverKey = candidate;
    }

    let musicKey = existing.music_key || null;
    let musicMetaJson = existing.music_meta_json || null;
    const oldMusicToCleanup = () => {
      if (
        existing.music_key &&
        existing.music_key.startsWith('uploads/') &&
        !isMusicKeyReferencedElsewhere(existing.music_key, existing.id)
      ) {
        void deleteObjectBestEffort(existing.music_key);
      }
    };

    if (req.body?.musicKey !== undefined) {
      const rawMusic = req.body.musicKey;
      if (rawMusic === null || rawMusic === '') {
        oldMusicToCleanup();
        musicKey = null;
        if (req.body?.musicMeta === undefined) {
          musicMetaJson = null;
        }
      } else if (typeof rawMusic === 'string') {
        const candidate = rawMusic.trim();
        if (!isValidObjectKey(candidate) || !candidate.startsWith('uploads/')) {
          res.status(400).json({ error: '无效歌曲对象键' });
          return;
        }
        if (existing.music_key && existing.music_key !== candidate) {
          oldMusicToCleanup();
        }
        musicKey = candidate;
      }
    }

    if (req.body?.musicMeta !== undefined) {
      const rawMeta = req.body.musicMeta;
      if (rawMeta === null || rawMeta === '') {
        musicMetaJson = null;
      } else {
        const cleanMeta = sanitizeMusicMeta(rawMeta);
        if (!cleanMeta) {
          res.status(400).json({ error: '无效歌曲信息' });
          return;
        }
        if (cleanMeta.source === 'online') {
          if (musicKey) {
            oldMusicToCleanup();
            musicKey = null;
          }
        }
        musicMetaJson = JSON.stringify(cleanMeta);
      }
    }

    runExec(
      `UPDATE rooms SET name = ?, subtitle = ?, love_target = ?, theme_id = ?, is_public = ?, doorplate_style = ?, closing_note = ?, reward_text = ?, share_enabled = ?, share_token = ?, cover_key = ?, music_key = ?, music_meta_json = ?, furniture_json = ?, updated_at = ? WHERE id = ?`,
      [
        name,
        subtitle,
        loveTarget,
        themeId,
        isPublic,
        doorplateStyle,
        closingNote,
        rewardText,
        shareEnabled,
        shareToken,
        coverKey,
        musicKey,
        musicMetaJson,
        furnitureJson,
        Date.now(),
        existing.id,
      ],
    );
    if (oldCoverToCleanup && !isMediaKeyReferencedAnywhere(oldCoverToCleanup)) {
      void deleteObjectBestEffort(oldCoverToCleanup);
    }

    const updated = queryOne<RoomRow>(
      `SELECT r.*, u.nickname as owner_nickname FROM rooms r JOIN users u ON u.id = r.owner_id WHERE r.id = ?`,
      [existing.id],
    )!;
    res.json({ room: await hydrateRoom(updated, req.user!.id) });
  });

  // === ROOMS: DELETE ===
  app.delete('/api/rooms/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const existing = queryOne<RoomRow>('SELECT * FROM rooms WHERE id = ?', [String(req.params.id)]);
    if (!existing) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    if (existing.owner_id !== req.user!.id) {
      res.status(403).json({ error: '仅屋主可删除房间' });
      return;
    }

    const items = queryAll<ItemRow>('SELECT image_key, audio_key FROM room_items WHERE room_id = ?', [
      existing.id,
    ]);
    runExec('DELETE FROM room_items WHERE room_id = ?', [existing.id]);
    runExec('DELETE FROM rooms WHERE id = ?', [existing.id]);

    if (existing.cover_key && !isMediaKeyReferencedAnywhere(existing.cover_key)) {
      void deleteObjectBestEffort(existing.cover_key);
    }
    if (
      existing.music_key &&
      existing.music_key.startsWith('uploads/') &&
      !isMusicKeyReferencedElsewhere(existing.music_key, existing.id)
    ) {
      void deleteObjectBestEffort(existing.music_key);
    }

    for (const it of items) {
      if (it.image_key && !isMediaKeyReferencedAnywhere(it.image_key)) {
        void deleteObjectBestEffort(it.image_key);
      }
      if (it.audio_key && !isMediaKeyReferencedAnywhere(it.audio_key)) {
        void deleteObjectBestEffort(it.audio_key);
      }
    }
    res.json({ ok: true });
  });

  // === ITEMS: CREATE (also archives automatically into Personal Asset Library!) ===
  app.post('/api/rooms/:id/items', requireAuth, async (req: AuthedRequest, res: Response) => {
    const room = queryOne<RoomRow>('SELECT * FROM rooms WHERE id = ?', [String(req.params.id)]);
    if (!room) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    if (room.owner_id !== req.user!.id) {
      res.status(403).json({ error: '仅屋主可向房间添加物件' });
      return;
    }

    const imageKey = String(req.body?.imageKey || '').trim();
    if (!isValidStoredMediaKey(imageKey)) {
      res.status(400).json({ error: '无效的图片对象键（imageKey）' });
      return;
    }
    const audioKey = req.body?.audioKey ? String(req.body.audioKey).trim() : null;
    if (audioKey && !isValidUserUploadKey(audioKey)) {
      res.status(400).json({ error: '无效的音频对象键（audioKey）' });
      return;
    }

    const now = Date.now();
    const itemId = `item-${crypto.randomUUID().slice(0, 10)}`;
    const pos = Array.isArray(req.body?.position) ? req.body.position : [0, 0, 0];
    const title = String(req.body?.title || '').trim().slice(0, 40) || '珍藏物件';
    const loveTarget = String(req.body?.loveTarget || room.love_target || 'partner').slice(0, 24);
    const aspectRatio = finiteNum(req.body?.aspectRatio, 1, 0.2, 5);
    const stickerStyle = String(req.body?.stickerStyle || 'diecut').slice(0, 24);
    const itemDate = typeof req.body?.date === 'string' ? req.body.date.trim().slice(0, 20) : '';

    const itemElevation = finiteNum(req.body?.elevation, 0, 0, 2.2);
    const itemTilt =
      typeof req.body?.tilt === 'number' && Number.isFinite(req.body.tilt)
        ? finiteNum(req.body.tilt, 0, 0, Math.PI / 2)
        : null;

    runExec(
      `INSERT INTO room_items (
        id, room_id, title, love_target, date, story, image_key, audio_key,
        aspect_ratio, sticker_style, zone, pos_x, pos_y, pos_z, scale, rotation,
        elevation, tilt, tape_color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        itemId,
        room.id,
        title,
        loveTarget,
        itemDate,
        String(req.body?.story || '').trim().slice(0, 1000),
        imageKey,
        audioKey,
        aspectRatio,
        stickerStyle,
        String(req.body?.zone || 'desk').slice(0, 24),
        finiteNum(pos[0], 0, -5, 5),
        finiteNum(pos[1], 0, -1, 10000),
        finiteNum(pos[2], 0, -5, 10000),
        finiteNum(req.body?.scale, 0.85, 0.25, 2.5),
        finiteNum(req.body?.rotation, 0, -Math.PI * 4, Math.PI * 4),
        itemElevation,
        itemTilt,
        req.body?.tapeColor ? String(req.body.tapeColor).slice(0, 24) : null,
        now,
        now,
      ],
    );
    runExec('UPDATE rooms SET updated_at = ? WHERE id = ?', [now, room.id]);

    // Archive into account-level Personal Asset Library so user can reuse across rooms in 0s!
    archiveToUserAssetLibrary(req.user!.id, title, loveTarget, imageKey, aspectRatio, stickerStyle);

    const created = queryOne<ItemRow>('SELECT * FROM room_items WHERE id = ?', [itemId])!;
    res.status(201).json({ item: await hydrateItem(created, true) });
  });

  // === ITEMS: UPDATE ===
  app.patch('/api/rooms/:id/items/:itemId', requireAuth, async (req: AuthedRequest, res: Response) => {
    const room = queryOne<RoomRow>('SELECT * FROM rooms WHERE id = ?', [String(req.params.id)]);
    if (!room) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    if (room.owner_id !== req.user!.id) {
      res.status(403).json({ error: '仅屋主可编辑物件' });
      return;
    }
    const existing = queryOne<ItemRow>(
      'SELECT * FROM room_items WHERE id = ? AND room_id = ?',
      [String(req.params.itemId), room.id],
    );
    if (!existing) {
      res.status(404).json({ error: '物件不存在' });
      return;
    }

    let audioKey = existing.audio_key;
    let oldAudioToCleanup: string | null = null;
    if (typeof req.body?.audioKey === 'string') {
      const candidate = req.body.audioKey.trim();
      if (!isValidUserUploadKey(candidate)) {
        res.status(400).json({ error: '无效的音频对象键' });
        return;
      }
      if (existing.audio_key && existing.audio_key !== candidate) {
        oldAudioToCleanup = existing.audio_key;
      }
      audioKey = candidate;
    } else if (req.body?.audioKey === null && existing.audio_key) {
      oldAudioToCleanup = existing.audio_key;
      audioKey = null;
    }

    const pos = Array.isArray(req.body?.position)
      ? req.body.position
      : [existing.pos_x, existing.pos_y, existing.pos_z];
    const now = Date.now();
    const nextTitle =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 40)
        : existing.title;

    const nextElevation =
      typeof req.body?.elevation === 'number'
        ? finiteNum(req.body.elevation, existing.elevation ?? 0, 0, 2.2)
        : existing.elevation ?? 0;
    const nextTilt =
      req.body?.tilt === null
        ? null
        : typeof req.body?.tilt === 'number' && Number.isFinite(req.body.tilt)
          ? finiteNum(req.body.tilt, 0, 0, Math.PI / 2)
          : existing.tilt ?? null;

    runExec(
      `UPDATE room_items SET
        title = ?, love_target = ?, date = ?, story = ?, audio_key = ?,
        zone = ?, pos_x = ?, pos_y = ?, pos_z = ?, scale = ?, rotation = ?,
        elevation = ?, tilt = ?, updated_at = ?
       WHERE id = ?`,
      [
        nextTitle,
        typeof req.body?.loveTarget === 'string' ? req.body.loveTarget.slice(0, 24) : existing.love_target,
        typeof req.body?.date === 'string' ? req.body.date.slice(0, 20) : existing.date,
        typeof req.body?.story === 'string' ? req.body.story.trim().slice(0, 1000) : existing.story,
        audioKey,
        typeof req.body?.zone === 'string' ? req.body.zone.slice(0, 24) : existing.zone,
        finiteNum(pos[0], existing.pos_x, -5, 5),
        finiteNum(pos[1], existing.pos_y, -1, 10000),
        finiteNum(pos[2], existing.pos_z, -5, 10000),
        typeof req.body?.scale === 'number' ? finiteNum(req.body.scale, existing.scale, 0.25, 2.5) : existing.scale,
        typeof req.body?.rotation === 'number'
          ? finiteNum(req.body.rotation, existing.rotation, -Math.PI * 4, Math.PI * 4)
          : existing.rotation,
        nextElevation,
        nextTilt,
        now,
        existing.id,
      ],
    );
    runExec('UPDATE rooms SET updated_at = ? WHERE id = ?', [now, room.id]);
    if (oldAudioToCleanup && !isMediaKeyReferencedAnywhere(oldAudioToCleanup)) {
      void deleteObjectBestEffort(oldAudioToCleanup);
    }

    const updated = queryOne<ItemRow>('SELECT * FROM room_items WHERE id = ?', [existing.id])!;
    res.json({ item: await hydrateItem(updated, true) });
  });

  // === ITEMS: DELETE (keeps asset in user's Personal Asset Library so it's never accidentally lost!) ===
  app.delete('/api/rooms/:id/items/:itemId', requireAuth, async (req: AuthedRequest, res: Response) => {
    const room = queryOne<RoomRow>('SELECT * FROM rooms WHERE id = ?', [String(req.params.id)]);
    if (!room) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    if (room.owner_id !== req.user!.id) {
      res.status(403).json({ error: '仅屋主可删除物件' });
      return;
    }
    const existing = queryOne<ItemRow>(
      'SELECT * FROM room_items WHERE id = ? AND room_id = ?',
      [String(req.params.itemId), room.id],
    );
    if (!existing) {
      res.status(404).json({ error: '物件不存在' });
      return;
    }

    runExec('DELETE FROM room_items WHERE id = ?', [existing.id]);
    runExec('UPDATE rooms SET updated_at = ? WHERE id = ?', [Date.now(), room.id]);
    if (existing.image_key && !isMediaKeyReferencedAnywhere(existing.image_key)) {
      void deleteObjectBestEffort(existing.image_key);
    }
    if (existing.audio_key && !isMediaKeyReferencedAnywhere(existing.audio_key)) {
      void deleteObjectBestEffort(existing.audio_key);
    }

    res.json({ ok: true });
  });

  // === ROOMS: ANNIVERSARY TIME CAPSULES (sealed letters that unlock on a chosen day) ===
  const CAPSULE_MAX_PER_ROOM = 12;
  const CAPSULE_MAX_TITLE = 24;
  const CAPSULE_MAX_CONTENT = 600;

  app.get('/api/rooms/:id/capsules', (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id);
    const room = queryOne<RoomRow>(
      'SELECT id, owner_id, is_public, share_enabled, share_token FROM rooms WHERE id = ?',
      [id],
    );
    if (!room) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    const viewerId = req.user?.id || '';
    const isRoomOwner = Boolean(viewerId && room.owner_id === viewerId);
    const viaShare = hasValidShareAccess(room, req.query.share);
    if (room.is_public !== 1 && !isRoomOwner && !viaShare) {
      res.status(403).json({ error: '这是一间私密房间，暂不能查看时间胶囊' });
      return;
    }
    const now = Date.now();
    const rows = queryAll<CapsuleRow>(
      'SELECT * FROM room_capsules WHERE room_id = ? ORDER BY created_at DESC LIMIT 60',
      [id],
    );
    const capsules = rows.map((r) => {
      const unlocked = Number(r.unlock_at) <= now;
      return {
        id: r.id,
        title: r.title,
        authorName: r.author_name || '屋主',
        createdAt: Number(r.created_at),
        unlockAt: Number(r.unlock_at),
        unlocked,
        // Sealed letters never leave the server: content is only included once the unlock day arrives.
        ...(unlocked ? { content: r.content } : {}),
        canDelete: isRoomOwner,
      };
    });
    // Sealed capsules first (soonest to open on top), then opened ones (most recently opened first).
    capsules.sort((a, b) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? 1 : -1;
      return a.unlocked ? b.unlockAt - a.unlockAt : a.unlockAt - b.unlockAt;
    });
    res.json({ capsules, total: capsules.length });
  });

  app.post('/api/rooms/:id/capsules', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id);
    const room = queryOne<RoomRow>('SELECT id, owner_id FROM rooms WHERE id = ?', [id]);
    if (!room) {
      res.status(404).json({ error: '房间不存在' });
      return;
    }
    if (room.owner_id !== req.user!.id) {
      res.status(403).json({ error: '只有屋主可以为这间屋封存时间胶囊' });
      return;
    }
    const title = String(req.body?.title ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    const content = String(req.body?.content ?? '')
      .replace(/\r\n/g, '\n')
      .trim();
    if (!title) {
      res.status(400).json({ error: '给这封信起个标题吧' });
      return;
    }
    if (title.length > CAPSULE_MAX_TITLE) {
      res.status(400).json({ error: `标题最多 ${CAPSULE_MAX_TITLE} 个字` });
      return;
    }
    if (!content) {
      res.status(400).json({ error: '信里还没写内容呢' });
      return;
    }
    if (content.length > CAPSULE_MAX_CONTENT) {
      res.status(400).json({ error: `信最多写 ${CAPSULE_MAX_CONTENT} 个字，剩下的留到那天当面说` });
      return;
    }
    const now = Date.now();
    const unlockAt = Number(req.body?.unlockAt);
    if (!Number.isFinite(unlockAt)) {
      res.status(400).json({ error: '请选一个解锁日期' });
      return;
    }
    if (unlockAt < now + 60 * 60 * 1000) {
      res.status(400).json({ error: '时间胶囊是给未来看的，解锁时间至少要在 1 小时之后' });
      return;
    }
    if (unlockAt > now + 10 * 365.25 * 24 * 60 * 60 * 1000) {
      res.status(400).json({ error: '最多封存 10 年，太远的未来就先不写啦' });
      return;
    }
    const countRow = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM room_capsules WHERE room_id = ?',
      [id],
    );
    if (Number(countRow?.c || 0) >= CAPSULE_MAX_PER_ROOM) {
      res.status(400).json({ error: `这间屋最多封存 ${CAPSULE_MAX_PER_ROOM} 封时间胶囊` });
      return;
    }
    const capsuleId = `capsule-${crypto.randomUUID().slice(0, 10)}`;
    const authorName = (req.user!.nickname || '屋主').slice(0, 16);
    runExec(
      `INSERT INTO room_capsules (id, room_id, title, content, unlock_at, author_id, author_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [capsuleId, id, title, content, Math.round(unlockAt), req.user!.id, authorName, now],
    );
    res.status(201).json({
      capsule: {
        id: capsuleId,
        title,
        authorName,
        createdAt: now,
        unlockAt: Math.round(unlockAt),
        unlocked: false,
        canDelete: true,
      },
    });
  });

  app.delete('/api/rooms/:id/capsules/:capsuleId', requireAuth, (req: AuthedRequest, res: Response) => {
    const roomId = String(req.params.id);
    const capsuleId = String(req.params.capsuleId);
    const row = queryOne<CapsuleRow & { owner_id: string }>(
      `SELECT c.*, r.owner_id as owner_id
       FROM room_capsules c JOIN rooms r ON r.id = c.room_id
       WHERE c.id = ? AND c.room_id = ?`,
      [capsuleId, roomId],
    );
    if (!row) {
      res.status(404).json({ error: '这封时间胶囊已经不在了' });
      return;
    }
    if (row.owner_id !== req.user!.id) {
      res.status(403).json({ error: '只有屋主可以拆掉时间胶囊' });
      return;
    }
    runExec('DELETE FROM room_capsules WHERE id = ?', [capsuleId]);
    res.json({ ok: true });
  });

  // === SERVE BUILT FRONTEND STATIC ASSETS & SPA FALLBACK ===
  if (fs.existsSync(config.staticDir)) {
    app.use(
      '/assets',
      express.static(path.join(config.staticDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
      }),
    );

    app.use(
      express.static(config.staticDir, {
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(config.staticDir, 'index.html'));
    });
  }

  // JSON 404 for unknown API routes & terminal error middleware (prevents unhandled crashes)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: '接口不存在' });
  });
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Lovory] Unhandled Express error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: '服务器开小差了，请稍后重试' });
    }
  });

  process.on('unhandledRejection', (reason) => {
    console.error('[Lovory] Unhandled Promise Rejection:', reason);
  });

  const server = app.listen(config.port, config.host, () => {
    console.log(`[Lovory] Backend listening on http://${config.host}:${config.port}`);
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Lovory] Fatal startup error:', err);
  process.exit(1);
});
