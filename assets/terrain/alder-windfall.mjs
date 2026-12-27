import {alderLitter} from './alder-ground.mjs';
import {alderCreek,alderWater} from './alder-ridge.mjs';
import {alderWithin} from './woodland-v98/alder-spacing.mjs';

// A few prominent uprooted trees help establish the direction of old
// windthrow. All dimensions are metres and seat checks use the actual bed.
const classic=[[662,-1,15,1.35,5.1],[1071,1,17,1.03,4.1],[1663,-1,19,.93,4.5]];
const divide=[[1496,-1,17,1.12,4.5],[1961,1,15,1.53,7.1],[1999,-1,15,1.39,5.9],
 [4191,-1,20,1.23,4.8],[5640,1,17,1.39,6.4],[6063,-1,22,1.12,5.6]];
const mix=(a,b,t)=>a+(b-a)*t;
const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const TAU=2*Math.PI;
const groundColors=[0x705847,0x6c5743,0x605244,0x79664c,0x4b4936,0x6b654a];

export function alderWindfallSites(track,bed,datum,stems){
 const sites=[],stemNear=alderWithin(stems);
 const clear=(x,z,pad)=>{
  const h=datum?.near?.(x,z)??track.project(x,z),d=h.d??Math.abs(h.lateral);
  return d>track.width+3.25+pad&&!stemNear(x,z,pad+.79);
 };
 for(const [s,side,offset,radius,length] of track.layout==='grand'?divide:classic){
  const r=rand(s*35639+77);
  let pick=null;
  for(let i=0;i<21;i++){
   const p=track.sample(s+(i===0?0:mix(-8.7,12.4,r())));
   const lateral=side*(offset+.34*i+mix(-.55,.50,r()));
   const x=p.x+Math.cos(p.yaw)*lateral,z=p.z-Math.sin(p.yaw)*lateral,y=bed(x,z);
   if(Math.abs(z-alderCreek(x))<9&&y<alderWater(x)+.54)continue;
   const yaw=p.yaw+side*mix(.05,.46,r()),ux=Math.sin(yaw),uz=Math.cos(yaw);
   const grade=Math.hypot(bed(x+.75,z)-bed(x-.75,z),bed(x,z+.75)-bed(x,z-.75))/1.50;
   if(grade>.80||!clear(x,z,radius*.88))continue;
   let n=0;
   for(let j=1;j<=5;j++){
    const d=length*j/5,X=x+d*ux,Z=z+d*uz;
    if(clear(X,Z,radius*.25)&&Math.abs(bed(X,Z)-y)<length*.63)n++;
   }
   if(n<5)continue;
   const score=grade*.77+.008*i+.018*Math.abs(lateral);
   if(!pick||score<pick.score)pick={s,x,y,z,yaw,radius,length,score};
  }
  if(pick)sites.push(pick);
 }
 return sites;
}

