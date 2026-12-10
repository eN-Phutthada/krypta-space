'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  ChevronRight,
  Clock,
  MessageSquare,
  Shield,
  User as UserIcon,
  UserMinus,
} from 'lucide-react';
import type { ServerMemberInfo, ServerRole, ServerRoleItem } from '@/types/api';
import { getUserDisplayName } from '@/lib/format';
import { ErrorBanner, ConfirmModal } from '@/components/ui';

export interface ContextMenuState {
  userId: string;
  x: number;
  y: number;
}

interface MemberContextMenuProps {
  menu: ContextMenuState | null;
  currentUserId: string | null;
  displayName: string;
  serverMember: ServerMemberInfo | null;
  serverRoles: ServerRoleItem[];
  isServerOwner: boolean;
  canManageRoles: boolean;
  canKickMember: boolean;
  canBanMember?: boolean;
  canModerateMember?: boolean;
  onClose: () => void;
  onViewProfile: (userId: string) => void;
  onStartDm?: (userId: string) => Promise<void> | void;
  onUpdateMemberRoles?: (userId: string, roleIds: string[]) => Promise<void>;
  onUpdateMemberRole?: (userId: string, role: Exclude<ServerRole, 'OWNER'>) => Promise<void>;
  onTimeoutMember?: (userId: string, durationMinutes: number) => Promise<void>;
  onKickMember?: (userId: string) => Promise<void>;
  onBanMember?: (userId: string) => Promise<void>;
}

