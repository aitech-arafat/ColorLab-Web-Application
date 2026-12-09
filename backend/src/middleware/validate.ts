import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../errors/AppError.js';

export interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          throw new AppError(
            result.error.issues.map((i) => i.message).join('; ') || 'Invalid request body.',
            400,
            'VALIDATION_ERROR',
          );
        }
        req.body = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          throw new AppError(
            result.error.issues.map((i) => i.message).join('; ') || 'Invalid query parameters.',
            400,
            'VALIDATION_ERROR',
          );
        }
      }

      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          throw new AppError(
            result.error.issues.map((i) => i.message).join('; ') || 'Invalid route parameters.',
            400,
            'VALIDATION_ERROR',
          );
        }
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
