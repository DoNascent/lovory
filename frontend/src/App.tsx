import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  ChevronDown,
  Compass,
  Disc3,
  Eye,
  Footprints,
  Globe,
  Heart,
  Home,
  ImageDown,
  Layers,
  Lock,
  MessageCircle,
  Mic,
  Moon,
  MoreHorizontal,
  Palette,
  Settings,
  Share2,
  SlidersHorizontal,
  Sofa,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  AppView,
  AuthUser,
  CameraMode,
  DoorplateStyle,
  FurnitureInstance,
  LoveTarget,
  OnlineMusicTrack,
  RoomCompletionRecord,
  RoomData,
  RoomItem,
  RoomSummary,
  RoomThemeId,
  SurfaceZone,
  TimeOfDay,
  UserAsset,
} from './types/room';
import { ROOM_THEMES, THEME_LIST } from './data/themes';
import { INITIAL_DEMO_ROOMS } from './data/demoRooms';
import {
  DEFAULT_ROOM_FURNITURE,
  FURNITURE_BY_ID,
  RoomLayoutTemplate,
} from './data/furnitureCatalog';
import {
  createRoom,
  createRoomItem,
  deleteRoom,
  deleteRoomItem,
  fetchMe,
  fetchMyAssets,
  fetchMyRooms,
  fetchPublicRooms,
  fetchRoomById,
  fetchRoomMessages,
  likeRoom,
  loginAsGuest,
  OSS_IMG_CORS,
  setAuthToken,
  updateMyNickname,
  updateRoom,
  updateRoomItem,
  uploadBlobToOss,
} from './utils/api';
import {
  captureRoomCoverBlob,
  GeneratedImageResult,
  generateRoomPostcard,
} from './utils/postcard';
import { ImagePreviewModal } from './components/ImagePreviewModal';
import {
  BUILTIN_TRACKS,
  CUSTOM_TRACK_ID,
  MAX_SONG_BYTES,
  VinylSynthEngine,
  getBuiltinTrack,
  resolveSongMime,
} from './utils/roomMusic';
import type { CustomSongInfo } from './components/VinylPanel';
import type { FairyMode, FurnitureInteractionType } from './components/RoomScene';
import { playPetWhimper } from './utils/roomSfx';
import { MeadowHomeScene, MeadowMood } from './components/MeadowHomeScene';
import { LandingOverlay } from './components/LandingOverlay';
import type { DwellReceipt } from './components/MemoryLetterModal';
import type { EditableRoomMeta } from './components/RoomSettingsModal';
import type { ShareableRoomInfo } from './components/ShareRoomModal';
import { ConfirmDialogState, ConfirmModal } from './components/ConfirmModal';

// Route-level & modal-level code splitting: keeps landing initial bundle ultra-slim
const RoomScene = React.lazy(() =>
  import('./components/RoomScene').then((m) => ({ default: m.RoomScene })),
);
const LobbyView = React.lazy(() =>
  import('./components/LobbyView').then((m) => ({ default: m.LobbyView })),
);
const MyHouseView = React.lazy(() =>
  import('./components/MyHouseView').then((m) => ({ default: m.MyHouseView })),
);
const DecorateDock = React.lazy(() =>
  import('./components/DecorateDock').then((m) => ({ default: m.DecorateDock })),
);
const MemoryCardModal = React.lazy(() =>
  import('./components/MemoryCardModal').then((m) => ({ default: m.MemoryCardModal })),
);
const MemoryLetterModal = React.lazy(() =>
  import('./components/MemoryLetterModal').then((m) => ({ default: m.MemoryLetterModal })),
);
const StickerStudioModal = React.lazy(() =>
  import('./components/StickerStudioModal').then((m) => ({ default: m.StickerStudioModal })),
);
const AuthModal = React.lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal })),
);
const RoomSettingsModal = React.lazy(() =>
  import('./components/RoomSettingsModal').then((m) => ({ default: m.RoomSettingsModal })),
);
const ShareRoomModal = React.lazy(() =>
  import('./components/ShareRoomModal').then((m) => ({ default: m.ShareRoomModal })),
);
const GuestbookPanel = React.lazy(() =>
  import('./components/GuestbookPanel').then((m) => ({ default: m.GuestbookPanel })),
);
const VinylPanel = React.lazy(() =>
  import('./components/VinylPanel').then((m) => ({ default: m.VinylPanel })),
);
const SettingsModal = React.lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const TimeCapsulePanel = React.lazy(() =>
  import('./components/TimeCapsulePanel').then((m) => ({ default: m.TimeCapsulePanel })),
);

const LIKED_ROOMS_KEY = 'lovory_liked_rooms_v1';
const TIME_OF_DAY_KEY = 'lovory_timeofday_v1';

