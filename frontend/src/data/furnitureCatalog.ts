import { DoorplateStyle, FurnitureInstance, LoveTarget, RoomThemeId } from '../types/room';

export interface FurnitureCatalogItem {
  id: string;
  name: string;
  emoji: string;
  category: 'floor' | 'wall';
  glbFile: string;
  defaultPosition: [number, number, number];
  defaultRotation: number;
  desc: string;
  interactiveHint?: string;
}

export const FURNITURE_COLOR_PALETTE: { id: string; label: string; hex?: string; swatch: string }[] = [
  { id: 'original', label: '原色', hex: undefined, swatch: 'linear-gradient(135deg,#E7D5C0,#C59B72)' },
  { id: 'cream', label: '奶白', hex: '#F3ECE1', swatch: '#F3ECE1' },
  { id: 'oak', label: '原木', hex: '#CFA477', swatch: '#CFA477' },
  { id: 'walnut', label: '胡桃', hex: '#7A553E', swatch: '#7A553E' },
  { id: 'mist-blue', label: '雾蓝', hex: '#94B0C7', swatch: '#94B0C7' },
  { id: 'sage', label: '松绿', hex: '#93AF90', swatch: '#93AF90' },
  { id: 'terracotta', label: '陶土', hex: '#D8836C', swatch: '#D8836C' },
  { id: 'blush', label: '藕粉', hex: '#E6B4AE', swatch: '#E6B4AE' },
  { id: 'charcoal', label: '炭灰', hex: '#585A63', swatch: '#585A63' },
];

export const DOORPLATE_STYLES: {
  id: DoorplateStyle;
  label: string;
  bg: string;
  border: string;
  text: string;
}[] = [
  { id: 'wood', label: '原木', bg: '#C69564', border: '#8C623D', text: '#FFF8EE' },
  { id: 'brass', label: '黄铜', bg: '#D6B162', border: '#8D6E2D', text: '#342412' },
  { id: 'enamel', label: '搪瓷', bg: '#FAF7F0', border: '#3B5E7A', text: '#26445C' },
  { id: 'slate', label: '黑板', bg: '#2F333A', border: '#6A5B4B', text: '#F4F1E8' },
  { id: 'blue', label: '雾蓝', bg: '#7E9BB2', border: '#4F6C82', text: '#FFFDF8' },
  { id: 'terracotta', label: '陶土', bg: '#C86D57', border: '#8E4433', text: '#FFF7EE' },
];

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  {
    id: 'furn_bed',
    name: '奶油针织床',
    emoji: '🛏️',
    category: 'floor',
    glbFile: 'furn_bed.glb',
    defaultPosition: [1.18, 0, -1.52],
    defaultRotation: 0,
    desc: '带褶皱毛毯、三只抱枕与毛绒拖鞋',
    interactiveHint: '点一下进入 / 退出晚安模式',
  },
  {
    id: 'furn_sofa',
    name: '布艺双人沙发',
    emoji: '🛋️',
    category: 'floor',
    glbFile: 'furn_sofa.glb',
    defaultPosition: [1.05, 0, -1.62],
    defaultRotation: 0,
    desc: '柔软奶油布艺沙发与撞色抱枕',
    interactiveHint: '点一下进入 / 退出晚安模式',
  },
  {
    id: 'furn_coffee_table',
    name: '原木矮茶几',
    emoji: '🪵',
    category: 'floor',
    glbFile: 'furn_coffee_table.glb',
    defaultPosition: [0.85, 0, 0.05],
    defaultRotation: 0,
    desc: '北欧斜腿双层橡木茶几',
  },
  {
    id: 'furn_desk',
    name: '暖灯书桌',
    emoji: '🪑',
    category: 'floor',
    glbFile: 'furn_desk.glb',
    defaultPosition: [-1.85, 0, 0.88],
    defaultRotation: 0,
    desc: '北欧橡木书桌 + 可点按开关的蘑菇暖光台灯',
    interactiveHint: '点台灯可开关暖光',
  },
  {
    id: 'furn_chair',
    name: '曲木软垫椅',
    emoji: '💺',
    category: 'floor',
    glbFile: 'furn_chair.glb',
    defaultPosition: [-1.02, 0, 1.04],
    defaultRotation: 0,
    desc: '圆润弧形靠背曲木椅',
  },
  {
    id: 'furn_nightstand',
    name: '黑胶床头柜',
    emoji: '🎵',
    category: 'floor',
    glbFile: 'furn_nightstand.glb',
    defaultPosition: [2.02, 0, -0.48],
    defaultRotation: 0,
    desc: '复古黑胶唱片机 + 原木边柜',
    interactiveHint: '点击可放黑胶旋转',
  },
  {
    id: 'furn_cabinet',
    name: '干花储物柜',
    emoji: '🏺',
    category: 'floor',
    glbFile: 'furn_cabinet.glb',
    defaultPosition: [-1.94, 0, -1.86],
    defaultRotation: 0,
    desc: '双门原木储物柜 + 陶瓶干花',
  },
  {
    id: 'furn_rug',
    name: '编织圆地毯',
    emoji: '🧶',
    category: 'floor',
    glbFile: 'furn_rug.glb',
    defaultPosition: [0.38, 0, 0.58],
    defaultRotation: 0,
    desc: '手工三色编织圆地毯',
  },
  {
    id: 'furn_pouf',
    name: '针织懒人垫',
    emoji: '☁️',
    category: 'floor',
    glbFile: 'furn_pouf.glb',
    defaultPosition: [-0.42, 0, 1.62],
    defaultRotation: 0,
    desc: '蓬松棱纹坐垫',
  },
  {
    id: 'furn_pet_bed',
    name: '暖绒宠物窝',
    emoji: '🐾',
    category: 'floor',
    glbFile: 'furn_pet_bed.glb',
    defaultPosition: [-0.45, 0, -1.55],
    defaultRotation: 0.35,
    desc: '厚实软垫宠物小窝与小靠枕',
    interactiveHint: '点一下冒出几颗小爱心',
  },
  {
    id: 'furn_pet_bowl',
    name: '陶瓷清水碗',
    emoji: '💧',
    category: 'floor',
    glbFile: 'furn_pet_bowl.glb',
    defaultPosition: [-1.12, 0, -1.58],
    defaultRotation: 0,
    desc: '橡木底托 + 手工陶瓷清水碗',
    interactiveHint: '点击泛起换水涟漪',
  },
  {
    id: 'furn_plant',
    name: '琴叶榕盆栽',
    emoji: '🪴',
    category: 'floor',
    glbFile: 'furn_plant.glb',
    defaultPosition: [1.92, 0, 1.62],
    defaultRotation: 0,
    desc: '陶盆多叶片手工雕塑绿植',
  },
  {
    id: 'furn_corkboard',
    name: '串灯软木板',
    emoji: '📌',
    category: 'wall',
    glbFile: 'furn_corkboard.glb',
    defaultPosition: [-0.92, 1.98, -2.37],
    defaultRotation: 0,
    desc: '挂墙记忆软木板 + 暖光小串灯',
    interactiveHint: '点串灯切换 常亮 / 呼吸 / 熄灭',
  },
  {
    id: 'furn_shelf',
    name: '悬浮木展架',
    emoji: '📚',
    category: 'wall',
    glbFile: 'furn_shelf.glb',
    defaultPosition: [-2.14, 1.52, -0.35],
    defaultRotation: 0,
    desc: '壁挂橡木展架 + 书籍与垂蔓绿植',
  },
];

