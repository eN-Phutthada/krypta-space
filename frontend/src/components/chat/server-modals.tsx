'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Crown,
  Hash,
  Link2,
  LogOut,
  Shield,
  Trash2,
  UserMinus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  createInvite,
  fetchInvitePreview,
  fetchInvites,
  joinByInvite,
  revokeInvite,
} from '@/lib/api';
import { formatDateTime, getUserDisplayName } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import type {
  ChannelType,
  InvitePreview,
  Room,
  Server,
  ServerDetail,
  ServerRole,
} from '@/types/api';
import { ErrorBanner, UserAvatar } from '@/components/ui';

function extractInviteCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const pathMatch = trimmed.match(/\/invites?\/([^/?#\s]+)/i);
  if (pathMatch && pathMatch[1]) return pathMatch[1].trim();
  const queryMatch = trimmed.match(/[?&](?:invite|code)=([^&#\s]+)/i);
  if (queryMatch && queryMatch[1]) return queryMatch[1].trim();
  return trimmed;
}

function normalizeInviteError(err: unknown): unknown {
  if (!(err instanceof ApiError)) return err;
  const msg = err.message.toLowerCase();
  if (err.status === 400) {
    return new ApiError(
      'รูปแบบรหัสคำเชิญไม่ถูกต้อง (กรุณาใส่รหัส 4–16 ตัวอักษร หรือลิงก์ /invite/รหัส)',
      400
    );
  }
  if (err.status === 410) {
    if (msg.includes('maximum uses')) {
      return new ApiError(
        'ลิงก์คำเชิญนี้ถูกใช้ครบจำนวนสูงสุดแล้ว กรุณาขอลิงก์ใหม่จากเจ้าของหรือแอดมินเซิร์ฟเวอร์',
        410
      );
    }
    if (msg.includes('expired')) {
      return new ApiError('ลิงก์คำเชิญนี้หมดอายุแล้ว กรุณาขอลิงก์ใหม่', 410);
    }
    return new ApiError('ลิงก์คำเชิญนี้หมดอายุหรือถูกใช้ครบจำนวนแล้ว', 410);
  }
  if (err.status === 404) {
    return new ApiError('ไม่พบลิงก์คำเชิญนี้ รหัสอาจไม่ถูกต้องหรือถูกยกเลิกแล้ว', 404);
  }
  return err;
}

/* -------------------------------------------------------------------------- */
/* CreateServerModal                                                          */
/* -------------------------------------------------------------------------- */

interface CreateServerModalProps {
  open: boolean;
  isPending: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (name: string) => void;
}

export function CreateServerModal({
  open,
  isPending,
  error,
  onClose,
  onSubmit,
}: CreateServerModalProps) {
  const [name, setName] = useState('');

  useEffect(() => {
    if (open) setName('');
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) return;
    onSubmit(trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-server-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-lg border border-dc-border-strong bg-dc-sidebar p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="create-server-title" className="text-base font-bold text-dc-primary">
            สร้างเซิร์ฟเวอร์ใหม่
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1 text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? <ErrorBanner error={error} /> : null}

          <div>
            <label
              htmlFor="server-name-input"
              className="mb-1.5 block text-xs font-bold tracking-wide text-dc-muted uppercase"
            >
              ชื่อเซิร์ฟเวอร์
            </label>
            <input
              id="server-name-input"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น Krypta Dev"
              className="w-full rounded-[3px] border border-dc-border bg-dc-input-deep px-3 py-2 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none"
              autoFocus
            />
            <p className="mt-1 text-[11px] text-dc-faint">
              ระบบจะสร้างช่อง #general ให้อัตโนมัติ
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[3px] px-4 py-2 text-xs font-semibold text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isPending || name.trim().length < 2}
              className="cursor-pointer rounded-[3px] bg-dc-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending ? 'กำลังสร้าง...' : 'สร้างเซิร์ฟเวอร์'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* CreateChannelModal                                                         */
/* -------------------------------------------------------------------------- */

interface CreateChannelModalProps {
  open: boolean;
  defaultType: ChannelType;
  isPending: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (payload: { name: string; channel_type: ChannelType }) => void;
}

export function CreateChannelModal({
  open,
  defaultType,
  isPending,
  error,
  onClose,
  onSubmit,
}: CreateChannelModalProps) {
  const [name, setName] = useState('');
  const [channelType, setChannelType] = useState<ChannelType>(defaultType);

  useEffect(() => {
    if (open) {
      setName('');
      setChannelType(defaultType);
    }
  }, [open, defaultType]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit({ name: trimmed, channel_type: channelType });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-channel-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-lg border border-dc-border-strong bg-dc-sidebar p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="create-channel-title" className="text-base font-bold text-dc-primary">
            สร้างช่องใหม่
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1 text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? <ErrorBanner error={error} /> : null}

          <div className="space-y-2">
            <span className="block text-xs font-bold tracking-wide text-dc-muted uppercase">
              ประเภทช่อง
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChannelType('TEXT')}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  channelType === 'TEXT'
                    ? 'border-dc-brand bg-dc-brand/15 text-dc-primary'
                    : 'border-dc-border bg-dc-input-deep text-dc-muted hover:text-dc-primary'
                }`}
              >
                <Hash className="h-4 w-4 shrink-0" />
                <span>ช่องข้อความ</span>
              </button>
              <button
                type="button"
                onClick={() => setChannelType('VOICE')}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  channelType === 'VOICE'
                    ? 'border-dc-brand bg-dc-brand/15 text-dc-primary'
                    : 'border-dc-border bg-dc-input-deep text-dc-muted hover:text-dc-primary'
                }`}
              >
                <Volume2 className="h-4 w-4 shrink-0" />
                <span>ช่องเสียง</span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="channel-name-input"
              className="mb-1.5 block text-xs font-bold tracking-wide text-dc-muted uppercase"
            >
              ชื่อช่อง
            </label>
            <input
              id="channel-name-input"
              type="text"
              required
              minLength={1}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={channelType === 'TEXT' ? 'เช่น announcements' : 'เช่น Lounge'}
              className="w-full rounded-[3px] border border-dc-border bg-dc-input-deep px-3 py-2 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none"
              autoFocus
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[3px] px-4 py-2 text-xs font-semibold text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isPending || name.trim().length < 1}
              className="cursor-pointer rounded-[3px] bg-dc-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending ? 'กำลังสร้าง...' : 'สร้างช่อง'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* JoinInviteModal                                                            */
/* -------------------------------------------------------------------------- */

interface JoinInviteModalProps {
  open: boolean;
  token: string | null;
  onClose: () => void;
  onJoined: (server: Server) => void;
}

export function JoinInviteModal({
  open,
  token,
  onClose,
  onJoined,
}: JoinInviteModalProps) {
  const [input, setInput] = useState('');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [activeError, setActiveError] = useState<unknown>(null);

  const previewMutation = useMutation({
    mutationFn: (code: string) => fetchInvitePreview(token, code),
    onSuccess: (res) => {
      setPreview(res.data);
      setActiveError(null);
    },
    onError: (err) => {
      setPreview(null);
      setActiveError(err);
    },
  });

  const joinMutation = useMutation({
    mutationFn: (code: string) => joinByInvite(token, code),
    onSuccess: (res) => {
      setActiveError(null);
      onJoined(res.data);
      onClose();
    },
    onError: (err) => {
      setActiveError(err);
    },
  });

  useEffect(() => {
    if (open) {
      setInput('');
      setPreview(null);
      setActiveError(null);
      previewMutation.reset();
      joinMutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const code = extractInviteCode(input);
  const isSubmitting = previewMutation.isPending || joinMutation.isPending;

  const handleCheck = (e: FormEvent) => {
    e.preventDefault();
    if (!code || isSubmitting) return;
    previewMutation.mutate(code);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-invite-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-lg border border-dc-border-strong bg-dc-sidebar p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="join-invite-title" className="text-base font-bold text-dc-primary">
            เข้าร่วมเซิร์ฟเวอร์ด้วย Invite
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1 text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleCheck} className="space-y-4">
          {activeError ? (
            <div className={`transition-opacity duration-150 ${isSubmitting ? 'opacity-60' : 'opacity-100'}`}>
              <ErrorBanner error={normalizeInviteError(activeError)} />
            </div>
          ) : null}

          <div>
            <label
              htmlFor="invite-code-input"
              className="mb-1.5 block text-xs font-bold tracking-wide text-dc-muted uppercase"
            >
              ลิงก์คำเชิญ หรือ รหัส Invite
            </label>
            <div className="flex gap-2">
              <input
                id="invite-code-input"
                type="text"
                required
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setPreview(null);
                  setActiveError(null);
                }}
                placeholder="เช่น aBc123Xy หรือ http://.../invite/aBc123Xy"
                className="min-w-0 flex-1 rounded-[3px] border border-dc-border bg-dc-input-deep px-3 py-2 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                disabled={previewMutation.isPending || code.length < 4}
                className="shrink-0 cursor-pointer rounded-[3px] bg-dc-hover px-3 py-2 text-xs font-semibold text-dc-primary transition-colors hover:bg-dc-selected disabled:cursor-not-allowed disabled:opacity-50"
              >
                {previewMutation.isPending ? 'กำลังเช็ก...' : 'ตรวจสอบ'}
              </button>
            </div>
          </div>

          {preview ? (
            <div className="rounded-md border border-dc-border bg-dc-input-deep p-3.5">
              <p className="text-[11px] font-bold tracking-wide text-dc-muted uppercase">
                คุณได้รับเชิญเข้าร่วม
              </p>
              <p className="mt-1 text-sm font-bold text-dc-primary">
                {preview.server.name}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-dc-muted">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  {preview.server.member_count} สมาชิก
                </span>
                {preview.max_uses !== null ? (
                  <span>
                    ใช้ไป {preview.uses_count}/{preview.max_uses} ครั้ง
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[3px] px-4 py-2 text-xs font-semibold text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={isSubmitting || code.length < 4}
              onClick={() => {
                if (!code || isSubmitting) return;
                joinMutation.mutate(code);
              }}
              className="cursor-pointer rounded-[3px] bg-dc-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {joinMutation.isPending ? 'กำลังเข้าร่วม...' : 'เข้าร่วมเซิร์ฟเวอร์'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ServerSettingsModal                                                        */
/* -------------------------------------------------------------------------- */

interface ServerSettingsModalProps {
  open: boolean;
  initialTab: 'general' | 'invites' | 'members';
  token: string | null;
  serverDetail: ServerDetail | null;
  currentUserId: string | null;
  onlineUserIds: Set<string>;
  onClose: () => void;
  onRenameServer: (name: string) => Promise<void>;
  onDeleteServer: () => Promise<void>;
  onLeaveServer: () => Promise<void>;
  onRenameChannel: (roomId: string, name: string) => Promise<void>;
  onDeleteChannel: (roomId: string) => Promise<void>;
  onKickMember: (userId: string) => Promise<void>;
  onUpdateMemberRole: (userId: string, role: Exclude<ServerRole, 'OWNER'>) => Promise<void>;
}

export function ServerSettingsModal({
  open,
  initialTab,
  token,
  serverDetail,
  currentUserId,
  onlineUserIds,
  onClose,
  onRenameServer,
  onDeleteServer,
  onLeaveServer,
  onRenameChannel,
  onDeleteChannel,
  onKickMember,
  onUpdateMemberRole,
}: ServerSettingsModalProps) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'general' | 'invites' | 'members'>(initialTab);
  const [serverName, setServerName] = useState('');
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editingChannelName, setEditingChannelName] = useState('');
  const [maxUsesInput, setMaxUsesInput] = useState('');
  const [expiresHoursInput, setExpiresHoursInput] = useState('24');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setServerName(serverDetail?.name ?? '');
      setEditingChannelId(null);
      setActionError(null);
      setCopiedCode(null);
    }
  }, [open, initialTab, serverDetail?.name]);

  const myRole = serverDetail?.my_role ?? 'MEMBER';
  const isOwner = myRole === 'OWNER';
  const isAdmin = myRole === 'OWNER' || myRole === 'ADMIN';
  const serverId = serverDetail?.server_id ?? '';

  const invitesQuery = useQuery({
    queryKey: queryKeys.serverInvites(serverId),
    queryFn: () => fetchInvites(token!, serverId),
    enabled: open && Boolean(token && serverId && isAdmin && tab === 'invites'),
  });

  const createInviteMutation = useMutation({
    mutationFn: () =>
      createInvite(token!, serverId, {
        max_uses: maxUsesInput.trim() ? Number(maxUsesInput) : null,
        expires_in_hours: expiresHoursInput.trim() ? Number(expiresHoursInput) : null,
      }),
    onSuccess: (res) => {
      if (isAdmin) {
        queryClient.invalidateQueries({ queryKey: queryKeys.serverInvites(serverId) });
      }
      setLastCreatedInviteCode(res.data.code);
      setActionError(null);
    },
    onError: (err) => setActionError(err),
  });

  const [lastCreatedInviteCode, setLastCreatedInviteCode] = useState<string | null>(null);

  useEffect(() => {
    if (open) setLastCreatedInviteCode(null);
  }, [open]);

  const revokeInviteMutation = useMutation({
    mutationFn: (inviteId: string) => revokeInvite(token!, serverId, inviteId),
    onSuccess: (_, inviteId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.serverInvites(serverId) });
      const revoked = (invitesQuery.data?.data ?? []).find((i) => i.invite_id === inviteId);
      if (revoked) {
        queryClient.removeQueries({ queryKey: queryKeys.invitePreview(revoked.code) });
        if (lastCreatedInviteCode === revoked.code) {
          setLastCreatedInviteCode(null);
        }
      }
    },
    onError: (err) => setActionError(err),
  });

  if (!open || !serverDetail) return null;

  const copyInviteLink = async (code: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const link = `${origin}/invite/${code}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const runAction = async (fn: () => Promise<void>) => {
    setActionError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="server-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-lg border border-dc-border-strong bg-dc-sidebar shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-dc-border-strong/60 px-5 py-3.5">
          <div>
            <h2 id="server-settings-title" className="text-base font-bold text-dc-primary">
              {serverDetail.name}
            </h2>
            <p className="text-[11px] text-dc-muted">บทบาทของคุณ: {myRole}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cursor-pointer rounded p-1 text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 gap-1 border-b border-dc-border-strong/60 px-5 pt-2">
          {[
            { id: 'general' as const, label: 'ทั่วไป & ช่อง' },
            { id: 'invites' as const, label: 'Invite Links' },
            { id: 'members' as const, label: `สมาชิก (${serverDetail.members.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActionError(null);
                setTab(item.id);
              }}
              className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? 'border-dc-brand text-dc-primary'
                  : 'border-transparent text-dc-muted hover:text-dc-primary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {actionError ? <ErrorBanner error={actionError} /> : null}

          {tab === 'general' ? (
            <div className="space-y-6">
              {/* Rename server */}
              {isAdmin ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = serverName.trim();
                    if (trimmed.length < 2) return;
                    runAction(() => onRenameServer(trimmed));
                  }}
                  className="space-y-2"
                >
                  <label className="block text-xs font-bold tracking-wide text-dc-muted uppercase">
                    ชื่อเซิร์ฟเวอร์
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={serverName}
                      onChange={(e) => setServerName(e.target.value)}
                      className="min-w-0 flex-1 rounded-[3px] border border-dc-border bg-dc-input-deep px-3 py-1.5 text-sm text-dc-primary focus:border-dc-brand focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || serverName.trim().length < 2 || serverName.trim() === serverDetail.name}
                      className="cursor-pointer rounded-[3px] bg-dc-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      บันทึกชื่อ
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Manage channels */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold tracking-wide text-dc-muted uppercase">
                  ช่องทั้งหมด ({serverDetail.channels.length})
                </h3>
                <div className="divide-y divide-dc-border rounded-md border border-dc-border bg-dc-input-deep">
                  {serverDetail.channels.map((ch: Room) => {
                    const isEditing = editingChannelId === ch.room_id;
                    const Icon = ch.channel_type === 'VOICE' ? Volume2 : Hash;
                    return (
                      <div
                        key={ch.room_id}
                        className="flex items-center justify-between gap-2 px-3 py-2"
                      >
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = editingChannelName.trim();
                              if (!trimmed) return;
                              runAction(async () => {
                                await onRenameChannel(ch.room_id, trimmed);
                                setEditingChannelId(null);
                              });
                            }}
                            className="flex flex-1 items-center gap-2"
                          >
                            <input
                              type="text"
                              value={editingChannelName}
                              onChange={(e) => setEditingChannelName(e.target.value)}
                              className="min-w-0 flex-1 rounded border border-dc-border bg-dc-sidebar px-2 py-1 text-xs text-dc-primary focus:border-dc-brand focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="submit"
                              disabled={busy}
                              className="cursor-pointer rounded bg-dc-brand px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              บันทึก
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingChannelId(null)}
                              className="cursor-pointer rounded px-2 py-1 text-[11px] text-dc-muted hover:text-dc-primary"
                            >
                              ยกเลิก
                            </button>
                          </form>
                        ) : (
                          <>
                            <div className="flex min-w-0 items-center gap-2">
                              <Icon className="h-4 w-4 shrink-0 text-dc-faint" />
                              <span className="truncate text-sm text-dc-primary">
                                {ch.name}
                              </span>
                            </div>
                            {isAdmin ? (
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingChannelId(ch.room_id);
                                    setEditingChannelName(ch.name ?? '');
                                  }}
                                  className="cursor-pointer rounded px-2 py-1 text-[11px] font-medium text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
                                >
                                  เปลี่ยนชื่อ
                                </button>
                                {serverDetail.channels.length > 1 ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => runAction(() => onDeleteChannel(ch.room_id))}
                                    aria-label={`ลบช่อง ${ch.name}`}
                                    className="cursor-pointer rounded p-1 text-dc-red hover:bg-dc-red/10 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Danger zone */}
              <div className="border-t border-dc-border pt-4">
                {isOwner ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`ยืนยันการลบเซิร์ฟเวอร์ "${serverDetail.name}"?`)) {
                        runAction(async () => {
                          await onDeleteServer();
                          onClose();
                        });
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] bg-dc-red px-3.5 py-2 text-xs font-semibold text-white hover:bg-dc-red-hover disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    ลบเซิร์ฟเวอร์นี้
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`ต้องการออกจากเซิร์ฟเวอร์ "${serverDetail.name}" หรือไม่?`)) {
                        runAction(async () => {
                          await onLeaveServer();
                          onClose();
                        });
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] bg-dc-red px-3.5 py-2 text-xs font-semibold text-white hover:bg-dc-red-hover disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    ออกจากเซิร์ฟเวอร์
                  </button>
                )}
              </div>
            </div>
          ) : null}

          {tab === 'invites' ? (
            <div className="space-y-5">
              {/* Create Invite */}
              <div className="rounded-md border border-dc-border bg-dc-input-deep p-4 space-y-3">
                <h3 className="text-xs font-bold tracking-wide text-dc-muted uppercase">
                  สร้างลิงก์คำเชิญใหม่
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-dc-muted">
                      จำนวนครั้งสูงสุด (ว่าง = ไม่จำกัด)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={maxUsesInput}
                      onChange={(e) => setMaxUsesInput(e.target.value)}
                      placeholder="ไม่จำกัด"
                      className="w-full rounded-[3px] border border-dc-border bg-dc-sidebar px-2.5 py-1.5 text-xs text-dc-primary focus:border-dc-brand focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-dc-muted">
                      หมดอายุใน (ชั่วโมง, ว่าง = ไม่หมดอายุ)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={expiresHoursInput}
                      onChange={(e) => setExpiresHoursInput(e.target.value)}
                      placeholder="24"
                      className="w-full rounded-[3px] border border-dc-border bg-dc-sidebar px-2.5 py-1.5 text-xs text-dc-primary focus:border-dc-brand focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={createInviteMutation.isPending}
                    onClick={() => createInviteMutation.mutate()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] bg-dc-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-dc-brand-hover disabled:opacity-50"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {createInviteMutation.isPending ? 'กำลังสร้าง...' : 'สร้าง Invite Link'}
                  </button>

                  {lastCreatedInviteCode ? (
                    <button
                      type="button"
                      onClick={() => copyInviteLink(lastCreatedInviteCode)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] bg-dc-green/15 px-3 py-1.5 font-mono-code text-xs font-semibold text-dc-green hover:bg-dc-green/25"
                    >
                      {copiedCode === lastCreatedInviteCode ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {lastCreatedInviteCode} (คลิกเพื่อคัดลอก)
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Active Invites List (OWNER/ADMIN) */}
              {isAdmin ? (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold tracking-wide text-dc-muted uppercase">
                    ลิงก์คำเชิญที่ใช้งานอยู่
                  </h3>
                  {invitesQuery.isLoading ? (
                    <p className="text-xs text-dc-muted">กำลังโหลดรายการ...</p>
                  ) : (invitesQuery.data?.data ?? []).length === 0 ? (
                    <p className="text-xs text-dc-faint">ยังไม่มี Invite Link</p>
                  ) : (
                    <div className="divide-y divide-dc-border rounded-md border border-dc-border bg-dc-input-deep">
                      {(invitesQuery.data?.data ?? []).map((inv) => (
                        <div
                          key={inv.invite_id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-code text-xs font-bold text-dc-primary">
                                {inv.code}
                              </span>
                              <span className="text-[11px] text-dc-muted">
                                ใช้ไป {inv.uses_count}
                                {inv.max_uses !== null ? `/${inv.max_uses}` : ' (ไม่จำกัด)'}
                              </span>
                            </div>
                            <p className="text-[11px] text-dc-faint">
                              {inv.expires_at
                                ? `หมดอายุ: ${formatDateTime(inv.expires_at)}`
                                : 'ไม่มีวันหมดอายุ'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyInviteLink(inv.code)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded bg-dc-sidebar px-2.5 py-1 text-[11px] font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary"
                            >
                              {copiedCode === inv.code ? (
                                <>
                                  <Check className="h-3 w-3 text-dc-green" />
                                  คัดลอกแล้ว
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  คัดลอกลิงก์
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={revokeInviteMutation.isPending}
                              onClick={() => revokeInviteMutation.mutate(inv.invite_id)}
                              aria-label={`ยกเลิก invite ${inv.code}`}
                              className="cursor-pointer rounded p-1.5 text-dc-red hover:bg-dc-red/10 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === 'members' ? (
            <div className="divide-y divide-dc-border rounded-md border border-dc-border bg-dc-input-deep">
              {serverDetail.members.map((m) => {
                const isSelf = m.user_id === currentUserId;
                const displayName = m.user ? getUserDisplayName(m.user) : m.user_id;
                const isOnline = isSelf || onlineUserIds.has(m.user_id);
                const canKick =
                  !isSelf &&
                  ((isOwner && m.role !== 'OWNER') ||
                    (myRole === 'ADMIN' && m.role === 'MEMBER'));
                const canChangeRole = isOwner && m.role !== 'OWNER' && !isSelf;

                return (
                  <div
                    key={m.server_member_id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar
                        name={displayName}
                        seed={m.user_id}
                        avatarUrl={m.user?.avatar_url}
                        size="sm"
                        online={isOnline}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-dc-primary">
                            {displayName}
                          </span>
                          {m.role === 'OWNER' ? (
                            <Crown className="h-3.5 w-3.5 shrink-0 text-dc-yellow" />
                          ) : m.role === 'ADMIN' ? (
                            <Shield className="h-3.5 w-3.5 shrink-0 text-dc-brand" />
                          ) : null}
                          {isSelf ? (
                            <span className="text-[10px] text-dc-faint">(คุณ)</span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-dc-faint">{m.role}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canChangeRole ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(() =>
                              onUpdateMemberRole(
                                m.user_id,
                                m.role === 'ADMIN' ? 'MEMBER' : 'ADMIN'
                              )
                            )
                          }
                          className="cursor-pointer rounded bg-dc-sidebar px-2.5 py-1 text-[11px] font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary disabled:opacity-50"
                        >
                          {m.role === 'ADMIN' ? 'ลดเป็น MEMBER' : 'ตั้งเป็น ADMIN'}
                        </button>
                      ) : null}

                      {canKick ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(`ต้องการเตะ ${displayName} ออกจากเซิร์ฟเวอร์หรือไม่?`)) {
                              runAction(() => onKickMember(m.user_id));
                            }
                          }}
                          aria-label={`เตะ ${displayName}`}
                          className="cursor-pointer rounded p-1.5 text-dc-red hover:bg-dc-red/10 disabled:opacity-50"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
