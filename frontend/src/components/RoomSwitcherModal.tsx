import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Globe,
  Home,
  Lock,
  Plus,
  RotateCcw,
  Share2,
  X,
  Check,
} from 'lucide-react';
import {
  LOVE_TARGET_META,
  LoveTarget,
  RoomData,
  RoomThemeId,
} from '../types/room';
import { THEME_LIST } from '../data/themes';

interface RoomSwitcherModalProps {
  open: boolean;
  rooms: RoomData[];
  activeRoomId: string;
  onClose: () => void;
  onSelectRoom: (id: string) => void;
  onCreateRoom: (room: RoomData) => void;
  onTogglePublic: (id: string) => void;
  onResetDemo: () => void;
}

export const RoomSwitcherModal: React.FC<RoomSwitcherModalProps> = ({
  open,
  rooms,
  activeRoomId,
  onClose,
  onSelectRoom,
  onCreateRoom,
  onTogglePublic,
  onResetDemo,
}) => {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [loveTarget, setLoveTarget] = useState<LoveTarget>('self');
  const [themeId, setThemeId] = useState<RoomThemeId>('cream-wood');
  const [isPublic, setIsPublic] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCreate = () => {
    const newRoom: RoomData = {
      id: `room-${Date.now()}`,
      name: name.trim() || '我的新爱物集屋',
      subtitle: subtitle.trim() || '装满所爱之物的小宇宙',
      loveTarget,
      themeId,
      isPublic,
      items: [],
      createdAt: Date.now(),
    };
    onCreateRoom(newRoom);
    setName('');
    setSubtitle('');
    setCreating(false);
    onClose();
  };

  const copyShareLink = (room: RoomData) => {
    const shareUrl = `${window.location.origin}/?room=${room.id}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedId(room.id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#231914]/45 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="paper-card flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#E7D8C5] shadow-paper"
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFE3D1] px-5 py-4">
              <div className="flex items-center gap-2">
                <Home className="h-4.5 w-4.5 text-[#D97B66]" />
                <h2 className="font-serif text-base font-bold text-[#3A2E28]">
                  {creating ? '新建一间爱物集屋' : '我的爱物集屋'}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#7E6C60] hover:bg-[#EFE3D1]/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="lovory-scroll flex-1 overflow-y-auto p-5">
              {creating ? (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                      房间名字
                    </label>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="比如：给阿橘的小窝、追星痛房、致25岁的自己"
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2.5 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                      房间寄语
                    </label>
                    <input
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder="一句话介绍这间屋子珍藏的爱..."
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2 text-xs text-[#3A2E28] outline-none focus:border-[#D97B66]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#6C584C]">
                      这间屋子献给谁？
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(LOVE_TARGET_META) as LoveTarget[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setLoveTarget(t)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                            loveTarget === t
                              ? `${LOVE_TARGET_META[t].chipClass} font-semibold`
                              : 'border-[#E7D8C5] bg-white text-[#7E6C60]'
                          }`}
                        >
                          <span>{LOVE_TARGET_META[t].emoji}</span>
                          <span>{LOVE_TARGET_META[t].label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#6C584C]">
                      房间画风氛围
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {THEME_LIST.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setThemeId(t.id)}
                          className={`rounded-xl border p-2.5 text-left transition ${
                            themeId === t.id
                              ? 'border-[#D97B66] bg-[#FDF1EC]'
                              : 'border-[#E7D8C5] bg-white'
                          }`}
                        >
                          <div
                            className="mb-1.5 h-3 w-8 rounded-full"
                            style={{ backgroundColor: t.badgeColor }}
                          />
                          <div className="text-xs font-semibold text-[#3A2E28]">{t.name}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl border border-[#EADBC8] bg-white/80 px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-semibold text-[#3A2E28]">公开房间</div>
                      <div className="text-[11px] text-[#8C7A6E]">
                        开启后，朋友拿到链接即可走进来参观你的小屋
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                      className="h-4 w-4 accent-[#D97B66]"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      onClick={() => setCreating(false)}
                      className="rounded-xl px-4 py-2 text-xs text-[#7E6C60] hover:bg-[#EFE3D1]/70"
                    >
                      返回列表
                    </button>
                    <button
                      onClick={handleCreate}
                      className="rounded-xl bg-[#D97B66] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#C66A56]"
                    >
                      创建并进入
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {rooms.map((room) => {
                    const isActive = room.id === activeRoomId;
                    const targetMeta = LOVE_TARGET_META[room.loveTarget];
                    return (
                      <div
                        key={room.id}
                        className={`rounded-2xl border p-4 transition ${
                          isActive
                            ? 'border-[#D97B66] bg-[#FFF8F2] shadow-sm'
                            : 'border-[#E8DAC7] bg-white/80 hover:border-[#D9B99F]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            onClick={() => {
                              onSelectRoom(room.id);
                              onClose();
                            }}
                            className="flex-1 text-left"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-serif text-base font-bold text-[#3A2E28]">
                                {room.name}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${targetMeta.chipClass}`}
                              >
                                {targetMeta.emoji} {targetMeta.label}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#7E6C60]">{room.subtitle}</p>
                            <p className="mt-1.5 text-[11px] text-[#9A877B]">
                              已珍藏 {room.items.length} 件爱物
                            </p>
                          </button>

                          <div className="flex flex-col items-end gap-1.5">
                            <button
                              onClick={() => onTogglePublic(room.id)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                                room.isPublic
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                              }`}
                            >
                              {room.isPublic ? (
                                <>
                                  <Globe className="h-3 w-3" /> 已公开
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3 w-3" /> 私密
                                </>
                              )}
                            </button>

                            {room.isPublic && (
                              <button
                                onClick={() => copyShareLink(room)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#EFE3D1]/80 px-2.5 py-1 text-[11px] text-[#5A4A40] hover:bg-[#E5D3BC]"
                              >
                                {copiedId === room.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" /> 已复制链接
                                  </>
                                ) : (
                                  <>
                                    <Share2 className="h-3 w-3" /> 分享链接
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <button
                    onClick={() => setCreating(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#DFCBB3] py-3.5 text-xs font-semibold text-[#6C584C] transition hover:border-[#D97B66] hover:bg-[#FDF5EE] hover:text-[#D97B66]"
                  >
                    <Plus className="h-4 w-4" /> 新建一间专属爱物集屋
                  </button>
                </div>
              )}
            </div>

            {!creating && (
              <div className="flex items-center justify-between border-t border-[#EFE3D1] bg-[#FAF4EB]/80 px-5 py-3">
                <span className="text-[11px] text-[#8C7A6E]">
                  数据暂存于本机浏览器 · 后端接入后云端同步
                </span>
                <button
                  onClick={() => {
                    if (window.confirm('重置为初始演示房间？你上传的本地贴纸将被清空。')) {
                      onResetDemo();
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#8C7A6E] hover:text-[#3A2E28]"
                >
                  <RotateCcw className="h-3 w-3" /> 重置演示
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
