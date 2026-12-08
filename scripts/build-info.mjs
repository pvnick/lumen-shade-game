// Build-time version stamp: package version + git commit + build time + channel, injected into the
// bundle via esbuild `define` so the on-screen stamp always matches the code that was built.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function git(cmd) {
  try {
    return execSync(`git ${cmd}`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

export function buildInfo({ channel = 'preview' } = {}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const sha = process.env.LUMEN_SHA || git('rev-parse --short=7 HEAD') || 'nogit';
  // Dirty = tracked source/config changes not yet committed (generated bundles are git-ignored).
  const dirty = !process.env.LUMEN_SHA && git('status --porcelain --untracked-files=no') !== '';
  const branch = process.env.LUMEN_BRANCH || git('rev-parse --abbrev-ref HEAD') || 'unknown';
  const builtAt = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return {
    version: `v${pkg.version}`,
    sha: dirty ? `${sha}-dirty` : sha,
    builtAt,
    channel,
    branch,
  };
}

export function buildDefines(info) {
  return {
    __LUMEN_VERSION__: JSON.stringify(info.version),
    __LUMEN_SHA__: JSON.stringify(info.sha),
    __LUMEN_BUILT_AT__: JSON.stringify(info.builtAt),
    __LUMEN_CHANNEL__: JSON.stringify(info.channel),
    __LUMEN_BRANCH__: JSON.stringify(info.branch),
    __LUMEN_PREVIEW__: info.channel === 'release' ? 'false' : 'true',
  };
}
