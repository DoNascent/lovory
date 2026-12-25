import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import {
  hashPhone,
  hashSensitive,
  initDatabase,
  maskPhone,
  queryAll,
  queryOne,
  runExec,
} from './db.js';
import {
  deleteObjectBestEffort,
  generateObjectKey,
  isValidObjectKey,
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
  created_at: number;
  updated_at: number;
  owner_nickname?: string;
  item_count?: number;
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
  tape_color: string | null;
  created_at: number;
  updated_at: number;
}

const PHONE_REGEX = /^1[3-9][0-9]{9}$/;

function signToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      isGuest: user.isGuest,
    },
    config.jwtSecret,
    { expiresIn: '30d' },
  );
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
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function isValidStoredMediaKey(key: string): boolean {
  return key.startsWith('demo:') || isValidObjectKey(key);
}

async function hydrateItem(row: ItemRow) {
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
    imageKey: row.image_key,
    imageUrl,
    audioKey: row.audio_key || undefined,
    audioUrl,
    aspectRatio: row.aspect_ratio,
    stickerStyle: row.sticker_style,
    zone: row.zone,
    position: [row.pos_x, row.pos_y, row.pos_z] as [number, number, number],
    scale: row.scale,
    rotation: row.rotation,
    tapeColor: row.tape_color || undefined,
    createdAt: row.created_at,
  };
}

async function hydrateRoom(row: RoomRow, viewerId?: string) {
  const items = queryAll<ItemRow>(
    'SELECT * FROM room_items WHERE room_id = ? ORDER BY created_at ASC',
    [row.id],
  );
  const hydratedItems = await Promise.all(items.map(hydrateItem));
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerNickname: row.owner_nickname || '屋主',
    isOwner: viewerId ? row.owner_id === viewerId : false,
    name: row.name,
    subtitle: row.subtitle,
    loveTarget: row.love_target,
    themeId: row.theme_id,
    isPublic: row.is_public === 1,
    customGlbUrl: row.custom_glb_url || undefined,
    items: hydratedItems,
    createdAt: row.created_at,
  };
}

