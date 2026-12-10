import { Server } from 'socket.io';
import { fromNodeHeaders } from 'better-auth/node';
import { RoomMember } from '../models/index.js';
import { STATUS_FLAG } from '../constants/status.js';
import { auth } from '../lib/auth.js';
import { roomIdParamsSchema } from '../validators/chat.validator.js';

let ioInstance = null;
const onlineSocketsByUser = new Map();

export function isUserOnline(userId) {
  const sockets = onlineSocketsByUser.get(userId);
  return Boolean(sockets && sockets.size > 0);
}

export function getOnlineUserIds() {
  return [...onlineSocketsByUser.keys()];
}

function extractToken(socket) {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, '').trim();
  }

  const header = socket.handshake.headers?.authorization;
  if (typeof header === 'string') {
    const [scheme, token] = header.split(' ');
    if (scheme === 'Bearer' && token) {
      return token.trim();
    }
  }

  return null;
}

export function getIO() {
  return ioInstance;
}

export function emitToRoom(roomId, event, payload) {
  if (ioInstance) {
    ioInstance.to(`room:${roomId}`).emit(event, payload);
  }
}

export function emitToUser(userId, event, payload) {
  if (ioInstance) {
    ioInstance.to(`user:${userId}`).emit(event, payload);
  }
}

export function leaveRoomForUser(userId, roomId) {
  if (ioInstance) {
    ioInstance.in(`user:${userId}`).socketsLeave(`room:${roomId}`);
  }
}

export function joinRoomForUser(userId, roomId) {
  if (ioInstance) {
    ioInstance.in(`user:${userId}`).socketsJoin(`room:${roomId}`);
  }
}

export function closeRoomSockets(roomId) {
  if (ioInstance) {
    ioInstance.in(`room:${roomId}`).socketsLeave(`room:${roomId}`);
  }
}

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  // Authenticate every socket connection via better-auth session
  io.use(async (socket, next) => {
    try {
      const token = extractToken(socket);
      const headers = { ...socket.handshake.headers };
      if (token && !headers.authorization) {
        headers.authorization = `Bearer ${token}`;
      }

      const session = await auth.api.getSession({
        headers: fromNodeHeaders(headers),
      });

      if (
        !session ||
        session.user.visible_flags === false ||
        (session.user.status ?? STATUS_FLAG.ACTIVE) !== STATUS_FLAG.ACTIVE
      ) {
        return next(new Error('Unauthorized: invalid or inactive session'));
      }

      socket.data.userId = session.user.id;
      return next();
    } catch {
      return next(new Error('Unauthorized: invalid or expired session'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);

    // Track online presence across multiple tabs/sockets
    let userSockets = onlineSocketsByUser.get(userId);
    if (!userSockets) {
      userSockets = new Set();
      onlineSocketsByUser.set(userId, userSockets);
    }
    const wasOffline = userSockets.size === 0;
    userSockets.add(socket.id);

    socket.emit('presence:sync', { online_user_ids: getOnlineUserIds() });
    if (wasOffline) {
      socket.broadcast.emit('presence:update', { user_id: userId, online: true });
    }

    // Auto-join all rooms this user belongs to
    try {
      const memberships = await RoomMember.findAll({
        attributes: ['room_id'],
        where: { user_id: userId, visible_flags: true },
      });
      for (const m of memberships) {
        socket.join(`room:${m.room_id}`);
      }
    } catch (error) {
      console.error('Socket auto-join rooms error:', error);
    }

    socket.on('room:join', async ({ roomId } = {}, ack) => {
      try {
        const { roomId: validRoomId } = roomIdParamsSchema.parse({ roomId });
        const member = await RoomMember.findOne({
          where: { room_id: validRoomId, user_id: userId, visible_flags: true },
        });
        if (!member) {
          return ack?.({ ok: false, error: 'You are not a member of this room' });
        }

        await socket.join(`room:${validRoomId}`);
        return ack?.({ ok: true, roomId: validRoomId });
      } catch (error) {
        return ack?.({ ok: false, error: error?.message || 'Invalid roomId' });
      }
    });

    socket.on('room:leave', async ({ roomId } = {}, ack) => {
      try {
        const { roomId: validRoomId } = roomIdParamsSchema.parse({ roomId });
        await socket.leave(`room:${validRoomId}`);
        return ack?.({ ok: true, roomId: validRoomId });
      } catch (error) {
        return ack?.({ ok: false, error: error?.message || 'Invalid roomId' });
      }
    });

    socket.on('typing:start', ({ roomId } = {}) => {
      if (typeof roomId === 'string') {
        socket.to(`room:${roomId}`).emit('typing:update', { roomId, userId, isTyping: true });
      }
    });

    socket.on('typing:stop', ({ roomId } = {}) => {
      if (typeof roomId === 'string') {
        socket.to(`room:${roomId}`).emit('typing:update', { roomId, userId, isTyping: false });
      }
    });

    socket.on('disconnect', () => {
      const sockets = onlineSocketsByUser.get(userId);
      if (!sockets) return;
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineSocketsByUser.delete(userId);
        io.emit('presence:update', { user_id: userId, online: false });
      }
    });
  });

  ioInstance = io;
  return io;
}
