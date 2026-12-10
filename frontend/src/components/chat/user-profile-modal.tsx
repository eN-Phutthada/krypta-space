'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  Crown,
  ExternalLink,
  Mail,
  MessageSquare,
  Shield,
  X,
} from 'lucide-react';
import { fetchUserById } from '@/lib/api';
import { formatDateTime, getAvatarColor, getUserDisplayName } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import type { ServerMemberInfo, ServerRoleItem, User } from '@/types/api';
import { UserAvatar } from '@/components/ui';

interface UserProfileModalProps {
  userId: string | null;
  token: string | null;
  currentUserId: string | null;
  initialUser?: User | null;
  isOnline?: boolean;
  serverMember?: ServerMemberInfo | null;
  serverRoles?: ServerRoleItem[];
  onClose: () => void;
  onStartDm?: (userId: string) => Promise<void> | void;
}

export function UserProfileModal({
  userId,
  token,
  currentUserId,
  initialUser = null,
  isOnline = false,
  serverMember = null,
  serverRoles = [],
  onClose,
  onStartDm,
}: UserProfileModalProps) {
  const [startingDm, setStartingDm] = useState(false);

  const userQuery = useQuery({
    queryKey: queryKeys.userDetail(userId || ''),
    queryFn: () => fetchUserById(token!, userId!),
    enabled: Boolean(userId && token),
    staleTime: 30 * 1000,
  });

  useEffect(() => {
    if (!userId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [userId, onClose]);

  const assignedRoles = useMemo(() => {
    if (!serverMember?.role_ids || serverRoles.length === 0) return [];
    const byId = new Map(serverRoles.map((r) => [r.role_id, r]));
    return serverMember.role_ids
      .map((rid) => byId.get(rid))
      .filter((r): r is ServerRoleItem => Boolean(r && !r.is_default))
      .sort((a, b) => b.position - a.position);
  }, [serverMember?.role_ids, serverRoles]);

  if (!userId) return null;

  const user = userQuery.data?.data ?? initialUser;
  const displayName = user ? getUserDisplayName(user) : 'กำลังโหลด...';
  const usernameTag = user?.displayUsername || user?.username || '';
  const isSelf = userId === currentUserId;
  const bannerColor = getAvatarColor(userId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[88dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-dc-border-strong bg-dc-sidebar shadow-2xl">
        {/* Banner */}
        <div
          className="relative h-24 w-full shrink-0"
          style={{
            backgroundColor: bannerColor,
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.22) 0%, transparent 60%)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างโปรไฟล์"
            className="absolute right-3 top-3 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pb-5">
          {/* Avatar overlapping banner cleanly */}
          <div className="relative z-10 -mt-10 mb-3 flex items-end justify-between">
            <div className="rounded-full bg-dc-sidebar ring-4 ring-dc-sidebar">
              <UserAvatar
                name={displayName}
                seed={userId}
                avatarUrl={user?.avatar_url}
                cacheKey={user?.updated_date}
                size="xl"
                online={isOnline}
                ringClassName="ring-dc-sidebar"
              />
            </div>

            {serverMember ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-dc-border bg-dc-input-deep px-2.5 py-0.5 text-[11px] font-semibold text-dc-normal">
                {serverMember.role === 'OWNER' ? (
                  <Crown className="h-3 w-3 text-dc-yellow" />
                ) : serverMember.role === 'ADMIN' ? (
                  <Shield className="h-3 w-3 text-dc-brand" />
                ) : null}
                {serverMember.role}
              </span>
            ) : null}
          </div>

          {/* Identity */}
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h2
                id="user-profile-modal-title"
                className="truncate text-lg font-bold text-dc-primary"
              >
                {displayName}
              </h2>
              {isSelf ? (
                <span className="rounded bg-dc-brand/15 px-1.5 py-0.5 text-[10px] font-semibold text-dc-brand">
                  คุณ
                </span>
              ) : null}
            </div>
            {usernameTag ? (
              <p className="font-mono-code text-xs text-dc-muted">@{usernameTag}</p>
            ) : null}
          </div>

          {/* Info Card */}
          <div className="mt-4 space-y-2.5 rounded-lg border border-dc-border bg-dc-input-deep p-3.5 text-xs">
            {user?.email ? (
              <div className="flex items-center gap-2 text-dc-normal">
                <Mail className="h-3.5 w-3.5 shrink-0 text-dc-faint" />
                <span className="truncate">{user.email}</span>
              </div>
            ) : null}

            {user?.created_date ? (
              <div className="flex items-center gap-2 text-dc-muted">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-dc-faint" />
                <span>เข้าร่วม Krypta เมื่อ {formatDateTime(user.created_date)}</span>
              </div>
            ) : null}

            {serverMember?.joined_date ? (
              <div className="flex items-center gap-2 text-dc-muted">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-dc-faint" />
                <span>เข้าเซิร์ฟเวอร์เมื่อ {formatDateTime(serverMember.joined_date)}</span>
              </div>
            ) : null}

            {assignedRoles.length > 0 ? (
              <div className="border-t border-dc-border pt-2.5">
                <p className="mb-1.5 text-[10px] font-bold tracking-wider text-dc-faint uppercase">
                  ยศในเซิร์ฟเวอร์
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {assignedRoles.map((r) => (
                    <span
                      key={r.role_id}
                      className="inline-flex items-center gap-1 rounded bg-dc-sidebar px-2 py-0.5 text-[11px] font-medium text-dc-primary ring-1 ring-dc-border"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: r.color || '#99AAB5' }}
                      />
                      <span>{r.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Primary Actions */}
          <div className="mt-4 flex items-center gap-2">
            {!isSelf && onStartDm ? (
              <button
                type="button"
                disabled={startingDm}
                onClick={async () => {
                  setStartingDm(true);
                  try {
                    await onStartDm(userId);
                    onClose();
                  } finally {
                    setStartingDm(false);
                  }
                }}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[3px] bg-dc-brand px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:opacity-50"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {startingDm ? 'กำลังเปิดแชท...' : 'ส่งข้อความส่วนตัว'}
              </button>
            ) : null}

            <Link
              href={`/users/${userId}`}
              onClick={onClose}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[3px] bg-dc-hover px-3 py-2 text-xs font-semibold text-dc-normal transition-colors hover:bg-dc-selected hover:text-dc-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              ดูหน้าโปรไฟล์
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
