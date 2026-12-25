// Offline, optional. Uses the reference Khronos validator installed in a
// separate build-tools prefix. Do not add its package to the WebGL site.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const validator=require('gltf-validator');
async function check(base){
 const files=fs.readdirSync(base).filter(n=>n.endsWith('.glb')).sort();
 if(!files.length)throw Error('No GLBs in exchange directory');
 const dir=path.join(base,'validation'),entries=[];
 fs.mkdirSync(dir,{recursive:true});
 for(const name of files){
  const bytes=fs.readFileSync(path.join(base,name));
  const sha256=crypto.createHash('sha256').update(bytes).digest('hex');
  const meta=JSON.parse(fs.readFileSync(path.join(base,name.replace(/\.glb$/,'.json'))));
  if(meta.sha256!==sha256)throw Error(name+' and its sidecar have different checksums');
  const report=await validator.validateBytes(new Uint8Array(bytes),{uri:name,maxIssues:100000});
  const {numErrors:errors,numWarnings:warnings,numInfos:infos,truncated}=report.issues;
  fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(report,null,2)+'\n');
  entries.push({name,sha256,errors,warnings,infos,validator:report.validatorVersion});
  if(errors||warnings||truncated){
   console.error(name,report.issues.messages.filter(x=>x.severity<2).slice(0,3));
   process.exitCode=1;
  }
 }
 fs.writeFileSync(path.join(dir,'index.json'),JSON.stringify(entries,null,2)+'\n');
 console.log('Khronos glTF validation:',entries.length,'assets,',entries.filter(r=>r.errors||r.warnings).length,'with errors or warnings');
}
check(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
