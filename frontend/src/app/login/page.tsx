'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { loginUser, signUpUser } from '@/lib/api';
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

  const activeError = localError
    ? new Error(localError)
    : mode === 'login'
      ? loginMutation.error
      : registerMutation.error;
  const isSubmitting = loginMutation.isPending || registerMutation.isPending;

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
          disabled={isSubmitting}
          className="mt-2 w-full cursor-pointer rounded-md bg-dc-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          {isSubmitting
            ? 'กำลังดำเนินการ...'
            : mode === 'login'
              ? 'เข้าสู่ระบบ'
              : 'สร้างบัญชีและเข้าสู่ระบบ'}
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
