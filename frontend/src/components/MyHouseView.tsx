import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Compass,
  Globe,
  Heart,
  Home,
  Loader2,
  Lock,
  Plus,
  Settings,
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
import { MeadowMood } from './MeadowHomeScene';
import { ConfirmDialogState } from './ConfirmModal';
import { SettingsModal } from './SettingsModal';

interface MyHouseViewProps {
  user: AuthUser | null;
  myRooms: RoomSummary[];
  myAssets: UserAsset[];
  meadowMood: MeadowMood;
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
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}

export const MyHouseView: React.FC<MyHouseViewProps> = ({
  user,
  myRooms,
  myAssets,
  meadowMood,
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
  onRequestConfirm,
}) => {
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [loveTarget, setLoveTarget] = useState<LoveTarget>('partner');
  const [themeId, setThemeId] = useState<RoomThemeId>('cream-wood');
  const [isPublic, setIsPublic] = useState(true);
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isNight = meadowMood === 'night';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !settingsOpen && !creating) {
        onGoLanding();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onGoLanding, settingsOpen, creating]);

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('请填写房间门牌名');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      await onCreateRoom({
        name: cleanName.slice(0, 32),
        subtitle: subtitle.trim().slice(0, 80),
        loveTarget,
        themeId,
        isPublic,
      });
      setName('');
      setSubtitle('');
      setCreating(false);
    } catch (err) {
      setFormError((err as Error).message || '创建失败，请稍后重试');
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
      {/* Clean Aligned Top Bar (Same unified style as World page, zero floating brand badge!) */}
      <header className="sticky top-0 z-20 px-4 py-4 sm:px-8 sm:py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2">
          <button
            onClick={onGoLobby}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/25 px-3.5 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-xl transition hover:bg-black/35"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>世界</span>
          </button>

          {user && (
            <button
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/25 px-3.5 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-xl transition hover:bg-black/35"
              title="个人档案与账号设置"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>设置</span>
            </button>
          )}

          <button
            onClick={onGoLanding}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-black/25 text-white shadow-sm backdrop-blur-xl transition hover:bg-black/35"
            title="返回首页"
            aria-label="关闭我的房子返回首页"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-1 sm:px-8 sm:pt-2">
        {!user ? (
          <div className="mx-auto mt-10 max-w-md rounded-3xl border border-white/50 bg-[#FFFDF9]/90 p-8 text-center text-[#3A2E28] shadow-2xl backdrop-blur-xl">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FBEAE2] text-[#D46B57]">
              <Home className="h-7 w-7" />
            </span>
            <h2 className="font-serif text-xl font-bold">登录进入你的房子</h2>
            <p className="mt-2 text-xs leading-6 text-[#736257]">
              登录后可以创建多个 3D 房间，分别收藏给爱人、家人、宠物、偶像、虚拟角色或老己的物件，素材也能跨房间复用。
            </p>
            <button
              onClick={onOpenAuth}
              className="mt-6 w-full rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] py-3 text-sm font-bold text-white shadow-soft transition hover:brightness-105"
            >
              手机号登录 / 游客体验
            </button>
          </div>
        ) : (
          <>
            {/* Frameless Editorial Hero (100% consistent with World page) */}
            <section className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F29F80] shadow-[0_0_8px_#F29F80]" />
                  <span className="text-[11px] font-semibold tracking-[0.16em] text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]">
                    屋主 · {user.nickname} · 共 {myRooms.length} 间房
                  </span>
                </div>
                <h1 className="mt-1.5 font-serif text-3xl font-bold tracking-wider text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)] sm:text-4xl">
                  我的房子
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.4)] sm:text-[13px]">
                  在这里创建和管理你的房间，也能查看上传过的贴纸素材
                </p>
              </div>

              <button
                onClick={() => {
                  setFormError('');
                  setCreating(true);
                }}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-2xl bg-gradient-to-r from-[#E2856D] to-[#D46755] px-5 py-2.5 text-xs font-bold text-white shadow-[0_10px_28px_-6px_rgba(212,103,85,0.55)] transition hover:brightness-105 active:scale-95 sm:self-auto"
              >
                <Plus className="h-4 w-4" />
                <span>创建房间</span>
              </button>
            </section>

            {/* Inline Create New Room Panel */}
            {creating && (
              <motion.form
                onSubmit={handleCreate}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-7 rounded-3xl border border-white/60 bg-[#FFFDF9]/95 p-6 text-[#3A2E28] shadow-2xl backdrop-blur-xl"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-bold text-[#3A2E28]">创建新房间</h3>
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#7E6C60] hover:bg-black/5"
                    aria-label="关闭创建房间表单"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#5A4A40]">
                      <span>房间门牌名</span>
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                        必填
                      </span>
                    </label>
                    <input
                      value={name}
                      maxLength={32}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder="比如：2F 追星痛房、团子的小窝、我的深夜书房"
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2.5 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#5A4A40]">
                      <span>一句话简介</span>
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                        选填
                      </span>
                    </label>
                    <input
                      value={subtitle}
                      maxLength={80}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder="简单介绍一下这间房里放了什么（可留空）"
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2.5 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#5A4A40]">
                    <span>房间分类</span>
                    <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                      必填
                    </span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(LOVE_TARGET_META) as LoveTarget[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setLoveTarget(t)}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition ${
                          loveTarget === t
                            ? `${LOVE_TARGET_META[t].chipClass} font-bold shadow-sm`
                            : 'border-[#E7D8C5] bg-white text-[#7E6C60] hover:bg-[#FAF4EB]'
                        }`}
                      >
                        <span>{LOVE_TARGET_META[t].emoji}</span>
                        <span>{LOVE_TARGET_META[t].label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#5A4A40]">
                    <span>房间画风</span>
                    <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                      必填
                    </span>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {THEME_LIST.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setThemeId(t.id)}
                        className={`rounded-2xl border p-3 text-left transition ${
                          themeId === t.id
                            ? 'border-[#D97B66] bg-[#FDF1EC]'
                            : 'border-[#E7D8C5] bg-white hover:bg-[#FAF4EB]'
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
                </div>

                {formError && (
                  <div className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
                    {formError}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE3D1] pt-4">
                  <label className="flex items-center gap-2 text-xs text-[#5A4A40]">
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                      className="h-4 w-4 accent-[#D97B66]"
                    />
                    <span>公开到「世界」（允许别人参观和点赞）</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCreating(false)}
                      className="rounded-xl px-4 py-2 text-xs font-medium text-[#7E6C60] hover:bg-[#EFE3D1]"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97B66] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#C66A56] disabled:opacity-50"
                    >
                      {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>创建并进入</span>
                    </button>
                  </div>
                </div>
              </motion.form>
            )}

            {/* Room Cards Grid (Unified frosted gallery style with World page!) */}
            <section>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {myRooms.map((room, index) => {
                  const targetMeta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
                  const theme = ROOM_THEMES[room.themeId] || ROOM_THEMES['cream-wood'];
                  return (
                    <article
                      key={room.id}
                      className={`group flex flex-col overflow-hidden rounded-[24px] border shadow-[0_18px_42px_-16px_rgba(12,18,24,0.45)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 ${
                        isNight
                          ? 'border-white/20 bg-[#151F36]/75 text-[#F4F7FF]'
                          : 'border-white/50 bg-[#FFFDF9]/85 text-[#3A2E28]'
                      }`}
                    >
                      {/* Full-bleed 3D room preview */}
                      <div
                        onClick={() => onOpenRoom(room.id)}
                        className="relative aspect-[16/10] w-full cursor-pointer overflow-hidden"
                        style={{ background: theme.bgGradient }}
                      >
                        {room.coverUrl ? (
                          <img
                            src={room.coverUrl}
                            alt={`${room.name} 预览图`}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4">
                            <span className="text-3xl drop-shadow-sm">{targetMeta.emoji}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium backdrop-blur-md ${
                                theme.isDark
                                  ? 'bg-white/15 text-[#F8EFE6]'
                                  : 'bg-white/80 text-[#5A4A40]'
                              }`}
                            >
                              {theme.name}
                            </span>
                          </div>
                        )}

                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />

                        <div className="absolute inset-x-3 top-3 flex items-center justify-between">
                          <span className="rounded-full bg-black/45 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-md">
                            {index + 1}F
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold shadow-sm backdrop-blur-md ${targetMeta.chipClass}`}
                          >
                            <span>{targetMeta.emoji}</span>
                            <span>{targetMeta.label}</span>
                          </span>
                        </div>

                        <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-0.5 text-[10px] font-medium text-white/95 backdrop-blur-md">
                            <span>{room.itemCount} 件物件</span>
                            <span>·</span>
                            <Heart className="h-2.5 w-2.5 fill-current text-rose-300" />
                            <span>{room.likesCount || 0}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#3A2E28] shadow-sm backdrop-blur-md transition group-hover:bg-[#D97B66] group-hover:text-white">
                            进入布置 <ArrowRight className="h-3 w-3" />
                          </span>
                        </div>
                      </div>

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
                          {room.subtitle && (
                            <p
                              className={`mt-1 line-clamp-2 text-xs leading-5 ${
                                isNight ? 'text-[#B8C6E4]' : 'text-[#6A5A50]'
                              }`}
                            >
                              {room.subtitle}
                            </p>
                          )}
                        </div>

                        <div
                          className={`mt-3.5 flex items-center justify-between border-t pt-3 ${
                            isNight ? 'border-white/15' : 'border-black/10'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => void onTogglePublic(room)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                                room.isPublic
                                  ? 'bg-emerald-500/15 text-emerald-600'
                                  : isNight
                                    ? 'bg-white/10 text-[#B8C6E4]'
                                    : 'bg-black/5 text-[#6C584C]'
                              }`}
                              title="切换公开/私密"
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
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                                  isNight
                                    ? 'bg-white/10 text-[#D4E0FA] hover:bg-white/20'
                                    : 'bg-black/5 text-[#5D4C42] hover:bg-black/10'
                                }`}
                              >
                                {copiedId === room.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" /> 已复制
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
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                                isNight
                                  ? 'bg-white/10 text-[#D4E0FA] hover:bg-white/20'
                                  : 'bg-black/5 text-[#5D4C42] hover:bg-black/10'
                              }`}
                              title="编辑房间信息"
                            >
                              <SlidersHorizontal className="h-3 w-3" /> 房间设置
                            </button>

                            {myRooms.length > 1 && (
                              <button
                                onClick={() =>
                                  onRequestConfirm({
                                    title: `确定删除房间「${room.name}」吗？`,
                                    description:
                                      '删除后房间将无法恢复，但你上传过的贴纸素材仍会保留在下方素材库中。',
                                    confirmLabel: '确认删除',
                                    tone: 'danger',
                                    onConfirm: () => onDeleteRoom(room.id),
                                  })
                                }
                                className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-500/15 hover:text-rose-600"
                                title="删除房间"
                                aria-label={`删除房间 ${room.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}

                <button
                  onClick={() => {
                    setFormError('');
                    setCreating(true);
                  }}
                  className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-[24px] border-2 border-dashed border-white/35 bg-black/20 p-6 text-white/90 backdrop-blur-xl transition hover:border-white/65 hover:bg-black/30"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
                    <Plus className="h-5 w-5" />
                  </span>
                  <span className="font-serif text-sm font-bold">创建新房间</span>
                  <span className="text-[11px] text-white/75">
                    爱人 · 老己 · 宠物 · 偶像 · 虚拟角色
                  </span>
                </button>
              </div>
            </section>

            {/* Personal Reusable Sticker Library */}
            <section className="mt-12">
              <div className="mb-4">
                <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.3)]">
                  <Sparkles className="h-4.5 w-4.5 text-[#F29F80]" />
                  <span>我的贴纸素材库 ({myAssets.length})</span>
                </h2>
                <p className="mt-1 text-xs text-white/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]">
                  在任意房间上传抠图后的贴纸都会保存在这里，去其他房间也能直接复用
                </p>
              </div>

              {myAssets.length === 0 ? (
                <div className="rounded-3xl border border-white/25 bg-black/25 px-5 py-10 text-center text-xs text-white/85 backdrop-blur-xl">
                  还没有上传过贴纸素材，进入任意房间点击底部「拍物件做贴纸」即可添加
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
                  {myAssets.map((asset) => {
                    const meta = LOVE_TARGET_META[asset.loveTarget] || LOVE_TARGET_META.partner;
                    return (
                      <div
                        key={asset.id}
                        className={`group relative flex flex-col items-center rounded-2xl border p-3 text-center shadow-sm backdrop-blur-xl ${
                          isNight
                            ? 'border-white/20 bg-[#151F36]/75 text-[#F4F7FF]'
                            : 'border-white/50 bg-[#FFFDF9]/85 text-[#3A2E28]'
                        }`}
                      >
                        <button
                          onClick={() =>
                            onRequestConfirm({
                              title: `确定删除素材「${asset.title}」吗？`,
                              description:
                                '删除后将从素材库移除，已经摆放在房间里的贴纸不受影响。',
                              confirmLabel: '确认删除',
                              tone: 'danger',
                              onConfirm: () => onDeleteAsset(asset.id),
                            })
                          }
                          className="absolute right-2 top-2 rounded-full bg-rose-500/15 p-1.5 text-rose-500 opacity-90 transition hover:bg-rose-600 hover:text-white sm:opacity-0 sm:group-hover:opacity-100"
                          title="删除素材"
                          aria-label={`删除素材 ${asset.title}`}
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
                        <div className="mt-2 w-full truncate text-xs font-semibold">
                          {asset.title}
                        </div>
                        <div
                          className={`mt-0.5 text-[10px] ${
                            isNight ? 'text-[#9BAAD0]' : 'text-[#827065]'
                          }`}
                        >
                          {meta.emoji} {meta.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Dedicated Settings Modal (个人档案修改昵称 + 危险红色退出登录二次确认) */}
      <SettingsModal
        open={settingsOpen}
        user={user}
        onClose={() => setSettingsOpen(false)}
        onUpdateNickname={onUpdateNickname}
        onRequestLogout={() =>
          onRequestConfirm({
            title: '确定退出当前账号吗？',
            description: '退出后可以随时重新登录，你的房间和贴纸素材都会安全保留在云端。',
            confirmLabel: '确认退出',
            tone: 'danger',
            onConfirm: () => {
              setSettingsOpen(false);
              onLogout();
            },
          })
        }
      />
    </motion.div>
  );
};
