export type RoomThemeId = 'cream-wood' | 'starlight-oshi' | 'midnight-study';

export type DoorplateStyle = 'wood' | 'brass' | 'enamel' | 'slate' | 'blue' | 'terracotta';

export type CameraMode = 'global' | 'first-person';

/** 房间昼夜氛围（对应 Godot 版的昼/夜切换） */
export type TimeOfDay = 'day' | 'night';

export type LoveTarget =
  | 'partner'
  | 'self'
  | 'family'
  | 'pet'
  | 'idol'
  | 'character'
  | 'friend'
  | 'other';

export type StickerStyle = 'diecut' | 'acrylic' | 'polaroid';

export type SurfaceZone =
  | 'back-wall'
  | 'left-wall'
  | 'desk'
  | 'coffee-table'
  | 'bed'
  | 'shelf'
  | 'floor';

export type AppView = 'landing' | 'lobby' | 'house' | 'room';

export interface AuthUser {
  id: string;
  nickname: string;
  phoneMasked: string;
  isGuest: boolean;
}

export interface FurnitureInstance {
  id: string;
  catalogId: string;
  position: [number, number, number];
  rotation: number;
  scale: number;
  color?: string;
}

export interface UserAsset {
  id: string;
  title: string;
  loveTarget: LoveTarget;
  imageKey: string;
  imageUrl: string;
  aspectRatio: number;
  stickerStyle: StickerStyle;
  createdAt: number;
}

export interface RoomItem {
  id: string;
  title: string;
  loveTarget: LoveTarget;
  date: string;
  story: string;
  imageKey?: string;
  imageUrl: string;
  aspectRatio: number;
  stickerStyle: StickerStyle;
  zone: SurfaceZone;
  position: [number, number, number];
  scale: number;
  rotation: number;
  /** 水平面垂直抬高/悬浮偏移（米，0=紧贴表面；贴墙时忽略） */
  elevation?: number;
  /** 水平面后仰倾斜角（弧度 0=直立 ~ π/2=平躺；缺省时床面默认平躺，其他面默认直立；贴墙时忽略） */
  tilt?: number;
  audioKey?: string;
  audioUrl?: string;
  tapeColor?: string;
  createdAt: number;
}

export interface RoomSummary {
  id: string;
  ownerId: string;
  ownerNickname: string;
  isOwner: boolean;
  name: string;
  subtitle: string;
  loveTarget: LoveTarget;
  themeId: RoomThemeId;
  isPublic: boolean;
  likesCount: number;
  doorplateStyle?: DoorplateStyle;
  closingNote?: string;
  rewardText?: string;
  viaShareLink?: boolean;
  completionsCount?: number;
  shareEnabled?: boolean;
  shareToken?: string;
  coverUrl?: string;
  /** 屋主是否给这间房选了歌（黑胶唱片机） */
  hasMusic?: boolean;
  /** Only present in the public lobby feed when a room has no cover yet: up to 3 item images to preview. */
  previewItems?: string[];
  itemCount: number;
  createdAt: number;
}

export interface RoomCompletionRecord {
  id: string;
  visitorName: string;
  note: string;
  topItemTitle: string;
  topItemSeconds: number;
  rewardSnapshot: string;
  claimCode: string;
  createdAt: number;
}

export interface RoomMusicMeta {
  source: 'upload' | 'online';
  title: string;
  artist?: string;
  coverUrl?: string;
  previewUrl?: string;
}

export interface OnlineMusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  previewUrl: string;
  durationSec: number;
}

export interface RoomData {
  id: string;
  ownerId?: string;
  ownerNickname?: string;
  isOwner?: boolean;
  name: string;
  subtitle: string;
  loveTarget: LoveTarget;
  themeId: RoomThemeId;
  isPublic: boolean;
  likesCount?: number;
  doorplateStyle?: DoorplateStyle;
  closingNote?: string;
  rewardText?: string;
  viaShareLink?: boolean;
  completionsCount?: number;
  shareEnabled?: boolean;
  shareToken?: string;
  coverKey?: string;
  coverUrl?: string;
  /** 黑胶唱片机里屋主换上的自己的歌（OSS 对象键 / 签名播放地址或在线试听） */
  musicKey?: string;
  musicUrl?: string;
  musicMeta?: RoomMusicMeta;
  furniture?: FurnitureInstance[];
  customGlbUrl?: string;
  items: RoomItem[];
  createdAt: number;
}