export function MemberContextMenu({
  menu,
  currentUserId,
  displayName,
  serverMember,
  serverRoles,
  isServerOwner,
  canManageRoles,
  canKickMember,
  canBanMember = false,
  canModerateMember = false,
  onClose,
  onViewProfile,
  onStartDm,
  onUpdateMemberRoles,
  onUpdateMemberRole,
  onTimeoutMember,
  onKickMember,
  onBanMember,
}: MemberContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [openSubmenu, setOpenSubmenu] = useState<'roles' | 'timeout' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pendingAction, setPendingAction] = useState<{
    type: 'kick' | 'ban';
    userId: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    setOpenSubmenu(null);
    setBusy(false);
    setError(null);
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, [menu?.userId, menu?.x, menu?.y]);

  const scheduleCloseSubmenu = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setOpenSubmenu(null);
    }, 120);
  };

  const openSubmenuNow = (target: 'roles' | 'timeout') => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpenSubmenu(target);
  };

  useEffect(() => {
    if (!menu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menu, onClose]);

  const customRoles = useMemo(
    () => serverRoles.filter((r) => !r.is_default).sort((a, b) => b.position - a.position),
    [serverRoles]
  );

  if (!menu && !pendingAction) return null;

  const confirmModalEl = (
    <ConfirmModal
      open={Boolean(pendingAction)}
      title={
        pendingAction?.type === 'ban'
          ? `แบน ${pendingAction.label} ถาวร?`
          : `เตะ ${pendingAction?.label ?? ''} ออกจากเซิร์ฟเวอร์?`
      }
      description={
        pendingAction?.type === 'ban'
          ? 'สมาชิกคนนี้จะถูกเตะออกและไม่สามารถใช้ Invite Link กลับเข้าเซิร์ฟเวอร์ได้อีกจนกว่าจะปลดแบน'
          : 'สมาชิกคนนี้จะถูกนำออกจากทุกช่องในเซิร์ฟเวอร์ทันที แต่ยังสามารถกลับเข้ามาใหม่ได้หากมี Invite Link'
      }
      confirmLabel={pendingAction?.type === 'ban' ? 'แบนสมาชิก' : 'เตะสมาชิก'}
      tone="danger"
      isPending={busy}
      onCancel={() => setPendingAction(null)}
      onConfirm={() => {
        if (!pendingAction) return;
        const { type, userId: targetId } = pendingAction;
        runAction(async () => {
          if (type === 'ban' && onBanMember) {
            await onBanMember(targetId);
          } else if (type === 'kick' && onKickMember) {
            await onKickMember(targetId);
          }
          setPendingAction(null);
        });
      }}
    />
  );

  if (!menu) return confirmModalEl;

  const isSelf = menu.userId === currentUserId;
  const memberRoleIds = serverMember?.role_ids ?? [];
  const canEditRoles = Boolean(serverMember && canManageRoles && customRoles.length > 0 && onUpdateMemberRoles);
  const canPromoteAdmin = Boolean(
    serverMember && isServerOwner && !isSelf && serverMember.role !== 'OWNER' && onUpdateMemberRole
  );
  const canKick = Boolean(
    serverMember &&
      !isSelf &&
      canKickMember &&
      serverMember.role !== 'OWNER' &&
      (isServerOwner || serverMember.role === 'MEMBER') &&
      onKickMember
  );
  const canBan = Boolean(
    serverMember &&
      !isSelf &&
      canBanMember &&
      serverMember.role !== 'OWNER' &&
      (isServerOwner || serverMember.role === 'MEMBER') &&
      onBanMember
  );
  const canTimeout = Boolean(
    serverMember &&
      !isSelf &&
      canModerateMember &&
      serverMember.role !== 'OWNER' &&
      (isServerOwner || serverMember.role === 'MEMBER') &&
      onTimeoutMember
  );
  const isTimedOut = Boolean(
    serverMember?.timeout_until && new Date(serverMember.timeout_until) > new Date()
  );

  // Clamp coordinates so menu stays within viewport
  const menuWidth = 220;
  const approxHeight = 280;
  const left =
    typeof window !== 'undefined'
      ? Math.min(menu.x, Math.max(8, window.innerWidth - menuWidth - 8))
      : menu.x;
  const top =
    typeof window !== 'undefined'
      ? Math.min(menu.y, Math.max(8, window.innerHeight - approxHeight - 8))
      : menu.y;
  const openSubmenuLeft =
    typeof window !== 'undefined' && left + menuWidth + 196 > window.innerWidth;

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const label = serverMember?.user ? getUserDisplayName(serverMember.user) : displayName;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`จัดการ ${label}`}
      style={{ left, top, width: menuWidth }}
      className="fixed z-50 rounded-md border border-dc-border-strong bg-dc-floating p-1.5 shadow-2xl"
    >
      <div className="mb-1 truncate border-b border-dc-border px-2 py-1 text-[11px] font-bold text-dc-muted">
        {label}
      </div>

      {error ? (
        <div className="mb-1.5">
          <ErrorBanner error={error} />
        </div>
      ) : null}

      <button
        type="button"
        role="menuitem"
        onMouseEnter={() => setOpenSubmenu(null)}
        onClick={() => {
          onViewProfile(menu.userId);
          onClose();
        }}
        className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-xs font-medium text-dc-normal hover:bg-dc-brand hover:text-white"
      >
        <UserIcon className="h-3.5 w-3.5 shrink-0" />
        <span>ดูโปรไฟล์</span>
      </button>

      {!isSelf && onStartDm ? (
        <button
          type="button"
          role="menuitem"
          disabled={busy}
          onMouseEnter={() => setOpenSubmenu(null)}
          onClick={() =>
            runAction(async () => {
              await onStartDm(menu.userId);
              onClose();
            })
          }
          className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-xs font-medium text-dc-normal hover:bg-dc-brand hover:text-white disabled:opacity-50"
        >
          <MessageSquare className="h-3.5 w-3.5 shrink-0" />
          <span>ส่งข้อความส่วนตัว</span>
        </button>
      ) : null}

      {canEditRoles ? (
        <div
          className="relative"
          onMouseEnter={() => openSubmenuNow('roles')}
          onMouseLeave={scheduleCloseSubmenu}
        >
          <button
            type="button"
            role="menuitem"
            aria-expanded={openSubmenu === 'roles'}
            onClick={() =>
              setOpenSubmenu((prev) => (prev === 'roles' ? null : 'roles'))
            }
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs font-medium transition-colors ${
              openSubmenu === 'roles'
                ? 'bg-dc-brand text-white'
                : 'text-dc-normal hover:bg-dc-hover hover:text-dc-primary'
            }`}
          >
            <span className="flex items-center gap-2">
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>ยศ (Roles)</span>
            </span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          {openSubmenu === 'roles' ? (
            <div
              onMouseEnter={() => openSubmenuNow('roles')}
              onMouseLeave={scheduleCloseSubmenu}
              className={`absolute top-0 z-50 w-48 space-y-0.5 rounded-md border border-dc-border-strong bg-dc-floating p-1.5 shadow-2xl ${
                openSubmenuLeft ? 'right-full mr-1' : 'left-full ml-1'
              }`}
            >
              {customRoles.map((r) => {
                const assigned = memberRoleIds.includes(r.role_id);
                return (
                  <button
                    key={r.role_id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const nextIds = assigned
                        ? memberRoleIds.filter((id) => id !== r.role_id)
                        : [...memberRoleIds, r.role_id];
                      runAction(() => onUpdateMemberRoles!(menu.userId, nextIds));
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary disabled:opacity-50"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: r.color || '#99AAB5' }}
                      />
                      <span className="truncate">{r.name}</span>
                    </span>
                    {assigned ? <Check className="h-3.5 w-3.5 shrink-0 text-dc-brand" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {canPromoteAdmin || canTimeout || canKick || canBan ? (
        <div className="my-1 border-t border-dc-border pt-1">
          {canPromoteAdmin ? (
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onMouseEnter={() => setOpenSubmenu(null)}
              onClick={() =>
                runAction(async () => {
                  await onUpdateMemberRole!(
                    menu.userId,
                    serverMember!.role === 'ADMIN' ? 'MEMBER' : 'ADMIN'
                  );
                  onClose();
                })
              }
              className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-xs font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary disabled:opacity-50"
            >
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>{serverMember!.role === 'ADMIN' ? 'ลดเป็น MEMBER' : 'ตั้งเป็น ADMIN'}</span>
            </button>
          ) : null}

          {canTimeout ? (
            <div
              className="relative"
              onMouseEnter={() => openSubmenuNow('timeout')}
              onMouseLeave={scheduleCloseSubmenu}
            >
              <button
                type="button"
                role="menuitem"
                aria-expanded={openSubmenu === 'timeout'}
                onClick={() =>
                  setOpenSubmenu((prev) => (prev === 'timeout' ? null : 'timeout'))
                }
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs font-medium transition-colors ${
                  openSubmenu === 'timeout'
                    ? 'bg-dc-brand text-white'
                    : 'text-dc-normal hover:bg-dc-hover hover:text-dc-primary'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>{isTimedOut ? 'จัดการ Timeout' : 'Timeout สมาชิก'}</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>

              {openSubmenu === 'timeout' ? (
                <div
                  onMouseEnter={() => openSubmenuNow('timeout')}
                  onMouseLeave={scheduleCloseSubmenu}
                  className={`absolute top-0 z-50 w-44 space-y-0.5 rounded-md border border-dc-border-strong bg-dc-floating p-1.5 shadow-2xl ${
                    openSubmenuLeft ? 'right-full mr-1' : 'left-full ml-1'
                  }`}
                >
                  {[
                    { label: '5 นาที', mins: 5 },
                    { label: '1 ชั่วโมง', mins: 60 },
                    { label: '1 วัน', mins: 1440 },
                  ].map((opt) => (
                    <button
                      key={opt.mins}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await onTimeoutMember!(menu.userId, opt.mins);
                          onClose();
                        })
                      }
                      className="flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-1.5 text-left text-xs font-medium text-dc-normal hover:bg-dc-brand hover:text-white disabled:opacity-50"
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                  {isTimedOut ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await onTimeoutMember!(menu.userId, 0);
                          onClose();
                        })
                      }
                      className="flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-1.5 text-left text-xs font-semibold text-dc-green hover:bg-dc-green/15 disabled:opacity-50"
                    >
                      <span>ปลด Timeout</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {canKick ? (
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onMouseEnter={() => setOpenSubmenu(null)}
              onClick={() => {
                setPendingAction({ type: 'kick', userId: menu.userId, label });
                onClose();
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-xs font-medium text-dc-red hover:bg-dc-red hover:text-white disabled:opacity-50"
            >
              <UserMinus className="h-3.5 w-3.5 shrink-0" />
              <span>เตะ {label}</span>
            </button>
          ) : null}

          {canBan ? (
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onMouseEnter={() => setOpenSubmenu(null)}
              onClick={() => {
                setPendingAction({ type: 'ban', userId: menu.userId, label });
                onClose();
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-xs font-semibold text-dc-red hover:bg-dc-red hover:text-white disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5 shrink-0" />
              <span>แบน {label}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
