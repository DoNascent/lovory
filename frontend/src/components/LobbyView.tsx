import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  Flame,
  Heart,
  Home,
  Search,
  X,
} from 'lucide-react';
import {
  LOVE_TARGET_META,
  LoveTarget,
  RoomSummary,
  RoomThemeId,
} from '../types/room';
import { ROOM_THEMES } from '../data/themes';
import { OSS_IMG_CORS } from '../utils/api';
import { MeadowMood } from './MeadowHomeScene';

interface LobbyViewProps {
  rooms: RoomSummary[];
  likedIds: Set<string>;
  meadowMood: MeadowMood;
  onOpenRoom: (id: string) => void;
  onLikeRoom: (id: string) => void;
  onGoMyHouse: () => void;
}

const PREVIEW_TILE_POSES: Record<number, { r: number; y: number }[]> = {
  1: [{ r: -3, y: 0 }],
  2: [
    { r: -6, y: 4 },
    { r: 5, y: -2 },
  ],
  3: [
    { r: -8, y: 6 },
    { r: -1, y: -5 },
    { r: 8, y: 6 },
  ],
};

const THEME_WATERMARK: Record<RoomThemeId, string> = {
  'cream-wood': '暖',
  'starlight-oshi': '星',
  'midnight-study': '夜',
};

