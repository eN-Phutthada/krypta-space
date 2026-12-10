'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { LogIn, LogOut, Moon, Settings, Sun } from 'lucide-react';
import { formatDateTime, getAvatarColor, getUserDisplayName } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';
import { Skeleton, StatusBadge, UserAvatar } from '@/components/ui';
import { EditUserModal } from '@/components/users/edit-user-modal';

export function UserPanel() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { token, user, isHydrated, isLoadingUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [profileOpen, setProfileOpen] = useState(false);
  const [editingSelf, setEditingSelf] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!profileOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen]);

  return (
    <div
      ref={containerRef}
      className="relative flex h-[52px] shrink-0 items-center justify-between gap-2 border-t border-dc-border-strong/60 bg-dc-user-panel px-2.5"
    >
      {profileOpen && user ? (
        <div
          role="dialog"
          aria-label="โปรไฟล์ผู้ใช้"
          className="absolute bottom-[58px] left-2 z-50 w-72 overflow-hidden rounded-lg border border-dc-border-strong bg-dc-floating shadow-2xl"
        >
          <div
            className="relative flex h-16 w-full items-start justify-end p-2.5"
            style={{
              backgroundColor: getAvatarColor(user.user_id || getUserDisplayName(user)),
              backgroundImage:
                'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.18) 0%, transparent 55%)',
            }}
          >
            <span className="font-mono-code rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white/95 backdrop-blur-xs">
              CipherCord
            </span>
          </div>

          <div className="px-4 pb-4">
            <div className="-mt-8 mb-2.5 flex items-end justify-between">
              <div className="rounded-full ring-4 ring-dc-floating">
                <UserAvatar
                  name={getUserDisplayName(user)}
                  seed={user.user_id}
                  avatarUrl={user.avatar_url}
                  cacheKey={user.updated_date}
                  size="xl"
                  online
                  ringClassName="ring-dc-floating"
                />
              </div>
              <StatusBadge status={user.status} />
            </div>

            <div className="rounded-md border border-dc-border bg-dc-sidebar p-3">
              <p className="truncate text-base font-bold text-dc-primary">{getUserDisplayName(user)}</p>
              <p className="truncate text-xs text-dc-muted">{user.email}</p>

              <div className="my-2.5 h-px bg-dc-border" />

              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-dc-muted">
                    ชื่อผู้ใช้
                  </dt>
                  <dd className="font-mono-code truncate text-[11px] text-dc-normal">
                    @{user.displayUsername ?? user.username}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-dc-muted">
                    เข้าร่วมเมื่อ
                  </dt>
                  <dd className="font-mono-code text-[11px] text-dc-normal">
                    {formatDateTime(user.created_date)}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setEditingSelf(true);
                }}
                className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[3px] bg-dc-brand px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
              >
                <Settings className="h-3.5 w-3.5" strokeWidth={2} />
                แก้ไขโปรไฟล์ / เปลี่ยนรหัสผ่าน
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <EditUserModal
        user={editingSelf ? user : null}
        token={token ?? ''}
        isSelf
        onClose={() => setEditingSelf(false)}
        onUpdated={(updatedUser) => {
          queryClient.setQueryData(queryKeys.me(token), {
            data: updatedUser,
            token: token ?? undefined,
          });
          queryClient.invalidateQueries({ queryKey: ['users'] });
        }}
      />

      {!isHydrated || isLoadingUser ? (
        <div className="flex flex-1 items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-full" />
          <div className="flex-1 space-y-1">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-2.5 w-24" />
          </div>
        </div>
      ) : user ? (
        <button
          type="button"
          onClick={() => setProfileOpen((prev) => !prev)}
          aria-expanded={profileOpen}
          aria-label="เปิดโปรไฟล์ผู้ใช้"
          title="ดูโปรไฟล์ผู้ใช้"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded px-1 py-1 text-left transition-colors hover:bg-dc-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          <UserAvatar
            name={getUserDisplayName(user)}
            seed={user.user_id}
            avatarUrl={user.avatar_url}
            cacheKey={user.updated_date}
            size="sm"
            online
            ringClassName="ring-dc-user-panel"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold leading-tight text-dc-primary">
              {getUserDisplayName(user)}
            </p>
            <p className="truncate text-[11px] leading-tight text-dc-muted">ออนไลน์</p>
          </div>
        </button>
      ) : (
        <Link
          href="/login"
          className="flex min-w-0 flex-1 items-center gap-2 rounded px-1.5 py-1 text-xs font-medium text-dc-primary transition-colors hover:bg-dc-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-dc-brand text-white">
            <LogIn className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-dc-primary">เข้าสู่ระบบ</p>
            <p className="truncate text-[10px] text-dc-muted">ยังไม่ได้ลงชื่อเข้าใช้</p>
          </div>
        </Link>
      )}

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}
          title={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" strokeWidth={1.85} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={1.85} />
          )}
        </button>

        {user ? (
          <button
            type="button"
            aria-label="ออกจากระบบ"
            title={`ออกจากระบบ (${getUserDisplayName(user)})`}
            onClick={async () => {
              setProfileOpen(false);
              await logout();
              router.replace('/login');
            }}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-dc-muted transition-colors hover:bg-dc-red/15 hover:text-dc-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-red/60"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.85} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
