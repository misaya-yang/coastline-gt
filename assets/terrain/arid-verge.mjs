// Original scenery meshes. Dimensions are relative to the authored instance
// height/scale. The root and the lower rock face extend below the ground.
const tau=Math.PI*2;

import {agaveRosetteGeometry} from './red-mesa-succulents.mjs';
export {saguaroGeometry} from './red-mesa-succulents.mjs';

export function vergeStoneGeometry(T,variant,fine){
 const g=new T.SphereGeometry(.54,fine?16:10,fine?9:6),p=g.attributes.position,n=g.attributes.normal,c=[];
 const angle=variant*1.63;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x);
  const thin=1+.125*Math.sin(3*a+angle)+.08*Math.cos(5*a+y*3-angle);
  const yCut=Math.min(.36,y)*.56+.17*Math.atan(y*4)-.16;
  const bedding=1+.059*Math.cos(y*40+x*5+variant);
  p.setXYZ(i,x*thin*bedding+.15*y*Math.sin(angle),yCut+.087*x*Math.cos(angle)+.037*z,z*thin*bedding);
  // Smoothed perceptible form with shallow bands, darker buried faces and
  // small surface patches. Vertex normals vary continuously at the UV seam.
  const nx=x/(thin+.1),ny=y*1.35,nz=z/(thin+.1),d=Math.hypot(nx,ny,nz);
  n.setXYZ(i,nx/d,ny/d,nz/d);
  const tint=.69+.11*Math.sin(y*39+x*4+variant)*Math.cos(z*6+angle)
   +.20*Math.max(0,y+.30)+.12*Math.sin(5*x-9*z+angle)*Math.sin(y*18+angle);
  c.push(tint,tint*.981,tint*.957);
 }
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}

export function mesaRubbleGeometry(T,variant){
 const g=vergeStoneGeometry(T,variant+5,true),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const split=.10*Math.sin(x*12+z*5+variant)+.06*Math.cos(z*16-variant*5);
  const wedge=variant%2===0 ? .27*x+.13*z : -.20*x+.29*z;
  p.setXYZ(i,x+.068*Math.sin(z*8),y*1.20+.38+wedge+split*(.65+.40*y),z+.088*Math.cos(x*6.2));
 }
 g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

