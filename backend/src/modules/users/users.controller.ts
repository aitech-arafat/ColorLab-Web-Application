import type { NextFunction, Request, Response } from 'express';
import { usersService } from './users.service.js';

function getMeta(req: Request) {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

export class UsersController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await usersService.listUsers({
        q: String(req.query.q || ''),
        role: String(req.query.role || ''),
        status: String(req.query.status || ''),
        page: Number(req.query.page || 1),
        limit: Number(req.query.limit || 20),
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await usersService.createStaff(req.auth!, req.body, getMeta(req));
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await usersService.getUser(Number(req.params.id));
      res.status(200).json({ success: true, data: { user } });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await usersService.updateUser(
        req.auth!,
        Number(req.params.id),
        req.body,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { user } });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await usersService.updateStatus(
        req.auth!,
        Number(req.params.id),
        req.body,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { user } });
    } catch (error) {
      next(error);
    }
  }

  async assignRoles(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await usersService.assignRoles(
        req.auth!,
        Number(req.params.id),
        req.body.roles,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { user } });
    } catch (error) {
      next(error);
    }
  }

  async revokeSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await usersService.revokeUserSessions(
        req.auth!,
        Number(req.params.id),
        getMeta(req),
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async activity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await usersService.getUserActivity(Number(req.params.id));
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async loginHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const history = await usersService.getUserLoginHistory(Number(req.params.id));
      res.status(200).json({ success: true, data: { history } });
    } catch (error) {
      next(error);
    }
  }

  async auditLogs(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const logs = await usersService.listAuditLogs();
      res.status(200).json({ success: true, data: { logs } });
    } catch (error) {
      next(error);
    }
  }
}

export const usersController = new UsersController();
