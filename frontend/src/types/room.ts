export type RoomThemeId = 'cream-wood' | 'starlight-oshi' | 'midnight-study';

export type LoveTarget = 'partner' | 'self' | 'family' | 'pet' | 'idol' | 'friend';

export type StickerStyle = 'diecut' | 'acrylic' | 'polaroid';

export type SurfaceZone = 'back-wall' | 'left-wall' | 'desk' | 'shelf' | 'floor';

export interface AuthUser {
  id: string;
  nickname: string;
  phoneMasked: string;
  isGuest: boolean;
}

export interface RoomItem {
  id: string;
  title: string;
  loveTarget: LoveTarget;
  date: string;
  story: string;
  /** Persistent OSS objectKey (or demo:xxx) stored in DB */
  imageKey?: string;
  /** Hydrated presigned GET URL or data URL for rendering */
  imageUrl: string;
  /** Natural width / height ratio to preserve exact physical proportions */
  aspectRatio: number;
  stickerStyle: StickerStyle;
  zone: SurfaceZone;
  /** Local coordinates inside the chosen zone */
  position: [number, number, number];
  /** Uniform scale multiplier */
  scale: number;
  /** Tilt or Y-axis rotation in radians */
  rotation: number;
  /** Persistent OSS audio objectKey */
  audioKey?: string;
  /** Hydrated presigned GET URL or data URL for voice playback */
  audioUrl?: string;
  /** Optional washi tape accent color for wall items */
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
  itemCount: number;
  createdAt: number;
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
  /** Optional custom Blender-exported GLB room path */
  customGlbUrl?: string;
  items: RoomItem[];
  createdAt: number;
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
}

export const LOVE_TARGET_META: Record<
  LoveTarget,
  { label: string; emoji: string; chipClass: string }
> = {
  partner: {
    label: '致爱人',
    emoji: '💌',
    chipClass: 'bg-rose-100/90 text-rose-700 border-rose-200',
  },
  self: {
    label: '爱自己',
    emoji: '🌿',
    chipClass: 'bg-emerald-100/90 text-emerald-700 border-emerald-200',
  },
  family: {
    label: '致家人',
    emoji: '🏡',
    chipClass: 'bg-amber-100/90 text-amber-800 border-amber-200',
  },
  pet: {
    label: '致毛孩子',
    emoji: '🐾',
    chipClass: 'bg-orange-100/90 text-orange-700 border-orange-200',
  },
  idol: {
    label: '致星光',
    emoji: '✨',
    chipClass: 'bg-violet-100/90 text-violet-700 border-violet-200',
  },
  friend: {
    label: '致挚友',
    emoji: '🎈',
    chipClass: 'bg-sky-100/90 text-sky-700 border-sky-200',
  },
};

export const SURFACE_ZONE_META: Record<
  SurfaceZone,
  { label: string; desc: string; isWall: boolean }
> = {
  'back-wall': { label: '主展示墙', desc: '贴在窗旁软木墙 / 墙面', isWall: true },
  'left-wall': { label: '左侧记忆墙', desc: '贴在书桌上方墙面', isWall: true },
  desk: { label: '书桌台面', desc: '立牌摆在暖光书桌上', isWall: false },
  shelf: { label: '壁挂展架', desc: '立牌摆在悬浮木展架上', isWall: false },
  floor: { label: '地毯角落', desc: '大号立牌立在编织地毯旁', isWall: false },
};
