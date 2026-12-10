import type { ChatMessage, MessageAttachment } from '@/types/api';

export type SocketState = 'connecting' | 'connected' | 'disconnected';

export type RoomFilter = 'ALL' | 'DIRECT' | 'GROUP';

export interface PendingAttachment {
  localId: string;
  file: File;
  previewUrl?: string;
  attachment?: MessageAttachment;
  status: 'uploading' | 'ready' | 'error';
  error?: string;
}

export interface RoomNotice {
  id: string;
  text: string;
  createdAt: string;
}

export type TimelineItem =
  | {
      kind: 'message';
      timestamp: number;
      msg: ChatMessage;
    }
  | {
      kind: 'notice';
      timestamp: number;
      notice: RoomNotice;
    };

