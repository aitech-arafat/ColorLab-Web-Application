import type { NextFunction, Request, Response } from 'express';
import { mediaService } from './media.service.js';

function getMeta(req: Request) {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

export class MediaController {
  async servePublic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { scope, filename } = req.params;
      const file = await mediaService.resolvePublicMediaFile(
        String(Array.isArray(scope) ? scope[0] : (scope ?? '')),
        String(Array.isArray(filename) ? filename[0] : (filename ?? '')),
      );
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Content-Length', String(file.sizeBytes));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(file.fullPath);
    } catch (error) {
      next(error);
    }
  }

  async listOrphans(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const items = await mediaService.listOrphanedMedia();
      res.status(200).json({ success: true, data: { items } });
    } catch (error) {
      next(error);
    }
  }

  async cleanupOrphans(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await mediaService.cleanupOrphanedMedia(req.auth!, getMeta(req));
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}

export const mediaController = new MediaController();
