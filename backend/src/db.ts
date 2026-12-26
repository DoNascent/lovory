import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import initSqlJs, { Database } from 'sql.js';
import { config } from './config.js';

export interface FurnitureInstance {
  id: string;
  catalogId: string;
  position: [number, number, number];
  rotation: number;
  scale: number;
  color?: string;
}

/**
 * Default handcrafted Blender furniture layout matching exact coordinates in lovory_room.blend.
 * Blender (bx, by, bz) -> Three.js (bx, bz, -by)
 */
export const DEFAULT_ROOM_FURNITURE: FurnitureInstance[] = [
  { id: 'f-bed', catalogId: 'furn_bed', position: [1.18, 0, -1.52], rotation: 0, scale: 1 },
  { id: 'f-desk', catalogId: 'furn_desk', position: [-1.85, 0, 0.88], rotation: 0, scale: 1 },
  { id: 'f-chair', catalogId: 'furn_chair', position: [-1.02, 0, 1.04], rotation: 0, scale: 1 },
  { id: 'f-nightstand', catalogId: 'furn_nightstand', position: [2.02, 0, -0.48], rotation: 0, scale: 1 },
  { id: 'f-cabinet', catalogId: 'furn_cabinet', position: [-1.94, 0, -1.86], rotation: 0, scale: 1 },
  { id: 'f-rug', catalogId: 'furn_rug', position: [0.38, 0, 0.58], rotation: 0, scale: 1 },
  { id: 'f-pouf', catalogId: 'furn_pouf', position: [-0.42, 0, 1.62], rotation: 0, scale: 1 },
  { id: 'f-plant', catalogId: 'furn_plant', position: [1.92, 0, 1.62], rotation: 0, scale: 1 },
  { id: 'f-corkboard', catalogId: 'furn_corkboard', position: [-0.92, 1.98, -2.37], rotation: 0, scale: 1 },
  { id: 'f-shelf', catalogId: 'furn_shelf', position: [-2.14, 1.52, -0.35], rotation: 0, scale: 1 },
];

let dbInstance: Database | null = null;
let dbFilePath = '';

