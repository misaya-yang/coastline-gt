import {cutProfile,seeded95} from './natural-cuts.mjs';

// Match the two triangles per cell, including the buried fringe. A bilinear
// sample interpolates through the rocks on alternating convex/concave faces.
export function scarpSurface(mesh,groundY){
 const {M,N}=mesh.userData.rock96,p=mesh.geometry.attributes.position;
 const x0=p.getX(0),z0=p.getZ(0);
 const dx=(p.getX(M-1)-x0)/(M-1),dz=(p.getZ(M*N)-z0)/N;
 return (x,z)=>{
  const base=groundY(x,z),u=(x-x0)/dx,v=(z-z0)/dz;
  const i=Math.floor(u),j=Math.floor(v),a=j*M+i;
  if(i<0||i>=M-1||j<0||j>=N)return base;
  const s=u-i,t=v-j,b=p.getY(a+1),c=p.getY(a+M);
  const bed=s+t<=1?p.getY(a)*(1-s-t)+b*s+c*t:
   p.getY(a+M+1)*(s+t-1)+b*(1-t)+c*(1-s);
  return Math.max(base,bed);
 };
}

// The long dimension of the shelf scan is local Z. Align to a local tangent
// and settle the underside into the lowest support across its footprint.
export function seatedShelf(T,at,x,z,yaw,width,height,length){
 const up=new T.Vector3(at(x-.58,z)-at(x+.58,z),1.16,at(x,z-.58)-at(x,z+.58)).normalize();
 const vertical=new T.Vector3(0,1,0);
 const q=new T.Quaternion().setFromUnitVectors(vertical,up)
  .multiply(new T.Quaternion().setFromAxisAngle(vertical,yaw));
 const offset=new T.Vector3();
 let y=at(x,z);
 for(const u of [-.38,0,.38])for(const v of [-.41,0,.41]){
  offset.set(u*width,0,v*length).applyQuaternion(q);
  y=Math.min(y,at(x+offset.x,z+offset.z)-offset.y+.1*height);
 }
 return {q,y:y-.06*height};
}

function smooth(a,b,v){
 const t=Math.max(0,Math.min(1,(v-a)/(b-a)));
 return t*t*(3-2*t);
}

