import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Compass, Heart, Home, Sparkles } from 'lucide-react';
import { AuthUser } from '../types/room';

interface LandingOverlayProps {
  user: AuthUser | null;
  publicCount: number;
  onEnterMyHouse: () => void;
  onEnterLobby: () => void;
  onPlayShowcase: () => void;
}

export const LandingOverlay: React.FC<LandingOverlayProps> = ({
  user,
  publicCount,
  onEnterMyHouse,
  onEnterLobby,
  onPlayShowcase,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-8">
      {/* Subtle top warm vignette gradient for editorial readability */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-r from-[#FDF7EE]/85 via-[#FDF7EE]/40 to-transparent sm:via-[#FDF7EE]/25" />

      {/* Top Brand Bar */}
      <header className="pointer-events-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5 rounded-full border border-[#E7D8C5]/90 bg-[#FFFDF9]/85 px-4 py-2 shadow-soft backdrop-blur-md">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#E48B76] to-[#D46755] text-white">
            <Heart className="h-3.5 w-3.5 fill-current" />
          </span>
          <span className="font-serif text-sm font-bold tracking-wide text-[#3A2E28]">
            Lovory · 爱物集屋
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onEnterLobby}
            className="rounded-full border border-[#E7D8C5]/90 bg-[#FFFDF9]/85 px-4 py-2 text-xs font-semibold text-[#5A4A40] shadow-soft backdrop-blur-md transition hover:bg-white"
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

      {/* Center-Left Editorial Hero Copy */}
      <motion.main
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="pointer-events-auto my-auto max-w-lg rounded-3xl border border-[#E9DAC6]/80 bg-[#FFFDF9]/82 p-6 shadow-paper backdrop-blur-xl sm:p-8"
      >
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F8E7DC] px-3 py-1 text-[11px] font-semibold text-[#B95E4B]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>赛题「我爱你」· 3D 记忆珍藏空间</span>
        </div>

        <h1 className="mt-4 font-serif text-3xl font-bold leading-snug text-[#3A2E28] sm:text-4xl">
          把关于「我爱你」的小物，
          <br />
          <span className="text-[#D46B57]">珍藏进一间会发光的小屋</span>
        </h1>

        <p className="mt-3.5 text-sm leading-7 text-[#6A584C]">
          「你」可以是爱人、家人、毛孩子、挚爱的星光，也可以是好好爱着的自己。拍下承载心意的实体物件，自动抠图制成保留 100% 真实温度的白边贴纸与亚克力立牌，自由摆进专属 3D 房间，写下故事与语音。
        </p>

        {/* Love Target Pills */}
        <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-medium text-[#7A6658]">
          {['💌 致爱人', '🌿 爱自己', '🏡 致家人', '🐾 致毛孩子', '✨ 致星光', '🎈 致挚友'].map(
            (tag) => (
              <span
                key={tag}
                className="rounded-full border border-[#E7D8C5] bg-white/80 px-2.5 py-0.5"
              >
                {tag}
              </span>
            ),
          )}
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            onClick={onEnterMyHouse}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-6 py-3 text-sm font-bold text-white shadow-soft transition hover:brightness-105 active:scale-95"
          >
            <Home className="h-4 w-4" />
            <span>{user ? '回到我的房子' : '推门建我的房子'}</span>
          </button>

          <button
            onClick={onEnterLobby}
            className="inline-flex items-center gap-2 rounded-2xl border border-[#DFCBB3] bg-white/90 px-5 py-3 text-sm font-semibold text-[#4A3B32] shadow-sm transition hover:border-[#D97B66] hover:bg-white"
          >
            <Compass className="h-4 w-4 text-[#D97B66]" />
            <span>逛爱意大厅 ({publicCount})</span>
          </button>
        </div>

        <button
          onClick={onPlayShowcase}
          className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#8C7A6E] transition hover:text-[#D46B57]"
        >
          <span>直接收起卡片，互动试玩背景里的 3D 样板间</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </motion.main>

      {/* Bottom Minimal Footer Note */}
      <footer className="pointer-events-none flex items-center justify-between text-[11px] text-[#7A6658]/90">
        <span>Blender 手工微缩建模 · 阿里云 OSS 极速直传 · 支持手机与电脑跨端漫游</span>
      </footer>
    </div>
  );
};
