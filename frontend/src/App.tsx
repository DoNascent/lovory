import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  ChevronDown,
  Globe,
  Heart,
  Layers,
  Lock,
  LogOut,
  Move,
  Palette,
  Share2,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import {
  AuthUser,
  LOVE_TARGET_META,
  LoveTarget,
  RoomData,
  RoomItem,
  RoomSummary,
  RoomThemeId,
  SURFACE_ZONE_META,
  SurfaceZone,
} from './types/room';
import { ROOM_THEMES, THEME_LIST } from './data/themes';
import { INITIAL_DEMO_ROOMS } from './data/demoRooms';
import {
  createRoom,
  deleteRoom,
  deleteRoomItem,
  fetchMe,
  fetchMyRooms,
  fetchPublicRooms,
  fetchRoomById,
  setAuthToken,
  updateRoom,
  updateRoomItem,
} from './utils/api';
import { RoomScene } from './components/RoomScene';
import { MemoryCardModal } from './components/MemoryCardModal';
import { StickerStudioModal } from './components/StickerStudioModal';
import { RoomSwitcherModal } from './components/RoomSwitcherModal';
import { AuthModal } from './components/AuthModal';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [myRooms, setMyRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomData>(INITIAL_DEMO_ROOMS[0]);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<RoomItem | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);

  const [studioOpen, setStudioOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);
  const [showHint, setShowHint] = useState(true);
  const [copiedShare, setCopiedShare] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const saveTimerRef = useRef<number | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? '' : cur)), 3200);
  };

  const refreshLists = useCallback(async (loggedInUser: AuthUser | null) => {
    try {
      const pub = await fetchPublicRooms();
      setPublicRooms(pub);
      if (loggedInUser) {
        const mine = await fetchMyRooms();
        setMyRooms(mine);
        return { pub, mine };
      } else {
        setMyRooms([]);
        return { pub, mine: [] as RoomSummary[] };
      }
    } catch (err) {
      console.warn('[Lovory] Backend unavailable, using local showcase fallback:', err);
      return null;
    }
  }, []);

  const openRoomById = useCallback(async (roomId: string) => {
    try {
      const full = await fetchRoomById(roomId);
      setActiveRoom(full);
      setSelectedItemId(null);
      setIsEditMode(false);
      const url = new URL(window.location.href);
      url.searchParams.set('room', full.id);
      window.history.replaceState({}, '', url.toString());
    } catch (err) {
      notify((err as Error).message || '打开房间失败');
    }
  }, []);

  // Initial cloud hydration
  useEffect(() => {
    (async () => {
      let currentUser: AuthUser | null = null;
      try {
        currentUser = await fetchMe();
        setUser(currentUser);
      } catch {
        // Offline fallback
      }
      const lists = await refreshLists(currentUser);
      if (!lists) return;

      const urlRoomId = new URLSearchParams(window.location.search).get('room');
      if (urlRoomId) {
        await openRoomById(urlRoomId);
        return;
      }
      const firstId = lists.mine[0]?.id || lists.pub[0]?.id;
      if (firstId) {
        await openRoomById(firstId);
      }
    })();
  }, [openRoomById, refreshLists]);

  useEffect(() => {
    const t = window.setTimeout(() => setShowHint(false), 7500);
    return () => window.clearTimeout(t);
  }, []);

  const theme = ROOM_THEMES[activeRoom.themeId] || ROOM_THEMES['cream-wood'];
  const canEdit = Boolean(activeRoom.isOwner);

  const selectedItem = useMemo(
    () => activeRoom.items.find((i) => i.id === selectedItemId) || null,
    [activeRoom.items, selectedItemId],
  );

  const handleAuthenticated = async (authedUser: AuthUser) => {
    setUser(authedUser);
    const lists = await refreshLists(authedUser);
    if (lists && lists.mine[0]) {
      await openRoomById(lists.mine[0].id);
      notify(`欢迎回来，${authedUser.nickname}！已进入你的专属爱物集屋`);
    }
  };

  const handleLogout = async () => {
    setAuthToken(null);
    setUser(null);
    setMyRooms([]);
    setIsEditMode(false);
    setSelectedItemId(null);
    const lists = await refreshLists(null);
    if (lists?.pub[0]) {
      await openRoomById(lists.pub[0].id);
    }
    notify('已退出登录');
  };

  const handleSelectItemIn3D = (item: RoomItem) => {
    if (isEditMode && canEdit) {
      setSelectedItemId(item.id);
    } else {
      setViewingItem(item);
    }
  };

  const handleItemCreated = (item: RoomItem) => {
    setActiveRoom((prev) => ({ ...prev, items: [...prev.items, item] }));
    setSelectedItemId(item.id);
    setIsEditMode(true);
    void refreshLists(user);
    notify('已直传云端 OSS 并摆进你的爱物集屋！');
  };

  const scheduleItemSave = (roomId: string, itemId: string, patch: Partial<RoomItem>) => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void updateRoomItem(roomId, itemId, patch).catch((err) =>
        console.warn('[Lovory] Position save failed:', err),
      );
    }, 260);
  };

  const handleUpdateItemImmediate = async (id: string, patch: Partial<RoomItem>) => {
    setActiveRoom((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
    setViewingItem((cur) => (cur && cur.id === id ? { ...cur, ...patch } : cur));
    if (canEdit) {
      try {
        const updated = await updateRoomItem(activeRoom.id, id, patch);
        setActiveRoom((prev) => ({
          ...prev,
          items: prev.items.map((it) => (it.id === id ? updated : it)),
        }));
        setViewingItem((cur) => (cur && cur.id === id ? updated : cur));
      } catch (err) {
        notify((err as Error).message || '保存修改失败');
      }
    }
  };

  const handleTransformSlide = (id: string, patch: Partial<RoomItem>) => {
    setActiveRoom((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
    if (canEdit) {
      scheduleItemSave(activeRoom.id, id, patch);
    }
  };

  const handleDeleteItem = async (id: string) => {
    setActiveRoom((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== id),
    }));
    if (selectedItemId === id) setSelectedItemId(null);
    if (canEdit) {
      try {
        await deleteRoomItem(activeRoom.id, id);
        void refreshLists(user);
      } catch (err) {
        notify((err as Error).message || '删除失败');
      }
    }
  };

  const handleSurfacePlace = (zone: SurfaceZone, localPos: [number, number, number]) => {
    if (!isEditMode || !selectedItem || !canEdit) return;
    handleTransformSlide(selectedItem.id, { zone, position: localPos });
  };

  const handleThemeChange = async (themeId: RoomThemeId) => {
    setActiveRoom((r) => ({ ...r, themeId }));
    if (canEdit) {
      try {
        await updateRoom(activeRoom.id, { themeId });
      } catch {
        // ignore transient errors
      }
    }
  };

  const handleCreateRoom = async (payload: {
    name: string;
    subtitle: string;
    loveTarget: LoveTarget;
    themeId: RoomThemeId;
    isPublic: boolean;
  }) => {
    const created = await createRoom(payload);
    setActiveRoom(created);
    setSelectedItemId(null);
    setIsEditMode(false);
    await refreshLists(user);
    const url = new URL(window.location.href);
    url.searchParams.set('room', created.id);
    window.history.replaceState({}, '', url.toString());
    notify(`新小屋「${created.name}」已创建！`);
  };

  const handleTogglePublic = async (room: RoomSummary) => {
    const updated = await updateRoom(room.id, { isPublic: !room.isPublic });
    if (activeRoom.id === room.id) {
      setActiveRoom(updated);
    }
    await refreshLists(user);
    notify(updated.isPublic ? '已设为公开房间，朋友可通过链接参观' : '已设为私密房间');
  };

  const handleDeleteRoom = async (roomId: string) => {
    await deleteRoom(roomId);
    const lists = await refreshLists(user);
    if (activeRoom.id === roomId) {
      const nextId = lists?.mine[0]?.id || lists?.pub[0]?.id;
      if (nextId) await openRoomById(nextId);
    }
  };

  const handleOpenStickerStudio = () => {
    if (!user) {
      setAuthOpen(true);
      notify('先登录或一键游客体验，就能把实拍贴纸永久珍藏进你的云端小屋！');
      return;
    }
    if (!canEdit) {
      if (myRooms[0]) {
        void openRoomById(myRooms[0].id).then(() => setStudioOpen(true));
        notify('已为你切回自己的小屋，开始制作专属贴纸吧！');
      } else {
        setSwitcherOpen(true);
      }
      return;
    }
    setStudioOpen(true);
  };

  const handleShareActive = () => {
    const shareUrl = `${window.location.origin}/?room=${activeRoom.id}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedShare(true);
    notify(
      activeRoom.isPublic
        ? '公开房间链接已复制，发给朋友即可走进参观！'
        : '当前房间为私密状态，可在「房间」里设为公开后再分享',
    );
    window.setTimeout(() => setCopiedShare(false), 2000);
  };

  const hudGlass = theme.isDark
    ? 'bg-[#2B2230]/82 text-[#F8EFE6] border-white/10'
    : 'bg-[#FFFDF9]/85 text-[#3A2E28] border-[#E7D8C5]/90';

  const hudSubtleText = theme.isDark ? 'text-[#CBBCC9]' : 'text-[#847266]';

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* === FULL-SCREEN BLENDER + THREE.JS 3D ROOM === */}
      <RoomScene
        room={activeRoom}
        theme={theme}
        selectedItemId={selectedItemId}
        isEditMode={isEditMode && canEdit}
        onSelectItem={handleSelectItemIn3D}
        onSurfacePlace={handleSurfacePlace}
      />

      {/* === TOP FLOATING HUD === */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3.5 sm:p-5">
        {/* Brand & Active Room Pill */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <button
            onClick={() => setSwitcherOpen(true)}
            className={`group flex items-center gap-2.5 rounded-2xl border px-3.5 py-2 shadow-soft backdrop-blur-md transition hover:scale-[1.01] ${hudGlass}`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E48B76] to-[#D96B59] text-white shadow-sm">
              <Heart className="h-4 w-4 fill-current" />
            </span>
            <div className="text-left">
              <div className="flex items-center gap-1.5">
                <span className="max-w-[140px] truncate font-serif text-sm font-bold leading-tight sm:max-w-[240px] sm:text-base">
                  {activeRoom.name}
                </span>
                <ChevronDown className={`h-3.5 w-3.5 shrink-0 ${hudSubtleText}`} />
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] ${hudSubtleText}`}>
                <span>Lovory · 爱物集屋</span>
                <span>·</span>
                <span>
                  {(LOVE_TARGET_META[activeRoom.loveTarget] || LOVE_TARGET_META.partner).emoji}{' '}
                  {(LOVE_TARGET_META[activeRoom.loveTarget] || LOVE_TARGET_META.partner).label}
                </span>
                <span className="hidden sm:inline">·</span>
                {activeRoom.isPublic ? (
                  <span className="hidden items-center gap-0.5 text-emerald-500 sm:inline-flex">
                    <Globe className="h-2.5 w-2.5" /> 公开
                  </span>
                ) : (
                  <span className="hidden items-center gap-0.5 sm:inline-flex">
                    <Lock className="h-2.5 w-2.5" /> 私密
                  </span>
                )}
              </div>
            </div>
          </button>
        </div>

        {/* Right Controls: Share, Theme Switcher & Account */}
        <div className="pointer-events-auto relative flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={handleShareActive}
            className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-semibold shadow-soft backdrop-blur-md transition hover:scale-[1.02] ${hudGlass}`}
            title="复制分享链接"
          >
            {copiedShare ? (
              <Check className="h-4 w-4 text-emerald-500" />
            ) : (
              <Share2 className="h-4 w-4 text-[#D97B66]" />
            )}
            <span className="hidden md:inline">{copiedShare ? '已复制' : '分享'}</span>
          </button>

          <button
            onClick={() => setThemeDrawerOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-semibold shadow-soft backdrop-blur-md transition hover:scale-[1.02] ${hudGlass}`}
            title="切换房间氛围"
          >
            <Palette className="h-4 w-4 text-[#D97B66]" />
            <span className="hidden sm:inline">{theme.name}</span>
          </button>

          {user ? (
            <div
              className={`flex items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-semibold shadow-soft backdrop-blur-md ${hudGlass}`}
            >
              <User className="h-3.5 w-3.5 text-[#D97B66]" />
              <span className="hidden max-w-[90px] truncate sm:inline">{user.nickname}</span>
              <button
                onClick={handleLogout}
                className="ml-0.5 rounded-lg p-0.5 opacity-65 transition hover:opacity-100"
                title="退出登录"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#D97B66] px-3.5 py-2.5 text-xs font-semibold text-white shadow-soft transition hover:bg-[#C66A56]"
            >
              <User className="h-3.5 w-3.5" />
              <span>登录 / 体验</span>
            </button>
          )}

          <AnimatePresence>
            {themeDrawerOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                className={`absolute right-0 top-12 w-56 rounded-2xl border p-2 shadow-paper backdrop-blur-xl ${hudGlass}`}
              >
                <div className={`px-2 py-1 text-[11px] font-medium ${hudSubtleText}`}>
                  实时切换房间画风
                </div>
                <div className="mt-1 space-y-1">
                  {THEME_LIST.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        void handleThemeChange(t.id);
                        setThemeDrawerOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                        t.id === theme.id
                          ? 'bg-[#D97B66]/15 ring-1 ring-[#D97B66]/40'
                          : 'hover:bg-black/5'
                      }`}
                    >
                      <span
                        className="h-5 w-5 shrink-0 rounded-full border border-white/60 shadow-sm"
                        style={{ backgroundColor: t.badgeColor }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold">{t.name}</div>
                        <div className={`truncate text-[10px] ${hudSubtleText}`}>{t.tagline}</div>
                      </div>
                      {t.id === theme.id && <Check className="h-3.5 w-3.5 text-[#D97B66]" />}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* === TOAST BANNER === */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="pointer-events-none fixed left-1/2 top-20 z-40 -translate-x-1/2"
          >
            <div className="rounded-full bg-[#3A2E28]/90 px-4 py-2 text-xs font-medium text-[#FFF8EE] shadow-paper backdrop-blur-md">
              {toastMsg}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === SUBTLE INTERACTION HINT === */}
      <AnimatePresence>
        {showHint && !isEditMode && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="pointer-events-none fixed bottom-24 left-1/2 z-10 -translate-x-1/2"
          >
            <div
              className={`flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-1.5 text-[11px] shadow-soft backdrop-blur-md ${hudGlass}`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#D97B66]" />
              <span>拖拽旋转视角 · 滚轮/双指缩放 · 点击房间里的贴纸查看记忆故事</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === EDIT MODE FLOATING ADJUSTMENT BAR === */}
      <AnimatePresence>
        {isEditMode && canEdit && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2"
          >
            <div className={`rounded-3xl border p-4 shadow-paper backdrop-blur-xl ${hudGlass}`}>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#D97B66] text-white">
                    <Move className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-xs font-bold">
                    {selectedItem
                      ? `正在摆放：${selectedItem.title}`
                      : '点击房间里任意贴纸，即可调整摆放位置'}
                  </span>
                </div>
                <button
                  onClick={() => {
                    setIsEditMode(false);
                    setSelectedItemId(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#D97B66] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#C66A56]"
                >
                  <Check className="h-3.5 w-3.5" /> 完成摆放
                </button>
              </div>

              {selectedItem ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(SURFACE_ZONE_META) as SurfaceZone[]).map((z) => (
                      <button
                        key={z}
                        onClick={() =>
                          handleTransformSlide(selectedItem.id, {
                            zone: z,
                            position:
                              z === 'back-wall'
                                ? [-0.9, 1.95, 0]
                                : z === 'left-wall'
                                  ? [0.2, 2.0, 0]
                                  : [0, 0, 0],
                          })
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                          selectedItem.zone === z
                            ? 'bg-[#D97B66] text-white shadow-sm'
                            : 'bg-black/5 hover:bg-black/10'
                        }`}
                      >
                        {SURFACE_ZONE_META[z].label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                    <label className="block">
                      <span className={`text-[10px] ${hudSubtleText}`}>左右位置</span>
                      <input
                        type="range"
                        min={selectedItem.zone === 'back-wall' ? -2.0 : -1.2}
                        max={selectedItem.zone === 'back-wall' ? 0.3 : 1.2}
                        step={0.04}
                        value={selectedItem.position[0]}
                        onChange={(e) =>
                          handleTransformSlide(selectedItem.id, {
                            position: [
                              Number(e.target.value),
                              selectedItem.position[1],
                              selectedItem.position[2],
                            ],
                          })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>

                    <label className="block">
                      <span className={`text-[10px] ${hudSubtleText}`}>
                        {SURFACE_ZONE_META[selectedItem.zone].isWall ? '上下高度' : '前后位置'}
                      </span>
                      {SURFACE_ZONE_META[selectedItem.zone].isWall ? (
                        <input
                          type="range"
                          min={1.15}
                          max={2.65}
                          step={0.04}
                          value={selectedItem.position[1]}
                          onChange={(e) =>
                            handleTransformSlide(selectedItem.id, {
                              position: [
                                selectedItem.position[0],
                                Number(e.target.value),
                                selectedItem.position[2],
                              ],
                            })
                          }
                          className="w-full accent-[#D97B66]"
                        />
                      ) : (
                        <input
                          type="range"
                          min={-1.0}
                          max={1.0}
                          step={0.04}
                          value={selectedItem.position[2]}
                          onChange={(e) =>
                            handleTransformSlide(selectedItem.id, {
                              position: [
                                selectedItem.position[0],
                                selectedItem.position[1],
                                Number(e.target.value),
                              ],
                            })
                          }
                          className="w-full accent-[#D97B66]"
                        />
                      )}
                    </label>

                    <label className="block">
                      <span className={`text-[10px] ${hudSubtleText}`}>缩放大小</span>
                      <input
                        type="range"
                        min={0.45}
                        max={1.55}
                        step={0.05}
                        value={selectedItem.scale}
                        onChange={(e) =>
                          handleTransformSlide(selectedItem.id, { scale: Number(e.target.value) })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>

                    <label className="block">
                      <span className={`text-[10px] ${hudSubtleText}`}>角度 / 倾斜</span>
                      <input
                        type="range"
                        min={SURFACE_ZONE_META[selectedItem.zone].isWall ? -0.35 : -1.5}
                        max={SURFACE_ZONE_META[selectedItem.zone].isWall ? 0.35 : 1.5}
                        step={0.04}
                        value={selectedItem.rotation}
                        onChange={(e) =>
                          handleTransformSlide(selectedItem.id, { rotation: Number(e.target.value) })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-0.5 text-[11px]">
                    <span className={hudSubtleText}>
                      自动云端保存 · 也可直接点击墙面、书桌或展架瞬移
                    </span>
                    <button
                      onClick={() => void handleDeleteItem(selectedItem.id)}
                      className="inline-flex items-center gap-1 text-rose-500 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" /> 删除
                    </button>
                  </div>
                </div>
              ) : (
                <p className={`text-xs ${hudSubtleText}`}>
                  在房间里点选任意一张贴纸或立牌，即可自由切换墙面/桌面位置、缩放和旋转角度。
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === MAIN BOTTOM FLOATING DOCK === */}
      <AnimatePresence>
        {!isEditMode && (
          <motion.nav
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-5 left-1/2 z-20 -translate-x-1/2"
          >
            <div
              className={`flex items-center gap-2 rounded-full border p-1.5 shadow-paper backdrop-blur-xl ${hudGlass}`}
            >
              <button
                onClick={() => setSwitcherOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold transition hover:bg-black/5"
              >
                <Layers className="h-4 w-4 text-[#D97B66]" />
                <span>广场与房间</span>
              </button>

              <button
                onClick={handleOpenStickerStudio}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-5 py-2.5 text-xs font-bold text-white shadow-soft transition hover:brightness-105 active:scale-95"
              >
                <Camera className="h-4 w-4" />
                <span>{canEdit ? '拍物件做贴纸' : '装扮我的小屋'}</span>
              </button>

              {canEdit && (
                <button
                  onClick={() => {
                    setIsEditMode(true);
                    if (!selectedItemId && activeRoom.items.length > 0) {
                      setSelectedItemId(activeRoom.items[0].id);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold transition hover:bg-black/5"
                >
                  <Move className="h-4 w-4 text-[#D97B66]" />
                  <span>摆位置</span>
                </button>
              )}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      {/* === MODALS === */}
      <MemoryCardModal
        item={viewingItem}
        canEdit={canEdit}
        onClose={() => setViewingItem(null)}
        onUpdateItem={handleUpdateItemImmediate}
        onDeleteItem={handleDeleteItem}
        onStartAdjust={(item) => {
          setSelectedItemId(item.id);
          setIsEditMode(true);
        }}
      />

      <StickerStudioModal
        open={studioOpen}
        roomId={activeRoom.id}
        defaultLoveTarget={activeRoom.loveTarget}
        onClose={() => setStudioOpen(false)}
        onItemCreated={handleItemCreated}
      />

      <RoomSwitcherModal
        open={switcherOpen}
        user={user}
        myRooms={myRooms}
        publicRooms={publicRooms}
        activeRoomId={activeRoom.id}
        onClose={() => setSwitcherOpen(false)}
        onSelectRoom={(id) => void openRoomById(id)}
        onCreateRoom={handleCreateRoom}
        onTogglePublic={handleTogglePublic}
        onDeleteRoom={handleDeleteRoom}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => void handleAuthenticated(u)}
      />
    </div>
  );
}
