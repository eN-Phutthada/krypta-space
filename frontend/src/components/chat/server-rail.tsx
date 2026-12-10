'use client';

import Link from 'next/link';
import {
  Activity,
  Compass,
  MessageSquare,
  Moon,
  Plus,
  Sun,
  Users,
} from 'lucide-react';
import type { Server } from '@/types/api';
import { getAvatarColor } from '@/lib/format';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';
import { Skeleton } from '@/components/ui';

interface ServerRailProps {
  servers: Server[];
  selectedServerId: string | null;
  isLoading: boolean;
  onSelectHome: () => void;
  onSelectServer: (serverId: string) => void;
  onOpenCreateServer: () => void;
  onOpenJoinInvite: () => void;
}

function getServerInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'S';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

export function ServerRail({
  servers,
  selectedServerId,
  isLoading,
  onSelectHome,
  onSelectServer,
  onOpenCreateServer,
  onOpenJoinInvite,
}: ServerRailProps) {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isHomeActive = selectedServerId === null;
  const isKryptaAdmin = Boolean(user?.is_krypta_admin);

  return (
    <nav
      aria-label="แถบเซิร์ฟเวอร์หลัก"
      className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-dc-border-strong/60 bg-dc-rail px-2.5 py-2 md:h-full md:w-[72px] md:flex-col md:justify-between md:overflow-hidden md:border-b-0 md:px-0 md:py-2.5"
    >
      {/* Top / Main Server Stack (scrolls independently on short viewports) */}
      <div className="no-scrollbar flex min-h-0 items-center gap-2 md:w-full md:flex-1 md:flex-col md:items-center md:gap-1.5 md:overflow-y-auto md:overflow-x-hidden md:py-0.5">
        {/* Home / Direct Messages */}
        <div className="group relative flex shrink-0 items-center justify-center md:w-full">
          <span
            aria-hidden="true"
            className={`absolute left-0 hidden w-1 rounded-r-full bg-dc-primary transition-all duration-150 md:block ${
              isHomeActive
                ? 'h-9 opacity-100'
                : 'h-2 opacity-0 group-hover:h-5 group-hover:opacity-100'
            }`}
          />
          <button
            type="button"
            onClick={onSelectHome}
            aria-label="ข้อความส่วนตัวและกลุ่ม"
            title="ข้อความส่วนตัวและกลุ่ม"
            aria-pressed={isHomeActive}
            className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand md:h-11 md:w-11 ${
              isHomeActive
                ? 'rounded-2xl bg-dc-brand text-white shadow-sm'
                : 'rounded-[22px] bg-dc-canvas text-dc-normal hover:rounded-2xl hover:bg-dc-brand hover:text-white'
            }`}
          >
            <MessageSquare className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div
          aria-hidden="true"
          className="h-6 w-px shrink-0 rounded-full bg-dc-border md:my-0.5 md:h-[2px] md:w-8"
        />

        {/* Server List */}
        {isLoading ? (
          <div className="flex shrink-0 items-center gap-2 md:flex-col">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-10 shrink-0 rounded-full md:h-11 md:w-11" />
            ))}
          </div>
        ) : (
          servers.map((server) => {
            const active = server.server_id === selectedServerId;
            const bg = getAvatarColor(server.server_id);
            return (
              <div
                key={server.server_id}
                className="group relative flex shrink-0 items-center justify-center md:w-full"
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 hidden w-1 rounded-r-full bg-dc-primary transition-all duration-150 md:block ${
                    active
                      ? 'h-9 opacity-100'
                      : 'h-2 opacity-0 group-hover:h-5 group-hover:opacity-100'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => onSelectServer(server.server_id)}
                  aria-label={server.name}
                  title={server.name}
                  aria-pressed={active}
                  style={active ? undefined : { backgroundColor: bg }}
                  className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center text-xs font-bold text-white transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand md:h-11 md:w-11 ${
                    active
                      ? 'rounded-2xl bg-dc-brand shadow-sm'
                      : 'rounded-[22px] opacity-90 hover:rounded-2xl hover:opacity-100'
                  }`}
                >
                  {getServerInitials(server.name)}
                </button>
              </div>
            );
          })
        )}

        {/* Create Server */}
        <div className="group relative flex shrink-0 items-center justify-center md:w-full">
          <button
            type="button"
            onClick={onOpenCreateServer}
            aria-label="สร้างเซิร์ฟเวอร์ใหม่"
            title="สร้างเซิร์ฟเวอร์ใหม่"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[22px] bg-dc-canvas text-dc-green transition-all duration-150 hover:rounded-2xl hover:bg-dc-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-green md:h-11 md:w-11"
          >
            <Plus className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        {/* Join by Invite */}
        <div className="group relative flex shrink-0 items-center justify-center md:w-full">
          <button
            type="button"
            onClick={onOpenJoinInvite}
            aria-label="เข้าร่วมด้วย Invite Link"
            title="เข้าร่วมด้วย Invite Link"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[22px] bg-dc-canvas text-dc-green transition-all duration-150 hover:rounded-2xl hover:bg-dc-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-green md:h-11 md:w-11"
          >
            <Compass className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Bottom Desktop Utility Links (Users, Health, Theme) */}
      <div className="hidden shrink-0 bg-dc-rail md:flex md:w-full md:flex-col md:items-center md:gap-1.5 md:pt-2">
        <div className="h-[2px] w-8 rounded-full bg-dc-border" />

        {isKryptaAdmin ? (
          <Link
            href="/users"
            aria-label="ผู้ใช้งาน"
            title="ผู้ใช้งาน"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-dc-canvas text-dc-muted transition-colors duration-150 hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
          >
            <Users className="h-4 w-4" strokeWidth={2} />
          </Link>
        ) : null}

        <Link
          href="/"
          aria-label="สถานะระบบ"
          title="สถานะระบบ"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-dc-canvas text-dc-muted transition-colors duration-150 hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
        >
          <Activity className="h-4 w-4" strokeWidth={2} />
        </Link>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}
          title={theme === 'dark' ? 'โหมดสว่าง (Light)' : 'โหมดมืด (Dark)'}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-dc-canvas text-dc-muted transition-colors duration-150 hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" strokeWidth={2} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={2} />
          )}
        </button>
      </div>
    </nav>
  );
}
