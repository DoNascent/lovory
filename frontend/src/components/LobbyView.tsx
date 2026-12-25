import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Compass, Flame, Heart, Home, Search, Sparkles, Clock, User, X } from 'lucide-react';
import {
  AuthUser,
  LOVE_TARGET_META,
  LoveTarget,
  RoomSummary,
} from '../types/room';
import { ROOM_THEMES } from '../data/themes';

interface LobbyViewProps {
  user: AuthUser | null;
  rooms: RoomSummary[];
  likedIds: Set<string>;
  onOpenRoom: (id: string) => void;
  onLikeRoom: (id: string) => void;
  onGoLanding: () => void;
  onGoMyHouse: () => void;
  onOpenAuth: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  user,
  rooms,
  likedIds,
  onOpenRoom,
  onLikeRoom,
  onGoLanding,
  onGoMyHouse,
  onOpenAuth,
}) => {
  const [filter, setFilter] = useState<'all' | LoveTarget>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'latest'>('popular');

  const filteredRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rooms.filter((r) => {
      if (filter !== 'all' && r.loveTarget !== filter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.subtitle || '').toLowerCase().includes(q) ||
        (r.ownerNickname || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'latest') return (b.createdAt || 0) - (a.createdAt || 0);
      return (b.likesCount || 0) - (a.likesCount || 0) || (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [rooms, filter, query, sortBy]);

  return (
    <div className="lovory-scroll h-full w-full overflow-y-auto bg-[#F8F1E7]">
      {/* Sticky Warm Top Navigation */}
      <header className="sticky top-0 z-20 border-b border-[#EADBC8] bg-[#FDF9F3]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <button onClick={onGoLanding} className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#E48B76] to-[#D46755] text-white shadow-sm">
              <Heart className="h-4 w-4 fill-current" />
            </span>
            <div className="text-left">
              <div className="font-serif text-sm font-bold text-[#3A2E28]">Lovory · 爱物集屋</div>
              <div className="text-[10px] text-[#8C7A6E]">探索世界</div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onGoMyHouse}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE3D1] px-3.5 py-2 text-xs font-semibold text-[#3A2E28] transition hover:bg-[#E5D3BC]"
            >
              <Home className="h-3.5 w-3.5 text-[#D97B66]" />
              <span>我的房子</span>
            </button>
            {!user && (
              <button
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#D97B66] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#C66A56]"
              >
                <User className="h-3.5 w-3.5" />
                <span>登录 / 体验</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Hero Header */}
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F5E4D6] px-3 py-1 text-[11px] font-semibold text-[#B95E4B]">
              <Compass className="h-3.5 w-3.5" />
              <span>发现每一间装着爱的微缩小屋</span>
            </div>
            <h1 className="mt-2 font-serif text-2xl font-bold text-[#3A2E28] sm:text-3xl">
              世界
            </h1>
            <p className="mt-1 text-xs text-[#7E6C60]">
              推门走进别人公开的 3D 记忆空间，点击里面的每一件贴纸，听见关于「我爱你」的故事
            </p>
          </div>

          <button
            onClick={onGoMyHouse}
            className="inline-flex items-center justify-center gap-1.5 self-start rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-5 py-2.5 text-xs font-bold text-white shadow-soft transition hover:brightness-105 sm:self-auto"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>我也要布置一间屋子</span>
          </button>
        </div>

        {/* Search + Sort Toolbar */}
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9E8B7D]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索屋名、寄语或屋主…"
              className="w-full rounded-2xl border border-[#E7D8C5] bg-white/90 py-2.5 pl-10 pr-9 text-xs text-[#3A2E28] outline-none transition focus:border-[#D97B66]"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#9E8B7D] hover:bg-black/5"
                aria-label="清空搜索"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex self-start rounded-full border border-[#E7D8C5] bg-white/85 p-1 text-xs">
            <button
              onClick={() => setSortBy('popular')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${
                sortBy === 'popular'
                  ? 'bg-[#3A2E28] text-[#FFF8EE]'
                  : 'text-[#6C584C] hover:text-[#3A2E28]'
              }`}
            >
              <Flame className="h-3 w-3" /> 最多心意
            </button>
            <button
              onClick={() => setSortBy('latest')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${
                sortBy === 'latest'
                  ? 'bg-[#3A2E28] text-[#FFF8EE]'
                  : 'text-[#6C584C] hover:text-[#3A2E28]'
              }`}
            >
              <Clock className="h-3 w-3" /> 最新发布
            </button>
          </div>
        </div>

        {/* Love Target Category Filter Pills */}
        <div className="mb-6 flex flex-wrap gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === 'all'
                ? 'bg-[#3A2E28] text-[#FFF8EE] shadow-sm'
                : 'border border-[#E7D8C5] bg-white/80 text-[#6C584C] hover:bg-white'
            }`}
          >
            全部展馆 ({rooms.length})
          </button>
          {(Object.keys(LOVE_TARGET_META) as LoveTarget[]).map((t) => {
            const meta = LOVE_TARGET_META[t];
            return (
              <button
                key={t}
                onClick={() => setFilter(t)}
                className={`inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  filter === t
                    ? `${meta.chipClass} font-bold shadow-sm`
                    : 'border-[#E7D8C5] bg-white/80 text-[#6C584C] hover:bg-white'
                }`}
              >
                <span>{meta.emoji}</span>
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* Room Cards Grid */}
        {filteredRooms.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#DFCBB3] bg-white/60 py-16 text-center">
            <p className="font-serif text-base font-semibold text-[#5A4A40]">
              这个分类下还没有公开的小屋
            </p>
            <p className="mt-1 text-xs text-[#8C7A6E]">成为第一个分享这类爱意的屋主吧！</p>
            <button
              onClick={onGoMyHouse}
              className="mt-4 rounded-xl bg-[#D97B66] px-5 py-2 text-xs font-semibold text-white"
            >
              去创建第一间
            </button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredRooms.map((room, idx) => {
              const targetMeta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
              const theme = ROOM_THEMES[room.themeId] || ROOM_THEMES['cream-wood'];
              const hasLiked = likedIds.has(room.id);

              return (
                <motion.article
                  key={room.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.04, 0.25) }}
                  className="paper-card group flex flex-col overflow-hidden rounded-3xl border border-[#E7D8C5] shadow-soft transition hover:-translate-y-1 hover:shadow-paper"
                >
                  {/* Visual Mood Cover */}
                  <div
                    onClick={() => onOpenRoom(room.id)}
                    className="relative flex h-36 cursor-pointer flex-col justify-between p-4"
                    style={{ background: theme.bgGradient }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-sm ${targetMeta.chipClass}`}
                      >
                        <span>{targetMeta.emoji}</span>
                        <span>{targetMeta.label}</span>
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium backdrop-blur-md ${
                          theme.isDark
                            ? 'bg-white/15 text-[#F8EFE6]'
                            : 'bg-white/75 text-[#5A4A40]'
                        }`}
                      >
                        {theme.name}
                      </span>
                    </div>

                    <div className="flex items-end justify-between">
                      <span
                        className={`text-[11px] font-medium ${
                          theme.isDark ? 'text-[#E5D7E4]' : 'text-[#6C584C]'
                        }`}
                      >
                        已珍藏 {room.itemCount} 件爱物
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-[#3A2E28] shadow-sm transition group-hover:bg-[#D97B66] group-hover:text-white">
                        推门参观 <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>

                  {/* Card Info */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3
                        onClick={() => onOpenRoom(room.id)}
                        className="cursor-pointer font-serif text-lg font-bold text-[#3A2E28] transition group-hover:text-[#D46B57]"
                      >
                        {room.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#7E6C60]">
                        {room.subtitle || '推开门，看看这间屋子里珍藏的温柔时刻。'}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#EFE3D1] pt-3">
                      <span className="text-[11px] text-[#8C7A6E]">屋主 · {room.ownerNickname}</span>
                      <button
                        onClick={() => onLikeRoom(room.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          hasLiked
                            ? 'bg-rose-100 text-rose-600'
                            : 'bg-[#F5ECE0] text-[#7E6C60] hover:bg-rose-50 hover:text-rose-500'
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
    </div>
  );
};
