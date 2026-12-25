// The two HTML pages are the only browser entries. Keep loose runtime, tooling and
// one-off QA scripts out of the project root, and keep QA out of the shipped graph.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, extname } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const misplaced = readdirSync(root, { withFileTypes: true })
  .filter(item => !item.isDirectory() && /\.(?:[cm]?js|[cm]?ts|py|sh)$/i.test(item.name))
  .map(item => item.name);
assert.deepEqual(misplaced, [], 'Move runtime code to src/, tests to tests/, utilities to tools/ or scripts/.');

const source = resolve(root, 'src');
for (const item of readdirSync(source, { withFileTypes: true })) {
  assert.ok(item.isDirectory() || !/\.[cm]?js$/.test(item.name), `Put src/${item.name} in its domain (app, race, world, …).`);
}
const queue = ['index.html','garage.html'].map(entry=>{
  const match=readFileSync(resolve(root,entry),'utf8').match(/<script type="module" src="(\.\/src\/app\/[a-z-]+\.mjs)"/);
  assert.ok(match,'No module entry for '+entry);
  return resolve(root,match[1]);
});
const seen = new Set();
while (queue.length) {
  const path = queue.pop();
  if (seen.has(path)) continue;
  seen.add(path);
  const body = readFileSync(path, 'utf8');
  for (const [, spec] of body.matchAll(/\b(?:from\s*|import\s*\(\s*|import\s*)["'](\.[^"'\s]+)["']/g)) {
    const target = resolve(dirname(path), spec);
    assert.ok(['src', 'assets', 'vendor'].some(dir => target.startsWith(resolve(root, dir) + '/')),
      `Runtime import crosses into development files: ${path} → ${spec}`);
    assert.ok(statSync(target).isFile(), `Missing runtime module: ${path} → ${spec}`);
    if (['.mjs', '.js', '.cjs'].includes(extname(target))) queue.push(target);
  }
}
assert.ok(seen.has(resolve(source,'app/main.mjs'))&&seen.has(resolve(source,'app/garage.mjs')));
console.log(`Repository layout: clean root, domain-owned modules, no QA/tool imports from ${seen.size} reachable relative modules.`);
