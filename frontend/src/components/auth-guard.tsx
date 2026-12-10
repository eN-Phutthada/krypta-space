'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth-provider';
import { Skeleton } from '@/components/ui';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, token, isHydrated, isLoadingUser } = useAuth();

  const isAuthenticated = Boolean(user || token);

  useEffect(() => {
    if (isHydrated && !isLoadingUser && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isHydrated, isLoadingUser, isAuthenticated, router]);

  if (!isHydrated || isLoadingUser || !isAuthenticated) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <Skeleton className="mx-auto h-8 w-48" />
          <Skeleton className="mx-auto h-4 w-32" />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
