'use client';

import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Lock, Server as ServerIcon, Users } from 'lucide-react';
import { fetchInvitePreview, joinByInvite } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/providers/auth-provider';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui';

export default function InviteJoinPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { token, user, isHydrated } = useAuth();

  const code = typeof params?.code === 'string' ? params.code : '';
  const isAuthenticated = Boolean(token || user);

  const previewQuery = useQuery({
    queryKey: queryKeys.invitePreview(code),
    queryFn: () => fetchInvitePreview(token!, code),
    enabled: isHydrated && isAuthenticated && Boolean(code),
    retry: false,
  });

  const joinMutation = useMutation({
    mutationFn: () => joinByInvite(token!, code),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.servers });
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
      router.push(`/chat?serverId=${encodeURIComponent(res.data.server_id)}`);
    },
  });

  if (!isHydrated) {
    return (
      <div className="flex min-h-[calc(100dvh-3rem)] items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4 rounded-lg border border-dc-border bg-dc-sidebar p-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-[calc(100dvh-3rem)] items-center justify-center p-6">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Lock className="h-5 w-5" strokeWidth={1.75} />}
            title="เข้าสู่ระบบเพื่อรับคำเชิญ"
            description="กรุณาเข้าสู่ระบบก่อนตรวจสอบและเข้าร่วมเซิร์ฟเวอร์ผ่านลิงก์คำเชิญ"
            action={
              <Link
                href="/login"
                className="inline-flex rounded-md bg-dc-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover"
              >
                ไปหน้าเข้าสู่ระบบ
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const preview = previewQuery.data?.data;

  return (
    <div className="flex min-h-[calc(100dvh-3rem)] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-dc-border-strong bg-dc-sidebar p-6 shadow-xl">
        {previewQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : previewQuery.isError ? (
          <div className="space-y-4">
            <ErrorBanner error={previewQuery.error} onRetry={() => previewQuery.refetch()} />
            <Link
              href="/chat"
              className="inline-flex text-xs font-semibold text-dc-brand hover:underline"
            >
              กลับไปหน้าแชท
            </Link>
          </div>
        ) : preview ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-dc-brand text-white shadow-md">
              <ServerIcon className="h-7 w-7" strokeWidth={2} />
            </div>

            <div>
              <p className="text-xs font-bold tracking-wider text-dc-muted uppercase">
                คุณได้รับเชิญเข้าร่วมเซิร์ฟเวอร์
              </p>
              <h1 className="mt-1 text-xl font-bold text-dc-primary">
                {preview.server.name}
              </h1>
              <div className="mt-2 flex items-center justify-center gap-3 text-xs text-dc-muted">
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

            {joinMutation.error ? <ErrorBanner error={joinMutation.error} /> : null}

            <div className="space-y-2">
              <button
                type="button"
                disabled={joinMutation.isPending}
                onClick={() => joinMutation.mutate()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[3px] bg-dc-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>{joinMutation.isPending ? 'กำลังเข้าร่วม...' : 'ยอมรับคำเชิญ'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                href="/chat"
                className="inline-block text-xs text-dc-muted hover:text-dc-primary"
              >
                ไม่สนใจ กลับหน้าแชท
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
