import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Gift,
  Globe,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { LOVE_TARGET_META, RoomCompletionRecord, RoomData, RoomSummary } from '../types/room';
import { fetchRoomCompletions } from '../utils/api';
import { GeneratedImageResult, generateSharePoster } from '../utils/postcard';
import { ImagePreviewModal } from './ImagePreviewModal';

const RANDOM_REWARD_IDEAS = [
  '一杯你最爱的奶茶',
  '一个小礼物',
  '一顿我请客的大餐',
  '一个大大的拥抱',
  '一起去看一场电影',
  '手写一封认真给你的信',
  '一次周末短途约会',
  '满足你一个不过分的小愿望',
  '帮你清空购物车里一件小物',
  '一束鲜花',
  '周末早起给你买早餐',
  '陪你打一晚游戏或追剧',
  '一张拍立得双人合影',
  '一份小蛋糕或甜品',
  '一次不许反悔的肩颈按摩券',
  '带你去吃一顿热乎乎的火锅',
];

export interface ShareableRoomInfo {
  id: string;
  name: string;
  subtitle: string;
  loveTarget: RoomData['loveTarget'];
  ownerNickname?: string;
  isOwner?: boolean;
  isPublic: boolean;
  shareEnabled?: boolean;
  shareToken?: string;
  rewardText?: string;
  completionsCount?: number;
  coverUrl?: string;
  itemCount: number;
}

interface ShareRoomModalProps {
  room: ShareableRoomInfo | null;
  onClose: () => void;
  onUpdateShareConfig?: (
    roomId: string,
    patch: { rewardText?: string; shareEnabled?: boolean; isPublic?: boolean },
  ) => Promise<void>;
}

export function buildRoomShareUrl(room: Pick<ShareableRoomInfo, 'id' | 'isPublic' | 'shareEnabled' | 'shareToken'>): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://aw.rcc320.com';
  const base = `${origin}/?room=${encodeURIComponent(room.id)}`;
  // Always carry the owner's share token when available so the link/QR unlocks the link-bound completion reward
  if (room.shareToken && (room.isPublic || room.shareEnabled !== false)) {
    return `${base}&share=${encodeURIComponent(room.shareToken)}`;
  }
  return base;
}

