// Skagit divide, till faces and upper drainage. In game metres throughout.
// Forest requests one tier, after first paint. See CREDITS.md for the survey.
import {vehicleStream} from '../../cars/geometry-stream.mjs';
const full=new URL('./draws.bin.gz',import.meta.url);
const compact=new URL('./draws-low.bin.gz',import.meta.url);
const lerp=(a,b,f)=>a+(b-a)*f;
function ease(a,b,v){
 const t=Math.max(0,Math.min(1,(v-a)/(b-a)));
 return t*t*(3-2*t);
}

export function decodeSkagit(data){
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 const n=view.getUint16(4,true);
 if(view.getUint32(0)!==0x534b4731||![181,361].includes(n)||view.getUint16(6,true)!==5)
  throw new Error('Unexpected Alder divide header');
 const h=new Float32Array(n*n),faces=[];
 let offset=8;
 for(let j=0;j<n;j++){
  let y=0;
  for(let i=0;i<n;i++,offset+=2){
   y+=view.getInt16(offset,true);
   h[j*n+i]=y/16;
  }
 }
 for(let i=0;i<5;i++){
  const count=view.getUint16(offset,true),size=view.getUint16(offset+2,true)*3;
  offset+=4;
  if(!count||!size||offset+6*count+size*2>data.byteLength)throw new Error('Incomplete Skagit face');
  const coord=new Int16Array(data.buffer,data.byteOffset+offset,count*3);
  offset+=6*count;
  const indices=new Uint16Array(data.buffer,data.byteOffset+offset,size);
  if(indices.some(k=>k>=count))throw new Error('Invalid Skagit topology');
  offset+=size*2;
  faces.push({coord,indices});
 }
 if(offset!==data.byteLength)throw new Error('Unexpected Skagit data length');
 const per=(n-1)/3600;
 function sample(x,z){
  const u=(x+1800)*per,v=(z+1800)*per;
  const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v));
  const k=i+j*n;
  return lerp(lerp(h[k],h[k+1],u-i),lerp(h[k+n],h[k+n+1],u-i),v-j);
 }
 return {sample,faces,n};
}

// Preserve each existing drainage and bridge cut. The uplands behind them
// continue into the neighbouring survey tiles. Keep the broad valley open
// and lift the talus shoulders as they climb away from the creek.
export function skagitHeight(sample,grand,x,z,grade,clearance){
 if(clearance<38)return grade;
 const radius=Math.max(Math.abs(x),Math.abs(z));
 // Windthrow bowl on the high southern hairpin. A smooth road blend
 // had erased the rills on the sun-facing slope. Cut their drainage into
 // the actual grade before fitting roots and the fractured crest.
 if(grand&&x>487&&x<726&&z> -878&&z< -734){
  const u=(x-604)/118,v=(z+809)/72;
  const mask=(1-ease(.51,1.05,u*u+v*v))*ease(39,63,clearance);
  if(mask>0){
   const a=1280+3.4*(x-605)-1.27*(z+788),b=778+2.68*(z+801);
   const shape=sample(a,b);
   const rill=shape-.25*(sample(a-46,b)+sample(a+46,b)+sample(a,b-47)+sample(a,b+47));
   grade+=mask*Math.max(-6.4,Math.min(4.8,rill*.22-2.0));
  }
 }
 const outer=ease(grand?836:435,grand?1290:897,radius);
 if(!outer||grade<16)return grade;
 const bank=ease(38,96,clearance)*ease(16,57,grade);
 const measured=sample(x,z);
 const spur=Math.min(132,Math.max(-53,measured-grade));
 const lift=lerp(spur,.83*(measured-grade),outer);
 return grade+outer*bank*lift;
}

