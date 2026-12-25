// The logging corridor retains clonal sword-fern patches and broadleaf scrub.
// Branchlets are fixed in world space. Each tuft follows its own point on the
// surveyed ground. Adjacent plants never share the orientation of a billboard.
import {alderCreek,alderWater} from '../alder-ridge.mjs';
import {alderLandingIsClear,alderOnLandingSpur} from '../alder-working-landing.mjs';
import {alderTimberClearings} from '../alder-timber.mjs';

const tau=2*Math.PI;
const clamp=x=>Math.min(1,Math.max(0,x));
const generator=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

export function alderSkirtSites(track,ground,datum,landmarks,stems,low){
 const group={sword:[],brush:[]},grand=track.layout==='grand';
 const decks=alderTimberClearings(track),mill=landmarks?.sawmill;
 const occupied=new Set();
 const stationMin=grand?153:150;
 function colony(s,side,x,z,radius,age,moisture,seed){
  const random=generator(seed);
  if(s<stationMin||s>track.length-38||grand&&s>4270&&s<4486)return;
  const patch=clamp(.48+.32*Math.sin(.072*x+.044*z)+.26*Math.cos(.091*z-.038*x));
  const gap=clamp(.51+.32*Math.cos(.027*x-.037*z)+.25*Math.sin(.041*z+.15));
  const wet=clamp(.23+.25*age+.36*moisture+.33*patch);
  if(random()>clamp(.25+.43*wet+.45*gap-.23*(1-patch)))return;
  const dx=ground(x+1,z)-ground(x-1,z),dz=ground(x,z+1)-ground(x,z-1);
  const angle=Math.atan2(dz,dx)+Math.PI*.5+(random()-.5)*.85;
  const u=Math.cos(angle),v=Math.sin(angle),size=.67+random()*.65;
  const count=Math.round(6+7*wet+5*gap);
  for(let i=0;i<count;i++){
   const a=i*2.399963+random()*.73;
   const r=radius*Math.sqrt(.05+.93*random());
   const along=Math.cos(a)*r,cross=Math.sin(a)*r*.57;
   const px=x+along*u-cross*v,pz=z+along*v+cross*u;
   const k=Math.floor(px/1.04)+Math.floor(pz/1.04)*4096;
   const shade=random(),variation=random(),yaw=random()*tau;
   const bush=shade>.57+.18*wet||age<.18&&i%3===2;
   const height=(bush?.68+variation*.82:.33+variation*.59)*size*(.74+.43*wet);
   if(occupied.has(k)||low&&i%3===2)continue;
   const d=datum.near(px,pz)?.d??Math.abs(track.project(px,pz).lateral);
   if(d<track.width+3.6+height*1.18||d>(low?37:52))continue;
   if(mill&&Math.hypot(px-mill.x,pz-mill.z)<25)continue;
   if(grand&&(alderLandingIsClear(px,pz,true)||alderOnLandingSpur(px,pz,1.5)))continue;
   if(decks.some(([at,off,w,l])=>((s-at)/(l+radius))**2+((side*d-off)/(w+2.5))**2<1))continue;
   const y=ground(px,pz);
   if(Math.abs(pz-alderCreek(px))<12&&y<alderWater(px)+.42)continue;
   const dx=ground(px+.50,pz)-ground(px-.50,pz),dz=ground(px,pz+.50)-ground(px,pz-.50);
   if(!Number.isFinite(y)||Math.hypot(dx,dz)>.82)continue;
   const layer=bush?'brush':'sword';
   const tint=bush?(variation>.60?0xd3d0a6:0xb9c7a5):(shade>.36?0xb4c28f:0x94b296);
   group[layer].push({x:px,z:pz,y:y-.106*height,dx,dz,scale:height,tint,shade:.31+.50*age,yaw,d});
   occupied.add(k);
  }
 }
 // Sheltered runs wrap existing trunks and wet understory; leave the
 // pole-timber and the clearcut interiors open to the distant ridges.
 for(const p of stems){
  if(p.height<3||p.s===undefined||p.lateral===undefined||Math.abs(p.lateral)>47)continue;
  const seed=Math.imul(Math.floor(p.x*13.7),38179)^Math.imul(Math.floor(p.z*8.6),52967);
  const age=clamp(p.height/27),shade=p.species==='river'?1:age*.83;
  colony(p.s,Math.sign(p.lateral),p.x,p.z,3.6+4.6*age,age,shade,seed);
 }
 // On the open inner bank, collect in shallow depressions along the toe.
 for(const side of [-1,1]){
  const random=generator(36298+side*131);
  for(let s=stationMin;s<track.length;s+=5.8+random()*8.4){
   const p=track.sample(s),d=side*(track.width+7+11*random()**1.6);
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const hollow=.25*(ground(x+3,z)+ground(x-3,z)+ground(x,z+3)+ground(x,z-3))-ground(x,z);
   const wet=clamp(.52+hollow*1.35);
   colony(s,side,x,z,4.6+random()*4.1,.25,wet,Math.round(12135*s*side));
  }
 }
 return group;
}