export const FURNITURE_BY_ID: Record<string, FurnitureCatalogItem> = Object.fromEntries(
  FURNITURE_CATALOG.map((item) => [item.id, item]),
);

const DEFAULT_STARTER_IDS = new Set([
  'furn_bed',
  'furn_desk',
  'furn_chair',
  'furn_nightstand',
  'furn_cabinet',
  'furn_rug',
  'furn_pouf',
  'furn_plant',
  'furn_corkboard',
  'furn_shelf',
]);

export const DEFAULT_ROOM_FURNITURE: FurnitureInstance[] = FURNITURE_CATALOG.filter((c) =>
  DEFAULT_STARTER_IDS.has(c.id),
).map((c) => ({
  id: `f-${c.id.replace('furn_', '')}`,
  catalogId: c.id,
  position: [...c.defaultPosition] as [number, number, number],
  rotation: c.defaultRotation,
  scale: 1,
}));

export type RoomLayoutTemplateId = 'classic' | 'living' | 'pet' | 'oshi' | 'study' | 'empty';

export interface RoomLayoutTemplate {
  id: RoomLayoutTemplateId;
  name: string;
  desc: string;
  emoji: string;
  /** 场景预设自带的氛围与身份，建房时一键带出，仍可再手动改 */
  themeId?: RoomThemeId;
  loveTarget?: LoveTarget;
  doorplateStyle?: DoorplateStyle;
  suggestedName?: string;
  suggestedSubtitle?: string;
  isDanger?: boolean;
  build: () => FurnitureInstance[];
}

