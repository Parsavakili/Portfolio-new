import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import type { ViteDevServer } from 'vite';
import { createApiApp } from './api/index.ts';
import {
  configureZeroTimeoutUndici,
  createRenderCorsMiddleware,
} from './api/_lib/renderRuntime.ts';

async function startServer() {
  // Disable Node undici headersTimeout & bodyTimeout so long-running upstream AI
  // calls (>5 min reasoning on NVIDIA NIM, OrcaRouter, or Gemini) never abort.
  configureZeroTimeoutUndici();

  const isRenderAiOnly = process.env.RENDER_AI_ONLY === 'true';
  const corsMiddleware = process.env.ALLOWED_ORIGINS
    ? createRenderCorsMiddleware(process.env.ALLOWED_ORIGINS)
    : undefined;

  const apiApp = createApiApp({
    aiOnly: isRenderAiOnly,
    corsMiddleware,
  });
  const app = express();
  app.disable('x-powered-by');
  app.set('aiOnly', isRenderAiOnly);

  // Disable per-socket timeouts ONLY for long-lived AI streaming, SSE, and crawl routes
  app.use((req, res, next) => {
    const pathname = (req.path || req.originalUrl || '').split('?')[0] || '';
    const isLongStreamPath =
      pathname !== '/api/chat/jobs' &&
      !pathname.startsWith('/api/chat/jobs/') &&
      (pathname === '/api/chat' ||
        pathname.startsWith('/api/chat/') ||
        pathname === '/api/ai' ||
        pathname.startsWith('/api/ai/') ||
        pathname === '/api/llm/chat' ||
        pathname.startsWith('/api/llm/') ||
        pathname === '/api/scraper/crawl' ||
        pathname.startsWith('/api/scraper/') ||
        pathname === '/api/shop/live' ||
        pathname.startsWith('/api/shop/live/'));
    const acceptsSse = String(req.headers.accept || '')
      .toLowerCase()
      .includes('text/event-stream');
    if (isLongStreamPath || acceptsSse) {
      req.setTimeout(0);
      res.setTimeout(0);
    }
    next();
  });

  app.use(apiApp);

  if (isRenderAiOnly) {
    // Lean Render AI-only backend: never load Vite or serve dist/ frontend assets.
    app.use((_req: Request, res: Response) => {
      res.status(404).json({
        ok: false,
        error: 'Route not enabled on AI-only backend.',
      });
    });
  } else {
    // Frontend serving: Vite Dev Middleware in Dev, built dist/ in Production
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndex = path.resolve(distDir, 'index.html');
    const useProdStatic =
      process.env.NODE_ENV === 'production' ||
      (process.env.VITE_DEV_SERVER !== '1' && fs.existsSync(distIndex));

    if (useProdStatic) {
      app.use(
        '/assets',
        express.static(path.join(distDir, 'assets'), {
          maxAge: '1y',
          immutable: true,
        })
      );
      app.use(
        '/fonts',
        express.static(path.join(distDir, 'fonts'), {
          maxAge: '1y',
          immutable: true,
        })
      );
      app.use(
        express.static(distDir, {
          maxAge: '1h',
        })
      );
      app.get(/^\/(?!api(?:\/|$)).*/, (_req: Request, res: Response) => {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        res.sendFile(distIndex);
      });
    } else {
      let viteServer: ViteDevServer | null = null;
      const viteReady: Promise<ViteDevServer> = (async () => {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
          server: { middlewareMode: true, hmr: false, ws: false },
          appType: 'spa',
          plugins: [
            {
              name: 'disable-vite-client-ws',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client')) {
                  return {
                    code: code.replace(
                      'transport.connect(createHMRHandler(handleMessage));',
                      '/* HMR WebSocket disabled in middleware mode */'
                    ),
                    map: null,
                  };
                }
                return undefined;
              },
            },
          ],
        });
        viteServer = vite;
        return vite;
      })();

      viteReady.catch((err) => {
        console.error('Failed to initialize Vite dev middleware:', err);
      });

      app.use((req, res, next) => {
        if (viteServer) {
          viteServer.middlewares(req, res, next);
          return;
        }
        viteReady
          .then((vite) => vite.middlewares(req, res, next))
          .catch((err) => next(err));
      });
    }
  }

  const host = process.env.HOST || '0.0.0.0';
  const port = Number(process.env.PORT || (isRenderAiOnly ? 10000 : 3000));
  const httpServer = app.listen(port, host, () => {
    console.log(
      `Server listening on http://${host}:${port}${isRenderAiOnly ? ' (render-ai-only)' : ''}`
    );
  });
  // Safe global HTTP timeouts with Slowloris/idle protection; streaming routes opt out above
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 120_000;
  httpServer.timeout = 120_000;
}

void startServer();
