import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  Heart,
  Home,
  Loader2,
  Moon,
  Sparkles,
  Sun,
  Sunset,
} from 'lucide-react';
import { AuthUser } from '../types/room';
import { MeadowMood } from './MeadowHomeScene';

interface LandingOverlayProps {
  user: AuthUser | null;
  publicCount: number;
  meadowMood: MeadowMood;
  guestEntering: boolean;
  onSelectMood: (mood: MeadowMood) => void;
  onEnterMyHouse: () => void;
  onQuickGuestEnter: () => void;
  onEnterLobby: () => void;
  onPlayShowcase: () => void;
}

const MOOD_BUTTONS: { id: MeadowMood; label: string; icon: React.ReactNode }[] = [
  { id: 'sunny', label: '云野晴空', icon: <Sun className="h-3.5 w-3.5 text-[#E59E35]" /> },
  { id: 'golden', label: '蒙德黄昏', icon: <Sunset className="h-3.5 w-3.5 text-[#D97B66]" /> },
  { id: 'night', label: '静谧星夜', icon: <Moon className="h-3.5 w-3.5 text-[#5E7CE2]" /> },
];

export const LandingOverlay: React.FC<LandingOverlayProps> = ({
  user,
  publicCount,
  meadowMood,
  guestEntering,
  onSelectMood,
  onEnterMyHouse,
  onQuickGuestEnter,
  onEnterLobby,
  onPlayShowcase,
}) => {
  const isNight = meadowMood === 'night';
  const pillGlass = isNight
    ? 'border-white/15 bg-[#19233D]/78 text-[#F2F6FF]'
    : 'border-white/65 bg-[#FFFDF9]/82 text-[#3A2E28]';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-7">
      {/* Top Floating Brand & Controls Bar */}
      <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
        <div
          className={`flex items-center gap-2.5 rounded-full border px-4 py-2 shadow-soft backdrop-blur-md ${pillGlass}`}
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#E48B76] to-[#D46755] text-white">
            <Heart className="h-3.5 w-3.5 fill-current" />
          </span>
          <span className="font-serif text-sm font-bold tracking-wide">
            Lovory · 爱物集屋
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3-Time-of-Day Mood Switcher */}
          <div
            className={`flex items-center gap-0.5 rounded-full border p-1 shadow-soft backdrop-blur-md ${pillGlass}`}
          >
            {MOOD_BUTTONS.map((m) => (
              <button
                key={m.id}
                onClick={() => onSelectMood(m.id)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  meadowMood === m.id
                    ? isNight
                      ? 'bg-white/20 text-white shadow-sm'
                      : 'bg-[#3A2E28] text-[#FFF8EE] shadow-sm'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                {m.icon}
                <span className="hidden md:inline">{m.label}</span>
              </button>
            ))}
          </div>

          <button
            onClick={onEnterLobby}
            className={`rounded-full border px-4 py-2 text-xs font-semibold shadow-soft backdrop-blur-md transition hover:scale-[1.02] ${pillGlass}`}
          >
            爱意大厅
          </button>

          <button
            onClick={onEnterMyHouse}
            className="rounded-full bg-[#D97B66] px-4 py-2 text-xs font-semibold text-white shadow-soft transition hover:bg-[#C66A56]"
          >
            {user ? `${user.nickname}的房子` : '手机号登录'}
          </button>
        </div>
      </header>

      {/* Bottom-Left Compact Editorial Hero Card */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <motion.main
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className={`pointer-events-auto w-full max-w-md rounded-3xl border p-5 shadow-paper backdrop-blur-xl sm:p-6 ${
            isNight
              ? 'border-white/15 bg-[#141D35]/80 text-[#F5F7FF]'
              : 'border-white/75 bg-[#FFFDF9]/82 text-[#3A2E28]'
          }`}
        >
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
              isNight
                ? 'bg-[#D97B66]/25 text-[#FFD2B8]'
                : 'bg-[#F8E7DC]/95 text-[#B95E4B]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>赛题「我爱你」· 开放草原上的 3D 爱物之屋</span>
          </div>

          <h1 className="mt-3 font-serif text-2xl font-bold leading-snug sm:text-3xl">
            把关于「我爱你」的小物，
            <br />
            <span className={isNight ? 'text-[#FFB48C]' : 'text-[#D46B57]'}>
              珍藏进草原上的这栋小屋
            </span>
          </h1>

          <p
            className={`mt-2.5 text-xs leading-6 sm:text-[13px] ${
              isNight ? 'text-[#CBD5EB]' : 'text-[#5E4E43]'
            }`}
          >
            爱人、家人、毛孩子、挚爱的星光与自己——每一份爱，都在这栋房子里拥有专属的 3D 房间。拍下实体纪念物，自动抠图化成贴纸与立牌，留住 100% 真实温度。
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {user ? (
              <button
                onClick={onEnterMyHouse}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-5 py-2.5 text-xs font-bold text-white shadow-soft transition hover:brightness-105 active:scale-95 sm:text-sm"
              >
                <Home className="h-4 w-4" />
                <span>推门进我的房子</span>
              </button>
            ) : (
              <button
                disabled={guestEntering}
                onClick={onQuickGuestEnter}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-5 py-2.5 text-xs font-bold text-white shadow-soft transition hover:brightness-105 active:scale-95 disabled:opacity-60 sm:text-sm"
              >
                {guestEntering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Home className="h-4 w-4" />
                )}
                <span>游客免登录直接进屋</span>
              </button>
            )}

            <button
              onClick={onEnterLobby}
              className={`inline-flex items-center gap-1.5 rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-sm transition sm:text-sm ${
                isNight
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  : 'border-[#DFCBB3] bg-white/90 text-[#4A3B32] hover:border-[#D97B66] hover:bg-white'
              }`}
            >
              <Compass className="h-4 w-4 text-[#D97B66]" />
              <span>爱意大厅 ({publicCount})</span>
            </button>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-4 text-[11px]">
            {!user && (
              <button
                onClick={onEnterMyHouse}
                className={`font-medium transition hover:text-[#D46B57] ${
                  isNight ? 'text-[#B8C6E4]' : 'text-[#7E6C60]'
                }`}
              >
                用手机号登录永久保存 →
              </button>
            )}
            <button
              onClick={onPlayShowcase}
              className={`inline-flex items-center gap-1 font-medium transition hover:text-[#D46B57] ${
                isNight ? 'text-[#B8C6E4]' : 'text-[#7E6C60]'
              }`}
            >
              <span>先参观官方样板间</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </motion.main>

        {/* Bottom-Right Subtle Orbit Hint */}
        <div
          className={`pointer-events-none hidden rounded-full border px-4 py-2 text-[11px] font-medium shadow-soft backdrop-blur-md sm:block ${pillGlass}`}
        >
          {isNight
            ? '🌙 萤火之夜 · 自由拖动环绕草原，绝不会误触跳转'
            : '🌿 自由拖动环绕草原与小屋 · 右上角可切换晴空 / 黄昏 / 星夜'}
        </div>
      </div>
    </div>
  );
};
