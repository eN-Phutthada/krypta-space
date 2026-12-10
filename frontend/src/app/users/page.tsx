import { AuthGuard } from '@/components/auth-guard';
import { UsersView } from '@/components/users-view';

export default function UsersPage() {
  return (
    <AuthGuard>
      <UsersView />
    </AuthGuard>
  );
}
