'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  Clock,
  Copy,
  Crown,
  Hash,
  History,
  Link2,
  LogOut,
  RotateCcw,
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
  banServerMember,
  createInvite,
  fetchInvitePreview,
  fetchInvites,
  fetchServerAuditLogs,
  fetchServerBans,
  joinByInvite,
  revokeInvite,
  timeoutServerMember,
  unbanServerMember,
} from '@/lib/api';
import { formatDateTime, getUserDisplayName } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import type {
  ChannelType,
  InvitePreview,
  PermissionKey,
  Room,
  Server,
  ServerCategory,
  ServerDetail,
  ServerRole,
  ServerRoleItem,
} from '@/types/api';

const ROLE_COLOR_PRESETS = [
  '#5865F2',
  '#57F287',
  '#FEE75C',
  '#EB459E',
  '#ED4245',
  '#3BA55D',
  '#9B59B6',
  '#E67E22',
] as const;

const PERMISSION_META: Array<{ key: PermissionKey; label: string; desc: string }> = [
  { key: 'ADMINISTRATOR', label: 'ผู้ดูแลระบบ (Administrator)', desc: 'ได้รับสิทธิ์ทั้งหมดในเซิร์ฟเวอร์' },
  { key: 'MANAGE_SERVER', label: 'จัดการเซิร์ฟเวอร์', desc: 'เปลี่ยนชื่อเซิร์ฟเวอร์' },
  { key: 'MANAGE_ROLES', label: 'จัดการยศ & สิทธิ์', desc: 'สร้าง แก้ไข ลบ และมอบหมายยศ' },
  { key: 'MANAGE_CHANNELS', label: 'จัดการช่อง & หมวดหมู่', desc: 'สร้าง แก้ไข ลบช่องและหมวดหมู่' },
  { key: 'MANAGE_MESSAGES', label: 'จัดการข้อความ', desc: 'ลบข้อความของสมาชิกคนอื่นได้' },
  { key: 'KICK_MEMBERS', label: 'เตะสมาชิก', desc: 'เตะสมาชิกที่มียศต่ำกว่าออก' },
  { key: 'BAN_MEMBERS', label: 'แบนสมาชิก', desc: 'แบนและปลดแบนสมาชิกในเซิร์ฟเวอร์' },
  { key: 'MODERATE_MEMBERS', label: 'Timeout สมาชิก', desc: 'ห้ามสมาชิกส่งข้อความชั่วคราว' },
  { key: 'VIEW_AUDIT_LOG', label: 'ดู Audit Log', desc: 'ดูประวัติการดำเนินการของแอดมิน' },
  { key: 'CREATE_INVITES', label: 'สร้างคำเชิญ', desc: 'สร้าง Invite Link ชวนเพื่อน' },
  { key: 'MANAGE_INVITES', label: 'จัดการคำเชิญ', desc: 'ดูรายการและยกเลิก Invite Link' },
  { key: 'SEND_MESSAGES', label: 'ส่งข้อความ', desc: 'พิมพ์แชทและส่งไฟล์แนบในช่อง' },
];
import { ErrorBanner, UserAvatar, ConfirmModal } from '@/components/ui';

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
  if (err.status === 403 && msg.includes('banned')) {
    return new ApiError('คุณถูกแบนจากเซิร์ฟเวอร์นี้ ไม่สามารถเข้าร่วมได้', 403);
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
  defaultCategoryId?: string | null;
  categories: ServerCategory[];
  isPending: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    channel_type: ChannelType;
    category_id?: string | null;
  }) => void;
}

