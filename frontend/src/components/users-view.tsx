'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import {
  deleteUser,
  fetchUsers,
  registerUser,
  restoreUser,
  searchUsers,
  updateUserStatus,
} from '@/lib/api';
import { formatDateTime, getUserDisplayName } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/providers/auth-provider';
import type { User, UserStatus } from '@/types/api';
import { EmptyState, ErrorBanner, PasswordInput, StatusBadge, TableSkeleton, UserAvatar } from '@/components/ui';
import { EditUserModal } from '@/components/users/edit-user-modal';

const PAGE_SIZE = 10;

export function UsersView() {
  const queryClient = useQueryClient();
  const { token, user: currentUser, isHydrated, isLoadingUser } = useAuth();
  const isAuthenticated = Boolean(token || currentUser);
  const isKryptaAdmin = Boolean(currentUser?.is_krypta_admin);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<UserStatus | ''>('');
  const [includeHidden, setIncludeHidden] = useState(false);
  const [offset, setOffset] = useState(0);

  const [showCreate, setShowCreate] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmHardDeleteUserId, setConfirmHardDeleteUserId] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const listParams = {
    limit: PAGE_SIZE,
    offset,
    includeHidden,
    status: statusFilter || undefined,
  };

  const isSearching = debouncedQuery.length > 0;

  const usersQuery = useQuery({
    queryKey: isSearching ? queryKeys.usersSearch(debouncedQuery) : queryKeys.users(listParams),
    queryFn: () =>
      isSearching
        ? searchUsers(token!, debouncedQuery, PAGE_SIZE, offset)
        : fetchUsers(token!, listParams),
    enabled: isHydrated && isAuthenticated && isKryptaAdmin,
    placeholderData: (prev) => prev,
  });

  const invalidateUsers = () => {
    queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      registerUser({
        username: newUsername.trim(),
        email: newEmail.trim(),
        password: newPassword,
      }),
    onSuccess: () => {
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      setShowCreate(false);
      invalidateUsers();
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: Exclude<UserStatus, 'DELETED'> }) =>
      updateUserStatus(token!, userId, { status }),
    onSuccess: invalidateUsers,
  });

  const deleteMutation = useMutation({
    mutationFn: ({ userId, hard }: { userId: string; hard: boolean }) =>
      deleteUser(token!, userId, hard),
    onSuccess: () => {
      setConfirmDeleteUserId(null);
      setConfirmHardDeleteUserId(null); // state ใหม่สำหรับยืนยันลบถาวร
      invalidateUsers();
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (userId: string) => restoreUser(token!, userId),
    onSuccess: invalidateUsers,
  });

  if (!isHydrated || isLoadingUser) {
    return <TableSkeleton rows={6} columns={5} />;
  }

  if (!isAuthenticated) {
    return (
      <EmptyState
        icon={<Lock className="h-5 w-5" strokeWidth={1.75} />}
        title="ต้องเข้าสู่ระบบเพื่อดูรายชื่อผู้ใช้งาน"
        description="กรุณาเข้าสู่ระบบก่อนดูรายชื่อและจัดการผู้ใช้งาน"
        action={
          <Link
            href="/login"
            className="inline-flex rounded-md bg-dc-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
          >
            ไปหน้าเข้าสู่ระบบ
          </Link>
        }
      />
    );
  }

  if (!isKryptaAdmin) {
    return (
      <EmptyState
        icon={<Lock className="h-5 w-5" strokeWidth={1.75} />}
        title="จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ Krypta"
        description="หน้าจัดการผู้ใช้งานสามารถเข้าถึงได้เฉพาะบัญชีผู้ดูแลระบบของ Krypta เท่านั้น"
        action={
          <Link
            href="/chat"
            className="inline-flex rounded-md bg-dc-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
          >
            กลับไปหน้าแชท
          </Link>
        }
      />
    );
  }

  const users = usersQuery.data?.data ?? [];
  const total = usersQuery.data?.meta.total ?? 0;
  const mutationError =
    createMutation.error || statusMutation.error || deleteMutation.error || restoreMutation.error;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-dc-border pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-dc-primary sm:text-2xl">
            จัดการผู้ใช้งาน
          </h1>
          <p className="mt-1 text-sm text-dc-muted">
            ดูรายชื่อ ค้นหา และจัดการบัญชีผู้ใช้งานในระบบ
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCreate((prev) => !prev);
            createMutation.reset();
          }}
          aria-label={showCreate ? 'ปิดฟอร์มเพิ่มผู้ใช้' : 'เปิดฟอร์มเพิ่มผู้ใช้'}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-dc-brand px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
        >
          {showCreate ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showCreate ? 'ปิดฟอร์ม' : 'เพิ่มผู้ใช้'}
        </button>
      </div>

      {showCreate ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4 rounded-lg border border-dc-border bg-dc-sidebar p-5"
        >
          <h2 className="text-sm font-semibold text-dc-primary">สร้างบัญชีผู้ใช้ใหม่</h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="create-username"
                className="block text-xs font-medium text-dc-normal"
              >
                ชื่อผู้ใช้
              </label>
              <input
                id="create-username"
                type="text"
                required
                minLength={3}
                maxLength={64}
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="username"
                className="mt-1.5 w-full rounded-md border border-dc-border bg-dc-input-deep px-3 py-2 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/25"
              />
            </div>
            <div>
              <label
                htmlFor="create-email"
                className="block text-xs font-medium text-dc-normal"
              >
                อีเมล
              </label>
              <input
                id="create-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="user@example.com"
                className="mt-1.5 w-full rounded-md border border-dc-border bg-dc-input-deep px-3 py-2 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/25"
              />
            </div>
            <div>
              <label
                htmlFor="create-password"
                className="block text-xs font-medium text-dc-normal"
              >
                รหัสผ่าน
              </label>
              <PasswordInput
                id="create-password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="อย่างน้อย 8 ตัวอักษร"
                wrapperClassName="mt-1.5"
                className="w-full rounded-md border border-dc-border bg-dc-input-deep px-3 py-2 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/25"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="cursor-pointer rounded-md bg-dc-hover px-3.5 py-1.5 text-xs font-medium text-dc-normal transition-colors hover:bg-dc-selected hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="cursor-pointer rounded-md bg-dc-brand px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
            >
              {createMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกผู้ใช้'}
            </button>
          </div>
        </form>
      ) : null}

      {mutationError ? (
        <ErrorBanner title="ดำเนินการไม่สำเร็จ" error={mutationError} />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-dc-faint" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="ค้นหาชื่อผู้ใช้หรืออีเมล..."
            aria-label="ค้นหาชื่อผู้ใช้หรืออีเมล"
            className="w-full rounded-md border border-dc-border-strong/50 bg-dc-input-deep py-2 pl-9 pr-3 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            disabled={isSearching}
            aria-label="กรองตามสถานะผู้ใช้"
            onChange={(e) => {
              setStatusFilter(e.target.value as UserStatus | '');
              setOffset(0);
            }}
            className="rounded-md border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-xs font-medium text-dc-primary focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30 disabled:opacity-50"
          >
            <option value="">ทุกสถานะ</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="DELETED">DELETED</option>
          </select>

          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-dc-muted hover:text-dc-normal">
            <input
              type="checkbox"
              checked={includeHidden}
              disabled={isSearching}
              onChange={(e) => {
                setIncludeHidden(e.target.checked);
                setOffset(0);
              }}
              className="h-4 w-4 rounded accent-dc-brand"
            />
            แสดงรายการที่ลบแล้ว
          </label>
        </div>
      </div>

      {usersQuery.isLoading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : usersQuery.isError ? (
        <ErrorBanner
          title="โหลดรายชื่อผู้ใช้ไม่สำเร็จ"
          error={usersQuery.error}
          onRetry={() => usersQuery.refetch()}
        />
      ) : users.length === 0 ? (
        <EmptyState
          title="ไม่พบข้อมูลผู้ใช้งาน"
          description={
            isSearching
              ? `ไม่พบผู้ใช้ที่ตรงกับคำค้น "${debouncedQuery}"`
              : 'ยังไม่มีข้อมูลผู้ใช้งานที่ตรงกับเงื่อนไขที่เลือก'
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-dc-border bg-dc-sidebar/70">
          {/* Mobile Card List (< md) */}
          <div className="divide-y divide-dc-border md:hidden">
            {users.map((item) => {
              const isSelf = currentUser?.user_id === item.user_id;
              const isDeleted = item.status === 'DELETED' || !item.visible_flags;
              return (
                <div key={item.user_id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar
                        name={getUserDisplayName(item)}
                        seed={item.user_id}
                        avatarUrl={item.avatar_url}
                        cacheKey={item.updated_date}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/users/${item.user_id}`}
                            className="truncate font-semibold text-dc-primary hover:text-dc-brand hover:underline"
                          >
                            {getUserDisplayName(item)}
                          </Link>
                          {isSelf ? (
                            <span className="shrink-0 rounded bg-dc-brand px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                              คุณ
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-dc-muted">{item.email}</p>
                      </div>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono-code inline-block whitespace-nowrap rounded bg-dc-input-deep px-2 py-0.5 text-[11px] text-dc-muted">
                      @{item.displayUsername ?? item.username}
                    </span>
                    <span className="font-mono-code text-[11px] text-dc-muted">
                      {formatDateTime(item.created_date)}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    {isDeleted ? (
                      <>
                        <button
                          type="button"
                          disabled={restoreMutation.isPending || deleteMutation.isPending}
                          onClick={() => restoreMutation.mutate(item.user_id)}
                          aria-label={`กู้คืนผู้ใช้ ${item.username}`}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] bg-dc-brand px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-dc-brand-hover disabled:opacity-40"
                        >
                          <RotateCcw className="h-3 w-3" />
                          กู้คืน
                        </button>
                        {confirmHardDeleteUserId === item.user_id ? (
                          <div className="inline-flex items-center gap-1 rounded-[3px] border border-dc-red/40 bg-dc-red/10 px-2 py-0.5 text-xs">
                            <span className="font-semibold text-dc-red">ลบถาวร?</span>
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() =>
                                deleteMutation.mutate({ userId: item.user_id, hard: true })
                              }
                              className="cursor-pointer rounded-[3px] bg-dc-red px-2 py-0.5 font-medium text-white hover:bg-dc-red-hover disabled:opacity-40"
                            >
                              {deleteMutation.isPending ? 'กำลังลบ...' : 'ยืนยัน'}
                            </button>
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => setConfirmHardDeleteUserId(null)}
                              className="cursor-pointer rounded-[3px] bg-dc-hover px-2 py-0.5 text-dc-normal hover:text-dc-primary"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isSelf || deleteMutation.isPending}
                            onClick={() => setConfirmHardDeleteUserId(item.user_id)}
                            aria-label={`ลบผู้ใช้ ${item.username} ถาวร`}
                            title={
                              isSelf
                                ? 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้'
                                : 'ลบถาวร (ไม่สามารถกู้คืนได้)'
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] border border-dc-red/40 bg-dc-red/10 px-2.5 py-1 text-xs font-medium text-dc-red transition-colors hover:bg-dc-red hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 className="h-3 w-3" />
                            ลบถาวร
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingUser(item)}
                          aria-label={`แก้ไขผู้ใช้ ${item.username}`}
                          title="แก้ไขข้อมูล / เปลี่ยนรหัสผ่าน"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] bg-dc-hover px-2.5 py-1 text-xs font-medium text-dc-normal transition-colors hover:bg-dc-selected hover:text-dc-primary"
                        >
                          <Pencil className="h-3 w-3" />
                          แก้ไข
                        </button>
                        {item.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            disabled={isSelf || statusMutation.isPending}
                            onClick={() =>
                              statusMutation.mutate({
                                userId: item.user_id,
                                status: 'SUSPENDED',
                              })
                            }
                            className="cursor-pointer rounded-[3px] bg-dc-hover px-2.5 py-1 text-xs font-medium text-dc-normal transition-colors hover:bg-dc-selected hover:text-dc-primary disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            ระงับ
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={statusMutation.isPending}
                            onClick={() =>
                              statusMutation.mutate({
                                userId: item.user_id,
                                status: 'ACTIVE',
                              })
                            }
                            className="cursor-pointer rounded-[3px] bg-dc-green px-2.5 py-1 text-xs font-medium text-white transition-colors hover:opacity-90"
                          >
                            เปิดใช้งาน
                          </button>
                        )}

                        {confirmDeleteUserId === item.user_id ? (
                          <div className="inline-flex items-center gap-1 rounded-[3px] border border-dc-red/40 bg-dc-red/10 px-2 py-0.5 text-xs">
                            <span className="font-semibold text-dc-red">ยืนยันลบ?</span>
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() =>
                                deleteMutation.mutate({ userId: item.user_id, hard: false })
                              }
                              className="cursor-pointer rounded-[3px] bg-dc-red px-2 py-0.5 font-medium text-white hover:bg-dc-red-hover disabled:opacity-40"
                            >
                              {deleteMutation.isPending ? 'กำลังลบ...' : 'ลบ'}
                            </button>
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => setConfirmDeleteUserId(null)}
                              className="cursor-pointer rounded-[3px] bg-dc-hover px-2 py-0.5 text-dc-normal hover:text-dc-primary"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isSelf || deleteMutation.isPending}
                            onClick={() => setConfirmDeleteUserId(item.user_id)}
                            aria-label={`ลบผู้ใช้ ${item.username}`}
                            title={
                              isSelf ? 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' : 'Soft Delete'
                            }
                            className="inline-flex cursor-pointer items-center rounded-[3px] p-1.5 text-dc-muted transition-colors hover:bg-dc-red/15 hover:text-dc-red disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-dc-border bg-dc-rail/50 text-xs font-semibold text-dc-muted">
                  <th className="whitespace-nowrap px-4 py-3">ผู้ใช้งาน</th>
                  <th className="whitespace-nowrap px-4 py-3">ชื่อผู้ใช้</th>
                  <th className="whitespace-nowrap px-4 py-3">สถานะ</th>
                  <th className="whitespace-nowrap px-4 py-3">สร้างเมื่อ / แก้ไขล่าสุด</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dc-border">
                {users.map((item) => {
                  const isSelf = currentUser?.user_id === item.user_id;
                  const isDeleted = item.status === 'DELETED' || !item.visible_flags;
                  return (
                    <tr key={item.user_id} className="transition-colors hover:bg-dc-hover/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={getUserDisplayName(item)}
                            seed={item.user_id}
                            avatarUrl={item.avatar_url}
                            cacheKey={item.updated_date}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/users/${item.user_id}`}
                                className="truncate font-semibold text-dc-primary hover:text-dc-brand hover:underline"
                              >
                                {getUserDisplayName(item)}
                              </Link>
                              {isSelf ? (
                                <span className="rounded bg-dc-brand px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                  คุณ
                                </span>
                              ) : null}
                            </div>
                            <p className="truncate text-xs text-dc-muted">{item.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono-code inline-block whitespace-nowrap rounded bg-dc-input-deep px-2 py-0.5 text-xs text-dc-muted">
                          @{item.displayUsername ?? item.username}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-dc-normal">
                        <p className="font-mono-code">{formatDateTime(item.created_date)}</p>
                        <p className="font-mono-code text-[11px] text-dc-muted">
                          แก้ไข: {formatDateTime(item.updated_date)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isDeleted ? (
                            <>
                              <button
                                type="button"
                                disabled={restoreMutation.isPending || deleteMutation.isPending}
                                onClick={() => restoreMutation.mutate(item.user_id)}
                                aria-label={`กู้คืนผู้ใช้ ${item.username}`}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] bg-dc-brand px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-dc-brand-hover disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
                              >
                                <RotateCcw className="h-3 w-3" />
                                กู้คืน
                              </button>
                              {confirmHardDeleteUserId === item.user_id ? (
                                <div className="inline-flex items-center gap-1 rounded-[3px] border border-dc-red/40 bg-dc-red/10 px-2 py-0.5 text-xs">
                                  <span className="font-semibold text-dc-red">ลบถาวร?</span>
                                  <button
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() =>
                                      deleteMutation.mutate({ userId: item.user_id, hard: true })
                                    }
                                    className="cursor-pointer rounded-[3px] bg-dc-red px-2 py-0.5 font-medium text-white hover:bg-dc-red-hover disabled:opacity-40"
                                  >
                                    {deleteMutation.isPending ? 'กำลังลบ...' : 'ยืนยัน'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() => setConfirmHardDeleteUserId(null)}
                                    className="cursor-pointer rounded-[3px] bg-dc-hover px-2 py-0.5 text-dc-normal hover:text-dc-primary"
                                  >
                                    ยกเลิก
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isSelf || deleteMutation.isPending}
                                  onClick={() => setConfirmHardDeleteUserId(item.user_id)}
                                  aria-label={`ลบผู้ใช้ ${item.username} ถาวร`}
                                  title={
                                    isSelf
                                      ? 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้'
                                      : 'ลบถาวร (ไม่สามารถกู้คืนได้)'
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-[3px] border border-dc-red/40 bg-dc-red/10 px-2.5 py-1 text-xs font-medium text-dc-red transition-colors hover:bg-dc-red hover:text-white disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-red/60"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  ลบถาวร
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditingUser(item)}
                                aria-label={`แก้ไขผู้ใช้ ${item.username}`}
                                title="แก้ไขข้อมูล / เปลี่ยนรหัสผ่าน"
                                className="inline-flex cursor-pointer items-center rounded-[3px] p-1.5 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {item.status === 'ACTIVE' ? (
                                <button
                                  type="button"
                                  disabled={isSelf || statusMutation.isPending}
                                  onClick={() =>
                                    statusMutation.mutate({
                                      userId: item.user_id,
                                      status: 'SUSPENDED',
                                    })
                                  }
                                  className="cursor-pointer rounded-[3px] bg-dc-hover px-2.5 py-1 text-xs font-medium text-dc-normal transition-colors hover:bg-dc-selected hover:text-dc-primary disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand/60"
                                >
                                  ระงับ
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={statusMutation.isPending}
                                  onClick={() =>
                                    statusMutation.mutate({
                                      userId: item.user_id,
                                      status: 'ACTIVE',
                                    })
                                  }
                                  className="cursor-pointer rounded-[3px] bg-dc-green px-2.5 py-1 text-xs font-medium text-white transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-green/60"
                                >
                                  เปิดใช้งาน
                                </button>
                              )}

                              {confirmDeleteUserId === item.user_id ? (
                                <div className="inline-flex items-center gap-1 rounded-[3px] border border-dc-red/40 bg-dc-red/10 px-2 py-0.5 text-xs">
                                  <span className="font-semibold text-dc-red">ยืนยันลบ?</span>
                                  <button
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() =>
                                      deleteMutation.mutate({ userId: item.user_id, hard: false })
                                    }
                                    className="cursor-pointer rounded-[3px] bg-dc-red px-2 py-0.5 font-medium text-white hover:bg-dc-red-hover disabled:opacity-40"
                                  >
                                    {deleteMutation.isPending ? 'กำลังลบ...' : 'ลบ'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() => setConfirmDeleteUserId(null)}
                                    className="cursor-pointer rounded-[3px] bg-dc-hover px-2 py-0.5 text-dc-normal hover:text-dc-primary"
                                  >
                                    ยกเลิก
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isSelf || deleteMutation.isPending}
                                  onClick={() => setConfirmDeleteUserId(item.user_id)}
                                  aria-label={`ลบผู้ใช้ ${item.username}`}
                                  title={
                                    isSelf ? 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' : 'Soft Delete'
                                  }
                                  className="inline-flex cursor-pointer items-center rounded-[3px] p-1.5 text-dc-muted transition-colors hover:bg-dc-red/15 hover:text-dc-red disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-red/60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-dc-border bg-dc-rail/60 px-4 py-2.5 text-xs text-dc-muted">
            <span>
              แสดง {users.length} จากทั้งหมด {total} รายการ
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                className="cursor-pointer rounded-[3px] bg-dc-hover px-2.5 py-1 font-medium text-dc-primary transition-colors hover:bg-dc-selected disabled:cursor-not-allowed disabled:opacity-40"
              >
                ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                className="cursor-pointer rounded-[3px] bg-dc-hover px-2.5 py-1 font-medium text-dc-primary transition-colors hover:bg-dc-selected disabled:cursor-not-allowed disabled:opacity-40"
              >
                ถัดไป
              </button>
            </div>
          </div>
        </div>
      )}

      <EditUserModal
        user={editingUser}
        token={token ?? ''}
        isSelf={Boolean(editingUser && currentUser?.user_id === editingUser.user_id)}
        onClose={() => setEditingUser(null)}
        onUpdated={(updated) => {
          invalidateUsers();
          if (currentUser?.user_id === updated.user_id) {
            queryClient.setQueryData(queryKeys.me(token), { data: updated });
          }
        }}
      />
    </div>
  );
}
