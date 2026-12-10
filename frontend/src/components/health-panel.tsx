'use client';

import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { fetchHealth } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { HealthResponse } from '@/types/api';
import { ErrorBanner, Skeleton } from '@/components/ui';

interface HealthPanelProps {
  initialData: HealthResponse | null;
  initialError: string | null;
}

export function HealthPanel({ initialData, initialError }: HealthPanelProps) {
  const healthQuery = useQuery({
    queryKey: queryKeys.health,
    queryFn: () => fetchHealth('no-store'),
    initialData: initialData ?? undefined,
    staleTime: 15 * 1000,
  });

  const data = healthQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-dc-border pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-dc-primary sm:text-2xl">
            สถานะระบบ
          </h1>
          <p className="mt-1 text-sm text-dc-muted">
            ตรวจสอบความพร้อมใช้งานของบริการและการเชื่อมต่อระบบ
          </p>
        </div>

        <button
          type="button"
          onClick={() => healthQuery.refetch()}
          disabled={healthQuery.isFetching}
          aria-label="ตรวจสอบสถานะระบบอีกครั้ง"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-dc-border bg-dc-sidebar px-3.5 py-2 text-xs font-semibold text-dc-primary transition-colors hover:bg-dc-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`}
            strokeWidth={2}
          />
          {healthQuery.isFetching ? 'กำลังตรวจสอบ...' : 'ตรวจสอบอีกครั้ง'}
        </button>
      </div>

      {healthQuery.isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 rounded-lg border border-dc-border bg-dc-sidebar p-5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-6 w-28" />
              </div>
            ))}
          </div>
          <div className="space-y-3 rounded-lg border border-dc-border bg-dc-sidebar p-5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        </div>
      ) : healthQuery.isError || (!data && initialError) ? (
        <ErrorBanner
          title="ไม่สามารถติดต่อเซิร์ฟเวอร์ API"
          error={healthQuery.error ?? new Error(initialError || 'Connection failed')}
          onRetry={() => healthQuery.refetch()}
        />
      ) : data ? (
        <div className="space-y-4">
          {/* Compact Status Strip */}
          <section
            aria-label="สรุปสถานะระบบ"
            className="grid grid-cols-1 divide-y divide-dc-border overflow-hidden rounded-lg border border-dc-border bg-dc-sidebar sm:grid-cols-2 sm:divide-x sm:divide-y-0"
          >
            <div className="flex items-center justify-between px-4 py-4 sm:block">
              <p className="text-xs font-medium text-dc-muted">บริการหลัก</p>
              <div className="flex items-center gap-2 sm:mt-1.5">
                <span className="h-2 w-2 rounded-full bg-dc-green" aria-hidden="true" />
                <span className="text-sm font-semibold text-dc-primary">
                  {data.status.toLowerCase() === 'ok' ? 'พร้อมใช้งาน' : data.status}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-4 sm:block">
              <p className="text-xs font-medium text-dc-muted">ฐานข้อมูล</p>
              <div className="flex items-center gap-2 sm:mt-1.5">
                <span className="h-2 w-2 rounded-full bg-dc-green" aria-hidden="true" />
                <span className="text-sm font-semibold text-dc-primary">
                  {data.database.toLowerCase() === 'connected' ||
                  data.database.toLowerCase() === 'ok'
                    ? 'เชื่อมต่อปกติ'
                    : data.database}
                </span>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
