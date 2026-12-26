import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  Flame,
  Heart,
  Home,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  AuthUser,
  LOVE_TARGET_META,
  LoveTarget,
  RoomSummary,
} from '../types/room';
import { ROOM_THEMES } from '../data/themes';
import { MeadowMood } from './MeadowHomeScene';

interface LobbyViewProps {
  user: AuthUser | null;
  rooms: RoomSummary[];
  likedIds: Set<string>;
  meadowMood: MeadowMood;
  onOpenRoom: (id: string) => void;
  onLikeRoom: (id: string) => void;
  onGoLanding: () => void;
  onGoMyHouse: () => void;
  onOpenAuth: () => void;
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

const RoomPreviewMedia: React.FC<{ room: RoomSummary }> = ({ room }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [failedPreviews, setFailedPreviews] = useState<Record<string, boolean>>({});
  const theme = ROOM_THEMES[room.themeId] || ROOM_THEMES['cream-wood'];
  const targetMeta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
  const showRealCover = Boolean(room.coverUrl && !imgFailed);
  const previews = (room.previewItems || []).filter((src) => !failedPreviews[src]).slice(0, 3);
  const hasPreviews = !showRealCover && previews.length > 0;
  const poses = PREVIEW_TILE_POSES[previews.length] || PREVIEW_TILE_POSES[3];

  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#ECE1D2]">
      {showRealCover ? (
        <img
          src={room.coverUrl}
          alt={`${room.name} 3D 房间实景预览`}
          loading="lazy"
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
            推门进去，就是 TA 的实景小屋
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
  user,
  rooms,
  likedIds,
  meadowMood,
  onOpenRoom,
  onLikeRoom,
  onGoLanding,
  onGoMyHouse,
  onOpenAuth,
}) => {
  const [filter, setFilter] = useState<'all' | LoveTarget>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'latest'>('popular');

  const isNight = meadowMood === 'night';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onGoLanding();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onGoLanding]);

  const filteredRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rooms.filter((r) => {
      if (filter !== 'all' && r.loveTarget !== filter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.ownerNickname || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'latest') return (b.createdAt || 0) - (a.createdAt || 0);
      return (b.likesCount || 0) - (a.likesCount || 0) || (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [rooms, filter, query, sortBy]);

  const backdropStyle =
    meadowMood === 'night'
      ? 'bg-gradient-to-b from-[#0A1024]/65 via-[#0E1730]/55 to-[#090F22]/70'
      : meadowMood === 'golden'
        ? 'bg-gradient-to-b from-[#2A1914]/45 via-[#261813]/35 to-[#1E1410]/50'
        : 'bg-gradient-to-b from-[#172C38]/40 via-[#192B24]/30 to-[#122019]/45';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24 }}
      className={`lovory-scroll fixed inset-0 z-30 h-full w-full overflow-y-auto backdrop-blur-md ${backdropStyle}`}
    >
      {/* Clean Aligned Top Bar (No awkward floating brand badge on top-left!) */}
      <header className="sticky top-0 z-20 px-4 py-4 sm:px-8 sm:py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2">
          <button
            onClick={onGoMyHouse}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/25 px-3.5 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-xl transition hover:bg-black/35"
          >
            <Home className="h-3.5 w-3.5" />
            <span>我的房子</span>
          </button>
          {!user && (
            <button
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E2856D] to-[#D46755] px-3.5 py-2 text-xs font-semibold text-white shadow-soft transition hover:brightness-105"
            >
              <User className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">登录 / 体验</span>
              <span className="sm:hidden">登录</span>
            </button>
          )}
          <button
            onClick={onGoLanding}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-black/25 text-white shadow-sm backdrop-blur-xl transition hover:bg-black/35"
            title="返回首页"
            aria-label="关闭世界页面返回首页"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-1 sm:px-8 sm:pt-2">
        {/* Frameless Editorial Hero (Plain, direct copy) */}
        <section className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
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
          </div>

          <button
            onClick={onGoMyHouse}
            className="inline-flex items-center justify-center gap-1.5 self-start rounded-2xl bg-gradient-to-r from-[#E2856D] to-[#D46755] px-5 py-2.5 text-xs font-bold text-white shadow-[0_10px_28px_-6px_rgba(212,103,85,0.55)] transition hover:brightness-105 active:scale-95 sm:self-auto"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>布置我的房间</span>
          </button>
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

              return (
                <motion.article
                  key={room.id}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.045, 0.25) }}
                  className={`group flex flex-col overflow-hidden rounded-[24px] border shadow-[0_18px_42px_-16px_rgba(12,18,24,0.45)] backdrop-blur-xl transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_26px_50px_-14px_rgba(12,18,24,0.55)] ${
                    isNight
                      ? 'border-white/20 bg-[#151F36]/75 text-[#F4F7FF]'
                      : 'border-white/50 bg-[#FFFDF9]/85 text-[#3A2E28]'
                  }`}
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
                        className={`cursor-pointer font-serif text-lg font-bold transition group-hover:text-[#D97B66] ${
                          isNight ? 'text-white' : 'text-[#3A2E28]'
                        }`}
                      >
                        {room.name}
                      </h3>
                      <p
                        className={`mt-1 line-clamp-2 text-xs leading-5 ${
                          isNight ? 'text-[#B8C6E4]' : 'text-[#6A5A50]'
                        }`}
                      >
                        {room.subtitle || '推开门，看看这间屋子里珍藏的温柔时刻。'}
                      </p>
                    </div>

                    <div
                      className={`mt-3.5 flex items-center justify-between border-t pt-2.5 ${
                        isNight ? 'border-white/15' : 'border-black/10'
                      }`}
                    >
                      <span
                        className={`truncate text-[11px] font-medium ${
                          isNight ? 'text-[#9BAAD0]' : 'text-[#827065]'
                        }`}
                      >
                        屋主 · {room.ownerNickname}
                      </span>
                      <button
                        onClick={() => onLikeRoom(room.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          hasLiked
                            ? 'bg-rose-500/20 text-rose-500'
                            : isNight
                              ? 'bg-white/10 text-[#D4E0FA] hover:bg-rose-500/20 hover:text-rose-300'
                              : 'bg-black/5 text-[#5D4C42] hover:bg-rose-50 hover:text-rose-500'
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
