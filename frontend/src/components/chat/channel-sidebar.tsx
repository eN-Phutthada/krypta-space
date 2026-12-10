'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Hash,
  Plus,
  RefreshCw,
  Settings,
  UserPlus,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { ChannelType, Room, ServerDetail } from '@/types/api';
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
  onOpenCreateChannel: (defaultType: ChannelType) => void;
  onOpenServerSettings: (initialTab?: 'general' | 'invites' | 'members') => void;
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
  const [textExpanded, setTextExpanded] = useState(true);
  const [voiceExpanded, setVoiceExpanded] = useState(true);

  const canManage =
    serverDetail?.my_role === 'OWNER' || serverDetail?.my_role === 'ADMIN';

  const unreadMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rooms) {
      if (r.unread_count) {
        map.set(r.room_id, r.unread_count);
      }
    }
    return map;
  }, [rooms]);

  const textChannels = useMemo(
    () =>
      (serverDetail?.channels ?? []).filter(
        (ch) => (ch.channel_type ?? 'TEXT') === 'TEXT'
      ),
    [serverDetail?.channels]
  );

  const voiceChannels = useMemo(
    () =>
      (serverDetail?.channels ?? []).filter(
        (ch) => ch.channel_type === 'VOICE'
      ),
    [serverDetail?.channels]
  );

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
      {/* Server Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-dc-border-strong/60 px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-sm font-bold tracking-tight text-dc-primary">
            {serverDetail?.name ?? 'กำลังโหลด...'}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onOpenServerSettings('invites')}
            aria-label="เชิญเพื่อนเข้าเซิร์ฟเวอร์"
            title="เชิญเพื่อนเข้าเซิร์ฟเวอร์"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
          >
            <UserPlus className="h-4 w-4" strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={() => onOpenServerSettings('general')}
            aria-label="ตั้งค่าเซิร์ฟเวอร์"
            title="ตั้งค่าเซิร์ฟเวอร์"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
          >
            <Settings className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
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
            {/* Text Channels */}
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
                  <span>ช่องข้อความ ({textChannels.length})</span>
                </button>
                {canManage ? (
                  <button
                    type="button"
                    onClick={() => onOpenCreateChannel('TEXT')}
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
                  {textChannels.map(renderChannelItem)}
                </div>
              ) : null}
            </div>

            {/* Voice Channels */}
            {voiceChannels.length > 0 || canManage ? (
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
                    <span>ช่องเสียง ({voiceChannels.length})</span>
                  </button>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() => onOpenCreateChannel('VOICE')}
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
                    {voiceChannels.length > 0 ? (
                      voiceChannels.map(renderChannelItem)
                    ) : (
                      <p className="px-2 py-1 text-[11px] text-dc-faint">
                        ยังไม่มีช่องเสียง
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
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
