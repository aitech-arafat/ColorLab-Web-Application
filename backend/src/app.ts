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
import { seoRootRouter } from './modules/seo/seo.routes.js';
import { injectSeoIntoHtmlTemplate, seoRedirectMiddleware } from './modules/seo/seo.ssr.js';
import { seoService } from './modules/seo/seo.service.js';

export async function createApp(): Promise<Express> {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy:
        env.NODE_ENV === 'production'
          ? {
              directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
                fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
                imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
                frameAncestors: ["'none'"],
              },
            }
          : false,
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
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const apiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'api-v1' });

  // Versioned REST API
  app.use('/api/v1', apiLimiter, v1Router);
  app.use('/api/v1', apiNotFoundHandler);

  // Technical SEO files (/robots.txt, /sitemap.xml, /sitemap-*.xml)
  app.use('/', seoRootRouter);

  // Safe persistent 301/302 internal redirect middleware
  app.use(seoRedirectMiddleware);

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
      const indexHtmlPath = path.join(publicDir, 'index.html');
      const cachedTemplate = fs.existsSync(indexHtmlPath)
        ? fs.readFileSync(indexHtmlPath, 'utf8')
        : '';
      app.use(express.static(publicDir, { index: false }));
      app.get('/{*splat}', async (req: Request, res: Response) => {
        try {
          const template = cachedTemplate || fs.readFileSync(indexHtmlPath, 'utf8');
          const qsIndex = req.originalUrl.indexOf('?');
          const queryString = qsIndex >= 0 ? req.originalUrl.slice(qsIndex + 1) : '';
          const seo = await seoService.resolvePublicPageSeo(req.path, queryString);
          if (seo.notFound) {
            seoService
              .recordPublic404(req.path, req.get('referer') || null)
              .catch(() => undefined);
          }
          const html = injectSeoIntoHtmlTemplate(template, seo);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader(
            'Cache-Control',
            seo.isPrivate || seo.robotsIndex === 'noindex' || seo.httpStatus >= 400
              ? 'private, no-store'
              : 'public, max-age=60',
          );
          if (seo.httpStatus === 503) {
            res.setHeader('Retry-After', '120');
          }
          res.status(seo.httpStatus).send(html);
        } catch {
          res.sendFile(indexHtmlPath);
        }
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