function buildPresetFromIds(ids: string[]): FurnitureInstance[] {
  const idSet = new Set(ids);
  return FURNITURE_CATALOG.filter((c) => idSet.has(c.id)).map((c) => ({
    id: `f-${c.id.replace('furn_', '')}-${Math.random().toString(36).slice(2, 5)}`,
    catalogId: c.id,
    position: [...c.defaultPosition] as [number, number, number],
    rotation: c.defaultRotation,
    scale: 1,
  }));
}

/**
 * 场景预设：建房时选一个，房间从第一天起就有自己的主题、家具与门牌，
 * 避免世界大厅里所有新房间共用同一套布局而看起来千篇一律。
 * 装修时「使用模板」菜单复用同一份数据。
 */
export const ROOM_LAYOUT_TEMPLATES: RoomLayoutTemplate[] = [
  {
    id: 'classic',
    name: '经典精装',
    desc: '床、书桌、展架、黑胶柜与绿植',
    emoji: '🏠',
    themeId: 'cream-wood',
    loveTarget: 'partner',
    doorplateStyle: 'wood',
    suggestedName: '我们的小屋',
    suggestedSubtitle: '把日子里的细碎都收进来',
    build: () =>
      DEFAULT_ROOM_FURNITURE.map((f) => ({
        ...f,
        position: [...f.position] as [number, number, number],
      })),
  },
  {
    id: 'living',
    name: '温馨客厅',
    desc: '双人沙发、矮茶几、懒人垫与黑胶柜',
    emoji: '🛋️',
    themeId: 'cream-wood',
    loveTarget: 'family',
    doorplateStyle: 'terracotta',
    suggestedName: '团圆客厅',
    suggestedSubtitle: '一家人窝在一起的那些晚上',
    build: () =>
      buildPresetFromIds([
        'furn_sofa',
        'furn_coffee_table',
        'furn_nightstand',
        'furn_cabinet',
        'furn_rug',
        'furn_pouf',
        'furn_plant',
        'furn_corkboard',
        'furn_shelf',
      ]),
  },
  {
    id: 'pet',
    name: '萌宠小窝',
    desc: '经典卧室 + 宠物窝与陶瓷清水碗',
    emoji: '🐾',
    themeId: 'cream-wood',
    loveTarget: 'pet',
    doorplateStyle: 'enamel',
    suggestedName: '宠物小窝',
    suggestedSubtitle: '把和宠物有关的小物都收在这里',
    build: () =>
      buildPresetFromIds([
        'furn_bed',
        'furn_desk',
        'furn_chair',
        'furn_pet_bed',
        'furn_pet_bowl',
        'furn_rug',
        'furn_plant',
        'furn_corkboard',
        'furn_shelf',
      ]),
  },
  {
    id: 'oshi',
    name: '星光珍藏屋',
    desc: '展柜、软木板与一整面星光痛墙',
    emoji: '✨',
    themeId: 'starlight-oshi',
    loveTarget: 'idol',
    doorplateStyle: 'blue',
    suggestedName: '给星星的展柜',
    suggestedSubtitle: '每一张小卡、每一场奔赴都值得被摆好',
    build: () =>
      buildPresetFromIds([
        'furn_cabinet',
        'furn_shelf',
        'furn_corkboard',
        'furn_desk',
        'furn_nightstand',
        'furn_bed',
        'furn_rug',
        'furn_pouf',
        'furn_plant',
      ]),
  },
  {
    id: 'study',
    name: '午夜台灯屋',
    desc: '书桌、椅子、书架与一盏不关的灯',
    emoji: '📖',
    themeId: 'midnight-study',
    loveTarget: 'self',
    doorplateStyle: 'brass',
    suggestedName: '留给自己的深夜',
    suggestedSubtitle: '台灯亮着的时候，才敢把心事摊开',
    build: () =>
      buildPresetFromIds([
        'furn_desk',
        'furn_chair',
        'furn_shelf',
        'furn_nightstand',
        'furn_bed',
        'furn_rug',
        'furn_plant',
        'furn_corkboard',
      ]),
  },
  {
    id: 'empty',
    name: '清空全部家具',
    desc: '恢复为空白房间，从零自由摆放',
    emoji: '🧹',
    isDanger: true,
    build: () => [],
  },
];

/**
 * In production (https://aw.rcc320.com), 3D GLB models redirect directly to
 * Aliyun Hangzhou OSS (0 server bandwidth!). In local Vite dev, serves instantaneously from /models/.
 */
export function getModelUrl(filename: string): string {
  return import.meta.env.PROD ? `/api/assets/models/${filename}` : `/models/${filename}`;
}
