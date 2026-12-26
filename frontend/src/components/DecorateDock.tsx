import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  RotateCcw,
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
} from '../data/furnitureCatalog';
import { OSS_IMG_CORS } from '../utils/api';

interface DecorateDockProps {
  editTab: 'furniture' | 'stickers';
  onTabChange: (tab: 'furniture' | 'stickers') => void;
  hudGlass: string;
  hudSubtleText: string;
  // Furniture controls
  selectedFurniture: FurnitureInstance | null;
  onAddFurniture: (catalogId: string) => void;
  onUpdateFurniture: (id: string, patch: Partial<FurnitureInstance>) => void;
  onRemoveFurniture: (id: string) => void;
  onDeselectFurniture: () => void;
  onResetFurniture: () => void;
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
  hudGlass,
  hudSubtleText,
  selectedFurniture,
  onAddFurniture,
  onUpdateFurniture,
  onRemoveFurniture,
  onDeselectFurniture,
  onResetFurniture,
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
  const furnCatalog = selectedFurniture ? FURNITURE_BY_ID[selectedFurniture.catalogId] : null;
  const isWallFurn = furnCatalog?.category === 'wall';

  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 28 }}
      className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-2.5 sm:px-4"
    >
      <div
        className={`lovory-scroll pointer-events-auto max-h-[54vh] w-full max-w-2xl overflow-y-auto rounded-3xl border p-3 shadow-paper backdrop-blur-xl sm:max-h-[60vh] sm:p-4 ${hudGlass}`}
      >
        {/* Top Dual Tabs + Collapse + Close/Done Controls (always fits 1 clean row on mobile!) */}
        <div className={`flex items-center justify-between gap-1.5 ${collapsed ? '' : 'mb-3'}`}>
          <div className="flex items-center gap-1 rounded-full bg-black/5 p-1">
            <button
              onClick={() => {
                onTabChange('furniture');
                setCollapsed(false);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition sm:gap-1.5 sm:px-3.5 ${
                editTab === 'furniture'
                  ? 'bg-[#D97B66] text-white shadow-sm'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Sofa className="h-3.5 w-3.5" />
              <span>家具</span>
              <span className="hidden sm:inline">目录</span>
            </button>
            <button
              onClick={() => {
                onTabChange('stickers');
                setCollapsed(false);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition sm:gap-1.5 sm:px-3.5 ${
                editTab === 'stickers'
                  ? 'bg-[#D97B66] text-white shadow-sm'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>爱物 ({myAssets.length})</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {editTab === 'furniture' && !collapsed && (
              <button
                onClick={onResetFurniture}
                className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] opacity-75 transition hover:bg-black/5 hover:opacity-100"
                title="恢复默认精装家具布局"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">恢复精装</span>
              </button>
            )}
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/5 opacity-80 transition hover:bg-black/10 hover:opacity-100"
              title={collapsed ? '展开布置面板' : '收起面板查看房间'}
              aria-label={collapsed ? '展开布置面板' : '收起布置面板'}
            >
              {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            <button
              onClick={onDone}
              className="inline-flex items-center gap-1 rounded-xl bg-[#3A2E28] px-2.5 py-1.5 text-xs font-semibold text-[#FFF8EE] shadow-sm hover:bg-[#524239] sm:px-3.5"
              title="退出布置模式"
              aria-label="完成并关闭布置面板"
            >
              <Check className="hidden h-3.5 w-3.5 sm:inline" />
              <span className="hidden sm:inline">完成布置</span>
              <X className="h-4 w-4 sm:hidden" />
            </button>
          </div>
        </div>

        {/* === TAB 1: OFFICIAL MODULAR BLENDER FURNITURE === */}
        {!collapsed && editTab === 'furniture' && (
          <div className="space-y-3">
            {/* Furniture Catalog Strip */}
            <div className="lovory-scroll flex gap-2 overflow-x-auto pb-1">
              {FURNITURE_CATALOG.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onAddFurniture(item.id)}
                  className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-black/10 bg-white/75 px-3 py-2 text-left text-[#3A2E28] shadow-sm transition hover:border-[#D97B66] hover:bg-white"
                  title={`添加 ${item.name}：${item.desc}`}
                >
                  <span className="text-base">{item.emoji}</span>
                  <div>
                    <div className="text-[11px] font-bold leading-tight">{item.name}</div>
                    <div className="text-[9px] text-[#8C7A6E]">点击添置</div>
                  </div>
                  <Plus className="ml-0.5 h-3 w-3 text-[#D97B66]" />
                </button>
              ))}
            </div>

            {/* Selected Furniture Transform Controls */}
            {selectedFurniture && furnCatalog ? (
              <div className="rounded-2xl bg-black/5 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold">
                    已选中家具：{furnCatalog.emoji} {furnCatalog.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        onUpdateFurniture(selectedFurniture.id, {
                          rotation: selectedFurniture.rotation + Math.PI / 2,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-white/80 px-2 py-1 text-[11px] font-medium text-[#3A2E28] shadow-sm hover:bg-white"
                    >
                      <RotateCw className="h-3 w-3 text-[#D97B66]" /> 转 90°
                    </button>
                    <button
                      onClick={() => onRemoveFurniture(selectedFurniture.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" /> 收起
                    </button>
                    <button
                      onClick={onDeselectFurniture}
                      className="flex h-6 w-6 items-center justify-center rounded-lg bg-black/5 opacity-75 hover:opacity-100"
                      title="取消选中家具"
                      aria-label="取消选中家具"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Furniture 8-Color Recolor Swatches + Reset Original */}
                <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                  <span className={`mr-1 text-[10px] font-medium ${hudSubtleText}`}>换色</span>
                  {FURNITURE_COLOR_PALETTE.map((sw) => {
                    const isCurrent = (selectedFurniture.color || undefined) === sw.hex;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() =>
                          onUpdateFurniture(selectedFurniture.id, { color: sw.hex })
                        }
                        title={`设为${sw.label}`}
                        className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] transition ${
                          isCurrent
                            ? 'border-[#D97B66] bg-white font-bold text-[#3A2E28] shadow-sm'
                            : 'border-black/10 bg-white/60 text-[#6C584C] hover:bg-white'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ background: sw.swatch }}
                        />
                        <span>{sw.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                  <label className="block">
                    <span className={`text-[10px] ${hudSubtleText}`}>左右位置 (X)</span>
                    <input
                      type="range"
                      min={-2.1}
                      max={2.1}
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
                      {isWallFurn ? '上下高度 (Y)' : '前后位置 (Z)'}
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
                        min={-2.0}
                        max={2.0}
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

                  <label className="block">
                    <span className={`text-[10px] ${hudSubtleText}`}>旋转角度</span>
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

                  <label className="block">
                    <span className={`text-[10px] ${hudSubtleText}`}>缩放比例</span>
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
              </div>
            ) : (
              <p className={`text-[11px] ${hudSubtleText}`}>
                💡 点击房间里任意一件家具（床、书桌、黑胶柜、绿植等）即可自由移动和旋转，或点上方家具目录添置新件。
              </p>
            )}
          </div>
        )}

        {/* === TAB 2: PERSONAL ASSET LIBRARY + USER STICKERS === */}
        {!collapsed && editTab === 'stickers' && (
          <div className="space-y-3">
            {/* Personal Asset Library Strip (0-second cross-room reuse!) */}
            <div className="lovory-scroll flex items-center gap-2 overflow-x-auto pb-1">
              <button
                onClick={onOpenStickerStudio}
                className="flex h-14 shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-3.5 text-xs font-bold text-white shadow-sm hover:brightness-105"
              >
                <Camera className="h-4 w-4" />
                <span>拍新爱物</span>
              </button>

              {myAssets.length === 0 ? (
                <span className={`px-2 text-[11px] ${hudSubtleText}`}>
                  上传过的贴纸会自动归档进你的个人爱物库，所有房间 0 秒复用
                </span>
              ) : (
                myAssets.map((asset) => (
                  <button
                    key={asset.id}
                    onClick={() => onReuseAsset(asset)}
                    className="flex h-14 shrink-0 items-center gap-2 rounded-2xl border border-black/10 bg-white/80 px-2.5 text-left text-[#3A2E28] shadow-sm transition hover:border-[#D97B66] hover:bg-white"
                    title={`一键把「${asset.title}」摆进当前房间（无需重传）`}
                  >
                    <img
                      src={asset.imageUrl}
                      alt={asset.title}
                      crossOrigin={OSS_IMG_CORS}
                      className="h-10 w-10 object-contain"
                    />
                    <div className="max-w-[78px]">
                      <div className="truncate text-[11px] font-bold">{asset.title}</div>
                      <div className="text-[9px] text-[#D46B57]">+ 摆进此房</div>
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Selected Placed Sticker Controls */}
            {selectedItem ? (
              <div className="space-y-2.5 rounded-2xl bg-black/5 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold">正在摆放：{selectedItem.title}</span>
                    <button
                      onClick={onDeselectItem}
                      className="flex h-5 w-5 items-center justify-center rounded-md bg-black/5 opacity-75 hover:opacity-100"
                      title="取消选中贴纸"
                      aria-label="取消选中贴纸"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(Object.keys(SURFACE_ZONE_META) as SurfaceZone[]).map((z) => (
                      <button
                        key={z}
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
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                          selectedItem.zone === z
                            ? 'bg-[#D97B66] text-white'
                            : 'bg-white/70 text-[#5A4A40] hover:bg-white'
                        }`}
                      >
                        {SURFACE_ZONE_META[z].label}
                      </button>
                    ))}
                  </div>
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
                        min={-1.0}
                        max={1.0}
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
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className={hudSubtleText}>
                    也可直接点墙面、书桌或展架瞬移 · 移出房间不会删除爱物库原图
                  </span>
                  <button
                    onClick={() => onDeleteItem(selectedItem.id)}
                    className="inline-flex items-center gap-1 text-rose-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" /> 移出此房
                  </button>
                </div>
              </div>
            ) : (
              <p className={`text-[11px] ${hudSubtleText}`}>
                💡 点选房间里的任意贴纸可调位置大小，或从上方「个人爱物库」一键添置到此房间。
              </p>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};
