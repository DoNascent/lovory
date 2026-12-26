import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  ChevronDown,
  Hourglass,
  Loader2,
  LockOpen,
  MailOpen,
  PenLine,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { RoomCapsule } from '../types/room';
import { createRoomCapsule, deleteRoomCapsule, fetchRoomCapsules } from '../utils/api';

const MAX_TITLE = 24;
const MAX_CONTENT = 600;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

function formatDateInput(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Default unlock day: the same calendar day next year. */
function defaultUnlockDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return formatDateInput(d);
}

function minUnlockDate(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return formatDateInput(d);
}

function maxUnlockDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 10);
  return formatDateInput(d);
}

/** User picks a calendar day; the capsule unlocks at local midnight (00:00) that day. */
function parseUnlockDate(str: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
  if (!m) return null;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0).getTime();
  return Number.isFinite(t) ? t : null;
}

function countdownLabel(unlockAt: number, now: number): string {
  const diff = unlockAt - now;
  if (diff <= 0) return '已到开启时刻';
  const day = Math.floor(diff / 86_400_000);
  if (day >= 1) return `还有 ${day} 天`;
  const hour = Math.floor(diff / 3_600_000);
  if (hour >= 1) return `还有 ${hour} 小时`;
  return `还有 ${Math.max(1, Math.floor(diff / 60_000))} 分钟`;
}

function sortCapsules(list: RoomCapsule[]): RoomCapsule[] {
  return [...list].sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? 1 : -1;
    return a.unlocked ? b.unlockAt - a.unlockAt : a.unlockAt - b.unlockAt;
  });
}

interface TimeCapsulePanelProps {
  open: boolean;
  onClose: () => void;
  roomId: string;
  roomName: string;
  shareToken: string | null;
  /** 只有屋主可以封存 / 拆掉时间胶囊 */
  isOwner: boolean;
  isDark: boolean;
  onNotify: (msg: string) => void;
}

