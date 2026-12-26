import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Loader2, MessageCircle, RefreshCw, Send, Trash2, X } from 'lucide-react';
import { AuthUser, RoomMessage } from '../types/room';
import { deleteRoomMessage, fetchRoomMessages, postRoomMessage } from '../utils/api';

const NAME_STORAGE_KEY = 'lovory_guestbook_name_v1';
const MAX_LEN = 80;

const AVATAR_COLORS = [
  '#E08A74',
  '#E5A25B',
  '#C98A5E',
  '#8FAE7B',
  '#7FA6A8',
  '#9A8FC0',
  '#D5879A',
  '#B58B6A',
];

function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function timeAgo(ts: number, now = Date.now()): string {
  const diff = Math.max(0, now - ts);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return '刚刚';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.floor(hour / 24);
  if (day < 7) return `${day} 天前`;
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return sameYear
    ? `${d.getMonth() + 1} 月 ${d.getDate()} 日`
    : `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

interface GuestbookPanelProps {
  open: boolean;
  onClose: () => void;
  roomId: string;
  roomName: string;
  shareToken: string | null;
  user: AuthUser | null;
  /** 屋主可移除任何一条留言，普通访客只能移除自己留下的 */
  canModerate: boolean;
  isDark: boolean;
  onNotify: (msg: string) => void;
  onCountChange?: (count: number) => void;
}

export const GuestbookPanel: React.FC<GuestbookPanelProps> = ({
  open,
  onClose,
  roomId,
  roomName,
  shareToken,
  user,
  canModerate,
  isDark,
  onNotify,
  onCountChange,
}) => {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [content, setContent] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const ink = isDark ? 'text-[#F7EFE7]' : 'text-[#3B2E27]';
  const subInk = isDark ? 'text-white/60' : 'text-[#8C7B70]';
  const rowIdle = isDark ? 'hover:bg-white/10' : 'hover:bg-black/5';
  const cardClass = isDark
    ? 'border-white/15 bg-[#221C2A]/95 text-[#F7EFE7]'
    : 'border-white/70 bg-[#FFFBF4]/95 text-[#3B2E27]';
  const noteClass = isDark
    ? 'border-white/10 bg-white/[0.06]'
    : 'border-[#F0E2D3] bg-[#FFFDF9]';
  const inputClass = isDark
    ? 'border-white/15 bg-white/10 text-white placeholder:text-white/40 focus:border-[#E08A74]'
    : 'border-[#E6D7C8] bg-white text-[#3B2E27] placeholder:text-[#A39286] focus:border-[#D97B66]';

  // Remember the guest's preferred display name locally so repeat visitors don't retype it.
  useEffect(() => {
    if (!open) return;
    let saved = '';
    try {
      saved = localStorage.getItem(NAME_STORAGE_KEY) || '';
    } catch {
      saved = '';
    }
    setAuthorName((cur) => cur || saved || user?.nickname || '');
    setPendingDeleteId(null);
    setFormError('');
  }, [open, user]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetchRoomMessages(roomId, shareToken);
      setMessages(res.messages || []);
      onCountChange?.(res.count ?? (res.messages || []).length);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '留言墙暂时没有回应');
    } finally {
      setLoading(false);
    }
  }, [roomId, shareToken, onCountChange]);

  useEffect(() => {
    if (!open) return;
    void loadMessages();
  }, [open, roomId, loadMessages]);

  const handleSubmit = async () => {
    const text = content.trim();
    if (!text) {
      setFormError('写点什么再贴上墙吧');
      return;
    }
    if (text.length > MAX_LEN) {
      setFormError(`留言最多 ${MAX_LEN} 个字`);
      return;
    }
    if (sending) return;
    setSending(true);
    setFormError('');
    try {
      const res = await postRoomMessage(roomId, {
        content: text,
        authorName: authorName.trim(),
        shareToken,
      });
      const msg = res.message;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [{ ...msg, canDelete: Boolean(msg.canDelete ?? user) }, ...prev];
      });
      setContent('');
      try {
        if (authorName.trim()) localStorage.setItem(NAME_STORAGE_KEY, authorName.trim());
      } catch {
        // ignore storage errors
      }
      if (res.duplicate) {
        onNotify('这句话刚刚已经贴上墙啦');
      } else {
        onNotify('留言已贴上祝福墙 ✨');
        const nextCount = res.count ?? messages.length + 1;
        onCountChange?.(nextCount);
      }
      listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '留言没贴上去，再试一次');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId: string) => {
    if (deletingId) return;
    setDeletingId(messageId);
    try {
      await deleteRoomMessage(roomId, messageId);
      setMessages((prev) => {
        const next = prev.filter((m) => m.id !== messageId);
        onCountChange?.(next.length);
        return next;
      });
      setPendingDeleteId(null);
      onNotify('已取下这条留言');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '没删掉，稍后再试');
      setPendingDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const canDeleteNote = (m: RoomMessage) => Boolean(canModerate || m.canDelete);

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
          aria-label="访客祝福墙"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pb-2 pt-3.5 sm:px-4">
            <div className="flex items-center gap-2">
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm"
                style={{ background: 'linear-gradient(135deg, #E58C73, #C96450)' }}
              >
                <MessageCircle className="h-4 w-4" />
              </span>
              <div className="leading-tight">
                <div className="flex items-center gap-1.5 font-serif text-[13px] font-bold">
                  访客祝福墙
                  <Heart className="h-3 w-3 fill-current text-[#E58C73]" />
                </div>
                <div className={`text-[10px] ${subInk}`}>
                  {roomName} · 来过的人，在这里留一句话
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${rowIdle}`}
              aria-label="收起留言墙"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Notes list */}
          <div
            ref={listRef}
            className="lovory-scroll min-h-[7rem] flex-1 space-y-2 overflow-y-auto px-3.5 py-1 sm:px-4"
          >
            {loading && messages.length === 0 && (
              <div className={`flex items-center justify-center gap-2 py-8 text-xs ${subInk}`}>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>正在把留言一条条贴上来…</span>
              </div>
            )}
            {!loading && loadError && messages.length === 0 && (
              <div className={`flex flex-col items-center gap-2 py-6 text-center text-xs ${subInk}`}>
                <span>{loadError}</span>
                <button
                  onClick={() => void loadMessages()}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${isDark ? 'border-white/15 hover:bg-white/10' : 'border-[#E6D7C8] hover:bg-black/5'}`}
                >
                  <RefreshCw className="h-3 w-3" />
                  再试一次
                </button>
              </div>
            )}
            {!loading && !loadError && messages.length === 0 && (
              <div className={`flex flex-col items-center gap-1.5 py-8 text-center`}>
                <span className="text-2xl">📮</span>
                <div className={`text-xs font-semibold ${ink}`}>这面墙还空着</div>
                <div className={`text-[11px] ${subInk}`}>来做第一个留下祝福的人吧</div>
              </div>
            )}
            {messages.map((m) => {
              const initial = (m.authorName || '访').trim().slice(0, 1);
              const confirming = pendingDeleteId === m.id;
              return (
                <div key={m.id} className={`rounded-2xl border px-3 py-2.5 ${noteClass}`}>
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm"
                      style={{ background: avatarColor(m.authorName || '访客') }}
                    >
                      {initial}
                    </span>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="flex items-center gap-1.5">
                        <span className={`truncate text-xs font-semibold ${ink}`}>
                          {m.authorName}
                        </span>
                        {m.fromOwner && (
                          <span className="shrink-0 rounded-full bg-[#E58C73]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#C96450]">
                            屋主
                          </span>
                        )}
                      </div>
                      <div className={`text-[10px] ${subInk}`}>{timeAgo(m.createdAt)}</div>
                    </div>
                    {canDeleteNote(m) && !confirming && (
                      <button
                        onClick={() => setPendingDeleteId(m.id)}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg opacity-45 transition hover:opacity-90 ${rowIdle}`}
                        title="取下这条留言"
                        aria-label="取下这条留言"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <p className={`mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed ${ink}`}>
                    {m.content}
                  </p>
                  {confirming && (
                    <div className="mt-2 flex items-center justify-end gap-1.5 text-[11px]">
                      <span className={`mr-auto ${subInk}`}>确定取下这条留言？</span>
                      <button
                        onClick={() => setPendingDeleteId(null)}
                        className={`rounded-full px-2.5 py-1 font-semibold transition ${rowIdle}`}
                      >
                        算了
                      </button>
                      <button
                        disabled={deletingId === m.id}
                        onClick={() => void handleDelete(m.id)}
                        className="rounded-full bg-[#C9564A] px-2.5 py-1 font-semibold text-white transition hover:brightness-105 disabled:opacity-60"
                      >
                        {deletingId === m.id ? '取下中…' : '取下'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Composer */}
          <div
            className={`shrink-0 space-y-2 border-t px-3.5 pb-3.5 pt-2.5 sm:px-4 ${isDark ? 'border-white/10' : 'border-[#F0E2D3]'}`}
          >
            <div className="flex items-center gap-2">
              <input
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                maxLength={16}
                placeholder="你的称呼（可不填）"
                aria-label="你的称呼"
                className={`min-w-0 flex-1 rounded-xl border px-2.5 py-1.5 text-[11px] outline-none transition ${inputClass}`}
              />
              <span className={`shrink-0 text-[10px] tabular-nums ${subInk}`}>
                {content.trim().length}/{MAX_LEN}
              </span>
            </div>
            <div className="flex items-end gap-2">
              <textarea
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (formError) setFormError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                rows={2}
                maxLength={MAX_LEN}
                placeholder={`想对「${roomName}」说什么？`}
                aria-label="留言内容"
                className={`min-w-0 flex-1 resize-none rounded-xl border px-3 py-2 text-xs leading-relaxed outline-none transition ${inputClass}`}
              />
              <button
                onClick={() => void handleSubmit()}
                disabled={!content.trim() || sending}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E0836D] to-[#D46B57] px-3.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>贴上墙</span>
              </button>
            </div>
            {formError && <p className="text-[11px] text-[#C9564A]">{formError}</p>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
