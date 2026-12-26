import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  LayoutTemplate,
  Plus,
  RotateCw,
  Sofa,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  FurnitureInstance,
  RoomItem,
  SURFACE_ZONE_META,
  SurfaceZone,
  UserAsset,
} from '../types/room';
import {
  FURNITURE_BY_ID,
  FURNITURE_CATALOG,
  FURNITURE_COLOR_PALETTE,
  ROOM_LAYOUT_TEMPLATES,
  RoomLayoutTemplate,
} from '../data/furnitureCatalog';
import { OSS_IMG_CORS } from '../utils/api';

interface DecorateDockProps {
  editTab: 'furniture' | 'stickers';
  onTabChange: (tab: 'furniture' | 'stickers') => void;
  isDark: boolean;
  hudSubtleText: string;
  // Furniture controls
  selectedFurniture: FurnitureInstance | null;
  onAddFurniture: (catalogId: string) => void;
  onUpdateFurniture: (id: string, patch: Partial<FurnitureInstance>) => void;
  onRemoveFurniture: (id: string) => void;
  onDeselectFurniture: () => void;
  onApplyTemplate: (template: RoomLayoutTemplate) => void;
  // Sticker & Asset library controls
  selectedItem: RoomItem | null;
  myAssets: UserAsset[];
  onOpenStickerStudio: () => void;
  onReuseAsset: (asset: UserAsset) => void;
  onUpdateItem: (id: string, patch: Partial<RoomItem>) => void;
  onDeleteItem: (id: string) => void;
  onDeselectItem: () => void;
  onDone: () => void;
}

type FurnPropTab = 'color' | 'transform' | 'position';
type ItemPropTab = 'transform' | 'surface' | 'position';

