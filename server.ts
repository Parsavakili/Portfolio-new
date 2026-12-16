import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import type { ViteDevServer } from 'vite';
import { createApiApp } from './api/index.ts';

async function startServer() {
  const app = createApiApp();
  app.disable('x-powered-by');

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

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

  const port = Number(process.env.PORT) || 3000;
  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
  // Universal Zero-Timeout Runtime: disable Node HTTP timeouts for long-thinking streams
  httpServer.requestTimeout = 0;
  httpServer.timeout = 0;
  httpServer.headersTimeout = 0;
  httpServer.keepAliveTimeout = 0;
}

void startServer();
