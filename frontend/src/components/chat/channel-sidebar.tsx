'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Hash,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  UserPlus,
  Users,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { ChannelType, PermissionKey, Room, ServerDetail } from '@/types/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import { UserPanel } from '@/components/user-panel';
import type { SocketState } from './types';

interface ChannelSidebarProps {
  serverDetail: ServerDetail | null;
  rooms: Room[];
  selectedRoomId: string | null;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  socketState: SocketState;
  onSelectChannel: (roomId: string) => void;
  onOpenCreateChannel: (defaultType: ChannelType, categoryId?: string | null) => void;
  onOpenServerSettings: (initialTab?: 'general' | 'roles' | 'invites' | 'members') => void;
  onRetry: () => void;
  onReconnectSocket: () => void;
}

export function ChannelSidebar({
  serverDetail,
  rooms,
  selectedRoomId,
  isLoading,
  isError,
  error,
  socketState,
  onSelectChannel,
  onOpenCreateChannel,
  onOpenServerSettings,
  onRetry,
  onReconnectSocket,
}: ChannelSidebarProps) {
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(() => new Set());
  const [textExpanded, setTextExpanded] = useState(true);
  const [voiceExpanded, setVoiceExpanded] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [serverDetail?.server_id]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const myPermissions = new Set<PermissionKey>(serverDetail?.my_permissions ?? []);
  const hasPerm = (perm: PermissionKey) =>
    serverDetail?.my_role === 'OWNER' ||
    myPermissions.has('ADMINISTRATOR') ||
    myPermissions.has(perm);
  const canManage = hasPerm('MANAGE_CHANNELS');
  const canCreateInvites = hasPerm('CREATE_INVITES');
  const canManageRoles = hasPerm('MANAGE_ROLES');

  const unreadMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rooms) {
      if (r.unread_count) {
        map.set(r.room_id, r.unread_count);
      }
    }
    return map;
  }, [rooms]);

  const categories = serverDetail?.categories ?? [];
  const allChannels = serverDetail?.channels ?? [];

  const uncategorizedChannels = useMemo(
    () => allChannels.filter((ch) => !ch.category_id),
    [allChannels]
  );

  const uncategorizedText = useMemo(
    () => uncategorizedChannels.filter((ch) => (ch.channel_type ?? 'TEXT') === 'TEXT'),
    [uncategorizedChannels]
  );

  const uncategorizedVoice = useMemo(
    () => uncategorizedChannels.filter((ch) => ch.channel_type === 'VOICE'),
    [uncategorizedChannels]
  );

  const toggleCategory = (categoryId: string) => {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  const renderChannelItem = (channel: Room) => {
    const active = channel.room_id === selectedRoomId;
    const unread = unreadMap.get(channel.room_id) ?? 0;
    const isVoice = channel.channel_type === 'VOICE';
    const Icon = isVoice ? Volume2 : Hash;

    return (
      <button
        key={channel.room_id}
        type="button"
        role="option"
        aria-selected={active}
        onClick={() => onSelectChannel(channel.room_id)}
        className={`group relative flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60 ${
          active
            ? 'bg-dc-selected text-dc-primary'
            : unread > 0
              ? 'text-dc-primary hover:bg-dc-hover'
              : 'text-dc-muted hover:bg-dc-hover hover:text-dc-normal'
        }`}
      >
        {unread > 0 && !active ? (
          <span
            aria-hidden="true"
            className="absolute -left-2 h-2 w-1 rounded-r-full bg-dc-primary"
          />
        ) : null}

        <Icon
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 ${
            active || unread > 0
              ? 'text-dc-primary'
              : 'text-dc-faint group-hover:text-dc-muted'
          }`}
          strokeWidth={2}
        />

        <span
          className={`min-w-0 flex-1 truncate text-sm ${
            active || unread > 0 ? 'font-semibold' : 'font-medium'
          }`}
        >
          {channel.name || 'channel'}
        </span>

        {unread > 0 ? (
          <span className="font-mono-code inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-dc-red px-1.5 text-[10px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <aside
      aria-label="ช่องในเซิร์ฟเวอร์"
      className="flex h-full w-full flex-col border-r border-dc-border-strong/60 bg-dc-sidebar md:w-60 md:shrink-0"
    >
      {/* Server Header (Discord Dropdown Style) */}
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          className="flex h-12 w-full cursor-pointer items-center justify-between gap-2 border-b border-dc-border-strong/60 px-4 text-left transition-colors hover:bg-dc-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-dc-brand/60"
        >
          <h1 className="min-w-0 flex-1 truncate text-sm font-bold tracking-tight text-dc-primary">
            {serverDetail?.name ?? 'กำลังโหลด...'}
          </h1>
          {menuOpen ? (
            <X className="h-4 w-4 shrink-0 text-dc-muted" strokeWidth={2} />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-dc-muted" strokeWidth={2} />
          )}
        </button>

        {menuOpen ? (
          <div
            role="menu"
            className="absolute left-2.5 right-2.5 top-[52px] z-30 rounded-md border border-dc-border-strong bg-dc-floating p-1.5 shadow-xl"
          >
            {canCreateInvites ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenServerSettings('invites');
                }}
                className="flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-2 text-xs font-medium text-dc-brand hover:bg-dc-brand hover:text-white"
              >
                <span>เชิญเพื่อน</span>
                <UserPlus className="h-3.5 w-3.5" />
              </button>
            ) : null}

            {canManage ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenCreateChannel('TEXT', null);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-2 text-xs font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary"
                >
                  <span>สร้างช่องใหม่</span>
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenServerSettings('general');
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-2 text-xs font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary"
                >
                  <span>สร้าง / จัดการหมวดหมู่</span>
                  <FolderPlus className="h-3.5 w-3.5" />
                </button>
              </>
            ) : null}

            <div className="my-1 border-t border-dc-border" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenServerSettings('roles');
              }}
              className="flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-2 text-xs font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary"
            >
              <span>{canManageRoles ? 'จัดการยศ & สิทธิ์' : 'ดูยศ & สิทธิ์'}</span>
              <Shield className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenServerSettings('members');
              }}
              className="flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-2 text-xs font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary"
            >
              <span>จัดการสมาชิก</span>
              <Users className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenServerSettings('general');
              }}
              className="flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-2 text-xs font-medium text-dc-normal hover:bg-dc-hover hover:text-dc-primary"
            >
              <span>ตั้งค่าเซิร์ฟเวอร์</span>
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </div>

      {/* Channels List */}
      <div
        role="listbox"
        aria-label="รายการช่อง"
        className="min-h-0 flex-1 overflow-y-auto px-2 py-3"
      >
        {isLoading ? (
          <div className="space-y-2 px-1">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-7 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="px-1">
            <ErrorBanner error={error} onRetry={onRetry} />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Uncategorized Text Channels */}
            {uncategorizedText.length > 0 || (categories.length === 0 && canManage) ? (
              <div>
                <div className="mb-1 flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => setTextExpanded((p) => !p)}
                    className="flex cursor-pointer items-center gap-1 text-[11px] font-bold tracking-wider text-dc-muted uppercase hover:text-dc-primary"
                  >
                    {textExpanded ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                    <span>ช่องข้อความ ({uncategorizedText.length})</span>
                  </button>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() => onOpenCreateChannel('TEXT', null)}
                      aria-label="สร้างช่องข้อความ"
                      title="สร้างช่องข้อความ"
                      className="cursor-pointer rounded p-0.5 text-dc-muted hover:text-dc-primary"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                {textExpanded ? (
                  <div className="space-y-0.5">
                    {uncategorizedText.map(renderChannelItem)}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Uncategorized Voice Channels */}
            {uncategorizedVoice.length > 0 || (categories.length === 0 && canManage) ? (
              <div>
                <div className="mb-1 flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => setVoiceExpanded((p) => !p)}
                    className="flex cursor-pointer items-center gap-1 text-[11px] font-bold tracking-wider text-dc-muted uppercase hover:text-dc-primary"
                  >
                    {voiceExpanded ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                    <span>ช่องเสียง ({uncategorizedVoice.length})</span>
                  </button>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() => onOpenCreateChannel('VOICE', null)}
                      aria-label="สร้างช่องเสียง"
                      title="สร้างช่องเสียง"
                      className="cursor-pointer rounded p-0.5 text-dc-muted hover:text-dc-primary"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                {voiceExpanded ? (
                  <div className="space-y-0.5">
                    {uncategorizedVoice.length > 0 ? (
                      uncategorizedVoice.map(renderChannelItem)
                    ) : (
                      <p className="px-2 py-1 text-[11px] text-dc-faint">
                        ยังไม่มีช่องเสียง
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Custom Categories */}
            {categories.map((cat) => {
              const catChannels = allChannels.filter(
                (ch) => ch.category_id === cat.category_id
              );
              const isCollapsed = collapsedCategories.has(cat.category_id);

              return (
                <div key={cat.category_id}>
                  <div className="mb-1 flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => toggleCategory(cat.category_id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 text-left text-[11px] font-bold tracking-wider text-dc-muted uppercase hover:text-dc-primary"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3 shrink-0" />
                      ) : (
                        <ChevronDown className="h-3 w-3 shrink-0" />
                      )}
                      <span className="truncate">{cat.name}</span>
                    </button>
                    {canManage ? (
                      <button
                        type="button"
                        onClick={() => onOpenCreateChannel('TEXT', cat.category_id)}
                        aria-label={`สร้างช่องใน ${cat.name}`}
                        title={`สร้างช่องใน ${cat.name}`}
                        className="shrink-0 cursor-pointer rounded p-0.5 text-dc-muted hover:text-dc-primary"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  {!isCollapsed ? (
                    <div className="space-y-0.5">
                      {catChannels.length > 0 ? (
                        catChannels.map(renderChannelItem)
                      ) : (
                        <p className="px-2 py-1 text-[11px] text-dc-faint">
                          ยังไม่มีช่องในหมวดหมู่นี้
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Socket Connection Strip */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-dc-border-strong/60 bg-dc-user-panel/80 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          {socketState === 'disconnected' ? (
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-dc-red" strokeWidth={2} />
          ) : (
            <Wifi
              className={`h-3.5 w-3.5 shrink-0 ${
                socketState === 'connected' ? 'text-dc-green' : 'text-dc-yellow'
              }`}
              strokeWidth={2}
            />
          )}
          <span
            className={`truncate text-[11px] font-semibold ${
              socketState === 'connected'
                ? 'text-dc-green'
                : socketState === 'connecting'
                  ? 'text-dc-yellow'
                  : 'text-dc-red'
            }`}
          >
            {socketState === 'connected'
              ? 'เชื่อมต่อเรียลไทม์แล้ว'
              : socketState === 'connecting'
                ? 'กำลังเชื่อมต่อ Socket...'
                : 'หลุดการเชื่อมต่อ'}
          </span>
        </div>

        {socketState === 'disconnected' ? (
          <button
            type="button"
            onClick={onReconnectSocket}
            aria-label="เชื่อมต่อ Socket.IO ใหม่"
            title="เชื่อมต่อใหม่"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-dc-red px-2 py-0.5 text-[10px] font-semibold text-white transition-colors hover:bg-dc-red-hover"
          >
            <RefreshCw className="h-2.5 w-2.5" strokeWidth={2.2} />
            เชื่อมต่อ
          </button>
        ) : null}
      </div>

      {/* Pinned User Panel */}
      <UserPanel />
    </aside>
  );
}