const RoomPreviewMedia: React.FC<{ room: RoomSummary }> = ({ room }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [failedPreviews, setFailedPreviews] = useState<Record<string, boolean>>({});
  const theme = ROOM_THEMES[room.themeId] || ROOM_THEMES['cream-wood'];
  const targetMeta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
  const showRealCover = Boolean(room.coverUrl && !imgFailed);
  const previews = (room.previewItems || []).filter((src) => !failedPreviews[src]).slice(0, 3);
  const hasPreviews = !showRealCover && previews.length > 0;
  const poses = PREVIEW_TILE_POSES[previews.length] || PREVIEW_TILE_POSES[3];

  useEffect(() => {
    setImgFailed(false);
  }, [room.coverUrl]);

  useEffect(() => {
    setFailedPreviews({});
  }, [room.id]);

  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#ECE1D2]">
      {!showRealCover && (
        <span
          className="pointer-events-none absolute -bottom-10 -right-2 select-none font-serif text-[132px] font-bold leading-none opacity-[0.09]"
          style={{ color: theme.badgeColor }}
        >
          {THEME_WATERMARK[theme.id as RoomThemeId] || '爱'}
        </span>
      )}
      {showRealCover ? (
        <img
          src={room.coverUrl}
          alt={`${room.name} 3D 房间实景预览`}
          loading="lazy"
          crossOrigin={OSS_IMG_CORS}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
      ) : hasPreviews ? (
        <div
          className="relative flex h-full w-full flex-col items-center justify-center gap-2.5 p-4"
          style={{ background: theme.bgGradient }}
        >
          <div className="flex items-center justify-center">
            {previews.map((src, i) => (
              <div
                key={`${src}-${i}`}
                className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/90 bg-white p-2 shadow-[0_10px_22px_rgba(60,40,25,0.22)] sm:h-[102px] sm:w-[102px]"
                style={{
                  marginLeft: i === 0 ? 0 : -14,
                  transform: `rotate(${poses[i]?.r ?? 0}deg) translateY(${poses[i]?.y ?? 0}px)`,
                  zIndex: previews.length === 3 ? [1, 3, 2][i] : i + 1,
                }}
              >
                <img
                  src={src}
                  alt=""
                  loading="lazy"
                  crossOrigin={OSS_IMG_CORS}
                  onError={() => setFailedPreviews((prev) => ({ ...prev, [src]: true }))}
                  className="h-full w-full object-contain"
                />
              </div>
            ))}
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${
              theme.isDark ? 'bg-white/15 text-[#F8EFE6]' : 'bg-white/80 text-[#5A4A40]'
            }`}
          >
            {theme.name} · 3D 微缩小屋
          </span>
        </div>
      ) : (
        <div
          className="relative flex h-full w-full flex-col items-center justify-center gap-2 p-4"
          style={{ background: theme.bgGradient }}
        >
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ${
              theme.isDark ? 'bg-white/15 text-[#F8EFE6]' : 'bg-white/85 text-[#C97A64]'
            }`}
          >
            <Home className="h-6 w-6" />
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${
              theme.isDark ? 'bg-white/15 text-[#F8EFE6]' : 'bg-white/80 text-[#5A4A40]'
            }`}
          >
            {theme.name} · 3D 微缩小屋
          </span>
          <span
            className={`text-[10px] font-medium ${
              theme.isDark ? 'text-white/70' : 'text-[#7A675B]'
            }`}
          >
            进去看看这间 3D 小屋
          </span>
        </div>
      )}

      {/* Subtle bottom vignette for crisp overlay text */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />

      {/* Top-left: Minimal love target pill */}
      <span
        className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold shadow-sm backdrop-blur-md ${targetMeta.chipClass}`}
      >
        <span>{targetMeta.emoji}</span>
        <span>{targetMeta.label}</span>
      </span>

      {/* Top-right: theme name + a small badge for rooms with a song / completion count */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-1">
        <span className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white/95 shadow-sm backdrop-blur-md">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: theme.badgeColor }}
          />
          {theme.name}
        </span>
        {room.hasMusic && (
          <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-[#3A2E28] shadow-sm backdrop-blur-md">
            🎵 有歌
          </span>
        )}
      </div>

      {/* Bottom row over 3D snapshot */}
      <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between">
        <span className="rounded-full bg-black/40 px-2.5 py-0.5 text-[10px] font-medium text-white/95 backdrop-blur-md">
          {room.itemCount} 件爱物
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#3A2E28] shadow-sm backdrop-blur-md transition group-hover:bg-[#D97B66] group-hover:text-white">
          推门参观 <ArrowRight className="h-3 w-3" />
        </span>
      </div>
    </div>
  );
};

export const LobbyView: React.FC<LobbyViewProps> = ({
  rooms,
  likedIds,
  meadowMood,
  onOpenRoom,
  onLikeRoom,
  onGoMyHouse,
}) => {
  const [filter, setFilter] = useState<'all' | LoveTarget>('all');
  const [themeFilter, setThemeFilter] = useState<'all' | RoomThemeId>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'latest'>('popular');

  const filteredRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rooms.filter((r) => {
      if (filter !== 'all' && r.loveTarget !== filter) return false;
      if (themeFilter !== 'all' && r.themeId !== themeFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.ownerNickname || '').toLowerCase().includes(q) ||
        (r.subtitle || '').toLowerCase().includes(q) ||
        (ROOM_THEMES[r.themeId]?.name || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'latest') return (b.createdAt || 0) - (a.createdAt || 0);
      return (b.likesCount || 0) - (a.likesCount || 0) || (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [rooms, filter, themeFilter, query, sortBy]);

  const backdropStyle =
    meadowMood === 'night'
      ? 'bg-gradient-to-b from-[#0A1024]/65 via-[#0E1730]/55 to-[#090F22]/70'
      : meadowMood === 'golden'
        ? 'bg-gradient-to-b from-[#2A1914]/45 via-[#261813]/35 to-[#1E1410]/50'
        : 'bg-gradient-to-b from-[#172C38]/40 via-[#192B24]/30 to-[#122019]/45';

  const cardGlassClass =
    meadowMood === 'night'
      ? 'border-white/20 bg-[#10182B]/60 text-white'
      : meadowMood === 'golden'
        ? 'border-white/25 bg-[#1F1713]/50 text-white'
        : 'border-white/30 bg-[#142228]/45 text-white';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className={`lovory-scroll fixed inset-0 z-30 h-full w-full overflow-y-auto backdrop-blur-md ${backdropStyle}`}
    >
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-20 sm:px-8 sm:pt-24">
        {/* Frameless Editorial Hero (Plain, direct copy; top nav handles switching to 我的房子) */}
        <section className="mb-7">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F29F80] shadow-[0_0_8px_#F29F80]" />
            <span className="text-[11px] font-semibold tracking-[0.2em] text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]">
              共 {rooms.length} 间公开房间
            </span>
          </div>
          <h1 className="mt-1.5 font-serif text-3xl font-bold tracking-wider text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)] sm:text-4xl">
            世界
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.4)] sm:text-[13px]">
            在这里参观别人公开的房间，看看大家珍藏的物件
          </p>
        </section>

        {/* Floating Translucent Filter & Search Controls */}
        <section className="mb-7 space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/80" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索屋名或屋主…"
                className="w-full rounded-full border border-white/30 bg-black/25 py-2.5 pl-10 pr-9 text-xs text-white placeholder-white/75 shadow-sm backdrop-blur-xl outline-none transition focus:border-white/60 focus:bg-black/35"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/80 hover:bg-white/15"
                  aria-label="清空搜索"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex self-start rounded-full border border-white/25 bg-black/25 p-1 text-xs shadow-sm backdrop-blur-xl">
              <button
                onClick={() => setSortBy('popular')}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${
                  sortBy === 'popular'
                    ? 'bg-white text-[#3A2E28] shadow-sm'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                <Flame className="h-3 w-3" /> 最多点赞
              </button>
              <button
                onClick={() => setSortBy('latest')}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${
                  sortBy === 'latest'
                    ? 'bg-white text-[#3A2E28] shadow-sm'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                <Clock className="h-3 w-3" /> 最新发布
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setFilter('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold backdrop-blur-xl transition ${
                filter === 'all'
                  ? 'bg-white text-[#3A2E28] shadow-sm'
                  : 'border border-white/25 bg-black/20 text-white/95 hover:bg-black/30'
              }`}
            >
              全部 ({rooms.length})
            </button>
            {(Object.keys(LOVE_TARGET_META) as LoveTarget[]).map((t) => {
              const meta = LOVE_TARGET_META[t];
              const active = filter === t;
              return (
                <button
                  key={t}
                  onClick={() => setFilter(t)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium backdrop-blur-xl transition ${
                    active
                      ? 'bg-white font-bold text-[#3A2E28] shadow-sm'
                      : 'border border-white/25 bg-black/20 text-white/95 hover:bg-black/30'
                  }`}
                >
                  <span>{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-[11px] font-semibold text-white/80">按氛围</span>
            <button
              onClick={() => setThemeFilter('all')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold backdrop-blur-xl transition ${
                themeFilter === 'all'
                  ? 'bg-white text-[#3A2E28] shadow-sm'
                  : 'border border-white/25 bg-black/20 text-white/95 hover:bg-black/30'
              }`}
            >
              全部氛围
            </button>
            {(Object.keys(ROOM_THEMES) as RoomThemeId[]).map((tid) => {
              const t = ROOM_THEMES[tid];
              const active = themeFilter === tid;
              return (
                <button
                  key={tid}
                  onClick={() => setThemeFilter(tid)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium backdrop-blur-xl transition ${
                    active
                      ? 'bg-white font-bold text-[#3A2E28] shadow-sm'
                      : 'border border-white/25 bg-black/20 text-white/95 hover:bg-black/30'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: t.badgeColor }}
                  />
                  {t.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* Translucent Minimalist 3D Room Gallery Cards */}
        {filteredRooms.length === 0 ? (
          <div className="rounded-3xl border border-white/25 bg-black/25 py-16 text-center text-white backdrop-blur-xl">
            <p className="font-serif text-base font-semibold">这个分类下还没有公开的小屋</p>
            <p className="mt-1 text-xs text-white/80">成为第一个分享这类爱意的屋主吧</p>
            <button
              onClick={onGoMyHouse}
              className="mt-4 rounded-full bg-gradient-to-r from-[#E2856D] to-[#D46755] px-5 py-2 text-xs font-semibold text-white shadow-soft"
            >
              去创建第一间
            </button>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredRooms.map((room, idx) => {
              const hasLiked = likedIds.has(room.id);

              const cardTheme = ROOM_THEMES[room.themeId] || ROOM_THEMES['cream-wood'];

              return (
                <motion.article
                  key={room.id}
                  style={{ borderColor: `${cardTheme.badgeColor}66` }}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.045, 0.25) }}
                  className={`group flex flex-col overflow-hidden rounded-[24px] border shadow-[0_18px_42px_-16px_rgba(12,18,24,0.45)] backdrop-blur-xl transition duration-300 hover:-translate-y-1.5 hover:border-white/40 hover:shadow-[0_26px_50px_-14px_rgba(12,18,24,0.55)] ${cardGlassClass}`}
                >
                  {/* Full-bleed Real 3D Room Snapshot */}
                  <div onClick={() => onOpenRoom(room.id)} className="cursor-pointer">
                    <RoomPreviewMedia room={room} />
                  </div>

                  {/* Clean Editorial Info Footer */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3
                        onClick={() => onOpenRoom(room.id)}
                        className="cursor-pointer font-serif text-lg font-bold text-white transition group-hover:text-[#F6B098]"
                      >
                        {room.name}
                      </h3>
                      {room.subtitle?.trim() && (
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-white/75">
                          {room.subtitle}
                        </p>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span
                        className="rounded-full border px-2 py-0.5 font-semibold"
                        style={{ borderColor: `${cardTheme.badgeColor}88`, color: cardTheme.badgeColor }}
                      >
                        {cardTheme.tagline}
                      </span>
                      {(room.completionsCount || 0) > 0 && (
                        <span className="rounded-full bg-white/15 px-2 py-0.5 font-semibold text-white/90">
                          ✦ {room.completionsCount} 人找齐
                        </span>
                      )}
                    </div>

                    <div className="mt-3.5 flex items-center justify-between border-t border-white/15 pt-2.5">
                      <span className="truncate text-[11px] font-medium text-white/70">
                        屋主 · {room.ownerNickname}
                      </span>
                      <button
                        onClick={() => onLikeRoom(room.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          hasLiked
                            ? 'bg-rose-500/25 text-rose-200'
                            : 'bg-white/15 text-white/90 hover:bg-rose-500/25 hover:text-rose-200'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${hasLiked ? 'fill-current' : ''}`} />
                        <span>{room.likesCount || 0}</span>
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </main>
    </motion.div>
  );
};
