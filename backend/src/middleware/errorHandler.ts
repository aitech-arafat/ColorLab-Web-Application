import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../errors/AppError.js';

export function apiNotFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

function redactErrorMessage(message: string): string {
  return message
    .replace(/(password|secret|token|authorization|api[_-]?key)\s*[:=]\s*['"]?[^\s'",}]+/gi, '$1=[REDACTED]')
    .slice(0, 400);
}

export function apiErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    'body' in err &&
    (err as SyntaxError & { status?: number }).status === 400
  ) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request payload.',
      },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const isSizeError = err.code === 'LIMIT_FILE_SIZE';
    res.status(isSizeError ? 413 : 422).json({
      success: false,
      error: {
        code: err.code || 'UPLOAD_ERROR',
        message: isSizeError
          ? 'Uploaded file exceeds the maximum permitted size.'
          : err.code === 'LIMIT_FILE_COUNT'
            ? 'Too many files selected in a single upload batch.'
            : err.message || 'File upload failed.',
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.length > 0 ? `${firstIssue.path.join('.')}: ` : ''}${firstIssue.message}`
      : 'Invalid request payload.';
    res.status(422).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message,
        details: err.issues,
      },
    });
    return;
  }

  const rawMsg = err instanceof Error ? err.message : 'Unknown error';
  console.error('[API Error]', {
    method: req.method,
    path: req.path,
    code: 'INTERNAL_SERVER_ERROR',
    message: redactErrorMessage(rawMsg),
  });

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred.',
    },
  });
}
