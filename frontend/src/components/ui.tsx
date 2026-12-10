'use client';

import { useEffect, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, Eye, EyeOff, Inbox, RefreshCw } from 'lucide-react';
import { ApiError, getAvatarSrc } from '@/lib/api';
import { formatErrorDetails, getAvatarColor } from '@/lib/format';
import type { UserStatus } from '@/types/api';

type AvatarSize = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const AVATAR_SIZE_CLASS: Record<AvatarSize, string> = {
  '2xs': 'h-4 w-4',
  xs: 'h-6 w-6',
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
  xl: 'h-16 w-16',
};

const ICON_SIZE_CLASS: Record<AvatarSize, string> = {
  '2xs': 'h-2.5 w-2.5',
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-6 w-6',
  xl: 'h-9 w-9',
};

const DOT_SIZE_CLASS: Record<AvatarSize, string> = {
  '2xs': 'h-1.5 w-1.5 -bottom-0.5 -right-0.5',
  xs: 'h-2 w-2 -bottom-0.5 -right-0.5',
  sm: 'h-2.5 w-2.5 -bottom-0.5 -right-0.5',
  md: 'h-3 w-3 -bottom-0.5 -right-0.5',
  lg: 'h-3.5 w-3.5 bottom-0 right-0',
  xl: 'h-4 w-4 bottom-0.5 right-0.5',
};

