// Shared headless Chromium + static server helpers for the Lumen verify gate.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(__dirname, '..');
export const gameDir = path.join(root, 'game');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png',
  '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml',
};

export function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(gameDir, rel);
      if (!full.startsWith(gameDir) && !full.startsWith(path.join(root, 'audio'))) { res.writeHead(403); res.end('forbidden'); return; }
      fs.readFile(full, (err, data) => {
        if (err) { res.writeHead(404); res.end('not found: ' + rel); return; }
        res.writeHead(200, { 'content-type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}/` }));
  });
}

export const chromePath = process.env.CHROME_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : '/usr/bin/google-chrome');

// protocolTimeout bounds one page.evaluate; big levels (the village solver's reachability sweep) need longer:
// pass { protocolTimeout } or set LUMEN_PROTOCOL_TIMEOUT (ms). Default 15 min.
export function launch(tag = 'verify', opts = {}) {
  return puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    protocolTimeout: opts.protocolTimeout ?? (Number(process.env.LUMEN_PROTOCOL_TIMEOUT) || 900000),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage',
      '--disable-crash-reporter', `--user-data-dir=${opts.userDataDir ?? `/tmp/ch-prof-${tag}-${process.pid}`}`, ...(opts.extraArgs || [])],
  });
}
