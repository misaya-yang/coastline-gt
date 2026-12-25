// Original stone winter sheepfold and shelter on the high grazing bank.
import {assembly} from './port-industrial/geometry.mjs';

const stone=[0x8a8071,0x928674,0x847b6e,0x988c79,0x81786a];
const wood=[0x71604a,0x867358,0x968365,0x63543f];
const roof=[0x777a75,0x666c67,0x8a8a81,0x66685f];

export function buildBayinWinterFold(T,track,datum,surface,low,weather){
 if(track.layout!=='grand')return null;
 const p=track.sample(583),d=45.6;
 const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
 const yaw=p.yaw+.14,y=surface(x,z),c=Math.cos(yaw),s=Math.sin(yaw);
 const world=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
 const foot=(u,v)=>surface(...world(u,v))-y;
 for(const u of [-13,15])for(const v of [-9,12]){
  const [xx,zz]=world(u,v);
  if(datum.near(xx,zz).d<track.width+11||Math.abs(foot(u,v))>4.0)return null;
 }
 const group=new T.Group();group.name='Bayanbulak / winter grazing fold';
 group.position.set(x,y,z);group.rotation.y=yaw;
 const rain=weather==='rain';
 const mats=Object.fromEntries([
  ['stone',new T.MeshStandardMaterial({vertexColors:true,roughness:rain?.82:.95})],
  ['wood',new T.MeshStandardMaterial({vertexColors:true,roughness:rain?.73:.91})],
  ['roof',new T.MeshStandardMaterial({vertexColors:true,roughness:rain?.58:.77,metalness:.24})],
 ]);
 const k=assembly(T,mats,{segments:low?5:7});
 let random=218594;
 const roll=()=>((random=(Math.imul(random,1664525)+1013904223)>>>0)/4294967296);
 const pick=palette=>palette[Math.floor(roll()*palette.length)];
 function wall(x0,z0,x1,z1,eaves,gap=null,cap=null){
  const len=Math.hypot(x1-x0,z1-z0),h=Math.atan2(z0-z1,x1-x0);
  const seam=low?.64:.43;
  const courses=low?4:6;
  for(let course=0;course<courses;course++){
   for(let at=0;at<len-.065;){
    const width=Math.min(len-at,seam*(.63+.82*roll()));
    const t=(at+.5*width)/len;
    at+=width;
    const u=x0+t*(x1-x0),v=z0+t*(z1-z0);
    if(gap&&Math.abs(t-gap.at)<gap.half&&course<gap.courses)continue;
    const bottom=foot(u,v)-.17;
    const height=((cap??(foot(u,v)+eaves))-bottom)/courses;
    const level=bottom+height*(course+.50);
    k.slab('stone',pick(stone),[u,level,v],
     [width*.98,height-.011,.44+roll()*.13],[0,h,.036*(roll()-.5)]);
   }
  }
 }
 const X0=2.7,X1=13.4,Z0=-4.1,Z1=3.3;
 const ground=Math.max(foot(X0,Z0),foot(X1,Z0),foot(X0,Z1),foot(X1,Z1));
 wall(X0,Z0,X0,Z1,2.26,{at:.64,half:.15,courses:low?3:5},ground+2.28);
 wall(X1,Z0,X1,Z1,2.26,null,ground+2.28);
 wall(X0,Z1,X1,Z1,2.26,null,ground+2.28);
 wall(X0,Z0,X1,Z0,2.26,{at:.30,half:.064,courses:low?2:3},ground+2.28);
 const pitch=.255,mid=(Z0+Z1)/2;
 for(const side of [-1,1]){
  const zRoof=mid+side*(Z1-Z0)/4;
  const roofY=ground+2.27+(Z1-Z0)*pitch/4;
  for(let u=X0-.32;u<X1+.42;u+=(low?1.82:.92)){
   k.slab('roof',pick(roof),[u,roofY,zRoof],[low?1.86:.949,.089,4.08],[side*Math.atan(pitch),0,0]);
  }
 }
 const ridgeY=ground+2.27+(Z1-Z0)*pitch/2;
 k.beam('roof',0x626761,[X0-.67,ridgeY+.055,mid],[X1+.86,ridgeY+.055,mid],.16,.15);
 const doorZ=Z0+.64*(Z1-Z0);
 k.slab('wood',0x38372d,[X0+.15,foot(X0,doorZ)+.99,doorZ],[.16,1.97,1.89]);
 for(const zDoor of [doorZ-.99,doorZ+.99]){
  k.beam('wood',0x817156,[X0-.17,foot(X0,zDoor)-.13,zDoor],[X0-.17,ground+2.08,zDoor],.16,.19);
 }
 k.beam('wood',0x817156,[X0-.17,ground+2.11,doorZ-1.09],[X0-.17,ground+2.11,doorZ+1.09],.146,.22);
 for(const u of [X0, X1]){
  const gable=[[u,ground+2.27,Z0],[u,ridgeY,mid],[u,ground+2.27,Z1]];
  k.face('stone',pick(stone),u===X0?gable.reverse():gable);
 }
 // A lower wintering yard alongside the shed, dry-built stone back wall
 // and lighter split-rail shelter on the valley side with a working gap.
 const byre=[[-11,-7.2],[-12.7,.3],[-10,8.6],[-3.1,10.1],[2.1,8.1],[5.5,3.6]];
 for(const [i,[u,v]] of byre.entries()){
  if(i<1)continue;
  const [a,b]=byre[i-1],length=Math.hypot(u-a,v-b);
  if(i>=3){
   wall(a,b,u,v,.89);
   continue;
  }
  const n=Math.floor(length/1.9);
  for(let j=0;j<=n;j++){
   const f=j/n,xx=a+(u-a)*f,zz=b+(v-b)*f,base=foot(xx,zz);
   k.round('wood',pick(wood),[xx,base-.21,zz],[xx-.05,base+1.23+.17*roll(),zz+.06],.104);
   if(j<n)for(const t of [.45,.87]){
    const X=a+(u-a)*(f+1/n),Z=b+(v-b)*(f+1/n);
    k.beam('wood',pick(wood),[xx,base+t,zz],[X,foot(X,Z)+t,Z],.094,.15);
   }
  }
 }
 const hayX=-3.4,hayZ=6.7,hayY=foot(hayX,hayZ);
 for(const [ox,oz] of [[-.5,-.7],[.7,-.9],[.44,.45],[-.59,.66]]){
  k.slab('wood',0x76644b,[hayX+ox,hayY+.57,hayZ+oz],[.38,1.11,.34]);
 }
 k.slab('stone',0xb5a062,[hayX,hayY+1.29,hayZ],[2.2,.82,2.18],[0,.14,.025]);
 const meshes=k.finish(group.name);
 for(const mesh of meshes.children){mesh.castShadow=!low;mesh.receiveShadow=true;}
 group.add(meshes);
 group.userData.metreFootprint={s:583,side:45.6,height:ridgeY};
 return group;
}
