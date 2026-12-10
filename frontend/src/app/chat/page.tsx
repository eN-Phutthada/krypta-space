import { AuthGuard } from '@/components/auth-guard';
import { ChatView } from '@/components/chat-view';

export default function ChatPage() {
  return (
    <AuthGuard>
      <ChatView />
    </AuthGuard>
  );
}