export const ShareRoomModal: React.FC<ShareRoomModalProps> = ({
  room,
  onClose,
  onUpdateShareConfig,
}) => {
  const [tab, setTab] = useState<'share' | 'visitors'>('share');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);
  const [posterPreview, setPosterPreview] = useState<(GeneratedImageResult & { title?: string }) | null>(null);

  // Owner reward & share-access draft
  const [rewardDraft, setRewardDraft] = useState('');
  const [savingReward, setSavingReward] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);
  const [cardPulseKey, setCardPulseKey] = useState(0);
  const [rollSpinCount, setRollSpinCount] = useState(0);
  const [togglingAccess, setTogglingAccess] = useState(false);
  const [saveTip, setSaveTip] = useState('');
  const [saveError, setSaveError] = useState('');
  const [actionError, setActionError] = useState('');

  // Owner completion guestbook
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState('');
  const [completionsCount, setCompletionsCount] = useState(0);
  const [completions, setCompletions] = useState<RoomCompletionRecord[]>([]);

  const isOwner = Boolean(room?.isOwner && onUpdateShareConfig);
  const canVisitorsOpen = Boolean(room && (room.isPublic || (room.shareEnabled !== false && room.shareToken)));

  const shareUrl = useMemo(() => (room ? buildRoomShareUrl(room) : ''), [room]);

  useEffect(() => {
    if (!room) return;
    setTab('share');
    // Default prefill with the first warm suggestion when owner hasn't saved a reward yet
    setRewardDraft(room.rewardText || (room.isOwner ? RANDOM_REWARD_IDEAS[0] : ''));
    setCompletionsCount(room.completionsCount || 0);
    setCompletions([]);
    setListError('');
    setSaveTip('');
    setSaveError('');
    setSavedJustNow(false);
    setActionError('');
    setCopied(false);
  }, [room?.id]);

  useEffect(() => {
    if (room) {
      if (room.rewardText) {
        setRewardDraft(room.rewardText);
      }
      setCompletionsCount(room.completionsCount || 0);
    }
  }, [room?.rewardText, room?.completionsCount]);

  useEffect(() => {
    if (!room || !shareUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#3A2E28',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [room, shareUrl]);

  useEffect(() => {
    if (!room || !isOwner || tab !== 'visitors') return;
    let cancelled = false;
    setLoadingList(true);
    setListError('');
    fetchRoomCompletions(room.id)
      .then((res) => {
        if (cancelled) return;
        setCompletionsCount(res.completionsCount);
        setCompletions(res.completions);
      })
      .catch((err) => {
        if (!cancelled) {
          setListError((err as Error).message || '加载访客记录失败，请稍后重试');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [room?.id, isOwner, tab]);

  const handleRollRandomReward = () => {
    const candidates = RANDOM_REWARD_IDEAS.filter((item) => item !== rewardDraft.trim());
    const picked = candidates[Math.floor(Math.random() * candidates.length)] || RANDOM_REWARD_IDEAS[0];
    setRewardDraft(picked);
    setRollSpinCount((c) => c + 1);
    setSavedJustNow(false);
    setSaveTip('');
    setSaveError('');
  };

  const handleSaveReward = async (nextText = rewardDraft) => {
    if (!room || !onUpdateShareConfig || savingReward) return;
    setSavingReward(true);
    setSaveTip('');
    setSaveError('');
    try {
      const cleaned = nextText.trim().slice(0, 60);
      await onUpdateShareConfig(room.id, { rewardText: cleaned });
      setRewardDraft(cleaned);
      setSavedJustNow(true);
      setCardPulseKey((k) => k + 1);
      setSaveTip(
        cleaned
          ? '已生效！直接复制上方链接或保存二维码即可带奖励分享'
          : '已清空奖励，上方链接已切回普通参观链接',
      );
      window.setTimeout(() => setSavedJustNow(false), 2400);
    } catch (err) {
      setSaveError((err as Error).message || '保存通关奖励失败，请稍后重试');
    } finally {
      setSavingReward(false);
    }
  };

  const handleToggleShareLink = async () => {
    if (!room || !onUpdateShareConfig || togglingAccess) return;
    setTogglingAccess(true);
    setActionError('');
    try {
      await onUpdateShareConfig(room.id, { shareEnabled: !(room.shareEnabled !== false) });
    } catch (err) {
      setActionError((err as Error).message || '切换链接权限失败，请稍后重试');
    } finally {
      setTogglingAccess(false);
    }
  };

  const handleCopyLink = async () => {
    if (!room || !shareUrl) return;
    setActionError('');
    const hasActiveReward = Boolean(room.rewardText?.trim() && room.itemCount > 0);
    // Keep the reward a surprise until the friend finishes exploring the room!
    const rewardLine = hasActiveReward
      ? isOwner
        ? '找齐屋里全部物件还能解锁我准备的奖励喔！'
        : '找齐屋里全部物件还能解锁屋主准备的奖励喔！'
      : '免登录直接推门参观～';
    const prefix = isOwner
      ? `邀请你来看看我的 3D 小屋「${room.name}」`
      : `推荐你来看看这间 3D 小屋「${room.name}」`;
    const copyText = `${prefix}，${rewardLine}\n${shareUrl}`;

    let ok = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(copyText);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = copyText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setActionError('复制失败，请长按或选中上方链接手动复制');
    }
  };

  const handleDownloadPoster = async () => {
    if (!room || !qrDataUrl || downloadingPoster) return;
    setDownloadingPoster(true);
    setActionError('');
    try {
      const generated = await generateSharePoster(
        {
          name: room.name,
          subtitle: room.subtitle,
          loveTarget: room.loveTarget,
          ownerNickname: room.ownerNickname,
          rewardText: isOwner ? room.rewardText : undefined,
          coverUrl: room.coverUrl,
        },
        qrDataUrl,
        room.itemCount,
      );
      if (generated) {
        setPosterPreview({ ...generated, title: `分享海报 · ${room.name}` });
      } else {
        setActionError('海报生成失败，请稍后重试或直接截图保存二维码');
      }
    } catch {
      setActionError('海报生成失败，请稍后重试或直接截图保存二维码');
    } finally {
      setDownloadingPoster(false);
    }
  };

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <>
    <AnimatePresence>
      {room && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="lovory-scroll relative max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E7D8C5] bg-[#FFFDF9] p-6 text-[#3A2E28] shadow-2xl"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#8C7A6E] transition hover:bg-black/5 hover:text-[#3A2E28]"
              aria-label="关闭分享弹窗"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Header */}
            <div className="mb-4 flex items-center gap-2.5 pr-8">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#D97B66]/15 text-[#D97B66]">
                <Share2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-serif text-lg font-bold text-[#3A2E28]">
                  分享「{room.name}」
                </h2>
                <p className="text-[11px] text-[#8C7A6E]">
                  访客免登录即可扫码参观
                  {completionsCount > 0 ? ` · 已有 ${completionsCount} 人看完全部物件` : ''}
                </p>
              </div>
            </div>

            {/* Owner Tabs: 链接与二维码 vs 通关访客记录 */}
            {isOwner && (
              <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F4E9DC] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setTab('share')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 font-semibold transition ${
                    tab === 'share'
                      ? 'bg-white text-[#3A2E28] shadow-sm'
                      : 'text-[#7E6C60] hover:text-[#3A2E28]'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5 text-[#D97B66]" />
                  <span>链接与二维码</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('visitors')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 font-semibold transition ${
                    tab === 'visitors'
                      ? 'bg-white text-[#3A2E28] shadow-sm'
                      : 'text-[#7E6C60] hover:text-[#3A2E28]'
                  }`}
                >
                  <Users className="h-3.5 w-3.5 text-[#D97B66]" />
                  <span>通关访客 ({completionsCount})</span>
                </button>
              </div>
            )}

            {tab === 'share' ? (
              <div className="space-y-4">
                {/* Private room link-share toggle (Owner only!) */}
                {isOwner && !room.isPublic && (
                  <div className="rounded-2xl border border-[#EADBC8] bg-[#FAF4EB]/80 p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        {room.shareEnabled !== false ? (
                          <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#8C7A6E]" />
                        )}
                        <div>
                          <div className="text-xs font-bold text-[#3A2E28]">
                            {room.shareEnabled !== false
                              ? '已开启「凭链接 / 二维码免登录参观」'
                              : '私密保护中（外部无法打开）'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#8C7A6E]">
                            {room.shareEnabled !== false
                              ? '不会出现在「世界」广场，仅拿到此链接或二维码的人可进屋'
                              : '开启后可发给指定好友或对象扫码免登录参观'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={togglingAccess}
                        onClick={() => void handleToggleShareLink()}
                        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                          room.shareEnabled !== false ? 'bg-[#D97B66]' : 'bg-[#D6C7B6]'
                        }`}
                        aria-label="切换链接可参观权限"
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                            room.shareEnabled !== false ? 'left-[22px]' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}

                {room.isPublic && (
                  <div className="flex items-center gap-2 rounded-2xl bg-emerald-50/80 px-3.5 py-2 text-[11px] font-medium text-emerald-700">
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    <span>当前为公开房间，任何人扫码或打开链接均可免登录参观</span>
                  </div>
                )}

                {/* QR Code + Share URL Box (pulses gently when reward is saved so owner sees instant binding!) */}
                {canVisitorsOpen ? (
                  <motion.div
                    key={cardPulseKey}
                    initial={cardPulseKey > 0 ? { scale: 0.99, boxShadow: '0 0 0 3px rgba(217,123,102,0.55)' } : false}
                    animate={{ scale: 1, boxShadow: '0 0 0 0px rgba(217,123,102,0)' }}
                    transition={{ duration: 0.9, ease: 'easeOut' }}
                    className="flex flex-col items-center gap-4 rounded-2xl border border-[#EADBC8] bg-[#FAF5EE] p-4 sm:flex-row"
                  >
                    <div className="flex h-36 w-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#E7D8C5] bg-white p-2 shadow-sm">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`${room.name} 分享二维码`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Loader2 className="h-5 w-5 animate-spin text-[#D97B66]" />
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col gap-2.5 text-center sm:text-left">
                      <div>
                        <div className="flex items-center justify-center gap-1.5 sm:justify-start">
                          <span className="text-xs font-bold text-[#3A2E28]">扫码或打开链接进屋</span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#7E6C60]">
                            {(LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner).emoji}{' '}
                            {(LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner).label}
                          </span>
                        </div>
                        {/* Live reward-binding badge for owner */}
                        {isOwner && (
                          <div className="mt-1.5 flex items-center justify-center sm:justify-start">
                            {room.rewardText?.trim() ? (
                              <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#F0C8B8] bg-[#FFF2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C85D48]">
                                <Gift className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  此链接含通关奖励：{room.rewardText.trim()}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-medium text-[#8C7A6E]">
                                普通参观链接（未附带奖励）
                              </span>
                            )}
                          </div>
                        )}
                        <div className="mt-1.5 break-all rounded-xl border border-[#E7D8C5] bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#6C584C]">
                          {shareUrl}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                        <button
                          type="button"
                          onClick={() => void handleCopyLink()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E2856D] to-[#D46755] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105"
                        >
                          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copied ? '已复制链接' : '复制链接'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={!qrDataUrl || downloadingPoster}
                          onClick={() => void handleDownloadPoster()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2CEB3] bg-white px-3.5 py-2 text-xs font-semibold text-[#3A2E28] transition hover:bg-[#FAF2E8] disabled:opacity-50"
                        >
                          {downloadingPoster ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97B66]" />
                          ) : (
                            <Download className="h-3.5 w-3.5 text-[#D97B66]" />
                          )}
                          <span>保存二维码海报</span>
                        </button>
                      </div>
                      {actionError && (
                        <p className="text-[11px] font-medium text-rose-600">{actionError}</p>
                      )}
                    </div>
                  </motion.div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#DFCBB3] bg-[#FAF4EB] p-6 text-center text-xs text-[#7E6C60]">
                    当前房间处于私密保护状态，打开上方的「凭链接 / 二维码免登录参观」开关后即可生成分享二维码。
                  </div>
                )}

                {/* Owner Completion Reward Config (Embedded Refresh Icon + Animated Save Feedback!) */}
                {isOwner && (
                  <div className="rounded-2xl border border-[#EADBC8] bg-[#FFF8F2] p-4">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-bold text-[#3A2E28]">
                        <Gift className="h-3.5 w-3.5 text-[#D97B66]" />
                        <span>发现全部物件后的通关奖励</span>
                        <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                          选填
                        </span>
                      </label>
                      {room.rewardText?.trim() && (
                        <button
                          type="button"
                          disabled={savingReward}
                          onClick={() => void handleSaveReward('')}
                          className="text-[11px] font-medium text-[#8C7A6E] transition hover:text-rose-600"
                        >
                          清空奖励
                        </button>
                      )}
                    </div>

                    <p className="mb-2.5 text-[11px] leading-relaxed text-[#8C7A6E]">
                      {room.itemCount > 0
                        ? `仅通过上方分享链接 / 二维码进屋的访客，找齐全部 ${room.itemCount} 件物件后才会解锁奖励（从「世界」进入的陌生访客看不到）。`
                        : '屋内暂时还没有物件，先添加至少 1 件爱物后，凭上方链接进屋的访客才能找齐触发奖励。'}
                    </p>

                    <div className="flex items-center gap-2">
                      <div className="relative flex min-w-0 flex-1 items-center">
                        <input
                          value={rewardDraft}
                          maxLength={60}
                          onChange={(e) => {
                            setRewardDraft(e.target.value);
                            setSavedJustNow(false);
                            if (saveTip) setSaveTip('');
                            if (saveError) setSaveError('');
                          }}
                          placeholder="输入通关奖励，留空则不设奖励"
                          className="w-full rounded-xl border border-[#E2CEB3] bg-white py-2 pl-3 pr-9 text-xs text-[#3A2E28] outline-none transition focus:border-[#D97B66]"
                        />
                        <button
                          type="button"
                          onClick={handleRollRandomReward}
                          className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-lg text-[#C85D48] transition hover:bg-[#FDF0E8] active:scale-90"
                          title="换一个随机奖励"
                          aria-label="换一个随机奖励"
                        >
                          <motion.span
                            animate={{ rotate: rollSpinCount * 180 }}
                            transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                            className="inline-flex"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </motion.span>
                        </button>
                      </div>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        disabled={savingReward}
                        onClick={() => void handleSaveReward(rewardDraft)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-50 ${
                          savedJustNow
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-[#D97B66] hover:bg-[#C66A56]'
                        }`}
                      >
                        {savingReward ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>{savedJustNow ? '已保存' : '保存'}</span>
                      </motion.button>
                    </div>

                    <AnimatePresence mode="wait">
                      {(saveError || saveTip) && (
                        <motion.p
                          key={saveError || saveTip}
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          className={`mt-2 text-[11px] font-medium ${
                            saveError ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {saveError || saveTip}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {!isOwner && room.rewardText?.trim() && (
                  <div className="flex items-center gap-2 rounded-2xl border border-[#EADBC8] bg-[#FFF8F2] px-3.5 py-2.5 text-xs text-[#6C584C]">
                    <Gift className="h-4 w-4 shrink-0 text-[#D97B66]" />
                    <span>找齐屋里全部物件后，即可解锁屋主为你准备的神秘通关奖励</span>
                  </div>
                )}
              </div>
            ) : (
              /* Owner Completion Guestbook Tab */
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-2xl bg-[#FAF4EB] px-4 py-3 text-xs">
                  <span className="text-[#6C584C]">
                    已有 <strong className="text-sm text-[#D46B57]">{completionsCount}</strong> 位访客找齐全部物件
                  </span>
                  {room.rewardText?.trim() && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#C85D48]">
                      <Gift className="h-3 w-3" /> {room.rewardText}
                    </span>
                  )}
                </div>

                {loadingList ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#8C7A6E]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#D97B66]" />
                    <span>加载访客记录中…</span>
                  </div>
                ) : listError ? (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/70 py-8 text-center text-xs text-rose-600">
                    {listError}
                  </div>
                ) : completions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E2CEB3] py-10 text-center text-xs text-[#8C7A6E]">
                    <Sparkles className="mx-auto mb-2 h-5 w-5 text-[#D97B66]/70" />
                    <p>还没有访客完成探索</p>
                    <p className="mt-1 text-[11px]">把二维码或链接发给朋友，等TA找齐屋里的物件吧</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {completions.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-2xl border border-[#EADBC8] bg-[#FFFDF9] p-3.5 shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#3A2E28]">{rec.visitorName}</span>
                            {rec.claimCode && (
                              <span className="rounded-md bg-[#FDF0E8] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#C85D48]">
                                {rec.claimCode}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#9A897D]">{formatTime(rec.createdAt)}</span>
                        </div>

                        {rec.note && (
                          <p className="mt-1.5 rounded-xl bg-[#FAF4EB] px-2.5 py-1.5 text-xs text-[#5A4A40]">
                            “{rec.note}”
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#8C7A6E]">
                          {rec.topItemTitle ? (
                            <span>
                              在「{rec.topItemTitle}」前停留了 {rec.topItemSeconds} 秒
                            </span>
                          ) : (
                            <span>已看完全部物件</span>
                          )}
                          {rec.rewardSnapshot && (
                            <span className="font-medium text-[#C85D48]">
                              🎁 {rec.rewardSnapshot}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    <ImagePreviewModal image={posterPreview} onClose={() => setPosterPreview(null)} />
    </>
  );
};