export const TimeCapsulePanel: React.FC<TimeCapsulePanelProps> = ({
  open,
  onClose,
  roomId,
  roomName,
  shareToken,
  isOwner,
  isDark,
  onNotify,
}) => {
  const [capsules, setCapsules] = useState<RoomCapsule[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [openedIds, setOpenedIds] = useState<Set<string>>(() => new Set());
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Composer (owner only)
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [dateStr, setDateStr] = useState(() => defaultUnlockDate());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const ink = isDark ? 'text-[#F7EFE7]' : 'text-[#3B2E27]';
  const subInk = isDark ? 'text-white/60' : 'text-[#8C7B70]';
  const rowIdle = isDark ? 'hover:bg-white/10' : 'hover:bg-black/5';
  const cardClass = isDark
    ? 'border-white/15 bg-[#221C2A]/95 text-[#F7EFE7]'
    : 'border-white/70 bg-[#FFFBF4]/95 text-[#3B2E27]';
  const sealedClass = isDark
    ? 'border-[#6B573F]/60 bg-gradient-to-br from-[#3A3126] to-[#2C251D]'
    : 'border-[#EAD6B8] bg-gradient-to-br from-[#FBF1E1] to-[#F3E2C8]';
  const openedClass = isDark
    ? 'border-white/10 bg-white/[0.06]'
    : 'border-[#F0E2D3] bg-[#FFFDF9]';
  const inputClass = isDark
    ? 'border-white/15 bg-white/10 text-white placeholder:text-white/40 focus:border-[#E08A74]'
    : 'border-[#E6D7C8] bg-white text-[#3B2E27] placeholder:text-[#A39286] focus:border-[#D97B66]';

  const loadCapsules = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setLoadError('');
      }
      try {
        const res = await fetchRoomCapsules(roomId, shareToken);
        setCapsules(sortCapsules(res.capsules || []));
      } catch (err) {
        if (!silent) setLoadError(err instanceof Error ? err.message : '时间胶囊暂时打不开');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [roomId, shareToken],
  );

  useEffect(() => {
    if (!open) return;
    setPendingDeleteId(null);
    setFormError('');
    setComposerOpen(false);
    setOpenedIds(new Set());
    setNow(Date.now());
    void loadCapsules();
  }, [open, roomId, loadCapsules]);

  // Tick the countdown every 30s while the panel is open, and silently re-sync so a capsule that
  // just reached its unlock day comes back with its content.
  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => {
      setNow(Date.now());
      void loadCapsules(true);
    }, 30_000);
    return () => window.clearInterval(t);
  }, [open, loadCapsules]);

  const sealedCount = useMemo(() => capsules.filter((c) => !c.unlocked).length, [capsules]);

  const resetComposer = () => {
    setTitle('');
    setContent('');
    setDateStr(defaultUnlockDate());
    setFormError('');
  };

  const handleSubmit = async () => {
    const t = title.trim();
    const body = content.trim();
    if (!t) {
      setFormError('给这封信起个标题吧');
      return;
    }
    if (!body) {
      setFormError('信里还没写内容呢');
      return;
    }
    const unlockAt = parseUnlockDate(dateStr);
    if (!unlockAt) {
      setFormError('请选一个解锁日期');
      return;
    }
    if (unlockAt < Date.now() + 60 * 60 * 1000) {
      setFormError('解锁日期要在未来（至少明天），时间胶囊是给未来看的');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setFormError('');
    try {
      const res = await createRoomCapsule(roomId, { title: t, content: body, unlockAt });
      setCapsules((prev) => sortCapsules([res.capsule, ...prev]));
      resetComposer();
      setComposerOpen(false);
      onNotify('已封存这封信，等那一天再来拆开 ✉️');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '封存失败，稍后再试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (capsuleId: string) => {
    if (deletingId) return;
    setDeletingId(capsuleId);
    try {
      await deleteRoomCapsule(roomId, capsuleId);
      setCapsules((prev) => prev.filter((c) => c.id !== capsuleId));
      setPendingDeleteId(null);
      onNotify('已拆掉这封时间胶囊');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '没删掉，稍后再试');
      setPendingDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const toggleOpen = (id: string) => {
    setOpenedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const deleteConfirmRow = (c: RoomCapsule) =>
    pendingDeleteId === c.id ? (
      <div className="mt-2 flex items-center justify-end gap-1.5 px-1 text-[11px]">
        <span className={`mr-auto ${subInk}`}>确定拆掉这封时间胶囊？</span>
        <button
          onClick={() => setPendingDeleteId(null)}
          className={`rounded-full px-2.5 py-1 font-semibold transition ${rowIdle}`}
        >
          算了
        </button>
        <button
          disabled={deletingId === c.id}
          onClick={() => void handleDelete(c.id)}
          className="rounded-full bg-[#C9564A] px-2.5 py-1 font-semibold text-white transition hover:brightness-105 disabled:opacity-60"
        >
          {deletingId === c.id ? '拆掉中…' : '拆掉'}
        </button>
      </div>
    ) : null;

  const waxSeal = (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-[#FFF4E4] shadow-[0_3px_8px_rgba(120,60,40,0.28),inset_0_1px_2px_rgba(255,255,255,0.35)] ring-2 ring-[#A94F3C]/30"
      style={{ background: 'radial-gradient(circle at 35% 30%, #E08A72, #B7503C 72%)' }}
      aria-hidden
    >
      封
    </span>
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          className={`fixed inset-x-0 bottom-[5rem] z-30 mx-auto flex max-h-[calc(100dvh-7.5rem)] w-[min(92vw,400px)] flex-col overflow-hidden rounded-3xl border shadow-paper backdrop-blur-xl sm:bottom-[5.4rem] ${cardClass}`}
          role="dialog"
          aria-label="时间胶囊"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pb-2 pt-3.5 sm:px-4">
            <div className="flex items-center gap-2">
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm"
                style={{ background: 'linear-gradient(135deg, #DDA45F, #B8743E)' }}
              >
                <Hourglass className="h-4 w-4" />
              </span>
              <div className="leading-tight">
                <div className="font-serif text-[13px] font-bold">时间胶囊</div>
                <div className={`text-[10px] ${subInk}`}>
                  {roomName} · 把想说的话封存起来，交给未来的某一天
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${rowIdle}`}
              aria-label="收起时间胶囊"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Body */}
          <div className="lovory-scroll min-h-[7rem] flex-1 space-y-2 overflow-y-auto px-3.5 pb-3 pt-1 sm:px-4">
            {loading && capsules.length === 0 && (
              <div className={`flex items-center justify-center gap-2 py-8 text-xs ${subInk}`}>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>正在翻开小屋的信匣…</span>
              </div>
            )}
            {!loading && loadError && capsules.length === 0 && (
              <div className={`flex flex-col items-center gap-2 py-6 text-center text-xs ${subInk}`}>
                <span>{loadError}</span>
                <button
                  onClick={() => void loadCapsules()}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${isDark ? 'border-white/15 hover:bg-white/10' : 'border-[#E6D7C8] hover:bg-black/5'}`}
                >
                  <RefreshCw className="h-3 w-3" />
                  再试一次
                </button>
              </div>
            )}
            {!loading && !loadError && capsules.length === 0 && (
              <div className="flex flex-col items-center gap-1.5 py-8 text-center">
                <span className="text-2xl">✉️</span>
                <div className={`text-xs font-semibold ${ink}`}>信匣还空着</div>
                <div className={`text-[11px] ${subInk}`}>
                  {isOwner
                    ? '写一封给未来的信吧，到那天访客也能一起拆开'
                    : '屋主还没有封存时间胶囊，改天再来看看'}
                </div>
              </div>
            )}

            {capsules.map((c) => {
              const isOpen = openedIds.has(c.id);
              const confirming = pendingDeleteId === c.id;
              if (!c.unlocked) {
                return (
                  <div key={c.id}>
                    <div className={`rounded-2xl border px-3 py-2.5 ${sealedClass}`}>
                      <div className="flex items-start gap-2.5">
                        {waxSeal}
                        <div className="min-w-0 flex-1">
                          <div className={`truncate font-serif text-[13px] font-bold ${ink}`}>
                            {c.title}
                          </div>
                          <div className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] ${subInk}`}>
                            <span>{formatDate(c.unlockAt)} 解锁</span>
                            <span className="rounded-full bg-[#C96450]/15 px-1.5 py-0.5 font-semibold text-[#B4553F]">
                              {countdownLabel(c.unlockAt, now)}
                            </span>
                          </div>
                        </div>
                        {c.canDelete && !confirming && (
                          <button
                            onClick={() => setPendingDeleteId(c.id)}
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg opacity-45 transition hover:opacity-90 ${rowIdle}`}
                            title="拆掉这封时间胶囊"
                            aria-label="拆掉这封时间胶囊"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      {deleteConfirmRow(c)}
                    </div>
                  </div>
                );
              }
              return (
                <div key={c.id}>
                  <div className={`overflow-hidden rounded-2xl border ${openedClass}`}>
                    <div className="flex items-center gap-2.5 px-3 py-2.5">
                      <button
                        onClick={() => toggleOpen(c.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        aria-expanded={isOpen}
                      >
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                          style={{ background: 'linear-gradient(135deg, #E8B36B, #C9813F)' }}
                        >
                          <MailOpen className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate font-serif text-[13px] font-bold ${ink}`}>
                            {c.title}
                          </span>
                          <span className={`mt-0.5 flex items-center gap-1.5 text-[10px] ${subInk}`}>
                            <span className="rounded-full bg-[#7FAE7B]/20 px-1.5 py-0.5 font-semibold text-[#4F7D4C]">
                              已开启
                            </span>
                            <span>{formatDate(c.unlockAt)}</span>
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 opacity-50 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {c.canDelete && !confirming && (
                        <button
                          onClick={() => setPendingDeleteId(c.id)}
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg opacity-45 transition hover:opacity-90 ${rowIdle}`}
                          title="拆掉这封时间胶囊"
                          aria-label="拆掉这封时间胶囊"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25 }}
                          className="overflow-hidden"
                        >
                          <div
                            className={`mx-3 mb-3 rounded-xl border border-dashed px-3 pb-2.5 pt-3 ${
                              isDark
                                ? 'border-white/15 bg-white/[0.04]'
                                : 'border-[#E7D5BE] bg-[#FFFBF3]'
                            }`}
                          >
                            <p className={`whitespace-pre-wrap break-words text-[13px] leading-relaxed ${ink}`}>
                              {c.content || '（这封信的内容暂时没能取回来）'}
                            </p>
                            <div className={`mt-2 text-right text-[10px] ${subInk}`}>
                              —— {c.authorName || '屋主'} · {formatDate(c.unlockAt)}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <div className="px-3">{deleteConfirmRow(c)}</div>
                  </div>
                </div>
              );
            })}

            {/* Owner: open composer */}
            {isOwner && !composerOpen && (
              <button
                onClick={() => {
                  resetComposer();
                  setComposerOpen(true);
                }}
                className={`flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed px-3 py-2.5 text-xs font-semibold transition ${
                  isDark
                    ? 'border-white/20 text-[#F0C08A] hover:bg-white/5'
                    : 'border-[#DDBE94] text-[#B0703C] hover:bg-[#FBF1E1]/70'
                }`}
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>封存一封新信</span>
              </button>
            )}

            {/* Owner: composer */}
            {isOwner && composerOpen && (
              <div
                className={`space-y-2 rounded-2xl border p-3 ${
                  isDark ? 'border-white/15 bg-white/[0.05]' : 'border-[#EAD6B8] bg-[#FBF6EE]'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <PenLine className="h-3.5 w-3.5 text-[#C96450]" />
                  <span className={`text-xs font-bold ${ink}`}>封存一封给未来的信</span>
                </div>
                <input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formError) setFormError('');
                  }}
                  maxLength={MAX_TITLE}
                  placeholder="给这封信起个标题（最多 24 字）"
                  aria-label="时间胶囊标题"
                  className={`w-full rounded-xl border px-2.5 py-2 text-xs outline-none transition ${inputClass}`}
                />
                <textarea
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    if (formError) setFormError('');
                  }}
                  rows={4}
                  maxLength={MAX_CONTENT}
                  placeholder="写点什么，封存给未来的某一天…"
                  aria-label="时间胶囊内容"
                  className={`w-full resize-none rounded-xl border px-3 py-2 text-xs leading-relaxed outline-none transition ${inputClass}`}
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#C96450]" />
                    <input
                      type="date"
                      value={dateStr}
                      min={minUnlockDate()}
                      max={maxUnlockDate()}
                      onChange={(e) => {
                        setDateStr(e.target.value);
                        if (formError) setFormError('');
                      }}
                      aria-label="解锁日期"
                      className={`min-w-0 rounded-xl border px-2 py-1.5 text-[11px] outline-none transition ${inputClass}`}
                    />
                  </div>
                  <span className={`shrink-0 text-[10px] tabular-nums ${subInk}`}>
                    {content.trim().length}/{MAX_CONTENT}
                  </span>
                </div>
                <p className={`text-[10px] leading-relaxed ${subInk}`}>
                  到那天 00:00 之后，来这间屋的人就能一起拆开它。在那之前，连你自己也看不到内容。
                </p>
                {formError && <p className="text-[11px] text-[#C9564A]">{formError}</p>}
                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    onClick={() => {
                      setComposerOpen(false);
                      setFormError('');
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${rowIdle}`}
                  >
                    取消
                  </button>
                  <button
                    onClick={() => void handleSubmit()}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>封存这封信</span>
                  </button>
                </div>
              </div>
            )}

            {sealedCount > 0 && (
              <div className={`flex items-center justify-center gap-1 pt-1 text-[10px] ${subInk}`}>
                <LockOpen className="h-3 w-3" />
                <span>还有 {sealedCount} 封信封存在时间里，到了日子会自动打开</span>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