export function UserAvatar({
  name,
  seed,
  avatarUrl,
  cacheKey,
  size = 'sm',
  online,
  ringClassName = 'ring-dc-sidebar',
}: {
  name: string;
  seed?: string;
  avatarUrl?: string | null;
  cacheKey?: string | null;
  size?: AvatarSize;
  online?: boolean;
  ringClassName?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const src = getAvatarSrc(avatarUrl, cacheKey);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const hasImage = Boolean(src && !imgError);
  const bg = getAvatarColor(seed || name);
  return (
    <span
      aria-hidden="true"
      style={hasImage ? undefined : { backgroundColor: bg }}
      className={`relative inline-flex shrink-0 select-none items-center justify-center rounded-full text-white ${
        hasImage ? 'bg-dc-input-deep' : ''
      } ${AVATAR_SIZE_CLASS[size]}`}
    >
      {hasImage && src ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        /* Krypta original default profile mascot (encrypted shield-bot) */
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={ICON_SIZE_CLASS[size]}
      >
        <path
          d="M8.5 7.2V5.8a3.5 3.5 0 0 1 7 0v1.4"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M5 10.2C5 8.43 6.43 7 8.2 7h7.6C17.57 7 19 8.43 19 10.2v3.3c0 2.75-2.55 4.7-6.35 6.08a1.9 1.9 0 0 1-1.3 0C7.55 18.2 5 16.25 5 13.5v-3.3Zm4.5 1.15a1.35 1.35 0 1 0 0 2.7 1.35 1.35 0 0 0 0-2.7Zm5 0a1.35 1.35 0 1 0 0 2.7 1.35 1.35 0 0 0 0-2.7Z"
          fill="currentColor"
        />
      </svg>
      )}
      {online !== undefined ? (
        <span
          className={`absolute rounded-full ring-2 ${ringClassName} ${DOT_SIZE_CLASS[size]} ${
            online ? 'bg-dc-green' : 'bg-dc-faint'
          }`}
        />
      ) : null}
    </span>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-md ${className}`} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-dc-border bg-dc-sidebar/70">
      <div className="flex gap-6 border-b border-dc-border bg-dc-rail/60 px-4 py-3">
        {Array.from({ length: columns }).map((_, idx) => (
          <Skeleton key={idx} className="h-3.5 w-24" />
        ))}
      </div>
      <div className="divide-y divide-dc-border">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div key={rowIdx} className="flex items-center gap-6 px-4 py-3.5">
            {Array.from({ length: columns }).map((_, colIdx) => (
              <Skeleton
                key={colIdx}
                className={`h-4 ${colIdx === 0 ? 'w-32' : colIdx === 1 ? 'w-44' : 'w-20'}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  compact = false,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border border-dc-border bg-dc-sidebar/70 text-center ${
        compact ? 'px-5 py-8' : 'px-6 py-12'
      }`}
    >
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-dc-hover text-dc-muted">
        {icon ?? <Inbox className="h-5 w-5" strokeWidth={1.75} />}
      </div>
      <p className="text-sm font-semibold text-dc-primary">{title}</p>
      <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-dc-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  error,
  onRetry,
  title = 'เกิดข้อผิดพลาดในการโหลดข้อมูล',
  retryLabel = 'ลองใหม่',
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  retryLabel?: string;
}) {
  const message =
    error instanceof Error ? error.message : 'ไม่สามารถดำเนินการได้ในขณะนี้';
  const details = error instanceof ApiError ? formatErrorDetails(error.details) : [];

  return (
    <div
      role="alert"
      className="rounded-lg border border-dc-red/40 bg-dc-red/10 px-4 py-3 text-sm text-dc-primary"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-dc-red" strokeWidth={2} />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-dc-red">{title}</p>
            <p className="mt-0.5 break-words text-xs text-dc-normal">{message}</p>
            {details.length > 0 ? (
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-dc-normal">
                {details.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            aria-label={retryLabel}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded bg-dc-red px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-dc-red-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-red/50"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
            {retryLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: UserStatus }) {
  const styles: Record<UserStatus, { pill: string; dot: string }> = {
    ACTIVE: {
      pill: 'bg-dc-green/15 text-dc-green border-dc-green/30',
      dot: 'bg-dc-green',
    },
    INACTIVE: {
      pill: 'bg-dc-hover text-dc-muted border-dc-border',
      dot: 'bg-dc-faint',
    },
    SUSPENDED: {
      pill: 'bg-dc-yellow/15 text-dc-yellow border-dc-yellow/30',
      dot: 'bg-dc-yellow',
    },
    DELETED: {
      pill: 'bg-dc-red/15 text-dc-red border-dc-red/30',
      dot: 'bg-dc-red',
    },
  };

  return (
    <span
      className={`font-mono-code inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight ${styles[status].pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles[status].dot}`} aria-hidden="true" />
      {status}
    </span>
  );
}

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  wrapperClassName?: string;
}

export function PasswordInput({
  className = '',
  wrapperClassName = '',
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`${className} pr-10`}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
        title={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
        className="absolute inset-y-0 right-0 flex cursor-pointer items-center px-2.5 text-dc-muted transition-colors hover:text-dc-primary focus-visible:outline-none focus-visible:text-dc-primary"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" strokeWidth={2} />
        ) : (
          <Eye className="h-4 w-4" strokeWidth={2} />
        )}
      </button>
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'brand';
  isPending?: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  tone = 'danger',
  isPending = false,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isPending, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby={description ? 'confirm-modal-desc' : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPending) onCancel();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-lg border border-dc-border-strong bg-dc-sidebar shadow-2xl">
        <div className="p-5">
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                tone === 'danger'
                  ? 'bg-dc-red/15 text-dc-red'
                  : 'bg-dc-brand/15 text-dc-brand'
              }`}
            >
              <AlertTriangle className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <h3
                id="confirm-modal-title"
                className="text-sm font-bold text-dc-primary"
              >
                {title}
              </h3>
              {description ? (
                <p
                  id="confirm-modal-desc"
                  className="mt-1.5 text-xs leading-relaxed text-dc-muted"
                >
                  {description}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 bg-dc-rail/70 px-5 py-3">
          <button
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="cursor-pointer rounded-[3px] px-3.5 py-1.5 text-xs font-semibold text-dc-normal transition-colors hover:bg-dc-hover hover:text-dc-primary disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={`cursor-pointer rounded-[3px] px-4 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
              tone === 'danger'
                ? 'bg-dc-red hover:bg-dc-red-hover'
                : 'bg-dc-brand hover:bg-dc-brand-hover'
            }`}
          >
            {isPending ? 'กำลังดำเนินการ...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
