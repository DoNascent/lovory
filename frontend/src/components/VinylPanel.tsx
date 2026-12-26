import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUILTIN_TRACKS,
  CUSTOM_TRACK_ID,
  SONG_ACCEPT,
  getBuiltinTrack,
} from '../utils/roomMusic';

export interface CustomSongInfo {
  name: string;
  url: string;
  /** true = 只存在这台设备（浏览器本地文件），false = 屋主已存到云端 */
  isLocal: boolean;
}

interface VinylPanelProps {
  open: boolean;
  onClose: () => void;
  playing: boolean;
  isOwner: boolean;
  trackId: string;
  customSong: CustomSongInfo | null;
  uploading: boolean;
  isDark: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSelectTrack: (id: string) => void;
  onPickCustomFile: (file: File) => void;
  onRemoveCustomSong: () => void;
}

export const VinylPanel: React.FC<VinylPanelProps> = ({
  open,
  onClose,
  playing,
  isOwner,
  trackId,
  customSong,
  uploading,
  isDark,
  onTogglePlay,
  onPrev,
  onNext,
  onSelectTrack,
  onPickCustomFile,
  onRemoveCustomSong,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const builtin = getBuiltinTrack(trackId);
  const isCustomActive = trackId === CUSTOM_TRACK_ID && Boolean(customSong);
  const title = isCustomActive ? customSong!.name : builtin?.title || BUILTIN_TRACKS[0].title;
  const subtitle = isCustomActive
    ? customSong!.isLocal
      ? isOwner
        ? '你自己的歌 · 仅在本机播放'
        : '访客自选 · 只在这台设备上播放'
      : '屋主换上的歌 · 每个来的人都能听到'
    : builtin?.subtitle || '';
  const accent = isCustomActive ? '#D97B66' : builtin?.accent || '#E0A46C';
  const emoji = isCustomActive ? '💿' : builtin?.emoji || '🎵';

  const ink = isDark ? 'text-[#F7EFE7]' : 'text-[#3B2E27]';
  const subInk = isDark ? 'text-white/65' : 'text-[#8C7B70]';
  const rowIdle = isDark ? 'hover:bg-white/10' : 'hover:bg-black/5';
  const cardClass = isDark
    ? 'border-white/15 bg-[#221C2A]/96 text-[#F7EFE7]'
    : 'border-white/70 bg-[#FFFBF4]/96 text-[#3B2E27]';

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onPickCustomFile(file);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          className={`fixed inset-x-0 bottom-[5rem] z-30 mx-auto w-[min(92vw,372px)] rounded-3xl border p-3.5 shadow-paper backdrop-blur-xl sm:bottom-[5.4rem] sm:p-4 ${cardClass}`}
          role="dialog"
          aria-label="黑胶唱片机"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm"
                style={{ background: `linear-gradient(135deg, ${accent}, #6B4A3A)` }}
              >
                <Disc3 className="h-4 w-4" />
              </span>
              <div className="leading-tight">
                <div className="font-serif text-[13px] font-bold">黑胶唱片机</div>
                <div className={`text-[10px] ${subInk}`}>点屋里的黑胶柜也能打开它</div>
              </div>
            </div>
            <button
              onClick={onClose}
              className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${rowIdle}`}
              aria-label="收起唱片机"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Now playing */}
          <div className="mt-3 flex items-center gap-3">
            <div
              className="relative h-[74px] w-[74px] shrink-0 rounded-full shadow-[0_8px_18px_rgba(30,20,15,0.28)]"
              style={{
                background:
                  'repeating-radial-gradient(circle at 50% 50%, #1C1A1F 0px, #1C1A1F 2px, #2A2730 3px, #17151A 4px)',
                animation: 'spin 3.2s linear infinite',
                animationPlayState: playing ? 'running' : 'paused',
              }}
              aria-hidden
            >
              <span
                className="absolute left-1/2 top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] shadow-inner"
                style={{ background: accent }}
              >
                {emoji}
              </span>
              <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FFF7EC]" />
              {/* 反光高光 */}
              <span
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 38%, rgba(255,255,255,0) 62%, rgba(255,255,255,0.08) 100%)',
                }}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className={`text-[10px] font-semibold uppercase tracking-wide ${subInk}`}>
                {playing ? '正在播放' : '已暂停'} · 唱片缓缓转着
              </div>
              <div className={`mt-0.5 truncate text-sm font-bold ${ink}`} title={title}>
                {title}
              </div>
              <div className={`truncate text-[11px] ${subInk}`} title={subtitle}>
                {subtitle}
              </div>
            </div>
          </div>

          {/* Transport */}
          <div className="mt-3 flex items-center justify-center gap-4">
            <button
              onClick={onPrev}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95 ${rowIdle}`}
              title="上一首"
              aria-label="上一首"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={onTogglePlay}
              className="flex h-12 w-12 items-center justify-center rounded-full text-white shadow-[0_8px_18px_rgba(60,35,25,0.28)] transition hover:brightness-105 active:scale-95"
              style={{ background: `linear-gradient(135deg, ${accent}, #8A5A44)` }}
              title={playing ? '暂停唱片' : '放下唱针'}
              aria-label={playing ? '暂停唱片' : '放下唱针'}
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
            </button>
            <button
              onClick={onNext}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95 ${rowIdle}`}
              title="下一首"
              aria-label="下一首"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          {/* Built-in channels */}
          <div className="mt-3">
            <div className={`px-1 text-[10px] font-semibold ${subInk}`}>换个频道</div>
            <div className="mt-1 space-y-1">
              {BUILTIN_TRACKS.map((t) => {
                const active = trackId === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onSelectTrack(t.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition ${
                      active
                        ? isDark
                          ? 'bg-white/12 ring-1 ring-white/25'
                          : 'bg-[#D97B66]/12 ring-1 ring-[#D97B66]/35'
                        : rowIdle
                    }`}
                  >
                    <span className="text-base leading-none">{t.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-xs font-semibold ${ink}`}>{t.title}</span>
                      <span className={`block truncate text-[10px] ${subInk}`}>{t.subtitle}</span>
                    </span>
                    {active && playing ? (
                      <span className="flex items-end gap-[2px]" aria-hidden>
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            className="w-[2.5px] rounded-full"
                            style={{
                              height: 12,
                              background: accent,
                              transformOrigin: 'bottom',
                              animation: `lovoryEq 0.9s ease-in-out ${i * 0.16}s infinite`,
                            }}
                          />
                        ))}
                      </span>
                    ) : active ? (
                      <Check className="h-3.5 w-3.5" style={{ color: accent }} />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom song */}
          <div className="mt-3">
            <div className={`px-1 text-[10px] font-semibold ${subInk}`}>换上自己的歌</div>
            <input
              ref={fileRef}
              type="file"
              accept={SONG_ACCEPT}
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            {customSong ? (
              <div
                className={`mt-1 flex items-center gap-2 rounded-xl px-2.5 py-2 ${
                  isCustomActive
                    ? isDark
                      ? 'bg-white/12 ring-1 ring-white/25'
                      : 'bg-[#D97B66]/12 ring-1 ring-[#D97B66]/35'
                    : isDark
                      ? 'bg-white/[0.06]'
                      : 'bg-black/[0.035]'
                }`}
              >
                <button
                  onClick={() => onSelectTrack(CUSTOM_TRACK_ID)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  title="播放这首"
                >
                  <Music2 className="h-4 w-4 shrink-0" style={{ color: accent }} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-xs font-semibold ${ink}`}>{customSong.name}</span>
                    <span className={`block truncate text-[10px] ${subInk}`}>
                      {customSong.isLocal ? '本机自选' : '屋主云端藏歌'}
                    </span>
                  </span>
                </button>
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold transition disabled:opacity-50 ${rowIdle}`}
                  title="换一首"
                >
                  换一首
                </button>
                <button
                  onClick={onRemoveCustomSong}
                  disabled={uploading}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition disabled:opacity-50 ${rowIdle}`}
                  title="移除这首歌"
                  aria-label="移除这首歌"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFiles(e.dataTransfer.files);
                }}
                disabled={uploading}
                className={`mt-1 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-xs font-semibold transition disabled:opacity-60 ${
                  dragOver
                    ? isDark
                      ? 'border-white/50 bg-white/10'
                      : 'border-[#D97B66] bg-[#D97B66]/10'
                    : isDark
                      ? 'border-white/20 hover:bg-white/[0.06]'
                      : 'border-[#D9B8A6] hover:bg-black/[0.035]'
                }`}
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>正在把你的歌存进云端…</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" style={{ color: accent }} />
                    <span>选一首自己的歌（mp3 / m4a / wav，≤10MB）</span>
                  </>
                )}
              </button>
            )}
            <p className={`mt-1.5 px-1 text-[10px] leading-relaxed ${subInk}`}>
              {isOwner
                ? customSong && !customSong.isLocal
                  ? '这首歌已经存在云端，来参观的人都能听到。'
                  : '换上的歌会存在云端，所有来参观的人都能听到。'
                : '访客换的歌只在自己这台设备上播放，不会改动屋主的房间。'}
            </p>
          </div>

          {/* 旋转与律动动画 */}
          <style>{`
            @keyframes lovoryEq {
              0%, 100% { transform: scaleY(0.35); }
              50% { transform: scaleY(1); }
            }
          `}</style>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
