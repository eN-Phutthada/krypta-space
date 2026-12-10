import { Router } from 'express';
import {
  createChannel,
  createInvite,
  createServer,
  deleteChannel,
  deleteServer,
  getInvitePreview,
  getServerDetail,
  joinByInvite,
  kickServerMember,
  leaveServer,
  listInvites,
  listMyServers,
  revokeInvite,
  updateChannel,
  updateServer,
  updateServerMemberRole,
} from '../controllers/server.controller.js';
import { requireAuth } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createChannelBodySchema,
  createInviteBodySchema,
  createServerBodySchema,
  inviteCodeParamsSchema,
  serverChannelParamsSchema,
  serverIdParamsSchema,
  serverInviteParamsSchema,
  serverMemberParamsSchema,
  updateChannelBodySchema,
  updateServerBodySchema,
  updateServerMemberRoleBodySchema,
} from '../validators/server.validator.js';

export const serverRouter = Router();

serverRouter.use(requireAuth);

// Invite routes placed before /:serverId
serverRouter.get('/invites/:code', validate({ params: inviteCodeParamsSchema }), getInvitePreview);
serverRouter.post('/invites/:code/join', validate({ params: inviteCodeParamsSchema }), joinByInvite);

// Server CRUD
serverRouter.post('/', validate({ body: createServerBodySchema }), createServer);
serverRouter.get('/', listMyServers);
serverRouter.get('/:serverId', validate({ params: serverIdParamsSchema }), getServerDetail);
serverRouter.patch(
  '/:serverId',
  validate({ params: serverIdParamsSchema, body: updateServerBodySchema }),
  updateServer
);
serverRouter.delete('/:serverId', validate({ params: serverIdParamsSchema }), deleteServer);

// Channels inside a Server
serverRouter.post(
  '/:serverId/channels',
  validate({ params: serverIdParamsSchema, body: createChannelBodySchema }),
  createChannel
);
serverRouter.patch(
  '/:serverId/channels/:roomId',
  validate({ params: serverChannelParamsSchema, body: updateChannelBodySchema }),
  updateChannel
);
serverRouter.delete(
  '/:serverId/channels/:roomId',
  validate({ params: serverChannelParamsSchema }),
  deleteChannel
);

// Invites inside a Server
serverRouter.post(
  '/:serverId/invites',
  validate({ params: serverIdParamsSchema, body: createInviteBodySchema }),
  createInvite
);
serverRouter.get('/:serverId/invites', validate({ params: serverIdParamsSchema }), listInvites);
serverRouter.delete(
  '/:serverId/invites/:inviteId',
  validate({ params: serverInviteParamsSchema }),
  revokeInvite
);

// Server Members (place /members/me before /members/:userId)
serverRouter.delete('/:serverId/members/me', validate({ params: serverIdParamsSchema }), leaveServer);
serverRouter.delete(
  '/:serverId/members/:userId',
  validate({ params: serverMemberParamsSchema }),
  kickServerMember
);
serverRouter.patch(
  '/:serverId/members/:userId/role',
  validate({ params: serverMemberParamsSchema, body: updateServerMemberRoleBodySchema }),
  updateServerMemberRole
);
