import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { v1Router } from './routes/v1/index.js';
import { apiErrorHandler, apiNotFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiter } from './middleware/security.js';

export async function createApp(): Promise<Express> {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.use(
    cors({
      origin: env.NODE_ENV === 'production' ? env.APP_URL : true,
      credentials: true,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const apiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'api-v1' });

  // Versioned REST API
  app.use('/api/v1', apiLimiter, v1Router);
  app.use('/api/v1', apiNotFoundHandler);

  if (env.NODE_ENV === 'development' && !process.env.VITEST) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(process.cwd(), 'vite.config.ts'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (env.NODE_ENV === 'production') {
    const publicDir = path.resolve(process.cwd(), 'dist/public');
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir, { index: false }));
      app.get('/{*splat}', (_req: Request, res: Response) => {
        res.sendFile(path.join(publicDir, 'index.html'));
      });
    } else {
      app.get('/{*splat}', (_req: Request, res: Response) => {
        res.status(503).json({
          success: false,
          error: {
            code: 'FRONTEND_NOT_BUILT',
            message: 'Frontend production build was not found.',
          },
        });
      });
    }
  }

  app.use(apiErrorHandler);

  return app;
}
