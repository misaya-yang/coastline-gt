// Locate tilted rock contacts where the engineering cut has exposed them.
// Intersect the actual grade with the upper surface of each resistant bed.
import {writeFileSync} from 'node:fs';
import {field,track} from './game-surface.mjs';

const section=[
 [-45.4,1.9],[-36.2,2.4],[-29.6,1.3],[-23.2,2.4],[-7.1,1.7],[5.2,3.4],
 [13.9,2.2],[19.8,4.1],[24.1,1.15],[31.8,2.4],[39.6,4.6],[43.2,1.6],[54.9,6.2],
 [68.1,2.5],[82.7,3.6],[104.2,4.7],[122.7,2.5],[126,1.65],[152,3.9]
];
const loX=-211,loZ=-484,cols=608,rows=475;
const map=new Float32Array(cols*rows),surface=field.ground;
for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
 const x=i+loX,z=j+loZ;
 map[i+j*cols]=surface(x,z)+.168*x+.114*z;
}
const paths=[];
for(const [level,thick] of section){
 const edges=new Map(),nodes=new Map();
 function join(a,b){
  const list=edges.get(a)??[];
  list.push(b);edges.set(a,list);
 }
 for(let j=1;j<rows;j++)for(let i=1;i<cols;i++){
  const k=i+j*cols;
  const q=[k-cols-1,k-cols,k,k-1],cuts=[];
  for(let a=0;a<4;a++){
   const start=Math.min(q[a],q[(a+1)%4]),end=Math.max(q[a],q[(a+1)%4]);
   if((map[start]<level)===(map[end]<level))continue;
   const h=end-start,key=2*start+(h===1?0:1),u=(level-map[start])/(map[end]-map[start]);
   if(!nodes.has(key))nodes.set(key,[start%cols+loX+(h===1?u:0),Math.floor(start/cols)+loZ+(h===1?0:u)]);
   cuts.push(key);
  }
  if(cuts.length!==2)continue;
  join(cuts[0],cuts[1]);join(cuts[1],cuts[0]);
 }
 function visit(first){
  let key=first,points=[],last=null,length=0;
  function flush(){
   if(length>=10.5&&points.length>=6)paths.push({level,thick,points});
   points=[];last=null;length=0;
  }
  while(key!==undefined){
   const [x,z]=nodes.get(key);
   const previous=key;
   key=edges.get(key)?.find(k=>edges.has(k));
   edges.delete(previous);
   const y=surface(x,z),near=field.near(x,z);
   // Resolve the cut face rather than the sub-metre ripples on top of it.
   const dx=(surface(x-2.3,z)-surface(x+2.3,z))/4.6;
   const dz=(surface(x,z-2.3)-surface(x,z+2.3))/4.6;
   const g=Math.hypot(dx,dz);
   const road=near&&track.sample(near.s);
   const aspect=road?(dx*(road.x-x)+dz*(road.z-z))/(g*near.d):1;
   if(g<.50||g>4.7||y<16.5||(near&&(near.d<18.8||aspect<.06))){flush();continue;}
   const a=dx/g,b=dz/g;
   const step=last?Math.hypot(x-last[0],z-last[2]):0;
   if(last&&step<.77)continue;
   if(last&&a*last[3]+b*last[4]<.64)flush();
   if(last)length+=step;
   last=[x,y,z,a,b,g];
   points.push(last.map(value=>Number(value.toFixed(4))));
  }
  flush();
 }
 for(const [k,list] of edges)if(list.length===1)visit(k);
 for(const k of edges.keys())visit(k);
}
const file=process.argv[2];
if(!file)throw Error('Supply the path for the intermediate contours');
writeFileSync(file,JSON.stringify(paths));
// Kept only in the sculpture workspace. The Blender authoring view uses
// this reference to bury both edges of each overhang against the grade.
for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)map[i+j*cols]=surface(i+loX,j+loZ);
writeFileSync(file+'.floor',Buffer.from(map.buffer));
console.log('exposed contacts',paths.length,paths.reduce((a,p)=>a+p.points.length,0));

// Cross sections for short sandstone tongues exposed through the road cut.
// They also cover the banks above the inner hairpin, beyond the area of
// the contour grid. Width, descent, yaw and retreat are expressed in metres
// and radians in the same coordinate frame as the projected return.
const lenses=[
 [-42,-383.3,15.4,4.8,.14,1.28],[-53,-382.1,13.7,4.5,.20,1.06],
 [-60,-384.7,8.1,3.6,-.56,.89],[-73,-383,11.9,5.,.22,1.23],
 [-96,-391.6,19.6,4.1,.12,1.46],[-109,-389.5,9.3,3.2,.42,1.11],
 [-126,-381,15.4,3.4,-.07,.94],[-149,-376,11.8,3.1,-.19,.83],
 [47,178,13,4.1,-.79,1.46],[57.5,188,14.5,5.,-1.17,1.36],
 [66.4,208,14,5.3,-1.2,1.28],[62.3,202,7.9,3.3,-1.31,.93],
 [65,148.5,8,3.7,-1.91,.94],[83,161,17.4,5.2,-2.16,1.71],
 [336,0,18.,4.5,-1.2,1.17],[333,-74,21,5.7,-1.97,1.41],
 [204,-219,21,5.7,-.56,1.42],[176,-236,17,5.,-.22,1.77]
];
const profiles=lenses.map(([x,z,width,depth,yaw,relief])=>{
 const fx=Math.sin(yaw),fz=Math.cos(yaw),samples=Math.ceil(width/.27),rows=[];
 for(let i=0;i<=samples;i++){
  const t=i/samples;
  const u=width*(t-.5);
  const along=.53*Math.sin(.49*u+.31*x)+.24*Math.sin(1.08*u+.35*z);
  const section=[];
  for(const v of [.59,.39,.24,.06,-.07,-.23,-.39,-.61]){
   const p=along+v*depth*(.9+.31*Math.cos(.38*u+.3*x));
   const X=x+u*fz+p*fx,Z=z-u*fx+p*fz;
   const d=field.near(X,Z)?.d??122;
   section.push([X,surface(X,Z),Z,d].map(a=>Number(a.toFixed(4))));
  }
  rows.push(section);
 }
 // A switchback may intersect the buried edge before it reaches the
 // end of a ledge. End the whole section, including both root rings.
 const start=rows.findIndex(section=>section.every(p=>p[3]>15.4));
 if(start<0)throw Error('No safe shelf at '+x+', '+z);
 let limit=start;
 while(limit<rows.length&&rows[limit].every(p=>p[3]>15.4))limit++;
 if(limit-start<10)throw Error('Exposed bed too narrow at '+x+', '+z);
 return {rows:rows.slice(start,limit),relief,width:width*(limit-start-1)/samples};
});
writeFileSync(file+'.lenses',JSON.stringify(profiles));
