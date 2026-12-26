const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const DIST_DIR = path.join(__dirname, 'dist');
const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  if (!isProd) {
    // Dev mode: mount Vite middlewares directly inside Express on port 3000
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'custom',
    });
    app.use('/assets/spine', express.static(path.join(__dirname, 'public/assets/spine'), { maxAge: '7d' }));
    // HMR is disabled in this preview environment; serve a WebSocket-free stub for /@vite/client
    // so CSS modules mount styles cleanly without triggering WebSocket connection errors.
    app.get('/@vite/client', (req, res) => {
      res
        .status(200)
        .set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' })
        .end(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const hashIdx = url.indexOf('#');
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  const pathOnly = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const sep = pathOnly.includes('?') ? '&' : '?';
  return pathOnly + sep + queryToInject + hash;
}
export class ErrorOverlay {}
`);
    });
    app.use(vite.middlewares);
    app.use(async (req, res, next) => {
      if (req.method !== 'GET' || path.extname(req.path)) return next();
      try {
        const rawHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
        let html = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        html = html.replace(/<script\s+type="module"\s+src="\/@vite\/client"><\/script>\s*/i, '');
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err);
        next(err);
      }
    });
  } else {
    if (!fs.existsSync(DIST_DIR)) {
      console.error('dist/ not found. Run "npm run build" first.');
      process.exit(1);
    }
    app.use('/assets', express.static(path.join(DIST_DIR, 'assets'), { maxAge: '7d', immutable: true }));
    app.use(
      express.static(DIST_DIR, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js') || filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.use((req, res) => {
      if (req.method === 'GET' && !path.extname(req.path)) {
        res.setHeader('Cache-Control', 'no-cache');
        return res.sendFile(path.join(DIST_DIR, 'index.html'));
      }
      return res.status(404).send('Not found');
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Vault 42 (${isProd ? 'production' : 'dev'}) listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start Vault 42 server:', err);
  process.exit(1);
});
