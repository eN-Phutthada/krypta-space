'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AtSign, Check, Hash, Search, X } from 'lucide-react';
import { searchUsers } from '@/lib/api';
import { getUserDisplayName } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import type { User } from '@/types/api';
import { ErrorBanner, UserAvatar } from '@/components/ui';

interface CreateRoomModalProps {
  open: boolean;
  users: User[];
  token: string | null;
  currentUserId: string | null;
  isPending: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (payload: { name?: string; is_group: boolean; member_ids: string[] }) => void;
}

export function CreateRoomModal({ open, ...props }: CreateRoomModalProps) {
  if (!open) return null;
  return <CreateRoomModalContent {...props} />;
}

function CreateRoomModalContent({
  users,
  token,
  currentUserId,
  isPending,
  error,
  onClose,
  onSubmit,
}: Omit<CreateRoomModalProps, 'open'>) {
  const [isGroup, setIsGroup] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(userSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [userSearch]);

  const searchQuery = useQuery({
    queryKey: queryKeys.usersSearch(debouncedSearch),
    queryFn: () => searchUsers(token!, debouncedSearch, 20, 0),
    enabled: debouncedSearch.length > 0,
    staleTime: 30 * 1000,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    if (debouncedSearch && searchQuery.data?.data) {
      return searchQuery.data.data.filter((u) => u.user_id !== currentUserId);
    }
    return users.filter(
      (u) =>
        (u.name?.toLowerCase().includes(q) ?? false) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [users, userSearch, debouncedSearch, searchQuery.data, currentUserId]);

  const toggleMember = (userId: string) => {
    setSelectedMemberIds((prev) => {
      const exists = prev.includes(userId);
      if (!isGroup) {
        return exists ? [] : [userId];
      }
      return exists ? prev.filter((id) => id !== userId) : [...prev, userId];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedMemberIds.length === 0 || isPending) return;
    onSubmit({
      name: roomName.trim() || undefined,
      is_group: isGroup,
      member_ids: selectedMemberIds,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-dc-border/60 bg-dc-canvas shadow-2xl">
        <div className="flex items-start justify-between px-5 pt-5">
          <div>
            <h2 id="create-room-title" className="text-lg font-bold text-dc-primary">
              สร้างห้องสนทนาใหม่
            </h2>
            <p className="mt-0.5 text-xs text-dc-muted">
              เลือกประเภทห้องและผู้เข้าร่วมสนทนา
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างสร้างห้อง"
            className="cursor-pointer rounded-md p-1 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-5">
            {error ? <ErrorBanner title="สร้างห้องไม่สำเร็จ" error={error} /> : null}

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted">
                ประเภทห้อง
              </span>
              <div className="mt-2 space-y-2">
                <button
                  type="button"
                  aria-pressed={!isGroup}
                  onClick={() => {
                    setIsGroup(false);
                    if (selectedMemberIds.length > 1) {
                      setSelectedMemberIds((prev) => prev.slice(0, 1));
                    }
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-md border px-3.5 py-2.5 text-left transition-colors ${
                    !isGroup
                      ? 'border-dc-brand bg-dc-selected/60 text-dc-primary'
                      : 'border-dc-border bg-dc-sidebar text-dc-normal hover:bg-dc-hover'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <AtSign className="h-5 w-5 text-dc-muted" />
                    <div>
                      <p className="text-sm font-semibold text-dc-primary">ข้อความส่วนตัว (DIRECT)</p>
                      <p className="text-[11px] text-dc-muted">แชท 1 ต่อ 1 แบบส่วนตัว</p>
                    </div>
                  </div>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                      !isGroup ? 'border-dc-brand bg-dc-brand' : 'border-dc-muted'
                    }`}
                  >
                    {!isGroup ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={isGroup}
                  onClick={() => setIsGroup(true)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-md border px-3.5 py-2.5 text-left transition-colors ${
                    isGroup
                      ? 'border-dc-brand bg-dc-selected/60 text-dc-primary'
                      : 'border-dc-border bg-dc-sidebar text-dc-normal hover:bg-dc-hover'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Hash className="h-5 w-5 text-dc-muted" />
                    <div>
                      <p className="text-sm font-semibold text-dc-primary">ช่องข้อความกลุ่ม (GROUP)</p>
                      <p className="text-[11px] text-dc-muted">สร้างห้องพูดคุยร่วมกันหลายคน</p>
                    </div>
                  </div>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                      isGroup ? 'border-dc-brand bg-dc-brand' : 'border-dc-muted'
                    }`}
                  >
                    {isGroup ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                  </span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-room-name"
                className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
              >
                ชื่อห้อง <span className="font-normal normal-case text-dc-faint">(ไม่บังคับ)</span>
              </label>
              <input
                id="new-room-name"
                type="text"
                maxLength={120}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder={isGroup ? 'เช่น ทีมพัฒนา-backend' : 'เว้นว่างเพื่อใช้ชื่อห้องเริ่มต้น'}
                className="mt-1.5 w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="member-search"
                  className="text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                >
                  {isGroup ? 'เลือกสมาชิกกลุ่ม' : 'เลือกคู่สนทนา (1 คน)'}
                </label>
                <span className="font-mono-code text-[11px] font-semibold text-dc-brand">
                  เลือกแล้ว {selectedMemberIds.length}
                </span>
              </div>

              {users.length === 0 ? (
                <p className="mt-2 rounded-md border border-dc-border bg-dc-sidebar px-3 py-3 text-xs text-dc-muted">
                  ยังไม่มีผู้ใช้อื่นในระบบ กรุณาเพิ่มบัญชีผู้ใช้ในหน้าผู้ใช้งานก่อน
                </p>
              ) : (
                <>
                  <div className="relative mt-1.5">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-dc-faint" />
                    <input
                      id="member-search"
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="ค้นหาชื่อผู้ใช้หรืออีเมล..."
                      aria-label="ค้นหาผู้ใช้เพื่อเพิ่มเข้าห้อง"
                      className="w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep py-1.5 pl-8 pr-3 text-xs text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
                    />
                  </div>

                  <div className="chat-scroll mt-2 max-h-44 space-y-0.5 overflow-y-auto rounded-md border border-dc-border bg-dc-sidebar p-1">
                    {filteredUsers.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-dc-muted">
                        ไม่พบผู้ใช้ที่ตรงกับคำค้น
                      </p>
                    ) : (
                      filteredUsers.map((u) => {
                        const checked = selectedMemberIds.includes(u.user_id);
                        return (
                          <button
                            key={u.user_id}
                            type="button"
                            onClick={() => toggleMember(u.user_id)}
                            aria-pressed={checked}
                            className={`flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-2 text-left transition-colors ${
                              checked ? 'bg-dc-selected' : 'hover:bg-dc-hover'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <UserAvatar
                                name={getUserDisplayName(u)}
                                seed={u.user_id}
                                avatarUrl={u.avatar_url}
                                cacheKey={u.updated_date}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-dc-primary">
                                  {getUserDisplayName(u)}
                                </p>
                                <p className="truncate text-[11px] text-dc-muted">{u.email}</p>
                              </div>
                            </div>
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${
                                checked
                                  ? 'border-dc-brand bg-dc-brand text-white'
                                  : 'border-dc-faint bg-dc-input-deep'
                              }`}
                            >
                              {checked ? <Check className="h-3 w-3" strokeWidth={2.5} /> : null}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 bg-dc-sidebar px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[3px] px-4 py-2 text-xs font-medium text-dc-normal transition-colors hover:underline"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={selectedMemberIds.length === 0 || isPending}
              className="cursor-pointer rounded-[3px] bg-dc-brand px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isPending ? 'กำลังสร้าง...' : 'สร้างห้อง'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
