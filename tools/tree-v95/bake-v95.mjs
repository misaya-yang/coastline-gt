import * as T from '../../vendor/three/build/three.module.js';
import fs from 'node:fs';
globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){},set src(v){}})};
const {Tree,TreePreset}=await import(process.env.EZTREE_MODULE || './ez-tree.mjs');
fs.mkdirSync('assets',{recursive:true});
const all=[
 ['cedar-a','Pine Medium',71379,27,9,16,1.75,0.85,0.16],
 ['cedar-b','Pine Medium',441733,33,9,13,2.05,0.88,0.12],
 ['fir-a','Pine Large',7265,26,7,17,2.8,0.83,0.12],
 ['fir-b','Pine Large',3205,30,8,14,2.45,0.82,0.17]
];
const spec=[...all,...all.map(a=>[a[0]+"-grove",a[1],a[2],Math.max(19,Math.round(a[3]*.72)),5,9,a[6]*1.23,a[7],a[8]]),...all.map(a=>[a[0]+"-far",a[1],a[2],Math.max(14,Math.round(a[3]*.48)),4,5,a[6]*1.7,a[7],a[8]])];
for(const [name,preset,seed,children,sections,leafCount,leafSize,stretch,start] of spec){
 let cfg=structuredClone(TreePreset[preset]);cfg.seed=seed;cfg.bark.textured=false;
 cfg.branch.children[0]=children;cfg.branch.sections[0]=sections+2;cfg.branch.sections[1]=sections;cfg.branch.segments[0]=9;cfg.branch.segments[1]=4;cfg.branch.radius[0]*=.81;cfg.branch.radius[1]*=.7;cfg.branch.start[1]=Math.max(.26,start);cfg.branch.angle[1]=name.startsWith("cedar")?91:111;cfg.branch.gnarliness[0]=.036;cfg.branch.gnarliness[1]=.10;
 cfg.leaves.count=leafCount;cfg.leaves.size=leafSize*1.75;cfg.leaves.sizeVariance=.31;
 const t=new Tree(cfg);t.generate();
 const g=t.branchesMesh.geometry,l=t.leavesMesh.geometry;
 g.computeBoundingBox();l.computeBoundingBox();const ymax=Math.max(g.boundingBox.max.y,l.boundingBox.max.y);
 const H=1/ymax, X=H*stretch;
 for (const [key,m] of [['bark',g],['leaf',l]]){
   const pos=m.attributes.position,uv=m.attributes.uv,ix=m.index.array;
   const N=pos.count;let raw=Buffer.alloc(12+N*14+ix.length*2);raw.write('CLDG');raw.writeUInt32LE(N,4);raw.writeUInt32LE(ix.length,8);
   for(let i=0;i<N;i++){
    pos.setXYZ(i,pos.getX(i)*X,pos.getY(i)*H,pos.getZ(i)*X);
    if(key==='leaf'){const frame=(Math.floor(i/4)*173+seed)%4;uv.setXY(i,(frame+.012+uv.getX(i)*.976)/4,.012+uv.getY(i)*.976);}
   }
   m.computeVertexNormals();
   for(let i=0;i<N;i++){
    const k=12+i*14,n=m.attributes.normal;
    [pos.getX(i),pos.getY(i),pos.getZ(i)].forEach((v,j)=>raw.writeInt16LE(Math.round(v*3000),k+j*2));
    [n.getX(i),n.getY(i),n.getZ(i)].forEach((v,j)=>raw.writeInt8(Math.max(-127,Math.min(127,Math.round(v*127))),k+6+j));
    const ux=uv.getX(i),uy=uv.getY(i);
    raw.writeUInt16LE(Math.round(Math.max(0,Math.min(1,ux))*65535),k+10);raw.writeUInt16LE(Math.round(Math.max(0,Math.min(1,uy))*65535),k+12);
   }
   for(let i=0;i<ix.length;i++)raw.writeUInt16LE(ix[i],12+N*14+i*2);
   fs.writeFileSync('assets/'+name+'-'+key+'.geo',raw);
   m.computeBoundingBox();console.log(name,key,N,ix.length/3,m.boundingBox.min.toArray(),m.boundingBox.max.toArray());
 }
}
