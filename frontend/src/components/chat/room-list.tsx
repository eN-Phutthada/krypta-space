'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Hash,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Search,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { Room } from '@/types/api';
import { EmptyState, ErrorBanner, Skeleton, UserAvatar } from '@/components/ui';
import { UserPanel } from '@/components/user-panel';
import type { RoomFilter, SocketState } from './types';

interface RoomListProps {
  rooms: Room[];
  selectedRoomId: string | null;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  socketState: SocketState;
  onSelectRoom: (roomId: string) => void;
  onOpenCreateRoom: () => void;
  onRetryRooms: () => void;
  onReconnectSocket: () => void;
}

const FILTER_OPTIONS: Array<{ value: RoomFilter; label: string }> = [
  { value: 'ALL', label: 'ทั้งหมด' },
  { value: 'GROUP', label: 'กลุ่ม' },
  { value: 'DIRECT', label: 'ส่วนตัว' },
];

export function RoomList({
  rooms,
  selectedRoomId,
  isLoading,
  isError,
  error,
  socketState,
  onSelectRoom,
  onOpenCreateRoom,
  onRetryRooms,
  onReconnectSocket,
}: RoomListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<RoomFilter>('ALL');
  const [groupExpanded, setGroupExpanded] = useState(true);
  const [directExpanded, setDirectExpanded] = useState(true);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((room) => {
      if (filter === 'DIRECT' && room.is_group) return false;
      if (filter === 'GROUP' && !room.is_group) return false;
      if (!q) return true;
      const displayName = (room.name || 'ห้องสนทนา').toLowerCase();
      return displayName.includes(q) || room.room_id.toLowerCase().includes(q);
    });
  }, [rooms, searchQuery, filter]);

  const groupRooms = useMemo(() => filteredRooms.filter((r) => r.is_group), [filteredRooms]);
  const directRooms = useMemo(() => filteredRooms.filter((r) => !r.is_group), [filteredRooms]);

  const directCount = useMemo(() => rooms.filter((r) => !r.is_group).length, [rooms]);
  const groupCount = useMemo(() => rooms.filter((r) => r.is_group).length, [rooms]);

  const renderRoomItem = (room: Room) => {
    const active = room.room_id === selectedRoomId;
    const unread = room.unread_count ?? 0;
    const displayName = room.name || 'ห้องสนทนา';

    return (
      <button
        key={room.room_id}
        type="button"
        role="option"
        aria-selected={active}
        onClick={() => onSelectRoom(room.room_id)}
        className={`group relative flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60 ${
          active
            ? 'bg-dc-selected text-dc-primary'
            : unread > 0
              ? 'text-dc-primary hover:bg-dc-hover'
              : 'text-dc-muted hover:bg-dc-hover hover:text-dc-normal'
        }`}
      >
        {/* Unread left indicator pill */}
        {unread > 0 && !active ? (
          <span
            aria-hidden="true"
            className="absolute -left-2 h-2 w-1 rounded-r-full bg-dc-primary"
          />
        ) : null}

        {room.is_group ? (
          <Hash
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 ${
              active || unread > 0
                ? 'text-dc-primary'
                : 'text-dc-faint group-hover:text-dc-muted'
            }`}
            strokeWidth={2}
          />
        ) : (
          <UserAvatar
            name={displayName}
            seed={room.room_id}
            size="xs"
          />
        )}

        <span
          className={`min-w-0 flex-1 truncate text-sm ${
            active || unread > 0 ? 'font-semibold' : 'font-medium'
          }`}
        >
          {displayName}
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
      aria-label="รายการห้องสนทนา"
      className="flex h-full w-full flex-col border-r border-dc-border-strong/60 bg-dc-sidebar md:w-60 md:shrink-0"
    >
      {/* Top Workspace Header (h-12) */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-dc-border-strong/60 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-sm font-bold tracking-tight text-dc-primary">
            ห้องสนทนา
          </h1>
          <span className="font-mono-code rounded-full bg-dc-input-deep px-1.5 py-0.5 text-[10px] font-semibold text-dc-muted">
            {rooms.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenCreateRoom}
          aria-label="สร้างห้องสนทนาใหม่"
          title="สร้างห้องสนทนาใหม่"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-dc-brand text-white transition-colors hover:bg-dc-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          <Plus className="h-4 w-4" strokeWidth={2.25} />
        </button>
      </div>

      {/* Search & Filter */}
      <div className="shrink-0 space-y-2 border-b border-dc-border-strong/40 px-2.5 py-2.5">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-dc-faint"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาห้องสนทนา..."
            aria-label="ค้นหาชื่อห้องสนทนา"
            className="w-full rounded-[4px] bg-dc-input-deep py-1.5 pl-8 pr-7 text-xs text-dc-primary placeholder:text-dc-faint focus:outline-none focus:ring-2 focus:ring-dc-brand/50"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2 top-1.5 cursor-pointer text-dc-muted hover:text-dc-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="กรองประเภทห้อง"
          className="grid grid-cols-3 gap-1 rounded-md bg-dc-input-deep p-0.5"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.value;
            const count =
              opt.value === 'ALL'
                ? rooms.length
                : opt.value === 'DIRECT'
                  ? directCount
                  : groupCount;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(opt.value)}
                className={`flex cursor-pointer items-center justify-center gap-1 rounded py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60 ${
                  active
                    ? 'bg-dc-selected font-semibold text-dc-primary shadow-xs'
                    : 'text-dc-muted hover:text-dc-normal'
                }`}
              >
                <span>{opt.label}</span>
                <span className="font-mono-code text-[10px] opacity-75">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Discord Channel & DM List */}
      <div className="chat-scroll flex-1 overflow-y-auto px-2 py-2.5">
        {isLoading ? (
          <div className="space-y-2 px-1" aria-label="กำลังโหลดรายการห้อง">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-2.5 py-1">
                <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
                <Skeleton className="h-3.5 flex-1" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="p-1">
            <ErrorBanner
              title="โหลดรายการห้องไม่สำเร็จ"
              error={error}
              onRetry={onRetryRooms}
            />
          </div>
        ) : rooms.length === 0 ? (
          <div className="p-1.5">
            <EmptyState
              compact
              title="ยังไม่มีห้องสนทนา"
              description="สร้างห้องส่วนตัวหรือห้องกลุ่มเพื่อเริ่มพูดคุย"
              action={
                <button
                  type="button"
                  onClick={onOpenCreateRoom}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] bg-dc-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-dc-brand-hover"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  สร้างห้องแรก
                </button>
              }
            />
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs font-semibold text-dc-primary">ไม่พบห้องที่ตรงกับเงื่อนไข</p>
            <p className="mt-1 text-[11px] text-dc-muted">
              ลองเปลี่ยนคำค้นหาหรือเลือกดูห้องทั้งหมด
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilter('ALL');
              }}
              className="mt-3 cursor-pointer rounded bg-dc-hover px-2.5 py-1 text-[11px] font-medium text-dc-normal hover:bg-dc-selected hover:text-dc-primary"
            >
              ล้างตัวกรอง
            </button>
          </div>
        ) : (
          <div role="listbox" aria-label="ห้องสนทนาทั้งหมด" className="space-y-4">
            {/* Group Channels Section */}
            {groupRooms.length > 0 ? (
              <div>
                <div className="mb-1 flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => setGroupExpanded((prev) => !prev)}
                    className="flex cursor-pointer items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-dc-muted hover:text-dc-normal"
                  >
                    {groupExpanded ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                    <span>ช่องข้อความกลุ่ม ({groupRooms.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCreateRoom}
                    aria-label="สร้างห้องกลุ่มใหม่"
                    title="สร้างห้องใหม่"
                    className="cursor-pointer rounded p-0.5 text-dc-muted hover:text-dc-primary"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {groupExpanded ? (
                  <div className="space-y-0.5">{groupRooms.map(renderRoomItem)}</div>
                ) : null}
              </div>
            ) : null}

            {/* Direct Messages Section */}
            {directRooms.length > 0 ? (
              <div>
                <div className="mb-1 flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => setDirectExpanded((prev) => !prev)}
                    className="flex cursor-pointer items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-dc-muted hover:text-dc-normal"
                  >
                    {directExpanded ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                    <span>ข้อความส่วนตัว ({directRooms.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCreateRoom}
                    aria-label="สร้างข้อความส่วนตัวใหม่"
                    title="สร้างห้องใหม่"
                    className="cursor-pointer rounded p-0.5 text-dc-muted hover:text-dc-primary"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {directExpanded ? (
                  <div className="space-y-0.5">{directRooms.map(renderRoomItem)}</div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Socket Connection Strip (Discord Voice/Connection Status style) */}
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

      {/* Pinned Discord User Panel */}
      <UserPanel />
    </aside>
  );
}
