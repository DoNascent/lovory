import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Compass,
  Edit3,
  Globe,
  Heart,
  Home,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AuthUser,
  LOVE_TARGET_META,
  LoveTarget,
  RoomSummary,
  RoomThemeId,
  UserAsset,
} from '../types/room';
import { ROOM_THEMES, THEME_LIST } from '../data/themes';

interface MyHouseViewProps {
  user: AuthUser | null;
  myRooms: RoomSummary[];
  myAssets: UserAsset[];
  onOpenRoom: (id: string) => void;
  onCreateRoom: (payload: {
    name: string;
    subtitle: string;
    loveTarget: LoveTarget;
    themeId: RoomThemeId;
    isPublic: boolean;
  }) => Promise<void>;
  onEditRoom: (room: RoomSummary) => void;
  onUpdateNickname: (nickname: string) => Promise<void>;
  onTogglePublic: (room: RoomSummary) => Promise<void>;
  onDeleteRoom: (id: string) => Promise<void>;
  onDeleteAsset: (assetId: string) => Promise<void>;
  onGoLobby: () => void;
  onGoLanding: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const MyHouseView: React.FC<MyHouseViewProps> = ({
  user,
  myRooms,
  myAssets,
  onOpenRoom,
  onCreateRoom,
  onEditRoom,
  onUpdateNickname,
  onTogglePublic,
  onDeleteRoom,
  onDeleteAsset,
  onGoLobby,
  onGoLanding,
  onOpenAuth,
  onLogout,
}) => {
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [loveTarget, setLoveTarget] = useState<LoveTarget>('partner');
  const [themeId, setThemeId] = useState<RoomThemeId>('cream-wood');
  const [isPublic, setIsPublic] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline house owner nickname edit
  const [editingNick, setEditingNick] = useState(false);
  const [nickDraft, setNickDraft] = useState('');
  const [savingNick, setSavingNick] = useState(false);

  const handleSaveNickname = async () => {
    const clean = nickDraft.trim();
    if (!clean || savingNick) return;
    setSavingNick(true);
    try {
      await onUpdateNickname(clean);
      setEditingNick(false);
    } catch (err) {
      alert((err as Error).message || '昵称更新失败');
    } finally {
      setSavingNick(false);
    }
  };

  const handleCreate = async () => {
    setSubmitting(true);
    try {
      await onCreateRoom({
        name: name.trim() || '我的新爱物集屋',
        subtitle: subtitle.trim() || '装满所爱之物的小宇宙',
        loveTarget,
        themeId,
        isPublic,
      });
      setName('');
      setSubtitle('');
      setCreating(false);
    } catch (err) {
      alert((err as Error).message || '创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  const copyShare = (room: RoomSummary) => {
    const shareUrl = `${window.location.origin}/?room=${room.id}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedId(room.id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="lovory-scroll h-full w-full overflow-y-auto bg-[#F8F1E7]">
      {/* Sticky Top Nav */}
      <header className="sticky top-0 z-20 border-b border-[#EADBC8] bg-[#FDF9F3]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <button onClick={onGoLanding} className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#E48B76] to-[#D46755] text-white shadow-sm">
              <Heart className="h-4 w-4 fill-current" />
            </span>
            <div className="text-left">
              <div className="font-serif text-sm font-bold text-[#3A2E28]">Lovory · 我的这栋房子</div>
              <div className="text-[10px] text-[#8C7A6E]">一栋房子，装下多种爱</div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onGoLobby}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE3D1] px-3.5 py-2 text-xs font-semibold text-[#3A2E28] transition hover:bg-[#E5D3BC]"
            >
              <Compass className="h-3.5 w-3.5 text-[#D97B66]" />
              <span>世界</span>
            </button>
            {user && (
              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1 rounded-full border border-[#E2CEB3] bg-white px-3 py-2 text-xs font-medium text-[#6C584C] hover:bg-[#FAF2E8]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">退出</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {!user ? (
          <div className="paper-card mx-auto max-w-md rounded-3xl border border-[#E7D8C5] p-8 text-center shadow-paper">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FBEAE2] text-[#D46B57]">
              <Home className="h-7 w-7" />
            </span>
            <h2 className="font-serif text-xl font-bold text-[#3A2E28]">
              领取属于你的 3D 爱物之屋
            </h2>
            <p className="mt-2 text-xs leading-6 text-[#7E6C60]">
              登录后你将拥有一整栋专属房子：可以在里面为爱人、家人、毛孩子、偶像和自己分别建不同的 3D 房间，并拥有跨房间复用的「个人爱物库」。
            </p>
            <button
              onClick={onOpenAuth}
              className="mt-6 w-full rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] py-3 text-sm font-bold text-white shadow-soft"
            >
              手机号登录 / 游客一键体验
            </button>
          </div>
        ) : (
          <>
            {/* House Header Banner */}
            <div className="mb-6 flex flex-col justify-between gap-4 rounded-3xl border border-[#E7D8C5] bg-gradient-to-r from-[#FFFDF9] via-[#FDF5EA] to-[#F7E8D8] p-6 shadow-soft sm:flex-row sm:items-center">
              <div>
                {editingNick ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      value={nickDraft}
                      maxLength={16}
                      autoFocus
                      onChange={(e) => setNickDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSaveNickname();
                        if (e.key === 'Escape') setEditingNick(false);
                      }}
                      placeholder="输入新的屋主昵称"
                      className="rounded-lg border border-[#D97B66] bg-white px-2.5 py-1 text-xs font-semibold text-[#3A2E28] outline-none"
                    />
                    <button
                      disabled={savingNick}
                      onClick={() => void handleSaveNickname()}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#D97B66] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      {savingNick ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      保存
                    </button>
                    <button
                      onClick={() => setEditingNick(false)}
                      className="rounded-lg p-1 text-[#8C7A6E] hover:bg-black/5"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C66B57]">
                    <span>
                      屋主：{user.nickname}（{user.phoneMasked}）
                    </span>
                    <button
                      onClick={() => {
                        setNickDraft(user.nickname);
                        setEditingNick(true);
                      }}
                      className="inline-flex items-center gap-0.5 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#7E6C60] transition hover:bg-white hover:text-[#3A2E28]"
                      title="修改屋主昵称"
                    >
                      <Edit3 className="h-2.5 w-2.5" /> 改昵称
                    </button>
                  </div>
                )}
                <h1 className="mt-1 font-serif text-2xl font-bold text-[#3A2E28]">
                  我的这栋爱物集屋 · 共 {myRooms.length} 间房
                </h1>
                <p className="mt-1 text-xs text-[#7E6C60]">
                  每间房可独立挑选家具布置与公开分享；你上传的贴纸会自动归档在下方「个人爱物库」，各房间按需 0 秒复用。
                </p>
              </div>
              <button
                onClick={() => setCreating(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#D97B66] px-5 py-3 text-xs font-bold text-white shadow-soft transition hover:bg-[#C66A56]"
              >
                <Plus className="h-4 w-4" /> 扩建一间新房间
              </button>
            </div>

            {/* Inline Create New Room Drawer */}
            {creating && (
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                className="paper-card mb-6 rounded-3xl border border-[#D97B66]/40 p-6 shadow-paper"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-bold text-[#3A2E28]">
                    为这栋房子扩建一间新房
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#7E6C60] hover:bg-[#EFE3D1]/70"
                    aria-label="关闭新建房间表单"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#6C584C]">房间门牌名</label>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="比如：2F 追星痛房、团子的小窝、我的深夜书房"
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D97B66]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#6C584C]">一句话寄语</label>
                    <input
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder="记录这间屋子装下的爱..."
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D97B66]"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label className="mb-1.5 block text-xs font-medium text-[#6C584C]">
                    这间房献给谁？
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(LOVE_TARGET_META) as LoveTarget[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setLoveTarget(t)}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs ${
                          loveTarget === t
                            ? `${LOVE_TARGET_META[t].chipClass} font-bold`
                            : 'border-[#E7D8C5] bg-white text-[#7E6C60]'
                        }`}
                      >
                        <span>{LOVE_TARGET_META[t].emoji}</span>
                        <span>{LOVE_TARGET_META[t].label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {THEME_LIST.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setThemeId(t.id)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        themeId === t.id
                          ? 'border-[#D97B66] bg-[#FDF1EC]'
                          : 'border-[#E7D8C5] bg-white'
                      }`}
                    >
                      <div
                        className="mb-1.5 h-3 w-8 rounded-full"
                        style={{ backgroundColor: t.badgeColor }}
                      />
                      <div className="text-xs font-bold text-[#3A2E28]">{t.name}</div>
                      <div className="text-[10px] text-[#8C7A6E]">{t.tagline}</div>
                    </button>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE3D1] pt-4">
                  <label className="flex items-center gap-2 text-xs text-[#5A4A40]">
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                      className="h-4 w-4 accent-[#D97B66]"
                    />
                    <span>公开到「世界」（允许朋友通过分享链接参观）</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setCreating(false)}
                      className="rounded-xl px-4 py-2 text-xs text-[#7E6C60] hover:bg-[#EFE3D1]"
                    >
                      取消
                    </button>
                    <button
                      disabled={submitting}
                      onClick={handleCreate}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97B66] px-5 py-2 text-xs font-bold text-white shadow-sm"
                    >
                      {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      创建并推门进入
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Floor / Room Cards Grid */}
            <section>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {myRooms.map((room, index) => {
                  const targetMeta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
                  const theme = ROOM_THEMES[room.themeId] || ROOM_THEMES['cream-wood'];
                  return (
                    <div
                      key={room.id}
                      className="paper-card flex flex-col overflow-hidden rounded-3xl border border-[#E7D8C5] shadow-soft transition hover:-translate-y-0.5 hover:shadow-paper"
                    >
                      <div
                        onClick={() => onOpenRoom(room.id)}
                        className="relative flex h-36 cursor-pointer flex-col justify-between overflow-hidden p-4"
                        style={{ background: theme.bgGradient }}
                      >
                        {room.coverUrl && (
                          <>
                            <img
                              src={room.coverUrl}
                              alt={`${room.name} 预览图`}
                              loading="lazy"
                              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/45" />
                          </>
                        )}
                        <div className="relative z-10 flex items-center justify-between">
                          <span className="rounded-full bg-[#3A2E28]/80 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FFF8EE]">
                            {index + 1}F
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${targetMeta.chipClass}`}
                          >
                            {targetMeta.emoji} {targetMeta.label}
                          </span>
                        </div>

                        <div className="relative z-10 flex items-end justify-between">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              room.coverUrl
                                ? 'bg-black/45 text-white backdrop-blur-sm'
                                : theme.isDark
                                  ? 'text-[#E5D7E4]'
                                  : 'text-[#5A4A40]'
                            }`}
                          >
                            {room.itemCount} 件爱物 · ❤️ {room.likesCount || 0}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-[#3A2E28] shadow-sm">
                            进入装扮 <ArrowRight className="h-3 w-3" />
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <h3
                            onClick={() => onOpenRoom(room.id)}
                            className="cursor-pointer font-serif text-lg font-bold text-[#3A2E28] hover:text-[#D46B57]"
                          >
                            {room.name}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-xs text-[#7E6C60]">
                            {room.subtitle}
                          </p>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[#EFE3D1] pt-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => void onTogglePublic(room)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                room.isPublic
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-stone-100 text-stone-600'
                              }`}
                            >
                              {room.isPublic ? (
                                <>
                                  <Globe className="h-3 w-3" /> 公开
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3 w-3" /> 私密
                                </>
                              )}
                            </button>

                            {room.isPublic && (
                              <button
                                onClick={() => copyShare(room)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#EFE3D1] px-2.5 py-1 text-[11px] text-[#5A4A40] hover:bg-[#E4D1B8]"
                              >
                                {copiedId === room.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" /> 已复制
                                  </>
                                ) : (
                                  <>
                                    <Share2 className="h-3 w-3" /> 分享
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => onEditRoom(room)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#F5ECE0] px-2.5 py-1 text-[11px] font-medium text-[#5A4A40] hover:bg-[#EAE0D2]"
                              title="编辑房间信息"
                            >
                              <SlidersHorizontal className="h-3 w-3" /> 设置
                            </button>
                            {myRooms.length > 1 && (
                              <button
                                onClick={() => {
                                  if (window.confirm(`确定拆除房间「${room.name}」？里面的爱物仍保留在你的爱物库里。`)) {
                                    void onDeleteRoom(room.id);
                                  }
                                }}
                                className="rounded-lg p-1 text-rose-500/70 hover:bg-rose-50 hover:text-rose-600"
                                title="删除房间"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <button
                  onClick={() => setCreating(true)}
                  className="flex min-h-[210px] flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-[#DFCBB3] bg-white/50 p-6 text-[#7E6C60] transition hover:border-[#D97B66] hover:bg-[#FFF9F2] hover:text-[#D97B66]"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F5E7D8]">
                    <Plus className="h-5 w-5" />
                  </span>
                  <span className="font-serif text-sm font-bold">扩建一间新房间</span>
                  <span className="text-[11px] opacity-80">恋人房 · 追星痛房 · 毛孩子小窝 · 独处书房</span>
                </button>
              </div>
            </section>

            {/* Personal Reusable Asset Library Overview */}
            <section className="mt-10">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#3A2E28]">
                    <Sparkles className="h-4.5 w-4.5 text-[#D97B66]" />
                    <span>我的个人爱物库 ({myAssets.length})</span>
                  </h2>
                  <p className="text-xs text-[#8C7A6E]">
                    你在任意房间上传抠图后的贴纸都会自动归档在这里，进其他房间布置时可 0 秒一键复用，绝不串乱也不重复占流量
                  </p>
                </div>
              </div>

              {myAssets.length === 0 ? (
                <div className="rounded-2xl border border-[#E7D8C5] bg-white/60 px-5 py-8 text-center text-xs text-[#8C7A6E]">
                  还没有上传过实拍爱物贴纸，进入任意房间点底部「拍物件做贴纸」试试智能自动抠图吧！
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
                  {myAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="paper-card group relative flex flex-col items-center rounded-2xl border border-[#E7D8C5] p-3 text-center shadow-sm"
                    >
                      <button
                        onClick={() => {
                          if (window.confirm(`从爱物库移除「${asset.title}」？`)) {
                            void onDeleteAsset(asset.id);
                          }
                        }}
                        className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 text-rose-500 opacity-90 shadow-sm transition sm:opacity-0 sm:group-hover:opacity-100"
                        title="从爱物库移除"
                        aria-label={`从爱物库移除 ${asset.title}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                      <div className="flex h-20 w-full items-center justify-center">
                        <img
                          src={asset.imageUrl}
                          alt={asset.title}
                          className="max-h-20 max-w-full object-contain drop-shadow-sm"
                        />
                      </div>
                      <div className="mt-2 w-full truncate text-xs font-semibold text-[#3A2E28]">
                        {asset.title}
                      </div>
                      <div className="text-[10px] text-[#8C7A6E]">
                        {(LOVE_TARGET_META[asset.loveTarget] || LOVE_TARGET_META.partner).emoji}{' '}
                        {(LOVE_TARGET_META[asset.loveTarget] || LOVE_TARGET_META.partner).label}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
};
