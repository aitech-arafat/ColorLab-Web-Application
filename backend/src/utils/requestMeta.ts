import type { Request } from 'express';

export function getRequestMeta(req: Request): { ipAddress: string; userAgent: string } {
  const forwarded = req.headers['x-forwarded-for'];
  const firstForwarded = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];
  const ipAddress = (firstForwarded || req.ip || req.socket?.remoteAddress || 'unknown').trim().slice(0, 64);
  const userAgent = String(req.headers['user-agent'] || 'unknown').slice(0, 255);
  return { ipAddress, userAgent };
}
