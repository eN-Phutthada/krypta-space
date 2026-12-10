'use client';

import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Link2Off,
  Lock,
  Server as ServerIcon,
  Users,
} from 'lucide-react';
import { ApiError, fetchInvitePreview, joinByInvite } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/providers/auth-provider';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui';

function getInviteErrorInfo(err: unknown): {
  isTerminalInviteError: boolean;
  title: string;
  description: string;
  kind: 'expired' | 'max_uses' | 'not_found' | 'other';
} {
  if (err instanceof ApiError) {
    const msg = err.message.toLowerCase();
    if (err.status === 410) {
      if (msg.includes('maximum uses')) {
        return {
          isTerminalInviteError: true,
          kind: 'max_uses',
          title: 'ลิงก์คำเชิญนี้ถูกใช้ครบจำนวนแล้ว',
          description:
            'ลิงก์คำเชิญนี้มีผู้ใช้งานครบตามโควตาที่กำหนดไว้แล้ว กรุณาขอลิงก์คำเชิญใหม่จากเจ้าของหรือแอดมินเซิร์ฟเวอร์',
        };
      }
      if (msg.includes('expired')) {
        return {
          isTerminalInviteError: true,
          kind: 'expired',
          title: 'ลิงก์คำเชิญนี้หมดอายุแล้ว',
          description:
            'ลิงก์คำเชิญนี้เลยเวลาที่กำหนดไว้แล้ว กรุณาขอลิงก์คำเชิญใหม่จากสมาชิกในเซิร์ฟเวอร์',
        };
      }
      return {
        isTerminalInviteError: true,
        kind: 'expired',
        title: 'ลิงก์คำเชิญนี้ไม่สามารถใช้งานได้แล้ว',
        description:
          'ลิงก์คำเชิญนี้อาจหมดอายุหรือถูกใช้งานครบจำนวนแล้ว กรุณาขอลิงก์ใหม่',
      };
    }

    if (err.status === 404) {
      return {
        isTerminalInviteError: true,
        kind: 'not_found',
        title: 'ไม่พบลิงก์คำเชิญนี้',
        description:
          'รหัสคำเชิญไม่ถูกต้อง ถูกลบ หรือถูกยกเลิกไปแล้ว กรุณาตรวจสอบลิงก์อีกครั้ง',
      };
    }
  }

  return {
    isTerminalInviteError: false,
    kind: 'other',
    title: 'ไม่สามารถตรวจสอบคำเชิญได้',
    description: 'เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง',
  };
}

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
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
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
  const previewErrInfo = previewQuery.isError
    ? getInviteErrorInfo(previewQuery.error)
    : null;
  const joinErrInfo = joinMutation.error
    ? getInviteErrorInfo(joinMutation.error)
    : null;

  return (
    <div className="flex min-h-[calc(100dvh-3rem)] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-dc-border-strong bg-dc-sidebar p-6 shadow-xl">
        {previewQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : previewQuery.isError && previewErrInfo ? (
          previewErrInfo.isTerminalInviteError ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-dc-red/15 text-dc-red">
                {previewErrInfo.kind === 'expired' ? (
                  <Clock className="h-7 w-7" strokeWidth={2} />
                ) : previewErrInfo.kind === 'max_uses' ? (
                  <AlertTriangle className="h-7 w-7" strokeWidth={2} />
                ) : (
                  <Link2Off className="h-7 w-7" strokeWidth={2} />
                )}
              </div>

              <div>
                <h1 className="text-lg font-bold text-dc-primary">
                  {previewErrInfo.title}
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-dc-muted">
                  {previewErrInfo.description}
                </p>
              </div>

              <Link
                href="/chat"
                className="inline-flex w-full items-center justify-center rounded-[3px] bg-dc-brand px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover"
              >
                กลับไปหน้าแชท
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              <ErrorBanner error={previewQuery.error} onRetry={() => previewQuery.refetch()} />
              <Link
                href="/chat"
                className="inline-flex text-xs font-semibold text-dc-brand hover:underline"
              >
                กลับไปหน้าแชท
              </Link>
            </div>
          )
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

            {joinMutation.error ? (
              joinErrInfo?.isTerminalInviteError ? (
                <div className="rounded-md border border-dc-red/40 bg-dc-red/10 px-3 py-2.5 text-left text-xs text-dc-red">
                  <p className="font-bold">{joinErrInfo.title}</p>
                  <p className="mt-0.5 text-[11px] opacity-90">{joinErrInfo.description}</p>
                </div>
              ) : (
                <ErrorBanner error={joinMutation.error} />
              )
            ) : null}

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
