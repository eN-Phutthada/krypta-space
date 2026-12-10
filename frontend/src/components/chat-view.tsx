'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowLeft,
  AtSign,
  Hash,
  Lock,
  MessageSquare,
  Users,
  X,
} from 'lucide-react';
import {
  API_BASE_URL,
  addRoomMembers,
  banServerMember,
  createCategory,
  createChannel,
  createRoom,
  createServer,
  createServerRole,
  deleteCategory,
  deleteChannel,
  deleteChatMessage,
  deleteRoom,
  deleteServer,
  deleteServerRole,
  editChatMessage,
  fetchMessages,
  fetchPresence,
  fetchRoomDetail,
  fetchRooms,
  fetchServerDetail,
  fetchServers,
  fetchUsers,
  kickServerMember,
  leaveServer,
  markRoomAsRead,
  removeRoomMember,
  sendChatMessage,
  timeoutServerMember,
  toggleMessageReaction,
  updateCategory,
  updateChannel,
  updateMemberRoles,
  updateRoomName,
  updateServerMemberRole,
  updateServerName,
  updateServerRole,
  uploadAttachment,
} from '@/lib/api';
import { formatDateTime, getUserDisplayName } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/providers/auth-provider';
import type {
  ApiDataResponse,
  ChannelType,
  ChatMessage,
  MessageReactionPayload,
  MessagesResponse,
  PermissionKey,
  Room,
  SendMessageRequest,
  Server,
  ServerRole,
} from '@/types/api';
import { EmptyState, Skeleton } from '@/components/ui';
import { CreateRoomModal } from '@/components/chat/create-room-modal';
import { RoomList } from '@/components/chat/room-list';
import { ServerRail } from '@/components/chat/server-rail';
import { ChannelSidebar } from '@/components/chat/channel-sidebar';
import {
  CreateChannelModal,
  CreateServerModal,
  JoinInviteModal,
  ServerSettingsModal,
} from '@/components/chat/server-modals';
import { UserProfileModal } from '@/components/chat/user-profile-modal';
import {
  MemberContextMenu,
  type ContextMenuState,
} from '@/components/chat/member-context-menu';
import { MessageList } from '@/components/chat/message-list';
import { MessageComposer } from '@/components/chat/message-composer';
import { RoomDetailsPanel } from '@/components/chat/room-details-panel';
import type {
  PendingAttachment,
  RoomNotice,
  SocketState,
  TimelineItem,
} from '@/components/chat/types';

const MAX_ATTACHMENTS_PER_MESSAGE = 5;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

