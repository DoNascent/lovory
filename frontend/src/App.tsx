import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  ChevronDown,
  Globe,
  Heart,
  Layers,
  Lock,
  Move,
  Palette,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  LOVE_TARGET_META,
  RoomData,
  RoomItem,
  RoomThemeId,
  SURFACE_ZONE_META,
  SurfaceZone,
} from './types/room';
import { ROOM_THEMES, THEME_LIST } from './data/themes';
import { INITIAL_DEMO_ROOMS } from './data/demoRooms';
import { loadRooms, resetDemoRooms, saveRooms } from './utils/storage';
import { RoomScene } from './components/RoomScene';
import { MemoryCardModal } from './components/MemoryCardModal';
import { StickerStudioModal } from './components/StickerStudioModal';
import { RoomSwitcherModal } from './components/RoomSwitcherModal';

export default function App() {
  const [rooms, setRooms] = useState<RoomData[]>(INITIAL_DEMO_ROOMS);
  const [activeRoomId, setActiveRoomId] = useState<string>(INITIAL_DEMO_ROOMS[0].id);
  const [hydrated, setHydrated] = useState(false);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<RoomItem | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);

  const [studioOpen, setStudioOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);
  const [showHint, setShowHint] = useState(true);

  useEffect(() => {
    loadRooms().then((loaded) => {
      setRooms(loaded);
      const urlRoom = new URLSearchParams(window.location.search).get('room');
      const matched = urlRoom ? loaded.find((r) => r.id === urlRoom) : undefined;
      setActiveRoomId(matched ? matched.id : loaded[0].id);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void saveRooms(rooms);
  }, [rooms, hydrated]);

  useEffect(() => {
    const t = window.setTimeout(() => setShowHint(false), 7500);
    return () => window.clearTimeout(t);
  }, []);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || rooms[0],
    [rooms, activeRoomId],
  );

  const theme = ROOM_THEMES[activeRoom.themeId] || ROOM_THEMES['cream-wood'];

  const selectedItem = useMemo(
    () => activeRoom.items.find((i) => i.id === selectedItemId) || null,
    [activeRoom.items, selectedItemId],
  );

  const updateActiveRoom = (updater: (room: RoomData) => RoomData) => {
    setRooms((prev) =>
      prev.map((room) => (room.id === activeRoom.id ? updater(room) : room)),
    );
  };

  const handleSelectItemIn3D = (item: RoomItem) => {
    if (isEditMode) {
      setSelectedItemId(item.id);
    } else {
      setViewingItem(item);
    }
  };

  const handleAddItem = (item: RoomItem) => {
    updateActiveRoom((r) => ({ ...r, items: [...r.items, item] }));
    setSelectedItemId(item.id);
    setIsEditMode(true);
  };

  const handleUpdateItem = (id: string, patch: Partial<RoomItem>) => {
    updateActiveRoom((r) => ({
      ...r,
      items: r.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
    setViewingItem((cur) => (cur && cur.id === id ? { ...cur, ...patch } : cur));
  };

  const handleDeleteItem = (id: string) => {
    updateActiveRoom((r) => ({
      ...r,
      items: r.items.filter((it) => it.id !== id),
    }));
    if (selectedItemId === id) setSelectedItemId(null);
  };

  const handleSurfacePlace = (zone: SurfaceZone, localPos: [number, number, number]) => {
    if (!isEditMode || !selectedItem) return;
    handleUpdateItem(selectedItem.id, { zone, position: localPos });
  };

  const handleThemeChange = (themeId: RoomThemeId) => {
    updateActiveRoom((r) => ({ ...r, themeId }));
  };

  const handleCreateRoom = (room: RoomData) => {
    setRooms((prev) => [room, ...prev]);
    setActiveRoomId(room.id);
    setSelectedItemId(null);
    setIsEditMode(false);
  };

  const handleTogglePublic = (id: string) => {
    setRooms((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isPublic: !r.isPublic } : r)),
    );
  };

  const handleResetDemo = async () => {
    const fresh = await resetDemoRooms();
    setRooms(fresh);
    setActiveRoomId(fresh[0].id);
    setSelectedItemId(null);
    setIsEditMode(false);
  };

  const hudGlass = theme.isDark
    ? 'bg-[#2B2230]/80 text-[#F8EFE6] border-white/10'
    : 'bg-[#FFFDF9]/82 text-[#3A2E28] border-[#E7D8C5]/90';

  const hudSubtleText = theme.isDark ? 'text-[#CBBCC9]' : 'text-[#847266]';

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* === FULL-SCREEN INTERACTIVE 3D ROOM === */}
      <RoomScene
        room={activeRoom}
        theme={theme}
        selectedItemId={selectedItemId}
        isEditMode={isEditMode}
        onSelectItem={handleSelectItemIn3D}
        onSurfacePlace={handleSurfacePlace}
      />

      {/* === TOP FLOATING HUD === */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between p-3.5 sm:p-5">
        {/* Brand & Active Room Pill */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <button
            onClick={() => setSwitcherOpen(true)}
            className={`group flex items-center gap-2.5 rounded-2xl border px-3.5 py-2 shadow-soft backdrop-blur-md transition hover:scale-[1.01] ${hudGlass}`}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#E48B76] to-[#D96B59] text-white shadow-sm">
              <Heart className="h-4 w-4 fill-current" />
            </span>
            <div className="text-left">
              <div className="flex items-center gap-1.5">
                <span className="font-serif text-sm font-bold leading-tight sm:text-base">
                  {activeRoom.name}
                </span>
                <ChevronDown className={`h-3.5 w-3.5 ${hudSubtleText}`} />
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] ${hudSubtleText}`}>
                <span>Lovory · 爱物集屋</span>
                <span>·</span>
                <span>
                  {LOVE_TARGET_META[activeRoom.loveTarget].emoji}{' '}
                  {LOVE_TARGET_META[activeRoom.loveTarget].label}
                </span>
                <span>·</span>
                {activeRoom.isPublic ? (
                  <span className="inline-flex items-center gap-0.5 text-emerald-500">
                    <Globe className="h-2.5 w-2.5" /> 公开
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5">
                    <Lock className="h-2.5 w-2.5" /> 私密
                  </span>
                )}
              </div>
            </div>
          </button>
        </div>

        {/* Right Controls: Live Theme Switcher */}
        <div className="pointer-events-auto relative flex items-center gap-2">
          <button
            onClick={() => setThemeDrawerOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold shadow-soft backdrop-blur-md transition hover:scale-[1.02] ${hudGlass}`}
          >
            <Palette className="h-4 w-4 text-[#D97B66]" />
            <span className="hidden sm:inline">{theme.name}</span>
          </button>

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
                        handleThemeChange(t.id);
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

      {/* === SUBTLE INTERACTION HINT TOAST === */}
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
        {isEditMode && (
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
                  {/* Surface Zone Quick Switch */}
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(SURFACE_ZONE_META) as SurfaceZone[]).map((z) => (
                      <button
                        key={z}
                        onClick={() =>
                          handleUpdateItem(selectedItem.id, {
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

                  {/* Position / Scale / Rotation Sliders */}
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
                          handleUpdateItem(selectedItem.id, {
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
                            handleUpdateItem(selectedItem.id, {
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
                            handleUpdateItem(selectedItem.id, {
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
                          handleUpdateItem(selectedItem.id, { scale: Number(e.target.value) })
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
                          handleUpdateItem(selectedItem.id, { rotation: Number(e.target.value) })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-0.5 text-[11px]">
                    <span className={hudSubtleText}>
                      小技巧：也可以直接点击墙面、书桌或展架把贴纸瞬移过去
                    </span>
                    <button
                      onClick={() => handleDeleteItem(selectedItem.id)}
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

      {/* === MAIN BOTTOM FLOATING DOCK (NON-EDIT MODE) === */}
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
                <span>房间 ({rooms.length})</span>
              </button>

              <button
                onClick={() => setStudioOpen(true)}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-5 py-2.5 text-xs font-bold text-white shadow-soft transition hover:brightness-105 active:scale-95"
              >
                <Camera className="h-4 w-4" />
                <span>拍物件做贴纸</span>
              </button>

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
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      {/* === MODALS === */}
      <MemoryCardModal
        item={viewingItem}
        onClose={() => setViewingItem(null)}
        onUpdateItem={handleUpdateItem}
        onDeleteItem={handleDeleteItem}
        onStartAdjust={(item) => {
          setSelectedItemId(item.id);
          setIsEditMode(true);
        }}
      />

      <StickerStudioModal
        open={studioOpen}
        defaultLoveTarget={activeRoom.loveTarget}
        onClose={() => setStudioOpen(false)}
        onAddItem={handleAddItem}
      />

      <RoomSwitcherModal
        open={switcherOpen}
        rooms={rooms}
        activeRoomId={activeRoom.id}
        onClose={() => setSwitcherOpen(false)}
        onSelectRoom={(id) => {
          setActiveRoomId(id);
          setSelectedItemId(null);
          setIsEditMode(false);
        }}
        onCreateRoom={handleCreateRoom}
        onTogglePublic={handleTogglePublic}
        onResetDemo={handleResetDemo}
      />
    </div>
  );
}