function ensureUserHasStarterRoom(userId: string, nickname: string): void {
  const existing = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM rooms WHERE owner_id = ?', [
    userId,
  ]);
  if ((existing?.c ?? 0) > 0) return;

  const now = Date.now();
  const roomId = `room-${crypto.randomUUID().slice(0, 8)}`;
  runExec(
    `INSERT INTO rooms (id, owner_id, name, subtitle, love_target, theme_id, is_public, custom_glb_url, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'partner', 'cream-wood', 1, NULL, ?, ?)`,
    [
      roomId,
      userId,
      `${nickname}的爱物集屋`,
      '拍下承载心意的物件，珍藏在这间只属于你的立体小屋里',
      now,
      now,
    ],
  );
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

  // === AUTH: SMS SEND (with strict multi-tier anti-abuse rate limits) ===
  app.post('/api/auth/sms/send', async (req: Request, res: Response) => {
    const rawPhone = String(req.body?.phone || '').trim();
    if (!PHONE_REGEX.test(rawPhone)) {
      res.status(400).json({ error: '请输入正确的 11 位中国大陆手机号' });
      return;
    }

    const phoneHash = hashPhone(rawPhone);
    const clientIp = getClientIp(req);
    const now = Date.now();

    // 1. Per-phone 60s cooldown
    const recent60s = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM sms_challenges WHERE phone_hash = ? AND created_at > ?',
      [phoneHash, now - 60_000],
    );
    if ((recent60s?.c ?? 0) > 0) {
      res.status(429).json({ error: '发送过于频繁，请 60 秒后再试' });
      return;
    }

    // 2. Per-phone 5 / hour
    const recent1h = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM sms_challenges WHERE phone_hash = ? AND created_at > ?',
      [phoneHash, now - 3600_000],
    );
    if ((recent1h?.c ?? 0) >= 5) {
      res.status(429).json({ error: '该手机号本小时发送次数已达上限，请稍后再试' });
      return;
    }

    // 3. Per-phone 10 / day
    const recent24h = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM sms_challenges WHERE phone_hash = ? AND created_at > ?',
      [phoneHash, now - 86400_000],
    );
    if ((recent24h?.c ?? 0) >= 10) {
      res.status(429).json({ error: '该手机号今日发送次数已达上限' });
      return;
    }

    // 4. Per-IP 20 / hour
    const ip1h = queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM sms_challenges WHERE client_ip = ? AND created_at > ?',
      [clientIp, now - 3600_000],
    );
    if ((ip1h?.c ?? 0) >= 20) {
      res.status(429).json({ error: '当前网络请求次数过多，请稍后再试' });
      return;
    }

    // Generate cryptographically secure 6-digit OTP
    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashSensitive(code, salt);
    const challengeId = crypto.randomUUID();
    const expiresAt = now + 5 * 60_000; // 5 minutes TTL

    runExec(
      `INSERT INTO sms_challenges (id, phone_hash, code_hash, salt, client_ip, attempts, max_attempts, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 5, ?, NULL, ?)`,
      [challengeId, phoneHash, codeHash, salt, clientIp, expiresAt, now],
    );

    try {
      await sendAliyunSmsOtp(rawPhone, code);
      res.json({ ok: true, cooldownSeconds: 60 });
    } catch {
      // Roll back challenge on Aliyun SMS failure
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
      runExec('UPDATE sms_challenges SET used_at = ? WHERE id = ?', [now, challenge.id]);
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
      runExec(
        'UPDATE sms_challenges SET attempts = ?, used_at = ? WHERE id = ?',
        [nextAttempts, nextAttempts >= challenge.max_attempts ? now : null, challenge.id],
      );
      res.status(400).json({
        error:
          nextAttempts >= challenge.max_attempts
            ? '验证码错误次数过多已作废，请重新获取'
            : '验证码错误，请重试',
      });
      return;
    }

    // Mark OTP as one-time used immediately
    runExec('UPDATE sms_challenges SET used_at = ? WHERE id = ?', [now, challenge.id]);

    let userRow = queryOne<UserRow>('SELECT * FROM users WHERE phone_hash = ?', [phoneHash]);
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

    res.json({ token: signToken(user), user });
  });

  // === AUTH: ONE-CLICK GUEST / JUDGE QUICK EXPERIENCE ===
  app.post('/api/auth/guest', (_req: Request, res: Response) => {
    const now = Date.now();
    const shortId = crypto.randomBytes(3).toString('hex').toUpperCase();
    const userId = `guest-${crypto.randomUUID().slice(0, 10)}`;
    const nickname = `体验访客_${shortId}`;
    runExec(
      `INSERT INTO users (id, phone_hash, phone_masked, nickname, is_guest, created_at)
       VALUES (?, NULL, '游客体验', ?, 1, ?)`,
      [userId, nickname, now],
    );
    ensureUserHasStarterRoom(userId, nickname);

    const user: AuthUser = {
      id: userId,
      nickname,
      phoneMasked: '游客体验',
      isGuest: true,
    };
    res.json({ token: signToken(user), user });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
    res.json({ user: req.user || null });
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

  // === ROOMS: PUBLIC GALLERY ===
  app.get('/api/rooms/public', async (req: AuthedRequest, res: Response) => {
    const rows = queryAll<RoomRow>(
      `SELECT r.*, u.nickname as owner_nickname,
        (SELECT COUNT(*) FROM room_items i WHERE i.room_id = r.id) as item_count
       FROM rooms r
       JOIN users u ON u.id = r.owner_id
       WHERE r.is_public = 1
       ORDER BY (CASE WHEN r.owner_id = 'system-showcase' THEN 0 ELSE 1 END), r.updated_at DESC
       LIMIT 40`,
    );

    const rooms = rows.map((r) => ({
      id: r.id,
      ownerId: r.owner_id,
      ownerNickname: r.owner_nickname || '屋主',
      isOwner: req.user ? r.owner_id === req.user.id : false,
      name: r.name,
      subtitle: r.subtitle,
      loveTarget: r.love_target,
      themeId: r.theme_id,
      isPublic: true,
      itemCount: Number(r.item_count || 0),
      createdAt: r.created_at,
    }));

    res.json({ rooms });
  });

  // === ROOMS: MY ROOMS ===
  app.get('/api/rooms/mine', requireAuth, async (req: AuthedRequest, res: Response) => {
    const rows = queryAll<RoomRow>(
      `SELECT r.*, u.nickname as owner_nickname,
        (SELECT COUNT(*) FROM room_items i WHERE i.room_id = r.id) as item_count
       FROM rooms r
       JOIN users u ON u.id = r.owner_id
       WHERE r.owner_id = ?
       ORDER BY r.updated_at DESC`,
      [req.user!.id],
    );

    const rooms = rows.map((r) => ({
      id: r.id,
      ownerId: r.owner_id,
      ownerNickname: r.owner_nickname || req.user!.nickname,
      isOwner: true,
      name: r.name,
      subtitle: r.subtitle,
      loveTarget: r.love_target,
      themeId: r.theme_id,
      isPublic: r.is_public === 1,
      itemCount: Number(r.item_count || 0),
      createdAt: r.created_at,
    }));

    res.json({ rooms });
  });

  // === ROOMS: GET FULL ROOM WITH HYDRATED PRESIGNED OSS URLS ===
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
      if (row.is_public !== 1 && !isOwner) {
        res.status(403).json({ error: '这是一间私密爱物集屋，仅屋主本人可见' });
        return;
      }
      const hydrated = await hydrateRoom(row, req.user?.id);
      res.json({ room: hydrated });
    } catch (err) {
      console.error('[Lovory] GET room error:', err);
      res.status(500).json({ error: '加载房间失败' });
    }
  });

  // === ROOMS: CREATE ===
  app.post('/api/rooms', requireAuth, async (req: AuthedRequest, res: Response) => {
    const now = Date.now();
    const id = `room-${crypto.randomUUID().slice(0, 8)}`;
    const name = String(req.body?.name || '我的新爱物集屋').trim().slice(0, 32) || '我的新爱物集屋';
    const subtitle = String(req.body?.subtitle || '装满所爱之物的小宇宙').trim().slice(0, 80);
    const loveTarget = String(req.body?.loveTarget || 'partner');
    const themeId = String(req.body?.themeId || 'cream-wood');
    const isPublic = req.body?.isPublic === false ? 0 : 1;

    runExec(
      `INSERT INTO rooms (id, owner_id, name, subtitle, love_target, theme_id, is_public, custom_glb_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      [id, req.user!.id, name, subtitle, loveTarget, themeId, isPublic, now, now],
    );

    const row = queryOne<RoomRow>(
      `SELECT r.*, u.nickname as owner_nickname FROM rooms r JOIN users u ON u.id = r.owner_id WHERE r.id = ?`,
      [id],
    )!;
    const room = await hydrateRoom(row, req.user!.id);
    res.status(201).json({ room });
  });

  // === ROOMS: UPDATE ===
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

    runExec(
      `UPDATE rooms SET name = ?, subtitle = ?, love_target = ?, theme_id = ?, is_public = ?, updated_at = ? WHERE id = ?`,
      [name, subtitle, loveTarget, themeId, isPublic, Date.now(), existing.id],
    );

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

    for (const it of items) {
      if (it.image_key) void deleteObjectBestEffort(it.image_key);
      if (it.audio_key) void deleteObjectBestEffort(it.audio_key);
    }
    res.json({ ok: true });
  });

  // === ITEMS: CREATE ===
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
    if (audioKey && !isValidObjectKey(audioKey)) {
      res.status(400).json({ error: '无效的音频对象键（audioKey）' });
      return;
    }

    const now = Date.now();
    const itemId = `item-${crypto.randomUUID().slice(0, 10)}`;
    const pos = Array.isArray(req.body?.position) ? req.body.position : [0, 0, 0];

    runExec(
      `INSERT INTO room_items (
        id, room_id, title, love_target, date, story, image_key, audio_key,
        aspect_ratio, sticker_style, zone, pos_x, pos_y, pos_z, scale, rotation,
        tape_color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        itemId,
        room.id,
        String(req.body?.title || '珍藏物件').trim().slice(0, 40),
        String(req.body?.loveTarget || 'partner'),
        String(req.body?.date || new Date().toISOString().slice(0, 10)).slice(0, 20),
        String(req.body?.story || '').trim().slice(0, 1000),
        imageKey,
        audioKey,
        Number(req.body?.aspectRatio || 1),
        String(req.body?.stickerStyle || 'diecut'),
        String(req.body?.zone || 'desk'),
        Number(pos[0] || 0),
        Number(pos[1] || 0),
        Number(pos[2] || 0),
        Number(req.body?.scale || 0.85),
        Number(req.body?.rotation || 0),
        req.body?.tapeColor ? String(req.body.tapeColor) : null,
        now,
        now,
      ],
    );
    runExec('UPDATE rooms SET updated_at = ? WHERE id = ?', [now, room.id]);

    const created = queryOne<ItemRow>('SELECT * FROM room_items WHERE id = ?', [itemId])!;
    res.status(201).json({ item: await hydrateItem(created) });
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
    if (typeof req.body?.audioKey === 'string') {
      if (!isValidObjectKey(req.body.audioKey)) {
        res.status(400).json({ error: '无效的音频对象键' });
        return;
      }
      if (existing.audio_key && existing.audio_key !== req.body.audioKey) {
        void deleteObjectBestEffort(existing.audio_key);
      }
      audioKey = req.body.audioKey;
    }

    const pos = Array.isArray(req.body?.position)
      ? req.body.position
      : [existing.pos_x, existing.pos_y, existing.pos_z];
    const now = Date.now();

    runExec(
      `UPDATE room_items SET
        title = ?, love_target = ?, date = ?, story = ?, audio_key = ?,
        zone = ?, pos_x = ?, pos_y = ?, pos_z = ?, scale = ?, rotation = ?,
        updated_at = ?
       WHERE id = ?`,
      [
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 40) : existing.title,
        typeof req.body?.loveTarget === 'string' ? req.body.loveTarget : existing.love_target,
        typeof req.body?.date === 'string' ? req.body.date.slice(0, 20) : existing.date,
        typeof req.body?.story === 'string' ? req.body.story.trim().slice(0, 1000) : existing.story,
        audioKey,
        typeof req.body?.zone === 'string' ? req.body.zone : existing.zone,
        Number(pos[0] ?? existing.pos_x),
        Number(pos[1] ?? existing.pos_y),
        Number(pos[2] ?? existing.pos_z),
        typeof req.body?.scale === 'number' ? req.body.scale : existing.scale,
        typeof req.body?.rotation === 'number' ? req.body.rotation : existing.rotation,
        now,
        existing.id,
      ],
    );
    runExec('UPDATE rooms SET updated_at = ? WHERE id = ?', [now, room.id]);

    const updated = queryOne<ItemRow>('SELECT * FROM room_items WHERE id = ?', [existing.id])!;
    res.json({ item: await hydrateItem(updated) });
  });

  // === ITEMS: DELETE ===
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
    if (existing.image_key) void deleteObjectBestEffort(existing.image_key);
    if (existing.audio_key) void deleteObjectBestEffort(existing.audio_key);

    res.json({ ok: true });
  });

  // === SERVE BUILT FRONTEND STATIC ASSETS & SPA FALLBACK ===
  if (fs.existsSync(config.staticDir)) {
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
      res.sendFile(path.join(config.staticDir, 'index.html'));
    });
  }

  app.listen(config.port, config.host, () => {
    console.log(`[Lovory] Backend listening on http://${config.host}:${config.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Lovory] Fatal startup error:', err);
  process.exit(1);
});
