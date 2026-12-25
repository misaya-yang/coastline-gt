import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),sandbox=await mkdtemp(path.join(os.tmpdir(),'coast-fetch-')),cli=path.join(root,'tools/fetch-assets.mjs');
const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',env:{...process.env,NO_PROXY:'',HTTPS_PROXY:'http://127.0.0.1:1',NODE_USE_ENV_PROXY:'1'}});
try{
 const m=JSON.parse(await readFile(new URL('../../tools/asset-sources.json',import.meta.url)));assert.equal(m.assets.length,47);const src=m.assets.flatMap(a=>a.sources),rt=m.assets.flatMap(a=>a.runtime);
 assert.equal(src.length,81);for(const s of src)assert.match(s.sha256,/^[a-f0-9]{64}$/);assert.equal(rt.length,92);assert.equal(new Set(rt.map(f=>f.file)).size,92);
 assert.ok(rt.some(f=>f.file==='assets/cars/f40/sidewall-relief.webp'));
 assert.ok(rt.some(f=>f.file==='assets/lighting/sky/fruita.sky.webp'));
 for(const region of ['ginestre','city','alpine','bayin']){
  const plate=m.assets.find(a=>a.runtime.some(r=>r.file==='assets/lighting/sky/'+region+'-rain.sky.webp'));
  assert(plate?.license==='CC0-1.0'&&plate.sources[0].file===plate.id+'.hdr');
 }
 for(const route of ['forest','alpine','desert','bayin']){
  assert.ok(rt.some(f=>f.file==='assets/lighting/sky/'+route+'.sky.webp'));
  assert.ok(rt.some(f=>f.file==='assets/terrain/regions/'+route+'-cubeuv.rgb9e5.gz'));
 }
 assert.ok(rt.some(f=>f.file==='assets/road/aerial-asphalt-wear.webp'));
 for(const route of ['alpine','bayin','desert','forest'])assert.ok(rt.some(f=>f.file==='assets/terrain/regions/'+route+'-aerial-terrain.webp'));
 assert.ok(rt.some(f=>f.file==='assets/road/galvanized-wear.webp'));
 const playable=m.assets.filter(a=>a.group==='cars');assert.deepEqual(new Set(playable.map(a=>a.id)),new Set(['930','svj','f40','gt3','chiron','gtr','r8','amggt']));
 for(const p of rt)assert.match(p.sha256,/^[a-f0-9]{64}$/);
 let r=run('--dry-run','--cache',sandbox);assert.equal(r.status,0,r.stderr);assert.equal((await readdir(sandbox)).length,0);
 r=run('--fetch','--cache',sandbox);assert.notEqual(r.status,0);assert.match(r.stderr,/Explicit selection/);assert.equal((await readdir(sandbox)).length,0);
 r=run('--dry-run','--only','foo');assert.notEqual(r.status,0);assert.match(r.stderr,/Unknown asset/);
 const a=m.assets.find(x=>x.id==='rally-coupe-basalto'),sf=a.sources[0],dest=path.join(sandbox,a.id,sf.file);await mkdir(path.dirname(dest));await writeFile(dest,'wrong');r=run('--verify-cache','--only',a.id,'--cache',sandbox);assert.notEqual(r.status,0);assert.match(r.stderr,/Size differs/);
 r=run('--fetch','--only',a.id,'--cache',sandbox);assert.notEqual(r.status,0);assert.equal(await readFile(dest,'utf8'),'wrong');assert.equal((await readdir(path.dirname(dest))).length,1);
 r=run('--verify','--only','r8');assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Verified 2 runtime files/);
 console.log(`Asset locker passed with ${m.assets.length} records, ${src.length} source hashes and ${rt.length} unique runtime pins.`);
}finally{await rm(sandbox,{recursive:true,force:true})}