export const DecorateDock: React.FC<DecorateDockProps> = ({
  editTab,
  onTabChange,
  isDark,
  hudSubtleText,
  selectedFurniture,
  onAddFurniture,
  onUpdateFurniture,
  onRemoveFurniture,
  onDeselectFurniture,
  onApplyTemplate,
  selectedItem,
  myAssets,
  onOpenStickerStudio,
  onReuseAsset,
  onUpdateItem,
  onDeleteItem,
  onDeselectItem,
  onDone,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [furnPropTab, setFurnPropTab] = useState<FurnPropTab>('transform');
  const [itemPropTab, setItemPropTab] = useState<ItemPropTab>('transform');
  const [tipDismissed, setTipDismissed] = useState(false);
  const templateMenuRef = useRef<HTMLDivElement | null>(null);

  const furnCatalog = selectedFurniture ? FURNITURE_BY_ID[selectedFurniture.catalogId] : null;
  const isWallFurn = furnCatalog?.category === 'wall';
  const hasSelection = Boolean((selectedFurniture && furnCatalog) || selectedItem);

  // Auto-expand bottom dock whenever a user selects an object so parameters are immediately accessible
  useEffect(() => {
    if (hasSelection) {
      setCollapsed(false);
    }
  }, [selectedFurniture?.id, selectedItem?.id, hasSelection]);

  useEffect(() => {
    if (!templateMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (templateMenuRef.current && !templateMenuRef.current.contains(e.target as Node)) {
        setTemplateMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [templateMenuOpen]);

  // Semi-transparent glass dock so the 3D room behind it always stays visible & live!
  const dockGlass = isDark
    ? 'border-white/15 bg-[#1C1829]/80 text-[#F7EFE7]'
    : 'border-white/75 bg-[#FFFDF9]/80 text-[#3A2E28]';

  const popoverGlass = isDark
    ? 'border-white/15 bg-[#221D31]/95 text-[#F7EFE7]'
    : 'border-[#E7D8C5]/90 bg-[#FFFDF9]/95 text-[#3A2E28]';

  const pillTrack = isDark ? 'bg-white/10' : 'bg-black/[0.06]';
  const softBtn = isDark
    ? 'bg-white/10 text-[#F7EFE7] hover:bg-white/15'
    : 'bg-black/[0.05] text-[#3A2E28] hover:bg-black/10';
  const chipCard = isDark
    ? 'border-white/15 bg-white/10 text-[#F7EFE7] hover:border-[#E08A74] hover:bg-white/15'
    : 'border-black/10 bg-white/85 text-[#3A2E28] hover:border-[#D97B66] hover:bg-white';

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex flex-col items-center gap-2 px-2.5 sm:px-4"
    >
      {/* Slim, non-overlapping dismissible drag tip directly above the bottom dock (NEVER blocks top header!) */}
      <AnimatePresence>
        {hasSelection && !tipDismissed && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="pointer-events-auto inline-flex max-w-[94vw] items-center gap-2 rounded-full border border-white/20 bg-[#231B1A]/80 px-3 py-1.5 text-[11px] font-medium text-[#FFF8EE] shadow-paper backdrop-blur-md"
          >
            <span className="truncate">
              按住物体本体或「按住拖动」即可移动，下方实时调参数
            </span>
            <button
              type="button"
              onClick={() => setTipDismissed(true)}
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/15 text-white/85 transition hover:bg-white/25"
              aria-label="关闭操作提示"
            >
              <X className="h-3 w-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === LIVE SEMI-TRANSPARENT BOTTOM DOCK === */}
      <div
        className={`pointer-events-auto relative w-full max-w-2xl rounded-3xl border px-3 py-2.5 shadow-paper backdrop-blur-xl transition-all sm:px-3.5 ${dockGlass}`}
      >
        {/* MODE A: Selected Furniture Inline Live Controls (zero modal blur covering the 3D room!) */}
        {selectedFurniture && furnCatalog ? (
          <div>
            {/* Row 1: Furniture Name + Sub-tabs (Chinese text priority, zero wrapping!) + Remove + Close */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="hidden text-sm sm:inline">{furnCatalog.emoji}</span>
                <span className="max-w-[78px] truncate text-xs font-bold sm:max-w-[120px]">
                  {furnCatalog.name}
                </span>
                <div className={`flex shrink-0 items-center gap-0.5 rounded-full p-0.5 ${pillTrack}`}>
                  {(
                    [
                      { id: 'transform', label: '旋转缩放' },
                      { id: 'position', label: '位置' },
                      { id: 'color', label: '换色' },
                    ] as { id: FurnPropTab; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setFurnPropTab(t.id);
                        setCollapsed(false);
                      }}
                      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold transition sm:px-2.5 ${
                        furnPropTab === t.id
                          ? 'bg-[#D97B66] text-white shadow-sm'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onRemoveFurniture(selectedFurniture.id)}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-rose-500/15 px-2 py-1.5 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-600 hover:text-white"
                  title="收起这件家具"
                >
                  <Trash2 className="hidden h-3 w-3 sm:inline" />
                  <span>收起</span>
                </button>
                <button
                  type="button"
                  onClick={onDeselectFurniture}
                  className="inline-flex shrink-0 items-center whitespace-nowrap rounded-xl bg-[#D97B66] px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-[#C66A56]"
                  title="完成当前家具调整并返回目录"
                >
                  完成
                </button>
              </div>
            </div>

            {/* Row 2: Active Live Parameter Strip */}
            {!collapsed && (
              <div className="mt-2.5">
                {furnPropTab === 'color' && (
                  <div className="lovory-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {FURNITURE_COLOR_PALETTE.map((sw) => {
                      const isCurrent = (selectedFurniture.color || undefined) === sw.hex;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => onUpdateFurniture(selectedFurniture.id, { color: sw.hex })}
                          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] transition ${
                            isCurrent
                              ? 'border-[#D97B66] bg-[#D97B66] font-bold text-white shadow-sm'
                              : chipCard
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/20"
                            style={{ background: sw.swatch }}
                          />
                          <span>{sw.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {furnPropTab === 'transform' && (
                  <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateFurniture(selectedFurniture.id, {
                          rotation: selectedFurniture.rotation + Math.PI / 2,
                        })
                      }
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[#D97B66]/20 px-2.5 py-1.5 text-[11px] font-semibold text-[#D97B66] transition hover:bg-[#D97B66] hover:text-white"
                    >
                      <RotateCw className="h-3 w-3" />
                      <span>转 90°</span>
                    </button>
                    <label className="flex min-w-[110px] flex-1 items-center gap-2">
                      <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                        旋转
                      </span>
                      <input
                        type="range"
                        min={-Math.PI}
                        max={Math.PI}
                        step={0.08}
                        value={selectedFurniture.rotation}
                        onChange={(e) =>
                          onUpdateFurniture(selectedFurniture.id, {
                            rotation: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>
                    <label className="flex min-w-[110px] flex-1 items-center gap-2">
                      <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                        大小
                      </span>
                      <input
                        type="range"
                        min={0.65}
                        max={1.35}
                        step={0.05}
                        value={selectedFurniture.scale}
                        onChange={(e) =>
                          onUpdateFurniture(selectedFurniture.id, {
                            scale: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>
                  </div>
                )}

                {furnPropTab === 'position' && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center gap-2">
                      <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                        左右
                      </span>
                      <input
                        type="range"
                        min={-2.12}
                        max={2.12}
                        step={0.05}
                        value={selectedFurniture.position[0]}
                        onChange={(e) =>
                          onUpdateFurniture(selectedFurniture.id, {
                            position: [
                              Number(e.target.value),
                              selectedFurniture.position[1],
                              selectedFurniture.position[2],
                            ],
                          })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                        {isWallFurn ? '高度' : '前后'}
                      </span>
                      {isWallFurn ? (
                        <input
                          type="range"
                          min={1.1}
                          max={2.6}
                          step={0.05}
                          value={selectedFurniture.position[1]}
                          onChange={(e) =>
                            onUpdateFurniture(selectedFurniture.id, {
                              position: [
                                selectedFurniture.position[0],
                                Number(e.target.value),
                                selectedFurniture.position[2],
                              ],
                            })
                          }
                          className="w-full accent-[#D97B66]"
                        />
                      ) : (
                        <input
                          type="range"
                          min={-2.12}
                          max={2.12}
                          step={0.05}
                          value={selectedFurniture.position[2]}
                          onChange={(e) =>
                            onUpdateFurniture(selectedFurniture.id, {
                              position: [
                                selectedFurniture.position[0],
                                selectedFurniture.position[1],
                                Number(e.target.value),
                              ],
                            })
                          }
                          className="w-full accent-[#D97B66]"
                        />
                      )}
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : selectedItem ? (
          /* MODE B: Selected Keepsake Inline Live Controls */
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="max-w-[78px] truncate text-xs font-bold sm:max-w-[120px]">
                  {selectedItem.title}
                </span>
                <div className={`flex shrink-0 items-center gap-0.5 rounded-full p-0.5 ${pillTrack}`}>
                  {(
                    [
                      { id: 'transform', label: '大小角度' },
                      { id: 'position', label: '位置' },
                      { id: 'surface', label: '吸附面' },
                    ] as { id: ItemPropTab; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setItemPropTab(t.id);
                        setCollapsed(false);
                      }}
                      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold transition sm:px-2.5 ${
                        itemPropTab === t.id
                          ? 'bg-[#D97B66] text-white shadow-sm'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onDeleteItem(selectedItem.id)}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-rose-500/15 px-2 py-1.5 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-600 hover:text-white"
                  title="移出此房间"
                >
                  <Trash2 className="hidden h-3 w-3 sm:inline" />
                  <span>移出</span>
                </button>
                <button
                  type="button"
                  onClick={onDeselectItem}
                  className="inline-flex shrink-0 items-center whitespace-nowrap rounded-xl bg-[#D97B66] px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-[#C66A56]"
                  title="完成当前爱物调整并返回目录"
                >
                  完成
                </button>
              </div>
            </div>

            {!collapsed && (
              <div className="mt-2.5">
                {itemPropTab === 'transform' && (
                  <div
                    className={`grid gap-3 ${
                      SURFACE_ZONE_META[selectedItem.zone].isWall
                        ? 'grid-cols-2'
                        : 'grid-cols-2 sm:grid-cols-3'
                    }`}
                  >
                    <label className="flex items-center gap-2">
                      <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                        大小
                      </span>
                      <input
                        type="range"
                        min={0.45}
                        max={1.55}
                        step={0.05}
                        value={selectedItem.scale}
                        onChange={(e) =>
                          onUpdateItem(selectedItem.id, { scale: Number(e.target.value) })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                        {SURFACE_ZONE_META[selectedItem.zone].isWall ? '角度' : '旋转'}
                      </span>
                      <input
                        type="range"
                        min={SURFACE_ZONE_META[selectedItem.zone].isWall ? -0.35 : -Math.PI}
                        max={SURFACE_ZONE_META[selectedItem.zone].isWall ? 0.35 : Math.PI}
                        step={0.05}
                        value={selectedItem.rotation}
                        onChange={(e) =>
                          onUpdateItem(selectedItem.id, { rotation: Number(e.target.value) })
                        }
                        className="w-full accent-[#D97B66]"
                      />
                    </label>
                    {!SURFACE_ZONE_META[selectedItem.zone].isWall && (() => {
                      const effectiveTilt =
                        typeof selectedItem.tilt === 'number'
                          ? selectedItem.tilt
                          : selectedItem.zone === 'bed'
                            ? Math.PI / 2
                            : 0;
                      const deg = Math.round((effectiveTilt * 180) / Math.PI);
                      return (
                        <label className="col-span-2 flex items-center gap-2 sm:col-span-1">
                          <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                            倾斜 {deg === 0 ? '直立' : deg >= 88 ? '平躺' : `${deg}°`}
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={Math.PI / 2}
                            step={0.05}
                            value={effectiveTilt}
                            onChange={(e) =>
                              onUpdateItem(selectedItem.id, { tilt: Number(e.target.value) })
                            }
                            className="w-full accent-[#D97B66]"
                          />
                        </label>
                      );
                    })()}
                  </div>
                )}

                {itemPropTab === 'surface' && (
                  <div className="lovory-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {(Object.keys(SURFACE_ZONE_META) as SurfaceZone[]).map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() =>
                          onUpdateItem(selectedItem.id, {
                            zone: z,
                            position:
                              z === 'back-wall'
                                ? [-0.9, 1.95, 0]
                                : z === 'left-wall'
                                  ? [0.2, 2.0, 0]
                                  : [0, 0, 0],
                          })
                        }
                        className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          selectedItem.zone === z
                            ? 'border-[#D97B66] bg-[#D97B66] text-white shadow-sm'
                            : chipCard
                        }`}
                      >
                        {SURFACE_ZONE_META[z].label}
                      </button>
                    ))}
                  </div>
                )}

                {itemPropTab === 'position' && (
                  <div
                    className={`grid gap-3 ${
                      SURFACE_ZONE_META[selectedItem.zone].isWall
                        ? 'grid-cols-2'
                        : 'grid-cols-2 sm:grid-cols-3'
                    }`}
                  >
                    <label className="flex items-center gap-2">
                      <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                        左右
                      </span>
                      <input
                        type="range"
                        min={
                          selectedItem.zone === 'back-wall'
                            ? -2.12
                            : selectedItem.zone === 'left-wall'
                              ? -2.1
                              : selectedItem.zone === 'floor'
                                ? -2.15
                                : -1.1
                        }
                        max={
                          selectedItem.zone === 'back-wall'
                            ? 2.1
                            : selectedItem.zone === 'left-wall'
                              ? 2.1
                              : selectedItem.zone === 'floor'
                                ? 1.54
                                : 1.1
                        }
                        step={0.04}
                        value={selectedItem.position[0]}
                        onChange={(e) =>
                          onUpdateItem(selectedItem.id, {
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
                    <label className="flex items-center gap-2">
                      <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                        {SURFACE_ZONE_META[selectedItem.zone].isWall ? '高度' : '前后'}
                      </span>
                      {SURFACE_ZONE_META[selectedItem.zone].isWall ? (
                        <input
                          type="range"
                          min={0.45}
                          max={2.78}
                          step={0.04}
                          value={selectedItem.position[1]}
                          onChange={(e) =>
                            onUpdateItem(selectedItem.id, {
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
                          min={selectedItem.zone === 'floor' ? -2.43 : -1.0}
                          max={selectedItem.zone === 'floor' ? 1.43 : 1.0}
                          step={0.04}
                          value={selectedItem.position[2]}
                          onChange={(e) =>
                            onUpdateItem(selectedItem.id, {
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
                    {!SURFACE_ZONE_META[selectedItem.zone].isWall && (
                      <label className="col-span-2 flex items-center gap-2 sm:col-span-1">
                        <span className={`shrink-0 whitespace-nowrap text-[11px] ${hudSubtleText}`}>
                          抬高
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1.6}
                          step={0.02}
                          value={selectedItem.elevation ?? 0}
                          onChange={(e) =>
                            onUpdateItem(selectedItem.id, { elevation: Number(e.target.value) })
                          }
                          className="w-full accent-[#D97B66]"
                        />
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* MODE C: Default Catalog Strip (Horizontal Chinese text priority, NEVER wraps vertically!) */
          <div>
            <div className={`flex items-center justify-between gap-1.5 ${collapsed ? '' : 'mb-2'}`}>
              <div className={`flex shrink-0 items-center gap-0.5 rounded-full p-0.5 ${pillTrack}`}>
                <button
                  type="button"
                  onClick={() => {
                    onTabChange('furniture');
                    setCollapsed(false);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold transition ${
                    editTab === 'furniture'
                      ? 'bg-[#D97B66] text-white shadow-sm'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <Sofa className="hidden h-3.5 w-3.5 sm:inline" />
                  <span>家具</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTabChange('stickers');
                    setCollapsed(false);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold transition ${
                    editTab === 'stickers'
                      ? 'bg-[#D97B66] text-white shadow-sm'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <Sparkles className="hidden h-3.5 w-3.5 sm:inline" />
                  <span>爱物</span>
                </button>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {editTab === 'furniture' && (
                  <div ref={templateMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setTemplateMenuOpen((o) => !o)}
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                        templateMenuOpen ? 'bg-[#D97B66] text-white shadow-sm' : softBtn
                      }`}
                      title="套用预设房间家具模板"
                    >
                      <LayoutTemplate className="hidden h-3.5 w-3.5 sm:inline" />
                      <span>模板</span>
                    </button>

                    <AnimatePresence>
                      {templateMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 8, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.96 }}
                          className={`absolute bottom-11 right-0 z-40 w-56 rounded-2xl border p-2 shadow-2xl backdrop-blur-xl ${popoverGlass}`}
                        >
                          <div className={`px-2 py-1 text-[10px] font-semibold ${hudSubtleText}`}>
                            选择房间家具模板
                          </div>
                          <div className="mt-0.5 max-h-64 space-y-1 overflow-y-auto">
                            {ROOM_LAYOUT_TEMPLATES.map((tpl) => (
                              <button
                                key={tpl.id}
                                type="button"
                                onClick={() => {
                                  setTemplateMenuOpen(false);
                                  onApplyTemplate(tpl);
                                }}
                                className={`flex w-full flex-col rounded-xl px-2.5 py-2 text-left transition ${
                                  tpl.isDanger
                                    ? 'text-rose-500 hover:bg-rose-500/15'
                                    : isDark
                                      ? 'hover:bg-white/10'
                                      : 'hover:bg-black/5'
                                }`}
                              >
                                <span className="text-xs font-bold">
                                  {tpl.emoji} {tpl.name}
                                </span>
                                <span
                                  className={`text-[10px] ${
                                    tpl.isDanger ? 'text-rose-400' : hudSubtleText
                                  }`}
                                >
                                  {tpl.desc}
                                </span>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setCollapsed((c) => !c)}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition ${softBtn}`}
                  title={collapsed ? '展开目录' : '收起目录'}
                  aria-label={collapsed ? '展开目录' : '收起目录'}
                >
                  {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={onDone}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[#D97B66] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#C66A56]"
                  title="退出布置模式"
                >
                  <Check className="hidden h-3.5 w-3.5 sm:inline" />
                  <span>完成</span>
                </button>
              </div>
            </div>

            {!collapsed && editTab === 'furniture' && (
              <div className="lovory-scroll flex gap-1.5 overflow-x-auto pb-0.5">
                {FURNITURE_CATALOG.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onAddFurniture(item.id)}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-2.5 py-1.5 text-left shadow-sm transition ${chipCard}`}
                    title={`添加 ${item.name}：${item.desc}`}
                  >
                    <span className="text-sm">{item.emoji}</span>
                    <span className="text-[11px] font-bold leading-tight">{item.name}</span>
                    <Plus className="h-3 w-3 text-[#D97B66]" />
                  </button>
                ))}
              </div>
            )}

            {!collapsed && editTab === 'stickers' && (
              <div className="lovory-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={onOpenStickerStudio}
                  className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-3 text-xs font-bold text-white shadow-sm transition hover:brightness-105"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>拍新爱物</span>
                </button>

                {myAssets.length === 0 ? (
                  <span className={`px-2 text-[11px] ${hudSubtleText}`}>
                    点选房间里的家具或爱物，即可直接拖动和调参数
                  </span>
                ) : (
                  myAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => onReuseAsset(asset)}
                      className={`flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-2 text-left shadow-sm transition ${chipCard}`}
                      title={`把曾上传过的「${asset.title}」摆进当前房间`}
                    >
                      <img
                        src={asset.imageUrl}
                        alt={asset.title}
                        crossOrigin={OSS_IMG_CORS}
                        className="h-7 w-7 object-contain"
                      />
                      <span className="max-w-[70px] truncate text-[11px] font-bold">
                        {asset.title}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};