function flushToDisk(): void {
  if (!dbInstance || !dbFilePath) return;
  fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
  const data = dbInstance.export();
  const tmpPath = `${dbFilePath}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(data));
  fs.renameSync(tmpPath, dbFilePath);
}

function ensureColumn(db: Database, table: string, column: string, ddl: string): void {
  const info = db.exec(`PRAGMA table_info(${table})`);
  const cols = (info[0]?.values || []).map((r) => String(r[1]));
  if (!cols.includes(column)) {
    db.run(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}

/**
 * Seeds anniversary time capsules on the official showcase rooms (idempotent by fixed id).
 * One capsule on 阿毛的屋 is already unlocked so visitors can see what an opened letter feels like;
 * the others are sealed for future dates and only expose their countdown until then.
 */
function seedShowcaseTimeCapsules(db: Database): void {
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const unlock = (iso: string) => new Date(iso).getTime();
  // [id, room_id, title, content, unlock_at, created_at]
  const capsules: [string, string, string, string, number, number][] = [
    [
      'capsule-seed-my-1',
      'showcase-my-room',
      '给一年后的老己',
      '展信佳。\n一年前的你今天给自己盖了这间屋。不用变成很厉害的人，只要还愿意给自己留一盏灯、还肯把旧东西捡回来，就不算辜负。\n到那天再回来，拍拍现在的我。',
      unlock('2027-06-01T00:00:00+08:00'),
      now - 1 * DAY,
    ],
  ];
  for (const [id, roomId, title, content, unlockAt, createdAt] of capsules) {
    const exists = db.exec('SELECT 1 FROM rooms WHERE id = ? LIMIT 1', [roomId]);
    if (!exists.length || !exists[0].values.length) continue;
    db.run(
      `INSERT OR IGNORE INTO room_capsules
        (id, room_id, title, content, unlock_at, author_id, author_name, created_at)
       VALUES (?, ?, ?, ?, ?, 'system-showcase', '屋主', ?)`,
      [id, roomId, title, content, unlockAt, createdAt],
    );
  }
}

export async function initDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;
  const SQL = await initSqlJs();
  fs.mkdirSync(config.dataDir, { recursive: true });
  dbFilePath = path.join(config.dataDir, 'lovory.sqlite');

  if (fs.existsSync(dbFilePath)) {
    const fileBuffer = fs.readFileSync(dbFilePath);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      phone_hash TEXT UNIQUE,
      phone_masked TEXT NOT NULL,
      nickname TEXT NOT NULL,
      is_guest INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sms_challenges (
      id TEXT PRIMARY KEY,
      phone_hash TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      client_ip TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sms_phone_created ON sms_challenges(phone_hash, created_at);
    CREATE INDEX IF NOT EXISTS idx_sms_ip_created ON sms_challenges(client_ip, created_at);

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      love_target TEXT NOT NULL DEFAULT 'partner',
      theme_id TEXT NOT NULL DEFAULT 'cream-wood',
      is_public INTEGER NOT NULL DEFAULT 1,
      custom_glb_url TEXT,
      furniture_json TEXT,
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_rooms_owner ON rooms(owner_id);
    CREATE INDEX IF NOT EXISTS idx_rooms_public ON rooms(is_public, updated_at);

    CREATE TABLE IF NOT EXISTS room_items (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      title TEXT NOT NULL,
      love_target TEXT NOT NULL DEFAULT 'partner',
      date TEXT NOT NULL DEFAULT '',
      story TEXT NOT NULL DEFAULT '',
      image_key TEXT NOT NULL,
      audio_key TEXT,
      aspect_ratio REAL NOT NULL DEFAULT 1.0,
      sticker_style TEXT NOT NULL DEFAULT 'diecut',
      zone TEXT NOT NULL DEFAULT 'desk',
      pos_x REAL NOT NULL DEFAULT 0,
      pos_y REAL NOT NULL DEFAULT 0,
      pos_z REAL NOT NULL DEFAULT 0,
      scale REAL NOT NULL DEFAULT 0.85,
      rotation REAL NOT NULL DEFAULT 0,
      tape_color TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_items_room ON room_items(room_id);

    -- Account-level Personal Asset Library ("我的爱物库")
    CREATE TABLE IF NOT EXISTS user_assets (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      love_target TEXT NOT NULL DEFAULT 'partner',
      image_key TEXT NOT NULL,
      aspect_ratio REAL NOT NULL DEFAULT 1.0,
      sticker_style TEXT NOT NULL DEFAULT 'diecut',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_assets_owner ON user_assets(owner_id, created_at);

    -- Visitor Completion Guestbook ("通关访客留名与兑奖记录")
    CREATE TABLE IF NOT EXISTS room_completions (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      visitor_name TEXT NOT NULL DEFAULT '匿名访客',
      note TEXT NOT NULL DEFAULT '',
      top_item_title TEXT NOT NULL DEFAULT '',
      top_item_seconds INTEGER NOT NULL DEFAULT 0,
      reward_snapshot TEXT NOT NULL DEFAULT '',
      claim_code TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_completions_room ON room_completions(room_id, created_at);

    -- Visitor Blessing Wall ("访客留言与祝福墙")
    CREATE TABLE IF NOT EXISTS room_messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      author_id TEXT NOT NULL DEFAULT '',
      author_name TEXT NOT NULL DEFAULT '匿名的朋友',
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_room ON room_messages(room_id, created_at);

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Safe migrations for existing lovory.sqlite databases
  ensureColumn(dbInstance, 'rooms', 'furniture_json', 'furniture_json TEXT');
  ensureColumn(dbInstance, 'rooms', 'likes_count', 'likes_count INTEGER NOT NULL DEFAULT 0');
  ensureColumn(
    dbInstance,
    'rooms',
    'doorplate_style',
    "doorplate_style TEXT NOT NULL DEFAULT 'wood'",
  );
  ensureColumn(dbInstance, 'rooms', 'closing_note', "closing_note TEXT NOT NULL DEFAULT ''");
  ensureColumn(dbInstance, 'rooms', 'cover_key', 'cover_key TEXT');
  ensureColumn(dbInstance, 'rooms', 'reward_text', "reward_text TEXT NOT NULL DEFAULT ''");
  ensureColumn(dbInstance, 'rooms', 'share_enabled', 'share_enabled INTEGER NOT NULL DEFAULT 1');
  ensureColumn(dbInstance, 'rooms', 'share_token', "share_token TEXT NOT NULL DEFAULT ''");
  ensureColumn(
    dbInstance,
    'rooms',
    'completions_count',
    'completions_count INTEGER NOT NULL DEFAULT 0',
  );
  ensureColumn(dbInstance, 'rooms', 'music_key', 'music_key TEXT');
  ensureColumn(dbInstance, 'rooms', 'music_meta_json', 'music_meta_json TEXT');
  ensureColumn(dbInstance, 'room_items', 'elevation', 'elevation REAL NOT NULL DEFAULT 0');
  ensureColumn(dbInstance, 'room_items', 'tilt', 'tilt REAL');

  // Retire all synthetic official showcase rooms; use real user-crafted rooms (e.g. 爱物屋主5133's room-6c9c3fb2) instead!
  for (const retiredId of [
    'showcase-amao-room',
    'showcase-starlight-base',
    'showcase-warm-couple',
    'showcase-my-room',
  ]) {
    dbInstance.run(`DELETE FROM room_messages WHERE room_id = ?`, [retiredId]);
    dbInstance.run(`DELETE FROM room_completions WHERE room_id = ?`, [retiredId]);
    dbInstance.run(`DELETE FROM room_items WHERE room_id = ?`, [retiredId]);
    dbInstance.run(`DELETE FROM rooms WHERE id = ? AND owner_id = 'system-showcase'`, [retiredId]);
  }
  seedShowcaseGuestbook(dbInstance);

  // Clean up legacy tutorial-style placeholder subtitle on existing default rooms
  dbInstance.run(
    `UPDATE rooms SET subtitle = '' WHERE subtitle = '把承载心意的物件摆进房间，点底部「布置房间」可自由挪动家具或添加贴纸'`,
  );

  // Remove auto-seeded welcome demo stickers from user starter rooms so only real user uploads count as keepsakes
  dbInstance.run(
    `DELETE FROM room_items WHERE room_id NOT LIKE 'showcase-%' AND image_key IN ('demo:polaroid', 'demo:bear') AND title IN ('欢迎来到你的爱物集屋', '陪伴小熊立牌')`,
  );

  // One-time migration: reset seeded mock likes on official showcase rooms to 0 so all likes are 100% authentic
  const resetFlag = dbInstance.exec(
    `SELECT value FROM app_meta WHERE key = 'reset_showcase_likes_v1'`,
  );
  if (!resetFlag.length || !resetFlag[0]?.values?.length) {
    dbInstance.run(`UPDATE rooms SET likes_count = 0 WHERE owner_id = 'system-showcase'`);
    dbInstance.run(
      `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('reset_showcase_likes_v1', '1')`,
    );
  }

  // Ensure every existing room has a unique unguessable share_token for private link/QR sharing
  const missingTokenStmt = dbInstance.prepare(
    `SELECT id FROM rooms WHERE share_token IS NULL OR share_token = ''`,
  );
  const missingIds: string[] = [];
  while (missingTokenStmt.step()) {
    const r = missingTokenStmt.getAsObject() as { id?: string };
    if (r.id) missingIds.push(r.id);
  }
  missingTokenStmt.free();
  for (const rid of missingIds) {
    dbInstance.run(`UPDATE rooms SET share_token = ? WHERE id = ?`, [
      crypto.randomBytes(12).toString('hex'),
      rid,
    ]);
  }

  // Anniversary time capsules ("纪念日时间胶囊"): sealed letters that unlock on a chosen day
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS room_capsules (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      unlock_at INTEGER NOT NULL,
      author_id TEXT NOT NULL DEFAULT '',
      author_name TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_capsules_room ON room_capsules(room_id, unlock_at);
  `);
  for (const retiredId of [
    'showcase-amao-room',
    'showcase-starlight-base',
    'showcase-warm-couple',
    'showcase-my-room',
  ]) {
    dbInstance.run(`DELETE FROM room_capsules WHERE room_id = ?`, [retiredId]);
  }
  seedShowcaseTimeCapsules(dbInstance);

  flushToDisk();
  return dbInstance;
}