export function alderWindfallGeometry(T,site,ground,low=false){
 const rng=rand(site.s*78701),positions=[],colors=[],uv=[],indices=[];
 const shade=new T.Color();
 const ux=Math.sin(site.yaw),uz=Math.cos(site.yaw),vx=Math.cos(site.yaw),vz=-Math.sin(site.yaw);
 const rootY=site.y+site.radius*.47;
 const radius=site.radius;
 function local(lateral,y,along){
  return new T.Vector3(site.x+ux*along+vx*lateral,y,site.z+uz*along+vz*lateral);
 }
 function vertex(p,tone,light,u,v){
  const k=positions.length/3;
  positions.push(p.x,p.y,p.z);shade.setHex(tone).multiplyScalar(light);
  colors.push(shade.r,shade.g,shade.b);uv.push(u,v);
  return k;
 }
 const dir=new T.Vector3(),n=new T.Vector3(),m=new T.Vector3(),v=new T.Vector3(),u=new T.Vector3(0,1,0);
 function tube(points,radii,tone,sections){
  const first=positions.length/3;
  for(const [j,center] of points.entries()){
   const before=points[Math.max(0,j-1)],after=points[Math.min(j+1,points.length-1)];
   dir.subVectors(after,before).normalize();
   n.crossVectors(dir,u).normalize();m.crossVectors(dir,n).normalize();
   for(let i=0;i<sections;i++){
    const a=i/sections*TAU,r=radii[j]*mix(.87,1.18,rng());
    v.copy(center).addScaledVector(n,Math.cos(a)*r).addScaledVector(m,Math.sin(a)*r);
    vertex(v,tone,mix(.66,1.18,rng()),i/sections*1.25,.38*j+.14);
   }
   if(j)for(let i=0;i<sections;i++){
    const a=first+(j-1)*sections+i,b=first+(j-1)*sections+(i+1)%sections;
    indices.push(a,b,a+sections,b,b+sections,a+sections);
   }
  }
  const top=first+(points.length-1)*sections;
  for(let i=1;i+1<sections;i++)indices.push(top,top+i,top+i+1);
 }

 // The upturned plate has two separated sides and a broken, in-curved rim.
 // Interior soil wedges tilt downward between gouged lateral roots.
 const count=low?11:18,front=positions.length/3;
 const rim=[];
 for(let i=0;i<count;i++){
  const a=TAU*i/count,r=radius*mix(.65,1.23,rng()),d=Math.sin(a);
  rim.push({a,r,d});
 }
 for(const [ring,mult] of [.09,.55,1,.68,.16].entries()){
  for(const {a,r,d} of rim){
   const x=Math.cos(a)*r*mult;
   const p=local(x,rootY+d*r*1.12*mult,([-.35,-.39,-.15,.34,.42][ring]+d*.24)*radius*(.77+.40*rng()));
   p.y=Math.max(ground(p.x,p.z)-.19,p.y+(rng()-.5)*.18*radius);
   const tone=groundColors[(rng()*groundColors.length)|0];
   vertex(p,tone,(.69+.24*rng())*(1+.18*d),.35+x*.43,.41+(p.y-rootY)*.34);
  }
  if(ring)for(let i=0;i<count;i++){
   const a=front+(ring-1)*count+i,b=front+(ring-1)*count+(i+1)%count;
   indices.push(a,a+count,b,b,a+count,b+count);
  }
 }
 const plateEnd=indices.length;
 for(let j=0;j<(low?9:16);j++){
  const a=j/(low?9:16)*TAU+.23*rng(),c=Math.cos(a),d=Math.sin(a),stretch=radius*mix(.77,1.64,rng());
  const points=[];
  for(const [k,f] of [.28,.57,1,1.25].entries()){
   const p=local(c*stretch*f+Math.sin(j*2.77)*f*.23,rootY+d*stretch*f,(-.38+f*.39+.16*Math.sin(a+k))*radius);
   p.y=Math.max(p.y,ground(p.x,p.z)+mix(.004,.072,rng()));
   points.push(p);
  }
  const r=radius*mix(.035,.094,rng());
  tube(low?points.slice(0,3):points,low?[r,r*.49,r*.08]:[r,r*.66,r*.24,r*.045],j%4===0?0x87725a:0x554337,low?4:5);
  if(!low&&j%3===1){
   const p=points[2].clone().addScaledVector(u,.16*radius).add(new T.Vector3(vx*.22,0,vz*.22));
   tube([points[1],p],[r*.36,r*.024],0x80634c,4);
  }
 }
 const bole=[];
 for(const [j,f] of [0,.17,.38,.59,.80,1].entries()){
  const p=local(Math.sin(f*4.9)*radius*.22,site.y,site.length*f);
  p.y=ground(p.x,p.z)+radius*(j===0?.36:j===1?.29:mix(.18,.33,rng()));
  bole.push(p);
 }
 const boleStart=indices.length;
 tube(bole,[.32,.29,.27,.23,.18,.13].map(x=>x*radius),0x644b3c,low?6:9);
 const boleEnd=indices.length;
 if(!low)for(let i=1;i<bole.length-1;i++){
  const leaf=bole[i],side=i%2===0?-1:1;
  const p=leaf.clone().add(new T.Vector3(side*vx*.59,radius*mix(.26,.49,rng()),side*vz*.59));
  const end=p.clone().add(new T.Vector3(ux*.39,radius*.04,uz*.39));
  tube([leaf,p,end],[radius*.085,radius*.039,radius*.014],0x87694e,4);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
 g.userData.windfall=[plateEnd,boleStart,boleEnd];
 return g;
}

export function alderWindfallMesh(T,site,ground,low,material){
 const g=alderWindfallGeometry(T,site,ground,low),mesh=new T.Mesh(g,material);
 // Include the upturned soil plate and the broken bole, excluding both
 // branching roots and loose fork tips. Vertices are already in world space.
 mesh.userData.logTransforms=visit=>visit();
 mesh.userData.contactScan=()=>{
  const [plateEnd,start,end]=g.userData.windfall,index=g.index.array;
  return new T.BufferGeometry().setAttribute('position',g.attributes.position)
   .setIndex([...index.subarray(0,plateEnd),...index.subarray(start,end)]);
 };
 return mesh;
}

export function mountAlderWindfall(T,group,track,ground,datum,stems,low=false){
 const sites=alderWindfallSites(track,ground,datum,stems);
 const litter=alderLitter(T);
 const m=new T.MeshStandardMaterial({vertexColors:true,color:0xf7eade,roughness:.98,
  envMapIntensity:.27,side:T.DoubleSide,forceSinglePass:true});
 const meshes=sites.map(site=>{
  const o=alderWindfallMesh(T,site,ground,low,m);
  o.name='Alder Mill / uprooted cedar with exposed forked roots';
  o.receiveShadow=true;
  o.castShadow=!low;
  group.add(o);
  return o;
 });
 const ready=litter.ready.then(()=>{
  const map=litter.maps.alderLitterColor.value;
  if(map){m.map=map;m.color.setRGB(1.14,1.18,1.21);m.needsUpdate=true;}
 });
 return {ready,sites,dispose(){
  for(const o of meshes){o.geometry.dispose();group.remove(o);}
  m.dispose();
 }};
}
