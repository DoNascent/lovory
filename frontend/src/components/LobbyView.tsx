import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  Compass,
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
import { DOORPLATE_STYLES } from '../data/furnitureCatalog';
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

const PIN_ROTATIONS = [
  'sm:-rotate-[0.75deg]',
  'sm:rotate-[0.65deg]',
  'sm:-rotate-[0.45deg]',
  'sm:rotate-[0.8deg]',
  'sm:-rotate-[0.6deg]',
  'sm:rotate-[0.45deg]',
];

const NoticeCardCover: React.FC<{ room: RoomSummary }> = ({ room }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const theme = ROOM_THEMES[room.themeId] || ROOM_THEMES['cream-wood'];
  const targetMeta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
  const plateStyle =
    DOORPLATE_STYLES.find((d) => d.id === (room.doorplateStyle || 'wood')) ||
    DOORPLATE_STYLES[0];

  const showRealCover = Boolean(room.coverUrl && !imgFailed);

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#E5D3B8] bg-[#F3E7D5] shadow-inner">
      <div className="relative aspect-[16/10] w-full overflow-hidden">
        {showRealCover ? (
          <img
            src={room.coverUrl}
            alt={`${room.name} 3D 房间实景预览`}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div
            className="flex h-full w-full flex-col items-center justify-center gap-2 p-4"
            style={{ background: theme.bgGradient }}
          >
            <span className="text-3xl drop-shadow-sm">{targetMeta.emoji}</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium backdrop-blur-md ${
                theme.isDark ? 'bg-white/15 text-[#F8EFE6]' : 'bg-white/75 text-[#5A4A40]'
              }`}
            >
              {theme.name} · 3D 微缩小屋
            </span>
          </div>
        )}

        {/* Soft bottom legibility gradient */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 via-black/15 to-transparent" />

        {/* Top-left: Mini 3D-matched Doorplate Plaque */}
        <div
          className="absolute left-2.5 top-2.5 max-w-[56%] truncate rounded-md border px-2 py-0.5 font-serif text-[10px] font-bold shadow-sm"
          style={{
            backgroundColor: plateStyle.bg,
            borderColor: plateStyle.border,
            color: plateStyle.text,
          }}
          title={`门牌材质：${plateStyle.label}`}
        >
          {room.name}
        </div>

        {/* Top-right: Love Target Tag */}
        <span
          className={`absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-sm backdrop-blur-sm ${targetMeta.chipClass}`}
        >
          <span>{targetMeta.emoji}</span>
          <span>{targetMeta.label}</span>
        </span>

        {/* Bottom row over photo */}
        <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between">
          <span className="rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-medium text-white/95 backdrop-blur-sm">
            珍藏 {room.itemCount} 件爱物
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/92 px-2.5 py-1 text-[11px] font-bold text-[#3A2E28] shadow-sm transition group-hover:bg-[#D97B66] group-hover:text-white">
            推门参观 <ArrowRight className="h-3 w-3" />
          </span>
        </div>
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
        (r.subtitle || '').toLowerCase().includes(q) ||
        (r.ownerNickname || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'latest') return (b.createdAt || 0) - (a.createdAt || 0);
      return (b.likesCount || 0) - (a.likesCount || 0) || (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [rooms, filter, query, sortBy]);

  const backdropTint =
    meadowMood === 'night'
      ? 'bg-[#0B1226]/52'
      : meadowMood === 'golden'
        ? 'bg-[#2C1B15]/32'
        : 'bg-[#1D2D24]/24';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className={`lovory-scroll fixed inset-0 z-30 h-full w-full overflow-y-auto backdrop-blur-md ${backdropTint}`}
    >
      {/* Top Frosted Wooden Bulletin Header */}
      <header className="sticky top-0 z-20 border-b border-[#DFC7A9]/75 bg-[#FFF9F0]/86 shadow-soft backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <button onClick={onGoLanding} className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E48B76] to-[#D46755] text-white shadow-sm">
              <Heart className="h-4 w-4 fill-current" />
            </span>
            <div className="text-left">
              <div className="font-serif text-sm font-bold text-[#3A2E28]">
                Lovory · 世界告示栏
              </div>
              <div className="text-[10px] text-[#8C7A6E]">
                每一块告示牌后，都藏着一间 3D 记忆小屋
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={onGoMyHouse}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE3D1] px-3 py-2 text-xs font-semibold text-[#3A2E28] transition hover:bg-[#E5D3BC] sm:px-3.5"
            >
              <Home className="h-3.5 w-3.5 text-[#D97B66]" />
              <span>我的房子</span>
            </button>
            {!user && (
              <button
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1 rounded-full bg-[#D97B66] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#C66A56] sm:px-3.5"
              >
                <User className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">登录 / 体验</span>
                <span className="sm:hidden">登录</span>
              </button>
            )}
            <button
              onClick={onGoLanding}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DFC7A9] bg-white/85 text-[#6C584C] transition hover:bg-white hover:text-[#3A2E28]"
              title="返回首页草原"
              aria-label="关闭世界告示栏返回首页"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-14 pt-6 sm:px-6 sm:pt-8">
        {/* Wooden Signpost Filter Board */}
        <div className="mb-8 rounded-3xl border-2 border-[#DEC5A4]/85 bg-[#FFF9F0]/90 p-5 shadow-[0_18px_40px_-14px_rgba(24,16,10,0.38)] backdrop-blur-xl sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F5E4D6] px-3 py-1 text-[11px] font-semibold text-[#B95E4B]">
                <Compass className="h-3.5 w-3.5" />
                <span>草原布告栏 · 共张贴 {rooms.length} 间公开小屋</span>
              </div>
              <h1 className="mt-2 font-serif text-2xl font-bold text-[#3A2E28] sm:text-3xl">
                世界
              </h1>
              <p className="mt-1 text-xs text-[#7E6C60]">
                每一张告示牌都是屋主亲手布置的真实 3D 实景预览，点开即可推门走进参观
              </p>
            </div>

            <button
              onClick={onGoMyHouse}
              className="inline-flex items-center justify-center gap-1.5 self-start rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-5 py-2.5 text-xs font-bold text-white shadow-soft transition hover:brightness-105 sm:self-auto"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>挂上我的小屋告示牌</span>
            </button>
          </div>

          {/* Search + Sort Toolbar */}
          <div className="mt-5 flex flex-col gap-2.5 border-t border-dashed border-[#E5D3BA] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9E8B7D]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索屋名、寄语或屋主…"
                className="w-full rounded-2xl border border-[#E5D3BA] bg-white/95 py-2.5 pl-10 pr-9 text-xs text-[#3A2E28] outline-none transition focus:border-[#D97B66]"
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

            <div className="inline-flex self-start rounded-full border border-[#E5D3BA] bg-white/90 p-1 text-xs">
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
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            <button
              onClick={() => setFilter('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === 'all'
                  ? 'bg-[#3A2E28] text-[#FFF8EE] shadow-sm'
                  : 'border border-[#E5D3BA] bg-white/85 text-[#6C584C] hover:bg-white'
              }`}
            >
              全部告示牌 ({rooms.length})
            </button>
            {(Object.keys(LOVE_TARGET_META) as LoveTarget[]).map((t) => {
              const meta = LOVE_TARGET_META[t];
              return (
                <button
                  key={t}
                  onClick={() => setFilter(t)}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    filter === t
                      ? `${meta.chipClass} font-bold shadow-sm`
                      : 'border-[#E5D3BA] bg-white/85 text-[#6C584C] hover:bg-white'
                  }`}
                >
                  <span>{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Wooden Pinned Notice Plaques Grid */}
        {filteredRooms.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[#DFC7A9] bg-[#FFF9F0]/88 py-16 text-center shadow-paper backdrop-blur-md">
            <p className="font-serif text-base font-semibold text-[#5A4A40]">
              这栏告示板上还没有对应的公开小屋
            </p>
            <p className="mt-1 text-xs text-[#8C7A6E]">成为第一个挂上这类爱意告示牌的屋主吧！</p>
            <button
              onClick={onGoMyHouse}
              className="mt-4 rounded-xl bg-[#D97B66] px-5 py-2 text-xs font-semibold text-white shadow-sm"
            >
              去创建第一间
            </button>
          </div>
        ) : (
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {filteredRooms.map((room, idx) => {
              const hasLiked = likedIds.has(room.id);
              const tiltClass = PIN_ROTATIONS[idx % PIN_ROTATIONS.length];

              return (
                <motion.article
                  key={room.id}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.045, 0.28) }}
                  className={`group relative flex flex-col rounded-[22px] border-2 border-[#DEC5A4] bg-gradient-to-b from-[#FFFDF9] to-[#F7ECDC] p-3.5 pt-5 shadow-[0_16px_34px_-12px_rgba(24,15,8,0.45)] transition duration-300 hover:z-10 hover:-translate-y-1.5 hover:rotate-0 hover:shadow-[0_24px_44px_-12px_rgba(24,15,8,0.55)] ${tiltClass}`}
                >
                  {/* Brass Thumbtack Pin on top center */}
                  <div
                    className="pointer-events-none absolute -top-2.5 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center"
                    aria-hidden="true"
                  >
                    <span
                      className="h-5 w-5 rounded-full border border-[#9E7538] shadow-[0_3px_6px_rgba(40,25,12,0.45)]"
                      style={{
                        background:
                          'radial-gradient(circle at 35% 30%, #FFF2C4 0%, #D9AE5B 55%, #9C702B 100%)',
                      }}
                    />
                  </div>

                  {/* Real 3D Room Snapshot Photo */}
                  <div onClick={() => onOpenRoom(room.id)} className="cursor-pointer">
                    <NoticeCardCover room={room} />
                  </div>

                  {/* Notice Plaque Details */}
                  <div className="flex flex-1 flex-col justify-between px-1 pb-0.5 pt-3.5">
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

                    <div className="mt-3.5 flex items-center justify-between border-t border-dashed border-[#DFCAAE] pt-2.5">
                      <span className="truncate text-[11px] font-medium text-[#8C7A6E]">
                        屋主 · {room.ownerNickname}
                      </span>
                      <button
                        onClick={() => onLikeRoom(room.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          hasLiked
                            ? 'bg-rose-100 text-rose-600'
                            : 'bg-[#EFE3D1] text-[#6C584C] hover:bg-rose-50 hover:text-rose-500'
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
