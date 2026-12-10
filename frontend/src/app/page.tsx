import { fetchHealth } from '@/lib/api';
import { HealthPanel } from '@/components/health-panel';
import type { HealthResponse } from '@/types/api';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let initialData: HealthResponse | null = null;
  let initialError: string | null = null;

  try {
    initialData = await fetchHealth('no-store');
  } catch (error) {
    initialError =
      error instanceof Error ? error.message : 'ไม่สามารถเชื่อมต่อ API ได้';
  }

  return <HealthPanel initialData={initialData} initialError={initialError} />;
}
