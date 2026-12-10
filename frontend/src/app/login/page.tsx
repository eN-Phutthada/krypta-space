'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { loginUser, signInWithGoogle, signUpUser } from '@/lib/api';
import { validateUsername } from '@/lib/format';
import { useAuth } from '@/providers/auth-provider';
import { ErrorBanner, PasswordInput, Skeleton } from '@/components/ui';

type AuthMode = 'login' | 'register';

export default function LoginPage() {
  const router = useRouter();
  const { user, isHydrated, isLoadingUser, setSession } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isRedirectingGoogle, setIsRedirectingGoogle] = useState(false);

  useEffect(() => {
    if (isHydrated && !isLoadingUser && user) {
      router.replace('/chat');
    }
  }, [isHydrated, isLoadingUser, user, router]);

  const loginMutation = useMutation({
    mutationFn: async () => {
      const trimmed = identifier.trim();
      const isEmail = trimmed.includes('@');
      return loginUser(
        isEmail ? { email: trimmed, password } : { username: trimmed, password }
      );
    },
    onSuccess: (res) => {
      setSession(res.accessToken, res.data);
      router.push('/chat');
    },
  });

  const registerMutation = useMutation({
    mutationFn: async () =>
      signUpUser({
        name: username.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
      }),
    onSuccess: (res) => {
      setSession(res.accessToken, res.data);
      router.push('/chat');
    },
  });

  const googleMutation = useMutation({
    mutationFn: () => signInWithGoogle(),
    onMutate: () => {
      setIsRedirectingGoogle(true);
    },
    onError: () => {
      setIsRedirectingGoogle(false);
    },
  });

  const activeError = localError
    ? new Error(localError)
    : googleMutation.error ||
    (mode === 'login' ? loginMutation.error : registerMutation.error);
  const isFormSubmitting = loginMutation.isPending || registerMutation.isPending;
  const isGoogleBusy = googleMutation.isPending || isRedirectingGoogle;
  const isAnyBusy = isFormSubmitting || isGoogleBusy;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (mode === 'login') {
      loginMutation.mutate();
    } else {
      const usernameErr = validateUsername(username);
      if (usernameErr) {
        setLocalError(usernameErr);
        return;
      }
      registerMutation.mutate();
    }
  };

  if (!isHydrated || isLoadingUser || user) {
    return (
      <div className="w-full max-w-[420px] space-y-4 rounded-xl border border-dc-border bg-dc-canvas p-6 sm:p-8">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-60" />
        <div className="space-y-3 pt-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[420px] rounded-xl border border-dc-border bg-dc-canvas p-6 shadow-sm sm:p-8">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-dc-primary sm:text-2xl">
          {mode === 'login' ? 'เข้าสู่ระบบ' : 'สร้างบัญชีใหม่'}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-dc-muted sm:text-sm">
          {mode === 'login'
            ? 'ลงชื่อเข้าใช้ด้วยชื่อผู้ใช้หรืออีเมลของคุณ'
            : 'สร้างบัญชีเพื่อเริ่มใช้งานห้องสนทนาและจัดการโปรไฟล์'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {activeError ? (
          <ErrorBanner
            title={mode === 'login' ? 'เข้าสู่ระบบไม่สำเร็จ' : 'สร้างบัญชีไม่สำเร็จ'}
            error={activeError}
          />
        ) : null}

        {mode === 'login' ? (
          <div>
            <label
              htmlFor="auth-identifier"
              className="block text-xs font-medium text-dc-normal"
            >
              ชื่อผู้ใช้ หรือ อีเมล <span className="text-dc-red">*</span>
            </label>
            <input
              id="auth-identifier"
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="alice หรือ alice@example.com"
              className="mt-1.5 w-full rounded-md border border-dc-border bg-dc-input-deep px-3 py-2.5 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/25"
            />
          </div>
        ) : (
          <>
            <div>
              <label
                htmlFor="auth-username"
                className="block text-xs font-medium text-dc-normal"
              >
                ชื่อผู้ใช้ <span className="text-dc-red">*</span>
              </label>
              <input
                id="auth-username"
                type="text"
                required
                minLength={3}
                maxLength={64}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="อย่างน้อย 3 ตัวอักษร"
                className="mt-1.5 w-full rounded-md border border-dc-border bg-dc-input-deep px-3 py-2.5 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/25"
              />
            </div>

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-dc-normal"
              >
                อีเมล <span className="text-dc-red">*</span>
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="mt-1.5 w-full rounded-md border border-dc-border bg-dc-input-deep px-3 py-2.5 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/25"
              />
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="auth-password"
            className="block text-xs font-medium text-dc-normal"
          >
            รหัสผ่าน <span className="text-dc-red">*</span>
          </label>
          <PasswordInput
            id="auth-password"
            required
            minLength={mode === 'register' ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'register' ? 'อย่างน้อย 8 ตัวอักษร' : '••••••••'}
            wrapperClassName="mt-1.5"
            className="w-full rounded-md border border-dc-border bg-dc-input-deep px-3 py-2.5 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/25"
          />
        </div>

        <button
          type="submit"
          disabled={isAnyBusy}
          className="mt-2 w-full cursor-pointer rounded-md bg-dc-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          {isFormSubmitting
            ? 'กำลังดำเนินการ...'
            : mode === 'login'
              ? 'เข้าสู่ระบบ'
              : 'สร้างบัญชีและเข้าสู่ระบบ'}
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-1 border-t border-dc-border" />
          <span className="px-3 text-[11px] font-medium text-dc-faint">หรือ</span>
          <div className="flex-1 border-t border-dc-border" />
        </div>

        <button
          type="button"
          disabled={isAnyBusy}
          onClick={() => {
            if (isAnyBusy) return;
            setLocalError(null);
            googleMutation.mutate();
          }}
          className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-md border border-dc-border bg-dc-sidebar px-4 py-2.5 text-sm font-semibold text-dc-primary transition-colors hover:bg-dc-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
            <path
              fill="#4A90E2"
              d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.02H12Z"
            />
            <path
              fill="#34A853"
              d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10 10 0 0 0 12 22Z"
            />
            <path
              fill="#FBBC05"
              d="M6.3 13.75A5.99 5.99 0 0 1 5.98 12c0-.61.11-1.2.32-1.75V7.61H2.89A10 10 0 0 0 2 12c0 1.61.39 3.14 1.09 4.39l3.21-2.64Z"
            />
            <path
              fill="#EA4335"
              d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.74 2 12 2A10 10 0 0 0 2.89 7.61l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2Z"
            />
          </svg>
          <span>
            {isGoogleBusy ? 'กำลังเชื่อมต่อไป Google...' : 'ดำเนินการต่อด้วย Google'}
          </span>
        </button>

        <div className="pt-1 text-xs text-dc-muted">
          {mode === 'login' ? (
            <p>
              ต้องการบัญชีใหม่ใช่ไหม?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  loginMutation.reset();
                }}
                className="cursor-pointer font-semibold text-dc-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/50"
              >
                สมัครสมาชิก
              </button>
            </p>
          ) : (
            <p>
              มีบัญชีอยู่แล้ว?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  registerMutation.reset();
                }}
                className="cursor-pointer font-semibold text-dc-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/50"
              >
                เข้าสู่ระบบ
              </button>
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
