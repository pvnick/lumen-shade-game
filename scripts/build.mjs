import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildInfo, buildDefines } from './build-info.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const gameDir = path.join(root, 'game');
const argv = process.argv.slice(2);
const args = new Set(argv);
const watch = args.has('--watch');
// --release: live channel (Feel Tuner + ?variant= compiled out). Implies --minify.
const release = args.has('--release') || process.env.LUMEN_CHANNEL === 'release';
const minify = args.has('--minify') || release;
const outArg = argv.find((a) => a.startsWith('--outfile='));
const info = buildInfo({ channel: release ? 'release' : 'preview' });
const define = buildDefines(info);

/** @type {import('esbuild').BuildOptions} */
const mainOpts = {
  entryPoints: [path.join(root, 'src/main.ts')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  outfile: outArg ? path.resolve(outArg.slice('--outfile='.length)) : path.join(gameDir, 'main.js'),
  sourcemap: !minify,
  define,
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
        define,
      });
    }
  }
  const sz = fs.statSync(mainOpts.outfile).size;
  console.log(`Built ${path.relative(root, mainOpts.outfile)} (${(sz / 1024).toFixed(1)} KB) in ${Date.now() - t0} ms · ${info.version} · ${info.sha} · ${info.channel} · ${info.builtAt}`);
  fs.writeFileSync(outArg ? mainOpts.outfile + '.build-info.json' : path.join(gameDir, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
}

if (watch) {
  const ctx = await esbuild.context(mainOpts);
  await ctx.watch();
  console.log('Watching src/main.ts -> game/main.js ...');
} else {
  await buildOnce();
}