function loadTimeOfDayMap(): Record<string, TimeOfDay> {
  try {
    const raw = localStorage.getItem(TIME_OF_DAY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, TimeOfDay>;
  } catch {
    // ignore storage errors
  }
  return {};
}

function saveTimeOfDayFor(roomId: string, mode: TimeOfDay): void {
  try {
    const map = loadTimeOfDayMap();
    map[roomId] = mode;
    localStorage.setItem(TIME_OF_DAY_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function loadLikedRoomIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LIKED_ROOMS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.map(String));
  } catch {
    // ignore storage errors
  }
  return new Set();
}

export default function App() {
  const hasUrlRoom = Boolean(new URLSearchParams(window.location.search).get('room'));
  const [view, setView] = useState<AppView>(hasUrlRoom ? 'room' : 'landing');
  const [resolvingUrlRoom, setResolvingUrlRoom] = useState(hasUrlRoom);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [myRooms, setMyRooms] = useState<RoomSummary[]>([]);
  const [myAssets, setMyAssets] = useState<UserAsset[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomData>({
    ...INITIAL_DEMO_ROOMS[0],
    furniture: DEFAULT_ROOM_FURNITURE,
    likesCount: 28,
  });

  const [likedIds, setLikedIds] = useState<Set<string>>(() => loadLikedRoomIds());
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<RoomItem | null>(null);
  const [viewingItemIsNew, setViewingItemIsNew] = useState(false);
  const [celebratingItem, setCelebratingItem] = useState<{ id: string; at: number } | null>(null);
  const [sparkleFlight, setSparkleFlight] = useState<{ x: number; y: number; at: number } | null>(null);
  const [editingRoom, setEditingRoom] = useState<EditableRoomMeta | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [isEditMode, setIsEditMode] = useState(false);
  const [editTab, setEditTab] = useState<'furniture' | 'stickers'>('furniture');

  const [studioOpen, setStudioOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [itemsDrawerOpen, setItemsDrawerOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);
  const [meadowMood, setMeadowMood] = useState<MeadowMood>('golden');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [previewPostcard, setPreviewPostcard] = useState<(GeneratedImageResult & { title?: string }) | null>(null);
  const [shareWelcomeOpen, setShareWelcomeOpen] = useState(false);
  const [exploreTipOpen, setExploreTipOpen] = useState(false);
  const [guestGuideOpen, setGuestGuideOpen] = useState(false);
  const seenShareWelcomeRef = useRef<Set<string>>(new Set());
  const [shareModalRoom, setShareModalRoom] = useState<ShareableRoomInfo | null>(null);
  const [activeShareToken, setActiveShareToken] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('share'),
  );
  const [guestEntering, setGuestEntering] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Dual-View & Interactive Furniture states
  const [cameraMode, setCameraMode] = useState<CameraMode>('global');
  const [lampOn, setLampOn] = useState(true);
  const [vinylPlaying, setVinylPlaying] = useState(false);

  // Vinyl record player: which track is on, plus the owner's own uploaded song
  const [vinylPanelOpen, setVinylPanelOpen] = useState(false);
  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const [guestbookCount, setGuestbookCount] = useState(0);
  const [musicTrackId, setMusicTrackId] = useState<string>(BUILTIN_TRACKS[0].id);
  const [customSong, setCustomSong] = useState<CustomSongInfo | null>(null);
  const [songUploading, setSongUploading] = useState(false);
  const synthRef = useRef<VinylSynthEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const localSongUrlRef = useRef<string | null>(null);

  // Day / night atmosphere (per-room remembered, like the Godot demo's 昼/夜 toggle)
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  // Cozy in-room interactions: corkboard fairy lights + "good night" mode on bed/sofa
  const [fairyMode, setFairyMode] = useState<FairyMode>('warm');
  const [sleepMode, setSleepMode] = useState(false);
  const [capsuleOpen, setCapsuleOpen] = useState(false);
  const sleepPrevRef = useRef<{ timeOfDay: TimeOfDay; lampOn: boolean } | null>(null);
  const toggleTimeOfDayRef = useRef<() => void>(() => {});

  // Entering edit mode always wakes the room up so nothing is hidden under the good-night dimmer
  useEffect(() => {
    if (!isEditMode || !sleepMode) return;
    const snap = sleepPrevRef.current;
    sleepPrevRef.current = null;
    setSleepMode(false);
    if (snap) {
      setTimeOfDay(snap.timeOfDay);
      setLampOn(snap.lampOn);
    }
  }, [isEditMode, sleepMode]);

  // Visitor Keepsake Collection Progress (strictly user-uploaded room.items, NEVER preset furniture!)
  const [collectedItemIds, setCollectedItemIds] = useState<Set<string>>(() => new Set());
  const [finaleOpen, setFinaleOpen] = useState(false);
  const [finaleTriggered, setFinaleTriggered] = useState(false);
  const [finaleCompletion, setFinaleCompletion] = useState<RoomCompletionRecord | null>(null);
  const [dwellReceipt, setDwellReceipt] = useState<DwellReceipt | null>(null);
  const cardOpenAtRef = useRef<{ id: string; title: string; openedAt: number } | null>(null);
  const dwellSecondsRef = useRef<Map<string, { title: string; seconds: number }>>(new Map());

  const pendingItemPatchesRef = useRef<
    Map<string, { roomId: string; patch: Partial<Omit<RoomItem, 'tilt'>> & { tilt?: number | null } }>
  >(new Map());
  const itemSaveTimersRef = useRef<Map<string, number>>(new Map());
  const pendingFurnitureSaveRef = useRef<{ roomId: string; list: FurnitureInstance[] } | null>(null);
  const furnSaveTimerRef = useRef<number | null>(null);
  const coverSyncTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);
  const coverUploadingRef = useRef(false);
  const activeRoomIdRef = useRef(activeRoom.id);
  const readyRoomIdRef = useRef<string | null>(null);
  const [readyRoomId, setReadyRoomId] = useState<string | null>(null);
  const refreshedCoversRef = useRef<Set<string>>(new Set());
  const isEditModeRef = useRef(isEditMode);
  const roomActionsRef = useRef<HTMLDivElement | null>(null);

  const handleRoomReady = useCallback((roomId: string) => {
    readyRoomIdRef.current = roomId;
    setReadyRoomId(roomId);
  }, []);

  useEffect(() => {
    activeRoomIdRef.current = activeRoom.id;
  }, [activeRoom.id]);

  useEffect(() => {
    isEditModeRef.current = isEditMode;
  }, [isEditMode]);

  const flushPendingSaves = useCallback(() => {
    itemSaveTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    itemSaveTimersRef.current.clear();
    const pendingItems = Array.from(pendingItemPatchesRef.current.entries());
    pendingItemPatchesRef.current.clear();
    for (const [itemId, { roomId, patch }] of pendingItems) {
      void updateRoomItem(roomId, itemId, patch).catch((err) =>
        console.warn('[Lovory] Flush sticker save failed:', err),
      );
    }

    if (furnSaveTimerRef.current) {
      window.clearTimeout(furnSaveTimerRef.current);
      furnSaveTimerRef.current = null;
    }
    if (pendingFurnitureSaveRef.current) {
      const { roomId, list } = pendingFurnitureSaveRef.current;
      pendingFurnitureSaveRef.current = null;
      void updateRoom(roomId, { furniture: list }).catch((err) =>
        console.warn('[Lovory] Flush furniture save failed:', err),
      );
    }
  }, []);

  useEffect(() => {
    return () => {
      flushPendingSaves();
      if (coverSyncTimerRef.current) window.clearTimeout(coverSyncTimerRef.current);
      if (finaleTimerRef.current) window.clearTimeout(finaleTimerRef.current);
    };
  }, [flushPendingSaves]);

  // Silently warm up lazy JS chunks during browser idle so clicking "世界" or entering a room is instant
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import('./components/LobbyView');
      void import('./components/MyHouseView');
      void import('./components/RoomScene');
    }, 1600);
    return () => window.clearTimeout(timer);
  }, []);

  // Close floating room popovers when tapping outside (works on both touch and mouse)
  useEffect(() => {
    if (!itemsDrawerOpen && !moreMenuOpen && !viewMenuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (roomActionsRef.current && !roomActionsRef.current.contains(e.target as Node)) {
        setItemsDrawerOpen(false);
        setMoreMenuOpen(false);
      }
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [itemsDrawerOpen, moreMenuOpen, viewMenuOpen]);

  const navigateTo = useCallback(
    (nextView: AppView) => {
      flushPendingSaves();
      if (coverSyncTimerRef.current) {
        window.clearTimeout(coverSyncTimerRef.current);
        coverSyncTimerRef.current = null;
      }
      if (finaleTimerRef.current) {
        window.clearTimeout(finaleTimerRef.current);
        finaleTimerRef.current = null;
      }
      setView(nextView);
      setMoreMenuOpen(false);
      setItemsDrawerOpen(false);
      setViewMenuOpen(false);
      if (nextView !== 'room') {
        readyRoomIdRef.current = null;
        setReadyRoomId(null);
        setVinylPlaying(false);
        setVinylPanelOpen(false);
        setGuestbookOpen(false);
        setSleepMode(false);
        sleepPrevRef.current = null;
        const url = new URL(window.location.href);
        if (url.searchParams.has('room') || url.searchParams.has('share')) {
          url.searchParams.delete('room');
          url.searchParams.delete('share');
          window.history.replaceState({}, '', url.toString());
        }
        setActiveShareToken(null);
        setCapsuleOpen(false);
      }
    },
    [flushPendingSaves],
  );

  // Global Escape / Tab / L shortcuts for seamless room exploration
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (confirmDialog) return;
        if (guestGuideOpen) {
          setGuestGuideOpen(false);
        } else if (shareWelcomeOpen) {
          setShareWelcomeOpen(false);
          setExploreTipOpen(true);
        } else if (shareModalRoom) setShareModalRoom(null);
        else if (settingsOpen) setSettingsOpen(false);
        else if (finaleOpen) setFinaleOpen(false);
        else if (studioOpen) setStudioOpen(false);
        else if (authOpen) setAuthOpen(false);
        else if (editingRoom) setEditingRoom(null);
        else if (viewingItem) handleCloseMemoryCard();
        else if (guestbookOpen) setGuestbookOpen(false);
        else if (vinylPanelOpen) setVinylPanelOpen(false);
        else if (capsuleOpen) setCapsuleOpen(false);
        else if (itemsDrawerOpen || moreMenuOpen || viewMenuOpen) {
          setItemsDrawerOpen(false);
          setMoreMenuOpen(false);
          setViewMenuOpen(false);
        } else if (isEditMode && (selectedItemId || selectedFurnitureId)) {
          setSelectedItemId(null);
          setSelectedFurnitureId(null);
        } else if (isEditMode) {
          flushPendingSaves();
          setIsEditMode(false);
          setSelectedItemId(null);
          setSelectedFurnitureId(null);
        } else if (cameraMode === 'first-person') {
          setCameraMode('global');
        } else if (view === 'lobby') {
          navigateTo('landing');
        }
        return;
      }

      if (inField || view !== 'room' || studioOpen || authOpen || editingRoom || viewingItem || finaleOpen || shareModalRoom) {
        return;
      }

      if (e.key === 'Tab' && !isEditMode) {
        e.preventDefault();
        setCameraMode((m) => (m === 'global' ? 'first-person' : 'global'));
      } else if (e.key.toLowerCase() === 'l' && !isEditMode) {
        setLampOn((v) => {
          const next = !v;
          notify(next ? '已打开书桌暖光台灯 💡' : '已关上书桌台灯');
          return next;
        });
      } else if (e.key.toLowerCase() === 'n' && !isEditMode) {
        toggleTimeOfDayRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    view,
    studioOpen,
    authOpen,
    editingRoom,
    viewingItem,
    finaleOpen,
    shareModalRoom,
    shareWelcomeOpen,
    guestGuideOpen,
    settingsOpen,
    confirmDialog,
    itemsDrawerOpen,
    moreMenuOpen,
    viewMenuOpen,
    vinylPanelOpen,
    guestbookOpen,
    selectedItemId,
    selectedFurnitureId,
    isEditMode,
    cameraMode,
    activeRoom.id,
    capsuleOpen,
    flushPendingSaves,
    navigateTo,
  ]);

  // === VINYL SOUNDTRACK ENGINE ===
  // Drives either the generative built-in track or the user's own song, depending on state.
  useEffect(() => {
    if (!synthRef.current) synthRef.current = new VinylSynthEngine();
    const synth = synthRef.current;
    const audio = audioRef.current;
    const isCustom = musicTrackId === CUSTOM_TRACK_ID && Boolean(customSong?.url);

    if (!vinylPlaying || view !== 'room') {
      synth.stop();
      if (audio) audio.pause();
      return;
    }

    if (isCustom && customSong) {
      synth.stop();
      let el = audioRef.current;
      if (!el) {
        el = new Audio();
        el.loop = true;
        el.volume = 0.55;
        el.preload = 'auto';
        audioRef.current = el;
      }
      if (el.src !== customSong.url) el.src = customSong.url;
      el.loop = true;
      el.volume = 0.55;
      el.play()
        .then(() => {
          if (import.meta.env.DEV) console.debug('[Lovory Vinyl] custom song playing:', customSong.name);
        })
        .catch(() => {
          notify('这首歌暂时播放不了，换一首试试？');
          setVinylPlaying(false);
        });
    } else {
      if (audioRef.current) audioRef.current.pause();
      const ok = synth.start(musicTrackId);
      if (!ok) {
        notify('唱片机这次没唱出来，再点一下试试');
        setVinylPlaying(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vinylPlaying, musicTrackId, customSong, view]);

  // Stop sound & release the temporary local song URL when leaving the app
  useEffect(() => {
    return () => {
      synthRef.current?.stop();
      audioRef.current?.pause();
      if (localSongUrlRef.current) {
        URL.revokeObjectURL(localSongUrlRef.current);
        localSongUrlRef.current = null;
      }
    };
  }, []);

  // Leaving the room / switching room stops the record
  useEffect(() => {
    if (view !== 'room') {
      setVinylPlaying(false);
      setVinylPanelOpen(false);
    }
    // Direct share link (?room=...) skips MeadowHomeScene, so dismiss the HTML boot splash immediately
    if (view === 'room') {
      (window as unknown as { __LOVORY_HIDE_BOOT__?: () => void }).__LOVORY_HIDE_BOOT__?.();
    }
  }, [view]);

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? '' : cur)), 3200);
  };

  const refreshCloudLists = useCallback(async (loggedInUser: AuthUser | null) => {
    try {
      const pub = await fetchPublicRooms();
      setPublicRooms(pub);
      if (loggedInUser) {
        const [mine, assets] = await Promise.all([fetchMyRooms(), fetchMyAssets()]);
        setMyRooms(mine);
        setMyAssets(assets);
        return { pub, mine, assets };
      }
      setMyRooms([]);
      setMyAssets([]);
      return { pub, mine: [] as RoomSummary[], assets: [] as UserAsset[] };
    } catch (err) {
      console.warn('[Lovory] Cloud fetch fallback:', err);
      return null;
    }
  }, []);

  const openRoomById = useCallback(
    async (roomId: string, switchToRoomView = true, shareToken?: string | null) => {
      flushPendingSaves();
      if (coverSyncTimerRef.current) {
        window.clearTimeout(coverSyncTimerRef.current);
        coverSyncTimerRef.current = null;
      }
      if (finaleTimerRef.current) {
        window.clearTimeout(finaleTimerRef.current);
        finaleTimerRef.current = null;
      }
      try {
        const full = await fetchRoomById(roomId, shareToken);
        readyRoomIdRef.current = null;
        setReadyRoomId(null);
        setActiveRoom(full);
        setActiveShareToken(shareToken || null);
        setSelectedItemId(null);
        setSelectedFurnitureId(null);
        setIsEditMode(false);
        setCameraMode('global');
        setLampOn(true);
        setVinylPlaying(false);
        setVinylPanelOpen(false);
        setGuestbookOpen(false);
        // Reset the record player for the newly opened room (prefer owner's uploaded song if present)
        setMusicTrackId(full.musicUrl ? CUSTOM_TRACK_ID : BUILTIN_TRACKS[0].id);
        setSongUploading(false);
        setCapsuleOpen(false);
        if (localSongUrlRef.current) {
          URL.revokeObjectURL(localSongUrlRef.current);
          localSongUrlRef.current = null;
        }
        setCustomSong(
          full.musicUrl
            ? {
                name: full.musicMeta?.title || '屋主选的歌',
                artist: full.musicMeta?.artist,
                coverUrl: full.musicMeta?.coverUrl,
                url: full.musicUrl,
                source: full.musicMeta?.source || 'upload',
                isLocal: false,
              }
            : null,
        );
        // Restore remembered day/night mood, or derive cleanly from room theme (bright rooms stay warm & legible at any hour!)
        const dayNightForRoom = loadTimeOfDayMap()[full.id];
        const roomThemeCfg = ROOM_THEMES[full.themeId] || ROOM_THEMES['cream-wood'];
        setTimeOfDay(dayNightForRoom || (roomThemeCfg.isDark ? 'night' : 'day'));
        setFairyMode('warm');
        setSleepMode(false);
        sleepPrevRef.current = null;
        setCollectedItemIds(new Set());
        setFinaleOpen(false);
        setFinaleTriggered(false);
        setFinaleCompletion(null);
        setDwellReceipt(null);
        dwellSecondsRef.current.clear();
        cardOpenAtRef.current = null;
        setExploreTipOpen(false);
        // Show the unified visitor welcome modal once per room per session for ANY visitor room entry
        // (from World lobby, Guest/New-User Quick-Start「查看案例」, or Share link)
        const welcomeKey = `${full.id}:${full.viaShareLink ? 'share' : 'visit'}`;
        const shouldShowRoomWelcome =
          switchToRoomView &&
          !full.isOwner &&
          full.items.length > 0 &&
          !seenShareWelcomeRef.current.has(welcomeKey);
        if (shouldShowRoomWelcome) {
          seenShareWelcomeRef.current.add(welcomeKey);
          setShareWelcomeOpen(true);
        } else {
          setShareWelcomeOpen(false);
        }
        if (switchToRoomView) {
          setView('room');
          const url = new URL(window.location.href);
          url.searchParams.set('room', full.id);
          if (shareToken) url.searchParams.set('share', shareToken);
          else url.searchParams.delete('share');
          window.history.replaceState({}, '', url.toString());
        }
        return true;
      } catch (err) {
        notify((err as Error).message || '打开房间失败');
        return false;
      }
    },
    [flushPendingSaves],
  );

  // Initial hydration
  useEffect(() => {
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const urlRoomId = params.get('room');
      const urlShareToken = params.get('share');

      let currentUser: AuthUser | null = null;
      try {
        currentUser = await fetchMe();
        setUser(currentUser);
      } catch {
        // offline fallback
      }

      if (urlRoomId) {
        const [opened] = await Promise.all([
          openRoomById(urlRoomId, true, urlShareToken),
          refreshCloudLists(currentUser),
        ]);
        setResolvingUrlRoom(false);
        if (!opened) {
          navigateTo('landing');
        }
        return;
      }

      const lists = await refreshCloudLists(currentUser);
      if (lists?.pub[0]) {
        // Load first showcase room silently so Play Showcase opens the latest live room immediately
        await openRoomById(lists.pub[0].id, false);
      }
    })();
  }, [openRoomById, refreshCloudLists, navigateTo]);

  // Keep the guestbook badge count in sync whenever a room is opened or switched.
  // Wait until the real room (not the placeholder) is ready so we never query a draft id.
  useEffect(() => {
    if (view !== 'room' || readyRoomId !== activeRoom.id) return;
    let alive = true;
    fetchRoomMessages(activeRoom.id, activeShareToken)
      .then((res) => {
        if (alive) setGuestbookCount(res.count ?? 0);
      })
      .catch(() => {
        // Guestbook is an enhancement; never block the room on it.
      });
    return () => {
      alive = false;
    };
  }, [view, activeRoom.id, activeShareToken, readyRoomId]);

  const theme = ROOM_THEMES[activeRoom.themeId] || ROOM_THEMES['cream-wood'];
  const canEdit = Boolean(activeRoom.isOwner);
  const currentFurniture = activeRoom.furniture || DEFAULT_ROOM_FURNITURE;

  const selectedItem = useMemo(
    () => activeRoom.items.find((i) => i.id === selectedItemId) || null,
    [activeRoom.items, selectedItemId],
  );

  const selectedFurniture = useMemo(
    () => currentFurniture.find((f) => f.id === selectedFurnitureId) || null,
    [currentFurniture, selectedFurnitureId],
  );

  // === FEATURED REAL CASE ROOM (爱物屋主5133 · 《堃之屋》) ===
  const handleOpenFeaturedCase = () => {
    const FEATURED_ROOM_ID = 'room-6c9c3fb2';
    const featured =
      publicRooms.find((r) => r.id === FEATURED_ROOM_ID) ||
      [...publicRooms].sort((a, b) => (b.itemCount || 0) - (a.itemCount || 0))[0];
    if (featured) {
      void openRoomById(featured.id, true);
    } else {
      void openRoomById(FEATURED_ROOM_ID, true);
    }
  };

  // === AUTH ===
  const handleAuthenticated = async (authedUser: AuthUser, isNewUser?: boolean) => {
    setUser(authedUser);
    await refreshCloudLists(authedUser);
    if (isNewUser || authedUser.isGuest) {
      setGuestGuideOpen(true);
    } else {
      navigateTo('house');
      notify(`欢迎回家，${authedUser.nickname}！你的专属房子已备好`);
    }
  };

  const handleQuickGuestEnter = async () => {
    if (user) {
      navigateTo('house');
      return;
    }
    setGuestEntering(true);
    try {
      const { user: guestUser } = await loginAsGuest();
      setUser(guestUser);
      await refreshCloudLists(guestUser);
      setGuestGuideOpen(true);
    } catch (err) {
      notify((err as Error).message || '游客体验通道暂不可用');
    } finally {
      setGuestEntering(false);
    }
  };

  const handleLogout = async () => {
    setAuthToken(null);
    setUser(null);
    setMyRooms([]);
    setMyAssets([]);
    setIsEditMode(false);
    setSelectedItemId(null);
    setSelectedFurnitureId(null);
    seenShareWelcomeRef.current.clear();
    const lists = await refreshCloudLists(null);
    if (lists?.pub[0]) {
      await openRoomById(lists.pub[0].id, false);
    }
    navigateTo('landing');
    notify('已退出登录');
  };

  // === ROOMS & LIKES ===
  const handleLikeRoom = async (roomId: string) => {
    if (likedIds.has(roomId)) {
      notify('你已经给这间小屋点过赞啦 ❤️');
      return;
    }
    try {
      const tokenForRoom = roomId === activeRoom.id ? activeShareToken : null;
      const { likesCount } = await likeRoom(roomId, tokenForRoom);
      setLikedIds((prev) => {
        const next = new Set(prev);
        next.add(roomId);
        try {
          localStorage.setItem(LIKED_ROOMS_KEY, JSON.stringify([...next]));
        } catch {
          // ignore storage errors
        }
        return next;
      });
      setPublicRooms((prev) =>
        prev.map((r) => (r.id === roomId ? { ...r, likesCount } : r)),
      );
      setActiveRoom((cur) => (cur.id === roomId ? { ...cur, likesCount } : cur));
      notify('已点赞 ❤️');
    } catch {
      notify('点赞失败，请稍后再试');
    }
  };

  const handleUpdateNickname = async (nickname: string) => {
    const updatedUser = await updateMyNickname(nickname);
    setUser(updatedUser);
    setActiveRoom((cur) =>
      cur.isOwner ? { ...cur, ownerNickname: updatedUser.nickname } : cur,
    );
    await refreshCloudLists(updatedUser);
    notify(`屋主昵称已更新为「${updatedUser.nickname}」`);
  };

  const handleSaveRoomMeta = async (
    roomId: string,
    patch: {
      name: string;
      subtitle: string;
      loveTarget: LoveTarget;
      isPublic: boolean;
      doorplateStyle: DoorplateStyle;
      closingNote: string;
    },
  ) => {
    const updated = await updateRoom(roomId, patch);
    if (activeRoom.id === roomId) {
      setActiveRoom(updated);
      if (view === 'room') {
        scheduleAutoCoverSync(roomId, 900);
      }
    }
    await refreshCloudLists(user);
    notify(`房间「${updated.name}」与门牌设置已保存`);
  };

  // === KEEPSAKE COLLECTION & REAL DWELL-TIME RECEIPT (Visitors only — owners don't "discover" their own room!) ===
  const handleOpenMemoryCard = (item: RoomItem) => {
    if (canEdit) {
      setViewingItemIsNew(false);
      setViewingItem(item);
      cardOpenAtRef.current = null;
      return;
    }
    const isNew = !collectedItemIds.has(item.id);
    setViewingItemIsNew(isNew);
    setViewingItem(item);
    cardOpenAtRef.current = { id: item.id, title: item.title, openedAt: Date.now() };
    if (isNew) {
      setCollectedItemIds((prev) => {
        if (prev.has(item.id)) return prev;
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });
    }
  };

  const handleCloseMemoryCard = () => {
    if (canEdit) {
      cardOpenAtRef.current = null;
      setViewingItem(null);
      return;
    }
    const closedItemId = viewingItem?.id || cardOpenAtRef.current?.id || null;
    // Accumulate authentic viewing dwell time on this keepsake card
    if (cardOpenAtRef.current) {
      const { id, title, openedAt } = cardOpenAtRef.current;
      const elapsedSec = Math.max(1, Math.round((Date.now() - openedAt) / 1000));
      const prev = dwellSecondsRef.current.get(id);
      dwellSecondsRef.current.set(id, {
        title,
        seconds: (prev?.seconds || 0) + elapsedSec,
      });
      cardOpenAtRef.current = null;
    }

    setViewingItem(null);

    // Stage-2 discovery feedback: launch starlight from card edges onto the found 3D keepsake!
    if (closedItemId && !isEditMode && !isEditModeRef.current) {
      const at = performance.now();
      setCelebratingItem({ id: closedItemId, at });
      window.setTimeout(() => {
        setCelebratingItem((cur) => (cur && cur.at === at ? null : cur));
      }, 1450);
    }

    // Check if ALL user-uploaded keepsakes in this room are now lit! (Never counts preset furniture)
    const totalKeepsakes = activeRoom.items.length;
    if (totalKeepsakes > 0 && !finaleTriggered && !isEditMode && !isEditModeRef.current) {
      const litCount = activeRoom.items.filter((it) => collectedItemIds.has(it.id)).length;
      if (litCount >= totalKeepsakes) {
        let best: DwellReceipt | null = null;
        dwellSecondsRef.current.forEach((v) => {
          if (!best || v.seconds > best.seconds) {
            best = { itemTitle: v.title, seconds: v.seconds };
          }
        });
        setDwellReceipt(best);
        setFinaleTriggered(true);
        const targetRoomId = activeRoom.id;
        if (finaleTimerRef.current) window.clearTimeout(finaleTimerRef.current);
        finaleTimerRef.current = window.setTimeout(() => {
          finaleTimerRef.current = null;
          if (activeRoomIdRef.current === targetRoomId && !isEditModeRef.current) {
            setFinaleOpen(true);
          }
        }, 420);
      }
    }
  };

  const handleReExploreRoom = () => {
    setFinaleOpen(false);
    setFinaleTriggered(false);
    setCollectedItemIds(new Set());
    dwellSecondsRef.current.clear();
    notify('记忆光格已重置，再慢慢逛一遍这间小屋吧');
  };

  // === VINYL RECORD PLAYER & DAY/NIGHT ===
  const handleToggleTimeOfDay = () => {
    const next: TimeOfDay = timeOfDay === 'night' ? 'day' : 'night';
    if (sleepMode) {
      // Waking up via window / N key exits good-night mode and restores the earlier lamp
      setSleepMode(false);
      const snap = sleepPrevRef.current;
      sleepPrevRef.current = null;
      if (snap) setLampOn(snap.lampOn);
    }
    setTimeOfDay(next);
    saveTimeOfDayFor(activeRoom.id, next);
    notify(
      next === 'night'
        ? '入夜了，窗外的星子亮起来，台灯更暖了 ✦'
        : '天亮了，阳光又爬回书桌上了 ☀️',
    );
  };
  toggleTimeOfDayRef.current = handleToggleTimeOfDay;

  const handleFurnitureInteract = (type: FurnitureInteractionType) => {
    if (type === 'lamp') {
      setLampOn((prev) => {
        const next = !prev;
        notify(next ? '已点亮书桌暖光台灯 💡' : '已轻按关上台灯');
        return next;
      });
    } else if (type === 'vinyl') {
      // Clicking the vinyl cabinet opens the record player panel and drops the needle
      setVinylPanelOpen(true);
      setVinylPlaying((prev) => {
        const next = !prev;
        notify(next ? '唱针落下，黑胶唱片缓缓转起来了 🎵' : '已暂停黑胶唱片');
        return next;
      });
    } else if (type === 'bowl') {
      notify('清澈的水面泛起温柔的涟漪 💧');
    } else if (type === 'window') {
      handleToggleTimeOfDay();
    } else if (type === 'petbed') {
      playPetWhimper();
      notify('小窝里还留着一点温度，好像它刚打了个盹 🐾');
    } else if (type === 'fairy') {
      const order: FairyMode[] = ['warm', 'breathe', 'off'];
      const next = order[(order.indexOf(fairyMode) + 1) % order.length];
      setFairyMode(next);
      notify(
        next === 'breathe'
          ? '串灯换成了呼吸模式，一明一暗像在眨眼 ✨'
          : next === 'off'
            ? '串灯熄灭了，只留窗外的一点月色'
            : '串灯重新亮起暖光了 ✨',
      );
    } else if (type === 'sleep') {
      if (!sleepMode) {
        sleepPrevRef.current = { timeOfDay, lampOn };
        setTimeOfDay('night');
        setLampOn(false);
        setSleepMode(true);
        notify('晚安模式：灯暗下来，只留窗外的月光与星星 🌙');
      } else {
        const snap = sleepPrevRef.current;
        sleepPrevRef.current = null;
        setSleepMode(false);
        if (snap) {
          setTimeOfDay(snap.timeOfDay);
          setLampOn(snap.lampOn);
        } else {
          setLampOn(true);
        }
        notify('早安，小屋的灯又亮起来了 ☀️');
      }
    }
  };

  const handleToggleVinylPlay = () => {
    setVinylPlaying((prev) => {
      const next = !prev;
      notify(next ? '唱针落下，唱片缓缓转起来了 🎵' : '已暂停黑胶唱片');
      return next;
    });
  };

  const handleSelectTrack = (id: string) => {
    if (!canEdit) return;
    if (id === CUSTOM_TRACK_ID && !customSong) return;
    setMusicTrackId(id);
    setVinylPlaying(true);
    if (id === CUSTOM_TRACK_ID && customSong) {
      notify(`正在播放：${customSong.name} 🎵`);
    } else {
      const t = getBuiltinTrack(id);
      if (t) notify(`唱片换到了「${t.title}」${t.emoji}`);
    }
  };

  const stepTrack = (dir: 1 | -1) => {
    if (!canEdit) return;
    const list = [...BUILTIN_TRACKS.map((t) => t.id), ...(customSong ? [CUSTOM_TRACK_ID] : [])];
    const idx = list.indexOf(musicTrackId);
    const nextId = list[(idx + dir + list.length) % list.length];
    handleSelectTrack(nextId);
  };

  const handlePickCustomSong = async (file: File) => {
    if (!canEdit) return;
    const mime = resolveSongMime(file);
    if (!mime) {
      notify('这个格式放不了，换 mp3 / m4a / wav / ogg 试试');
      return;
    }
    if (file.size > MAX_SONG_BYTES) {
      notify('这首歌超过 10MB 了，压缩一下再选吧');
      return;
    }
    if (localSongUrlRef.current) {
      URL.revokeObjectURL(localSongUrlRef.current);
      localSongUrlRef.current = null;
    }
    const localUrl = URL.createObjectURL(file);
    localSongUrlRef.current = localUrl;
    const displayName = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || '我的歌';
    // 立刻在本机播放，先听到自己的歌
    setCustomSong({ name: displayName, url: localUrl, source: 'upload', isLocal: true });
    setMusicTrackId(CUSTOM_TRACK_ID);
    setVinylPlaying(true);

    if (!canEdit) {
      notify('已换上你的歌，只在这台设备上播放 🎵');
      return;
    }
    // 屋主：上传到云端并记在房间上，来参观的人都能听到
    setSongUploading(true);
    const roomIdAtPick = activeRoom.id;
    try {
      const blob = new Blob([file], { type: mime });
      const { objectKey } = await uploadBlobToOss(blob, 'song');
      const updated = await updateRoom(roomIdAtPick, {
        musicKey: objectKey,
        musicMeta: { source: 'upload', title: displayName },
      });
      setActiveRoom((cur) =>
        cur.id === roomIdAtPick
          ? {
              ...cur,
              musicKey: updated.musicKey,
              musicUrl: updated.musicUrl,
              musicMeta: updated.musicMeta,
            }
          : cur,
      );
      setCustomSong((cur) =>
        cur && cur.url === localUrl ? { ...cur, isLocal: false } : cur,
      );
      notify('这首歌已经存进云端，来参观的人都能听到 🎵');
    } catch (err) {
      console.warn('[Lovory Vinyl] song upload skipped:', err);
      notify('网络不太好，歌暂时没存上云端；这台设备上先放着听');
    } finally {
      setSongUploading(false);
    }
  };

  const handleSelectOnlineSong = async (track: OnlineMusicTrack) => {
    if (!canEdit) return;
    if (localSongUrlRef.current) {
      URL.revokeObjectURL(localSongUrlRef.current);
      localSongUrlRef.current = null;
    }
    setCustomSong({
      name: track.title,
      artist: track.artist,
      coverUrl: track.coverUrl || undefined,
      url: track.previewUrl,
      source: 'online',
      isLocal: !canEdit,
    });
    setMusicTrackId(CUSTOM_TRACK_ID);
    setVinylPlaying(true);

    if (!canEdit) {
      notify(`正在试听「${track.title}」（仅在当前设备播放）🎵`);
      return;
    }

    const roomIdAtPick = activeRoom.id;
    setSongUploading(true);
    try {
      const updated = await updateRoom(roomIdAtPick, {
        musicKey: '',
        musicMeta: {
          source: 'online',
          title: track.title,
          artist: track.artist,
          coverUrl: track.coverUrl || undefined,
          previewUrl: track.previewUrl,
        },
      });
      setActiveRoom((cur) =>
        cur.id === roomIdAtPick
          ? {
              ...cur,
              musicKey: updated.musicKey,
              musicUrl: updated.musicUrl,
              musicMeta: updated.musicMeta,
            }
          : cur,
      );
      setCustomSong((cur) =>
        cur && cur.url === track.previewUrl ? { ...cur, isLocal: false } : cur,
      );
      notify(`已将「${track.title}」设为房间唱片，访客进屋也能听到 🎵`);
    } catch (err) {
      console.warn('[Lovory Vinyl] online song save skipped:', err);
      notify(`正在试听「${track.title}」，保存云端失败请稍后重试`);
    } finally {
      setSongUploading(false);
    }
  };

  const handleRemoveCustomSong = async () => {
    if (!canEdit || songUploading) return;
    const wasActive = musicTrackId === CUSTOM_TRACK_ID;
    if (canEdit && (activeRoom.musicKey || activeRoom.musicMeta)) {
      try {
        const updated = await updateRoom(activeRoom.id, { musicKey: '', musicMeta: null });
        setActiveRoom((cur) =>
          cur.id === updated.id
            ? { ...cur, musicKey: undefined, musicUrl: undefined, musicMeta: undefined }
            : cur,
        );
      } catch {
        notify('歌没删掉，等会儿再试试');
        return;
      }
    }
    if (localSongUrlRef.current) {
      URL.revokeObjectURL(localSongUrlRef.current);
      localSongUrlRef.current = null;
    }
    setCustomSong(null);
    if (wasActive) {
      setMusicTrackId(BUILTIN_TRACKS[0].id);
      notify('换回唱片机自带的曲子了 🎵');
    }
  };

  const handleSnapshotPostcard = () => {
    const generated = generateRoomPostcard(activeRoom);
    if (generated) {
      setPreviewPostcard({ ...generated, title: `3D 纪念明信片 · ${activeRoom.name}` });
    } else {
      notify('场景还在加载中，请稍候再试');
    }
  };

  // Silently captures the live 3D room WebGL view (640x400 WebP ~30KB) and syncs it to OSS as real room cover
  // Strictly gated behind readyRoomIdRef so we NEVER capture before room shell + furniture + keepsakes finish rendering!
  const syncRoomCoverNow = useCallback(
    async (roomId: string) => {
      if (coverUploadingRef.current) return;
      if (activeRoomIdRef.current !== roomId) return;
      if (readyRoomIdRef.current !== roomId) return;
      coverUploadingRef.current = true;
      try {
        const blob = await captureRoomCoverBlob();
        if (!blob || activeRoomIdRef.current !== roomId || readyRoomIdRef.current !== roomId) return;
        const { objectKey } = await uploadBlobToOss(blob, 'cover');
        if (activeRoomIdRef.current !== roomId) return;
        const updated = await updateRoom(roomId, { coverKey: objectKey });
        refreshedCoversRef.current.add(roomId);
        setActiveRoom((cur) => (cur.id === roomId ? { ...cur, coverKey: updated.coverKey, coverUrl: updated.coverUrl } : cur));
        setMyRooms((prev) =>
          prev.map((r) => (r.id === roomId ? { ...r, coverUrl: updated.coverUrl } : r)),
        );
        setPublicRooms((prev) =>
          prev.map((r) => (r.id === roomId ? { ...r, coverUrl: updated.coverUrl } : r)),
        );
      } catch (err) {
        console.warn('[Lovory] Background cover capture skipped:', err);
      } finally {
        coverUploadingRef.current = false;
      }
    },
    [],
  );

  const scheduleAutoCoverSync = useCallback(
    (roomId: string, delayMs = 950) => {
      if (coverSyncTimerRef.current) window.clearTimeout(coverSyncTimerRef.current);
      coverSyncTimerRef.current = window.setTimeout(() => {
        void syncRoomCoverNow(roomId);
      }, delayMs);
    },
    [syncRoomCoverNow],
  );

  // Auto-capture real 3D cover from canonical 45° camera ONLY after room shell + furniture + keepsakes have rendered.
  // Also refreshes once per session on owner visit so any previously crooked cover heals automatically.
  useEffect(() => {
    if (view !== 'room' || !canEdit || isEditMode) return;
    if (readyRoomId !== activeRoom.id) return;
    if (activeRoom.coverUrl && refreshedCoversRef.current.has(activeRoom.id)) return;
    const t = window.setTimeout(() => {
      void syncRoomCoverNow(activeRoom.id);
    }, 350);
    return () => window.clearTimeout(t);
  }, [view, canEdit, isEditMode, readyRoomId, activeRoom.id, activeRoom.coverUrl, syncRoomCoverNow]);

  const handleCreateRoom = async (payload: Parameters<typeof createRoom>[0]) => {
    const created = await createRoom(payload);
    readyRoomIdRef.current = null;
    setReadyRoomId(null);
    setActiveRoom(created);
    setSelectedItemId(null);
    setSelectedFurnitureId(null);
    setIsEditMode(payload.layoutTemplate === 'empty');
    if (payload.layoutTemplate === 'empty') {
      setEditTab('furniture');
    }
    setView('room');
    const url = new URL(window.location.href);
    url.searchParams.set('room', created.id);
    window.history.replaceState({}, '', url.toString());
    await refreshCloudLists(user);
    notify(
      payload.layoutTemplate === 'empty'
        ? `空白房间「${created.name}」已建好，先挑几件喜欢的家具放进来吧！`
        : `新房间「${created.name}」已建好，随时可点底部「布置房间」挪家具或贴爱物！`,
    );
  };

  const handleTogglePublic = async (room: RoomSummary) => {
    try {
      const updated = await updateRoom(room.id, { isPublic: !room.isPublic });
      if (activeRoom.id === room.id) setActiveRoom(updated);
      await refreshCloudLists(user);
      notify(updated.isPublic ? '已公开至「世界」' : '已设为私密房间');
    } catch (err) {
      notify((err as Error).message || '切换公开状态失败，请稍后重试');
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    try {
      await deleteRoom(roomId);
      const lists = await refreshCloudLists(user);
      if (activeRoomIdRef.current === roomId) {
        const fallbackId = lists?.mine[0]?.id || lists?.pub[0]?.id;
        if (fallbackId) {
          await openRoomById(fallbackId, false);
        }
      }
      notify('房间已删除');
    } catch (err) {
      notify((err as Error).message || '删除房间失败，请稍后重试');
      throw err;
    }
  };

  const handleThemeChange = async (themeId: RoomThemeId) => {
    if (!canEdit) return;
    const targetRoomId = activeRoom.id;
    setActiveRoom((r) => ({ ...r, themeId }));
    setMyRooms((prev) => prev.map((r) => (r.id === targetRoomId ? { ...r, themeId } : r)));
    setPublicRooms((prev) => prev.map((r) => (r.id === targetRoomId ? { ...r, themeId } : r)));
    if (canEdit) {
      try {
        await updateRoom(targetRoomId, { themeId });
        scheduleAutoCoverSync(targetRoomId, 900);
      } catch {
        notify('切换房间画风失败，请稍后重试');
      }
    }
  };

  // === MODULAR FURNITURE PERSISTENCE ===
  const commitFurnitureChange = (nextList: FurnitureInstance[]) => {
    const targetRoomId = activeRoom.id;
    setActiveRoom((prev) => ({ ...prev, furniture: nextList }));
    if (!canEdit) return;
    pendingFurnitureSaveRef.current = { roomId: targetRoomId, list: nextList };
    if (furnSaveTimerRef.current) window.clearTimeout(furnSaveTimerRef.current);
    furnSaveTimerRef.current = window.setTimeout(() => {
      furnSaveTimerRef.current = null;
      const pending = pendingFurnitureSaveRef.current;
      pendingFurnitureSaveRef.current = null;
      if (!pending) return;
      void updateRoom(pending.roomId, { furniture: pending.list }).catch((err) =>
        console.warn('[Lovory] Furniture save failed:', err),
      );
    }, 320);
  };

  const handleAddFurniture = (catalogId: string) => {
    const cat = FURNITURE_BY_ID[catalogId];
    if (!cat) return;
    const jitter = (Math.random() - 0.5) * 0.45;
    const pos: [number, number, number] =
      cat.category === 'wall'
        ? [...cat.defaultPosition]
        : [
            Math.max(-1.8, Math.min(1.8, jitter)),
            0,
            Math.max(-1.6, Math.min(1.6, jitter)),
          ];
    const newInst: FurnitureInstance = {
      id: `f-${Date.now().toString(36)}`,
      catalogId,
      position: pos,
      rotation: cat.defaultRotation,
      scale: 1,
    };
    commitFurnitureChange([...currentFurniture, newInst]);
    setSelectedItemId(null);
    setSelectedFurnitureId(newInst.id);
    notify(`已添置 ${cat.emoji} ${cat.name}`);
  };

  const handleUpdateFurniture = (id: string, patch: Partial<FurnitureInstance>) => {
    const nextList = currentFurniture.map((f) => (f.id === id ? { ...f, ...patch } : f));
    commitFurnitureChange(nextList);
  };

  const handleRemoveFurniture = (id: string) => {
    commitFurnitureChange(currentFurniture.filter((f) => f.id !== id));
    if (selectedFurnitureId === id) setSelectedFurnitureId(null);
  };

  const handleApplyTemplate = (template: RoomLayoutTemplate) => {
    const next = template.build();
    commitFurnitureChange(next);
    setSelectedFurnitureId(null);
    notify(
      template.id === 'empty'
        ? '已清空房间家具，可以从零自由摆放了'
        : `已应用「${template.name}」家具模板`,
    );
  };

  // === STICKERS & LIGHTWEIGHT CROSS-ROOM REUSE ===
  // Automatically keeps newly added / dragged wall stickers cleanly on top of older ones (zero Z-fighting, zero manual layer UI)
  const getAutoWallLayerZ = (
    items: RoomItem[],
    wallZone: 'back-wall' | 'left-wall',
    itemId?: string,
  ): number => {
    let maxOther = 0;
    let selfZ = 0;
    for (const it of items) {
      if (it.zone !== wallZone) continue;
      const z = Number.isFinite(it.position?.[2]) ? it.position[2] : 0;
      if (itemId && it.id === itemId) {
        selfZ = z;
      } else if (z > maxOther) {
        maxOther = z;
      }
    }
    if (itemId && selfZ > maxOther) return selfZ;
    return maxOther + 1;
  };

  const handleItemCreated = (item: RoomItem) => {
    const isWall = item.zone === 'back-wall' || item.zone === 'left-wall';
    const topZ = isWall
      ? getAutoWallLayerZ(activeRoom.items, item.zone as 'back-wall' | 'left-wall', item.id)
      : item.position[2];
    const layeredItem: RoomItem = isWall
      ? { ...item, position: [item.position[0], item.position[1], topZ] }
      : item;
    setActiveRoom((prev) => ({ ...prev, items: [...prev.items, layeredItem] }));
    if (isWall && canEdit && topZ !== item.position[2]) {
      void updateRoomItem(activeRoom.id, item.id, { position: layeredItem.position }).catch(() => {});
    }
    setFinaleTriggered(false);
    setCameraMode('global');
    setSelectedFurnitureId(null);
    setSelectedItemId(item.id);
    setEditTab('stickers');
    setIsEditMode(true);
    void refreshCloudLists(user);
    notify('已放入房间！按住物体上方的「按住拖动」按钮即可自由移动');
  };

  const handleReuseAsset = async (asset: UserAsset) => {
    if (!canEdit) return;
    try {
      const hasDesk = currentFurniture.some((f) => f.catalogId === 'furn_desk');
      const zone: SurfaceZone =
        asset.stickerStyle === 'polaroid' ? 'back-wall' : hasDesk ? 'desk' : 'floor';
      const jitter = (Math.random() - 0.5) * 0.4;
      const wallZ = zone === 'back-wall' ? getAutoWallLayerZ(activeRoom.items, 'back-wall') : 0;
      const created = await createRoomItem(activeRoom.id, {
        title: asset.title,
        loveTarget: activeRoom.loveTarget,
        date: '',
        story: '',
        imageKey: asset.imageKey,
        aspectRatio: asset.aspectRatio,
        stickerStyle: asset.stickerStyle,
        zone,
        position: zone === 'back-wall' ? [-0.9 + jitter, 1.95, wallZ] : [jitter, 0, jitter],
        scale: 0.85,
        rotation: zone === 'back-wall' ? 0 : 0.2,
      });
      setActiveRoom((prev) => ({ ...prev, items: [...prev.items, created] }));
      setFinaleTriggered(false);
      setSelectedFurnitureId(null);
      setSelectedItemId(created.id);
      void refreshCloudLists(user);
      notify(`已将「${asset.title}」放入房间，按住上方「按住拖动」即可自由移动`);
    } catch (err) {
      notify((err as Error).message || '放入失败');
    }
  };

  const getAutoBedLayerY = (items: RoomItem[], itemId?: string): number => {
    let maxOther = 0;
    let selfY = 0;
    for (const it of items) {
      if (it.zone !== 'bed') continue;
      const y = Number.isFinite(it.position?.[1]) ? it.position[1] : 0;
      if (itemId && it.id === itemId) {
        selfY = y;
      } else if (y > maxOther) {
        maxOther = y;
      }
    }
    if (itemId && selfY > maxOther) return selfY;
    return maxOther + 1;
  };

  const handleTransformSticker = (id: string, patch: Partial<RoomItem>) => {
    const targetRoomId = activeRoom.id;
    let normalizedPatch: Partial<RoomItem> = patch;
    let serverPatch: Partial<Omit<RoomItem, 'tilt'>> & { tilt?: number | null } = patch;
    const currentItem = activeRoom.items.find((it) => it.id === id);
    if (currentItem) {
      const zoneChanged = patch.zone !== undefined && patch.zone !== currentItem.zone;
      const nextZone = patch.zone ?? currentItem.zone;
      if (zoneChanged) {
        // Switching to a different surface resets tilt & elevation to that surface's natural default
        // (e.g. bed -> flat 90°, desk/coffee-table/floor -> upright 0°); dragging within the same zone preserves custom tilt & elevation!
        normalizedPatch = { ...normalizedPatch, elevation: 0, tilt: undefined };
        serverPatch = { ...serverPatch, elevation: 0, tilt: null };
      }
      if (
        (nextZone === 'back-wall' || nextZone === 'left-wall') &&
        (patch.zone !== undefined || patch.position !== undefined)
      ) {
        const basePos = normalizedPatch.position ?? currentItem.position;
        const autoZ = getAutoWallLayerZ(activeRoom.items, nextZone, id);
        if (basePos[2] !== autoZ) {
          const nextPos: [number, number, number] = [basePos[0], basePos[1], autoZ];
          normalizedPatch = { ...normalizedPatch, position: nextPos };
          serverPatch = { ...serverPatch, position: nextPos };
        }
      } else if (
        nextZone === 'bed' &&
        (patch.zone !== undefined || patch.position !== undefined)
      ) {
        const basePos = normalizedPatch.position ?? currentItem.position;
        const autoY = getAutoBedLayerY(activeRoom.items, id);
        if (basePos[1] !== autoY) {
          const nextPos: [number, number, number] = [basePos[0], autoY, basePos[2]];
          normalizedPatch = { ...normalizedPatch, position: nextPos };
          serverPatch = { ...serverPatch, position: nextPos };
        }
      }
    }
    setActiveRoom((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...normalizedPatch } : it)),
    }));
    if (!canEdit) return;

    const existing = pendingItemPatchesRef.current.get(id);
    pendingItemPatchesRef.current.set(id, {
      roomId: targetRoomId,
      patch:
        existing && existing.roomId === targetRoomId
          ? { ...existing.patch, ...serverPatch }
          : { ...serverPatch },
    });

    const prevTimer = itemSaveTimersRef.current.get(id);
    if (prevTimer) window.clearTimeout(prevTimer);
    const nextTimer = window.setTimeout(() => {
      itemSaveTimersRef.current.delete(id);
      const entry = pendingItemPatchesRef.current.get(id);
      if (!entry) return;
      pendingItemPatchesRef.current.delete(id);
      void updateRoomItem(entry.roomId, id, entry.patch).catch((err) =>
        console.warn('[Lovory] Sticker save failed:', err),
      );
    }, 260);
    itemSaveTimersRef.current.set(id, nextTimer);
  };

  const handleUpdateItemImmediate = async (id: string, patch: Partial<RoomItem>) => {
    setActiveRoom((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
    setViewingItem((cur) => (cur && cur.id === id ? { ...cur, ...patch } : cur));
    if (canEdit) {
      try {
        const updated = await updateRoomItem(activeRoom.id, id, patch);
        setActiveRoom((prev) => ({
          ...prev,
          items: prev.items.map((it) => (it.id === id ? updated : it)),
        }));
        setViewingItem((cur) => (cur && cur.id === id ? updated : cur));
      } catch (err) {
        notify((err as Error).message || '保存失败');
      }
    }
  };

  const handleDeleteItem = async (id: string) => {
    setActiveRoom((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== id),
    }));
    if (selectedItemId === id) setSelectedItemId(null);
    if (canEdit) {
      try {
        await deleteRoomItem(activeRoom.id, id);
        void refreshCloudLists(user);
      } catch (err) {
        notify((err as Error).message || '移出失败');
      }
    }
  };

  const handleSurfacePlace = (zone: SurfaceZone, localPos: [number, number, number]) => {
    if (!isEditMode || !canEdit || !selectedItem) return;
    handleTransformSticker(selectedItem.id, { zone, position: localPos });
  };

  const handleOpenStickerStudio = () => {
    if (!user) {
      setAuthOpen(true);
      notify('先登录或一键游客体验，就能把实拍贴纸永久珍藏进你的云端房子！');
      return;
    }
    if (!canEdit) {
      navigateTo('house');
      notify('请选择或创建一间自己的房间来装扮吧！');
      return;
    }
    setStudioOpen(true);
  };

  const handleShareActive = () => {
    setItemsDrawerOpen(false);
    setMoreMenuOpen(false);
    setShareModalRoom({
      id: activeRoom.id,
      name: activeRoom.name,
      subtitle: activeRoom.subtitle,
      loveTarget: activeRoom.loveTarget,
      ownerNickname: activeRoom.ownerNickname,
      isOwner: activeRoom.isOwner,
      isPublic: activeRoom.isPublic,
      shareEnabled: activeRoom.shareEnabled,
      shareToken: activeRoom.shareToken || activeShareToken || undefined,
      rewardText: activeRoom.rewardText,
      completionsCount: activeRoom.completionsCount,
      coverUrl: activeRoom.coverUrl,
      itemCount: activeRoom.items.length,
    });
  };

  const handleShareFromMyHouse = (room: RoomSummary) => {
    setShareModalRoom({
      id: room.id,
      name: room.name,
      subtitle: room.subtitle,
      loveTarget: room.loveTarget,
      ownerNickname: room.ownerNickname,
      isOwner: room.isOwner,
      isPublic: room.isPublic,
      shareEnabled: room.shareEnabled,
      shareToken: room.shareToken,
      rewardText: room.rewardText,
      completionsCount: room.completionsCount,
      coverUrl: room.coverUrl,
      itemCount: room.itemCount,
    });
  };

  const handleUpdateShareConfig = async (
    roomId: string,
    patch: { rewardText?: string; shareEnabled?: boolean; isPublic?: boolean },
  ) => {
    try {
      const updated = await updateRoom(roomId, patch);
      setActiveRoom((cur) => (cur.id === roomId ? updated : cur));
      setMyRooms((prev) =>
        prev.map((r) =>
          r.id === roomId
            ? {
                ...r,
                isPublic: updated.isPublic,
                rewardText: updated.rewardText,
                shareEnabled: updated.shareEnabled,
                shareToken: updated.shareToken,
              }
            : r,
        ),
      );
      setPublicRooms((prev) =>
        prev.map((r) =>
          r.id === roomId
            ? {
                ...r,
                rewardText: updated.rewardText,
                shareEnabled: updated.shareEnabled,
              }
            : r,
        ),
      );
      setShareModalRoom((cur) =>
        cur && cur.id === roomId
          ? {
              ...cur,
              isPublic: updated.isPublic,
              rewardText: updated.rewardText,
              shareEnabled: updated.shareEnabled,
              shareToken: updated.shareToken,
              completionsCount: updated.completionsCount,
            }
          : cur,
      );
    } catch (err) {
      notify((err as Error).message || '保存分享设置失败');
      throw err;
    }
  };

  const isRoomDark = theme.isDark || timeOfDay === 'night';
  const hudGlass = isRoomDark
    ? 'bg-[#1C1829]/80 text-[#F7EFE7] border-white/15'
    : 'bg-[#FFFDF9]/85 text-[#3A2E28] border-[#E7D8C5]/90';
  const hudPopoverGlass = isRoomDark
    ? 'bg-[#201B2E]/95 text-[#F7EFE7] border-white/15'
    : 'bg-[#FFFDF9]/95 text-[#3A2E28] border-[#E7D8C5]/90';
  const hudHoverRow = isRoomDark ? 'hover:bg-white/10' : 'hover:bg-black/5';
  const hudSubtleText = isRoomDark ? 'text-white/65' : 'text-[#847266]';

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* === TOAST BANNER (Global) === */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4"
          >
            <div className="rounded-full bg-[#3A2E28]/90 px-4 py-2 text-xs font-medium text-[#FFF8EE] shadow-paper backdrop-blur-md">
              {toastMsg}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === OPEN-WORLD GHIBLI MEADOW BACKGROUND (Stays alive seamlessly behind Landing, World, AND My House!) === */}
      {(view === 'landing' || view === 'lobby' || view === 'house') && (
        <MeadowHomeScene mood={meadowMood} />
      )}

      {/* === LANDING OVERLAY === */}
      {view === 'landing' && (
        <LandingOverlay
          user={user}
          publicCount={publicRooms.length}
          meadowMood={meadowMood}
          guestEntering={guestEntering}
          onSelectMood={(m) => setMeadowMood(m)}
          onEnterMyHouse={() => (user ? navigateTo('house') : setAuthOpen(true))}
          onQuickGuestEnter={() => void handleQuickGuestEnter()}
          onEnterLobby={() => navigateTo('lobby')}
          onPlayShowcase={handleOpenFeaturedCase}
        />
      )}

      {/* === UNIFIED ANIMATED TOP NAV BAR FOR WORLD & MY HOUSE === */}
      {(view === 'lobby' || view === 'house') && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 py-4 sm:px-8 sm:py-5">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-2">
            {/* Shared segmented nav tabs with smooth sliding active underline */}
            <nav
              aria-label="页面导航"
              className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-white/25 bg-black/30 p-1 shadow-sm backdrop-blur-xl"
            >
              <button
                type="button"
                onClick={() => navigateTo('lobby')}
                className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  view === 'lobby' ? 'text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>世界</span>
                {view === 'lobby' && (
                  <motion.span
                    layoutId="lovory-overlay-nav-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-x-3 bottom-0.5 h-[2.5px] rounded-full bg-[#F29F80] shadow-[0_0_8px_rgba(242,159,128,0.85)]"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => (user ? navigateTo('house') : setAuthOpen(true))}
                className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  view === 'house' ? 'text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <Home className="h-3.5 w-3.5" />
                <span>我的房子</span>
                {view === 'house' && (
                  <motion.span
                    layoutId="lovory-overlay-nav-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-x-3 bottom-0.5 h-[2.5px] rounded-full bg-[#F29F80] shadow-[0_0_8px_rgba(242,159,128,0.85)]"
                  />
                )}
              </button>
            </nav>

            {user ? (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/30 px-3.5 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-xl transition hover:bg-black/40"
                title="个人档案与账号设置"
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">设置</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E2856D] to-[#D46755] px-3.5 py-2 text-xs font-semibold text-white shadow-soft transition hover:brightness-105"
              >
                <User className="h-3.5 w-3.5" />
                <span>登录</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigateTo('landing')}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-black/30 text-white shadow-sm backdrop-blur-xl transition hover:bg-black/40"
              title="返回首页"
              aria-label="返回首页"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* === WORLD BULLETIN BOARD OVERLAY (Floats over blurred 3D meadow!) === */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {view === 'lobby' && (
            <LobbyView
              rooms={publicRooms}
              likedIds={likedIds}
              meadowMood={meadowMood}
              onOpenRoom={(id) => void openRoomById(id, true)}
              onLikeRoom={(id) => void handleLikeRoom(id)}
              onGoMyHouse={() => (user ? navigateTo('house') : setAuthOpen(true))}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* === MY HOUSE OVERLAY (Unified frosted gallery over blurred 3D meadow!) === */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {view === 'house' && (
            <MyHouseView
              user={user}
              myRooms={myRooms}
              meadowMood={meadowMood}
              hasExternalModal={Boolean(
                shareModalRoom || settingsOpen || confirmDialog || editingRoom || authOpen,
              )}
              onOpenRoom={(id) => void openRoomById(id, true)}
              onCreateRoom={handleCreateRoom}
              onEditRoom={(r) =>
                setEditingRoom({
                  id: r.id,
                  name: r.name,
                  subtitle: r.subtitle,
                  loveTarget: r.loveTarget,
                  isPublic: r.isPublic,
                  doorplateStyle: r.doorplateStyle,
                  closingNote: r.closingNote,
                })
              }
              onTogglePublic={handleTogglePublic}
              onDeleteRoom={handleDeleteRoom}
              onShareRoom={handleShareFromMyHouse}
              onGoLanding={() => navigateTo('landing')}
              onOpenAuth={() => setAuthOpen(true)}
              onRequestConfirm={setConfirmDialog}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* === INTERACTIVE 3D INTERIOR ROOM VIEW === */}
      {view === 'room' && resolvingUrlRoom && (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-3 text-xs text-[#7E6C60]"
          style={{ background: theme.bgGradient }}
        >
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#D97B66]/30 border-t-[#D97B66]" />
          <span>正在为你推开小屋的门…</span>
        </div>
      )}

      {view === 'room' && !resolvingUrlRoom && (
        <>
          <Suspense
            fallback={
              <div
                className="flex h-full w-full items-center justify-center text-xs text-[#8C7B70]"
                style={{ background: theme.bgGradient }}
              >
                正在点亮小屋光影…
              </div>
            }
          >
            <RoomScene
              room={activeRoom}
              theme={theme}
              cameraMode={cameraMode}
              lampOn={lampOn}
              vinylPlaying={vinylPlaying}
              timeOfDay={timeOfDay}
              fairyMode={fairyMode}
              sleepMode={sleepMode}
              isFinaleWarm={finaleTriggered}
              selectedItemId={selectedItemId}
              selectedFurnitureId={selectedFurnitureId}
              celebratingItem={celebratingItem}
              isEditMode={isEditMode && canEdit}
              autoRotate={false}
              onSelectItem={(item) => {
                if (isEditMode && canEdit) {
                  setSelectedFurnitureId(null);
                  setSelectedItemId(item.id);
                } else {
                  handleOpenMemoryCard(item);
                }
              }}
              onSelectFurniture={(furn) => {
                if (isEditMode && canEdit) {
                  setSelectedItemId(null);
                  setSelectedFurnitureId(furn.id);
                }
              }}
              onClearSelection={() => {
                setSelectedItemId(null);
                setSelectedFurnitureId(null);
              }}
              onFurnitureInteract={handleFurnitureInteract}
              onDoorplateClick={() => {
                if (canEdit) {
                  setEditingRoom({
                    id: activeRoom.id,
                    name: activeRoom.name,
                    subtitle: activeRoom.subtitle,
                    loveTarget: activeRoom.loveTarget,
                    isPublic: activeRoom.isPublic,
                    doorplateStyle: activeRoom.doorplateStyle,
                    closingNote: activeRoom.closingNote,
                  });
                }
              }}
              onSurfacePlace={handleSurfacePlace}
              onDragFurniture={(id, position) => handleUpdateFurniture(id, { position })}
              onDragEnd={flushPendingSaves}
              onOpenVinyl={() => {
                setVinylPanelOpen(true);
                setGuestbookOpen(false);
                setCapsuleOpen(false);
              }}
              onRoomReady={handleRoomReady}
              onProjectCelebrateTarget={(pos) => {
                setSparkleFlight(pos);
                window.setTimeout(() => {
                  setSparkleFlight((cur) => (cur && cur.at === pos.at ? null : cur));
                }, 900);
              }}
            />
          </Suspense>

          {/* Good-night mode floating cue (tap bed / sofa again to wake the room up) */}
          <AnimatePresence>
            {sleepMode && !isEditMode && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.35 }}
                className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex flex-col items-center gap-1.5 px-4"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#10162e]/75 px-4 py-1.5 text-xs font-semibold text-[#F4E9D8] shadow-lg backdrop-blur-md">
                  🌙 晚安，做个好梦
                </span>
                <span className="text-[11px] text-white/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]">
                  再点一下床或沙发，就开灯醒来
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Stage-2 Starlight Flight: glowing sparks sweep from closed card edges directly onto the found 3D keepsake */}
          <AnimatePresence>
            {sparkleFlight && (
              <div
                key={sparkleFlight.at}
                className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
              >
                {[
                  { ox: -150, oy: -120, delay: 0.0, size: 15 },
                  { ox: 150, oy: -115, delay: 0.03, size: 14 },
                  { ox: -175, oy: 15, delay: 0.05, size: 12 },
                  { ox: 175, oy: 20, delay: 0.02, size: 13 },
                  { ox: -125, oy: 135, delay: 0.06, size: 14 },
                  { ox: 125, oy: 130, delay: 0.04, size: 15 },
                  { ox: 0, oy: -155, delay: 0.07, size: 12 },
                  { ox: 0, oy: 155, delay: 0.08, size: 11 },
                ].map((mote, i) => {
                  const startX = (typeof window !== 'undefined' ? window.innerWidth / 2 : 640) + mote.ox;
                  const startY = (typeof window !== 'undefined' ? window.innerHeight / 2 : 400) + mote.oy;
                  return (
                    <motion.span
                      key={i}
                      initial={{ opacity: 0, x: startX, y: startY, scale: 0.4, rotate: 0 }}
                      animate={{
                        opacity: [0, 1, 0.95, 0],
                        x: [startX, (startX + sparkleFlight.x) / 2 + mote.ox * 0.22, sparkleFlight.x],
                        y: [startY, (startY + sparkleFlight.y) / 2 - 42, sparkleFlight.y],
                        scale: [0.4, 1.25, 0.85, 0.15],
                        rotate: 160,
                      }}
                      transition={{ duration: 0.62, delay: mote.delay, ease: [0.22, 1, 0.36, 1] }}
                      style={{ fontSize: mote.size }}
                      className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 text-[#FFE199] drop-shadow-[0_0_10px_rgba(255,204,112,0.95)]"
                    >
                      ✦
                    </motion.span>
                  );
                })}
              </div>
            )}
          </AnimatePresence>

          {/* === INTERACTIVE 3D ROOM HUD === */}
          {(
            <>
              {/* Clean Single-Row Top Header: Frameless Room Title + View Dropdown (Left) & World + My House + More (Right) */}
              <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-5">
                {/* Left: Frameless Room Name (zero boxy border -> full name never clipped!) + Viewpoint Dropdown */}
                <div className="pointer-events-auto min-w-0 flex-1 pr-2">
                  <div
                    className={`truncate font-serif text-base font-bold leading-snug sm:text-xl ${
                      isRoomDark
                        ? 'text-[#FFF8F0] drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)]'
                        : 'text-[#3A2E28] drop-shadow-[0_1px_6px_rgba(255,250,242,0.85)]'
                    }`}
                    title={activeRoom.name}
                  >
                    {activeRoom.name}
                  </div>
                  <div
                    className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium ${
                      isRoomDark
                        ? 'text-white/75 drop-shadow-[0_1px_6px_rgba(0,0,0,0.55)]'
                        : 'text-[#6C584C]'
                    }`}
                  >
                    <span className="truncate">{activeRoom.ownerNickname || '官方'}</span>
                    {activeRoom.isPublic ? (
                      <span className="hidden items-center gap-0.5 text-emerald-500 sm:inline-flex">
                        <Globe className="h-2.5 w-2.5" /> 公开
                      </span>
                    ) : (
                      <span className="hidden items-center gap-0.5 sm:inline-flex">
                        <Lock className="h-2.5 w-2.5" /> 私密
                      </span>
                    )}
                    {/* Dynamic Keepsake Collection Light-Bar (Visitors only — owners don't collect in their own room) */}
                    {!canEdit && activeRoom.items.length > 0 && !isEditMode && (
                      <span
                        className="inline-flex items-center gap-1"
                        title={`已点亮 ${activeRoom.items.filter((it) => collectedItemIds.has(it.id)).length} / ${activeRoom.items.length} 件屋内珍藏`}
                      >
                        {activeRoom.items.map((it) => {
                          const lit = collectedItemIds.has(it.id);
                          return (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => handleOpenMemoryCard(it)}
                              title={lit ? `已点亮：${it.title}` : '未探索的珍藏物件'}
                              className={`h-2 rounded-full transition-all duration-300 ${
                                lit
                                  ? 'w-4 bg-gradient-to-r from-[#E89B6C] to-[#D96B59] shadow-[0_0_8px_rgba(224,131,109,0.75)]'
                                  : isRoomDark
                                    ? 'w-2 bg-white/35 ring-1 ring-white/30 hover:bg-white/60'
                                    : 'w-2 bg-[#D97B66]/30 ring-1 ring-[#D97B66]/45 hover:bg-[#D97B66]/60'
                              }`}
                            />
                          );
                        })}
                        {finaleTriggered && (
                          <button
                            type="button"
                            onClick={() => setFinaleOpen(true)}
                            className="ml-1 whitespace-nowrap text-[10px] font-semibold text-[#D97B66] hover:underline"
                          >
                            重读信笺
                          </button>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Top-Left Viewpoint Dropdown (全局视角 / 第一视角) */}
                  {!isEditMode && (
                    <div ref={viewMenuRef} className="relative mt-2 inline-block">
                      <button
                        type="button"
                        onClick={() => setViewMenuOpen((o) => !o)}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-xl transition ${hudGlass}`}
                        title="切换观察视角 (Tab)"
                      >
                        {cameraMode === 'first-person' ? (
                          <Footprints className="h-3 w-3 text-[#D97B66]" />
                        ) : (
                          <Eye className="h-3 w-3 text-[#D97B66]" />
                        )}
                        <span>{cameraMode === 'first-person' ? '第一视角' : '全局视角'}</span>
                        <ChevronDown
                          className={`h-3 w-3 opacity-70 transition-transform ${viewMenuOpen ? 'rotate-180' : ''}`}
                        />
                      </button>

                      <AnimatePresence>
                        {viewMenuOpen && (
                          <motion.div
                            initial={{ opacity: 0, y: -6, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -6, scale: 0.96 }}
                            className={`absolute left-0 top-9 z-40 w-36 rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl ${hudPopoverGlass}`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setCameraMode('global');
                                setViewMenuOpen(false);
                              }}
                              className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                                cameraMode === 'global'
                                  ? 'bg-[#D97B66]/20 text-[#D97B66]'
                                  : hudHoverRow
                              }`}
                            >
                              <Eye className="h-3.5 w-3.5 shrink-0" />
                              <span>全局视角</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCameraMode('first-person');
                                setViewMenuOpen(false);
                              }}
                              className={`mt-0.5 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                                cameraMode === 'first-person'
                                  ? 'bg-[#D97B66]/20 text-[#D97B66]'
                                  : hudHoverRow
                              }`}
                            >
                              <Footprints className="h-3.5 w-3.5 shrink-0" />
                              <span>第一视角</span>
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>

                {/* Right: Unified Navigation (世界 + 我的房子) + 更多 Menu */}
                <div
                  ref={roomActionsRef}
                  className="pointer-events-auto relative flex shrink-0 items-center gap-1.5 sm:gap-2"
                >
                  <button
                    type="button"
                    onClick={() => navigateTo('lobby')}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-2.5 py-2 text-xs font-semibold shadow-soft backdrop-blur-xl transition hover:scale-[1.02] sm:px-3.5 sm:py-2.5 ${hudGlass}`}
                  >
                    <Compass className="hidden h-3.5 w-3.5 text-[#D97B66] sm:inline" />
                    <span>世界</span>
                  </button>

                  {user ? (
                    <button
                      type="button"
                      onClick={() => navigateTo('house')}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-2.5 py-2 text-xs font-semibold shadow-soft backdrop-blur-xl transition hover:scale-[1.02] sm:px-3.5 sm:py-2.5 ${hudGlass}`}
                    >
                      <Home className="hidden h-3.5 w-3.5 text-[#D97B66] sm:inline" />
                      <span>我的房子</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAuthOpen(true)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#D97B66] px-3 py-2 text-xs font-semibold text-white shadow-soft hover:bg-[#C66A56] sm:px-3.5 sm:py-2.5"
                    >
                      <User className="hidden h-3.5 w-3.5 sm:inline" />
                      <span>登录</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen((o) => !o);
                      setItemsDrawerOpen(false);
                    }}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-2.5 py-2 text-xs font-semibold shadow-soft backdrop-blur-xl transition sm:px-3.5 sm:py-2.5 ${
                      moreMenuOpen ? 'border-[#D97B66] bg-[#D97B66] text-white' : hudGlass
                    }`}
                    title="更多功能与房间设置"
                  >
                    <MoreHorizontal className="hidden h-3.5 w-3.5 sm:inline" />
                    <span>更多</span>
                  </button>

                  {/* Unified "更多" Dropdown Menu */}
                  <AnimatePresence>
                    {moreMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.96 }}
                        className={`lovory-scroll absolute right-0 top-12 z-40 max-h-[75dvh] w-64 overflow-y-auto rounded-2xl border p-2.5 shadow-2xl backdrop-blur-xl ${hudPopoverGlass}`}
                      >
                        <div className="flex items-center justify-between px-2 py-1">
                          <span className={`text-[11px] font-semibold ${hudSubtleText}`}>
                            房间功能
                          </span>
                          <button
                            type="button"
                            onClick={() => setMoreMenuOpen(false)}
                            className={`flex h-6 w-6 items-center justify-center rounded-lg opacity-75 transition ${hudHoverRow}`}
                            aria-label="关闭菜单"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Inline Theme Switcher (Owner only) */}
                        {canEdit && (
                          <>
                            <div className="mt-1 px-1.5 pb-2">
                              <div className={`mb-1.5 flex items-center gap-1 text-[10px] font-medium ${hudSubtleText}`}>
                                <Palette className="h-3 w-3 text-[#D97B66]" />
                                <span>房间主题色</span>
                              </div>
                              <div className="grid grid-cols-3 gap-1">
                                {THEME_LIST.map((t) => {
                                  const active = t.id === theme.id;
                                  return (
                                    <button
                                      key={t.id}
                                      type="button"
                                      onClick={() => {
                                        void handleThemeChange(t.id);
                                      }}
                                      className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2 text-[10px] font-semibold transition ${
                                        active
                                          ? 'border-[#D97B66] bg-[#D97B66]/20 text-[#E88C75]'
                                          : isRoomDark
                                            ? 'border-white/10 bg-white/5 hover:bg-white/10'
                                            : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.06]'
                                      }`}
                                    >
                                      <span
                                        className="h-3.5 w-3.5 rounded-full border border-white/60 shadow-sm"
                                        style={{ backgroundColor: t.badgeColor }}
                                      />
                                      <span className="truncate">{t.name.replace('屋', '')}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div
                              className={`my-1 border-t ${isRoomDark ? 'border-white/10' : 'border-black/10'}`}
                            />
                          </>
                        )}

                        <div className="space-y-0.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setMoreMenuOpen(false);
                                setEditingRoom({
                                  id: activeRoom.id,
                                  name: activeRoom.name,
                                  subtitle: activeRoom.subtitle,
                                  loveTarget: activeRoom.loveTarget,
                                  isPublic: activeRoom.isPublic,
                                  doorplateStyle: activeRoom.doorplateStyle,
                                  closingNote: activeRoom.closingNote,
                                });
                              }}
                              className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition ${hudHoverRow}`}
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5 text-[#D97B66]" />
                              <span>房间设置</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              setItemsDrawerOpen(true);
                            }}
                            className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition ${hudHoverRow}`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <Layers className="h-3.5 w-3.5 text-[#D97B66]" />
                              <span>查看全部爱物</span>
                            </span>
                            <span className={`text-[11px] ${hudSubtleText}`}>
                              {activeRoom.items.length} 件
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              setVinylPanelOpen((o) => !o);
                              setGuestbookOpen(false);
                              setCapsuleOpen(false);
                            }}
                            className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition ${hudHoverRow}`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <Disc3 className="h-3.5 w-3.5 text-[#D97B66]" />
                              <span>黑胶唱片机</span>
                            </span>
                            {vinylPlaying && (
                              <span className="text-[10px] font-semibold text-[#D97B66]">
                                播放中
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              setCapsuleOpen((o) => !o);
                              setGuestbookOpen(false);
                              setVinylPanelOpen(false);
                              setItemsDrawerOpen(false);
                            }}
                            className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition ${hudHoverRow}`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <Lock className="h-3.5 w-3.5 text-[#C9813F]" />
                              <span>时间胶囊</span>
                            </span>
                            {capsuleOpen && (
                              <span className="text-[10px] font-semibold text-[#C9813F]">
                                已打开
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              handleSnapshotPostcard();
                            }}
                            className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition ${hudHoverRow}`}
                          >
                            <ImageDown className="h-3.5 w-3.5 text-[#D97B66]" />
                            <span>保存 3D 纪念明信片</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => navigateTo('landing')}
                            className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition ${hudHoverRow}`}
                          >
                            <Home className="h-3.5 w-3.5 text-[#D97B66]" />
                            <span>返回首页</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Keepsake Items Drawer */}
                  <AnimatePresence>
                    {itemsDrawerOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.96 }}
                        className={`lovory-scroll absolute right-0 top-12 z-40 max-h-[60dvh] w-64 overflow-y-auto rounded-2xl border p-2.5 shadow-2xl backdrop-blur-xl sm:w-72 ${hudPopoverGlass}`}
                      >
                        <div className="flex items-center justify-between gap-2 px-1.5 py-1">
                          <span className={`text-[11px] font-semibold ${hudSubtleText}`}>
                            屋内珍藏 ({activeRoom.items.length} 件)
                          </span>
                          <div className="flex items-center gap-1.5">
                            {canEdit && (
                              <button
                                onClick={() => {
                                  setItemsDrawerOpen(false);
                                  handleOpenStickerStudio();
                                }}
                                className="text-[11px] font-semibold text-[#D97B66] hover:underline"
                              >
                                + 添新物件
                              </button>
                            )}
                            <button
                              onClick={() => setItemsDrawerOpen(false)}
                              className={`flex h-6 w-6 items-center justify-center rounded-lg opacity-75 transition ${hudHoverRow}`}
                              aria-label="关闭屋内珍藏列表"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {activeRoom.items.length === 0 ? (
                          <div className={`px-2 py-5 text-center text-xs ${hudSubtleText}`}>
                            这间小屋暂时还是空的，点击下方按钮放进第一件珍藏吧
                          </div>
                        ) : (
                          <div className="mt-1 space-y-1">
                            {activeRoom.items.map((item) => (
                              <button
                                key={item.id}
                                onClick={() => {
                                  setItemsDrawerOpen(false);
                                  handleOpenMemoryCard(item);
                                }}
                                className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition ${hudHoverRow}`}
                              >
                                <img
                                  src={item.imageUrl}
                                  alt={item.title}
                                  crossOrigin={OSS_IMG_CORS}
                                  className="h-10 w-10 shrink-0 rounded-lg bg-white/80 object-contain p-0.5"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-xs font-semibold">{item.title}</div>
                                  {(item.date || item.audioUrl) && (
                                    <div className={`flex items-center gap-1.5 text-[10px] ${hudSubtleText}`}>
                                      {item.date && <span>{item.date}</span>}
                                      {item.audioUrl && (
                                        <Mic className="h-2.5 w-2.5 text-[#D97B66]" />
                                      )}
                                    </div>
                                  )}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </header>

              {/* Right-Side Douyin-Style Floating Action Rail (Browse Mode Only: 点赞 + 分享 + 白天/夜晚) */}
              {!isEditMode && (
                <aside
                  aria-label="房间互动"
                  className="pointer-events-none fixed right-2.5 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2 sm:right-4"
                >
                  {(activeRoom.isPublic || Boolean(activeShareToken)) && (
                    <button
                      type="button"
                      onClick={() => void handleLikeRoom(activeRoom.id)}
                      className={`pointer-events-auto flex w-12 flex-col items-center justify-center gap-0.5 rounded-2xl border py-2 shadow-soft backdrop-blur-xl transition active:scale-95 ${
                        likedIds.has(activeRoom.id)
                          ? isRoomDark
                            ? 'border-rose-400/50 bg-rose-500/25 text-rose-200'
                            : 'border-rose-300 bg-rose-50/90 text-rose-600'
                          : hudGlass
                      }`}
                      title="给这间小屋点赞"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          likedIds.has(activeRoom.id) ? 'fill-current text-rose-500' : 'text-[#D97B66]'
                        }`}
                      />
                      <span className="text-[10px] font-semibold leading-none">
                        {(activeRoom.likesCount || 0) > 0 ? activeRoom.likesCount : '点赞'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setGuestbookOpen((o) => !o);
                      setCapsuleOpen(false);
                      setVinylPanelOpen(false);
                      setMoreMenuOpen(false);
                      setItemsDrawerOpen(false);
                    }}
                    className={`pointer-events-auto flex w-12 flex-col items-center justify-center gap-0.5 rounded-2xl border py-2 shadow-soft backdrop-blur-xl transition active:scale-95 ${
                      guestbookOpen
                        ? 'border-[#D97B66] bg-[#D97B66] text-white'
                        : hudGlass
                    }`}
                    title="访客祝福墙 · 查看或写下留言"
                  >
                    <MessageCircle
                      className={`h-4 w-4 ${guestbookOpen ? 'text-white' : 'text-[#D97B66]'}`}
                    />
                    <span className="text-[10px] font-semibold leading-none">
                      {guestbookCount > 0 ? guestbookCount : '留言'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareActive}
                    className={`pointer-events-auto flex w-12 flex-col items-center justify-center gap-0.5 rounded-2xl border py-2 shadow-soft backdrop-blur-xl transition active:scale-95 ${hudGlass}`}
                    title={canEdit ? '生成分享链接、二维码与通关奖励' : '分享这间小屋'}
                  >
                    <Share2 className="h-4 w-4 text-[#D97B66]" />
                    <span className="text-[10px] font-semibold leading-none">分享</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleTimeOfDay}
                    className={`pointer-events-auto flex w-12 flex-col items-center justify-center gap-0.5 rounded-2xl border py-2 shadow-soft backdrop-blur-xl transition active:scale-95 ${hudGlass}`}
                    title={timeOfDay === 'night' ? '切回白天 (N)' : '切换到夜晚 (N)'}
                  >
                    {timeOfDay === 'night' ? (
                      <Moon className="h-4 w-4 text-[#B9B4FF]" />
                    ) : (
                      <Sun className="h-4 w-4 text-[#E39B55]" />
                    )}
                    <span className="text-[10px] font-semibold leading-none">
                      {timeOfDay === 'night' ? '夜晚' : '白天'}
                    </span>
                  </button>
                </aside>
              )}

              {/* Inline Bottom Decorate Dock (Edit Mode — zero modal blur, zero vertical text wrapping!) */}
              <Suspense fallback={null}>
                <AnimatePresence>
                  {isEditMode && canEdit && (
                    <DecorateDock
                      editTab={editTab}
                      onTabChange={(t) => {
                        setEditTab(t);
                      }}
                      isDark={isRoomDark}
                      hudSubtleText={hudSubtleText}
                      selectedFurniture={selectedFurniture}
                      onAddFurniture={handleAddFurniture}
                      onUpdateFurniture={handleUpdateFurniture}
                      onRemoveFurniture={handleRemoveFurniture}
                      onDeselectFurniture={() => {
                        setSelectedFurnitureId(null);
                      }}
                      onApplyTemplate={(tpl) =>
                        setConfirmDialog({
                          title:
                            tpl.id === 'empty'
                              ? '确定清空房间内全部家具吗？'
                              : `确定套用「${tpl.name}」模板吗？`,
                          description:
                            tpl.id === 'empty'
                              ? '当前摆放的所有家具会被收起（你上传的爱物贴纸不受影响）。'
                              : `当前房间内的家具布局将被替换为「${tpl.name}」（${tpl.desc}），爱物贴纸不受影响。`,
                          confirmLabel: tpl.id === 'empty' ? '确认清空' : '确认套用',
                          tone: tpl.isDanger ? 'danger' : 'warning',
                          onConfirm: () => handleApplyTemplate(tpl),
                        })
                      }
                      selectedItem={selectedItem}
                      myAssets={myAssets}
                      onOpenStickerStudio={handleOpenStickerStudio}
                      onReuseAsset={(a) => void handleReuseAsset(a)}
                      onUpdateItem={handleTransformSticker}
                      onDeleteItem={(id) => {
                        const target = activeRoom.items.find((it) => it.id === id);
                        setConfirmDialog({
                          title: `确定移出「${target?.title || '该物件'}」吗？`,
                          description:
                            '移出后该物件会从当前房间消失，但原贴纸素材仍保留在你的素材库中。',
                          confirmLabel: '确认移出',
                          tone: 'danger',
                          onConfirm: () => handleDeleteItem(id),
                        });
                      }}
                      onDeselectItem={() => {
                        setSelectedItemId(null);
                      }}
                      onDone={() => {
                        flushPendingSaves();
                        setIsEditMode(false);
                        setSelectedItemId(null);
                        setSelectedFurnitureId(null);
                        if (canEdit) {
                          scheduleAutoCoverSync(activeRoom.id, 650);
                        }
                      }}
                    />
                  )}
                </AnimatePresence>
              </Suspense>

              {/* Anniversary Time Capsules (从右上「更多 → 时间胶囊」打开) */}
              {!isEditMode && capsuleOpen && (
                <Suspense fallback={null}>
                  <TimeCapsulePanel
                    open={capsuleOpen}
                    onClose={() => setCapsuleOpen(false)}
                    roomId={activeRoom.id}
                    roomName={activeRoom.name}
                    shareToken={activeShareToken}
                    isOwner={canEdit}
                    isDark={isRoomDark}
                    onNotify={notify}
                  />
                </Suspense>
              )}

              {/* Bottom Creation & Decorate Dock (Pure room-creation actions — 世界 & 我的房子 now sit together in top-right!) */}
              <AnimatePresence>
                {!isEditMode && (
                  <motion.nav
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 20 }}
                    className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex justify-center px-3"
                  >
                    <div
                      className={`pointer-events-auto flex items-center gap-1.5 rounded-full border p-1.5 shadow-paper backdrop-blur-xl sm:gap-2 ${hudGlass}`}
                    >
                      <button
                        onClick={handleOpenStickerStudio}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-4 py-2 text-xs font-bold text-white shadow-soft transition hover:brightness-105 active:scale-95 sm:px-5 sm:py-2.5"
                      >
                        <Camera className="h-4 w-4" />
                        <span>{canEdit ? '拍物件做贴纸' : '去建我的房子'}</span>
                      </button>

                      {canEdit && (
                        <button
                          onClick={() => {
                            setItemsDrawerOpen(false);
                            setMoreMenuOpen(false);
                            setViewMenuOpen(false);
                            setCameraMode('global');
                            setGuestbookOpen(false);
                            setCapsuleOpen(false);
                            setIsEditMode(true);
                            setEditTab('furniture');
                          }}
                          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition sm:px-4 sm:py-2.5 ${hudHoverRow}`}
                        >
                          <Sofa className="h-4 w-4 text-[#D97B66]" />
                          <span>布置房间</span>
                        </button>
                      )}
                    </div>
                  </motion.nav>
                )}
              </AnimatePresence>

              {/* Dismissible Explore Tip Pill (shown after clicking「开始寻找」on share-link entry) */}
              <AnimatePresence>
                {!isEditMode &&
                  !canEdit &&
                  exploreTipOpen &&
                  !shareWelcomeOpen &&
                  !finaleTriggered &&
                  cameraMode === 'global' &&
                  !vinylPanelOpen &&
                  !guestbookOpen &&
                  !capsuleOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="pointer-events-none fixed inset-x-0 top-[4.8rem] z-20 flex justify-center px-4 sm:top-[5.2rem]"
                    >
                      <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#2A201B]/80 py-1.5 pl-3.5 pr-2 text-[11px] font-medium text-[#FFF8EE] shadow-paper backdrop-blur-md">
                        <span className="sm:hidden">拖动旋转 · 双指缩放 · 左上角看进度</span>
                        <span className="hidden sm:inline">拖动旋转 · 滚轮缩放 · 左上角看进度</span>
                        <button
                          type="button"
                          onClick={() => setExploreTipOpen(false)}
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-white/85 transition hover:bg-white/25"
                          aria-label="关闭操作提示"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </motion.div>
                  )}
              </AnimatePresence>

              {/* First-Person Walkthrough Hint */}
              <AnimatePresence>
                {!isEditMode && cameraMode === 'first-person' && !vinylPanelOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="pointer-events-none fixed inset-x-0 bottom-[4.8rem] z-20 flex justify-center px-4"
                  >
                    <div className="hidden items-center gap-2 rounded-full border border-white/25 bg-black/45 px-4 py-1.5 text-[11px] font-medium text-white/95 shadow-paper backdrop-blur-md sm:flex">
                      <Footprints className="h-3.5 w-3.5 text-[#F0B39D]" />
                      <span>
                        第一视角 · 拖动鼠标环视 · WASD / 方向键走动 · 点地面直接走过去 · 点物件看故事 · Tab 或 Esc 回全景
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-full border border-white/25 bg-black/45 px-3.5 py-1.5 text-[11px] font-medium text-white/95 shadow-paper backdrop-blur-md sm:hidden">
                      <Footprints className="h-3.5 w-3.5 text-[#F0B39D]" />
                      <span>拖动屏幕环视 · 左下摇杆走路 · 点物件看故事</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Visitor Blessing Wall (点右侧「留言」打开) */}
              {!isEditMode && guestbookOpen && (
                <Suspense fallback={null}>
                  <GuestbookPanel
                    open={guestbookOpen}
                    onClose={() => setGuestbookOpen(false)}
                    roomId={activeRoom.id}
                    roomName={activeRoom.name}
                    shareToken={activeShareToken}
                    user={user}
                    canModerate={canEdit}
                    isDark={isRoomDark}
                    onNotify={notify}
                    onCountChange={setGuestbookCount}
                  />
                </Suspense>
              )}

              {/* Vinyl Record Player Panel (点黑胶柜 / 布置模式下黑胶柜「唱片机」按钮 / 更多菜单打开) */}
              {vinylPanelOpen && (
                <Suspense fallback={null}>
                  <VinylPanel
                    open={vinylPanelOpen}
                    onClose={() => setVinylPanelOpen(false)}
                    playing={vinylPlaying}
                    isOwner={canEdit}
                    trackId={musicTrackId}
                    customSong={customSong}
                    uploading={songUploading}
                    isDark={isRoomDark}
                    onTogglePlay={handleToggleVinylPlay}
                    onPrev={() => stepTrack(-1)}
                    onNext={() => stepTrack(1)}
                    onSelectTrack={handleSelectTrack}
                    onSelectOnlineTrack={(track) => void handleSelectOnlineSong(track)}
                    onPickCustomFile={(file) => void handlePickCustomSong(file)}
                    onRemoveCustomSong={() => void handleRemoveCustomSong()}
                  />
                </Suspense>
              )}
            </>
          )}
        </>
      )}

      {/* === SHARED MODALS (Lazy-loaded on demand) === */}
      <Suspense fallback={null}>
        {viewingItem && (
          <MemoryCardModal
            item={viewingItem}
            isFirstDiscovery={viewingItemIsNew}
            canEdit={canEdit}
            onClose={handleCloseMemoryCard}
            onUpdateItem={handleUpdateItemImmediate}
            onDeleteItem={handleDeleteItem}
            onStartAdjust={(item) => {
              isEditModeRef.current = true;
              setCameraMode('global');
              setEditTab('stickers');
              setSelectedItemId(item.id);
              setIsEditMode(true);
            }}
            onRequestConfirm={setConfirmDialog}
          />
        )}

        {finaleOpen && (
          <MemoryLetterModal
            open={finaleOpen}
            room={activeRoom}
            user={user}
            shareToken={activeShareToken}
            hasLiked={likedIds.has(activeRoom.id)}
            canLike={activeRoom.isPublic || Boolean(activeShareToken)}
            receipt={dwellReceipt}
            completion={finaleCompletion}
            onRecordedCompletion={(rec, nextCount) => {
              setFinaleCompletion(rec);
              setActiveRoom((cur) => ({ ...cur, completionsCount: nextCount }));
              setMyRooms((prev) =>
                prev.map((r) => (r.id === activeRoom.id ? { ...r, completionsCount: nextCount } : r)),
              );
              setPublicRooms((prev) =>
                prev.map((r) => (r.id === activeRoom.id ? { ...r, completionsCount: nextCount } : r)),
              );
            }}
            onClose={() => setFinaleOpen(false)}
            onLike={() => void handleLikeRoom(activeRoom.id)}
            onReExplore={handleReExploreRoom}
            onGoLobby={() => {
              setFinaleOpen(false);
              navigateTo('lobby');
            }}
            onNotify={notify}
          />
        )}

        {shareModalRoom && (
          <ShareRoomModal
            room={shareModalRoom}
            onClose={() => setShareModalRoom(null)}
            onUpdateShareConfig={shareModalRoom.isOwner ? handleUpdateShareConfig : undefined}
          />
        )}

        {studioOpen && (
          <StickerStudioModal
            open={studioOpen}
            roomId={activeRoom.id}
            defaultLoveTarget={activeRoom.loveTarget}
            hasDesk={currentFurniture.some((f) => f.catalogId === 'furn_desk')}
            onClose={() => setStudioOpen(false)}
            onItemCreated={handleItemCreated}
          />
        )}

        {authOpen && (
          <AuthModal
            open={authOpen}
            onClose={() => setAuthOpen(false)}
            onAuthenticated={(u) => void handleAuthenticated(u)}
          />
        )}

        {editingRoom && (
          <RoomSettingsModal
            room={editingRoom}
            onClose={() => setEditingRoom(null)}
            onSave={handleSaveRoomMeta}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            user={user}
            disableEscape={Boolean(confirmDialog)}
            onClose={() => setSettingsOpen(false)}
            onUpdateNickname={handleUpdateNickname}
            onRequestLogout={() =>
              setConfirmDialog({
                title: '确定退出当前账号吗？',
                description: '退出后可以随时重新登录，你的房间和贴纸都会安全保留在云端。',
                confirmLabel: '确认退出',
                tone: 'danger',
                onConfirm: () => {
                  setSettingsOpen(false);
                  void handleLogout();
                },
              })
            }
          />
        )}
      </Suspense>

      {/* === GUEST QUICK-START LAUNCHER MODAL (Shown right after clicking「游客体验」) === */}
      <AnimatePresence>
        {guestGuideOpen && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1612]/55 p-4 backdrop-blur-sm"
            style={{
              paddingTop: 'max(1rem, env(safe-area-inset-top))',
              paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setGuestGuideOpen(false)}
          >
            <motion.div
              className="lovory-scroll relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-[#EADBC8] bg-[#FFFDF9] p-6 text-[#3A2E28] shadow-2xl"
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setGuestGuideOpen(false)}
                className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full text-[#8C7A6E] transition hover:bg-black/5 hover:text-[#3A2E28]"
                aria-label="关闭体验引导"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mb-4 pr-6">
                <h2 className="font-serif text-lg font-bold text-[#3A2E28]">
                  欢迎来到爱物集屋 ✨
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#7E6C60]">
                  {user?.isGuest
                    ? '已为你创建独立体验空间，先从哪里开始？'
                    : '欢迎加入！已为你建好专属小屋，先从哪里开始？'}
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setGuestGuideOpen(false);
                    handleOpenFeaturedCase();
                  }}
                  className="group flex w-full items-center gap-3.5 rounded-2xl border border-[#F0C8B8] bg-gradient-to-r from-[#FFF5EE] to-[#FDF0E8] p-3.5 text-left shadow-sm transition hover:border-[#D97B66] hover:shadow-md active:scale-[0.99]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E2856D] to-[#D46755] text-white shadow-sm">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-[#3A2E28]">查看案例</span>
                      <span className="rounded-full bg-[#D97B66] px-2 py-0.5 text-[10px] font-bold text-white">
                        推荐
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#7E6C60]">
                      参观真实用户布置的《堃之屋》，完整体验 3D 探索、贴纸与黑胶唱片
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGuestGuideOpen(false);
                    if (myRooms[0]) {
                      void openRoomById(myRooms[0].id, true);
                    } else {
                      navigateTo('house');
                    }
                  }}
                  className="group flex w-full items-center gap-3.5 rounded-2xl border border-[#EADBC8] bg-white p-3.5 text-left transition hover:border-[#D97B66]/70 hover:bg-[#FFFBF6] active:scale-[0.99]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FAF2E8] text-[#D97B66]">
                    <Home className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#3A2E28]">布置我的房间</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#7E6C60]">
                      进入你的专属 3D 小屋，亲自体验拍照自动抠图、贴墙与自由摆家具
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGuestGuideOpen(false);
                    navigateTo('lobby');
                  }}
                  className="group flex w-full items-center gap-3.5 rounded-2xl border border-[#EADBC8] bg-white p-3.5 text-left transition hover:border-[#D97B66]/70 hover:bg-[#FFFBF6] active:scale-[0.99]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FAF2E8] text-[#D97B66]">
                    <Compass className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#3A2E28]">
                      逛逛「世界」{publicRooms.length > 0 ? ` (${publicRooms.length})` : ''}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#7E6C60]">
                      浏览大家公开分享的 3D 小屋，点亮物件并写下祝福留言
                    </p>
                  </div>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === SHARE-LINK VISITOR WELCOME MODAL (Plan B + emoji, once per room per session) === */}
      <AnimatePresence>
        {view === 'room' && shareWelcomeOpen && !canEdit && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1612]/55 p-4 backdrop-blur-sm"
            style={{
              paddingTop: 'max(1rem, env(safe-area-inset-top))',
              paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setShareWelcomeOpen(false);
              setExploreTipOpen(true);
            }}
          >
            <motion.div
              className="relative w-full max-w-sm rounded-3xl border border-[#EADBC8] bg-[#FFFDF9] p-6 text-center text-[#3A2E28] shadow-2xl"
              initial={{ opacity: 0, scale: 0.93, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  setShareWelcomeOpen(false);
                  setExploreTipOpen(true);
                }}
                className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full text-[#8C7A6E] transition hover:bg-black/5 hover:text-[#3A2E28]"
                aria-label="关闭欢迎提示"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF0E8] text-2xl shadow-sm">
                {activeRoom.viaShareLink && activeRoom.rewardText?.trim() ? '🎁' : '✨'}
              </div>

              <h2 className="font-serif text-lg font-bold text-[#3A2E28]">
                欢迎来到 {activeRoom.ownerNickname || '屋主'} 的小屋
              </h2>
              <div className="mt-1 inline-block rounded-full bg-[#FAF2E8] px-3 py-0.5 text-xs font-medium text-[#8C7062]">
                「{activeRoom.name}」
              </div>

              <p className="mt-3.5 text-sm leading-relaxed text-[#5C4B40]">
                {activeRoom.viaShareLink && activeRoom.rewardText?.trim() ? (
                  <>
                    屋里藏着 <strong className="text-[#D46B57]">{activeRoom.items.length} 件</strong>{' '}
                    房主放的小物件，全部点击找出来，就能领到房主准备的
                    <strong className="text-[#D46B57]">神秘奖励</strong> 🎁
                  </>
                ) : (
                  <>
                    屋里藏着 <strong className="text-[#D46B57]">{activeRoom.items.length} 件</strong>{' '}
                    房主放的小物件，全部点击找出来看看背后的故事吧 ✨
                  </>
                )}
              </p>

              <button
                type="button"
                onClick={() => {
                  setShareWelcomeOpen(false);
                  setExploreTipOpen(true);
                }}
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#E2856D] to-[#D46755] px-5 py-3 text-sm font-bold text-white shadow-soft transition hover:brightness-105 active:scale-[0.98]"
              >
                <span>开始寻找</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === UNIFIED SECONDARY CONFIRMATION DIALOG === */}
      <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      <ImagePreviewModal image={previewPostcard} onClose={() => setPreviewPostcard(null)} />
    </div>
  );
}
