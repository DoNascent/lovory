import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Home,
  Loader2,
  Moon,
  Smartphone,
  Sparkles,
  Sun,
  Sunset,
  X,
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

const MOOD_OPTIONS: {
  id: MeadowMood;
  label: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'golden',
    label: '蒙德黄昏（默认）',
    desc: '日落余晖 · 金色麦浪',
    icon: <Sunset className="h-4 w-4 text-[#E37A59]" />,
  },
  {
    id: 'sunny',
    label: '云野晴空',
    desc: '通透蔚蓝 · 流动云海',
    icon: <Sun className="h-4 w-4 text-[#F2A93B]" />,
  },
  {
    id: 'night',
    label: '静谧星夜',
    desc: '繁星月光 · 萤火暖灯',
    icon: <Moon className="h-4 w-4 text-[#7C9BFF]" />,
  },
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
  const [moodMenuOpen, setMoodMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const currentMood = MOOD_OPTIONS.find((m) => m.id === meadowMood) || MOOD_OPTIONS[0];
  const isNight = meadowMood === 'night';

  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMoodMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoodMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-5 sm:p-9">
      {/* Subtle cinematic bottom scrim so floating typography stays crisp across all 3 skies */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-64 sm:h-56"
        style={{
          background:
            'linear-gradient(to top, rgba(16, 20, 28, 0.62) 0%, rgba(16, 20, 28, 0.24) 55%, rgba(16, 20, 28, 0) 100%)',
        }}
      />

      {/* Top Row: Left completely open to sky & clouds; Right holds minimal 天色 dropdown icon */}
      <header className="flex items-start justify-end">
        <div ref={menuRef} className="pointer-events-auto relative">
          <button
            onClick={() => setMoodMenuOpen((o) => !o)}
            aria-label="切换天色"
            title="切换天色"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 shadow-soft backdrop-blur-md transition hover:scale-[1.03] ${
              isNight
                ? 'border-white/20 bg-[#141D35]/75 text-white hover:bg-[#1C2847]/85'
                : 'border-white/65 bg-white/80 text-[#3A2E28] hover:bg-white/95'
            }`}
          >
            {currentMood.icon}
            <ChevronDown
              className={`h-3.5 w-3.5 opacity-70 transition-transform ${
                moodMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence>
            {moodMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className={`absolute right-0 top-12 w-52 overflow-hidden rounded-2xl border p-1.5 shadow-paper backdrop-blur-xl ${
                  isNight
                    ? 'border-white/15 bg-[#151E36]/90 text-[#F4F7FF]'
                    : 'border-white/80 bg-[#FFFDF9]/95 text-[#3A2E28]'
                }`}
              >
                <div className="flex items-center justify-between px-2.5 py-1">
                  <span
                    className={`text-[10px] font-semibold tracking-wider ${
                      isNight ? 'text-[#9BAAD0]' : 'text-[#8C7A6E]'
                    }`}
                  >
                    天色
                  </span>
                  <button
                    onClick={() => setMoodMenuOpen(false)}
                    className={`flex h-5 w-5 items-center justify-center rounded-md transition ${
                      isNight
                        ? 'text-[#9BAAD0] hover:bg-white/10 hover:text-white'
                        : 'text-[#8C7A6E] hover:bg-black/5 hover:text-[#3A2E28]'
                    }`}
                    aria-label="关闭天色菜单"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="space-y-0.5">
                  {MOOD_OPTIONS.map((opt) => {
                    const active = opt.id === meadowMood;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          onSelectMood(opt.id);
                          setMoodMenuOpen(false);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                          active
                            ? isNight
                              ? 'bg-white/15'
                              : 'bg-[#F6E9DC]'
                            : isNight
                              ? 'hover:bg-white/10'
                              : 'hover:bg-black/5'
                        }`}
                      >
                        <span className="shrink-0">{opt.icon}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold leading-tight">{opt.label}</div>
                          <div
                            className={`text-[10px] ${
                              isNight ? 'text-[#9BAAD0]' : 'text-[#8C7A6E]'
                            }`}
                          >
                            {opt.desc}
                          </div>
                        </div>
                        {active && <Check className="h-3.5 w-3.5 text-[#D97B66]" />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Bottom Balanced Cinematic Row: Bottom-Left Brand Copy + Bottom-Right Action Cluster */}
      <footer className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        {/* Bottom-Left: Editorial Brand Title & Poetic Subtitle (Zero boxy card!) */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
          className="pointer-events-auto max-w-xl"
        >
          <div className="flex items-center gap-2">
            <img
              src="/lovory-icon-128.png"
              alt=""
              aria-hidden="true"
              className="h-5 w-5 rounded-[6px] shadow-sm"
            />
            <span className="text-[11px] font-semibold tracking-[0.28em] text-white/85">
              LOVORY
            </span>
          </div>

          <h1 className="mt-1.5 font-serif text-4xl font-bold tracking-wider text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.32)] sm:text-5xl">
            爱物集屋
          </h1>

          <p className="mt-2.5 text-balance font-serif text-[15px] font-medium text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)] sm:text-lg">
            把关于「我爱你」的每一件小物，珍藏进这栋房子
          </p>

          <p className="mt-1.5 text-xs leading-relaxed text-white/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)] sm:text-[13px]">
            拍照自动抠图做成贴纸和立牌，摆进给爱人、家人、宠物、偶像、虚拟角色与老己的 3D 小屋
          </p>

          <p className="mt-2.5 inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium tracking-[0.12em] text-white/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)] sm:text-xs">
            <span>爱，集于一屋。</span>
            <span className="h-1 w-1 rounded-full bg-white/60" />
            <span>珍藏之集。</span>
          </p>
        </motion.div>

        {/* Bottom-Right: Strictly 2 clean buttons before login; House + World after login */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.08, ease: 'easeOut' }}
          className="pointer-events-auto flex flex-col items-start gap-3 sm:items-end"
        >
          {user ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={onEnterMyHouse}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#E2856D] to-[#D46755] px-6 py-3 text-sm font-bold text-white shadow-[0_10px_28px_-6px_rgba(212,103,85,0.55)] transition hover:brightness-105 active:scale-95"
                >
                  <Home className="h-4 w-4" />
                  <span>进入我的房子</span>
                </button>

                <button
                  onClick={onEnterLobby}
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/35 bg-black/25 px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-black/35"
                >
                  <Compass className="h-4 w-4" />
                  <span>世界 ({publicCount})</span>
                </button>
              </div>
              <button
                onClick={onPlayShowcase}
                className="inline-flex items-center gap-1 text-xs font-medium text-white/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)] transition hover:text-white"
              >
                <span>参观样板间</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={onEnterMyHouse}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#E2856D] to-[#D46755] px-5 py-3 text-sm font-bold text-white shadow-[0_10px_28px_-6px_rgba(212,103,85,0.55)] transition hover:brightness-105 active:scale-95"
              >
                <Smartphone className="h-4 w-4" />
                <span>手机号登录（推荐）</span>
              </button>

              <button
                disabled={guestEntering}
                onClick={onQuickGuestEnter}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/40 bg-black/25 px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-black/35 disabled:opacity-60"
              >
                {guestEntering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>游客体验</span>
              </button>
            </div>
          )}
        </motion.div>
      </footer>
    </div>
  );
};
