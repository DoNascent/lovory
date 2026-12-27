import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Compass,
  Gift,
  Heart,
  ImageDown,
  Loader2,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { AuthUser, LOVE_TARGET_META, RoomCompletionRecord, RoomData } from '../types/room';
import { recordRoomCompletion } from '../utils/api';
import { GeneratedImageResult, generateRewardVoucher } from '../utils/postcard';
import { ImagePreviewModal } from './ImagePreviewModal';

export interface DwellReceipt {
  itemTitle: string;
  seconds: number;
}

interface MemoryLetterModalProps {
  open: boolean;
  room: RoomData;
  user: AuthUser | null;
  shareToken: string | null;
  hasLiked: boolean;
  canLike: boolean;
  receipt: DwellReceipt | null;
  completion: RoomCompletionRecord | null;
  onRecordedCompletion: (rec: RoomCompletionRecord, nextCount: number) => void;
  onClose: () => void;
  onLike: () => void;
  onReExplore: () => void;
  onGoLobby: () => void;
  onNotify: (msg: string) => void;
}

export const MemoryLetterModal: React.FC<MemoryLetterModalProps> = ({
  open,
  room,
  user,
  shareToken,
  hasLiked,
  canLike,
  receipt,
  completion,
  onRecordedCompletion,
  onClose,
  onLike,
  onReExplore,
  onGoLobby,
  onNotify,
}) => {
  const [visitorName, setVisitorName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savingVoucher, setSavingVoucher] = useState(false);
  const [skippedSignIn, setSkippedSignIn] = useState(false);
  const [previewImage, setPreviewImage] = useState<(GeneratedImageResult & { title?: string }) | null>(null);
  const [error, setError] = useState('');
  const inFlightRef = useRef<Promise<RoomCompletionRecord | null> | null>(null);
  const isBusy = submitting || savingVoucher;

  useEffect(() => {
    if (open) {
      setVisitorName((prev) => prev || user?.nickname || '');
      setError('');
      setSkippedSignIn(false);
    }
  }, [open, user?.nickname]);

  const meta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
  const closingText =
    room.closingNote?.trim() ||
    room.subtitle?.trim() ||
    '谢谢你认真看完了这间屋子里的每一件珍藏。';
  const hasReward = Boolean(room.rewardText?.trim() && (room.viaShareLink || room.isOwner));
  const receiptText = receipt
    ? `你来过这间屋子，在「${receipt.itemTitle}」前停留了 ${receipt.seconds} 秒`
    : undefined;

  const ensureRecordedCompletion = async (
    customName?: string,
    customNote?: string,
  ): Promise<RoomCompletionRecord | null> => {
    if (completion) return completion;
    if (inFlightRef.current) return inFlightRef.current;

    const req = recordRoomCompletion(room.id, {
      visitorName: (customName ?? visitorName).trim() || '匿名访客',
      note: (customNote ?? note).trim(),
      topItemTitle: receipt?.itemTitle || '',
      topItemSeconds: receipt?.seconds || 0,
      shareToken,
    })
      .then((res) => {
        onRecordedCompletion(res.completion, res.completionsCount);
        return res.completion;
      })
      .catch((err) => {
        setError((err as Error).message || '登记失败，请稍后重试');
        return null;
      })
      .finally(() => {
        inFlightRef.current = null;
      });

    inFlightRef.current = req;
    return req;
  };

  const handleSubmitSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy || completion) return;
    setSubmitting(true);
    setError('');
    try {
      const rec = await ensureRecordedCompletion(visitorName, note);
      if (rec) {
        onNotify(
          hasReward
            ? `已登记留名并解锁兑奖码 ${rec.claimCode}！可保存凭证图找屋主兑现`
            : '已成功签到留名，屋主将看到你的来访记录',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveVoucher = async () => {
    if (isBusy) return;
    setSavingVoucher(true);
    setError('');
    try {
      // Automatically record completion (named if filled, else anonymous) so count increments & claimCode is authentic!
      const rec = completion || (await ensureRecordedCompletion(visitorName, note));
      if (hasReward && !rec) {
        onNotify('登记通关记录失败，暂未生成兑奖凭证，请稍后再试');
        return;
      }
      const generated = generateRewardVoucher(room, {
        visitorName: rec?.visitorName || visitorName.trim() || '匿名访客',
        claimCode: rec?.claimCode,
        receiptText,
      });
      if (generated) {
        setPreviewImage({
          ...generated,
          title: hasReward ? '专属通关兑奖凭证' : '通关纪念凭证',
        });
      } else {
        onNotify('生成凭证图失败，请稍后再试');
      }
    } finally {
      setSavingVoucher(false);
    }
  };

  return (
    <>
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1612]/60 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="paper-card lovory-scroll relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E5D3BC] bg-[#FFFDF8] p-6 text-center shadow-paper sm:p-7"
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ type: 'spring', stiffness: 280, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#8C7A6E] transition hover:bg-[#EFE3D1]/70 hover:text-[#3A2E28]"
              aria-label="关闭通关信笺"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Warm wax-seal emblem */}
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#E2856D] to-[#C85A48] text-white shadow-[0_8px_20px_-4px_rgba(200,90,72,0.45)]">
              {hasReward ? <Gift className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
            </div>

            <div className="text-[11px] font-semibold tracking-[0.18em] text-[#C66B57]">
              已找齐全部 {room.items.length} 件珍藏
            </div>

            <h2 className="mt-1 font-serif text-2xl font-bold text-[#3A2E28]">{room.name}</h2>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#EADBC8] bg-[#FAF3E8] px-2.5 py-0.5 text-[11px] font-medium text-[#7E6C60]">
                <span>{meta.emoji}</span>
                <span>{meta.label}</span>
                <span>·</span>
                <span>屋主 {room.ownerNickname || '官方'}</span>
              </span>
              {(room.completionsCount || 0) > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F5EAE0] px-2.5 py-0.5 text-[11px] font-medium text-[#8C7062]">
                  <Users className="h-3 w-3 text-[#D46B57]" />
                  <span>已有 {room.completionsCount} 人看完全屋</span>
                </span>
              )}
            </div>

            {/* Owner's Closing Letter */}
            <div className="my-4 rounded-2xl border border-[#EFE2D0] bg-[#FAF4EA]/80 px-4 py-4">
              <p className="font-serif text-[15px] leading-7 text-[#3A2E28]">「{closingText}」</p>
              {receipt && (
                <p className="mt-2 text-[11px] text-[#8C7A6E]">
                  回执：你在「
                  <span className="font-semibold text-[#5A4A40]">{receipt.itemTitle}</span>」前停留了{' '}
                  <span className="font-mono font-semibold text-[#C66B57]">{receipt.seconds}</span> 秒
                </p>
              )}
            </div>

            {/* Owner Reward Ticket (Shown when owner configured a reward!) */}
            {hasReward && (
              <div className="mb-4 rounded-2xl border-2 border-dashed border-[#E4A58E] bg-gradient-to-br from-[#FFF9F4] to-[#FDEEE4] p-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C85D48]">
                    <Gift className="h-3.5 w-3.5" />
                    <span>
                      {room.isOwner && !room.viaShareLink
                        ? '通关奖励预览（仅凭分享链接进屋可见）'
                        : '屋主为你准备的通关奖励'}
                    </span>
                  </span>
                  {completion?.claimCode && (
                    <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#C85D48] shadow-sm">
                      {completion.claimCode}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 font-serif text-xl font-bold text-[#3A2E28]">
                  {room.rewardText}
                </div>
                <p className="mt-1 text-[11px] text-[#8C7062]">
                  免登录即可留名登记，保存下方兑奖凭证图发给屋主即可兑现
                </p>
              </div>
            )}

            {/* Stage 1: Zero-Login Visitor Sign-In (only 1 primary + 1 lightweight skip button, zero hesitation!) */}
            {!completion && !skippedSignIn ? (
              <form
                onSubmit={handleSubmitSignIn}
                className="rounded-2xl border border-[#EADBC8] bg-white/80 p-3.5 text-left"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3A2E28]">
                    {hasReward ? '免登录留名领取兑奖凭证' : '留个名字给屋主'}
                  </span>
                  <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                    选填 · 无需登录
                  </span>
                </div>
                <div className="space-y-2">
                  <input
                    value={visitorName}
                    maxLength={20}
                    onChange={(e) => setVisitorName(e.target.value)}
                    placeholder="写下你的名字或称呼（不填则匿名记录）"
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-xs text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                  <input
                    value={note}
                    maxLength={100}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="顺便留一句想对屋主说的话（选填）"
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-xs text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                </div>
                {error && <p className="mt-1.5 text-[11px] text-rose-600">{error}</p>}
                <button
                  type="submit"
                  disabled={isBusy}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E2856D] to-[#D46755] py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>{hasReward ? '签到留名 · 领取兑奖凭证' : '签到留名 · 告诉屋主我来过'}</span>
                </button>
                <div className="mt-2 text-center">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setSkippedSignIn(true)}
                    className="rounded-full px-3 py-1 text-[11px] font-medium text-[#8C7A6E] transition hover:bg-black/5 hover:text-[#3A2E28]"
                  >
                    {hasReward ? '暂不领奖 / 我已领过' : '暂不留名，跳过'}
                  </button>
                </div>
              </form>
            ) : (
              /* Stage 2: Post sign-in / skip actions */
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
              >
                {completion && (
                  <div className="mb-4 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-left text-xs text-emerald-800">
                    <div className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        已以「<strong>{completion.visitorName}</strong>」记入屋主访客榜
                      </span>
                    </div>
                    {hasReward && completion.claimCode && (
                      <span className="font-mono text-[11px] font-bold text-emerald-700">
                        {completion.claimCode}
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  {completion ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveVoucher()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#3A2E28] px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#2B221E] disabled:opacity-50"
                      >
                        {savingVoucher ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ImageDown className="h-3.5 w-3.5 shrink-0 text-[#F29F80]" />
                        )}
                        <span className="truncate">{hasReward ? '保存兑奖凭证' : '保存纪念凭证'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onGoLobby}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#DFCBB3] bg-[#FAF4EB] px-3 py-2.5 text-xs font-bold text-[#3A2E28] transition hover:bg-[#F3E7D7]"
                      >
                        <Compass className="h-3.5 w-3.5 shrink-0 text-[#D97B66]" />
                        <span>返回世界</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoLobby}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#E2856D] to-[#D46755] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105"
                    >
                      <Compass className="h-3.5 w-3.5 shrink-0" />
                      <span>返回世界</span>
                    </button>
                  )}

                  <div className="flex items-center justify-center gap-2 pt-0.5">
                    {canLike && (
                      <button
                        type="button"
                        onClick={onLike}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                          hasLiked
                            ? 'border-rose-200 bg-rose-50 text-rose-600'
                            : 'border-[#E6D6C2] bg-white text-[#5A4A40] hover:bg-[#FAF2E8]'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${hasLiked ? 'fill-current text-rose-500' : 'text-[#D97B66]'}`} />
                        <span>{hasLiked ? '已点赞' : '点个赞'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onReExplore}
                      className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium text-[#7E6C60] transition hover:bg-[#EFE3D1]/70 hover:text-[#3A2E28]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>再逛一遍</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    <ImagePreviewModal image={previewImage} onClose={() => setPreviewImage(null)} />
    </>
  );
};