function getDb(): Database {
  if (!dbInstance) {
    throw new Error('Database not initialized');
  }
  return dbInstance;
}

export function queryAll<T = Record<string, unknown>>(
  sql: string,
  params: (string | number | null)[] = [],
): T[] {
  const db = getDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: (string | number | null)[] = [],
): T | null {
  const rows = queryAll<T>(sql, params);
  return rows[0] ?? null;
}

export function runExec(
  sql: string,
  params: (string | number | null)[] = [],
): void {
  const db = getDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    stmt.step();
  } finally {
    stmt.free();
  }
  flushToDisk();
}

export function hashSensitive(raw: string, salt: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:${raw}:${config.jwtSecret}`)
    .digest('hex');
}

export function hashPhone(phone: string): string {
  return crypto
    .createHash('sha256')
    .update(`lovory-phone:${phone}:${config.jwtSecret}`)
    .digest('hex');
}

export function maskPhone(phone: string): string {
  if (phone.length !== 11) return '用户';
  return `${phone.slice(0, 3)}****${phone.slice(7)}`;
}

export function parseFurnitureJson(raw: string | null | undefined): FurnitureInstance[] {
  if (!raw) return DEFAULT_ROOM_FURNITURE.map((f) => ({ ...f, position: [...f.position] }));
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as FurnitureInstance[];
  } catch {
    // fallback to default
  }
  return DEFAULT_ROOM_FURNITURE.map((f) => ({ ...f, position: [...f.position] }));
}

function seedShowcaseRooms(db: Database): void {
  const existing = db.exec(`SELECT COUNT(*) FROM rooms WHERE id = 'showcase-warm-couple'`);
  const count = Number(existing[0]?.values[0]?.[0] ?? 0);
  if (count > 0) return;

  const now = Date.now();
  const defaultFurnStr = JSON.stringify(DEFAULT_ROOM_FURNITURE);

  db.run(
    `INSERT OR IGNORE INTO users (id, phone_hash, phone_masked, nickname, is_guest, created_at)
     VALUES (?, NULL, ?, ?, 0, ?)`,
    ['system-showcase', '官方展馆', '爱物集屋官方', now],
  );

  db.run(
    `INSERT INTO rooms (id, owner_id, name, subtitle, love_target, theme_id, is_public, custom_glb_url, furniture_json, likes_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, NULL, ?, 0, ?, ?)`,
    [
      'showcase-warm-couple',
      'system-showcase',
      '我们的暖光小屋',
      '把一起走过的微小瞬间，都变成摸得到的立牌和贴纸',
      'partner',
      'cream-wood',
      defaultFurnStr,
      now - 86400000 * 2,
      now - 86400000,
    ],
  );

  const items1 = [
    [
      'demo-item-polaroid',
      'showcase-warm-couple',
      '海边日落拍立得',
      'partner',
      '2025-08-19',
      '那天赶上末班公交去海边，风把头发吹得乱糟糟的，你按下快门的时候刚好落日掉进海里。这是我最舍不得放进抽屉的一张照片。',
      'demo:polaroid',
      null,
      260 / 310,
      'polaroid',
      'back-wall',
      -0.95,
      2.05,
      0,
      0.92,
      -0.06,
      '#F3B8A8',
    ],
    [
      'demo-item-ticket',
      'showcase-warm-couple',
      '《情书》重映电影票',
      'partner',
      '2025-02-14',
      '票根已经有点泛黄了，背面还留着你当时随手画的小太阳。虽然看完电影在街口冻得直跺脚，但手里那杯热可可甜到现在。',
      'demo:ticket',
      null,
      320 / 220,
      'diecut',
      'left-wall',
      0.3,
      2.02,
      0,
      0.85,
      0.05,
      '#C8DEC8',
    ],
    [
      'demo-item-bear',
      'showcase-warm-couple',
      '红围巾小熊玩偶',
      'partner',
      '2025-12-24',
      '在夜市抓了十二次才夹上来的小熊！你说以后加班回家晚了，就让它先替你在书桌上陪着我。',
      'demo:bear',
      null,
      260 / 300,
      'acrylic',
      'desk',
      0.18,
      0,
      -0.05,
      0.82,
      0.28,
      null,
    ],
    [
      'demo-item-mug',
      'showcase-warm-couple',
      '樱花粉热牛奶杯',
      'self',
      '2026-01-03',
      '给自己买的第一只手工陶瓷杯。提醒自己无论多忙，每天晚上都要给自己泡一杯热牛奶，好好爱自己。',
      'demo:mug',
      null,
      260 / 250,
      'diecut',
      'shelf',
      0.22,
      0,
      0,
      0.62,
      0,
      null,
    ],
  ];

  for (const row of items1) {
    db.run(
      `INSERT INTO room_items (
        id, room_id, title, love_target, date, story, image_key, audio_key,
        aspect_ratio, sticker_style, zone, pos_x, pos_y, pos_z, scale, rotation,
        tape_color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...row, now, now] as (string | number | null)[],
    );
  }

  db.run(
    `INSERT INTO rooms (id, owner_id, name, subtitle, love_target, theme_id, is_public, custom_glb_url, furniture_json, likes_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, NULL, ?, 0, ?, ?)`,
    [
      'showcase-starlight-base',
      'system-showcase',
      '星光与毛孩子基地',
      '追星的应援棒、团子的小项圈，都是让我发亮的小确幸',
      'idol',
      'starlight-oshi',
      defaultFurnStr,
      now - 36000000,
      now - 18000000,
    ],
  );

  const items2 = [
    [
      'demo-item-lightstick',
      'showcase-starlight-base',
      '第一场演唱会应援棒',
      'idol',
      '2025-10-05',
      '在体育场亮起一片星海的那一秒真的忍不住哭了。把应援棒做成立牌摆在屋里，每次疲惫的时候看一眼，就像又被充了满格电！',
      'demo:lightstick',
      null,
      220 / 320,
      'acrylic',
      'desk',
      0.05,
      0,
      0.05,
      0.92,
      0.2,
      null,
    ],
    [
      'demo-item-paw',
      'showcase-starlight-base',
      '团子的肉垫印章',
      'pet',
      '2025-11-11',
      '家里橘猫“团子”一岁生日按下的爪印纪念牌，按完之后它气鼓鼓地躲到沙发底下，用一根猫条才哄回来。',
      'demo:paw',
      null,
      1.0,
      'diecut',
      'back-wall',
      -0.85,
      2.0,
      0,
      0.8,
      -0.04,
      '#D8B4F8',
    ],
  ];

  for (const row of items2) {
    db.run(
      `INSERT INTO room_items (
        id, room_id, title, love_target, date, story, image_key, audio_key,
        aspect_ratio, sticker_style, zone, pos_x, pos_y, pos_z, scale, rotation,
        tape_color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...row, now, now] as (string | number | null)[],
    );
  }
}

/**
 * Seeds Showcase Room #1 ("阿毛的屋") purely using our 100% generic platform primitives:
 * official modular furniture + generic wall doorplate + user keepsake items + generic closing note.
 * Runs idempotently on existing production DBs without touching user data.
 */
const AMAO_SHOWCASE_ASPECT = 862 / 973; // polaroid-frame WebP textures (862x973)

/**
 * 阿毛的屋 — 8 items, each using a real keepsake photo rendered through the
 * app's built-in polaroid composition (frontend/public/assets/showcase/amao/*.webp).
 */
function buildAmaoShowcaseItemRows(): (string | number | null)[][] {
  const roomId = 'showcase-amao-room';
  const asset = (file: string) => `/assets/showcase/amao/${file}.webp`;
  return [
    [
      'amao-item-leash',
      roomId,
      '红色牵引绳与钥匙',
      'pet',
      '2024-06-12',
      '钥匙一响，你比我先到门口。这条褪了色的红绳，我一直挂在墙上没取下来。',
      asset('amao-03-leash-keys'),
      null,
      AMAO_SHOWCASE_ASPECT,
      'polaroid',
      'left-wall',
      0.85,
      1.92,
      0,
      0.82,
      -0.04,
      '#F3B8A8',
    ],
    [
      'amao-item-collar',
      roomId,
      '蓝项圈和铜名牌',
      'pet',
      '2024-09-03',
      '牌子上的电话，我到现在都没换。铜边磨得很亮，是你每天摇尾巴蹭出来的。',
      asset('amao-05-collar-tag'),
      null,
      AMAO_SHOWCASE_ASPECT,
      'polaroid',
      'desk',
      0.22,
      0,
      -0.36,
      0.68,
      0.28,
      null,
    ],
    [
      'amao-item-comb',
      roomId,
      '木柄梳子（卡着一撮毛）',
      'pet',
      '2025-01-18',
      '梳齿上还卡着一撮黄白毛，我一直舍不得清掉。',
      asset('amao-07-comb'),
      null,
      AMAO_SHOWCASE_ASPECT,
      'polaroid',
      'shelf',
      -0.35,
      0,
      0,
      0.6,
      0,
      null,
    ],
    [
      'amao-item-chew',
      roomId,
      '半根磨牙棒',
      'pet',
      '2025-02-26',
      '你就啃到一半。另一半我一直放在桌边，好像你睡醒还会过来叼走。',
      asset('amao-04-chew-stick'),
      null,
      AMAO_SHOWCASE_ASPECT,
      'polaroid',
      'desk',
      -0.22,
      0,
      0.35,
      0.62,
      -0.16,
      null,
    ],
    [
      'amao-item-food',
      roomId,
      '剩半袋狗粮',
      'pet',
      '2025-03-04',
      '只剩半袋了，袋口夹着木夹子。早过期了，还是放在墙角没舍得扔。',
      asset('amao-08-dog-food'),
      null,
      AMAO_SHOWCASE_ASPECT,
      'polaroid',
      'floor',
      -0.78,
      0,
      -0.65,
      0.7,
      0.2,
      null,
    ],
    [
      'amao-item-bowl',
      roomId,
      '满水的不锈钢碗',
      'pet',
      '2025-03-06',
      '每天早上替你换满一碗清水。现在碗还是满的，水面上映着窗。',
      asset('amao-01-water-bowl'),
      null,
      AMAO_SHOWCASE_ASPECT,
      'polaroid',
      'floor',
      -0.18,
      0,
      0.72,
      0.6,
      0.08,
      null,
    ],
    [
      'amao-item-softspot',
      roomId,
      '沙发上的坑',
      'pet',
      '2025-03-12',
      '沙发中间那个你趴出来的坑，我到现在都没坐回去。',
      asset('amao-02-sofa-dent'),
      null,
      AMAO_SHOWCASE_ASPECT,
      'polaroid',
      'back-wall',
      -1.72,
      2.06,
      0,
      0.74,
      -0.05,
      '#F4D58D',
    ],
    [
      'amao-item-bed',
      roomId,
      '塌下去的狗窝',
      'pet',
      '2025-03-15',
      '窝中间塌下去的那一块，是你睡了很多年留下的形状。',
      asset('amao-06-dog-bed'),
      null,
      AMAO_SHOWCASE_ASPECT,
      'polaroid',
      'back-wall',
      0.05,
      2.04,
      0,
      0.7,
      0.04,
      '#C8DEC8',
    ],
  ];
}

function insertShowcaseItemRows(db: Database, rows: (string | number | null)[][], now: number): void {
  for (const row of rows) {
    db.run(
      `INSERT INTO room_items (
        id, room_id, title, love_target, date, story, image_key, audio_key,
        aspect_ratio, sticker_style, zone, pos_x, pos_y, pos_z, scale, rotation,
        tape_color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...row, now, now] as (string | number | null)[],
    );
  }
}

