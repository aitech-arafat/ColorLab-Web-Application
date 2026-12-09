import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { authRouter } from '../../modules/auth/auth.routes.js';
import { usersRouter } from '../../modules/users/users.routes.js';
import { permissionsRouter, rolesRouter } from '../../modules/roles/roles.routes.js';
import { publicRouter } from '../../modules/public/public.routes.js';

export const v1Router = Router();

v1Router.use('/', healthRouter);
v1Router.use('/public', publicRouter);
v1Router.use('/auth', authRouter);
v1Router.use('/users', usersRouter);
v1Router.use('/roles', rolesRouter);
v1Router.use('/permissions', permissionsRouter);

