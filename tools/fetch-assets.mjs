#!/usr/bin/env node
// Node 20+. All default/read-only modes make zero network requests.
import {createReadStream,createWriteStream} from 'node:fs';
import {access,mkdir,readFile,rename,rm,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
const args=process.argv.slice(2);
const opt=(flag)=>{const i=args.indexOf(flag);return i<0?null:args[i+1]};
if(args.includes('--help')){console.log('node tools/fetch-assets.mjs [--dry-run|--verify|--verify-cache|--fetch] [--only r8,amggt|regions|cars|rally|all] [--root PATH] [--cache PATH]. Default: offline plan. Fetch requires explicit --only.');process.exit(0)}
const modes=['--dry-run','--verify','--verify-cache','--fetch'].filter(s=>args.includes(s));
if(modes.length>1)throw Error('Choose exactly one mode.');
for(let i=0;i<args.length;i++){if(['--only','--root','--cache'].includes(args[i])){if(!args[++i]||args[i].startsWith('--'))throw Error('Missing argument');continue}if(!modes.includes(args[i]))throw Error('Unknown option: '+args[i]);}
const mode=modes[0]||'--dry-run',root=path.resolve(opt('--root')||fileURLToPath(new URL('../',import.meta.url))),cache=path.resolve(opt('--cache')||path.join(root,'.asset-cache'));
const manifest=JSON.parse(await readFile(new URL('./asset-sources.json',import.meta.url)));const list=manifest.assets, selected=(opt('--only')||'all').split(',').map(s=>s.trim());
if(mode==='--fetch'&&!opt('--only'))throw Error('Explicit selection required, e.g. --fetch --only r8; for all sources use --only all.');
const keys=new Set(['all',...list.flatMap(x=>[x.id,x.group])]);for(const s of selected)if(!keys.has(s))throw Error('Unknown asset/group: '+s);
const picks=list.filter(a=>selected.includes('all')||selected.includes(a.group)||selected.includes(a.id));
const within=(base,name)=>{if(typeof name!=='string'||!name||name.includes('\\')||path.isAbsolute(name))throw Error('Unsafe relative path: '+name);const p=path.resolve(base,name);if(!p.startsWith(base+path.sep))throw Error('Outside directory: '+name);return p};
async function hashFile(p,alg){const hash=createHash(alg);for await(const chunk of createReadStream(p))hash.update(chunk);return hash.digest('hex')}
async function verifyLocal(p,spec){const info=await stat(p);if(!info.isFile()||(spec.bytes!=null&&info.size!==spec.bytes))throw Error('Size differs: '+p);const alg=spec.sha256?'sha256':'md5';if(!spec[alg]||(await hashFile(p,alg))!==spec[alg])throw Error('Checksum differs: '+p);return info.size;}
async function download(s,dest){
 try{await access(dest);await verifyLocal(dest,s);console.log('cached    '+s.file);return}catch(e){if(e.code!=='ENOENT')throw e}
 if(new URL(s.url).protocol!=='https:')throw Error('Expected HTTPS: '+s.url);
 await mkdir(path.dirname(dest),{recursive:true});const tmp=dest+'.part-'+randomUUID();
 try{
  const end=new AbortController(),timer=setTimeout(()=>end.abort(),240000);timer.unref();
  try{
   const res=await fetch(s.url,{signal:end.signal});if(!res.ok||!res.body)throw Error(res.status+' '+s.url);
   let n=0;const cap=s.bytes??512*1024*1024;
   const bound=new Transform({transform(chunk,encoding,done){n+=chunk.length;done(n>cap?new Error('Unexpected size '+s.file):null,chunk)}});
   await pipeline(Readable.fromWeb(res.body),bound,createWriteStream(tmp,{flags:'wx'}));
   await verifyLocal(tmp,s);await rename(tmp,dest);console.log('fetched   '+s.file);
  }finally{clearTimeout(timer)}
 }finally{await rm(tmp,{force:true})}
}
let count=0,bytes=0;
for(const a of picks){
 if(!a.sources.every(s=>s.url.startsWith('https://')&&(/^[\da-f]{64}$/.test(s.sha256??'')||/^[\da-f]{32}$/.test(s.md5??''))))throw Error('Missing source pin: '+a.id);
 if(mode==='--dry-run'){console.log(a.group.padEnd(8),a.id.padEnd(25),String(a.sources.length).padStart(2)+' inputs',a.license);count+=a.sources.length;continue}
 if(mode==='--verify'){for(const s of a.runtime){bytes+=await verifyLocal(within(root,s.file),s);count++};continue}
 for(const s of a.sources){const dest=within(cache,a.id+'/'+s.file);if(mode==='--verify-cache'){bytes+=await verifyLocal(dest,s)}else await download(s,dest);count++}
}
if(mode==='--dry-run')console.log('Plan only: '+picks.length+' assets, '+count+' source files. No network or files written.');
if(mode==='--verify'||mode==='--verify-cache')console.log('Verified '+count+' '+(mode==='--verify'?'runtime':'cached source')+' files, '+bytes+' bytes; offline.');