/** 纪念日时间胶囊：到解锁日之前只显示倒计时，内容由后端保密 */
export interface RoomCapsule {
  id: string;
  title: string;
  authorName?: string;
  createdAt: number;
  unlockAt: number;
  unlocked: boolean;
  /** 仅 unlocked 时返回 */
  content?: string;
  canDelete?: boolean;
}

export interface ThemeNightPalette {
  /** 夜晚背景渐变（CSS） */
  bgGradient: string;
  /** 窗外夜空颜色 */
  windowSkyColor: string;
  /** 窗边洒进室内的月色 / 光晕 */
  windowGlowColor: string;
  /** 夜间环境光颜色 */
  ambientColor: string;
  /** 夜间主光（月光）颜色 */
  sunColor: string;
  /** 夜间漂浮光尘颜色 */
  particleColor: string;
}

export interface ThemeConfig {
  id: RoomThemeId;
  name: string;
  tagline: string;
  badgeColor: string;
  bgGradient: string;
  fogColor: string;
  wallColor: string;
  wallAccentColor: string;
  floorColor: string;
  floorPlankColor: string;
  woodColor: string;
  woodDarkColor: string;
  rugColor: string;
  rugRimColor: string;
  bedFrameColor: string;
  bedSheetColor: string;
  pillowColor: string;
  corkColor: string;
  windowSkyColor: string;
  ambientIntensity: number;
  ambientColor: string;
  sunColor: string;
  sunIntensity: number;
  lampColor: string;
  lampIntensity: number;
  particleColor: string;
  isDark: boolean;
  /** 切换到「夜晚」时的调色板 */
  night: ThemeNightPalette;
}

export const LOVE_TARGET_META: Record<
  LoveTarget,
  { label: string; emoji: string; chipClass: string }
> = {
  partner: {
    label: '爱人',
    emoji: '❤️',
    chipClass: 'bg-rose-100/90 text-rose-700 border-rose-200',
  },
  self: {
    label: '老己',
    emoji: '🌿',
    chipClass: 'bg-emerald-100/90 text-emerald-700 border-emerald-200',
  },
  family: {
    label: '家人',
    emoji: '🏡',
    chipClass: 'bg-amber-100/90 text-amber-800 border-amber-200',
  },
  pet: {
    label: '宠物',
    emoji: '🐾',
    chipClass: 'bg-orange-100/90 text-orange-700 border-orange-200',
  },
  idol: {
    label: '偶像',
    emoji: '✨',
    chipClass: 'bg-violet-100/90 text-violet-700 border-violet-200',
  },
  character: {
    label: '虚拟角色',
    emoji: '🎮',
    chipClass: 'bg-indigo-100/90 text-indigo-700 border-indigo-200',
  },
  friend: {
    label: '朋友',
    emoji: '🎈',
    chipClass: 'bg-sky-100/90 text-sky-700 border-sky-200',
  },
  other: {
    label: '其他',
    emoji: '📦',
    chipClass: 'bg-stone-100/90 text-stone-700 border-stone-200',
  },
};

export const SURFACE_ZONE_META: Record<
  SurfaceZone,
  { label: string; desc: string; isWall: boolean }
> = {
  'back-wall': { label: '主展示墙', desc: '贴在窗旁软木墙 / 墙面', isWall: true },
  'left-wall': { label: '左侧记忆墙', desc: '贴在书桌上方墙面', isWall: true },
  desk: { label: '书桌台面', desc: '立牌摆在暖光书桌上', isWall: false },
  'coffee-table': { label: '原木茶几', desc: '立牌摆在矮茶几台面上', isWall: false },
  bed: { label: '床上平放', desc: '平铺躺在柔软床面上', isWall: false },
  shelf: { label: '壁挂展架', desc: '立牌摆在悬浮木展架上', isWall: false },
  floor: { label: '地毯角落', desc: '大号立牌立在编织地毯旁', isWall: false },
};

/** 访客祝福墙（留言）单条记录 */
export interface RoomMessage {
  id: string;
  authorName: string;
  content: string;
  createdAt: number;
  /** 是否由屋主本人留下 */
  fromOwner?: boolean;
  /** 当前访客是否有权删除（屋主可删全部，作者可删自己的） */
  canDelete?: boolean;
}
