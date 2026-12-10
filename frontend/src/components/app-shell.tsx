'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';
import { getUserDisplayName } from '@/lib/format';
import { UserPanel } from '@/components/user-panel';

const RAIL_ITEMS = [
  { href: '/chat', label: 'ห้องแชท', icon: MessageSquare, isPrimary: true },
  { href: '/users', label: 'ผู้ใช้งาน', icon: Users, isPrimary: false },
  { href: '/', label: 'สถานะระบบ', icon: Activity, isPrimary: false },
];

const WORKSPACE_CHANNELS = [
  { href: '/', label: 'สถานะระบบ', icon: Activity },
  { href: '/users', label: 'ผู้ใช้งาน', icon: Users },
  { href: '/chat', label: 'ห้องแชท', icon: MessageSquare },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isKryptaAdmin = Boolean(user?.is_krypta_admin);
  const visibleRailItems = RAIL_ITEMS.filter((item) => item.href !== '/users' || isKryptaAdmin);
  const visibleWorkspaceChannels = WORKSPACE_CHANNELS.filter(
    (channel) => channel.href !== '/users' || isKryptaAdmin
  );

  if (pathname === '/login') {
    return (
      <div className="flex min-h-dvh flex-col bg-dc-rail">
        <header className="flex h-14 items-center justify-between border-b border-dc-border/60 bg-dc-canvas/70 px-4 backdrop-blur-xs sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-bold tracking-tight text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-dc-brand text-white shadow-sm">
              <ShieldCheck className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span>Krypta</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}
              title={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-dc-sidebar/80 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.85} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.85} />
              )}
            </button>
            <Link
              href="/"
              className="rounded-md bg-dc-sidebar/80 px-3 py-1.5 text-xs font-medium text-dc-normal transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
            >
              กลับหน้าหลัก
            </Link>
          </div>
        </header>

        <main className="relative z-10 flex flex-1 items-center justify-center p-4 sm:p-6">
          {children}
        </main>
      </div>
    );
  }

  const isChatRoute = pathname === '/chat';

  return (
    <div
      className={`flex flex-col bg-dc-canvas md:flex-row ${
        isChatRoute ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      }`}
    >
      {/* Mobile top bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-dc-border-strong bg-dc-rail px-2.5 md:hidden">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold tracking-tight text-dc-primary"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-dc-brand text-white">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.2} />
          </span>
          <span className="hidden sm:inline">Krypta</span>
        </Link>

        <nav aria-label="เมนูหลัก" className="flex items-center gap-1">
          {visibleRailItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60 ${
                  active
                    ? 'bg-dc-brand text-white'
                    : 'text-dc-muted hover:bg-dc-hover hover:text-dc-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-dc-muted hover:bg-dc-hover hover:text-dc-primary"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.85} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.85} />
            )}
          </button>

          {user ? (
            <button
              type="button"
              aria-label="ออกจากระบบ"
              title={`ออกจากระบบ (${getUserDisplayName(user)})`}
              onClick={async () => {
                await logout();
                router.replace('/login');
              }}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-dc-muted hover:bg-dc-red/15 hover:text-dc-red"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          ) : (
            <Link
              href="/login"
              aria-label="เข้าสู่ระบบ"
              className="inline-flex items-center gap-1 rounded-md bg-dc-brand px-2.5 py-1.5 text-xs font-medium text-white hover:bg-dc-brand-hover"
            >
              <LogIn className="h-3.5 w-3.5" strokeWidth={2} />
            </Link>
          )}
        </div>
      </header>

      {/* Desktop Column 1: Discord Server Rail (72px) - hidden on /chat where ChatView renders the unified ServerRail */}
      {!isChatRoute ? (
        <nav
          aria-label="แถบเซิร์ฟเวอร์หลัก"
          className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-[72px] md:shrink-0 md:flex-col md:items-center md:bg-dc-rail md:py-3"
        >
        <div className="flex flex-1 flex-col items-center gap-2">
          {visibleRailItems.map((item, index) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <div key={item.href} className="flex flex-col items-center">
                <div className="group relative flex items-center justify-center">
                  {/* Left active/hover pill indicator */}
                  <span
                    aria-hidden="true"
                    className={`absolute -left-3 w-1 rounded-r-full bg-dc-primary transition-all duration-150 ${
                      active
                        ? 'h-10 opacity-100'
                        : 'h-2 opacity-0 group-hover:h-5 group-hover:opacity-100'
                    }`}
                  />
                  <Link
                    href={item.href}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    title={item.label}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand ${
                      active
                        ? 'bg-dc-brand text-white'
                        : 'bg-dc-canvas text-dc-muted hover:bg-dc-hover hover:text-dc-primary'
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  </Link>

                  {/* Hover tooltip */}
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute left-[62px] z-50 hidden whitespace-nowrap rounded-md bg-dc-floating px-2.5 py-1.5 text-xs font-semibold text-dc-primary shadow-lg ring-1 ring-dc-border-strong group-hover:block"
                  >
                    {item.label}
                  </span>
                </div>

                {index === 0 ? (
                  <div className="my-1.5 h-[2px] w-8 rounded-full bg-dc-border" />
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Bottom Rail Theme Switcher */}
        <div className="group relative flex items-center justify-center pt-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}
            title={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-dc-canvas text-dc-muted transition-colors duration-150 hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={2} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={2} />
            )}
          </button>
          <span
            role="tooltip"
            className="pointer-events-none absolute left-[62px] z-50 hidden whitespace-nowrap rounded-md bg-dc-floating px-2.5 py-1.5 text-xs font-semibold text-dc-primary shadow-lg ring-1 ring-dc-border-strong group-hover:block"
          >
            {theme === 'dark' ? 'โหมดสว่าง (Light)' : 'โหมดมืด (Dark)'}
          </span>
        </div>
      </nav>
      ) : null}

      {/* Desktop Column 2 for non-chat routes: Workspace Sidebar (240px) */}
      {!isChatRoute ? (
        <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:border-r md:border-dc-border md:bg-dc-sidebar">
          <div className="flex h-12 shrink-0 items-center border-b border-dc-border px-4">
            <p className="truncate text-sm font-bold tracking-tight text-dc-primary">
              Krypta
            </p>
          </div>

          <div className="chat-scroll flex-1 overflow-y-auto px-2.5 py-3">
            <p className="mb-2 px-2 text-xs font-medium text-dc-faint">
              เมนูหลัก
            </p>
            <nav aria-label="เมนูพื้นที่ทำงาน" className="space-y-1">
              {visibleWorkspaceChannels.map((channel) => {
                const Icon = channel.icon;
                const active = pathname === channel.href;
                return (
                  <Link
                    key={channel.href}
                    href={channel.href}
                    aria-current={active ? 'page' : undefined}
                    className={`group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60 ${
                      active
                        ? 'bg-dc-selected font-semibold text-dc-primary'
                        : 'text-dc-muted hover:bg-dc-hover hover:text-dc-normal'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-dc-brand' : 'text-dc-faint group-hover:text-dc-muted'
                      }`}
                      strokeWidth={2}
                    />
                    <span className="truncate">{channel.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <UserPanel />
        </aside>
      ) : null}

      {/* Main content */}
      {isChatRoute ? (
        <main className="min-h-0 min-w-0 flex-1 overflow-hidden bg-dc-canvas">
          {children}
        </main>
      ) : (
        <div className="min-w-0 flex-1 bg-dc-canvas">
          {/* Top sticky header for / and /users */}
          <div className="sticky top-0 z-20 hidden h-12 items-center justify-between border-b border-dc-border bg-dc-canvas/95 px-6 backdrop-blur-sm md:flex">
            <div className="flex items-center gap-2.5 text-sm">
              {pathname === '/users' ? (
                <Users className="h-4 w-4 text-dc-brand" strokeWidth={2} />
              ) : (
                <Activity className="h-4 w-4 text-dc-brand" strokeWidth={2} />
              )}
              <span className="font-semibold text-dc-primary">
                {pathname === '/users' ? 'ผู้ใช้งาน' : 'สถานะระบบ'}
              </span>
              <span className="mx-1 h-4 w-px bg-dc-border" aria-hidden="true" />
              <span className="text-xs text-dc-muted">
                {pathname === '/users'
                  ? 'จัดการบัญชีผู้ใช้ สถานะ และสิทธิ์ในระบบ'
                  : 'ตรวจสอบความพร้อมใช้งานของบริการและการเชื่อมต่อระบบ'}
              </span>
            </div>
          </div>
          <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-7">{children}</main>
        </div>
      )}
    </div>
  );
}
