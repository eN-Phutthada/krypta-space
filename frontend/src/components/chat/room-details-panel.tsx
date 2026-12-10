'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  Hash,
  LogOut,
  Search,
  Settings,
  Trash2,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  RoomDetail,
  RoomMemberInfo,
  ServerMemberInfo,
  ServerRoleItem,
  User,
} from '@/types/api';
import { formatDateTime, getUserDisplayName } from '@/lib/format';
import { ErrorBanner, Skeleton, UserAvatar } from '@/components/ui';

interface RoomDetailsPanelProps {
  open: boolean;
  roomDetail: RoomDetail | null;
  currentUserId: string | null;
  onlineUserIds: Set<string>;
  directoryUsers: User[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  actionError: unknown;
  isRenaming: boolean;
  isAddingMembers: boolean;
  isRemovingMember: boolean;
  isDeletingRoom: boolean;
  onClose: () => void;
  onRetry: () => void;
  onRenameRoom: (name: string) => void;
  onAddMembers: (memberIds: string[]) => void;
  onRemoveMember: (userId: string) => void;
  onDeleteRoom: () => void;
  serverMembers?: ServerMemberInfo[];
  serverRoles?: ServerRoleItem[];
  onSelectUser?: (userId: string) => void;
  onContextMenuUser?: (userId: string, e: React.MouseEvent) => void;
}

export function RoomDetailsPanel({
  open,
  roomDetail,
  currentUserId,
  onlineUserIds,
  directoryUsers,
  isLoading,
  isError,
  error,
  actionError,
  isRenaming,
  isAddingMembers,
  isRemovingMember,
  isDeletingRoom,
  onClose,
  onRetry,
  onRenameRoom,
  onAddMembers,
  onRemoveMember,
  onDeleteRoom,
  serverMembers,
  serverRoles,
  onSelectUser,
  onContextMenuUser,
}: RoomDetailsPanelProps) {
  const [renameInput, setRenameInput] = useState('');
  const [addMemberIds, setAddMemberIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [confirmKickUserId, setConfirmKickUserId] = useState<string | null>(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);
  const [showSettings, setShowSettings] = useState(true);

  useEffect(() => {
    setRenameInput(roomDetail?.name ?? '');
    setAddMemberIds([]);
    setMemberSearch('');
    setConfirmKickUserId(null);
    setConfirmDeleteRoom(false);
  }, [roomDetail?.room_id, roomDetail?.name]);

  // Esc closes drawer on mobile/tablet
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 1024) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const inviteCandidates = useMemo(() => {
    if (!roomDetail) return [];
    const existingIds = new Set<string>();
    for (const m of roomDetail.members) {
      if (m.user_id) existingIds.add(m.user_id);
      if (m.user?.user_id) existingIds.add(m.user.user_id);
    }
    return directoryUsers.filter((u) => !existingIds.has(u.user_id));
  }, [roomDetail, directoryUsers]);

  const filteredCandidates = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return inviteCandidates;
    return inviteCandidates.filter((u) => {
      const display = getUserDisplayName(u).toLowerCase();
      const handle = (u.displayUsername ?? u.username).toLowerCase();
      return display.includes(q) || handle.includes(q);
    });
  }, [inviteCandidates, memberSearch]);

  const { onlineMembers, offlineMembers } = useMemo(() => {
    const online: RoomMemberInfo[] = [];
    const offline: RoomMemberInfo[] = [];
    for (const m of roomDetail?.members ?? []) {
      const isSelf = m.user_id === currentUserId;
      const isOnline = isSelf || onlineUserIds.has(m.user_id) || Boolean(m.online);
      if (isOnline) {
        online.push(m);
      } else {
        offline.push(m);
      }
    }
    return { onlineMembers: online, offlineMembers: offline };
  }, [roomDetail?.members, currentUserId, onlineUserIds]);

  const isOwner = roomDetail?.my_role === 'OWNER';
  const isServerChannel = Boolean(roomDetail?.server_id);

  const serverRoleMap = useMemo(() => {
    const map = new Map<string, ServerMemberInfo['role']>();
    for (const sm of serverMembers ?? []) {
      map.set(sm.user_id, sm.role);
    }
    return map;
  }, [serverMembers]);

  const memberHighestRoleMap = useMemo(() => {
    const map = new Map<string, ServerRoleItem>();
    const rolesById = new Map((serverRoles ?? []).map((r) => [r.role_id, r]));
    for (const sm of serverMembers ?? []) {
      let best: ServerRoleItem | null = null;
      for (const rid of sm.role_ids ?? []) {
        const r = rolesById.get(rid);
        if (!r || r.is_default) continue;
        if (!best || r.position > best.position) {
          best = r;
        }
      }
      if (best) map.set(sm.user_id, best);
    }
    return map;
  }, [serverMembers, serverRoles]);

  const ownerMembers = useMemo(
    () =>
      isServerChannel
        ? onlineMembers.filter((m) => (serverRoleMap.get(m.user_id) ?? m.role) === 'OWNER')
        : [],
    [isServerChannel, onlineMembers, serverRoleMap]
  );

  const adminMembers = useMemo(
    () =>
      isServerChannel
        ? onlineMembers.filter((m) => serverRoleMap.get(m.user_id) === 'ADMIN')
        : [],
    [isServerChannel, onlineMembers, serverRoleMap]
  );

  const regularOnlineMembers = useMemo(
    () =>
      isServerChannel
        ? onlineMembers.filter((m) => {
            const role = serverRoleMap.get(m.user_id) ?? m.role;
            return role !== 'OWNER' && role !== 'ADMIN';
          })
        : onlineMembers,
    [isServerChannel, onlineMembers, serverRoleMap]
  );

  if (!open) return null;

  const renderMemberRow = (m: RoomMemberInfo, isOnline: boolean) => {
    const isSelf = m.user_id === currentUserId;
    const canKick = !isServerChannel && isOwner && Boolean(roomDetail?.is_group) && !isSelf;
    const canLeave = !isServerChannel && isSelf && !isOwner;
    const confirming = confirmKickUserId === m.user_id;
    const displayName = m.user ? getUserDisplayName(m.user) : 'สมาชิก';
    const customRole = isServerChannel ? memberHighestRoleMap.get(m.user_id) ?? null : null;
    const serverRole = isServerChannel ? serverRoleMap.get(m.user_id) ?? m.role : m.role;

    return (
      <div
        key={m.member_id}
        className={`group rounded-md px-2 py-1.5 transition-colors hover:bg-dc-hover ${
          isOnline ? '' : 'opacity-55 hover:opacity-100'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectUser?.(m.user_id)}
            onContextMenu={(e) => {
              if (!onContextMenuUser) return;
              e.preventDefault();
              onContextMenuUser(m.user_id, e);
            }}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
          >
            <UserAvatar
              name={displayName}
              seed={m.user_id}
              avatarUrl={m.user?.avatar_url}
              cacheKey={m.user?.updated_date}
              size="sm"
              online={isOnline}
              ringClassName="ring-dc-sidebar"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  style={customRole?.color ? { color: customRole.color } : undefined}
                  className={`truncate text-sm font-medium ${
                    customRole?.color ? '' : 'text-dc-primary'
                  }`}
                >
                  {displayName}
                </span>
                {serverRole === 'OWNER' ? (
                  <span title="เจ้าของเซิร์ฟเวอร์ (OWNER)" className="inline-flex shrink-0 text-dc-yellow">
                    <Crown className="h-3.5 w-3.5" strokeWidth={2.2} />
                  </span>
                ) : null}
                {isSelf ? (
                  <span className="text-[10px] font-medium text-dc-muted">(คุณ)</span>
                ) : null}
              </div>
              <p className="truncate text-[11px] text-dc-muted">
                {customRole
                  ? customRole.name
                  : serverRole === 'OWNER'
                    ? isServerChannel
                      ? 'เจ้าของเซิร์ฟเวอร์'
                      : 'เจ้าของห้อง'
                    : serverRole === 'ADMIN'
                      ? 'แอดมิน'
                      : 'สมาชิก'}
              </p>
            </div>
          </button>

          {canKick || canLeave ? (
            confirming ? null : (
              <button
                type="button"
                onClick={() => setConfirmKickUserId(m.user_id)}
                aria-label={canLeave ? 'ออกจากห้องสนทนา' : `นำ ${displayName} ออกจากห้อง`}
                title={canLeave ? 'ออกจากห้องสนทนา' : 'นำออกจากห้อง'}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-dc-canvas/80 px-2 py-1 text-[11px] font-medium text-dc-red opacity-0 transition-opacity hover:bg-dc-red hover:text-white group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-red"
              >
                <LogOut className="h-3 w-3" />
                <span>{canLeave ? 'ออก' : 'นำออก'}</span>
              </button>
            )
          ) : null}
        </div>

        {confirming ? (
          <div className="mt-2 flex items-center justify-between gap-2 rounded border border-dc-red/40 bg-dc-red/10 px-2.5 py-1.5 text-[11px]">
            <span className="font-semibold text-dc-red">
              {canLeave ? 'ยืนยันออกจากห้อง?' : 'ยืนยันนำออก?'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={isRemovingMember}
                onClick={() => onRemoveMember(m.user_id)}
                className="cursor-pointer rounded-[3px] bg-dc-red px-2 py-0.5 font-semibold text-white hover:bg-dc-red-hover disabled:opacity-40"
              >
                {isRemovingMember ? '...' : 'ยืนยัน'}
              </button>
              <button
                type="button"
                disabled={isRemovingMember}
                onClick={() => setConfirmKickUserId(null)}
                className="cursor-pointer rounded-[3px] bg-dc-hover px-2 py-0.5 text-dc-normal hover:text-dc-primary"
              >
                ยกเลิก
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  const panelBody = (
    <div className="flex h-full w-full flex-col bg-dc-sidebar">
      {/* Panel header (h-12) */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-dc-border-strong/60 px-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-dc-muted">
          {isServerChannel ? 'สมาชิกในห้อง' : 'สมาชิก & ข้อมูลห้อง'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดรายละเอียดห้อง"
          className="cursor-pointer rounded p-1 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="chat-scroll flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
        {isLoading ? (
          <div className="space-y-4 px-1.5" aria-label="กำลังโหลดข้อมูลห้อง">
            <Skeleton className="h-3 w-24" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-2.5">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-2.5 w-14" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="px-1.5">
            <ErrorBanner title="โหลดข้อมูลห้องไม่สำเร็จ" error={error} onRetry={onRetry} />
          </div>
        ) : roomDetail ? (
          <>
            {actionError ? (
              <div className="px-1.5">
                <ErrorBanner title="ดำเนินการไม่สำเร็จ" error={actionError} />
              </div>
            ) : null}

            {/* Discord Member List */}
            {isServerChannel ? (
              <>
                {ownerMembers.length > 0 ? (
                  <div>
                    <h3 className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-dc-muted">
                      เจ้าของเซิร์ฟเวอร์ — {ownerMembers.length}
                    </h3>
                    <div className="space-y-0.5">
                      {ownerMembers.map((m) => renderMemberRow(m, true))}
                    </div>
                  </div>
                ) : null}

                {adminMembers.length > 0 ? (
                  <div>
                    <h3 className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-dc-muted">
                      แอดมิน — {adminMembers.length}
                    </h3>
                    <div className="space-y-0.5">
                      {adminMembers.map((m) => renderMemberRow(m, true))}
                    </div>
                  </div>
                ) : null}

                {regularOnlineMembers.length > 0 ? (
                  <div>
                    <h3 className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-dc-muted">
                      สมาชิกออนไลน์ — {regularOnlineMembers.length}
                    </h3>
                    <div className="space-y-0.5">
                      {regularOnlineMembers.map((m) => renderMemberRow(m, true))}
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <div>
                <h3 className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-dc-muted">
                  ออนไลน์ — {onlineMembers.length}
                </h3>
                <div className="space-y-0.5">
                  {onlineMembers.map((m) => renderMemberRow(m, true))}
                </div>
              </div>
            )}

            {/* Discord Member List: Offline */}
            {offlineMembers.length > 0 ? (
              <div>
                <h3 className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-dc-muted">
                  ออฟไลน์ — {offlineMembers.length}
                </h3>
                <div className="space-y-0.5">
                  {offlineMembers.map((m) => renderMemberRow(m, false))}
                </div>
              </div>
            ) : null}

            {/* Room Settings & Management Accordion (DM / Group only) */}
            {!isServerChannel ? (
              <div className="border-t border-dc-border pt-3">
              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-normal"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Settings className="h-3.5 w-3.5" />
                  ตั้งค่าห้องสนทนา
                </span>
                {showSettings ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>

              {showSettings ? (
                <div className="mt-2.5 space-y-4 px-1.5">
                  {/* Room Summary */}
                  <div className="rounded-lg border border-dc-border bg-dc-canvas/60 p-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-dc-brand/15 text-dc-brand">
                        {roomDetail.is_group ? (
                          <Hash className="h-4 w-4" strokeWidth={2.2} />
                        ) : (
                          <UserIcon className="h-4 w-4" strokeWidth={2} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-dc-primary">
                          {roomDetail.name || 'ห้องสนทนา'}
                        </p>
                        <p className="font-mono-code text-[10px] text-dc-muted">
                          {roomDetail.is_group ? 'GROUP' : 'DIRECT'} · {roomDetail.my_role}
                        </p>
                      </div>
                    </div>
                    <dl className="mt-2.5 space-y-1 border-t border-dc-border pt-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-dc-muted">สร้างเมื่อ</dt>
                        <dd className="font-mono-code text-dc-normal">
                          {formatDateTime(roomDetail.created_date)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Rename room (Owner only, non-server rooms) */}
                  {isOwner && !isServerChannel ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = renameInput.trim();
                        if (!trimmed || isRenaming) return;
                        onRenameRoom(trimmed);
                      }}
                      className="space-y-1.5"
                    >
                      <label
                        htmlFor="rename-room-input"
                        className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                      >
                        เปลี่ยนชื่อห้อง
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="rename-room-input"
                          type="text"
                          maxLength={120}
                          value={renameInput}
                          onChange={(e) => setRenameInput(e.target.value)}
                          placeholder="ตั้งชื่อห้อง..."
                          className="min-w-0 flex-1 rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-2.5 py-1.5 text-xs text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
                        />
                        <button
                          type="submit"
                          disabled={
                            !renameInput.trim() ||
                            renameInput.trim() === (roomDetail.name ?? '') ||
                            isRenaming
                          }
                          aria-label="บันทึกชื่อห้องใหม่"
                          className="shrink-0 cursor-pointer rounded-[3px] bg-dc-brand px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {isRenaming ? '...' : 'บันทึก'}
                        </button>
                      </div>
                    </form>
                  ) : null}

                  {/* Add members (Owner + Group only, non-server rooms) */}
                  {isOwner && roomDetail.is_group && !isServerChannel ? (
                    <div className="space-y-2.5 border-t border-dc-border pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-medium text-dc-normal">
                          เพิ่มสมาชิกเข้ากลุ่ม
                        </h4>
                        {addMemberIds.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setAddMemberIds([])}
                            className="cursor-pointer text-[11px] font-medium text-dc-muted hover:text-dc-primary"
                          >
                            ล้าง ({addMemberIds.length})
                          </button>
                        ) : null}
                      </div>
                      {inviteCandidates.length === 0 ? (
                        <p className="rounded-md border border-dc-border bg-dc-input-deep/50 px-3 py-2 text-xs text-dc-muted">
                          ผู้ใช้ทั้งหมดอยู่ในห้องนี้แล้ว
                        </p>
                      ) : (
                        <>
                          <div className="relative">
                            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-dc-faint" />
                            <input
                              type="text"
                              value={memberSearch}
                              onChange={(e) => setMemberSearch(e.target.value)}
                              placeholder="ค้นหาชื่อหรือ @username..."
                              aria-label="ค้นหาผู้ใช้เพื่อเพิ่มเข้ากลุ่ม"
                              className="w-full rounded-md border border-dc-border bg-dc-input-deep py-1.5 pl-8 pr-2.5 text-xs text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none"
                            />
                          </div>

                          <div className="chat-scroll max-h-44 space-y-1 overflow-y-auto rounded-md border border-dc-border bg-dc-input-deep/50 p-1.5">
                            {filteredCandidates.length === 0 ? (
                              <p className="px-2 py-3 text-center text-xs text-dc-muted">
                                ไม่พบผู้ใช้ที่ค้นหา
                              </p>
                            ) : (
                              filteredCandidates.map((u) => {
                                const checked = addMemberIds.includes(u.user_id);
                                return (
                                  <button
                                    key={u.user_id}
                                    type="button"
                                    aria-pressed={checked}
                                    onClick={() =>
                                      setAddMemberIds((prev) =>
                                        checked
                                          ? prev.filter((id) => id !== u.user_id)
                                          : [...prev, u.user_id]
                                      )
                                    }
                                    className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
                                      checked
                                        ? 'bg-dc-brand/15 text-dc-primary'
                                        : 'text-dc-normal hover:bg-dc-hover'
                                    }`}
                                  >
                                    <UserAvatar
                                      name={getUserDisplayName(u)}
                                      seed={u.user_id}
                                      avatarUrl={u.avatar_url}
                                      cacheKey={u.updated_date}
                                      size="sm"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-xs font-medium text-dc-primary">
                                        {getUserDisplayName(u)}
                                      </p>
                                      <p className="truncate text-[10px] text-dc-muted">
                                        @{u.displayUsername ?? u.username}
                                      </p>
                                    </div>
                                    <span
                                      aria-hidden="true"
                                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                        checked
                                          ? 'border-dc-brand bg-dc-brand text-white'
                                          : 'border-dc-border-strong bg-dc-canvas'
                                      }`}
                                    >
                                      {checked ? <Check className="h-3 w-3" strokeWidth={2.5} /> : null}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={addMemberIds.length === 0 || isAddingMembers}
                            onClick={() => {
                              onAddMembers(addMemberIds);
                              setAddMemberIds([]);
                              setMemberSearch('');
                            }}
                            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md bg-dc-brand px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            {isAddingMembers
                              ? 'กำลังเพิ่มสมาชิก...'
                              : addMemberIds.length > 0
                                ? `เพิ่มสมาชิกที่เลือก (${addMemberIds.length})`
                                : 'เลือกสมาชิกที่ต้องการเพิ่ม'}
                          </button>
                        </>
                      )}
                    </div>
                  ) : null}

                  {/* Danger zone: Delete room (Owner only, non-server rooms) */}
                  {isOwner && !isServerChannel ? (
                    <div className="border-t border-dc-border pt-3">
                      {confirmDeleteRoom ? (
                        <div className="space-y-2.5 rounded-md border border-dc-red/40 bg-dc-red/10 p-3 text-xs">
                          <p className="font-bold text-dc-red">ยืนยันการลบห้องสนทนานี้?</p>
                          <p className="text-[11px] leading-relaxed text-dc-normal">
                            สมาชิกทุกคนจะไม่สามารถเข้าถึงห้องนี้ได้อีก
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isDeletingRoom}
                              onClick={onDeleteRoom}
                              className="flex-1 cursor-pointer rounded-[3px] bg-dc-red px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-dc-red-hover disabled:opacity-40"
                            >
                              {isDeletingRoom ? 'กำลังลบ...' : 'ยืนยันลบห้อง'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingRoom}
                              onClick={() => setConfirmDeleteRoom(false)}
                              className="cursor-pointer rounded-[3px] bg-dc-hover px-2.5 py-1.5 text-xs text-dc-normal hover:text-dc-primary"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRoom(true)}
                          aria-label="ลบห้องสนทนานี้"
                          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-dc-red/40 bg-dc-red/10 px-3 py-2 text-xs font-semibold text-dc-red transition-colors hover:bg-dc-red hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบห้องสนทนานี้
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop inline collapsible right panel */}
      <aside
        aria-label="แผงรายละเอียดห้องและสมาชิก"
        className="hidden h-full w-64 shrink-0 border-l border-dc-border-strong/60 lg:flex"
      >
        {panelBody}
      </aside>

      {/* Mobile / Tablet slide-over drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="รายละเอียดห้องและสมาชิก"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-40 flex justify-end bg-black/60 lg:hidden"
      >
        <div className="h-full w-full max-w-xs border-l border-dc-border-strong">{panelBody}</div>
      </div>
    </>
  );
}