/**
 * Seeds Showcase Room #1 ("阿毛的屋") purely using our 100% generic platform primitives:
 * official modular furniture + generic wall doorplate + real-photo keepsake items.
 * Runs idempotently on existing production DBs without touching user data.
 */
function seedAmaoShowcaseRoom(db: Database): void {
  const existing = db.exec(`SELECT COUNT(*) FROM rooms WHERE id = 'showcase-amao-room'`);
  const count = Number(existing[0]?.values[0]?.[0] ?? 0);
  if (count > 0) return;

  const now = Date.now();
  db.run(
    `INSERT OR IGNORE INTO users (id, phone_hash, phone_masked, nickname, is_guest, created_at)
     VALUES (?, NULL, ?, ?, 0, ?)`,
    ['system-showcase', '官方展馆', '爱物集屋官方', now],
  );

  const amaoFurniture: FurnitureInstance[] = [
    { id: 'f-sofa', catalogId: 'furn_sofa', position: [1.05, 0, -1.62], rotation: 0, scale: 1 },
    { id: 'f-coffee', catalogId: 'furn_coffee_table', position: [0.85, 0, 0.05], rotation: 0, scale: 1 },
    { id: 'f-desk', catalogId: 'furn_desk', position: [-1.85, 0, 0.92], rotation: 0, scale: 1 },
    { id: 'f-cabinet', catalogId: 'furn_cabinet', position: [-1.88, 0, -1.82], rotation: 0, scale: 1 },
    { id: 'f-petbed', catalogId: 'furn_pet_bed', position: [-0.45, 0, -1.55], rotation: 0.35, scale: 1.05 },
    { id: 'f-petbowl', catalogId: 'furn_pet_bowl', position: [-1.12, 0, -1.58], rotation: 0, scale: 1 },
    { id: 'f-rug', catalogId: 'furn_rug', position: [0.52, 0, 0.38], rotation: 0, scale: 1.05 },
    { id: 'f-plant', catalogId: 'furn_plant', position: [1.95, 0, 1.62], rotation: 0, scale: 1 },
    { id: 'f-corkboard', catalogId: 'furn_corkboard', position: [-0.92, 1.98, -2.37], rotation: 0, scale: 1 },
    { id: 'f-shelf', catalogId: 'furn_shelf', position: [-2.14, 1.52, -0.35], rotation: 0, scale: 1 },
  ];

  db.run(
    `INSERT INTO rooms (
      id, owner_id, name, subtitle, love_target, theme_id, is_public,
      custom_glb_url, furniture_json, likes_count, doorplate_style, closing_note,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, NULL, ?, 0, 'enamel', ?, ?, ?)`,
    [
      'showcase-amao-room',
      'system-showcase',
      '阿毛的屋',
      '不是“你看我爱它”，是它走了，这些东西我一样没扔',
      'pet',
      'cream-wood',
      JSON.stringify(amaoFurniture),
      '它没听懂过“我爱你”。它只知道，钥匙一响，我就会回来。',
      now - 86400000 * 3,
      now - 43200000,
    ],
  );

  insertShowcaseItemRows(db, buildAmaoShowcaseItemRows(), now);
}

