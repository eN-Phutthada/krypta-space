'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Download, ExternalLink, FileText, X } from 'lucide-react';
import { fetchAttachmentBlob } from '@/lib/api';
import { formatFileSize } from '@/lib/format';
import type { MessageAttachment } from '@/types/api';
import { Skeleton } from '@/components/ui';

interface AttachmentPreviewProps {
  attachment: MessageAttachment;
  token: string | null;
}

export function AttachmentPreview({ attachment, token }: AttachmentPreviewProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const isImage = attachment.mime_type.startsWith('image/');

  useEffect(() => {
    const controller = new AbortController();
    let createdUrl: string | null = null;
    setIsLoading(true);
    setError(null);

    fetchAttachmentBlob(token, attachment.attachment_id, controller.signal)
      .then((blob) => {
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'โหลดไฟล์ไม่สำเร็จ');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [attachment.attachment_id, token]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  if (isLoading) {
    return isImage ? (
      <Skeleton className="h-44 w-60 rounded-lg" />
    ) : (
      <Skeleton className="h-14 w-64 rounded-lg" />
    );
  }

  if (error || !objectUrl) {
    return (
      <div className="inline-flex max-w-xs items-center gap-2 rounded-lg border border-dc-red/40 bg-dc-red/10 px-3 py-2 text-xs text-dc-red">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <div className="min-w-0">
          <p className="truncate font-medium">{attachment.original_name}</p>
          <p className="text-[11px] opacity-85">{error || 'โหลดไฟล์ไม่สำเร็จ'}</p>
        </div>
      </div>
    );
  }

  if (isImage) {
    return (
      <>
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`ดูรูปภาพ ${attachment.original_name} ขนาดเต็ม`}
          className="group/img relative block cursor-pointer overflow-hidden rounded-lg border border-dc-border bg-dc-sidebar/70 transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dc-brand"
        >
          <img
            src={objectUrl}
            alt={attachment.original_name}
            className="max-h-72 max-w-xs object-contain sm:max-w-sm"
          />
        </button>

        {lightboxOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={attachment.original_name}
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false);
            }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          >
            <div className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 text-white">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{attachment.original_name}</p>
                <p className="text-xs text-white/70">{formatFileSize(attachment.size_bytes)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={objectUrl}
                  download={attachment.original_name}
                  className="inline-flex items-center gap-1.5 rounded-md bg-dc-brand px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-dc-brand-hover"
                >
                  <Download className="h-3.5 w-3.5" />
                  ดาวน์โหลด
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="ปิดภาพขนาดเต็ม"
                  className="cursor-pointer rounded-md bg-white/10 p-1.5 text-white transition-colors hover:bg-white/20"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <img
              src={objectUrl}
              alt={attachment.original_name}
              className="max-h-[82dvh] max-w-full rounded-lg object-contain shadow-2xl"
            />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div className="flex w-full max-w-sm items-center justify-between gap-3 rounded-lg border border-dc-border bg-dc-sidebar px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-dc-brand/15 text-dc-brand">
          <FileText className="h-5 w-5" strokeWidth={1.85} />
        </span>
        <div className="min-w-0">
          <a
            href={objectUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block truncate text-sm font-semibold text-dc-brand hover:underline"
          >
            {attachment.original_name}
          </a>
          <p className="font-mono-code text-[11px] text-dc-muted">
            {formatFileSize(attachment.size_bytes)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <a
          href={objectUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`เปิดไฟล์ ${attachment.original_name}`}
          title="เปิดในแท็บใหม่"
          className="rounded p-1.5 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary"
        >
          <ExternalLink className="h-4 w-4" />
        </a>
        <a
          href={objectUrl}
          download={attachment.original_name}
          aria-label={`ดาวน์โหลด ${attachment.original_name}`}
          title="ดาวน์โหลด"
          className="rounded p-1.5 text-dc-muted transition-colors hover:bg-dc-hover hover:text-dc-primary"
        >
          <Download className="h-4 w-4" />
        </a>
      </div>
    </div>
  );
}