export function ChatView() {
  const queryClient = useQueryClient();
  const { token, user: currentUser, isHydrated } = useAuth();

  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [socketState, setSocketState] = useState<SocketState>('disconnected');
  const [socketReconnectNonce, setSocketReconnectNonce] = useState(0);
  const [typingUserIds, setTypingUserIds] = useState<string[]>([]);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [sendError, setSendError] = useState<Error | null>(null);

  const [showNewRoom, setShowNewRoom] = useState(false);
  const [showCreateServer, setShowCreateServer] = useState(false);
  const [showJoinInvite, setShowJoinInvite] = useState(false);
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [createChannelDefaultType, setCreateChannelDefaultType] = useState<ChannelType>('TEXT');
  const [createChannelDefaultCategoryId, setCreateChannelDefaultCategoryId] = useState<string | null>(null);
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [serverSettingsTab, setServerSettingsTab] = useState<
    'general' | 'roles' | 'invites' | 'members' | 'bans' | 'audit'
  >('general');
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [showRoomPanel, setShowRoomPanel] = useState(false);
  const [roomNotices, setRoomNotices] = useState<Record<string, RoomNotice[]>>({});
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedRoomIdRef = useRef<string | null>(null);
  const selectedServerIdRef = useRef<string | null>(null);
  const mobileShowChatRef = useRef<boolean>(false);
  const userNameMapRef = useRef<Map<string, string>>(new Map());

  selectedRoomIdRef.current = selectedRoomId;
  selectedServerIdRef.current = selectedServerId;
  mobileShowChatRef.current = mobileShowChat;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const serverIdParam = params.get('serverId');
    if (serverIdParam) {
      setSelectedServerId(serverIdParam);
    }
  }, []);

  // Open Member List by default on desktop viewports (lg+) like Discord
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setShowRoomPanel(true);
    }
  }, []);

  const isAuthenticated = Boolean(token || currentUser);

  const roomsQuery = useQuery({
    queryKey: queryKeys.rooms,
    queryFn: () => fetchRooms(token!),
    enabled: isHydrated && isAuthenticated,
  });

  const serversQuery = useQuery({
    queryKey: queryKeys.servers,
    queryFn: () => fetchServers(token!),
    enabled: isHydrated && isAuthenticated,
  });

  const serverDetailQuery = useQuery({
    queryKey: queryKeys.serverDetail(selectedServerId || ''),
    queryFn: () => fetchServerDetail(token!, selectedServerId!),
    enabled: isHydrated && isAuthenticated && Boolean(selectedServerId),
  });

  const directoryQuery = useQuery({
    queryKey: queryKeys.users({ limit: 100, offset: 0 }),
    queryFn: () => fetchUsers(token!, { limit: 100, offset: 0 }),
    enabled: isHydrated && isAuthenticated,
    staleTime: 60 * 1000,
  });

  const roomDetailQuery = useQuery({
    queryKey: queryKeys.roomDetail(selectedRoomId || ''),
    queryFn: () => fetchRoomDetail(token!, selectedRoomId!),
    enabled: isHydrated && isAuthenticated && Boolean(selectedRoomId),
  });

  const { userNameMap, userAvatarMap } = useMemo(() => {
    const names = new Map<string, string>();
    const avatars = new Map<string, { avatarUrl: string | null; cacheKey: string | null }>();

    const mergeUser = (u: {
      user_id: string;
      name?: string | null;
      username: string;
      avatar_url?: string | null;
      updated_date?: string | null;
    }) => {
      names.set(u.user_id, getUserDisplayName(u));
      const prev = avatars.get(u.user_id);
      if (u.avatar_url) {
        avatars.set(u.user_id, {
          avatarUrl: u.avatar_url,
          cacheKey: u.updated_date ?? prev?.cacheKey ?? null,
        });
      } else if (!prev) {
        avatars.set(u.user_id, {
          avatarUrl: null,
          cacheKey: u.updated_date ?? null,
        });
      }
    };

    for (const u of directoryQuery.data?.data ?? []) {
      mergeUser(u);
    }
    for (const m of roomDetailQuery.data?.data?.members ?? []) {
      if (m.user) {
        mergeUser(m.user);
      }
    }
    for (const m of serverDetailQuery.data?.data?.members ?? []) {
      if (m.user) {
        mergeUser(m.user);
      }
    }
    if (currentUser) {
      names.set(currentUser.user_id, getUserDisplayName(currentUser));
      avatars.set(currentUser.user_id, {
        avatarUrl: currentUser.avatar_url,
        cacheKey: currentUser.updated_date,
      });
    }
    return { userNameMap: names, userAvatarMap: avatars };
  }, [directoryQuery.data, roomDetailQuery.data, serverDetailQuery.data, currentUser]);

  userNameMapRef.current = userNameMap;

  const rooms = roomsQuery.data?.data ?? [];

  const isWindowActive = () =>
    typeof document !== 'undefined' && document.visibilityState === 'visible';

  const messagesQuery = useQuery({
    queryKey: queryKeys.messages(selectedRoomId || ''),
    queryFn: () => fetchMessages(token!, selectedRoomId!, 50, 0),
    enabled: isHydrated && isAuthenticated && Boolean(selectedRoomId),
  });

  // Persistent Socket.IO connection (does not disconnect when switching rooms)
  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return;

    setSocketState('connecting');
    const socket = io(API_BASE_URL, {
      auth: token ? { token } : undefined,
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketState('connected');
      if (selectedRoomIdRef.current) {
        socket.emit('room:join', { roomId: selectedRoomIdRef.current });
      }
    });
    socket.on('disconnect', () => setSocketState('disconnected'));
    socket.on('connect_error', () => setSocketState('disconnected'));

    socket.on('presence:sync', ({ online_user_ids }: { online_user_ids: string[] }) => {
      setOnlineUserIds(new Set(online_user_ids));
    });

    socket.on('presence:update', ({ user_id, online }: { user_id: string; online: boolean }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        if (online) {
          next.add(user_id);
        } else {
          next.delete(user_id);
        }
        return next;
      });
    });

    socket.on('room:created', (room: Room) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      if (room?.server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(room.server_id) });
      }
      if (room?.room_id) {
        socket.emit('room:join', { roomId: room.room_id });
      }
    });

    socket.on('room:updated', (room: Room) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      if (room?.room_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.roomDetail(room.room_id) });
      }
      if (room?.server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(room.server_id) });
      }
    });

    socket.on(
      'room:members_updated',
      ({
        room_id,
        action,
        actor_id,
        target_user_ids,
      }: {
        room_id: string;
        action?: 'joined' | 'added' | 'removed' | 'left';
        actor_id?: string;
        target_user_ids?: string[];
      }) => {
        queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
        if (room_id) {
          queryClient.invalidateQueries({ queryKey: queryKeys.roomDetail(room_id) });
        }
        if (selectedServerIdRef.current) {
          queryClient.invalidateQueries({
            queryKey: queryKeys.serverDetail(selectedServerIdRef.current),
          });
        }

        if (room_id && action && target_user_ids && target_user_ids.length > 0) {
          const resolveName = (uid: string) =>
            userNameMapRef.current.get(uid) || 'ผู้ใช้';
          const targetsLabel = target_user_ids.map(resolveName).join(', ');
          const actorLabel = actor_id ? resolveName(actor_id) : 'เจ้าของห้อง';

          const text =
            action === 'joined'
              ? `${targetsLabel} เข้าร่วมเซิร์ฟเวอร์แล้ว`
              : action === 'added'
                ? `${targetsLabel} เข้าร่วมห้อง (เพิ่มโดย ${actorLabel})`
                : action === 'left'
                  ? `${targetsLabel} ออกจากห้องแล้ว`
                  : action === 'removed'
                    ? `${targetsLabel} ถูกนำออกจากห้องโดย ${actorLabel}`
                    : null;

          if (!text) return;

          setRoomNotices((prev) => ({
            ...prev,
            [room_id]: [
              ...(prev[room_id] ?? []),
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                text,
                createdAt: new Date().toISOString(),
              },
            ],
          }));
        }
      }
    );

    socket.on('room:deleted', ({ room_id, server_id }: { room_id: string; server_id?: string }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      if (server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(server_id) });
      }
      if (room_id === selectedRoomIdRef.current) {
        setSelectedRoomId(null);
        setShowRoomPanel(false);
        setMobileShowChat(false);
        setGlobalNotice('ห้องสนทนานี้ถูกลบโดยเจ้าของห้องแล้ว');
      }
    });

    socket.on('server:updated', (server: Server) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.servers });
      if (server?.server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(server.server_id) });
      }
    });

    socket.on('server:deleted', ({ server_id }: { server_id: string }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.servers });
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      if (server_id === selectedServerIdRef.current) {
        setSelectedServerId(null);
        setSelectedRoomId(null);
        setShowServerSettings(false);
        setShowRoomPanel(false);
        setMobileShowChat(false);
        setGlobalNotice('เซิร์ฟเวอร์นี้ถูกลบโดยเจ้าของแล้ว');
      }
    });

    socket.on('server:removed', ({ server_id }: { server_id: string }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.servers });
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      if (server_id === selectedServerIdRef.current) {
        setSelectedServerId(null);
        setSelectedRoomId(null);
        setShowServerSettings(false);
        setShowRoomPanel(false);
        setMobileShowChat(false);
        setGlobalNotice('คุณออกจากเซิร์ฟเวอร์แล้ว');
      }
    });

    socket.on('server:member_role_updated', ({ server_id }: { server_id: string }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.servers });
      if (server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(server_id) });
      }
    });

    socket.on('server:category_updated', ({ server_id }: { server_id: string }) => {
      if (server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(server_id) });
      }
    });

    socket.on('server:roles_updated', ({ server_id }: { server_id: string }) => {
      if (server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(server_id) });
      }
    });

    socket.on('server:member_roles_updated', ({ server_id }: { server_id: string }) => {
      if (server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(server_id) });
      }
    });

    socket.on('server:member_timeout_updated', ({ server_id }: { server_id: string }) => {
      if (server_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(server_id) });
      }
    });

    socket.on('room:removed', ({ room_id }: { room_id: string }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      if (room_id) {
        socket.emit('room:leave', { roomId: room_id });
      }
      if (room_id === selectedRoomIdRef.current) {
        setSelectedRoomId(null);
        setShowRoomPanel(false);
        setMobileShowChat(false);
        setGlobalNotice('คุณถูกนำออกจากห้องสนทนาแล้ว');
      }
    });

    socket.on('message:new', (incoming: ChatMessage) => {
      queryClient.setQueryData<MessagesResponse>(
        queryKeys.messages(incoming.room_id),
        (old) => {
          if (!old) return old;
          const exists = old.data.some((m) => m.message_id === incoming.message_id);
          if (exists) return old;
          return {
            ...old,
            data: [incoming, ...old.data],
            meta: { ...old.meta, total: old.meta.total + 1 },
          };
        }
      );

      if (incoming.sender_id !== currentUser?.user_id) {
        const isChatVisibleOnScreen =
          typeof window === 'undefined' ||
          window.innerWidth >= 768 ||
          mobileShowChatRef.current;
        if (
          incoming.room_id === selectedRoomIdRef.current &&
          token &&
          isWindowActive() &&
          isChatVisibleOnScreen
        ) {
          markRoomAsRead(token, incoming.room_id, incoming.message_id).catch(() => {});
        } else {
          queryClient.setQueryData<ApiDataResponse<Room[]>>(queryKeys.rooms, (old) => {
            if (!old) return old;
            return {
              ...old,
              data: old.data.map((r) =>
                r.room_id === incoming.room_id
                  ? { ...r, unread_count: (r.unread_count ?? 0) + 1 }
                  : r
              ),
            };
          });
        }
      }
    });

    socket.on(
      'room:read',
      (payload: {
        room_id: string;
        user_id: string;
        last_read_message_id: string;
        last_read_at: string;
      }) => {
        queryClient.setQueryData<MessagesResponse>(
          queryKeys.messages(payload.room_id),
          (old) => {
            if (!old) return old;
            const receipts = old.read_receipts ?? [];
            const exists = receipts.some((r) => r.user_id === payload.user_id);
            const updatedReceipts = exists
              ? receipts.map((r) =>
                  r.user_id === payload.user_id
                    ? {
                        user_id: payload.user_id,
                        last_read_message_id: payload.last_read_message_id,
                        last_read_at: payload.last_read_at,
                      }
                    : r
                )
              : [
                  ...receipts,
                  {
                    user_id: payload.user_id,
                    last_read_message_id: payload.last_read_message_id,
                    last_read_at: payload.last_read_at,
                  },
                ];
            return { ...old, read_receipts: updatedReceipts };
          }
        );
      }
    );

    socket.on('message:updated', (updated: ChatMessage) => {
      queryClient.setQueryData<MessagesResponse>(
        queryKeys.messages(updated.room_id),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: old.data.map((m) => {
              if (m.message_id === updated.message_id) return updated;
              if (m.replyTo?.message_id === updated.message_id) {
                return { ...m, replyTo: { ...m.replyTo, content: updated.content, updated_date: updated.updated_date } };
              }
              return m;
            }),
          };
        }
      );
    });

    socket.on(
      'message:deleted',
      ({
        message_id,
        room_id,
        updated_date,
      }: {
        message_id: string;
        room_id: string;
        updated_date?: string;
      }) => {
        queryClient.setQueryData<MessagesResponse>(
          queryKeys.messages(room_id),
          (old) => {
            if (!old) return old;
            return {
              ...old,
              data: old.data.map((m) => {
                if (m.message_id === message_id) {
                  return {
                    ...m,
                    status: 'DELETED',
                    visible_flags: false,
                    content: null,
                    attachments: [],
                    reactions: [],
                    updated_date: updated_date ?? new Date().toISOString(),
                  };
                }
                if (m.replyTo?.message_id === message_id) {
                  return {
                    ...m,
                    replyTo: {
                      ...m.replyTo,
                      status: 'DELETED',
                      visible_flags: false,
                      content: null,
                      attachments: [],
                      reactions: [],
                      updated_date: updated_date ?? new Date().toISOString(),
                    },
                  };
                }
                return m;
              }),
            };
          }
        );
      }
    );

    socket.on('message:reaction', (payload: MessageReactionPayload) => {
      queryClient.setQueryData<MessagesResponse>(
        queryKeys.messages(payload.room_id),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: old.data.map((m) =>
              m.message_id === payload.message_id
                ? { ...m, reactions: payload.reactions }
                : m
            ),
          };
        }
      );
    });

    socket.on(
      'typing:update',
      ({ roomId, userId, isTyping }: { roomId: string; userId: string; isTyping: boolean }) => {
        if (roomId !== selectedRoomIdRef.current || userId === currentUser?.user_id) return;
        setTypingUserIds((prev) => {
          if (isTyping) {
            return prev.includes(userId) ? prev : [...prev, userId];
          }
          return prev.filter((id) => id !== userId);
        });
      }
    );

    return () => {
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isHydrated, token, queryClient, currentUser?.user_id, socketReconnectNonce]);

  // Fetch initial presence snapshot via REST in case Socket connected before mount
  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return;
    fetchPresence(token!)
      .then((res) => setOnlineUserIds(new Set(res.data.online_user_ids)))
      .catch(() => {});
  }, [isHydrated, isAuthenticated, token]);

  // Reset per-room transient state & join socket room when switching rooms
  useEffect(() => {
    setTypingUserIds([]);
    setReplyingTo(null);
    setPendingAttachments((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
    setSendError(null);
    setIsLoadingOlder(false);
    if (selectedRoomId && socketRef.current?.connected) {
      socketRef.current.emit('room:join', { roomId: selectedRoomId });
    }
  }, [selectedRoomId]);

  const handleLoadOlderMessages = useCallback(async () => {
    const nextCursor = messagesQuery.data?.meta?.next_cursor;
    if (!token || !selectedRoomId || !nextCursor || isLoadingOlder) return;

    setIsLoadingOlder(true);
    try {
      const older = await fetchMessages(token, selectedRoomId, 50, 0, nextCursor);
      queryClient.setQueryData<MessagesResponse>(
        queryKeys.messages(selectedRoomId),
        (old) => {
          if (!old) return older;
          const existingIds = new Set(old.data.map((m) => m.message_id));
          const merged = [...old.data, ...older.data.filter((m) => !existingIds.has(m.message_id))];
          return {
            ...old,
            data: merged,
            meta: older.meta,
          };
        }
      );
    } finally {
      setIsLoadingOlder(false);
    }
  }, [token, selectedRoomId, messagesQuery.data?.meta?.next_cursor, isLoadingOlder, queryClient]);

  const handleReconnectSocket = useCallback(() => {
    if (socketRef.current) {
      setSocketState('connecting');
      socketRef.current.connect();
    } else {
      setSocketReconnectNonce((n) => n + 1);
    }
  }, []);

  const orderedMessages = useMemo(() => {
    const list = messagesQuery.data?.data ?? [];
    return [...list].reverse();
  }, [messagesQuery.data]);

  // Mark room as read only when the user actually has the room open and the tab is visible
  useEffect(() => {
    if (!token || !selectedRoomId || orderedMessages.length === 0) return;
    const latestMessageId = orderedMessages[orderedMessages.length - 1]?.message_id;
    if (!latestMessageId) return;

    const markIfVisible = () => {
      const isChatVisibleOnScreen =
        typeof window === 'undefined' ||
        window.innerWidth >= 768 ||
        mobileShowChat;
      if (!isWindowActive() || !isChatVisibleOnScreen) return;

      const currentRoom = (roomsQuery.data?.data ?? []).find((r) => r.room_id === selectedRoomId);
      const needsRead =
        (currentRoom?.unread_count ?? 0) > 0 ||
        !currentRoom?.last_read_message_id ||
        latestMessageId > currentRoom.last_read_message_id;

      if (!needsRead) return;

      markRoomAsRead(token, selectedRoomId, latestMessageId)
        .then(() => {
          queryClient.setQueryData<ApiDataResponse<Room[]>>(queryKeys.rooms, (old) => {
            if (!old) return old;
            return {
              ...old,
              data: old.data.map((r) =>
                r.room_id === selectedRoomId
                  ? { ...r, unread_count: 0, last_read_message_id: latestMessageId }
                  : r
              ),
            };
          });
        })
        .catch(() => {});
    };

    markIfVisible();
    document.addEventListener('visibilitychange', markIfVisible);
    return () => {
      document.removeEventListener('visibilitychange', markIfVisible);
    };
  }, [token, selectedRoomId, orderedMessages, roomsQuery.data?.data, queryClient, mobileShowChat]);

  const timelineItems = useMemo<TimelineItem[]>(() => {
    const notices = selectedRoomId ? roomNotices[selectedRoomId] ?? [] : [];
    const items: TimelineItem[] = [
      ...orderedMessages.map((msg) => ({
        kind: 'message' as const,
        timestamp: Date.parse(msg.created_date) || 0,
        msg,
      })),
      ...notices.map((notice) => ({
        kind: 'notice' as const,
        timestamp: Date.parse(notice.createdAt) || 0,
        notice,
      })),
    ];
    items.sort((a, b) => a.timestamp - b.timestamp);
    return items;
  }, [orderedMessages, roomNotices, selectedRoomId]);

  const createRoomMutation = useMutation({
    mutationFn: (payload: { name?: string; is_group: boolean; member_ids: string[] }) =>
      createRoom(token!, payload),
    onSuccess: (res) => {
      setShowNewRoom(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      setSelectedRoomId(res.data.room_id);
      setMobileShowChat(true);
      socketRef.current?.emit('room:join', { roomId: res.data.room_id });
    },
  });

  const updateRoomMutation = useMutation({
    mutationFn: (name: string) => updateRoomName(token!, selectedRoomId!, { name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      if (selectedRoomId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.roomDetail(selectedRoomId) });
      }
    },
  });

  const deleteRoomMutation = useMutation({
    mutationFn: () => deleteRoom(token!, selectedRoomId!),
    onSuccess: () => {
      setShowRoomPanel(false);
      setSelectedRoomId(null);
      setMobileShowChat(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
    },
  });

  const addMembersMutation = useMutation({
    mutationFn: (memberIds: string[]) =>
      addRoomMembers(token!, selectedRoomId!, { member_ids: memberIds }),
    onSuccess: () => {
      if (selectedRoomId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.roomDetail(selectedRoomId) });
      }
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (targetUserId: string) => removeRoomMember(token!, selectedRoomId!, targetUserId),
    onSuccess: (_, targetUserId) => {
      if (targetUserId === currentUser?.user_id) {
        if (selectedRoomId) {
          socketRef.current?.emit('room:leave', { roomId: selectedRoomId });
        }
        setShowRoomPanel(false);
        setSelectedRoomId(null);
        setMobileShowChat(false);
        queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      } else if (selectedRoomId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.roomDetail(selectedRoomId) });
      }
    },
  });

  const createServerMutation = useMutation({
    mutationFn: (name: string) => createServer(token!, { name }),
    onSuccess: (res) => {
      setShowCreateServer(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.servers });
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      setSelectedServerId(res.data.server_id);
      const firstChannel = res.data.channels?.[0];
      if (firstChannel) {
        setSelectedRoomId(firstChannel.room_id);
        socketRef.current?.emit('room:join', { roomId: firstChannel.room_id });
      } else {
        setSelectedRoomId(null);
      }
    },
  });

  const createChannelMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      channel_type: ChannelType;
      category_id?: string | null;
    }) => createChannel(token!, selectedServerId!, payload),
    onSuccess: (res) => {
      setShowCreateChannel(false);
      if (selectedServerId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      setSelectedRoomId(res.data.room_id);
      setMobileShowChat(true);
      socketRef.current?.emit('room:join', { roomId: res.data.room_id });
    },
  });

  // Auto-select first channel when switching to a server on desktop (on mobile, wait until user taps a channel)
  useEffect(() => {
    if (!selectedServerId) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768 && !mobileShowChat) {
      return;
    }
    const channels = serverDetailQuery.data?.data?.channels;
    if (!channels || channels.length === 0) return;
    const isCurrentInServer = channels.some((ch) => ch.room_id === selectedRoomId);
    if (!isCurrentInServer) {
      setSelectedRoomId(channels[0].room_id);
      socketRef.current?.emit('room:join', { roomId: channels[0].room_id });
    }
  }, [selectedServerId, serverDetailQuery.data?.data?.channels, selectedRoomId, mobileShowChat]);

  const restSendMutation = useMutation({
    mutationFn: (payload: SendMessageRequest) =>
      sendChatMessage(token!, selectedRoomId!, payload),
    onSuccess: (res) => {
      const saved = res.data;
      queryClient.setQueryData<MessagesResponse>(
        queryKeys.messages(saved.room_id),
        (old) => {
          if (!old) return old;
          const exists = old.data.some((m) => m.message_id === saved.message_id);
          if (exists) return old;
          return {
            ...old,
            data: [saved, ...old.data],
            meta: { ...old.meta, total: old.meta.total + 1 },
          };
        }
      );
    },
  });

  const editMessageMutation = useMutation({
    mutationFn: ({ messageId, content }: { messageId: string; content: string }) =>
      editChatMessage(token!, messageId, { content }),
    onSuccess: (res) => {
      const updated = res.data;
      queryClient.setQueryData<MessagesResponse>(
        queryKeys.messages(updated.room_id),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: old.data.map((m) => {
              if (m.message_id === updated.message_id) return updated;
              if (m.replyTo?.message_id === updated.message_id) {
                return { ...m, replyTo: { ...m.replyTo, content: updated.content, updated_date: updated.updated_date } };
              }
              return m;
            }),
          };
        }
      );
    },
  });

  const deleteMessageMutation = useMutation({
    mutationFn: (messageId: string) => deleteChatMessage(token!, messageId),
    onSuccess: (_, messageId) => {
      if (!selectedRoomId) return;
      const nowIso = new Date().toISOString();
      queryClient.setQueryData<MessagesResponse>(
        queryKeys.messages(selectedRoomId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: old.data.map((m) => {
              if (m.message_id === messageId) {
                return {
                  ...m,
                  status: 'DELETED',
                  visible_flags: false,
                  content: null,
                  attachments: [],
                  updated_date: nowIso,
                };
              }
              if (m.replyTo?.message_id === messageId) {
                return {
                  ...m,
                  replyTo: {
                    ...m.replyTo,
                    status: 'DELETED',
                    visible_flags: false,
                    content: null,
                    attachments: [],
                    updated_date: nowIso,
                  },
                };
              }
              return m;
            }),
          };
        }
      );
    },
  });

  const toggleReactionMutation = useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      toggleMessageReaction(token!, messageId, emoji),
    onSuccess: (res) => {
      const payload = res.data;
      queryClient.setQueryData<MessagesResponse>(
        queryKeys.messages(payload.room_id),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: old.data.map((m) =>
              m.message_id === payload.message_id
                ? { ...m, reactions: payload.reactions }
                : m
            ),
          };
        }
      );
    },
    onError: (err) => {
      setGlobalNotice(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตรีแอคชันได้'
      );
    },
  });

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      if (!token || !selectedRoomId) return;
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const availableSlots = MAX_ATTACHMENTS_PER_MESSAGE - pendingAttachments.length;
      if (availableSlots <= 0) {
        setSendError(new Error(`แนบไฟล์ได้สูงสุด ${MAX_ATTACHMENTS_PER_MESSAGE} ไฟล์ต่อข้อความ`));
        return;
      }

      const filesToUpload = incoming.slice(0, availableSlots);
      if (incoming.length > availableSlots) {
        setSendError(
          new Error(`เลือกได้อีกไม่เกิน ${availableSlots} ไฟล์ (สูงสุด ${MAX_ATTACHMENTS_PER_MESSAGE} ไฟล์ต่อข้อความ)`)
        );
      } else {
        setSendError(null);
      }

      const targetRoomId = selectedRoomId;

      for (const file of filesToUpload) {
        if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(file.type)) {
          setSendError(
            new Error(`ไม่รองรับไฟล์ "${file.name}" (รองรับเฉพาะ JPG, PNG, WebP, GIF และ PDF)`)
          );
          continue;
        }
        if (file.size > MAX_ATTACHMENT_BYTES) {
          setSendError(new Error(`ไฟล์ "${file.name}" มีขนาดเกิน 10 MB`));
          continue;
        }

        const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const previewUrl = file.type.startsWith('image/')
          ? URL.createObjectURL(file)
          : undefined;

        setPendingAttachments((prev) => [
          ...prev,
          { localId, file, previewUrl, status: 'uploading' },
        ]);

        uploadAttachment(token, targetRoomId, file)
          .then((res) => {
            if (selectedRoomIdRef.current !== targetRoomId) return;
            setPendingAttachments((prev) =>
              prev.map((item) =>
                item.localId === localId
                  ? { ...item, status: 'ready', attachment: res.data }
                  : item
              )
            );
          })
          .catch((err) => {
            if (selectedRoomIdRef.current !== targetRoomId) return;
            const msg = err instanceof Error ? err.message : 'อัปโหลดไฟล์ไม่สำเร็จ';
            setPendingAttachments((prev) =>
              prev.map((item) =>
                item.localId === localId
                  ? { ...item, status: 'error', error: msg }
                  : item
              )
            );
          });
      }
    },
    [token, selectedRoomId, pendingAttachments.length]
  );

  const handleRemoveAttachment = useCallback((localId: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((item) => item.localId === localId);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.localId !== localId);
    });
  }, []);

  const handleSendMessage = async () => {
    const content = messageText.trim();
    const readyItems = pendingAttachments.filter(
      (item) => item.status === 'ready' && item.attachment
    );
    const attachmentIds = readyItems.map((item) => item.attachment!.attachment_id);
    const hasUploading = pendingAttachments.some((item) => item.status === 'uploading');

    if (hasUploading || (!content && attachmentIds.length === 0) || !selectedRoomId) return;

    const currentReply = replyingTo;
    const currentAttachments = pendingAttachments;
    setSendError(null);
    setMessageText('');
    setReplyingTo(null);
    setPendingAttachments([]);

    if (socketRef.current?.connected) {
      socketRef.current.emit('typing:stop', { roomId: selectedRoomId });
    }

    try {
      await restSendMutation.mutateAsync({
        ...(content ? { content } : {}),
        ...(currentReply ? { reply_to_message_id: currentReply.message_id } : {}),
        ...(attachmentIds.length > 0 ? { attachment_ids: attachmentIds } : {}),
      });
      for (const item of currentAttachments) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    } catch (err) {
      setMessageText(content);
      setReplyingTo(currentReply);
      setPendingAttachments(currentAttachments);
      setSendError(err instanceof Error ? err : new Error('ส่งข้อความไม่สำเร็จ'));
    }
  };

  const handleTyping = (value: string) => {
    setMessageText(value);
    if (!selectedRoomId || !socketRef.current?.connected) return;

    socketRef.current.emit('typing:start', { roomId: selectedRoomId });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socketRef.current?.emit('typing:stop', { roomId: selectedRoomId });
    }, 1500);
  };

  const handleSelectRoom = (roomId: string) => {
    setSelectedRoomId(roomId);
    setMobileShowChat(true);
    setGlobalNotice(null);
  };

  // Hydration skeleton matching the Discord split-pane layout
  if (!isHydrated) {
    return (
      <div className="flex h-full w-full overflow-hidden bg-dc-canvas">
        <div className="w-full space-y-4 border-r border-dc-border-strong/60 bg-dc-sidebar p-4 md:w-60 md:shrink-0">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <div className="space-y-2.5 pt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-2.5">
                <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
                <Skeleton className="h-3.5 flex-1" />
              </div>
            ))}
          </div>
        </div>
        <div className="hidden flex-1 flex-col md:flex">
          <div className="border-b border-dc-border-strong/60 px-5 py-3">
            <Skeleton className="h-5 w-44" />
          </div>
          <div className="flex-1 space-y-5 p-5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-start gap-4">
                <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-4 w-72" />
                </div>
              </div>
            ))}
          </div>
          <div className="px-5 pb-5">
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated gate
  if (!isAuthenticated) {
    return (
      <div className="flex h-full items-center justify-center bg-dc-canvas p-6">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Lock className="h-5 w-5" strokeWidth={1.75} />}
            title="ต้องเข้าสู่ระบบเพื่อใช้งานห้องแชท"
            description="กรุณาเข้าสู่ระบบก่อนเริ่มสนทนาในห้องแชท"
            action={
              <Link
                href="/login"
                className="inline-flex rounded-md bg-dc-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
              >
                ไปหน้าเข้าสู่ระบบ
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const dmRooms = useMemo(() => rooms.filter((r) => !r.server_id), [rooms]);
  const servers = serversQuery.data?.data ?? [];
  const activeServerDetail = serverDetailQuery.data?.data ?? null;
  const activeServerPermSet = useMemo(
    () => new Set<PermissionKey>(activeServerDetail?.my_permissions ?? []),
    [activeServerDetail?.my_permissions]
  );
  const hasServerPerm = (perm: PermissionKey) =>
    !activeServerDetail ||
    activeServerDetail.my_role === 'OWNER' ||
    activeServerPermSet.has('ADMINISTRATOR') ||
    activeServerPermSet.has(perm);

  const activeRoom =
    rooms.find((r) => r.room_id === selectedRoomId) ??
    activeServerDetail?.channels.find((c) => c.room_id === selectedRoomId) ??
    null;
  const isServerRoom = Boolean(activeRoom?.server_id);
  const isTimedOutInServer = Boolean(
    isServerRoom &&
      activeServerDetail?.my_timeout_until &&
      new Date(activeServerDetail.my_timeout_until) > new Date()
  );
  const canSendMessages = isServerRoom
    ? hasServerPerm('SEND_MESSAGES') && !isTimedOutInServer
    : true;
  const canManageMessages = isServerRoom ? hasServerPerm('MANAGE_MESSAGES') : false;
  const activeRoomDisplayName = activeRoom
    ? activeRoom.name || 'ห้องสนทนา'
    : '';
  const selectableUsers = (directoryQuery.data?.data ?? []).filter(
    (u) => u.user_id !== currentUser?.user_id
  );
  const typingLabels = typingUserIds.map((id) => userNameMap.get(id) || 'ผู้ใช้');
  const memberCount = roomDetailQuery.data?.data?.members.length;
  const onlineCount = (roomDetailQuery.data?.data.members ?? []).filter(
    (m) =>
      m.user_id === currentUser?.user_id ||
      onlineUserIds.has(m.user_id) ||
      Boolean(m.online)
  ).length;
  const roomActionError =
    updateRoomMutation.error ||
    deleteRoomMutation.error ||
    addMembersMutation.error ||
    removeMemberMutation.error;
  const composerError =
    sendError || editMessageMutation.error || deleteMessageMutation.error;

  return (
    <div className="flex h-full w-full flex-row overflow-hidden bg-dc-canvas">
      {/* Far-Left: Server Rail */}
      <div
        className={`${
          mobileShowChat && activeRoom ? 'hidden md:flex' : 'flex'
        } h-full shrink-0`}
      >
        <ServerRail
          servers={servers}
          selectedServerId={selectedServerId}
          isLoading={serversQuery.isLoading}
          onSelectHome={() => {
            setSelectedServerId(null);
            const isCurrentServerRoom = activeRoom?.server_id;
            if (isCurrentServerRoom) {
              setSelectedRoomId(null);
              setMobileShowChat(false);
            }
          }}
          onSelectServer={(serverId) => {
            setSelectedServerId(serverId);
            setSelectedRoomId(null);
            setMobileShowChat(false);
            setGlobalNotice(null);
          }}
          onOpenCreateServer={() => {
            createServerMutation.reset();
            setShowCreateServer(true);
          }}
          onOpenJoinInvite={() => setShowJoinInvite(true)}
        />
      </div>

      {/* Left Pane: Server Channels OR DM/Group Sidebar */}
      <div
        className={`h-full min-w-0 flex-1 md:flex md:w-auto md:flex-none ${
          mobileShowChat && activeRoom ? 'hidden' : 'flex'
        }`}
      >
        {selectedServerId ? (
          <ChannelSidebar
            serverDetail={activeServerDetail}
            rooms={rooms}
            selectedRoomId={selectedRoomId}
            isLoading={serverDetailQuery.isLoading}
            isError={serverDetailQuery.isError}
            error={serverDetailQuery.error}
            socketState={socketState}
            onSelectChannel={handleSelectRoom}
            onOpenCreateChannel={(defaultType, categoryId = null) => {
              createChannelMutation.reset();
              setCreateChannelDefaultType(defaultType);
              setCreateChannelDefaultCategoryId(categoryId);
              setShowCreateChannel(true);
            }}
            onOpenServerSettings={(initialTab = 'general') => {
              setServerSettingsTab(initialTab);
              setShowServerSettings(true);
            }}
            onRetry={() => serverDetailQuery.refetch()}
            onReconnectSocket={handleReconnectSocket}
          />
        ) : (
          <RoomList
            rooms={dmRooms}
            selectedRoomId={selectedRoomId}
            isLoading={roomsQuery.isLoading}
            isError={roomsQuery.isError}
            error={roomsQuery.error}
            socketState={socketState}
            onSelectRoom={handleSelectRoom}
            onOpenCreateRoom={() => {
              createRoomMutation.reset();
              setShowNewRoom(true);
            }}
            onRetryRooms={() => roomsQuery.refetch()}
            onReconnectSocket={handleReconnectSocket}
          />
        )}
      </div>

      {/* Center Pane: Active Conversation */}
      <section
        aria-label="พื้นที่สนทนา"
        className={`h-full min-w-0 flex-1 flex-col overflow-hidden bg-dc-canvas ${
          mobileShowChat && activeRoom ? 'flex' : 'hidden md:flex'
        }`}
      >
        {globalNotice ? (
          <div
            role="status"
            className="flex shrink-0 items-center justify-between gap-3 bg-dc-brand px-4 py-2 text-xs font-medium text-white"
          >
            <span>{globalNotice}</span>
            <button
              type="button"
              onClick={() => setGlobalNotice(null)}
              aria-label="ปิดการแจ้งเตือน"
              className="cursor-pointer text-white/80 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {!activeRoom ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="w-full max-w-sm">
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" strokeWidth={1.75} />}
                title="เลือกห้องสนทนา"
                description="เลือกช่องข้อความหรือข้อความส่วนตัวจากรายการด้านซ้าย หรือสร้างห้องใหม่เพื่อเริ่มพูดคุย"
                action={
                  <button
                    type="button"
                    onClick={() => {
                      createRoomMutation.reset();
                      setShowNewRoom(true);
                    }}
                    className="inline-flex cursor-pointer rounded-[3px] bg-dc-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
                  >
                    สร้างห้องสนทนาใหม่
                  </button>
                }
              />
            </div>
          </div>
        ) : (
          <>
            {/* Sticky Discord Channel Top Bar (h-12) */}
            <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-dc-border-strong/60 bg-dc-canvas px-3 sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileShowChat(false);
                    setSelectedRoomId(null);
                  }}
                  aria-label="กลับไปยังรายการห้อง"
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md p-1.5 text-dc-muted hover:bg-dc-hover hover:text-dc-primary md:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>

                <span aria-hidden="true" className="flex shrink-0 text-dc-faint">
                  {activeRoom.is_group ? (
                    <Hash className="h-5 w-5" strokeWidth={2} />
                  ) : (
                    <AtSign className="h-5 w-5" strokeWidth={2} />
                  )}
                </span>

                <h2 className="truncate text-sm font-bold text-dc-primary">
                  {activeRoomDisplayName}
                </h2>

                {memberCount !== undefined ? (
                  <>
                    <span className="hidden h-4 w-px bg-dc-border sm:inline-block" aria-hidden="true" />
                    <div className="hidden items-center gap-2 text-xs text-dc-muted sm:flex">
                      <span>{memberCount} สมาชิก</span>
                      <span aria-hidden="true">•</span>
                      <span className="inline-flex items-center gap-1 text-dc-green">
                        <span className="h-2 w-2 rounded-full bg-dc-green" aria-hidden="true" />
                        ออนไลน์ {onlineCount}
                      </span>
                    </div>
                  </>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span
                  title="ข้อความเข้ารหัสด้วย PostgreSQL pgp_sym_encrypt"
                  className="hidden items-center gap-1 rounded bg-dc-input-deep px-2 py-1 font-mono-code text-[11px] text-dc-muted xl:inline-flex"
                >
                  <Lock className="h-3 w-3 text-dc-green" strokeWidth={2} />
                  pgcrypto
                </span>

                <button
                  type="button"
                  onClick={() => setShowRoomPanel((prev) => !prev)}
                  aria-expanded={showRoomPanel}
                  aria-label={showRoomPanel ? 'ซ่อนรายชื่อสมาชิก' : 'แสดงรายชื่อสมาชิก'}
                  title={showRoomPanel ? 'ซ่อนรายชื่อสมาชิก' : 'แสดงรายชื่อสมาชิก'}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60 ${
                    showRoomPanel
                      ? 'bg-dc-hover text-dc-primary'
                      : 'text-dc-muted hover:bg-dc-hover hover:text-dc-primary'
                  }`}
                >
                  <Users className="h-4 w-4" strokeWidth={2} />
                  <span className="hidden text-xs font-medium sm:inline">สมาชิก</span>
                </button>
              </div>
            </header>

            {/* Scrollable Flat Discord Message Stream */}
            <MessageList
              roomId={activeRoom.room_id}
              roomName={activeRoomDisplayName}
              isGroup={activeRoom.is_group}
              token={token}
              readReceipts={messagesQuery.data?.read_receipts ?? []}
              timelineItems={timelineItems}
              currentUserId={currentUser?.user_id ?? null}
              userNameMap={userNameMap}
              userAvatarMap={userAvatarMap}
              isLoading={messagesQuery.isLoading}
              isError={messagesQuery.isError}
              error={messagesQuery.error}
              hasMore={Boolean(messagesQuery.data?.meta?.has_more)}
              isLoadingOlder={isLoadingOlder}
              isEditingPending={editMessageMutation.isPending}
              isDeletingPending={deleteMessageMutation.isPending}
              canManageMessages={canManageMessages}
              serverOwnerId={activeServerDetail?.owner_id ?? null}
              onLoadOlder={handleLoadOlderMessages}
              onRetry={() => messagesQuery.refetch()}
              onReplyMessage={(msg) => setReplyingTo(msg)}
              onEditMessage={async (messageId, content) => {
                await editMessageMutation.mutateAsync({ messageId, content });
              }}
              onDeleteMessage={async (messageId) => {
                await deleteMessageMutation.mutateAsync(messageId);
              }}
              onToggleReaction={async (messageId, emoji) => {
                await toggleReactionMutation.mutateAsync({ messageId, emoji });
              }}
              onResetMutations={() => {
                editMessageMutation.reset();
                deleteMessageMutation.reset();
              }}
              onSelectUser={(uid) => setProfileUserId(uid)}
              onContextMenuUser={(uid, e) =>
                setContextMenu({ userId: uid, x: e.clientX, y: e.clientY })
              }
            />

            {/* Sticky Discord Composer */}
            <MessageComposer
              value={messageText}
              roomName={activeRoomDisplayName}
              isGroup={activeRoom.is_group}
              typingLabels={typingLabels}
              replyingTo={replyingTo}
              replyingToSenderName={
                replyingTo
                  ? userNameMap.get(replyingTo.sender_id) || 'ผู้ใช้'
                  : undefined
              }
              pendingAttachments={pendingAttachments}
              error={composerError}
              isSending={restSendMutation.isPending}
              disabled={!canSendMessages}
              disabledPlaceholder={
                isTimedOutInServer && activeServerDetail?.my_timeout_until
                  ? `คุณถูก Timeout ไม่สามารถส่งข้อความได้จนถึง ${formatDateTime(activeServerDetail.my_timeout_until)}`
                  : undefined
              }
              onChange={handleTyping}
              onCancelReply={() => setReplyingTo(null)}
              onFilesSelected={handleFilesSelected}
              onRemoveAttachment={handleRemoveAttachment}
              onSend={handleSendMessage}
            />
          </>
        )}
      </section>

      {/* Right Pane / Mobile Drawer: Discord Member List & Room Settings */}
      {activeRoom ? (
        <RoomDetailsPanel
          open={showRoomPanel}
          roomDetail={roomDetailQuery.data?.data ?? null}
          currentUserId={currentUser?.user_id ?? null}
          onlineUserIds={onlineUserIds}
          directoryUsers={directoryQuery.data?.data ?? []}
          isLoading={roomDetailQuery.isLoading}
          isError={roomDetailQuery.isError}
          error={roomDetailQuery.error}
          actionError={roomActionError}
          isRenaming={updateRoomMutation.isPending}
          isAddingMembers={addMembersMutation.isPending}
          isRemovingMember={removeMemberMutation.isPending}
          isDeletingRoom={deleteRoomMutation.isPending}
          onClose={() => setShowRoomPanel(false)}
          onRetry={() => roomDetailQuery.refetch()}
          onRenameRoom={(name) => updateRoomMutation.mutate(name)}
          onAddMembers={(ids) => addMembersMutation.mutate(ids)}
          onRemoveMember={(userId) => removeMemberMutation.mutate(userId)}
          onDeleteRoom={() => deleteRoomMutation.mutate()}
          serverMembers={activeServerDetail?.members}
          serverRoles={activeServerDetail?.roles}
          onSelectUser={(uid) => setProfileUserId(uid)}
          onContextMenuUser={(uid, e) =>
            setContextMenu({ userId: uid, x: e.clientX, y: e.clientY })
          }
        />
      ) : null}

      {/* Create Room Modal */}
      <CreateRoomModal
        open={showNewRoom}
        users={selectableUsers}
        token={token}
        currentUserId={currentUser?.user_id ?? null}
        isPending={createRoomMutation.isPending}
        error={createRoomMutation.error}
        onClose={() => setShowNewRoom(false)}
        onSubmit={(payload) => createRoomMutation.mutate(payload)}
      />

      {/* Create Server Modal */}
      <CreateServerModal
        open={showCreateServer}
        isPending={createServerMutation.isPending}
        error={createServerMutation.error}
        onClose={() => setShowCreateServer(false)}
        onSubmit={(name) => createServerMutation.mutate(name)}
      />

      {/* Create Channel Modal */}
      <CreateChannelModal
        open={showCreateChannel}
        defaultType={createChannelDefaultType}
        defaultCategoryId={createChannelDefaultCategoryId}
        categories={activeServerDetail?.categories ?? []}
        isPending={createChannelMutation.isPending}
        error={createChannelMutation.error}
        onClose={() => setShowCreateChannel(false)}
        onSubmit={(payload) => createChannelMutation.mutate(payload)}
      />

      {/* Join Server by Invite Modal */}
      <JoinInviteModal
        open={showJoinInvite}
        token={token}
        onClose={() => setShowJoinInvite(false)}
        onJoined={(server) => {
          queryClient.invalidateQueries({ queryKey: queryKeys.servers });
          queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
          setSelectedServerId(server.server_id);
          setSelectedRoomId(null);
          setMobileShowChat(false);
        }}
      />

      {/* Server Settings, Invites & Members Modal */}
      <ServerSettingsModal
        open={showServerSettings}
        initialTab={serverSettingsTab}
        token={token}
        serverDetail={activeServerDetail}
        currentUserId={currentUser?.user_id ?? null}
        onlineUserIds={onlineUserIds}
        onClose={() => setShowServerSettings(false)}
        onRenameServer={async (name) => {
          if (!selectedServerId || !token) return;
          await updateServerName(token, selectedServerId, { name });
          queryClient.invalidateQueries({ queryKey: queryKeys.servers });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onDeleteServer={async () => {
          if (!selectedServerId || !token) return;
          await deleteServer(token, selectedServerId);
          queryClient.invalidateQueries({ queryKey: queryKeys.servers });
          queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
          setSelectedServerId(null);
          setSelectedRoomId(null);
          setMobileShowChat(false);
        }}
        onLeaveServer={async () => {
          if (!selectedServerId || !token) return;
          await leaveServer(token, selectedServerId);
          queryClient.invalidateQueries({ queryKey: queryKeys.servers });
          queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
          setSelectedServerId(null);
          setSelectedRoomId(null);
          setMobileShowChat(false);
        }}
        onRenameChannel={async (roomId, name) => {
          if (!selectedServerId || !token) return;
          await updateChannel(token, selectedServerId, roomId, { name });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
          queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
        }}
        onMoveChannelCategory={async (roomId, categoryId) => {
          if (!selectedServerId || !token) return;
          await updateChannel(token, selectedServerId, roomId, { category_id: categoryId });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
          queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
        }}
        onCreateCategory={async (name) => {
          if (!selectedServerId || !token) return;
          await createCategory(token, selectedServerId, { name });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onRenameCategory={async (categoryId, name) => {
          if (!selectedServerId || !token) return;
          await updateCategory(token, selectedServerId, categoryId, { name });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onDeleteCategory={async (categoryId) => {
          if (!selectedServerId || !token) return;
          await deleteCategory(token, selectedServerId, categoryId);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onCreateRole={async (payload) => {
          if (!selectedServerId || !token) return;
          await createServerRole(token, selectedServerId, payload);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onUpdateRole={async (roleId, payload) => {
          if (!selectedServerId || !token) return;
          await updateServerRole(token, selectedServerId, roleId, payload);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onDeleteRole={async (roleId) => {
          if (!selectedServerId || !token) return;
          await deleteServerRole(token, selectedServerId, roleId);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onUpdateMemberRoles={async (userId, roleIds) => {
          if (!selectedServerId || !token) return;
          await updateMemberRoles(token, selectedServerId, userId, { role_ids: roleIds });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onDeleteChannel={async (roomId) => {
          if (!selectedServerId || !token) return;
          await deleteChannel(token, selectedServerId, roomId);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
          queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
          if (selectedRoomId === roomId) {
            setSelectedRoomId(null);
          }
        }}
        onKickMember={async (userId) => {
          if (!selectedServerId || !token) return;
          await kickServerMember(token, selectedServerId, userId);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onUpdateMemberRole={async (userId, role: Exclude<ServerRole, 'OWNER'>) => {
          if (!selectedServerId || !token) return;
          await updateServerMemberRole(token, selectedServerId, userId, { role });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
      />

      {/* User Profile Modal */}
      <UserProfileModal
        userId={profileUserId}
        token={token}
        currentUserId={currentUser?.user_id ?? null}
        initialUser={
          profileUserId
            ? (directoryQuery.data?.data ?? []).find((u) => u.user_id === profileUserId) ??
              roomDetailQuery.data?.data?.members.find((m) => m.user_id === profileUserId)?.user ??
              activeServerDetail?.members.find((m) => m.user_id === profileUserId)?.user ??
              null
            : null
        }
        isOnline={
          profileUserId
            ? profileUserId === currentUser?.user_id || onlineUserIds.has(profileUserId)
            : false
        }
        serverMember={
          profileUserId && isServerRoom
            ? activeServerDetail?.members.find((m) => m.user_id === profileUserId) ?? null
            : null
        }
        serverRoles={isServerRoom ? activeServerDetail?.roles ?? [] : []}
        onClose={() => setProfileUserId(null)}
        onStartDm={async (targetUserId) => {
          if (!token) return;
          const res = await createRoom(token, {
            is_group: false,
            member_ids: [targetUserId],
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
          setSelectedServerId(null);
          setSelectedRoomId(res.data.room_id);
          setMobileShowChat(true);
          socketRef.current?.emit('room:join', { roomId: res.data.room_id });
        }}
      />

      {/* Discord-style Right-Click Member Context Menu */}
      <MemberContextMenu
        menu={contextMenu}
        currentUserId={currentUser?.user_id ?? null}
        displayName={
          contextMenu ? userNameMap.get(contextMenu.userId) || 'ผู้ใช้' : ''
        }
        serverMember={
          contextMenu && isServerRoom
            ? activeServerDetail?.members.find((m) => m.user_id === contextMenu.userId) ?? null
            : null
        }
        serverRoles={isServerRoom ? activeServerDetail?.roles ?? [] : []}
        isServerOwner={Boolean(isServerRoom && activeServerDetail?.my_role === 'OWNER')}
        canManageRoles={Boolean(isServerRoom && hasServerPerm('MANAGE_ROLES'))}
        canKickMember={Boolean(isServerRoom && hasServerPerm('KICK_MEMBERS'))}
        canBanMember={Boolean(isServerRoom && hasServerPerm('BAN_MEMBERS'))}
        canModerateMember={Boolean(isServerRoom && hasServerPerm('MODERATE_MEMBERS'))}
        onClose={() => setContextMenu(null)}
        onViewProfile={(uid) => setProfileUserId(uid)}
        onStartDm={async (targetUserId) => {
          if (!token) return;
          const res = await createRoom(token, {
            is_group: false,
            member_ids: [targetUserId],
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
          setSelectedServerId(null);
          setSelectedRoomId(res.data.room_id);
          setMobileShowChat(true);
          socketRef.current?.emit('room:join', { roomId: res.data.room_id });
        }}
        onUpdateMemberRoles={async (userId, roleIds) => {
          if (!selectedServerId || !token) return;
          await updateMemberRoles(token, selectedServerId, userId, { role_ids: roleIds });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onUpdateMemberRole={async (userId, role) => {
          if (!selectedServerId || !token) return;
          await updateServerMemberRole(token, selectedServerId, userId, { role });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onKickMember={async (userId) => {
          if (!selectedServerId || !token) return;
          await kickServerMember(token, selectedServerId, userId);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
          if (selectedRoomId) {
            queryClient.invalidateQueries({ queryKey: queryKeys.roomDetail(selectedRoomId) });
          }
        }}
        onTimeoutMember={async (userId, durationMinutes) => {
          if (!selectedServerId || !token) return;
          await timeoutServerMember(token, selectedServerId, userId, durationMinutes);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
        }}
        onBanMember={async (userId) => {
          if (!selectedServerId || !token) return;
          await banServerMember(token, selectedServerId, userId);
          queryClient.invalidateQueries({ queryKey: queryKeys.serverDetail(selectedServerId) });
          queryClient.invalidateQueries({ queryKey: queryKeys.serverBans(selectedServerId) });
          if (selectedRoomId) {
            queryClient.invalidateQueries({ queryKey: queryKeys.roomDetail(selectedRoomId) });
          }
        }}
      />
    </div>
  );
}
