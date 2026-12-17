import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import type { ViteDevServer } from 'vite';
import { createApiApp } from './api/index.ts';
import {
  configureZeroTimeoutUndici,
  createRenderCorsMiddleware,
} from './api/_lib/renderRuntime.ts';
import { sampleResourceTelemetry } from './api/_lib/resourceGuard.ts';

async function startServer() {
  // Disable Node undici headersTimeout & bodyTimeout so long-running upstream AI
  // calls (>5 min reasoning on NVIDIA NIM, OrcaRouter, or Gemini) never abort.
  configureZeroTimeoutUndici();

  const isRenderAiOnly = process.env.RENDER_AI_ONLY === 'true';
  const corsMiddleware = process.env.ALLOWED_ORIGINS
    ? createRenderCorsMiddleware(process.env.ALLOWED_ORIGINS)
    : undefined;

  const healthHandler = (_req: Request, res: Response) => {
    if (isRenderAiOnly) {
      const telemetry = sampleResourceTelemetry();
      res.status(200).json({
        ok: true,
        mode: 'render-ai-only',
        uptimeSec: Math.floor(process.uptime()),
        telemetry: {
          rssMb: telemetry.rssMb,
          rssLimitMb: telemetry.rssLimitMb,
          rssPercent: telemetry.rssPercent,
          heapUsedMb: telemetry.heapUsedMb,
          eventLoopLagMs: telemetry.eventLoopLagMs,
          state: telemetry.state,
          activeAiStreams: telemetry.activeAiStreams,
          maxAiStreams: telemetry.maxAiStreams,
          activeCrawls: telemetry.activeCrawls,
          maxCrawls: telemetry.maxCrawls,
        },
      });
      return;
    }
    res.status(200).json({ ok: true });
  };

  const app = createApiApp({
    aiOnly: isRenderAiOnly,
    corsMiddleware,
    healthHandler,
  });
  app.disable('x-powered-by');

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
  // Universal Zero-Timeout Runtime: disable Node HTTP timeouts for long-thinking streams
  httpServer.requestTimeout = 0;
  httpServer.timeout = 0;
  httpServer.headersTimeout = 0;
  httpServer.keepAliveTimeout = 0;
}

void startServer();
