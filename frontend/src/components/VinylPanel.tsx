import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  Search,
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
import { searchOnlineMusic } from '../utils/api';
import type { OnlineMusicTrack } from '../types/room';

export interface CustomSongInfo {
  name: string;
  artist?: string;
  coverUrl?: string;
  url: string;
  source: 'upload' | 'online';
  /** true = 只存在这台设备（未存云端或访客自选），false = 屋主已存到云端 */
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
  onSelectOnlineTrack: (track: OnlineMusicTrack) => void;
  onPickCustomFile: (file: File) => void;
  onRemoveCustomSong: () => void;
}

type VinylTab = 'ambient' | 'search' | 'upload';

const QUICK_QUERIES = ['周杰伦', '久石让', '林俊杰', '陈奕迅', '五月天'];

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
  onSelectOnlineTrack,
  onPickCustomFile,
  onRemoveCustomSong,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [activeTab, setActiveTab] = useState<VinylTab>('ambient');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<OnlineMusicTrack[]>([]);
  const [coverBroken, setCoverBroken] = useState<Record<string, boolean>>({});

  const builtin = getBuiltinTrack(trackId);
  const isCustomActive = trackId === CUSTOM_TRACK_ID && Boolean(customSong);
  const activeCoverUrl =
    isCustomActive && customSong?.coverUrl && !coverBroken[customSong.coverUrl]
      ? customSong.coverUrl
      : '';
  const title = isCustomActive ? customSong!.name : builtin?.title || BUILTIN_TRACKS[0].title;
  const subtitle = isCustomActive
    ? [
        customSong!.artist || '',
        customSong!.source === 'online' ? '30秒正版试听循环' : '',
        customSong!.isLocal
          ? isOwner
            ? '仅本机播放'
            : '访客试听 · 不改屋主房间'
          : '屋主已存云端 · 访客可听',
      ]
        .filter(Boolean)
        .join(' · ')
    : builtin?.subtitle || '';
  const accent = isCustomActive ? '#D97B66' : builtin?.accent || '#E0A46C';
  const emoji = isCustomActive ? '💿' : builtin?.emoji || '🎵';

  const ink = isDark ? 'text-[#F7EFE7]' : 'text-[#3B2E27]';
  const subInk = isDark ? 'text-white/65' : 'text-[#8C7B70]';
  const rowIdle = isDark ? 'hover:bg-white/10' : 'hover:bg-black/5';
  const cardClass = isDark
    ? 'border-white/15 bg-[#221C2A]/95 text-[#F7EFE7]'
    : 'border-white/70 bg-[#FFFBF4]/95 text-[#3B2E27]';
  const tabBarBg = isDark ? 'bg-white/10' : 'bg-[#3B2E27]/[0.06]';
  const tabActiveBg = isDark
    ? 'bg-white/20 text-white shadow-sm'
    : 'bg-white text-[#3B2E27] shadow-sm';
  const inputClass = isDark
    ? 'border-white/15 bg-white/10 text-white placeholder:text-white/40 focus:border-[#E08A74]'
    : 'border-[#E6D7C8] bg-white text-[#3B2E27] placeholder:text-[#A39286] focus:border-[#D97B66]';

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onPickCustomFile(file);
  };

  const runSearch = async (rawKeyword?: string) => {
    const keyword = (rawKeyword ?? query).trim();
    if (!keyword) return;
    if (rawKeyword !== undefined) setQuery(keyword);
    setSearching(true);
    setSearchError('');
    setHasSearched(true);
    try {
      const list = await searchOnlineMusic(keyword);
      setResults(list);
    } catch (err) {
      setResults([]);
      setSearchError(err instanceof Error ? err.message : '搜歌失败，请稍后再试');
    } finally {
      setSearching(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          className={`fixed inset-x-0 bottom-[5rem] z-30 mx-auto max-h-[calc(100dvh-7.5rem)] w-[min(92vw,386px)] overflow-y-auto rounded-3xl border p-3.5 shadow-paper backdrop-blur-xl sm:bottom-[5.4rem] sm:p-4 ${cardClass}`}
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
              className="relative h-[76px] w-[76px] shrink-0 rounded-full shadow-[0_8px_18px_rgba(30,20,15,0.28)]"
              style={{
                background:
                  'repeating-radial-gradient(circle at 50% 50%, #1C1A1F 0px, #1C1A1F 2px, #2A2730 3px, #17151A 4px)',
                animation: 'spin 4.2s linear infinite',
                animationPlayState: playing ? 'running' : 'paused',
              }}
              aria-hidden
            >
              {activeCoverUrl ? (
                <img
                  src={activeCoverUrl}
                  alt=""
                  onError={() =>
                    setCoverBroken((prev) => ({ ...prev, [activeCoverUrl]: true }))
                  }
                  className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full object-cover ring-2 ring-black/45"
                />
              ) : (
                <span
                  className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[12px] shadow-inner"
                  style={{ background: accent }}
                >
                  {emoji}
                </span>
              )}
              <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FFF7EC] ring-1 ring-black/40" />
              {/* 反光高光 */}
              <span
                className="pointer-events-none absolute inset-0 rounded-full"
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

          {/* Source Switch Tabs */}
          <div className={`mt-3 grid grid-cols-3 gap-1 rounded-2xl p-1 ${tabBarBg}`}>
            {(
              [
                { id: 'ambient', label: '内置氛围' },
                { id: 'search', label: '在线搜歌' },
                { id: 'upload', label: '上传本地' },
              ] as { id: VinylTab; label: string }[]
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-xl py-1.5 text-[11px] font-semibold transition ${
                    active ? tabActiveBg : `${subInk} ${rowIdle}`
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab 1: Built-in Ambient Channels (+ quick switch for active custom song) */}
          {activeTab === 'ambient' && (
            <div className="mt-2.5 space-y-1">
              {BUILTIN_TRACKS.map((t) => {
                const active = trackId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTrack(t.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition ${
                      active
                        ? isDark
                          ? 'bg-white/15 ring-1 ring-white/25'
                          : 'bg-[#D97B66]/15 ring-1 ring-[#D97B66]/35'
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

              {customSong && (
                <div
                  className={`mt-1.5 flex items-center gap-2 rounded-xl px-2.5 py-1.5 ${
                    isCustomActive
                      ? isDark
                        ? 'bg-white/15 ring-1 ring-white/25'
                        : 'bg-[#D97B66]/15 ring-1 ring-[#D97B66]/35'
                      : isDark
                        ? 'bg-white/[0.06]'
                        : 'bg-black/[0.035]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(CUSTOM_TRACK_ID)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    title="切换到这首歌"
                  >
                    {customSong.coverUrl && !coverBroken[customSong.coverUrl] ? (
                      <img
                        src={customSong.coverUrl}
                        alt=""
                        className="h-7 w-7 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D97B66]/15">
                        <Music2 className="h-3.5 w-3.5" style={{ color: '#D97B66' }} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-xs font-semibold ${ink}`}>
                        {customSong.name}
                      </span>
                      <span className={`block truncate text-[10px] ${subInk}`}>
                        {customSong.artist
                          ? `${customSong.artist} · ${customSong.source === 'online' ? '在线试听' : '自选歌'}`
                          : customSong.isLocal
                            ? '本机自选'
                            : '房间藏歌'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onRemoveCustomSong}
                    disabled={uploading}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition disabled:opacity-50 ${rowIdle}`}
                    title="移除这首歌"
                    aria-label="移除这首歌"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Online Music Search (Apple iTunes official 30s preview + album art) */}
          {activeTab === 'search' && (
            <div className="mt-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch();
                }}
                className="flex items-center gap-1.5"
              >
                <div className="relative flex-1">
                  <Search
                    className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${subInk}`}
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜歌名或歌手，如 晴天、周杰伦…"
                    maxLength={60}
                    className={`w-full rounded-xl border py-1.5 pl-8 pr-2.5 text-xs outline-none transition ${inputClass}`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching || !query.trim()}
                  className="flex h-8 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#D97B66] px-3 text-xs font-semibold text-white transition hover:brightness-105 disabled:opacity-50"
                >
                  {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '搜索'}
                </button>
              </form>

              {/* Quick suggestions before first search */}
              {!hasSearched && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_QUERIES.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => void runSearch(kw)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        isDark
                          ? 'bg-white/10 text-white/80 hover:bg-white/20'
                          : 'bg-[#3B2E27]/[0.06] text-[#6B5B50] hover:bg-[#D97B66]/15 hover:text-[#B8563E]'
                      }`}
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              )}

              {/* Search results */}
              {searchError && (
                <div className="mt-2 rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] text-rose-400">
                  {searchError}
                </div>
              )}

              {hasSearched && !searching && !searchError && results.length === 0 && (
                <div className={`mt-3 py-4 text-center text-xs ${subInk}`}>
                  没找到可试听的歌曲，换个歌名或歌手试试
                </div>
              )}

              {results.length > 0 && (
                <div className="mt-2 max-h-[192px] space-y-1 overflow-y-auto pr-0.5">
                  {results.map((track) => {
                    const isThisPlaying =
                      isCustomActive && customSong?.url === track.previewUrl;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => onSelectOnlineTrack(track)}
                        disabled={uploading}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition disabled:opacity-60 ${
                          isThisPlaying
                            ? isDark
                              ? 'bg-white/15 ring-1 ring-white/25'
                              : 'bg-[#D97B66]/15 ring-1 ring-[#D97B66]/35'
                            : rowIdle
                        }`}
                      >
                        {track.coverUrl && !coverBroken[track.coverUrl] ? (
                          <img
                            src={track.coverUrl}
                            alt=""
                            onError={() =>
                              setCoverBroken((prev) => ({ ...prev, [track.coverUrl]: true }))
                            }
                            className="h-9 w-9 shrink-0 rounded-lg object-cover shadow-sm"
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D97B66]/15">
                            <Music2 className="h-4 w-4 text-[#D97B66]" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-xs font-semibold ${ink}`}>
                            {track.title}
                          </span>
                          <span className={`block truncate text-[10px] ${subInk}`}>
                            {track.artist}
                            {track.album ? ` · ${track.album}` : ''}
                          </span>
                        </span>
                        {isThisPlaying && playing ? (
                          <span className="flex shrink-0 items-end gap-[2px] pr-1" aria-hidden>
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
                        ) : (
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              isDark ? 'bg-white/10' : 'bg-[#D97B66]/15 text-[#D97B66]'
                            }`}
                          >
                            <Play className="ml-0.5 h-3 w-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <p className={`mt-2 px-1 text-[10px] leading-relaxed ${subInk}`}>
                在线曲库提供 30 秒正版试听循环（带专辑封面）。
                {isOwner
                  ? '选中后会存到房间，所有来参观的人都能听到；想放完整版可在「上传本地」里传音频。'
                  : '访客点播只在当前设备播放，不会改动屋主的房间。'}
              </p>
            </div>
          )}

          {/* Tab 3: Upload local full song */}
          {activeTab === 'upload' && (
            <div className="mt-2.5">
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
              {customSong && customSong.source === 'upload' ? (
                <div
                  className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ${
                    isCustomActive
                      ? isDark
                        ? 'bg-white/15 ring-1 ring-white/25'
                        : 'bg-[#D97B66]/15 ring-1 ring-[#D97B66]/35'
                      : isDark
                        ? 'bg-white/[0.06]'
                        : 'bg-black/[0.035]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(CUSTOM_TRACK_ID)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    title="播放这首"
                  >
                    <Music2 className="h-4 w-4 shrink-0" style={{ color: accent }} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-xs font-semibold ${ink}`}>
                        {customSong.name}
                      </span>
                      <span className={`block truncate text-[10px] ${subInk}`}>
                        {customSong.isLocal ? '本机自选' : '屋主云端藏歌'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold transition disabled:opacity-50 ${rowIdle}`}
                    title="换一首"
                  >
                    换一首
                  </button>
                  <button
                    type="button"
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
                  type="button"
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
                  className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-3 text-xs font-semibold transition disabled:opacity-60 ${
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
                      <span>选一首完整音频（mp3 / m4a / wav，≤10MB）</span>
                    </>
                  )}
                </button>
              )}
              <p className={`mt-2 px-1 text-[10px] leading-relaxed ${subInk}`}>
                {isOwner
                  ? customSong && customSong.source === 'upload' && !customSong.isLocal
                    ? '这首歌已经存在云端，所有来参观的人都能听到完整版。'
                    : '上传后存在云端，所有来参观的人都能听到完整版。'
                  : '访客上传的歌只在当前设备播放，不会改动屋主的房间。'}
              </p>
            </div>
          )}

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
