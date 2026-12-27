import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Loader2, ShieldCheck, Smartphone, Sparkles, X } from 'lucide-react';
import { AuthUser } from '../types/room';
import { loginAsGuest, sendSmsCode, verifySmsCode } from '../utils/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser, isNewUser?: boolean) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAuthenticated }) => {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const handleSend = async () => {
    setError('');
    setInfo('');
    const trimmed = phone.trim();
    if (!/^1[3-9][0-9]{9}$/.test(trimmed)) {
      setError('请输入正确的 11 位中国大陆手机号');
      return;
    }
    setSending(true);
    try {
      const res = await sendSmsCode(trimmed);
      setCooldown(res.cooldownSeconds || 60);
      setInfo('验证码已通过阿里云短信发送，5 分钟内有效');
    } catch (err) {
      setError((err as Error).message || '验证码发送失败');
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^1[3-9][0-9]{9}$/.test(phone.trim()) || !/^\d{6}$/.test(code.trim())) {
      setError('请填写正确的手机号与 6 位验证码');
      return;
    }
    setVerifying(true);
    try {
      const { user, isNewUser } = await verifySmsCode(phone.trim(), code.trim());
      onAuthenticated(user, Boolean(isNewUser));
      onClose();
    } catch (err) {
      setError((err as Error).message || '登录失败');
    } finally {
      setVerifying(false);
    }
  };

  const handleGuest = async () => {
    setError('');
    setGuestLoading(true);
    try {
      const { user } = await loginAsGuest();
      onAuthenticated(user, true);
      onClose();
    } catch (err) {
      setError((err as Error).message || '快捷体验创建失败');
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#231914]/50 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="paper-card relative w-full max-w-sm overflow-hidden rounded-3xl border border-[#E7D8C5] p-6 shadow-paper"
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#7E6C60] hover:bg-[#EFE3D1]/70"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-5 flex flex-col items-center text-center">
              <span className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E48B76] to-[#D96B59] text-white shadow-soft">
                <Heart className="h-6 w-6 fill-current" />
              </span>
              <h2 className="font-serif text-lg font-bold text-[#3A2E28]">
                登录 Lovory · 爱物集屋
              </h2>
              <p className="mt-1 text-xs text-[#8C7A6E]">
                创建多间专属 3D 记忆小屋，云端保存并分享给挚爱之人
              </p>
            </div>

            <form onSubmit={handleVerify} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                  手机号
                </label>
                <div className="relative">
                  <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A08E80]" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="请输入 11 位手机号"
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white py-2.5 pl-9 pr-3 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                  短信验证码
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="6 位数字验证码"
                    className="flex-1 rounded-xl border border-[#E2CEB3] bg-white px-3 py-2.5 text-sm tracking-widest text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                  <button
                    type="button"
                    disabled={sending || cooldown > 0}
                    onClick={handleSend}
                    className="shrink-0 rounded-xl border border-[#E2CEB3] bg-[#FAF2E8] px-3.5 text-xs font-semibold text-[#6C584C] transition hover:bg-[#F3E4D3] disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : cooldown > 0 ? (
                      `${cooldown}s 后重发`
                    ) : (
                      '获取验证码'
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">
                  {error}
                </div>
              )}
              {info && (
                <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={verifying}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] py-2.5 text-sm font-bold text-white shadow-soft transition hover:brightness-105 disabled:opacity-50"
              >
                {verifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>手机号验证码登录 / 注册</span>
              </button>
            </form>

            <div className="my-4 flex items-center gap-2 text-[11px] text-[#A08E80]">
              <div className="h-px flex-1 bg-[#EAE0D2]" />
              <span>或快速体验</span>
              <div className="h-px flex-1 bg-[#EAE0D2]" />
            </div>

            <button
              type="button"
              disabled={guestLoading}
              onClick={handleGuest}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DFCBB3] bg-white/85 py-2.5 text-xs font-semibold text-[#5A4A40] transition hover:border-[#D97B66] hover:bg-[#FFF9F2]"
            >
              {guestLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#D97B66]" />
              )}
              <span>评委 / 游客免手机号一键体验</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
