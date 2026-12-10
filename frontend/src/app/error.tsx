'use client';

import { ErrorBanner } from '@/components/ui';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="py-8">
      <ErrorBanner
        title="เกิดข้อผิดพลาดในหน้านี้"
        error={error}
        onRetry={reset}
      />
    </div>
  );
}
