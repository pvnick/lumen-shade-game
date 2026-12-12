// Validate every level folder (levels/<name>/level.json + its heights file + optional variants.json) against
// the Zod schema in src/levels/schema.ts and its cross-reference rules. Part of npm run verify.
// Prints LEVELS_SUMMARY {...}; exit 0 only when every level is valid.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { root } from './lib-browser.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-levels-'));
const outfile = path.join(tmp, 'schema.mjs');
await esbuild.build({
  entryPoints: [path.join(root, 'src/levels/schema.ts')],
  bundle: true, format: 'esm', platform: 'node', target: ['node20'], outfile, logLevel: 'error',
});
const S = await import(pathToFileURL(outfile).href);
fs.rmSync(tmp, { recursive: true, force: true });

const levelsDir = path.join(root, 'levels');
const folders = fs.readdirSync(levelsDir).filter((d) => fs.existsSync(path.join(levelsDir, d, 'level.json'))).sort();
const fmtIssues = (err) => err.issues.slice(0, 20).map((i) => '  ' + (i.path.join('.') || '(root)') + ': ' + i.message);
const results = [];
for (const d of folders) {
  const dir = path.join(levelsDir, d);
  const problems = [];
  const readJson = (f) => {
    try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { problems.push(f + ': ' + e.message); return null; }
  };
  const level = readJson('level.json');
  let heights = null;
  if (level) {
    const lv = S.LevelSchema.safeParse(level);
    if (!lv.success) problems.push('level.json schema:\n' + fmtIssues(lv.error).join('\n'));
    const hf = level.terrain && level.terrain.heights;
    if (typeof hf === 'string') {
      heights = readJson(hf);
      if (heights) {
        const hv = S.HeightsSchema.safeParse(heights);
        if (!hv.success) { problems.push(hf + ' schema:\n' + fmtIssues(hv.error).join('\n')); heights = null; }
      }
    }
    if (lv.success) problems.push(...S.checkLevelRefs(level, heights));
  }
  if (fs.existsSync(path.join(dir, 'variants.json'))) {
    const vars = readJson('variants.json');
    if (vars) {
      const vv = S.VariantsSchema.safeParse(vars);
      if (!vv.success) problems.push('variants.json schema:\n' + fmtIssues(vv.error).join('\n'));
    }
  }
  const ok = problems.length === 0;
  console.log('[levels] ' + (ok ? 'PASS' : 'FAIL') + ' ' + d + (level ? ' (' + level.id + ')' : ''));
  for (const p of problems) console.log('  ' + p);
  results.push({ level: d, pass: ok, problems: problems.length });
}
const pass = folders.length > 0 && results.every((r) => r.pass);
console.log('LEVELS_SUMMARY ' + JSON.stringify({ pass, levels: results }));
process.exit(pass ? 0 : 1);