export function alderSkirtMesh(T,bush,low){
 const pos=[],uv=[],tint=[],indices=[],random=generator(bush?54329:25397);
 const fronds=low?8:bush?11:14;
 // Four photographed leaf clusters; the left, middle and outer fronds in
 // Fern 02 occupy separate irregular columns of its source atlas.
 const fern=[[.144,.065,.034,.896],[.388,.062,.224,.982],[.786,.050,.044,.896]];
 function stem(x,y,z,a,reach,rise,droop,w,tile,roll){
  const i0=pos.length/3,c=Math.cos(a),s=Math.sin(a),steps=low?2:bush?2:4;
  const [u,width,bottom,top]=bush?[(tile+.5)/4,.119,.02,.98]:fern[tile%3];
  for(let j=0;j<=steps;j++){
   const t=j/steps;
   const d=reach*(.30*t+.70*t*t),h=rise*t+droop*t*(1-t);
   const light=.55+.61*t+.07*random();
   for(const k of [-1,1]){
    const across=w*k*(.77+.28*Math.sin(Math.PI*t));
    pos.push(x+c*d-s*across,y+h+across*(roll+.24*t),z+s*d+c*across);
    uv.push(u+width*k,bottom+(top-bottom)*t);
    tint.push(.98*light,light,light*.89);
   }
   if(j){
    const k=i0+(j-1)*2;
    indices.push(k,k+1,k+2,k+2,k+1,k+3);
   }
  }
 }
 for(let i=0;i<fronds;i++){
  const a=i*2.399963+random()*.48,t=i/fronds;
  const r=(.84+.56*random())*(1-.61*t),y=.38+.41*t+.25*random();
  const roll=(random()-.5)*.98;
  if(bush){
   stem(0,0,0,a,r,y,.32,.36,i%4,roll);
   if(!low||i%2===0){
    const step=.55;
    const d=r*(.30*step+.70*step*step);
    stem(d*Math.cos(a),y*step+.079,d*Math.sin(a),a+(i%2?-1:1)*1.06,
     r*.71,.32+.24*random(),.23,.31,(i+1)%4,-roll);
   }
  }else{
   stem(0,0,0,a,r,y*.68,1.9+.61*random(),.174,i%3,roll);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();
 // Catch sky light across the volume of the fronds. A broad frond is
 // translucent and does not have a completely unlit lower surface.
 const normals=geometry.attributes.normal,v=new T.Vector3();
 for(let i=0;i<normals.count;i++){
  v.fromBufferAttribute(normals,i);
  if(v.y<0)v.negate();
  v.y+=.41;v.normalize();
  normals.setXYZ(i,v.x,v.y,v.z);
 }
 return geometry;
}
