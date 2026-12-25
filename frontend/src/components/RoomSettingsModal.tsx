import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Globe, Loader2, Lock, SlidersHorizontal, X } from 'lucide-react';
import { LOVE_TARGET_META, LoveTarget } from '../types/room';

export interface EditableRoomMeta {
  id: string;
  name: string;
  subtitle: string;
  loveTarget: LoveTarget;
  isPublic: boolean;
}

interface RoomSettingsModalProps {
  room: EditableRoomMeta | null;
  onClose: () => void;
  onSave: (
    roomId: string,
    patch: {
      name: string;
      subtitle: string;
      loveTarget: LoveTarget;
      isPublic: boolean;
    },
  ) => Promise<void>;
}

export const RoomSettingsModal: React.FC<RoomSettingsModalProps> = ({
  room,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [loveTarget, setLoveTarget] = useState<LoveTarget>('partner');
  const [isPublic, setIsPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (room) {
      setName(room.name);
      setSubtitle(room.subtitle || '');
      setLoveTarget(room.loveTarget || 'partner');
      setIsPublic(room.isPublic);
      setError('');
    }
  }, [room]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || saving) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setError('房间名字不能为空');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(room.id, {
        name: cleanName.slice(0, 32),
        subtitle: subtitle.trim().slice(0, 80),
        loveTarget,
        isPublic,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message || '保存失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {room && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#231914]/50 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="paper-card relative w-full max-w-md overflow-hidden rounded-3xl border border-[#E7D8C5] p-6 shadow-paper"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#7E6C60] hover:bg-[#EFE3D1]/70"
              aria-label="关闭房间设置"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D97B66]/15 text-[#D97B66]">
                <SlidersHorizontal className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-serif text-lg font-bold text-[#3A2E28]">房间设置</h2>
                <p className="text-[11px] text-[#8C7A6E]">修改门牌名、寄语、献给的对象与公开权限</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6C584C]">房间门牌名</label>
                <input
                  value={name}
                  maxLength={32}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="比如：2F 我们的海边记忆"
                  className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2.5 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#6C584C]">一句话寄语</label>
                <input
                  value={subtitle}
                  maxLength={80}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="推开门，看见关于「我爱你」的珍藏…"
                  className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2.5 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#6C584C]">这间房献给谁？</label>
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

              <div className="rounded-2xl border border-[#EADBC8] bg-[#FAF4EB]/80 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {isPublic ? (
                      <Globe className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Lock className="h-4 w-4 text-[#8C7A6E]" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-[#3A2E28]">
                        {isPublic ? '公开展示在「世界」' : '仅自己可见（私密）'}
                      </div>
                      <div className="text-[11px] text-[#8C7A6E]">
                        {isPublic
                          ? '朋友和访客可以通过链接参观并送心'
                          : '隐藏在个人房子里，随时可重新公开'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPublic((v) => !v)}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                      isPublic ? 'bg-[#D97B66]' : 'bg-[#D6C7B6]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                        isPublic ? 'left-[22px]' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">{error}</div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-4 py-2 text-xs font-medium text-[#7E6C60] hover:bg-[#EFE3D1]/70"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97B66] px-5 py-2 text-xs font-bold text-white shadow-soft hover:bg-[#C66A56] disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  保存设置
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
