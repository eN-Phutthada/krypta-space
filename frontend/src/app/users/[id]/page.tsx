'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { fetchUserById } from '@/lib/api';
import { formatDateTime, getAvatarColor, getUserDisplayName } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/providers/auth-provider';
import { ErrorBanner, Skeleton, StatusBadge, UserAvatar } from '@/components/ui';

export default function UserDetailPage() {
  const params = useParams<{ id: string }>();
  const userId = params?.id ?? '';
  const { token, user: currentUser, isHydrated } = useAuth();
  const [includeHidden, setIncludeHidden] = useState(false);

  const isAuthenticated = Boolean(token || currentUser);

  const userQuery = useQuery({
    queryKey: queryKeys.userDetail(userId, includeHidden),
    queryFn: () => fetchUserById(token, userId, includeHidden),
    enabled: isHydrated && isAuthenticated && Boolean(userId),
  });

  const targetUser = userQuery.data?.data ?? null;
  const isSelf = Boolean(targetUser && currentUser?.user_id === targetUser.user_id);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/users"
          className="inline-flex items-center gap-1.5 rounded-[3px] bg-dc-hover px-3 py-1.5 text-xs font-semibold text-dc-normal transition-colors hover:bg-dc-selected hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          กลับไปหน้ารายชื่อผู้ใช้
        </Link>

        {isAuthenticated ? (
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] border border-dc-border bg-dc-sidebar px-3 py-1.5 text-xs text-dc-normal hover:bg-dc-hover">
              <input
                type="checkbox"
                checked={includeHidden}
                onChange={(e) => setIncludeHidden(e.target.checked)}
                className="h-3.5 w-3.5 accent-dc-brand"
              />
              รวมบัญชีที่ซ่อน/ลบ
            </label>

            <button
              type="button"
              onClick={() => userQuery.refetch()}
              disabled={userQuery.isFetching}
              aria-label="รีเฟรชข้อมูลผู้ใช้"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] bg-dc-hover px-3 py-1.5 text-xs font-semibold text-dc-primary transition-colors hover:bg-dc-selected disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${userQuery.isFetching ? 'animate-spin' : ''}`}
              />
              รีเฟรช
            </button>
          </div>
        ) : null}
      </div>

      {!isHydrated ? (
        <div className="space-y-4 rounded-lg border border-dc-border bg-dc-sidebar p-6">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
      ) : !isAuthenticated ? (
        <div className="rounded-lg border border-dc-border bg-dc-sidebar p-6 text-center">
          <p className="text-sm font-semibold text-dc-primary">กรุณาเข้าสู่ระบบเพื่อดูข้อมูลผู้ใช้</p>
          <p className="mt-1 text-xs text-dc-muted">
            กรุณาเข้าสู่ระบบก่อนดูข้อมูลผู้ใช้งาน
          </p>
          <Link
            href="/login"
            className="mt-4 inline-flex rounded-md bg-dc-brand px-4 py-2 text-xs font-semibold text-white hover:bg-dc-brand-hover"
          >
            ไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      ) : userQuery.isLoading ? (
        <div className="space-y-4 rounded-lg border border-dc-border bg-dc-sidebar p-6">
          <Skeleton className="h-24 w-full" />
          <div className="flex items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3.5 w-56" />
            </div>
          </div>
          <Skeleton className="h-32 w-full" />
        </div>
      ) : userQuery.isError ? (
        <ErrorBanner
          title="ไม่สามารถโหลดข้อมูลผู้ใช้ได้"
          error={userQuery.error}
          onRetry={() => userQuery.refetch()}
        />
      ) : targetUser ? (
        <div className="overflow-hidden rounded-lg border border-dc-border bg-dc-sidebar shadow-sm">
          <div
            className="relative h-24 w-full"
            style={{
              backgroundColor: getAvatarColor(targetUser.user_id || getUserDisplayName(targetUser)),
              backgroundImage:
                'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.2) 0%, transparent 55%)',
            }}
          />

          <div className="px-6 pb-6">
            <div className="-mt-10 mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="rounded-full ring-4 ring-dc-sidebar">
                <UserAvatar
                  name={getUserDisplayName(targetUser)}
                  seed={targetUser.user_id}
                  avatarUrl={targetUser.avatar_url}
                  cacheKey={targetUser.updated_date}
                  size="xl"
                />
              </div>

              <div className="flex items-center gap-2">
                {isSelf ? (
                  <span className="rounded bg-dc-brand px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                    บัญชีของคุณ
                  </span>
                ) : null}
                <StatusBadge status={targetUser.status} />
              </div>
            </div>

            <div className="mb-5">
              <h1 className="text-xl font-bold text-dc-primary">{getUserDisplayName(targetUser)}</h1>
              <p className="text-sm text-dc-muted">{targetUser.email}</p>
            </div>

            <dl className="grid grid-cols-1 gap-3 rounded-lg border border-dc-border bg-dc-canvas p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-dc-muted">
                  ชื่อผู้ใช้
                </dt>
                <dd className="font-mono-code mt-1.5 text-dc-normal">
                  @{targetUser.displayUsername ?? targetUser.username}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-dc-muted">
                  การแสดงผล
                </dt>
                <dd className="mt-1.5 inline-flex items-center gap-1.5 font-medium text-dc-normal">
                  {targetUser.visible_flags ? (
                    <>
                      <Eye className="h-3.5 w-3.5 text-dc-green" />
                      แสดงผลปกติ
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5 text-dc-yellow" />
                      ซ่อนอยู่
                    </>
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-dc-muted">
                  สร้างเมื่อ
                </dt>
                <dd className="font-mono-code mt-1 text-dc-normal">
                  {formatDateTime(targetUser.created_date)}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-dc-muted">
                  แก้ไขล่าสุด
                </dt>
                <dd className="font-mono-code mt-1 text-dc-normal">
                  {formatDateTime(targetUser.updated_date)}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-dc-muted">
                  เปลี่ยนสถานะล่าสุด
                </dt>
                <dd className="font-mono-code mt-1 text-dc-normal">
                  {formatDateTime(targetUser.status_modification_date)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}
    </div>
  );
}
