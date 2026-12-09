import type { NextFunction, Request, Response } from 'express';
import { rolesService } from './roles.service.js';

function getMeta(req: Request) {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

export class RolesController {
  async listRoles(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const roles = await rolesService.listRoles();
      res.status(200).json({ success: true, data: { roles } });
    } catch (error) {
      next(error);
    }
  }

  async getRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const role = await rolesService.getRoleById(Number(req.params.id));
      res.status(200).json({ success: true, data: { role } });
    } catch (error) {
      next(error);
    }
  }

  async listPermissions(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const permissions = await rolesService.listPermissions();
      res.status(200).json({ success: true, data: { permissions } });
    } catch (error) {
      next(error);
    }
  }

  async updateRolePermissions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const role = await rolesService.updateRolePermissions(
        req.auth!,
        Number(req.params.id),
        req.body.permissionKeys,
        getMeta(req),
      );
      res.status(200).json({ success: true, data: { role } });
    } catch (error) {
      next(error);
    }
  }
}

export const rolesController = new RolesController();