// Centre, strike in plan, length along the bed, depth, rise and mesh.
// The lower edge and rear feather back below the same triangle surface.
const main=[
 [-164,-353,10,53,33,5.5,3],[-117,-379,-19,77,37,6.1,1],
 [-131,-352,11,46,25,3.65,1],[-111,-343,-20,43,26,2.36,0],
 [-188,-324,12,51,21,4.2,4],[-209,-302,35,44,19,3.6,1],
 [-221,-372,12,90,43,8.8,0],[-238,-393,34,53,31,4.9,4],
 [-242,216,-44,59,26,4.2,2],[-183,179,11,53,26,3.8,4]
];
const classic=[
 [274,229,9,79,28,8,1],[211,271,21,110,54,7.8,0],
 [177,-332,-9,111,42,7.7,3],[86,-337,-15,78,45,4.5,4],
 [-115,-435,12,108,45,6.8,2],[-418,429,-4,143,57,13.9,0]
];
const extended=[
 [-606,526,-27,78,35,6.7,1],[-602,715,20,65,31,8.8,2],
 [-236,519,31,67,26,5.8,2],[-177,498,-14,79,33,8.2,4],
 [110,794,12,113,46,13.6,0],[182,817,-17,94,41,9,2],[222,893,6,150,75,15,4],
 [268,655,23,49,23,6.8,1],[219,525,6,69,32,8,4],[162,471,-32,47,26,5.9,3],
 [295,328,17,105,44,12,1],[373,295,-37,123,36,15,0],[492,218,-24,68,28,6,4],
 [802,296,37,142,71,14,1],[869,87,-28,78,37,6.9,0],
 [897,-192,-26,75,33,8.4,0],[806,-320,38,68,33,8.7,4],[778,-395,14,89,32,7,1],
 [805,-448,-14,78,26,9.5,2],[842,-505,-12,88,37,9.8,3],[840,-588,25,70,32,10.7,1],
 [828,-559,24,49,28,5.6,4],[817,-581,-12,47,20,4.1,2],[812,-512,10,43,21,3.6,0],[820,-622,26,65,33,8.1,0],[773,-707,45,99,42,8.8,2],
 [931,-796,13,124,71,19,3],[1042,-915,-26,179,86,28,0],
 [692,-782,-17,89,48,8.1,3],[648,-781,7,67,32,7.2,4],[631,-814,-12,87,47,8.9,0],
 [590,-811,18,96,33,10.1,2],[604,-794,-7,58,25,6.5,3],[565,-797,22,51,30,4.2,4],
 [570,-775,21,88,36,8.8,1],[492,-747,10,66,23,6.3,4],[455,-735,17,56,26,5.3,0],
 [401,-697,23,70,32,8.4,1],[344,-723,-19,99,42,9.9,2],[312,-764,-5,128,66,15.2,0],
 [241,-710,8,79,34,7.3,3],[168,-706,22,64,33,6.9,4],[102,-735,-8,117,42,8.6,2]
];

export function installSkagitCuts(T,group,{track,ground,datum,material,survey}){
 const arrangements=main.concat(track.layout==='grand'?extended:classic);
 const mounts=[];
 for(const [cx,cz,bearing,l,w,h,f] of arrangements){
  const {coord,indices}=survey.faces[f];
  const size=coord.length/3,pos=new Float32Array(coord.length),tint=new Float32Array(coord.length),uv=new Float32Array(size*2);
  const gx=ground(cx+10,cz)-ground(cx-10,cz),gz=ground(cx,cz+10)-ground(cx,cz-10);
  const heading=Math.atan2(-gx,gz)+bearing*Math.PI/180,c=Math.cos(heading),s=Math.sin(heading);
  let high=0,min=Infinity;
  const distance=new Float32Array(size);
  for(let k=0;k<size;k++){
   const i=k*3,u=coord[i]*l/51200,v=coord[i+2]*w/19046.4;
   const x=cx+u*c-v*s,z=cz+u*s+v*c,base=ground(x,z),gap=datum.near(x,z).d;
   distance[k]=gap;
   const offset=coord[i+1]*h/9216;
   const lift=lerp(-1.9,offset,ease(track.width+8,track.width+20,gap));
   high=Math.max(high,lift);
   pos[i]=x;pos[i+1]=base+lift;pos[i+2]=z;
   // Red carries a continuous toe mask where the new geometry joins the
   // underlying bank. The existing slope shader supplies both PBR layers.
   tint[i]=.31+.63*ease(-.36,1.12,lift);tint[i+1]=.22;tint[i+2]=.13;
   uv[2*k]=x*.112;uv[2*k+1]=z*.112;
  }
  if(high<.7)continue;
  const visible=[];
  for(let k=0;k<indices.length;k+=3){
   const a=indices[k],b=indices[k+1],d=indices[k+2];
   if(Math.max(tint[a*3],tint[b*3],tint[d*3])<.316)continue;
   visible.push(a,b,d);
   min=Math.min(min,distance[a],distance[b],distance[d]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('color',new T.BufferAttribute(tint,3));
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  geo.setIndex(visible);geo.computeVertexNormals();geo.computeBoundingSphere();
  const piece=new T.Mesh(geo,material);
  piece.name='Alder Mill / Skagit faulted till and moss';
  piece.receiveShadow=true;
  piece.userData.skagitCut={cx,cz,high,min};
  mounts.push(piece);group.add(piece);
 }
 return mounts;
}

export async function loadSkagit(low){
 return decodeSkagit(await vehicleStream(low?compact:full,640000));
}
