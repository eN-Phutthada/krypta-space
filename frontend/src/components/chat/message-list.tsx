'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  AtSign,
  Check,
  Hash,
  MessageSquare,
  Pencil,
  Reply,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, MessageReaction, ReadReceipt } from '@/types/api';
import {
  formatDateSeparator,
  formatDateTime,
  formatMessageTimestamp,
  formatTime,
  getCalendarDayKey,
} from '@/lib/format';
import { EmptyState, ErrorBanner, Skeleton, UserAvatar } from '@/components/ui';
import { AttachmentPreview } from './attachment-preview';
import type { TimelineItem } from './types';

const GROUP_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const NEAR_BOTTOM_THRESHOLD = 96;
const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '🙏'] as const;

export interface GroupedReaction {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  userIds: string[];
}

export function groupReactions(
  reactions: MessageReaction[] = [],
  currentUserId?: string | null
): GroupedReaction[] {
  const map = new Map<string, GroupedReaction>();

  for (const r of reactions) {
    const existing = map.get(r.emoji);
    if (existing) {
      existing.count += 1;
      existing.userIds.push(r.user_id);
      if (currentUserId && r.user_id === currentUserId) {
        existing.reactedByMe = true;
      }
    } else {
      map.set(r.emoji, {
        emoji: r.emoji,
        count: 1,
        reactedByMe: Boolean(currentUserId && r.user_id === currentUserId),
        userIds: [r.user_id],
      });
    }
  }

  return Array.from(map.values());
}

interface MessageListProps {
  roomId: string;
  roomName?: string;
  isGroup: boolean;
  token: string | null;
  readReceipts: ReadReceipt[];
  timelineItems: TimelineItem[];
  currentUserId: string | null;
  userNameMap: Map<string, string>;
  userAvatarMap?: Map<string, { avatarUrl: string | null; cacheKey: string | null }>;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  hasMore: boolean;
  isLoadingOlder: boolean;
  isEditingPending: boolean;
  isDeletingPending: boolean;
  canManageMessages?: boolean;
  serverOwnerId?: string | null;
  onLoadOlder: () => void;
  onRetry: () => void;
  onReplyMessage: (message: ChatMessage) => void;
  onEditMessage: (messageId: string, content: string) => Promise<void> | void;
  onDeleteMessage: (messageId: string) => Promise<void> | void;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void> | void;
  onResetMutations: () => void;
  onSelectUser?: (userId: string) => void;
  onContextMenuUser?: (userId: string, e: React.MouseEvent) => void;
}