// Dry wash shrubs have woody forks and distinct leaves. This compact model is
// used as a single instanced surface and has no camera-facing cards.
function dryShrubGeometry(T,kind){
 const P=[],C=[],I=[],g=new T.BufferGeometry();
 let seed=82557+kind*904;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const point=(x,y,z,c)=>{const i=P.length/3;P.push(x,y,z);C.push(...c);return i;};
 const wood=[.61,.46,.30],sage=[.78,.89,.68],brittle=[1.0,.96,.60];
 function leaf(x,y,z,a,len,wide,rise,color){
  const dx=Math.cos(a),dz=Math.sin(a);
  const i=point(x,y,z,color);
  point(x+dx*len*.48-dz*wide,y+rise*.69,z+dz*len*.48+dx*wide,color);
  point(x+dx*len*.49,y+rise*.85,z+dz*len*.49,color.map(k=>k*.87));
  point(x+dx*len*.48+dz*wide,y+rise*.61,z+dz*len*.48-dx*wide,color);
  point(x+dx*len,y+rise,z+dz*len,color.map(k=>k*1.06));
  I.push(i,i+1,i+2,i,i+2,i+3,i+1,i+4,i+2,i+2,i+4,i+3);
 }
 for(let k=0;k<8;k++){
  const a=k*2.399963+(r()-.5)*.56,dx=Math.cos(a),dz=Math.sin(a);
  const reach=.32+r()*.50,h=.26+(.20+kind*.15)*r(),root=.021+.011*r();
  const start=P.length/3;
  for(let j=0;j<=3;j++){
   const t=j/3,xx=dx*reach*t*t,yy=-.08+h*t,zz=dz*reach*t*t;
   const radius=root*(1-.82*t);
   for(let v=0;v<3;v++){
    const angle=tau*v/3;
    point(xx+Math.cos(angle)*radius,yy,zz+Math.sin(angle)*radius,wood);
    if(j<3){const b=start+j*3+v,next=start+j*3+(v+1)%3;I.push(b,next,b+3,next,next+3,b+3);}
   }
   if(j<1)continue;
   for(const sign of [-1,1]){
    const spread=a+sign*(.75+r()*.59),len=.13+j*.01+.13*r();
    const c=(kind===1?brittle:sage).map(v=>v*(.76+r()*.34));
    leaf(xx,yy,zz,spread,len,len*(kind?.28:.18),.02+.13*r(),c);
    if(j===3)leaf(xx,yy,zz,a+sign*.27,len*.85,len*.14,.16+.09*r(),c);
   }
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));
 g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

export function placeMesaUnderstory(T,track,ground,datum,inst){
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.96});
 const shapes=[dryShrubGeometry(T,0),dryShrubGeometry(T,1),agaveRosetteGeometry(T,704621,true)],choose=a=>a[Math.floor(r()*a.length)];
 let seed=594812;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const species=['Creosote forks','Brittlebush fans','Agave rosettes'];
 const tones=[[0x91996a,0x9b9b67,0xa09365,0x88895a],[0xbab083,0x99996c,0xa9ab73],[0x828f6c,0x899773,0xa29966]];
 // Phase, side, habitat. Keep long stretches of bare rock between the
 // alluvial fans, dry creek banks and gravelly fans.
 const reaches=[[.018,1,0],[.042,-1,1],[.081,1,2],[.128,1,0],[.174,-1,1],[.231,1,0],
  [.281,-1,1],[.353,1,2],[.451,-1,0],[.529,1,0],[.601,-1,2],[.685,1,1],
  [.753,-1,0],[.791,1,2],[.845,1,1],[.931,-1,0],[.976,1,1]];
 for(const [f,side,primary] of reaches){
  const run=42+68*r(),banks=5+Math.floor(r()*3);
  for(let k=0;k<banks;k++){
   const along=(r()-.42)*run,fanWidth=7+24*r()**1.25;
   for(let v=0;v<(primary===2?3:5);v++){
    const s=track.sample(f*track.length+along+(r()-.5)*14);
    const d=side*(track.width+fanWidth+(r()-.36)*6),x=s.x+Math.cos(s.yaw)*d,z=s.z-Math.sin(s.yaw)*d;
    if(datum.near(x,z).d<track.width+6.4)continue;
    const height=ground(x,z);
    const slope=Math.hypot(ground(x+1,z)-ground(x-1,z),ground(x,z+1)-ground(x,z-1))*.5;
    if(slope>.74+primary*.15||r()<.11)continue;
    const kind=r()>.82?Math.floor(r()*3):primary;
    const radius=.48+1.87*r()**1.53;
    inst('Red Mesa dry wash / '+species[kind],shapes[kind],mat,
     x,height-.012,z,radius,radius*(.75+.63*r()),radius*(.71+.31*r()),r()*tau,choose(tones[kind]));
   }
  }
 }
}

// The road apron and its rock batches exist before the optional elevation
// field arrives. Preserve the buried portion of each rock on the new mesh.
// Sample the rotated footprint as well: a steepening bank may remove the
// downhill support even where the centre height did not change.
export function captureRockFootings(T,group,surface){
 const matrix=new T.Matrix4(),batches=[];
 for(const mesh of group.children){
  if(!mesh.isInstancedMesh||!/^Verge (?:\/ embedded |boulders \/ weathered joints)/.test(mesh.name))continue;
  const offsets=new Float32Array(mesh.count);
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   const e=matrix.elements;
   offsets[i]=e[13]-surface(e[12],e[14]);
  }
  batches.push({mesh,offsets});
 }
 return ()=>{
  for(const {mesh,offsets} of batches){
   let changed=false;
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);
    const e=matrix.elements,x=e[12],z=e[14],support=surface(x,z);
    const y=support+offsets[i];
    if(Math.abs(y-e[13])<.00001)continue;
    const ux=e[0]*.32,uz=e[2]*.32,vx=e[8]*.32,vz=e[10]*.32;
    const toe=Math.min(support,surface(x+ux,z+uz),surface(x-ux,z-uz),surface(x+vx,z+vz),surface(x-vx,z-vz));
    // Keep a portion of the cap exposed, even on a sharply incised cut.
    e[13]=Math.max(support-.19*e[5],Math.min(y,toe+.18*e[5]));
    mesh.setMatrixAt(i,matrix);changed=true;
   }
   if(!changed)continue;
   mesh.instanceMatrix.needsUpdate=true;
   if(mesh.boundingBox)mesh.computeBoundingBox();
   mesh.computeBoundingSphere();
  }
 };
}
