// Zero-dependency live-reload dev server + esbuild watcher for Lumen (TypeScript + Babylon.js).
import { buildInfo, buildDefines } from './build-info.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const gameDir = path.join(root, 'game');
const audioDir = path.join(root, 'audio');
const port = Number(process.env.PORT) || 8765;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
};

const RELOAD_SNIPPET = `
<script>
(() => {
  const es = new EventSource('/__reload');
  es.onmessage = () => location.reload();
})();
</script>
`;

const clients = new Set();
let reloadTimer = null;
function notifyReload(reason) {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    for (const res of clients) {
      try { res.write(`data: ${reason}\n\n`); } catch {}
    }
    if (clients.size > 0) {
      console.log(`[dev] Reloaded ${clients.size} browser tab(s) (${reason})`);
    }
  }, 80);
}

// 1. Start esbuild watch mode (src/main.ts -> game/main.js)
const ctx = await esbuild.context({
  define: buildDefines(buildInfo({ channel: 'preview' })),
  entryPoints: [path.join(root, 'src/main.ts')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  outfile: path.join(gameDir, 'main.js'),
  sourcemap: true,
  treeShaking: true,
  plugins: [
    {
      name: 'lumen-live-reload',
      setup(build) {
        build.onEnd((res) => {
          if (res.errors.length === 0) {
            console.log(`[dev] Built game/main.js at ${new Date().toLocaleTimeString()}`);
            notifyReload('esbuild');
          } else {
            console.error(`[dev] Build failed (${res.errors.length} error(s))`);
          }
        });
      },
    },
  ],
});
await ctx.watch();

// Also watch game/ assets/HTML/CSS/main.js so external `npm run build` or CSS edits trigger reload too
for (const f of ['main.js', 'index.html', 'style.css', 'mobile.css']) {
  const full = path.join(gameDir, f);
  if (fs.existsSync(full)) {
    fs.watch(full, () => notifyReload(f));
  }
}

// 2. Start HTTP server with Cache-Control: no-store + SSE /__reload
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (urlPath === '/__reload') {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    });
    res.write(':\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.resolve(gameDir, rel);
  let realFull = full;
  try {
    realFull = fs.realpathSync(full);
  } catch {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  if (!realFull.startsWith(gameDir) && !realFull.startsWith(audioDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(realFull).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';

  if (rel === 'index.html') {
    fs.readFile(realFull, 'utf8', (err, html) => {
      if (err) {
        res.writeHead(500);
        res.end('Error reading index.html');
        return;
      }
      const injected = html.includes('</body>')
        ? html.replace('</body>', `${RELOAD_SNIPPET}</body>`)
        : html + RELOAD_SNIPPET;
      res.writeHead(200, {
        'content-type': mime,
        'cache-control': 'no-store',
      });
      res.end(injected);
    });
    return;
  }

  fs.stat(realFull, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
        res.writeHead(206, {
          'content-type': mime,
          'content-range': `bytes ${start}-${end}/${stat.size}`,
          'accept-ranges': 'bytes',
          'content-length': end - start + 1,
          'cache-control': 'no-store',
        });
        fs.createReadStream(realFull, { start, end }).pipe(res);
        return;
      }
    }
    res.writeHead(200, {
      'content-type': mime,
      'content-length': stat.size,
      'accept-ranges': 'bytes',
      'cache-control': 'no-store',
    });
    fs.createReadStream(realFull).pipe(res);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`[dev] Live-reload server running at http://localhost:${port}/ (watching src/ & game/)`);
});
