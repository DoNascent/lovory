import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  Heart,
  Home,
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
  onToggleMood: () => void;
  onEnterMyHouse: () => void;
  onEnterLobby: () => void;
  onPlayShowcase: () => void;
}

export const LandingOverlay: React.FC<LandingOverlayProps> = ({
  user,
  publicCount,
  meadowMood,
  onToggleMood,
  onEnterMyHouse,
  onEnterLobby,
  onPlayShowcase,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-7">
      {/* Top Floating Brand & Controls Bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 rounded-full border border-white/60 bg-[#FFFDF9]/82 px-4 py-2 shadow-soft backdrop-blur-md">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#E48B76] to-[#D46755] text-white">
            <Heart className="h-3.5 w-3.5 fill-current" />
          </span>
          <span className="font-serif text-sm font-bold tracking-wide text-[#3A2E28]">
            Lovory · 爱物集屋
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleMood}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/60 bg-[#FFFDF9]/82 px-3.5 py-2 text-xs font-semibold text-[#4A3B32] shadow-soft backdrop-blur-md transition hover:bg-white"
            title="切换晴空草原 / 日落金色麦浪"
          >
            {meadowMood === 'sunny' ? (
              <>
                <Sunset className="h-3.5 w-3.5 text-[#D97B66]" />
                <span className="hidden sm:inline">切到金色日落</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-[#E59E35]" />
                <span className="hidden sm:inline">切到晴空草原</span>
              </>
            )}
          </button>

          <button
            onClick={onEnterLobby}
            className="rounded-full border border-white/60 bg-[#FFFDF9]/82 px-4 py-2 text-xs font-semibold text-[#4A3B32] shadow-soft backdrop-blur-md transition hover:bg-white"
          >
            爱意大厅
          </button>

          <button
            onClick={onEnterMyHouse}
            className="rounded-full bg-[#3A2E28] px-4 py-2 text-xs font-semibold text-[#FFF8EE] shadow-soft transition hover:bg-[#524239]"
          >
            {user ? `${user.nickname}的房子` : '登录 / 体验'}
          </button>
        </div>
      </header>

      {/* Bottom-Left Compact Editorial Hero Card (Leaves 75%+ of the Ghibli Meadow & Cottage Open!) */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <motion.main
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
          className="pointer-events-auto w-full max-w-md rounded-3xl border border-white/70 bg-[#FFFDF9]/80 p-5 shadow-paper backdrop-blur-xl sm:p-6"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F8E7DC]/95 px-3 py-1 text-[11px] font-semibold text-[#B95E4B]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>赛题「我爱你」· 开放草原上的 3D 爱物之屋</span>
          </div>

          <h1 className="mt-3 font-serif text-2xl font-bold leading-snug text-[#3A2E28] sm:text-3xl">
            把关于「我爱你」的小物，
            <br />
            <span className="text-[#D46B57]">珍藏进草原上的这栋小屋</span>
          </h1>

          <p className="mt-2.5 text-xs leading-6 text-[#5E4E43] sm:text-[13px]">
            爱人、家人、毛孩子、挚爱的星光与自己——每一份爱，都在这栋房子里拥有专属的 3D 房间。拍下实体纪念物，自动抠图化成贴纸与立牌，留住 100% 真实温度。
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              onClick={onEnterMyHouse}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-5 py-2.5 text-xs font-bold text-white shadow-soft transition hover:brightness-105 active:scale-95 sm:text-sm"
            >
              <Home className="h-4 w-4" />
              <span>{user ? '推门进我的房子' : '推门建我的房子'}</span>
            </button>

            <button
              onClick={onEnterLobby}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[#DFCBB3] bg-white/90 px-4 py-2.5 text-xs font-semibold text-[#4A3B32] shadow-sm transition hover:border-[#D97B66] hover:bg-white sm:text-sm"
            >
              <Compass className="h-4 w-4 text-[#D97B66]" />
              <span>爱意大厅 ({publicCount})</span>
            </button>
          </div>

          <button
            onClick={onPlayShowcase}
            className="mt-3.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#7E6C60] transition hover:text-[#D46B57]"
          >
            <span>先逛一间室内精装样板间</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </motion.main>

        {/* Bottom-Right Subtle Interactive Hint Pill */}
        <div className="pointer-events-none hidden rounded-full border border-white/60 bg-[#FFFDF9]/75 px-4 py-2 text-[11px] font-medium text-[#5A4A40] shadow-soft backdrop-blur-md sm:block">
          🌿 拖动可环绕大草原 · 直接点击草坡上的小屋也能推门进入
        </div>
      </div>
    </div>
  );
};