/**
 * One-time upgrade for existing DBs: swap 阿毛的屋's old 2D cartoon stickers for the
 * real-photo polaroid keepsakes. Idempotent (skips once the new item set is present).
 */
function upgradeAmaoShowcaseItems(db: Database): void {
  const room = db.exec(`SELECT COUNT(*) FROM rooms WHERE id = 'showcase-amao-room'`);
  if (Number(room[0]?.values[0]?.[0] ?? 0) === 0) return;
  const done = db.exec(
    `SELECT COUNT(*) FROM room_items WHERE room_id = 'showcase-amao-room' AND id = 'amao-item-bowl'`,
  );
  if (Number(done[0]?.values[0]?.[0] ?? 0) > 0) return;

  const now = Date.now();
  db.run(`DELETE FROM room_items WHERE room_id = 'showcase-amao-room'`);
  insertShowcaseItemRows(db, buildAmaoShowcaseItemRows(), now);
}

/**
 * Seeds Showcase Room 《我的》 ("showcase-my-room"), the "老己" official showcase:
 * 8 personal keepsakes from everyday life, each with a concise memory note.
 * Static art lives in frontend/public/my-room/*.png (served at /my-room/...), cover at /my-room/cover.webp.
 * Idempotent: only inserts when the room id is missing, never touches user rooms.
 */
