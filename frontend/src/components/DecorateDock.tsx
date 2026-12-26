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
  Settings,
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
  // Inspector panel state (Desktop: right side panel; Mobile: centered modal)
  inspectorOpen: boolean;
  onOpenInspector: () => void;
  onCloseInspector: () => void;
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

export const DecorateDock: React.FC<DecorateDockProps> = ({
  editTab,
  onTabChange,
  isDark,
  hudSubtleText,
  inspectorOpen,
  onOpenInspector,
  onCloseInspector,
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
  const templateMenuRef = useRef<HTMLDivElement | null>(null);

  const furnCatalog = selectedFurniture ? FURNITURE_BY_ID[selectedFurniture.catalogId] : null;
  const isWallFurn = furnCatalog?.category === 'wall';

  // Decoupled from editTab: whichever single object (furniture OR keepsake) is selected drives the Inspector
  const hasSelection = Boolean((selectedFurniture && furnCatalog) || selectedItem);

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

  // Semi-transparent glass dock so the 3D room behind it always stays visible!
  const slimGlass = isDark
    ? 'border-white/15 bg-[#201828]/65 text-[#F8EFE6]'
    : 'border-white/70 bg-[#FFFDF9]/65 text-[#3A2E28]';

  const inspectorGlass = isDark
    ? 'border-white/15 bg-[#241C2D]/90 text-[#F8EFE6]'
    : 'border-[#E7D8C5]/90 bg-[#FFFDF9]/90 text-[#3A2E28]';

  const renderInspectorBody = () => {
    if (selectedFurniture && furnCatalog) {
      return (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-lg">{furnCatalog.emoji}</span>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{furnCatalog.name}</div>
                <div className={`text-[10px] ${hudSubtleText}`}>属性设置</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseInspector}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/5 opacity-75 transition hover:bg-black/10 hover:opacity-100"
              aria-label="关闭属性设置"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 8-Color Recolor Swatches + Original */}
          <div>
            <div className={`mb-1.5 text-[11px] font-semibold ${hudSubtleText}`}>家具换色</div>
            <div className="flex flex-wrap gap-1.5">
              {FURNITURE_COLOR_PALETTE.map((sw) => {
                const isCurrent = (selectedFurniture.color || undefined) === sw.hex;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => onUpdateFurniture(selectedFurniture.id, { color: sw.hex })}
                    className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] transition ${
                      isCurrent
                        ? 'border-[#D97B66] bg-[#D97B66] font-bold text-white shadow-sm'
                        : 'border-black/10 bg-white/75 text-[#5A4A40] hover:bg-white'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/15"
                      style={{ background: sw.swatch }}
                    />
                    <span>{sw.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick 90° Rotate + Sliders */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-semibold ${hudSubtleText}`}>旋转与缩放</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateFurniture(selectedFurniture.id, {
                    rotation: selectedFurniture.rotation + Math.PI / 2,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#D97B66]/15 px-2.5 py-1 text-[11px] font-semibold text-[#C85D48] transition hover:bg-[#D97B66]/25"
              >
                <RotateCw className="h-3 w-3" /> 转 90°
              </button>
            </div>

            <label className="block">
              <span className={`text-[10px] ${hudSubtleText}`}>旋转角度</span>
              <input
                type="range"
                min={-Math.PI}
                max={Math.PI}
                step={0.08}
                value={selectedFurniture.rotation}
                onChange={(e) =>
                  onUpdateFurniture(selectedFurniture.id, { rotation: Number(e.target.value) })
                }
                className="w-full accent-[#D97B66]"
              />
            </label>

            <label className="block">
              <span className={`text-[10px] ${hudSubtleText}`}>缩放比例</span>
              <input
                type="range"
                min={0.65}
                max={1.35}
                step={0.05}
                value={selectedFurniture.scale}
                onChange={(e) =>
                  onUpdateFurniture(selectedFurniture.id, { scale: Number(e.target.value) })
                }
                className="w-full accent-[#D97B66]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className={`text-[10px] ${hudSubtleText}`}>左右微调 (X)</span>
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

              <label className="block">
                <span className={`text-[10px] ${hudSubtleText}`}>
                  {isWallFurn ? '高度微调 (Y)' : '前后微调 (Z)'}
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
          </div>

          <div className="flex items-center justify-between border-t border-black/10 pt-3">
            <button
              type="button"
              onClick={() => {
                onCloseInspector();
                onDeselectFurniture();
              }}
              className="rounded-xl px-2.5 py-1.5 text-xs opacity-75 transition hover:bg-black/5 hover:opacity-100"
            >
              取消选中
            </button>
            <button
              type="button"
              onClick={() => {
                onRemoveFurniture(selectedFurniture.id);
                onCloseInspector();
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-600 hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" /> 收起家具
            </button>
          </div>
        </div>
      );
    }

    if (selectedItem) {
      return (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{selectedItem.title}</div>
              <div className={`text-[10px] ${hudSubtleText}`}>爱物摆放设置</div>
            </div>
            <button
              type="button"
              onClick={onCloseInspector}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/5 opacity-75 transition hover:bg-black/10 hover:opacity-100"
              aria-label="关闭爱物设置"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Quick Surface Zone Switcher */}
          <div>
            <div className={`mb-1.5 text-[11px] font-semibold ${hudSubtleText}`}>快速切换吸附面</div>
            <div className="flex flex-wrap gap-1.5">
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
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                    selectedItem.zone === z
                      ? 'bg-[#D97B66] text-white shadow-sm'
                      : 'bg-black/5 opacity-80 hover:opacity-100'
                  }`}
                >
                  {SURFACE_ZONE_META[z].label}
                </button>
              ))}
            </div>
          </div>

          {/* Scale, Rotation, Fine Position */}
          <div className="space-y-2.5">
            <label className="block">
              <span className={`text-[10px] ${hudSubtleText}`}>缩放大小</span>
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

            <label className="block">
              <span className={`text-[10px] ${hudSubtleText}`}>角度 / 倾斜</span>
              <input
                type="range"
                min={SURFACE_ZONE_META[selectedItem.zone].isWall ? -0.35 : -1.5}
                max={SURFACE_ZONE_META[selectedItem.zone].isWall ? 0.35 : 1.5}
                step={0.04}
                value={selectedItem.rotation}
                onChange={(e) =>
                  onUpdateItem(selectedItem.id, { rotation: Number(e.target.value) })
                }
                className="w-full accent-[#D97B66]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className={`text-[10px] ${hudSubtleText}`}>左右微调</span>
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

              <label className="block">
                <span className={`text-[10px] ${hudSubtleText}`}>
                  {SURFACE_ZONE_META[selectedItem.zone].isWall ? '高度微调' : '前后微调'}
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
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-black/10 pt-3">
            <button
              type="button"
              onClick={() => {
                onCloseInspector();
                onDeselectItem();
              }}
              className="rounded-xl px-2.5 py-1.5 text-xs opacity-75 transition hover:bg-black/5 hover:opacity-100"
            >
              取消选中
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseInspector();
                onDeleteItem(selectedItem.id);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-600 hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" /> 移出此房
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <>
      {/* === RESPONSIVE OBJECT INSPECTOR === */}
      {/* Desktop (>= 640px): Sleek right-side floating panel (never blocks the center 3D room!) */}
      <AnimatePresence>
        {inspectorOpen && hasSelection && (
          <motion.aside
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className={`lovory-scroll fixed right-4 top-20 z-30 hidden max-h-[calc(100vh-13rem)] w-72 overflow-y-auto rounded-3xl border p-4 shadow-paper backdrop-blur-xl sm:block ${inspectorGlass}`}
          >
            {renderInspectorBody()}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile (< 640px): Centered translucent modal card */}
      <AnimatePresence>
        {inspectorOpen && hasSelection && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCloseInspector}
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm sm:hidden"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className={`lovory-scroll max-h-[78vh] w-full max-w-sm overflow-y-auto rounded-3xl border p-5 shadow-2xl backdrop-blur-xl ${inspectorGlass}`}
            >
              {renderInspectorBody()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === SLIM SEMI-TRANSPARENT BOTTOM CATALOG DOCK === */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-2.5 sm:px-4"
      >
        <div
          className={`pointer-events-auto relative w-full max-w-2xl rounded-3xl border px-3 py-2.5 shadow-paper backdrop-blur-md transition-all sm:px-3.5 ${slimGlass}`}
        >
          {/* Compact Top Row: Tabs + Template Picker + Inspector Shortcut + Collapse + Done */}
          <div className={`flex items-center justify-between gap-1.5 ${collapsed ? '' : 'mb-2'}`}>
            <div className="flex items-center gap-1 rounded-full bg-black/5 p-0.5">
              <button
                type="button"
                onClick={() => {
                  onTabChange('furniture');
                  setCollapsed(false);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition sm:px-3 ${
                  editTab === 'furniture'
                    ? 'bg-[#D97B66] text-white shadow-sm'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Sofa className="h-3.5 w-3.5" />
                <span>家具</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onTabChange('stickers');
                  setCollapsed(false);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition sm:px-3 ${
                  editTab === 'stickers'
                    ? 'bg-[#D97B66] text-white shadow-sm'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>爱物</span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {/* Quick inspector shortcut when an object is selected */}
              {hasSelection && (
                <button
                  type="button"
                  onClick={() => (inspectorOpen ? onCloseInspector() : onOpenInspector())}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    inspectorOpen
                      ? 'bg-[#D97B66] text-white shadow-sm'
                      : 'bg-black/5 hover:bg-black/10'
                  }`}
                  title="打开选中物体设置"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">物体设置</span>
                </button>
              )}

              {/* Room Layout Template Picker Popover ("使用模板") */}
              {editTab === 'furniture' && (
                <div ref={templateMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setTemplateMenuOpen((o) => !o)}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      templateMenuOpen
                        ? 'bg-[#D97B66] text-white shadow-sm'
                        : 'bg-black/5 opacity-85 hover:bg-black/10 hover:opacity-100'
                    }`}
                    title="套用预设房间家具模板"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" />
                    <span>使用模板</span>
                  </button>

                  <AnimatePresence>
                    {templateMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        className={`absolute bottom-11 right-0 z-40 w-56 rounded-2xl border p-2 shadow-2xl backdrop-blur-xl ${inspectorGlass}`}
                      >
                        <div className={`px-2 py-1 text-[10px] font-semibold ${hudSubtleText}`}>
                          选择房间家具模板
                        </div>
                        <div className="mt-0.5 space-y-1">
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
                                  ? 'text-rose-600 hover:bg-rose-500/10'
                                  : 'hover:bg-black/5'
                              }`}
                            >
                              <span className="text-xs font-bold">{tpl.name}</span>
                              <span
                                className={`text-[10px] ${
                                  tpl.isDanger ? 'text-rose-500/80' : hudSubtleText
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
                className="flex h-7 w-7 items-center justify-center rounded-xl bg-black/5 opacity-80 transition hover:bg-black/10 hover:opacity-100"
                title={collapsed ? '展开目录' : '收起目录'}
                aria-label={collapsed ? '展开目录' : '收起目录'}
              >
                {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={onDone}
                className="inline-flex items-center gap-1 rounded-xl bg-[#3A2E28] px-2.5 py-1.5 text-xs font-semibold text-[#FFF8EE] shadow-sm transition hover:bg-[#524239] sm:px-3"
                title="退出布置模式"
                aria-label="完成布置"
              >
                <Check className="hidden h-3.5 w-3.5 sm:inline" />
                <span className="hidden sm:inline">完成布置</span>
                <X className="h-4 w-4 sm:hidden" />
              </button>
            </div>
          </div>

          {/* Slim Single-Row Horizontal Catalog Strip (zero bulky inspector inside dock!) */}
          {!collapsed && editTab === 'furniture' && (
            <div className="lovory-scroll flex gap-1.5 overflow-x-auto pb-0.5">
              {FURNITURE_CATALOG.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onAddFurniture(item.id)}
                  className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-black/10 bg-white/80 px-2.5 py-1.5 text-left text-[#3A2E28] shadow-sm transition hover:border-[#D97B66] hover:bg-white"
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
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-3 text-xs font-bold text-white shadow-sm transition hover:brightness-105"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>拍新爱物</span>
              </button>

              {myAssets.length === 0 ? (
                <span className={`px-2 text-[11px] ${hudSubtleText}`}>
                  点选房间里的贴纸后，按住上方「按住拖动」移动或点「设置」调大小角度
                </span>
              ) : (
                myAssets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => onReuseAsset(asset)}
                    className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-black/10 bg-white/80 px-2 text-left text-[#3A2E28] shadow-sm transition hover:border-[#D97B66] hover:bg-white"
                    title={`把曾上传过的「${asset.title}」摆进当前房间`}
                  >
                    <img
                      src={asset.imageUrl}
                      alt={asset.title}
                      crossOrigin={OSS_IMG_CORS}
                      className="h-8 w-8 object-contain"
                    />
                    <span className="max-w-[70px] truncate text-[11px] font-bold">{asset.title}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
};
