import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const gameDir = path.join(root, 'game');
const args = new Set(process.argv.slice(2));
const watch = args.has('--watch');
const minify = args.has('--minify') || args.has('--release');

/** @type {import('esbuild').BuildOptions} */
const mainOpts = {
  entryPoints: [path.join(root, 'src/main.ts')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  outfile: path.join(gameDir, 'main.js'),
  sourcemap: !minify,
  minify,
  treeShaking: true,
  logLevel: 'info',
  // Keep audio/v7/v7audio.js external? No, bundle it cleanly just like deploy/build.sh did!
};

// Also build lightweight JS shims for Node-side unit tests that import pure modules from ../game/*.js
const nodeEntries = [
  { in: 'src/core/version.ts', out: 'game/version.js' },
  { in: 'src/core/warn.ts', out: 'game/warn.js' },
  { in: 'src/core/orbits.ts', out: 'game/orbits.js' },
];

async function buildOnce() {
  const t0 = Date.now();
  await esbuild.build(mainOpts);
  for (const e of nodeEntries) {
    const srcPath = path.join(root, e.in);
    if (fs.existsSync(srcPath)) {
      await esbuild.build({
        entryPoints: [srcPath],
        bundle: true,
        format: 'esm',
        platform: 'neutral',
        target: ['es2022'],
        outfile: path.join(root, e.out),
        treeShaking: true,
      });
    }
  }
  const sz = fs.statSync(mainOpts.outfile).size;
  console.log(`Built game/main.js (${(sz / 1024).toFixed(1)} KB) in ${Date.now() - t0} ms`);
}

if (watch) {
  const ctx = await esbuild.context(mainOpts);
  await ctx.watch();
  console.log('Watching src/main.ts -> game/main.js ...');
} else {
  await buildOnce();
}