export function MessageList({
  roomId,
  roomName,
  isGroup,
  token,
  readReceipts,
  timelineItems,
  currentUserId,
  userNameMap,
  userAvatarMap,
  isLoading,
  isError,
  error,
  hasMore,
  isLoadingOlder,
  isEditingPending,
  isDeletingPending,
  canManageMessages = false,
  serverOwnerId = null,
  onLoadOlder,
  onRetry,
  onReplyMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
  onResetMutations,
  onSelectUser,
  onContextMenuUser,
}: MessageListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<string | null>(null);
  const [customEmoji, setCustomEmoji] = useState('');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [scrollNotice, setScrollNotice] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingScrollTargetRef = useRef<string | null>(null);
  const autoLoadAttemptsRef = useRef<number>(0);
  const isNearBottomRef = useRef(true);
  const prevRoomIdRef = useRef<string>(roomId);
  const prevLengthRef = useRef<number>(0);
  const prevLatestIdRef = useRef<string | null>(null);

  const otherReadReceipts = useMemo(
    () => readReceipts.filter((r) => r.user_id !== currentUserId && Boolean(r.last_read_message_id)),
    [readReceipts, currentUserId]
  );

  // Map each message_id to the list of other users whose reading cursor is at that message (Messenger style)
  const readersByMessageId = useMemo(() => {
    const map = new Map<string, ReadReceipt[]>();
    if (!currentUserId || otherReadReceipts.length === 0) return map;

    for (const receipt of otherReadReceipts) {
      if (!receipt.last_read_message_id) continue;
      for (let i = timelineItems.length - 1; i >= 0; i -= 1) {
        const item = timelineItems[i];
        if (item.kind !== 'message') continue;
        const m = item.msg;
        if (m.status === 'DELETED' || !m.visible_flags) continue;
        if (m.sender_id === receipt.user_id) continue;
        if (m.message_id <= receipt.last_read_message_id) {
          const list = map.get(m.message_id) ?? [];
          list.push(receipt);
          map.set(m.message_id, list);
          break;
        }
      }
    }
    return map;
  }, [timelineItems, currentUserId, otherReadReceipts]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    bottomAnchorRef.current?.scrollIntoView({ behavior, block: 'end' });
    setUnreadCount(0);
    setIsNearBottom(true);
    isNearBottomRef.current = true;
  }, []);

  const showTransientNotice = useCallback((message: string, autoClearMs = 3000) => {
    setScrollNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    if (autoClearMs > 0) {
      noticeTimerRef.current = setTimeout(() => {
        setScrollNotice((prev) => (prev === message ? null : prev));
      }, autoClearMs);
    }
  }, []);

  const focusMessageElement = useCallback((el: HTMLElement, targetMessageId: string) => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(targetMessageId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedId((prev) => (prev === targetMessageId ? null : prev));
    }, 1600);
  }, []);

  const scrollToMessage = useCallback(
    (targetMessageId: string) => {
      const container = scrollContainerRef.current;
      if (!container) return;

      const el = container.querySelector<HTMLElement>(`[data-message-id="${targetMessageId}"]`);
      if (el) {
        pendingScrollTargetRef.current = null;
        autoLoadAttemptsRef.current = 0;
        setScrollNotice(null);
        focusMessageElement(el, targetMessageId);
        return;
      }

      if (hasMore) {
        pendingScrollTargetRef.current = targetMessageId;
        autoLoadAttemptsRef.current = 1;
        showTransientNotice('กำลังโหลดประวัติเพื่อไปยังข้อความต้นฉบับ...', 0);
        if (!isLoadingOlder) {
          onLoadOlder();
        }
      } else {
        showTransientNotice('ไม่พบข้อความต้นฉบับในประวัติห้องนี้');
      }
    },
    [focusMessageElement, hasMore, isLoadingOlder, onLoadOlder, showTransientNotice]
  );

  // Reset inline states & scroll state on room change
  useEffect(() => {
    setEditingId(null);
    setEditingText('');
    setConfirmDeleteId(null);
    setReactionPickerMessageId(null);
    setCustomEmoji('');
    setHighlightedId(null);
    setUnreadCount(0);
    setScrollNotice(null);
    setIsNearBottom(true);
    pendingScrollTargetRef.current = null;
    autoLoadAttemptsRef.current = 0;
    isNearBottomRef.current = true;
    prevRoomIdRef.current = roomId;
    prevLengthRef.current = 0;
    prevLatestIdRef.current = null;
  }, [roomId]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!reactionPickerMessageId) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-reaction-picker-root]')) {
        setReactionPickerMessageId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReactionPickerMessageId(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [reactionPickerMessageId]);

  // Resolve pending scroll target after older messages are loaded
  useEffect(() => {
    const targetId = pendingScrollTargetRef.current;
    if (!targetId || isLoadingOlder) return;

    const container = scrollContainerRef.current;
    const el = container?.querySelector<HTMLElement>(`[data-message-id="${targetId}"]`);
    if (el) {
      pendingScrollTargetRef.current = null;
      autoLoadAttemptsRef.current = 0;
      setScrollNotice(null);
      focusMessageElement(el, targetId);
      return;
    }

    if (hasMore && autoLoadAttemptsRef.current < 5) {
      autoLoadAttemptsRef.current += 1;
      onLoadOlder();
      return;
    }

    pendingScrollTargetRef.current = null;
    autoLoadAttemptsRef.current = 0;
    showTransientNotice(
      hasMore
        ? 'ข้อความต้นฉบับอยู่ลึกกว่านี้ กด "โหลดข้อความเก่ากว่า" ด้านบนเพื่อดูต่อ'
        : 'ไม่พบข้อความต้นฉบับในประวัติห้องนี้'
    );
  }, [timelineItems, isLoadingOlder, hasMore, onLoadOlder, focusMessageElement, showTransientNotice]);

  // Smart auto-scroll & unread indicator (ignores prepended older messages)
  useEffect(() => {
    if (isLoading) return;

    const prevLen = prevLengthRef.current;
    const nextLen = timelineItems.length;
    prevLengthRef.current = nextLen;

    if (nextLen === 0) return;

    const latestItem = timelineItems[nextLen - 1];
    const latestId =
      latestItem?.kind === 'message' ? latestItem.msg.message_id : latestItem?.notice.id ?? null;

    if (prevLen === 0) {
      prevLatestIdRef.current = latestId;
      scrollToBottom('auto');
      return;
    }

    const hasNewAtBottom = latestId !== null && latestId !== prevLatestIdRef.current;
    prevLatestIdRef.current = latestId;

    if (hasNewAtBottom && nextLen > prevLen) {
      const addedCount = nextLen - prevLen;
      const sentByMe =
        latestItem?.kind === 'message' && latestItem.msg.sender_id === currentUserId;

      if (sentByMe || isNearBottomRef.current) {
        scrollToBottom('smooth');
      } else {
        setUnreadCount((c) => c + addedCount);
      }
    }
  }, [timelineItems, isLoading, currentUserId, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom <= NEAR_BOTTOM_THRESHOLD;
    isNearBottomRef.current = near;
    setIsNearBottom(near);
    if (near && unreadCount > 0) {
      setUnreadCount(0);
    }
  };

  const submitEdit = async (messageId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed || isEditingPending) return;
    await onEditMessage(messageId, trimmed);
    setEditingId(null);
    setEditingText('');
  };

  const confirmDelete = async (messageId: string) => {
    if (isDeletingPending) return;
    await onDeleteMessage(messageId);
    if (confirmDeleteId === messageId) setConfirmDeleteId(null);
    if (editingId === messageId) {
      setEditingId(null);
      setEditingText('');
    }
  };

  const displayRoomTitle = roomName || 'ห้องสนทนา';

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-dc-canvas">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        role="log"
        aria-live="polite"
        aria-label="รายการข้อความสนทนา"
        className="chat-scroll h-full overflow-y-auto py-4"
      >
        {isLoading ? (
          <div className="space-y-5 px-4 sm:px-5" aria-label="กำลังโหลดข้อความ">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-start gap-4">
                <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2 pt-0.5">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                  <Skeleton className={`h-4 ${i % 2 === 0 ? 'w-3/4' : 'w-1/2'}`} />
                  {i % 2 === 0 ? <Skeleton className="h-4 w-2/5" /> : null}
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="mx-auto max-w-2xl px-4 py-6">
            <ErrorBanner title="โหลดข้อความไม่สำเร็จ" error={error} onRetry={onRetry} />
          </div>
        ) : timelineItems.length === 0 ? (
          <div className="flex h-full flex-col justify-end px-5 pb-6">
            <div className="max-w-lg">
              <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-dc-hover text-dc-primary">
                {isGroup ? (
                  <Hash className="h-9 w-9" strokeWidth={2} />
                ) : (
                  <AtSign className="h-9 w-9" strokeWidth={2} />
                )}
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-dc-primary">
                ยินดีต้อนรับสู่ {isGroup ? `#${displayRoomTitle}` : displayRoomTitle}!
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-dc-muted">
                นี่คือจุดเริ่มต้นของการสนทนาในห้องนี้ พิมพ์ข้อความด้านล่างเพื่อเริ่มพูดคุย
                ข้อความทั้งหมดจะถูกเข้ารหัสด้วย pgcrypto ก่อนจัดเก็บ
              </p>
            </div>
          </div>
        ) : (
          <div className="pb-2">
            {/* Channel Welcome Banner at the very top of history */}
            {!hasMore ? (
              <div className="mb-6 border-b border-dc-border/60 px-4 pb-6 pt-2 sm:px-5">
                <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-dc-hover text-dc-primary">
                  {isGroup ? (
                    <Hash className="h-9 w-9" strokeWidth={2} />
                  ) : (
                    <MessageSquare className="h-8 w-8" strokeWidth={2} />
                  )}
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-dc-primary">
                  ยินดีต้อนรับสู่ {isGroup ? `#${displayRoomTitle}` : displayRoomTitle}!
                </h2>
                <p className="mt-1 text-sm text-dc-muted">
                  นี่คือจุดเริ่มต้นของประวัติการสนทนาในห้องนี้
                </p>
              </div>
            ) : (
              <div className="mb-4 flex justify-center px-4">
                <button
                  type="button"
                  disabled={isLoadingOlder}
                  onClick={onLoadOlder}
                  className="cursor-pointer rounded-full bg-dc-hover px-4 py-1.5 text-xs font-semibold text-dc-normal transition-colors hover:bg-dc-selected hover:text-dc-primary disabled:opacity-50"
                >
                  {isLoadingOlder ? 'กำลังโหลดข้อความเก่า...' : 'โหลดข้อความเก่ากว่า'}
                </button>
              </div>
            )}

            {timelineItems.map((item, idx) => {
              const prevItem = idx > 0 ? timelineItems[idx - 1] : null;
              const currentDayKey = getCalendarDayKey(new Date(item.timestamp));
              const prevDayKey = prevItem ? getCalendarDayKey(new Date(prevItem.timestamp)) : null;
              const showDateSeparator = idx === 0 || currentDayKey !== prevDayKey;

              if (item.kind === 'notice') {
                return (
                  <div key={item.notice.id}>
                    {showDateSeparator ? (
                      <DateSeparator label={formatDateSeparator(new Date(item.timestamp))} />
                    ) : null}
                    <div className="my-1.5 flex items-center gap-4 px-4 py-1 text-sm text-dc-muted hover:bg-dc-msg-hover sm:px-5">
                      <div className="flex w-10 shrink-0 justify-center">
                        <ArrowRight className="h-4 w-4 text-dc-green" strokeWidth={2} />
                      </div>
                      <p className="min-w-0 flex-1 text-xs leading-relaxed">
                        <span className="text-dc-normal">{item.notice.text}</span>
                        <span className="ml-2 font-mono-code text-[11px] text-dc-faint">
                          {formatTime(item.notice.createdAt)}
                        </span>
                      </p>
                    </div>
                  </div>
                );
              }

              const msg = item.msg;
              const isMine = msg.sender_id === currentUserId;
              const canDeleteThis =
                isMine ||
                (canManageMessages &&
                  (!serverOwnerId ||
                    currentUserId === serverOwnerId ||
                    msg.sender_id !== serverOwnerId));
              const isDeleted = msg.status === 'DELETED' || !msg.visible_flags;
              const isEditing = !isDeleted && editingId === msg.message_id;
              const isConfirmingDelete = !isDeleted && confirmDeleteId === msg.message_id;
              const messageReaders = !isDeleted
                ? readersByMessageId.get(msg.message_id) ?? []
                : [];
              const senderName = userNameMap.get(msg.sender_id) || 'ผู้ใช้';

              const hasReply = Boolean(msg.reply_to_message_id || msg.replyTo);
              const replyTarget = msg.replyTo ?? null;
              const replySenderName = replyTarget
                ? userNameMap.get(replyTarget.sender_id) || 'ผู้ใช้'
                : null;
              const replyIsDeleted =
                !replyTarget ||
                replyTarget.status === 'DELETED' ||
                !replyTarget.visible_flags;

              // Discord grouping: same sender within 5 min on same day, neither deleted, and not a reply
              const prevWasSameSender =
                !showDateSeparator &&
                !hasReply &&
                prevItem?.kind === 'message' &&
                prevItem.msg.sender_id === msg.sender_id &&
                !isDeleted &&
                !(prevItem.msg.status === 'DELETED' || !prevItem.msg.visible_flags) &&
                item.timestamp - prevItem.timestamp <= GROUP_WINDOW_MS;

              const isFirstInGroup = !prevWasSameSender;
              const isPickerOpen = reactionPickerMessageId === msg.message_id;
              const groupedReactions = !isDeleted
                ? groupReactions(msg.reactions, currentUserId)
                : [];

              return (
                <div key={msg.message_id} data-message-id={msg.message_id}>
                  {showDateSeparator ? (
                    <DateSeparator label={formatDateSeparator(new Date(item.timestamp))} />
                  ) : null}

                  <div
                    className={`group relative flex items-start gap-4 px-4 py-0.5 transition-colors hover:bg-dc-msg-hover sm:px-5 ${
                      isFirstInGroup ? (idx === 0 ? 'mt-0' : 'mt-4 pt-1') : ''
                    } ${isEditing || highlightedId === msg.message_id ? 'bg-dc-msg-hover' : ''}`}
                  >
                    {/* Floating Hover Action Toolbar (React / Reply / Edit / Delete) */}
                    {!isDeleted && !isEditing && !isConfirmingDelete ? (
                      <div
                        data-reaction-picker-root
                        role="toolbar"
                        aria-label="จัดการข้อความ"
                        className={`absolute -top-3.5 right-4 z-10 items-center sm:right-5 ${
                          isPickerOpen
                            ? 'flex'
                            : 'hidden group-hover:flex group-focus-within:flex'
                        }`}
                      >
                        <div className="flex items-center overflow-hidden rounded-md border border-dc-border-strong/80 bg-dc-canvas shadow-md">
                          <button
                            type="button"
                            aria-label="เพิ่มรีแอคชัน"
                            aria-expanded={isPickerOpen}
                            title="เพิ่มรีแอคชัน"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setReactionPickerMessageId((prev) =>
                                prev === msg.message_id ? null : msg.message_id
                              );
                            }}
                            className={`cursor-pointer p-1.5 transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-dc-brand ${
                              isPickerOpen ? 'bg-dc-hover text-dc-primary' : 'text-dc-muted'
                            }`}
                          >
                            <SmilePlus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="ตอบกลับข้อความ"
                            title="ตอบกลับข้อความ"
                            onClick={() => {
                              onResetMutations();
                              setConfirmDeleteId(null);
                              setReactionPickerMessageId(null);
                              onReplyMessage(msg);
                            }}
                            className="cursor-pointer p-1.5 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-dc-brand"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                          {isMine ? (
                            <button
                              type="button"
                              aria-label="แก้ไขข้อความ"
                              title="แก้ไขข้อความ"
                              onClick={() => {
                                onResetMutations();
                                setConfirmDeleteId(null);
                                setReactionPickerMessageId(null);
                                setEditingId(msg.message_id);
                                setEditingText(msg.content ?? '');
                              }}
                              className="cursor-pointer p-1.5 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-dc-brand"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                          {canDeleteThis ? (
                            <button
                              type="button"
                              aria-label="ลบข้อความ"
                              title="ลบข้อความ"
                              onClick={() => {
                                onResetMutations();
                                setEditingId(null);
                                setReactionPickerMessageId(null);
                                setConfirmDeleteId(msg.message_id);
                              }}
                              className="cursor-pointer p-1.5 text-dc-muted transition-colors hover:bg-dc-red/15 hover:text-dc-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-dc-red"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>

                        {isPickerOpen ? (
                          <div
                            role="menu"
                            aria-label="เลือกอิโมจิรีแอคชัน"
                            className="absolute right-0 top-full z-30 mt-1 flex items-center gap-0.5 rounded-lg border border-dc-border-strong bg-dc-floating p-1 shadow-lg"
                          >
                            {QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                role="menuitem"
                                aria-label={`รีแอคชัน ${emoji}`}
                                onClick={() => {
                                  setReactionPickerMessageId(null);
                                  setCustomEmoji('');
                                  onToggleReaction(msg.message_id, emoji);
                                }}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-base transition-transform hover:scale-110 hover:bg-dc-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
                              >
                                {emoji}
                              </button>
                            ))}
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const trimmed = customEmoji.trim();
                                if (!trimmed || trimmed.length > 16) return;
                                setReactionPickerMessageId(null);
                                setCustomEmoji('');
                                onToggleReaction(msg.message_id, trimmed);
                              }}
                              className="ml-1 flex items-center border-l border-dc-border pl-1.5"
                            >
                              <input
                                type="text"
                                maxLength={16}
                                value={customEmoji}
                                onChange={(e) => setCustomEmoji(e.target.value)}
                                placeholder="อิโมจิ..."
                                aria-label="ใส่อิโมจิเอง"
                                className="w-16 rounded bg-dc-input-deep px-1.5 py-0.5 text-xs text-dc-primary placeholder:text-dc-faint focus:outline-none focus:ring-1 focus:ring-dc-brand"
                              />
                            </form>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Left Column: Avatar (40px) or Compact Hover Timestamp */}
                    <div className="flex w-10 shrink-0 justify-center pt-0.5">
                      {isFirstInGroup ? (
                        onSelectUser ? (
                          <button
                            type="button"
                            onClick={() => onSelectUser(msg.sender_id)}
                            onContextMenu={(e) => {
                              if (!onContextMenuUser) return;
                              e.preventDefault();
                              onContextMenuUser(msg.sender_id, e);
                            }}
                            aria-label={`ดูโปรไฟล์ของ ${senderName}`}
                            className="cursor-pointer rounded-full transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
                          >
                            <UserAvatar
                              name={senderName}
                              seed={msg.sender_id}
                              avatarUrl={userAvatarMap?.get(msg.sender_id)?.avatarUrl}
                              cacheKey={userAvatarMap?.get(msg.sender_id)?.cacheKey}
                              size="md"
                            />
                          </button>
                        ) : (
                          <UserAvatar
                            name={senderName}
                            seed={msg.sender_id}
                            avatarUrl={userAvatarMap?.get(msg.sender_id)?.avatarUrl}
                            cacheKey={userAvatarMap?.get(msg.sender_id)?.cacheKey}
                            size="md"
                          />
                        )
                      ) : (
                        <time
                          dateTime={msg.created_date}
                          title={formatDateTime(msg.created_date)}
                          className="font-mono-code pt-1 text-[10px] text-dc-faint opacity-0 transition-opacity group-hover:opacity-100"
                        >
                          {formatTime(msg.created_date)}
                        </time>
                      )}
                    </div>

                    {/* Right Column: Quoted Reply + Sender Header + Flat Message Body */}
                    <div className="min-w-0 flex-1">
                      {hasReply && !isDeleted ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (msg.reply_to_message_id) {
                              scrollToMessage(msg.reply_to_message_id);
                            }
                          }}
                          className="mb-1 flex max-w-full cursor-pointer items-center gap-1.5 text-left text-xs text-dc-muted transition-colors hover:text-dc-primary"
                        >
                          <Reply className="h-3.5 w-3.5 shrink-0 text-dc-faint" strokeWidth={2} />
                          <span className="shrink-0 font-semibold text-dc-normal">
                            @{replySenderName ?? 'ไม่ทราบผู้ส่ง'}
                          </span>
                          <span className="truncate">
                            {replyIsDeleted ? (
                              <span className="italic text-dc-faint">ข้อความนี้ถูกลบแล้ว</span>
                            ) : replyTarget.content ? (
                              replyTarget.content
                            ) : replyTarget.attachments && replyTarget.attachments.length > 0 ? (
                              `[ไฟล์แนบ ${replyTarget.attachments.length} ไฟล์]`
                            ) : (
                              '[ไฟล์แนบ]'
                            )}
                          </span>
                        </button>
                      ) : null}

                      {isFirstInGroup ? (
                        <div className="mb-0.5 flex flex-wrap items-baseline gap-2">
                          {onSelectUser ? (
                            <button
                              type="button"
                              onClick={() => onSelectUser(msg.sender_id)}
                              onContextMenu={(e) => {
                                if (!onContextMenuUser) return;
                                e.preventDefault();
                                onContextMenuUser(msg.sender_id, e);
                              }}
                              className="cursor-pointer text-[15px] font-semibold leading-snug text-dc-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
                            >
                              {senderName}
                            </button>
                          ) : (
                            <span
                              className={`text-[15px] font-semibold leading-snug ${
                                isMine ? 'text-dc-primary' : 'text-dc-primary'
                              }`}
                            >
                              {senderName}
                            </span>
                          )}
                          <time
                            dateTime={msg.created_date}
                            title={formatDateTime(msg.created_date)}
                            className="text-xs font-normal text-dc-muted"
                          >
                            {formatMessageTimestamp(msg.created_date)}
                          </time>
                        </div>
                      ) : null}

                      {isDeleted ? (
                        <p className="text-sm italic text-dc-faint">ข้อความนี้ถูกลบแล้ว</p>
                      ) : isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            submitEdit(msg.message_id);
                          }}
                          className="my-1.5 space-y-1.5"
                        >
                          <textarea
                            autoFocus
                            rows={2}
                            maxLength={5000}
                            value={editingText}
                            aria-label="แก้ไขข้อความ"
                            onChange={(e) => setEditingText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.preventDefault();
                                setEditingId(null);
                                setEditingText('');
                              } else if (
                                e.key === 'Enter' &&
                                !e.shiftKey &&
                                !e.nativeEvent.isComposing
                              ) {
                                e.preventDefault();
                                submitEdit(msg.message_id);
                              }
                            }}
                            className="w-full resize-none rounded-lg bg-dc-input px-3.5 py-2.5 text-[15px] leading-relaxed text-dc-primary focus:outline-none focus:ring-2 focus:ring-dc-brand/60"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-dc-muted">
                              กด <span className="font-semibold text-dc-brand">Esc</span> เพื่อยกเลิก • กด{' '}
                              <span className="font-semibold text-dc-brand">Enter</span> เพื่อบันทึก
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditingText('');
                                }}
                                aria-label="ยกเลิกการแก้ไข"
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] bg-dc-hover px-2.5 py-1 text-xs font-medium text-dc-normal hover:bg-dc-selected hover:text-dc-primary"
                              >
                                <X className="h-3 w-3" />
                                ยกเลิก
                              </button>
                              <button
                                type="submit"
                                disabled={!editingText.trim() || isEditingPending}
                                aria-label="บันทึกการแก้ไขข้อความ"
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] bg-dc-brand px-2.5 py-1 text-xs font-semibold text-white hover:bg-dc-brand-hover disabled:opacity-40"
                              >
                                <Check className="h-3 w-3" />
                                {isEditingPending ? 'กำลังบันทึก...' : 'บันทึก'}
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <>
                          {msg.content ? (
                            <div className="text-[15px] leading-[1.4rem] text-dc-normal whitespace-pre-wrap break-words">
                              <span>{msg.content}</span>
                              {msg.updated_date ? (
                                <span className="ml-1.5 text-[11px] text-dc-faint">(แก้ไขแล้ว)</span>
                              ) : null}
                            </div>
                          ) : msg.updated_date ? (
                            <span className="text-[11px] text-dc-faint">(แก้ไขแล้ว)</span>
                          ) : null}

                          {msg.attachments && msg.attachments.length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-2">
                              {msg.attachments.map((att) => (
                                <AttachmentPreview
                                  key={att.attachment_id}
                                  attachment={att}
                                  token={token}
                                />
                              ))}
                            </div>
                          ) : null}

                          {groupedReactions.length > 0 ? (
                            <div
                              className="mt-1.5 flex flex-wrap items-center gap-1"
                              role="group"
                              aria-label="รีแอคชันของข้อความ"
                            >
                              {groupedReactions.map((r) => {
                                const reactorsLabel = r.userIds
                                  .map((uid) => userNameMap.get(uid) || 'ผู้ใช้')
                                  .join(', ');
                                return (
                                  <button
                                    key={r.emoji}
                                    type="button"
                                    aria-pressed={r.reactedByMe}
                                    title={`${r.emoji} โดย ${reactorsLabel}`}
                                    onClick={() => onToggleReaction(msg.message_id, r.emoji)}
                                    className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand ${
                                      r.reactedByMe
                                        ? 'border-dc-brand/70 bg-dc-brand/15 text-dc-primary'
                                        : 'border-dc-border bg-dc-elevated text-dc-normal hover:border-dc-border-strong hover:bg-dc-hover'
                                    }`}
                                  >
                                    <span className="text-sm leading-none">{r.emoji}</span>
                                    <span className="font-mono-code text-[11px] font-semibold">
                                      {r.count}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}
                        </>
                      )}

                      {isConfirmingDelete ? (
                        <div
                          role="group"
                          aria-label="ยืนยันการลบข้อความ"
                          className="mt-1.5 inline-flex items-center gap-2 rounded-md border border-dc-red/40 bg-dc-red/10 px-2.5 py-1 text-xs"
                        >
                          <span className="font-semibold text-dc-red">ยืนยันลบข้อความนี้?</span>
                          <button
                            type="button"
                            disabled={isDeletingPending}
                            onClick={() => confirmDelete(msg.message_id)}
                            aria-label="ยืนยันลบข้อความ"
                            className="cursor-pointer rounded-[3px] bg-dc-red px-2 py-0.5 font-semibold text-white hover:bg-dc-red-hover disabled:opacity-40"
                          >
                            {isDeletingPending ? '...' : 'ลบ'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeletingPending}
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label="ยกเลิกการลบข้อความ"
                            className="cursor-pointer rounded-[3px] bg-dc-hover px-2 py-0.5 text-dc-normal hover:text-dc-primary"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : null}

                    </div>
                  </div>

                  {messageReaders.length > 0 ? (
                    <div
                      className="flex items-center justify-end gap-1 px-4 pb-1 pt-0.5 sm:px-5"
                      aria-label={`อ่านแล้วโดย ${messageReaders
                        .map((r) => userNameMap.get(r.user_id) || 'ผู้ใช้')
                        .join(', ')}`}
                      title={`อ่านแล้วโดย ${messageReaders
                        .map((r) => userNameMap.get(r.user_id) || 'ผู้ใช้')
                        .join(', ')}`}
                    >
                      <div className="flex items-center -space-x-1">
                        {messageReaders.slice(0, 5).map((r) => {
                          const readerName = userNameMap.get(r.user_id) || 'ผู้ใช้';
                          const readerAvatar = userAvatarMap?.get(r.user_id);
                          return (
                            <span
                              key={r.user_id}
                              title={`${readerName}${
                                r.last_read_at ? ` • อ่านเมื่อ ${formatTime(r.last_read_at)}` : ''
                              }`}
                              className="inline-flex rounded-full ring-1 ring-dc-canvas"
                            >
                              <UserAvatar
                                name={readerName}
                                seed={r.user_id}
                                avatarUrl={readerAvatar?.avatarUrl}
                                cacheKey={readerAvatar?.cacheKey}
                                size="2xs"
                              />
                            </span>
                          );
                        })}
                      </div>
                      {messageReaders.length > 5 ? (
                        <span className="font-mono-code text-[10px] font-semibold text-dc-faint">
                          +{messageReaders.length - 5}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <div ref={bottomAnchorRef} className="h-1" />
          </div>
        )}
      </div>

      {/* Floating Scroll / Reply Lookup Notice */}
      {scrollNotice ? (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-4">
          <div
            role="status"
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-dc-border-strong bg-dc-sidebar px-3.5 py-1.5 text-xs font-medium text-dc-primary shadow-md"
          >
            <span>{scrollNotice}</span>
            <button
              type="button"
              onClick={() => {
                pendingScrollTargetRef.current = null;
                setScrollNotice(null);
              }}
              aria-label="ปิดการแจ้งเตือน"
              className="cursor-pointer text-dc-muted hover:text-dc-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Floating New Message Pill (Discord Jump to Present style) */}
      {!isNearBottom && unreadCount > 0 ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label={`เลื่อนลงไปยังข้อความใหม่ ${unreadCount} ข้อความ`}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-dc-brand px-4 py-1.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-dc-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
          >
            <span>
              {unreadCount > 1 ? `ข้อความใหม่ (${unreadCount})` : 'ข้อความใหม่'}
            </span>
            <ArrowDown className="h-3.5 w-3.5" strokeWidth={2.2} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function DateSeparator({ label }: { label: string }) {
  return (
    <div className="my-5 flex items-center gap-2 px-4 sm:px-5" role="separator" aria-label={label}>
      <div className="h-px flex-1 bg-dc-border" />
      <span className="px-2 text-xs font-semibold text-dc-muted">{label}</span>
      <div className="h-px flex-1 bg-dc-border" />
    </div>
  );
}
