import { Router } from 'express';
import {
  createUser,
  deleteUser,
  getUserById,
  listUsers,
  updateUser,
  restoreUser,
  searchUsers,
  updateUserStatus,
  changePassword,
  uploadUserAvatar,
  getUserAvatar,
  deleteUserAvatar,
} from '../controllers/user.controller.js';
import { requireAuth, requireKryptaAdmin } from '../middlewares/auth.js';
import { uploadAvatar } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import {
  createUserBodySchema,
  deleteUserBodySchema,
  deleteUserQuerySchema,
  getUserQuerySchema,
  listUsersQuerySchema,
  updateUserBodySchema,
  userIdParamsSchema,
  restoreUserBodySchema,
  searchUsersQuerySchema,
  updateUserStatusBodySchema,
  changePasswordBodySchema,
} from '../validators/user.validator.js';

export const userRouter = Router();

userRouter.post('/',
  validate({ body: createUserBodySchema }),
  createUser
);
userRouter.get('/:id/avatar',
  validate({ params: userIdParamsSchema }),
  getUserAvatar
);

userRouter.use(requireAuth);

userRouter.get('/',
  validate({ query: listUsersQuerySchema }), listUsers
);
userRouter.get('/search',
  validate({ query: searchUsersQuerySchema }), searchUsers
);
userRouter.get('/:id',
  validate({
    params: userIdParamsSchema,
    query: getUserQuerySchema
  }), getUserById
);
userRouter.patch('/:id',
  validate({
    params: userIdParamsSchema,
    body: updateUserBodySchema
  }), updateUser
);
userRouter.delete(
  '/:id',
  requireKryptaAdmin,
  validate({ params: userIdParamsSchema, query: deleteUserQuerySchema, body: deleteUserBodySchema }),
  deleteUser
);
userRouter.patch(
  '/:id/restore',
  requireKryptaAdmin,
  validate({ params: userIdParamsSchema, body: restoreUserBodySchema }),
  restoreUser
);
userRouter.patch(
  '/:id/status',
  requireKryptaAdmin,
  validate({ params: userIdParamsSchema, body: updateUserStatusBodySchema }),
  updateUserStatus
);
userRouter.patch(
  '/:id/password',
  validate({ params: userIdParamsSchema, body: changePasswordBodySchema }),
  changePassword
);
userRouter.patch(
  '/:id/avatar',
  validate({ params: userIdParamsSchema }),
  uploadAvatar.single('avatar'),
  uploadUserAvatar
);
userRouter.delete(
  '/:id/avatar',
  validate({ params: userIdParamsSchema }),
  deleteUserAvatar
);
