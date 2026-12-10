'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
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
  onClose: () => void;
  onViewProfile: (userId: string) => void;
  onStartDm?: (userId: string) => Promise<void> | void;
  onUpdateMemberRoles?: (userId: string, roleIds: string[]) => Promise<void>;
  onUpdateMemberRole?: (userId: string, role: Exclude<ServerRole, 'OWNER'>) => Promise<void>;
  onKickMember?: (userId: string) => Promise<void>;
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
  onClose,
  onViewProfile,
  onStartDm,
  onUpdateMemberRoles,
  onUpdateMemberRole,
  onKickMember,
}: MemberContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pendingKick, setPendingKick] = useState<{ userId: string; label: string } | null>(null);

  useEffect(() => {
    setRolesOpen(false);
    setBusy(false);
    setError(null);
  }, [menu?.userId, menu?.x, menu?.y]);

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

  if (!menu && !pendingKick) return null;

  const confirmModalEl = (
    <ConfirmModal
      open={Boolean(pendingKick)}
      title={`เตะ ${pendingKick?.label ?? ''} ออกจากเซิร์ฟเวอร์?`}
      description="สมาชิกคนนี้จะถูกนำออกจากทุกช่องในเซิร์ฟเวอร์ทันที แต่ยังสามารถกลับเข้ามาใหม่ได้หากมี Invite Link"
      confirmLabel="เตะสมาชิก"
      tone="danger"
      isPending={busy}
      onCancel={() => setPendingKick(null)}
      onConfirm={() => {
        if (!pendingKick) return;
        const targetId = pendingKick.userId;
        runAction(async () => {
          await onKickMember!(targetId);
          setPendingKick(null);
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
        <div>
          <button
            type="button"
            role="menuitem"
            onClick={() => setRolesOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary"
          >
            <span className="flex items-center gap-2">
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>ยศ (Roles)</span>
            </span>
            <ChevronRight
              className={`h-3.5 w-3.5 transition-transform ${rolesOpen ? 'rotate-90' : ''}`}
            />
          </button>

          {rolesOpen ? (
            <div className="my-1 space-y-0.5 rounded bg-dc-input-deep p-1">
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
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-left text-[11px] font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary disabled:opacity-50"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: r.color || '#99AAB5' }}
                      />
                      <span className="truncate">{r.name}</span>
                    </span>
                    {assigned ? <Check className="h-3 w-3 shrink-0 text-dc-brand" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {canPromoteAdmin || canKick ? (
        <div className="my-1 border-t border-dc-border pt-1">
          {canPromoteAdmin ? (
            <button
              type="button"
              role="menuitem"
              disabled={busy}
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

          {canKick ? (
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => {
                setPendingKick({ userId: menu.userId, label });
                onClose();
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-xs font-semibold text-dc-red hover:bg-dc-red hover:text-white disabled:opacity-50"
            >
              <UserMinus className="h-3.5 w-3.5 shrink-0" />
              <span>เตะ {label}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