export function CreateChannelModal({
  open,
  defaultType,
  defaultCategoryId = null,
  categories,
  isPending,
  error,
  onClose,
  onSubmit,
}: CreateChannelModalProps) {
  const [name, setName] = useState('');
  const [channelType, setChannelType] = useState<ChannelType>(defaultType);
  const [categoryId, setCategoryId] = useState<string>(defaultCategoryId ?? '');

  useEffect(() => {
    if (open) {
      setName('');
      setChannelType(defaultType);
      setCategoryId(defaultCategoryId ?? '');
    }
  }, [open, defaultType, defaultCategoryId]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit({
      name: trimmed,
      channel_type: channelType,
      category_id: categoryId || null,
    });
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

          {categories.length > 0 ? (
            <div>
              <label
                htmlFor="channel-category-select"
                className="mb-1.5 block text-xs font-bold tracking-wide text-dc-muted uppercase"
              >
                หมวดหมู่ (Category)
              </label>
              <select
                id="channel-category-select"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-[3px] border border-dc-border bg-dc-input-deep px-3 py-2 text-sm text-dc-primary focus:border-dc-brand focus:outline-none"
              >
                <option value="">ไม่มีหมวดหมู่</option>
                {categories.map((cat) => (
                  <option key={cat.category_id} value={cat.category_id}>
                    {cat.name}
                  </option>
                ))}
              </select>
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
              <ErrorBanner
                title="ไม่สามารถตรวจสอบหรือเข้าร่วมเซิร์ฟเวอร์ได้"
                error={normalizeInviteError(activeError)}
              />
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
  initialTab: 'general' | 'roles' | 'invites' | 'members' | 'bans' | 'audit';
  token: string | null;
  serverDetail: ServerDetail | null;
  currentUserId: string | null;
  onlineUserIds: Set<string>;
  onClose: () => void;
  onRenameServer: (name: string) => Promise<void>;
  onDeleteServer: () => Promise<void>;
  onLeaveServer: () => Promise<void>;
  onRenameChannel: (roomId: string, name: string) => Promise<void>;
  onMoveChannelCategory: (roomId: string, categoryId: string | null) => Promise<void>;
  onDeleteChannel: (roomId: string) => Promise<void>;
  onCreateCategory: (name: string) => Promise<void>;
  onRenameCategory: (categoryId: string, name: string) => Promise<void>;
  onDeleteCategory: (categoryId: string) => Promise<void>;
  onCreateRole: (payload: {
    name: string;
    color?: string | null;
    permissions: PermissionKey[];
  }) => Promise<void>;
  onUpdateRole: (
    roleId: string,
    payload: { name?: string; color?: string | null; permissions?: PermissionKey[] }
  ) => Promise<void>;
  onDeleteRole: (roleId: string) => Promise<void>;
  onUpdateMemberRoles: (userId: string, roleIds: string[]) => Promise<void>;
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
  onMoveChannelCategory,
  onDeleteChannel,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
  onCreateRole,
  onUpdateRole,
  onDeleteRole,
  onUpdateMemberRoles,
  onKickMember,
  onUpdateMemberRole,
}: ServerSettingsModalProps) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'general' | 'roles' | 'invites' | 'members' | 'bans' | 'audit'>(initialTab);
  const [serverName, setServerName] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editingChannelName, setEditingChannelName] = useState('');
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleColor, setNewRoleColor] = useState<string>(ROLE_COLOR_PRESETS[0]);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [roleNameDraft, setRoleNameDraft] = useState('');
  const [roleColorDraft, setRoleColorDraft] = useState<string>('#5865F2');
  const [rolePermsDraft, setRolePermsDraft] = useState<PermissionKey[]>([]);
  const [maxUsesInput, setMaxUsesInput] = useState('');
  const [expiresHoursInput, setExpiresHoursInput] = useState('24');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setServerName(serverDetail?.name ?? '');
      setEditingChannelId(null);
      setActionError(null);
      setCopiedCode(null);
      const firstRole = serverDetail?.roles?.[0] ?? null;
      setSelectedRoleId(firstRole?.role_id ?? null);
    }
  }, [open, initialTab, serverDetail?.name, serverDetail?.roles]);

  const activeRoleItem: ServerRoleItem | null =
    (serverDetail?.roles ?? []).find((r) => r.role_id === selectedRoleId) ??
    serverDetail?.roles?.[0] ??
    null;

  useEffect(() => {
    if (activeRoleItem) {
      setRoleNameDraft(activeRoleItem.name);
      setRoleColorDraft(activeRoleItem.color || '#5865F2');
      setRolePermsDraft(activeRoleItem.permissions ?? []);
    }
  }, [activeRoleItem?.role_id, activeRoleItem?.name, activeRoleItem?.color, activeRoleItem?.permissions]);

  const myRole = serverDetail?.my_role ?? 'MEMBER';
  const myPermissions = new Set<PermissionKey>(serverDetail?.my_permissions ?? []);
  const hasPerm = (perm: PermissionKey) =>
    myRole === 'OWNER' ||
    myPermissions.has('ADMINISTRATOR') ||
    myPermissions.has(perm);
  const isOwner = myRole === 'OWNER';
  const canManageServer = hasPerm('MANAGE_SERVER');
  const canManageChannels = hasPerm('MANAGE_CHANNELS');
  const canManageRoles = hasPerm('MANAGE_ROLES');
  const canManageInvites = hasPerm('MANAGE_INVITES');
  const canCreateInvites = hasPerm('CREATE_INVITES');
  const canKickMembers = hasPerm('KICK_MEMBERS');
  const canBanMembers = hasPerm('BAN_MEMBERS');
  const canModerateMembers = hasPerm('MODERATE_MEMBERS');
  const canViewAuditLog = hasPerm('VIEW_AUDIT_LOG') || canManageServer;
  const isAdmin = canManageServer || canManageChannels;
  const serverId = serverDetail?.server_id ?? '';

  const invitesQuery = useQuery({
    queryKey: queryKeys.serverInvites(serverId),
    queryFn: () => fetchInvites(token!, serverId),
    enabled: open && Boolean(token && serverId && canManageInvites && tab === 'invites'),
  });

  const bansQuery = useQuery({
    queryKey: queryKeys.serverBans(serverId),
    queryFn: () => fetchServerBans(token!, serverId),
    enabled: open && Boolean(token && serverId && canBanMembers && tab === 'bans'),
  });

  const auditLogsQuery = useQuery({
    queryKey: queryKeys.serverAuditLogs(serverId),
    queryFn: () => fetchServerAuditLogs(token!, serverId),
    enabled: open && Boolean(token && serverId && canViewAuditLog && tab === 'audit'),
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
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-dc-border-strong/60 px-5 pt-2">
          {[
            { id: 'general' as const, label: 'ทั่วไป & ช่อง', show: true },
            { id: 'roles' as const, label: `ยศ & สิทธิ์ (${(serverDetail.roles ?? []).length})`, show: true },
            { id: 'invites' as const, label: 'Invite Links', show: true },
            { id: 'members' as const, label: `สมาชิก (${serverDetail.members.length})`, show: true },
            { id: 'bans' as const, label: 'รายการแบน', show: canBanMembers },
            { id: 'audit' as const, label: 'Audit Log', show: canViewAuditLog },
          ]
            .filter((item) => item.show)
            .map((item) => (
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
                              <div className="flex shrink-0 items-center gap-1.5">
                                {(serverDetail.categories ?? []).length > 0 ? (
                                  <select
                                    aria-label={`หมวดหมู่ของ ${ch.name}`}
                                    disabled={busy}
                                    value={ch.category_id ?? ''}
                                    onChange={(e) =>
                                      runAction(() =>
                                        onMoveChannelCategory(
                                          ch.room_id,
                                          e.target.value || null
                                        )
                                      )
                                    }
                                    className="max-w-32 rounded border border-dc-border bg-dc-sidebar px-1.5 py-1 text-[11px] text-dc-normal focus:border-dc-brand focus:outline-none"
                                  >
                                    <option value="">ไม่มีหมวดหมู่</option>
                                    {(serverDetail.categories ?? []).map((cat) => (
                                      <option key={cat.category_id} value={cat.category_id}>
                                        {cat.name}
                                      </option>
                                    ))}
                                  </select>
                                ) : null}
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

              {/* Manage Categories */}
              <div className="space-y-2.5 border-t border-dc-border pt-4">
                <h3 className="text-xs font-bold tracking-wide text-dc-muted uppercase">
                  หมวดหมู่ ({(serverDetail.categories ?? []).length})
                </h3>
                {isAdmin ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = newCategoryName.trim();
                      if (!trimmed) return;
                      runAction(async () => {
                        await onCreateCategory(trimmed);
                        setNewCategoryName('');
                      });
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      maxLength={100}
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="เพิ่มหมวดหมู่ใหม่ เช่น TEXT CHANNELS"
                      className="min-w-0 flex-1 rounded-[3px] border border-dc-border bg-dc-input-deep px-3 py-1.5 text-xs text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !newCategoryName.trim()}
                      className="cursor-pointer rounded-[3px] bg-dc-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      เพิ่มหมวดหมู่
                    </button>
                  </form>
                ) : null}

                {(serverDetail.categories ?? []).length > 0 ? (
                  <div className="divide-y divide-dc-border rounded-md border border-dc-border bg-dc-input-deep">
                    {(serverDetail.categories ?? []).map((cat) => {
                      const isEditing = editingCategoryId === cat.category_id;
                      return (
                        <div
                          key={cat.category_id}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          {isEditing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const trimmed = editingCategoryName.trim();
                                if (!trimmed) return;
                                runAction(async () => {
                                  await onRenameCategory(cat.category_id, trimmed);
                                  setEditingCategoryId(null);
                                });
                              }}
                              className="flex flex-1 items-center gap-2"
                            >
                              <input
                                type="text"
                                value={editingCategoryName}
                                onChange={(e) => setEditingCategoryName(e.target.value)}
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
                                onClick={() => setEditingCategoryId(null)}
                                className="cursor-pointer rounded px-2 py-1 text-[11px] text-dc-muted hover:text-dc-primary"
                              >
                                ยกเลิก
                              </button>
                            </form>
                          ) : (
                            <>
                              <span className="truncate text-xs font-semibold tracking-wide text-dc-primary uppercase">
                                {cat.name}
                              </span>
                              {isAdmin ? (
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCategoryId(cat.category_id);
                                      setEditingCategoryName(cat.name);
                                    }}
                                    className="cursor-pointer rounded px-2 py-1 text-[11px] font-medium text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
                                  >
                                    เปลี่ยนชื่อ
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => runAction(() => onDeleteCategory(cat.category_id))}
                                    aria-label={`ลบหมวดหมู่ ${cat.name}`}
                                    className="cursor-pointer rounded p-1 text-dc-red hover:bg-dc-red/10 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : null}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              {/* Danger zone */}
              <div className="border-t border-dc-border pt-4">
                {isOwner ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmState({
                        title: `ลบเซิร์ฟเวอร์ "${serverDetail.name}"?`,
                        description:
                          'ช่องข้อความ ช่องเสียง และ Invite Link ทั้งหมดในเซิร์ฟเวอร์นี้จะถูกลบอย่างถาวร',
                        confirmLabel: 'ลบเซิร์ฟเวอร์',
                        action: async () => {
                          await onDeleteServer();
                          onClose();
                        },
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] bg-dc-red px-3.5 py-2 text-xs font-semibold text-white hover:bg-dc-red-hover disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    ลบเซิร์ฟเวอร์นี้
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmState({
                        title: `ออกจากเซิร์ฟเวอร์ "${serverDetail.name}"?`,
                        description:
                          'คุณจะไม่สามารถเข้าถึงช่องแชทในเซิร์ฟเวอร์นี้ได้อีกจนกว่าจะได้รับเชิญใหม่',
                        confirmLabel: 'ออกจากเซิร์ฟเวอร์',
                        action: async () => {
                          await onLeaveServer();
                          onClose();
                        },
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] bg-dc-red px-3.5 py-2 text-xs font-semibold text-white hover:bg-dc-red-hover disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    ออกจากเซิร์ฟเวอร์
                  </button>
                )}
              </div>
            </div>
          ) : null}

          {tab === 'roles' ? (
            <div className="space-y-4">
              {canManageRoles ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = newRoleName.trim();
                    if (!trimmed) return;
                    runAction(async () => {
                      await onCreateRole({
                        name: trimmed,
                        color: newRoleColor,
                        permissions: ['SEND_MESSAGES', 'CREATE_INVITES'],
                      });
                      setNewRoleName('');
                    });
                  }}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-dc-border bg-dc-input-deep p-3"
                >
                  <input
                    type="text"
                    maxLength={64}
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder="ชื่อยศใหม่ เช่น Moderator"
                    className="min-w-0 flex-1 rounded-[3px] border border-dc-border bg-dc-sidebar px-3 py-1.5 text-xs text-dc-primary focus:border-dc-brand focus:outline-none"
                  />
                  <div className="flex items-center gap-1">
                    {ROLE_COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewRoleColor(c)}
                        style={{ backgroundColor: c }}
                        aria-label={`เลือกสี ${c}`}
                        className={`h-5 w-5 cursor-pointer rounded-full transition-transform ${
                          newRoleColor === c ? 'scale-110 ring-2 ring-white' : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !newRoleName.trim()}
                    className="cursor-pointer rounded-[3px] bg-dc-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-dc-brand-hover disabled:opacity-50"
                  >
                    สร้างยศ
                  </button>
                </form>
              ) : null}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-[190px_1fr]">
                {/* Role list */}
                <div className="space-y-1 rounded-md border border-dc-border bg-dc-input-deep p-2">
                  {(serverDetail.roles ?? []).map((r) => {
                    const active = activeRoleItem?.role_id === r.role_id;
                    return (
                      <button
                        key={r.role_id}
                        type="button"
                        onClick={() => setSelectedRoleId(r.role_id)}
                        className={`flex w-full cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-dc-selected text-dc-primary'
                            : 'text-dc-muted hover:bg-dc-hover hover:text-dc-primary'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: r.color || '#99AAB5' }}
                        />
                        <span className="truncate">{r.name}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected role editor */}
                {activeRoleItem ? (
                  <div className="space-y-4 rounded-md border border-dc-border bg-dc-input-deep p-3.5">
                    {!activeRoleItem.is_default ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          disabled={!canManageRoles}
                          value={roleNameDraft}
                          onChange={(e) => setRoleNameDraft(e.target.value)}
                          className="min-w-0 flex-1 rounded-[3px] border border-dc-border bg-dc-sidebar px-2.5 py-1.5 text-xs font-semibold text-dc-primary focus:border-dc-brand focus:outline-none disabled:opacity-60"
                        />
                        <input
                          type="color"
                          disabled={!canManageRoles}
                          value={roleColorDraft}
                          onChange={(e) => setRoleColorDraft(e.target.value)}
                          aria-label="สีของยศ"
                          className="h-8 w-10 cursor-pointer rounded border border-dc-border bg-dc-sidebar p-0.5"
                        />
                      </div>
                    ) : (
                      <p className="text-xs font-bold text-dc-primary">
                        @everyone (สิทธิ์พื้นฐานของสมาชิกทุกคน)
                      </p>
                    )}

                    <div className="space-y-2">
                      {PERMISSION_META.filter(
                        (p) => !(activeRoleItem.is_default && p.key === 'ADMINISTRATOR')
                      ).map((p) => {
                        const checked = rolePermsDraft.includes(p.key);
                        return (
                          <label
                            key={p.key}
                            className="flex cursor-pointer items-start justify-between gap-3 rounded px-2 py-1.5 hover:bg-dc-hover/60"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-dc-primary">{p.label}</p>
                              <p className="text-[11px] text-dc-faint">{p.desc}</p>
                            </div>
                            <input
                              type="checkbox"
                              disabled={!canManageRoles}
                              checked={checked}
                              onChange={() => {
                                setRolePermsDraft((prev) =>
                                  prev.includes(p.key)
                                    ? prev.filter((item) => item !== p.key)
                                    : [...prev, p.key]
                                );
                              }}
                              className="mt-0.5 h-4 w-4 accent-dc-brand"
                            />
                          </label>
                        );
                      })}
                    </div>

                    {canManageRoles ? (
                      <div className="flex items-center justify-between gap-2 border-t border-dc-border pt-3">
                        {!activeRoleItem.is_default ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setConfirmState({
                                title: `ลบยศ "${activeRoleItem.name}"?`,
                                description:
                                  'สมาชิกที่มียศนี้อยู่จะถูกถอดยศออกทันที การกระทำนี้ไม่สามารถย้อนกลับได้',
                                confirmLabel: 'ลบยศ',
                                action: async () => {
                                  await onDeleteRole(activeRoleItem.role_id);
                                  setSelectedRoleId(null);
                                },
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] px-2.5 py-1.5 text-xs font-semibold text-dc-red hover:bg-dc-red/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            ลบยศ
                          </button>
                        ) : (
                          <span />
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              if (activeRoleItem.is_default) {
                                setRolePermsDraft(['CREATE_INVITES', 'SEND_MESSAGES']);
                              } else {
                                setRoleNameDraft(activeRoleItem.name);
                                setRoleColorDraft(activeRoleItem.color || '#5865F2');
                                setRolePermsDraft(activeRoleItem.permissions ?? []);
                              }
                            }}
                            title={
                              activeRoleItem.is_default
                                ? 'คืนค่าสิทธิ์เริ่มต้นของ @everyone'
                                : 'คืนค่าที่ยังไม่ได้บันทึก'
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] bg-dc-hover px-3 py-1.5 text-xs font-semibold text-dc-normal hover:bg-dc-selected hover:text-dc-primary disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            คืนค่า
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(() =>
                                onUpdateRole(activeRoleItem.role_id, {
                                  ...(activeRoleItem.is_default
                                    ? {}
                                    : {
                                        name: roleNameDraft.trim() || activeRoleItem.name,
                                        color: roleColorDraft,
                                      }),
                                  permissions: rolePermsDraft,
                                })
                              )
                            }
                            className="cursor-pointer rounded-[3px] bg-dc-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-dc-brand-hover disabled:opacity-50"
                          >
                            บันทึกสิทธิ์
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {tab === 'invites' ? (
            <div className="space-y-5">
              {/* Create Invite */}
              {canCreateInvites ? (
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
              ) : (
                <p className="text-xs text-dc-muted">คุณไม่มีสิทธิ์สร้างลิงก์คำเชิญในเซิร์ฟเวอร์นี้</p>
              )}

              {/* Active Invites List */}
              {canManageInvites ? (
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
                  canKickMembers &&
                  m.role !== 'OWNER' &&
                  (isOwner || m.role === 'MEMBER');
                const canBan =
                  !isSelf &&
                  canBanMembers &&
                  m.role !== 'OWNER' &&
                  (isOwner || m.role === 'MEMBER');
                const canTimeout =
                  !isSelf &&
                  canModerateMembers &&
                  m.role !== 'OWNER' &&
                  (isOwner || m.role === 'MEMBER');
                const isTimedOut = Boolean(
                  m.timeout_until && new Date(m.timeout_until) > new Date()
                );
                const canChangeRole = isOwner && m.role !== 'OWNER' && !isSelf;
                const customRoles = (serverDetail.roles ?? []).filter((r) => !r.is_default);
                const memberRoleIds = m.role_ids ?? [];

                return (
                  <div
                    key={m.server_member_id}
                    className="space-y-2 px-3 py-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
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
                          <p className="text-[11px] text-dc-faint">
                            {m.role}
                            {isTimedOut && m.timeout_until
                              ? ` • ถูก Timeout ถึง ${formatDateTime(m.timeout_until)}`
                              : ''}
                          </p>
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

                        {canTimeout ? (
                          <select
                            aria-label={`Timeout ${displayName}`}
                            disabled={busy}
                            value=""
                            onChange={(e) => {
                              const mins = Number(e.target.value);
                              if (Number.isNaN(mins) || !token) return;
                              runAction(async () => {
                                await timeoutServerMember(token, serverId, m.user_id, mins);
                                queryClient.invalidateQueries({
                                  queryKey: queryKeys.serverDetail(serverId),
                                });
                              });
                            }}
                            className="cursor-pointer rounded bg-dc-sidebar px-2 py-1 text-[11px] text-dc-normal focus:outline-none"
                          >
                            <option value="" disabled>
                              {isTimedOut ? 'Timeout...' : 'Timeout'}
                            </option>
                            <option value="5">5 นาที</option>
                            <option value="60">1 ชั่วโมง</option>
                            <option value="1440">1 วัน</option>
                            {isTimedOut ? <option value="0">ปลด Timeout</option> : null}
                          </select>
                        ) : null}

                        {canKick ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setConfirmState({
                                title: `เตะ ${displayName} ออกจากเซิร์ฟเวอร์?`,
                                description:
                                  'สมาชิกคนนี้จะถูกนำออกจากทุกช่องในเซิร์ฟเวอร์ทันที แต่ยังสามารถกลับเข้ามาใหม่ได้หากมี Invite Link',
                                confirmLabel: 'เตะสมาชิก',
                                action: () => onKickMember(m.user_id),
                              })
                            }
                            aria-label={`เตะ ${displayName}`}
                            title="เตะสมาชิก"
                            className="cursor-pointer rounded p-1.5 text-dc-muted hover:bg-dc-hover hover:text-dc-primary disabled:opacity-50"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </button>
                        ) : null}

                        {canBan ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setConfirmState({
                                title: `แบน ${displayName} ถาวร?`,
                                description:
                                  'สมาชิกคนนี้จะถูกเตะออกและไม่สามารถใช้ Invite Link กลับเข้าเซิร์ฟเวอร์ได้อีกจนกว่าจะปลดแบน',
                                confirmLabel: 'แบนสมาชิก',
                                action: async () => {
                                  if (!token) return;
                                  await banServerMember(token, serverId, m.user_id);
                                  queryClient.invalidateQueries({
                                    queryKey: queryKeys.serverDetail(serverId),
                                  });
                                  queryClient.invalidateQueries({
                                    queryKey: queryKeys.serverBans(serverId),
                                  });
                                },
                              })
                            }
                            aria-label={`แบน ${displayName}`}
                            title="แบนสมาชิก"
                            className="cursor-pointer rounded p-1.5 text-dc-red hover:bg-dc-red/10 disabled:opacity-50"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {customRoles.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 pl-10">
                        {customRoles.map((r) => {
                          const assigned = memberRoleIds.includes(r.role_id);
                          if (!canManageRoles && !assigned) return null;
                          return (
                            <button
                              key={r.role_id}
                              type="button"
                              disabled={!canManageRoles || busy}
                              onClick={() => {
                                const nextIds = assigned
                                  ? memberRoleIds.filter((id) => id !== r.role_id)
                                  : [...memberRoleIds, r.role_id];
                                runAction(() => onUpdateMemberRoles(m.user_id, nextIds));
                              }}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                canManageRoles ? 'cursor-pointer' : 'cursor-default'
                              } ${
                                assigned
                                  ? 'border-dc-brand/60 bg-dc-brand/15 text-dc-primary'
                                  : 'border-dc-border bg-dc-sidebar text-dc-faint hover:text-dc-normal'
                              }`}
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: r.color || '#99AAB5' }}
                              />
                              <span>{r.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {tab === 'bans' && canBanMembers ? (
            <div className="space-y-3">
              {bansQuery.isLoading ? (
                <p className="text-xs text-dc-muted">กำลังโหลดรายการแบน...</p>
              ) : (bansQuery.data?.data ?? []).length === 0 ? (
                <p className="text-xs text-dc-faint">ยังไม่มีสมาชิกที่ถูกแบน</p>
              ) : (
                <div className="divide-y divide-dc-border rounded-md border border-dc-border bg-dc-input-deep">
                  {(bansQuery.data?.data ?? []).map((ban) => {
                    const targetName = ban.user ? getUserDisplayName(ban.user) : ban.user_id;
                    return (
                      <div
                        key={ban.ban_id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            name={targetName}
                            seed={ban.user_id}
                            avatarUrl={ban.user?.avatar_url}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-dc-primary">
                              {targetName}
                            </p>
                            <p className="text-[11px] text-dc-faint">
                              {ban.reason ? `เหตุผล: ${ban.reason} • ` : ''}
                              แบนเมื่อ {formatDateTime(ban.created_date)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(async () => {
                              if (!token) return;
                              await unbanServerMember(token, serverId, ban.user_id);
                              queryClient.invalidateQueries({
                                queryKey: queryKeys.serverBans(serverId),
                              });
                            })
                          }
                          className="cursor-pointer rounded bg-dc-sidebar px-2.5 py-1 text-[11px] font-semibold text-dc-normal hover:bg-dc-hover hover:text-dc-primary disabled:opacity-50"
                        >
                          ปลดแบน
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {tab === 'audit' && canViewAuditLog ? (
            <div className="space-y-3">
              {auditLogsQuery.isLoading ? (
                <p className="text-xs text-dc-muted">กำลังโหลด Audit Log...</p>
              ) : (auditLogsQuery.data?.data ?? []).length === 0 ? (
                <p className="text-xs text-dc-faint">ยังไม่มีประวัติการดำเนินการ</p>
              ) : (
                <div className="divide-y divide-dc-border rounded-md border border-dc-border bg-dc-input-deep">
                  {(auditLogsQuery.data?.data ?? []).map((log) => {
                    const actorName = log.actor ? getUserDisplayName(log.actor) : log.actor_id;
                    const targetName = log.target_user
                      ? getUserDisplayName(log.target_user)
                      : log.target_id;
                    return (
                      <div key={log.log_id} className="flex items-start gap-2.5 px-3 py-2.5">
                        <History className="mt-0.5 h-4 w-4 shrink-0 text-dc-faint" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-semibold text-dc-primary">{actorName}</span>
                            <span className="font-mono-code rounded bg-dc-sidebar px-1.5 py-0.5 text-[10px] font-semibold text-dc-brand">
                              {log.action}
                            </span>
                            {targetName ? (
                              <span className="truncate text-dc-normal">→ {targetName}</span>
                            ) : null}
                          </div>
                          {log.reason ? (
                            <p className="mt-0.5 text-[11px] text-dc-muted">
                              เหตุผล: {log.reason}
                            </p>
                          ) : null}
                          <p className="mt-0.5 flex items-center gap-1 text-[10px] text-dc-faint">
                            <Clock className="h-3 w-3" />
                            {formatDateTime(log.created_date)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description}
        confirmLabel={confirmState?.confirmLabel}
        tone="danger"
        isPending={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          if (!confirmState) return;
          const fn = confirmState.action;
          runAction(async () => {
            await fn();
            setConfirmState(null);
          });
        }}
      />
    </div>
  );
}
