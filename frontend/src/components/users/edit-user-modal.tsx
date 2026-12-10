'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import { Camera, Check, KeyRound, Loader2, Trash2, UserCog, X } from 'lucide-react';
import {
  ApiError,
  changeUserPassword,
  deleteUserAvatar,
  updateUser,
  uploadUserAvatar,
} from '@/lib/api';
import type { UpdateUserRequest, User, UserStatus } from '@/types/api';
import {
  formatDateTime,
  getUserDisplayName,
  getUsernameCooldownInfo,
  validateUsername,
} from '@/lib/format';
import { ErrorBanner, PasswordInput, UserAvatar } from '@/components/ui';

type ModalTab = 'profile' | 'password';

interface EditUserModalProps {
  user: User | null;
  token: string;
  isSelf: boolean;
  onClose: () => void;
  onUpdated: (updatedUser: User) => void;
}

export function EditUserModal({
  user,
  token,
  isSelf,
  onClose,
  onUpdated,
}: EditUserModalProps) {
  const [tab, setTab] = useState<ModalTab>('profile');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<UserStatus>('ACTIVE');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [avatarPreviewUser, setAvatarPreviewUser] = useState<User | null>(null);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [avatarVersion, setAvatarVersion] = useState<string | null>(null);
  const [confirmDeleteAvatar, setConfirmDeleteAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!user) return;
    setAvatarPreviewUser(user);
    setPendingAvatarFile(null);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setAvatarVersion(null);
    setConfirmDeleteAvatar(false);
    setTab('profile');
    setDisplayName(user.name ?? '');
    setUsername(user.displayUsername ?? user.username ?? '');
    setEmail(user.email ?? '');
    setStatus(user.status);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setLocalError(null);
    setPasswordSuccess(false);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, onClose]);

  const profileMutation = useMutation({
    mutationFn: (payload: UpdateUserRequest) => updateUser(token, user!.user_id, payload),
    onSuccess: (res) => {
      onUpdated(res.data);
      onClose();
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      changeUserPassword(token, user!.user_id, {
        currentPassword,
        newPassword,
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(true);
    },
  });

  const avatarUploadMutation = useMutation({
    mutationFn: (file: File) => uploadUserAvatar(token, user!.user_id, file),
    onSuccess: (res) => {
      const updated: User = {
        ...res.data,
        updated_date: res.data.updated_date ?? new Date().toISOString(),
      };
      setAvatarPreviewUser(updated);
      setConfirmDeleteAvatar(false);
      setPendingAvatarFile(null);
      setAvatarVersion(String(Date.now()));
      setLocalPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      onUpdated(updated);
    },
  });

  const avatarDeleteMutation = useMutation({
    mutationFn: () => deleteUserAvatar(token, user!.user_id),
    onSuccess: () => {
      const updated: User = {
        ...(avatarPreviewUser ?? user!),
        avatar_url: null,
        updated_date: new Date().toISOString(),
      };
      setAvatarPreviewUser(updated);
      setConfirmDeleteAvatar(false);
      setAvatarVersion(String(Date.now()));
      setLocalPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      onUpdated(updated);
    },
  });

  if (!user || typeof document === 'undefined') return null;

  const displayUser = avatarPreviewUser ?? user;
  const effectiveCacheKey = avatarVersion ?? displayUser.updated_date;
  const currentDisplayUsername = user.displayUsername ?? user.username ?? '';
  const usernameCooldown = getUsernameCooldownInfo(user.username_changed_at);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLocalError(null);
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
    if (!allowed.has(file.type)) {
      setLocalError('รองรับเฉพาะไฟล์รูปภาพ JPEG, PNG, WEBP หรือ GIF เท่านั้น');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLocalError('ขนาดรูปโปรไฟล์ต้องไม่เกิน 5 MB');
      return;
    }
    const objUrl = URL.createObjectURL(file);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objUrl;
    });
    setPendingAvatarFile(file);
  };

  const handleCancelAvatarPreview = () => {
    setPendingAvatarFile(null);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const payload: UpdateUserRequest = {};
    const trimmedDisplayName = displayName.trim();
    const trimmedName = username.trim();
    const trimmedEmail = email.trim();

    if (trimmedDisplayName && trimmedDisplayName !== (user.name ?? '')) {
      payload.name = trimmedDisplayName;
    }
    if (trimmedName !== currentDisplayUsername) {
      const usernameErr = validateUsername(trimmedName);
      if (usernameErr) {
        setLocalError(usernameErr);
        return;
      }
      const isDifferentLowercase =
        trimmedName.toLowerCase() !== (user.username ?? '').toLowerCase();
      if (isDifferentLowercase && usernameCooldown.isOnCooldown && usernameCooldown.nextAllowedAt) {
        setLocalError(
          `เปลี่ยนชื่อผู้ใช้ใหม่ได้ 1 ครั้งทุก 7 วัน (เปลี่ยนได้อีกครั้งวันที่ ${formatDateTime(
            usernameCooldown.nextAllowedAt.toISOString()
          )} ส่วนการเปลี่ยนตัวพิมพ์ใหญ่-เล็กทำได้ทันที)`
        );
        return;
      }
      payload.username = trimmedName;
    }
    if (trimmedEmail !== user.email) payload.email = trimmedEmail;
    if (status !== user.status) payload.status = status;

    const hasProfileChanges = Object.keys(payload).length > 0;
    const hasAvatarChange = Boolean(pendingAvatarFile);

    if (!hasProfileChanges && !hasAvatarChange) {
      setLocalError('กรุณาแก้ไขข้อมูลอย่างน้อย 1 รายการ');
      return;
    }

    try {
      if (pendingAvatarFile) {
        await avatarUploadMutation.mutateAsync(pendingAvatarFile);
      }
      if (hasProfileChanges) {
        await profileMutation.mutateAsync(payload);
      } else {
        onClose();
      }
    } catch {
      // Errors are captured by mutation state and shown in ErrorBanner
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setPasswordSuccess(false);

    if (newPassword.length < 8) {
      setLocalError('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
      return;
    }
    if (newPassword === currentPassword) {
      setLocalError('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน');
      return;
    }

    passwordMutation.mutate();
  };

  const rawProfileError =
    profileMutation.error || avatarUploadMutation.error || avatarDeleteMutation.error;
  const formattedProfileError =
    rawProfileError instanceof ApiError &&
    rawProfileError.status === 429 &&
    rawProfileError.nextAllowedAt
      ? new Error(
          `เปลี่ยนชื่อผู้ใช้ใหม่ได้ 1 ครั้งทุก 7 วัน (เปลี่ยนได้อีกครั้งวันที่ ${formatDateTime(
            rawProfileError.nextAllowedAt
          )})`
        )
      : rawProfileError;

  const activeError =
    localError
      ? new Error(localError)
      : tab === 'profile'
        ? formattedProfileError
        : passwordMutation.error;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-user-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-dc-border/60 bg-dc-canvas shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-dc-border bg-dc-sidebar px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar
              name={getUserDisplayName(displayUser)}
              seed={displayUser.user_id}
              avatarUrl={displayUser.avatar_url}
              cacheKey={displayUser.updated_date}
              size="sm"
            />
            <div className="min-w-0">
              <h2 id="edit-user-title" className="truncate text-sm font-bold text-dc-primary">
                แก้ไขผู้ใช้: {getUserDisplayName(user)}
              </h2>
              <p className="truncate text-[11px] text-dc-muted">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างแก้ไขผู้ใช้"
            className="cursor-pointer rounded-md p-1 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div role="tablist" className="grid grid-cols-2 border-b border-dc-border bg-dc-rail/50">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'profile'}
            onClick={() => {
              setTab('profile');
              setLocalError(null);
              passwordMutation.reset();
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
              tab === 'profile'
                ? 'border-b-2 border-dc-brand bg-dc-canvas text-dc-primary'
                : 'text-dc-muted hover:text-dc-normal'
            }`}
          >
            <UserCog className="h-3.5 w-3.5" />
            ข้อมูลทั่วไป
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'password'}
            onClick={() => {
              setTab('password');
              setLocalError(null);
              setPasswordSuccess(false);
              profileMutation.reset();
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 border-l border-dc-border py-2.5 text-xs font-semibold transition-colors ${
              tab === 'password'
                ? 'border-b-2 border-dc-brand bg-dc-canvas text-dc-primary'
                : 'text-dc-muted hover:text-dc-normal'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            เปลี่ยนรหัสผ่าน
          </button>
        </div>

        {/* Body */}
        {tab === 'profile' ? (
          <form onSubmit={handleProfileSubmit}>
            <div className="space-y-4 p-5">
              {activeError ? (
                <ErrorBanner title="อัปเดตข้อมูลไม่สำเร็จ" error={activeError} />
              ) : null}

              {isSelf ? (
                <div className="space-y-2.5 rounded-md border border-dc-border bg-dc-sidebar/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <UserAvatar
                        name={getUserDisplayName(displayUser)}
                        seed={displayUser.user_id}
                        avatarUrl={localPreviewUrl ?? displayUser.avatar_url}
                        cacheKey={localPreviewUrl ? null : effectiveCacheKey}
                        size="lg"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-dc-primary">รูปโปรไฟล์</p>
                        <p
                          title={pendingAvatarFile?.name}
                          className="truncate text-[11px] text-dc-muted"
                        >
                          {pendingAvatarFile
                            ? `เลือกไฟล์: ${pendingAvatarFile.name}`
                            : 'JPG, PNG, WEBP, GIF ≤ 5 MB'}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={handleAvatarFileChange}
                      />
                      <button
                        type="button"
                        disabled={avatarUploadMutation.isPending || avatarDeleteMutation.isPending}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[3px] bg-dc-brand px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:opacity-50"
                      >
                        <Camera className="h-3.5 w-3.5 shrink-0" />
                        {pendingAvatarFile ? 'เลือกใหม่' : 'เปลี่ยนรูป'}
                      </button>
                      {pendingAvatarFile ? (
                        <button
                          type="button"
                          disabled={avatarUploadMutation.isPending}
                          onClick={handleCancelAvatarPreview}
                          className="inline-flex cursor-pointer items-center whitespace-nowrap rounded-[3px] bg-dc-hover px-2.5 py-1.5 text-xs font-medium text-dc-normal hover:bg-dc-selected hover:text-dc-primary disabled:opacity-50"
                        >
                          ยกเลิก
                        </button>
                      ) : displayUser.avatar_url ? (
                        confirmDeleteAvatar ? (
                          <div className="inline-flex items-center gap-1 rounded-[3px] border border-dc-red/40 bg-dc-red/10 p-0.5">
                            <button
                              type="button"
                              disabled={avatarDeleteMutation.isPending}
                              onClick={() => avatarDeleteMutation.mutate()}
                              className="cursor-pointer whitespace-nowrap rounded-[2px] bg-dc-red px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-dc-red-hover disabled:opacity-50"
                            >
                              {avatarDeleteMutation.isPending ? 'กำลังลบ...' : 'ยืนยันลบ'}
                            </button>
                            <button
                              type="button"
                              disabled={avatarDeleteMutation.isPending}
                              onClick={() => setConfirmDeleteAvatar(false)}
                              aria-label="ยกเลิกการลบรูปโปรไฟล์"
                              title="ยกเลิก"
                              className="inline-flex cursor-pointer items-center rounded-[2px] p-1 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary disabled:opacity-50"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={avatarUploadMutation.isPending || avatarDeleteMutation.isPending}
                            onClick={() => setConfirmDeleteAvatar(true)}
                            aria-label="ลบรูปโปรไฟล์"
                            title="ลบรูปโปรไฟล์"
                            className="inline-flex cursor-pointer items-center rounded-[3px] p-1.5 text-dc-muted transition-colors hover:bg-dc-red/15 hover:text-dc-red disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )
                      ) : null}
                    </div>
                  </div>
                  {pendingAvatarFile ? (
                    <p className="text-[11px] font-medium text-dc-muted">
                      ตรวจสอบตัวอย่างรูปด้านบน แล้วกด <span className="text-dc-primary">บันทึกการเปลี่ยนแปลง</span> ด้านล่างเพื่อยืนยัน
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="edit-display-name"
                  className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                >
                  ชื่อที่แสดง (Name)
                </label>
                <input
                  id="edit-display-name"
                  type="text"
                  maxLength={64}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="เช่น Alice Wonder"
                  className="mt-1.5 w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-sm text-dc-primary placeholder:text-dc-faint focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-username"
                  className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                >
                  ชื่อผู้ใช้
                </label>
                <input
                  id="edit-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={64}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1.5 w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-sm text-dc-primary focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
                />
                <p className="mt-1 text-[11px] text-dc-muted">
                  {usernameCooldown.isOnCooldown && usernameCooldown.nextAllowedAt
                    ? `ติด Cooldown 7 วัน (เปลี่ยนชื่อใหม่ได้อีกครั้ง ${formatDateTime(
                        usernameCooldown.nextAllowedAt.toISOString()
                      )} • เปลี่ยนตัวพิมพ์ใหญ่-เล็กได้ทันที)`
                    : '3–64 ตัวอักษร (a-z, A-Z, 0-9, . , _) • เปลี่ยนชื่อใหม่ได้ 1 ครั้งทุก 7 วัน'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="edit-email"
                  className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                >
                  อีเมล
                </label>
                <input
                  id="edit-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-sm text-dc-primary focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-status"
                  className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                >
                  สถานะบัญชี
                </label>
                <select
                  id="edit-status"
                  disabled={isSelf}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as UserStatus)}
                  className="mt-1.5 w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-sm text-dc-primary focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30 disabled:opacity-50"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </select>
                {isSelf ? (
                  <p className="mt-1 text-[11px] text-dc-faint">
                    ไม่สามารถเปลี่ยนสถานะบัญชีที่กำลังใช้งานอยู่ได้
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 bg-dc-sidebar px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-[3px] px-4 py-2 text-xs font-medium text-dc-normal hover:underline"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={profileMutation.isPending || avatarUploadMutation.isPending}
                className="cursor-pointer rounded-[3px] bg-dc-brand px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:opacity-40"
              >
                {profileMutation.isPending || avatarUploadMutation.isPending
                  ? 'กำลังบันทึก...'
                  : 'บันทึกการเปลี่ยนแปลง'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePasswordSubmit}>
            <div className="space-y-4 p-5">
              {activeError ? (
                <ErrorBanner title="เปลี่ยนรหัสผ่านไม่สำเร็จ" error={activeError} />
              ) : null}

              {passwordSuccess ? (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-md border border-dc-green/40 bg-dc-green/10 px-3.5 py-2.5 text-xs font-medium text-dc-green"
                >
                  <Check className="h-4 w-4 shrink-0" />
                  <span>เปลี่ยนรหัสผ่านเรียบร้อยแล้ว</span>
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="current-password"
                  className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                >
                  รหัสผ่านเดิม
                </label>
                <PasswordInput
                  id="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  wrapperClassName="mt-1.5"
                  className="w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-sm text-dc-primary focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
                />
              </div>

              <div>
                <label
                  htmlFor="new-password"
                  className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                >
                  รหัสผ่านใหม่
                </label>
                <PasswordInput
                  id="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="อย่างน้อย 8 ตัวอักษร"
                  wrapperClassName="mt-1.5"
                  className="w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-sm text-dc-primary focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-new-password"
                  className="block text-[11px] font-bold uppercase tracking-wider text-dc-muted"
                >
                  ยืนยันรหัสผ่านใหม่
                </label>
                <PasswordInput
                  id="confirm-new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
                  wrapperClassName="mt-1.5"
                  className="w-full rounded-[3px] border border-dc-border-strong/50 bg-dc-input-deep px-3 py-2 text-sm text-dc-primary focus:border-dc-brand focus:outline-none focus:ring-2 focus:ring-dc-brand/30"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 bg-dc-sidebar px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-[3px] px-4 py-2 text-xs font-medium text-dc-normal hover:underline"
              >
                ปิด
              </button>
              <button
                type="submit"
                disabled={passwordMutation.isPending}
                className="cursor-pointer rounded-[3px] bg-dc-brand px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover disabled:opacity-40"
              >
                {passwordMutation.isPending ? 'กำลังบันทึก...' : 'เปลี่ยนรหัสผ่าน'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
