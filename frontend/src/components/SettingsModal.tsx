import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2, LogOut, Settings, User, X } from 'lucide-react';
import { AuthUser } from '../types/room';

interface SettingsModalProps {
  open: boolean;
  user: AuthUser | null;
  disableEscape?: boolean;
  onClose: () => void;
  onUpdateNickname: (nickname: string) => Promise<void>;
  onRequestLogout: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  user,
  disableEscape = false,
  onClose,
  onUpdateNickname,
  onRequestLogout,
}) => {
  const [nickname, setNickname] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedTip, setSavedTip] = useState(false);

  useEffect(() => {
    if (open && user) {
      setNickname(user.nickname);
      setError('');
      setSavedTip(false);
    }
  }, [open, user]);

  useEffect(() => {
    if (!open || disableEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, disableEscape, onClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;
    const clean = nickname.trim();
    if (!clean) {
      setError('昵称不能为空');
      return;
    }
    if (clean === user.nickname) {
      setSavedTip(true);
      window.setTimeout(() => setSavedTip(false), 1600);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onUpdateNickname(clean);
      setSavedTip(true);
      window.setTimeout(() => setSavedTip(false), 1800);
    } catch (err) {
      setError((err as Error).message || '昵称保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && user && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="relative w-full max-w-md rounded-3xl border border-[#E7D8C5] bg-[#FFFDF9] p-6 text-[#3A2E28] shadow-2xl"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#8C7A6E] transition hover:bg-black/5 hover:text-[#3A2E28]"
              aria-label="关闭设置"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D97B66]/15 text-[#D97B66]">
                <Settings className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-serif text-lg font-bold text-[#3A2E28]">设置</h2>
                <p className="text-[11px] text-[#8C7A6E]">管理个人档案与账号状态</p>
              </div>
            </div>

            {/* Section 1: 个人档案 */}
            <form
              onSubmit={handleSave}
              className="rounded-2xl border border-[#EADBC8] bg-[#FAF4EB]/70 p-4"
            >
              <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-[#3A2E28]">
                <User className="h-3.5 w-3.5 text-[#D97B66]" />
                <span>个人档案</span>
              </div>

              <div className="mb-3 flex items-center justify-between rounded-xl bg-white/80 px-3 py-2 text-xs">
                <span className="text-[#8C7A6E]">当前账号</span>
                <span className="font-medium text-[#3A2E28]">
                  {user.isGuest ? '游客体验账号' : user.phoneMasked}
                </span>
              </div>

              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                <span>昵称</span>
                <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                  必填
                </span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  value={nickname}
                  maxLength={16}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    if (error) setError('');
                    if (savedTip) setSavedTip(false);
                  }}
                  placeholder="输入你的昵称（最多 16 字）"
                  className="min-w-0 flex-1 rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#D97B66] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#C66A56] disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>保存</span>
                </button>
              </div>

              {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
              {savedTip && !error && (
                <p className="mt-2 text-xs font-medium text-emerald-600">昵称已保存</p>
              )}
            </form>

            {/* Section 2: 账号操作（危险操作用红色 + 二次确认） */}
            <div className="mt-4 rounded-2xl border border-rose-200/80 bg-rose-50/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-rose-700">退出登录</div>
                  <div className="mt-0.5 text-[11px] text-rose-600/80">
                    退出后可随时重新登录，房间与素材保留在云端
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onRequestLogout}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-600 shadow-sm transition hover:bg-rose-600 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>退出登录</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
