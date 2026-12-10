'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FileText,
  Loader2,
  Lock,
  PlusCircle,
  Reply,
  SendHorizontal,
  X,
} from 'lucide-react';
import { formatFileSize } from '@/lib/format';
import type { ChatMessage } from '@/types/api';
import { ErrorBanner } from '@/components/ui';
import type { PendingAttachment } from './types';

interface MessageComposerProps {
  value: string;
  roomName?: string;
  isGroup?: boolean;
  typingLabels: string[];
  replyingTo: ChatMessage | null;
  replyingToSenderName?: string;
  pendingAttachments: PendingAttachment[];
  error: unknown;
  isSending: boolean;
  disabled?: boolean;
  disabledPlaceholder?: string;
  onChange: (value: string) => void;
  onCancelReply: () => void;
  onFilesSelected: (files: FileList | File[]) => void;
  onRemoveAttachment: (localId: string) => void;
  onSend: () => void;
}

const MAX_TEXTAREA_HEIGHT = 132;
const ACCEPTED_FILE_TYPES = 'image/jpeg,image/png,image/webp,image/gif,application/pdf';

export function MessageComposer({
  value,
  roomName,
  isGroup = true,
  typingLabels,
  replyingTo,
  replyingToSenderName,
  pendingAttachments,
  error,
  isSending,
  disabled = false,
  disabledPlaceholder,
  onChange,
  onCancelReply,
  onFilesSelected,
  onRemoveAttachment,
  onSend,
}: MessageComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const hasUploading = pendingAttachments.some((a) => a.status === 'uploading');
  const hasReadyAttachments = pendingAttachments.some((a) => a.status === 'ready');
  const canSend =
    (value.trim().length > 0 || hasReadyAttachments) &&
    !hasUploading &&
    !isSending &&
    !disabled;

  useEffect(() => {
    if (replyingTo) {
      textareaRef.current?.focus();
    }
  }, [replyingTo]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > MAX_TEXTAREA_HEIGHT ? 'auto' : 'hidden';
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape' && replyingTo) {
      e.preventDefault();
      onCancelReply();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
      onFilesSelected(files);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canSend) {
      onSend();
    }
  };

  const typingPrefix =
    typingLabels.length > 0
      ? typingLabels.length <= 2
        ? typingLabels.join(', ')
        : `${typingLabels.slice(0, 2).join(', ')} และอีก ${typingLabels.length - 2} คน`
      : '';

  const placeholder = disabled
    ? disabledPlaceholder || 'คุณไม่มีสิทธิ์ส่งข้อความในช่องนี้'
    : roomName
      ? isGroup
        ? `ส่งข้อความไปยัง #${roomName}`
        : `ส่งข้อความถึง @${roomName}`
      : 'พิมพ์ข้อความ...';

  const hasTopTray = Boolean(replyingTo) || pendingAttachments.length > 0;
  const replyPreviewText = replyingTo
    ? replyingTo.content
      ? replyingTo.content
      : replyingTo.attachments && replyingTo.attachments.length > 0
        ? `[ไฟล์แนบ ${replyingTo.attachments.length} ไฟล์]`
        : 'ข้อความนี้ถูกลบแล้ว'
    : '';

  return (
    <div
      className="shrink-0 bg-dc-canvas px-4 pb-4 pt-1 sm:px-5"
      onDragOver={(e) => {
        if (e.dataTransfer?.types.includes('Files')) {
          e.preventDefault();
          setIsDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (disabled) return;
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
          onFilesSelected(files);
        }
      }}
    >
      {error ? (
        <div className="mb-2">
          <ErrorBanner title="ดำเนินการไม่สำเร็จ" error={error} />
        </div>
      ) : null}

      <div
        className={`rounded-lg transition-shadow ${
          isDragging ? 'ring-2 ring-dc-brand' : ''
        }`}
      >
        {replyingTo ? (
          <div
            role="region"
            aria-label="กำลังตอบกลับข้อความ"
            className="flex items-center justify-between gap-2 rounded-t-lg border-b border-dc-border-strong/50 bg-dc-sidebar px-3.5 py-2 text-xs"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Reply className="h-3.5 w-3.5 shrink-0 text-dc-brand" strokeWidth={2} />
              <span className="shrink-0 text-dc-muted">
                กำลังตอบกลับ{' '}
                <strong className="font-semibold text-dc-primary">
                  @{replyingToSenderName ?? 'ผู้ใช้'}
                </strong>
              </span>
              <span className="truncate text-dc-faint">{replyPreviewText}</span>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              aria-label="ยกเลิกการตอบกลับ"
              title="ยกเลิกการตอบกลับ (Esc)"
              className="shrink-0 cursor-pointer rounded p-0.5 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {pendingAttachments.length > 0 ? (
          <div
            aria-label="ไฟล์แนบที่รอส่ง"
            className={`flex flex-wrap gap-2.5 border-b border-dc-border-strong/50 bg-dc-sidebar px-3.5 py-2.5 ${
              replyingTo ? '' : 'rounded-t-lg'
            }`}
          >
            {pendingAttachments.map((item) => {
              const isImage = item.file.type.startsWith('image/');
              return (
                <div
                  key={item.localId}
                  className={`group relative flex items-center gap-2 rounded-md border p-1.5 ${
                    item.status === 'error'
                      ? 'border-dc-red/60 bg-dc-red/10'
                      : 'border-dc-border bg-dc-canvas'
                  }`}
                >
                  {isImage && item.previewUrl ? (
                    <div className="relative h-16 w-16 overflow-hidden rounded bg-dc-input-deep">
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className={`h-full w-full object-cover ${
                          item.status === 'uploading' ? 'opacity-50' : ''
                        }`}
                      />
                      {item.status === 'uploading' ? (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                          <Loader2 className="h-4 w-4 animate-spin text-white" />
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex max-w-[180px] items-center gap-2 px-1.5 py-1">
                      {item.status === 'uploading' ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-dc-brand" />
                      ) : item.status === 'error' ? (
                        <AlertCircle className="h-4 w-4 shrink-0 text-dc-red" />
                      ) : (
                        <FileText className="h-4 w-4 shrink-0 text-dc-brand" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-dc-primary">
                          {item.file.name}
                        </p>
                        <p className="font-mono-code text-[10px] text-dc-muted">
                          {item.status === 'error'
                            ? item.error || 'อัปโหลดไม่สำเร็จ'
                            : formatFileSize(item.file.size)}
                        </p>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(item.localId)}
                    aria-label={`ลบไฟล์ ${item.file.name}`}
                    title="นำไฟล์ออก"
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-dc-floating text-dc-muted shadow ring-1 ring-dc-border-strong transition-colors hover:bg-dc-red hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}

        <form
          onSubmit={handleSubmit}
          className={`flex items-end gap-2 bg-dc-input px-3 py-2 focus-within:ring-2 focus-within:ring-dc-brand/40 ${
            hasTopTray ? 'rounded-b-lg' : 'rounded-lg'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_FILE_TYPES}
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onFilesSelected(e.target.files);
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={disabled || pendingAttachments.length >= 5}
            onClick={() => fileInputRef.current?.click()}
            aria-label="แนบไฟล์หรือรูปภาพ"
            title={
              pendingAttachments.length >= 5
                ? 'แนบได้สูงสุด 5 ไฟล์ต่อข้อความ'
                : 'แนบไฟล์ (รูปภาพ / PDF สูงสุด 10 MB)'
            }
            className="mb-0.5 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
          >
            <PlusCircle className="h-5 w-5" strokeWidth={2} />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={5000}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholder}
            aria-label="พิมพ์ข้อความสนทนา"
            className="chat-scroll max-h-[132px] min-h-[26px] flex-1 resize-none bg-transparent py-1 text-[15px] leading-snug text-dc-primary placeholder:text-dc-faint focus:outline-none disabled:opacity-50"
          />

          <span
            title="เข้ารหัสด้วย PostgreSQL pgp_sym_encrypt"
            className="mb-1.5 hidden shrink-0 text-dc-faint sm:inline-flex"
          >
            <Lock className="h-3.5 w-3.5" strokeWidth={2} />
          </span>

          <button
            type="submit"
            disabled={!canSend}
            aria-label="ส่งข้อความ"
            title="ส่งข้อความ (Enter)"
            className="mb-0.5 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-dc-brand text-white transition-colors hover:bg-dc-brand-hover disabled:cursor-not-allowed disabled:bg-transparent disabled:text-dc-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
          >
            <SendHorizontal className="h-4 w-4" strokeWidth={2} />
          </button>
        </form>
      </div>

      {/* Fixed-height Typing Indicator & Shortcut Hint Strip */}
      <div
        aria-live="polite"
        className="mt-1 flex h-5 items-center justify-between gap-2 px-1 text-[11px] text-dc-muted"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {typingPrefix ? (
            <>
              <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                <span className="dc-typing-dot h-1.5 w-1.5 rounded-full bg-dc-primary" />
                <span className="dc-typing-dot h-1.5 w-1.5 rounded-full bg-dc-primary" />
                <span className="dc-typing-dot h-1.5 w-1.5 rounded-full bg-dc-primary" />
              </span>
              <span className="truncate">
                <strong className="font-semibold text-dc-primary">{typingPrefix}</strong>{' '}
                กำลังพิมพ์...
              </span>
            </>
          ) : null}
        </div>
        <span className="hidden shrink-0 text-[10px] text-dc-faint sm:inline">
          Enter ส่ง · Shift+Enter ขึ้นบรรทัดใหม่ · ลากวางหรือวางรูปเพื่อแนบไฟล์
        </span>
      </div>
    </div>
  );
}