function seedMyShowcaseRoom(db: Database): void {
  const existing = db.exec(`SELECT COUNT(*) FROM rooms WHERE id = 'showcase-my-room'`);
  const count = Number(existing[0]?.values[0]?.[0] ?? 0);
  if (count > 0) return;

  const now = Date.now();
  db.run(
    `INSERT OR IGNORE INTO users (id, phone_hash, phone_masked, nickname, is_guest, created_at)
     VALUES (?, NULL, ?, ?, 0, ?)`,
    ['system-showcase', '官方展馆', '爱物集屋官方', now],
  );

  db.run(
    `INSERT INTO rooms (
      id, owner_id, name, subtitle, love_target, theme_id, is_public,
      custom_glb_url, furniture_json, likes_count, doorplate_style, closing_note, cover_key,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, NULL, ?, 0, 'terracotta', ?, ?, ?, ?)`,
    [
      'showcase-my-room',
      'system-showcase',
      '我的',
      '桌上的、墙上的，都是我的东西',
      'self',
      'cream-wood',
      JSON.stringify(DEFAULT_ROOM_FURNITURE),
      '没有人给我鼓掌。我自己给自己盖了一间屋。',
      'public:my-room/cover.webp',
      now - 86400000 * 2,
      now - 21600000,
    ],
  );

  const myItems = [
    [
      'my-item-cert',
      'showcase-my-room',
      '优秀奖证书',
      'self',
      '2025-06-18',
      '优秀奖。我也把它裱起来。',
      '/my-room/cert_award.png',
      null,
      560 / 420,
      'diecut',
      'back-wall',
      0.12,
      2.14,
      0,
      0.55,
      -0.03,
      '#F3B8A8',
    ],
    [
      'my-item-cet',
      'showcase-my-room',
      '四六级成绩单',
      'self',
      '2026-02-26',
      '四级、六级都过了。真题，我一本没扔。',
      '/my-room/cet_both.png',
      null,
      876 / 348,
      'diecut',
      'shelf',
      0.28,
      0,
      0,
      0.46,
      0,
      null,
    ],
    [
      'my-item-bib',
      'showcase-my-room',
      '半马号码布',
      'self',
      '2026-04-12',
      '2 小时 41 分。最后一名也跑完了。',
      '/my-room/bib.png',
      null,
      460 / 320,
      'diecut',
      'left-wall',
      0.72,
      2.08,
      0,
      0.46,
      -0.03,
      '#F4D58D',
    ],
    [
      'my-item-exam',
      'showcase-my-room',
      '61 分的补考卷',
      'self',
      '2025-07-02',
      '过了。我请自己吃了顿火锅。',
      '/my-room/exam_61.png',
      null,
      460 / 340,
      'diecut',
      'desk',
      -0.62,
      0,
      -0.28,
      0.34,
      0.08,
      null,
    ],
    [
      'my-item-manuscript',
      'showcase-my-room',
      '退稿信和改了七遍的稿子',
      'self',
      '2025-04-12',
      '初稿也留着。',
      '/my-room/manuscript.png',
      null,
      522 / 795,
      'diecut',
      'desk',
      0.02,
      0,
      -0.3,
      0.44,
      -0.1,
      null,
    ],
    [
      'my-item-ticket',
      'showcase-my-room',
      '没考上的准考证',
      'self',
      '2025-06-07',
      '差 9 分。我留着它。',
      '/my-room/admit_ticket.png',
      null,
      320 / 440,
      'diecut',
      'desk',
      0.62,
      0,
      -0.2,
      0.34,
      0.12,
      null,
    ],
    [
      'my-item-badge',
      'showcase-my-room',
      '第一份工牌',
      'self',
      '2025-07-15',
      '第一笔钱。给妈买了条围巾。',
      '/my-room/badge.png',
      null,
      280 / 420,
      'acrylic',
      'shelf',
      -0.55,
      0,
      0,
      0.44,
      0,
      null,
    ],
    [
      'my-item-photo',
      'showcase-my-room',
      '小时候的照片',
      'self',
      '2012-06-01',
      '五岁。那时候还不用给自己鼓掌。',
      '/my-room/childhood_photo.png',
      null,
      400 / 500,
      'polaroid',
      'back-wall',
      -0.95,
      2.02,
      0,
      0.86,
      -0.05,
      '#F4D58D',
    ],
  ];

  for (const row of myItems) {
    db.run(
      `INSERT INTO room_items (
        id, room_id, title, love_target, date, story, image_key, audio_key,
        aspect_ratio, sticker_style, zone, pos_x, pos_y, pos_z, scale, rotation,
        tape_color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...row, now, now] as (string | number | null)[],
    );
  }
}

/**
 * Seeds a few warm, hand-written guestbook notes on the official showcase rooms (idempotent by fixed id).
 * Keeps the Blessing Wall from looking empty on first visit while real visitors add their own notes.
 */
function seedShowcaseGuestbook(db: Database): void {
  const now = Date.now();
  const HOUR = 60 * 60 * 1000;
  // [id, room_id, author_name, content, createdAt]
  const seeds: [string, string, string, string, number][] = [
    [
      'msg-seed-my-1',
      'showcase-my-room',
      '老己的老朋友',
      '给自己盖一间屋，这件事本身就很酷。',
      now - 4 * HOUR,
    ],
  ];
  for (const [id, roomId, authorName, content, createdAt] of seeds) {
    const exists = db.exec('SELECT 1 FROM rooms WHERE id = ? LIMIT 1', [roomId]);
    if (!exists.length || !exists[0].values.length) continue;
    db.run(
      `INSERT OR IGNORE INTO room_messages (id, room_id, author_id, author_name, content, created_at)
       VALUES (?, ?, 'seed-guest', ?, ?, ?)`,
      [id, roomId, authorName, content, createdAt],
    );
  }
}
