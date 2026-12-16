// Compare two dump-l1-resolved.mjs output folders: every <slot>.json must be byte-identical and every height
// array bit-identical (compared as raw Float32 / Float64 words). Usage: node scripts/compare-l1-dumps.mjs <before> <after>
import fs from 'node:fs';
import path from 'node:path';

const [A, B] = process.argv.slice(2);
if (!A || !B) { console.error('usage: compare-l1-dumps.mjs <before> <after>'); process.exit(2); }
const names = fs.readdirSync(A).sort();
const other = new Set(fs.readdirSync(B));
let bad = 0;
for (const n of names) {
  if (!other.has(n)) { console.log('MISSING in ' + B + ': ' + n); bad++; continue; }
  other.delete(n);
  const a = fs.readFileSync(path.join(A, n));
  const b = fs.readFileSync(path.join(B, n));
  if (n.endsWith('.json')) {
    const same = a.equals(b);
    if (!same) bad++;
    console.log((same ? 'IDENTICAL ' : 'DIFFERENT ') + n + ' (' + a.length + ' bytes)');
    continue;
  }
  const words = n.endsWith('.f64') ? 8 : 4;
  const wa = new Uint32Array(a.buffer, a.byteOffset, a.length / 4);
  const wb = new Uint32Array(b.buffer, b.byteOffset, b.length / 4);
  let diff = a.length === b.length ? 0 : -1;
  if (diff === 0) for (let i = 0; i < wa.length; i++) if (wa[i] !== wb[i]) diff++;
  if (diff !== 0) bad++;
  const count = a.length / words;
  console.log((diff === 0 ? 'BIT-IDENTICAL ' : 'DIFFERENT ') + n + ' (' + count + ' x float' + words * 8 + (diff > 0 ? ', ' + diff + ' words differ' : '') + ')');
}
for (const n of other) { console.log('EXTRA in ' + B + ': ' + n); bad++; }
console.log('COMPARE ' + (bad ? 'FAIL (' + bad + ')' : 'PASS'));
process.exit(bad ? 1 : 0);