// A road-relative ribbon cannot be unfolded beyond the radius of a hairpin.
// Evaluate connected, weathered outcrops on one XZ grid instead. Rail and
// road elevations stay on their existing terrain and do not use this field.
export function makeBayinScarp(T,parent,material,{track,groundY,datum,idx,S,side,len,peak,low=false}){
 const rnd=seeded95(18173+117*idx),seeds=[];
 const segs=Math.ceil(len/9);
 for(let i=1;i<segs;i++){
  const t=i/segs,p=track.sample(S+(t-.5)*len);
  const setback=track.width+12+9*rnd()+3*Math.sin(t*6.8+idx);
  const tx=Math.sin(p.yaw),tz=Math.cos(p.yaw);
  const x=p.x+side*tz*setback,z=p.z-side*tx*setback;
  const shape=cutProfile(idx,t);
  seeds.push({x,z,tx,tz,side,span:8.1+5.7*rnd(),depth:8.9+5.8*rnd(),
   lift:peak*shape*(.53+.38*rnd()),warm:rnd()});
 }
 // The lower gorge opens to the south. Its outer buttress is wider than
 // the roadside cuts and merges into the upslope terrain behind it.
 if(idx===1)seeds.push({x:99,z:-14,tx:.447,tz:.894,side:1,span:24.8,depth:22.5,lift:23.7,warm:.61});
 const pitch=low?2.8:1.21,margin=20;
 const x0=Math.floor((Math.min(...seeds.map(p=>p.x))-margin)/pitch)*pitch;
 const z0=Math.floor((Math.min(...seeds.map(p=>p.z))-margin)/pitch)*pitch;
 const M=Math.ceil((Math.max(...seeds.map(p=>p.x))+margin-x0)/pitch)+1;
 const N=Math.ceil((Math.max(...seeds.map(p=>p.z))+margin-z0)/pitch);
 const vertices=[],uv=[],colors=[],index=[],tops=[],foot=[],supports=[];
 const footColor={};
 for(let j=0;j<=N;j++){
  let maxRise=-Infinity,baseY=0;
  for(let i=0;i<M;i++){
   const x=x0+i*pitch,z=z0+j*pitch,y=groundY(x,z);
   const clear=datum.near(x,z).d-track.width;
   const safe=smooth(6.4,20.5,clear);
   let lift=0,exposure=0,drain=0,tint=.5;
   for(const p of seeds){
    const dx=x-p.x,dz=z-p.z;
    const u=(dx*p.tx+dz*p.tz)/p.span;
    const v=(dx*p.tz-dz*p.tx)*p.side/p.depth;
    const support=1-smooth(.12,1.20,Math.hypot(u,v));
    if(!support)continue;
    const couloir=1-smooth(.10,.40,Math.abs(u+.27*v+.28*Math.sin(v*2.1+p.warm)));
    const ripple=.79+.18*Math.sin(2.9*u-2.1*v+p.warm*3);
    const local=p.lift*support*(ripple-.27*couloir);
    if(local>lift){lift=local;exposure=support;drain=couloir;tint=p.warm;}
   }
   // Fracture planes share the cliff's measured dip. Resistant layers
   // project above each rough face and disappear into the scree at its foot.
   const strata=x*.096-z*.073+.91*(y+lift*.68);
   const ripple=.71*Math.sin(x*.147-z*.061)+.32*Math.sin(x*.393+z*.178);
   const bedPulse=smooth(.24,.86,.53+.34*Math.sin(strata*.66+ripple)+.29*Math.sin(strata*1.39-.52*ripple));
   const ledge=(.84*bedPulse-.37)*(.76+.24*tint)*(1-.51*drain);
   const edge=i===0||j===0||i===M-1||j===N;
   let raised=edge?-.69:(lift+ledge*exposure)*safe-.64;
   // A side near the rail has deeper sloping scree and no isolated high wall.
   const widerCut=idx===1?11.0*smooth(24.,43.,clear):0;
   raised=Math.min(raised,Math.max(-.64,(clear-8.7)*.44+widerCut));
   vertices.push(x,y+raised,z);
   uv.push(x*.26,z*.26);
   const bed=smooth(.26,1.75,raised),grain=.73+.39*bedPulse+.14*tint-.20*drain;
   const stone=[(.194+.052*tint)*grain,(.159+.028*tint)*grain,(.126+.021*tint)*grain];
   const col=groundY.vertexAt?.(x,z,footColor)??{r:.121,g:.111,b:.064};
   colors.push(col.r+(stone[0]-col.r)*bed,col.g+(stone[1]-col.g)*bed,col.b+(stone[2]-col.b)*bed);
   supports.push(clear>2.7);
   if(raised>maxRise){maxRise=raised;baseY=y;}
   if(i&&j){
    const q=j*M+i,a=q-M-1,b=a+1,c=q-1;
    if(supports[a]&&supports[b]&&supports[c]&&supports[q])index.push(a,c,b,b,c,q);
   }
  }
  foot.push(baseY);
  tops.push(baseY+maxRise);
 }
 const meshGeometry=new T.BufferGeometry();
 meshGeometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 meshGeometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 meshGeometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 meshGeometry.setIndex(index);
 meshGeometry.computeVertexNormals();
 meshGeometry.computeBoundingSphere();
 const mesh=new T.Mesh(meshGeometry,material);
 mesh.name='bayin terrain-embedded canyon bed '+idx;
 mesh.receiveShadow=true;
 mesh.userData.rock96={idx,id:'bayin',side,M,N,foot,tops,minLip:.69,laneBuffer:2.7,heightField:true};
 parent.add(mesh);
 return mesh;
}
