// Alder Mill: original, deterministic whorl skeletons. Both LODs share the same
// living boughs. Branchlets simplify with range; the tree doesn't change species.
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {harunaCedar,shadeHarunaCanopy} from './haruna-cedar.mjs';
const PI=Math.PI,TAU=2*PI,clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const species=[
 // crown start, crown radius/H, tiers, boughs/whorl, droop, tuft length, axial wind
 [.21,.371,16,7,.154,.88,.044], // mature redcedar: irregular skirts, trailing ends
 [.135,.279,15,6,.184,.97,.028], // younger, shade-tolerant cedar
 [.27,.364,15,7,.081,.89,.022], // mature Douglas-fir: open bole + lifting tips
 [.155,.306,17,6,.10,.94,.035], // younger Douglas-fir
];
function rand(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function mesh(T,p,n,c,u,idx){const g=new T.BufferGeometry();
 for(const [k,v,z] of [['position',p,3],['normal',n,3],['color',c,3],['uv',u,2]])g.setAttribute(k,new T.Float32BufferAttribute(v,z));
 g.setIndex(idx);g.computeBoundingBox();g.computeBoundingSphere();return g;}
const roots=new WeakMap(),tex=new WeakMap();
export const ALDER_SPECIES=['old redcedar','young redcedar','old Douglas-fir','young Douglas-fir'];
export function alderConifer(T,variant=0,far=false){return conifer(T,variant&3,far);}
export function sugiConifer(T,variant=0,far=false){return harunaCedar(T,variant&3,far);}
export function alderStandConifer(T,variant=0,far=false){return conifer(T,variant&3,far,true);}
function conifer(T,variant,far,stand=false){
 let all=roots.get(T);if(!all){all=new Map;roots.set(T,all);}const key=(variant+(stand?8:0))*2+Number(!!far);if(all.has(key))return all.get(key);
 const [base,spread,tiers,count,droop,fill,wind]=species[variant],rng=rand(8821+variant*1729),wood=[[],[],[],[],[]],leaf=[[],[],[],[],[]];
 const theta=rng()*TAU,bend=wind*(rng()<.5?-1:1),cleft=theta+1.85+variant*.96,
  spine=y=>[bend*(y*y+.21*Math.sin(6.9*y))+Math.max(0,y-.67)*(.05-.015*variant),y,.63*bend*Math.sin(y*5.4+.2)];
 const q=(y,idx)=>{const r=[.035,.026,.020,.014,.009,.0045,.0008][idx];return r*(.93+.2*spread);};
 const ringH=[-.022,.025,.12,.37,.62,.84,1.018],rings=far?6:9;
 for(let j=0;j<ringH.length;j++){
  const y=ringH[j],s=spine(y),r=q(y,j);
  for(let i=0;i<=rings;i++){const a=theta+i*TAU/rings,ca=Math.cos(a),sa=Math.sin(a),R=r*(1+(j<2?.21:.025)*Math.cos(5*a+.1*j));
   wood[0].push(s[0]+R*ca,y,s[2]+R*sa);wood[1].push(ca,.04,sa);wood[2].push(.79,.79,.72);wood[3].push(i/rings*2,(y+.022)*3.5);
   if(i&&j){const t=j*(rings+1)+i;wood[4].push(t-rings-2,t-1,t,t-rings-2,t,t-rings-1);}}
 }
 function limb(a,b,r){const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],len=Math.hypot(ax,ay,az)||1,x=ax/len,y=ay/len,z=az/len,hs=Math.hypot(x,z)||1;
  const ex=-z/hs,ez=x/hs,fx=y*ez,fz=-y*ex,fy=z*ex-x*ez,j=wood[0].length/3,N=far?3:4;
  for(let k=0;k<2;k++)for(let i=0;i<=N;i++){const p=k?b:a,R=k?r*.24:r,co=Math.cos(i*TAU/N),sn=Math.sin(i*TAU/N),nx=ex*co+fx*sn,ny=fy*sn,nz=ez*co+fz*sn;
   wood[0].push(p[0]+R*nx,p[1]+R*ny,p[2]+R*nz);wood[1].push(nx,ny,nz);wood[2].push(.60,.54,.46);wood[3].push(i/N,.19+k*.69);
   if(k&&i){const t=j+k*(N+1)+i;wood[4].push(t-N-2,t-N-1,t,t-N-2,t,t-1);}}
 }
 // Buttress roots merge into the bole above ground and end below its foot.
 // Both distance tiers retain the ground silhouette.
 for(let k=0;k<4;k++){
  const bearing=theta+k*1.437,rad=.075*(1+.17*Math.sin(theta+k*4.16)),co=Math.cos(bearing),si=Math.sin(bearing);
  limb(spine(k%2?.043:.059),[rad*co,-.031,rad*si],.022);
 }
 // Convex bent spray; 3D primaries carry independently pitched lateral fans.
 // Upward/outward normals approximate needles reflecting light through a volume.
 function spray(point,start,end,sw,fold,skew,tile,tint,bow,detail){
   const j=leaf[0].length/3,rows=detail?[0,.48,1]:[0,1],idx=leaf[4];let k=0;
   for(const v of rows){const r=start+(end-start)*v;
    for(const i of [-1,0,1]){const dx=i*sw*(.76+.22*Math.sin(PI*v)),p=point(r,skew*(v*v)+dx,-(Math.abs(i)*(fold*(.56+.43*Math.sin(PI*v))))+bow*Math.sin(PI*v));
      leaf[0].push(...p);const x=p[0],z=p[2],a=Math.hypot(x,z)||1,Y=.78-.18*v-.16*Math.abs(i),R=Math.sqrt(1-Y*Y);
      leaf[1].push(R*x/a,Y,R*z/a);
      const c=tint*(.62+.38*v)*(i?.93:1);leaf[2].push(c*.98,c,c*(.91+.05*v));
      leaf[3].push((tile+.024+.952*(.5+.5*i))/2,.014+.972*v);
    }if(k){const t=j+k*3;idx.push(t-3,t+1,t,t-3,t-2,t+1,t-2,t+2,t+1,t-2,t-1,t+2);}k++;
   }
 }
 let phase=theta;
 for(let j=0;j<tiers;j++){
  phase+=2.39996+(rng()-.5)*.90;const u=j/(tiers-.10),h=base+(1-base-.018)*u,alpha=clamp(1-u,0,1);
  const waist=Math.min(1,.78+u*1.9),width=spread*Math.pow(alpha,variant===2?.62:variant===1?.95:.78)*waist;
  const n=count-(u>.84?2:u>.64?1:0)+(rng()<.21?1:0);
  for(let i=0;i<n;i++){
   // Consume all layout variation before LOD-dependent decisions.
   const a=phase+(i+.58*(rng()-.5))*TAU/n,ca=Math.cos(a),sa=Math.sin(a),root=h+(.5-rng())*(1-base)/tiers*1.86;
   // Damage/gaps span neighboring limbs around a real compass direction, so
   // the contour has a wind face and not just a stack of symmetrical shelves.
   const shelter=.5+.5*Math.cos(a-cleft-.48*Math.sin(11*u)),notch=(.14+.16*(variant===2))*shelter**3*(.5+.5*Math.sin(11.7*u+variant)),
    p=spine(root),l=width*(.76+.43*rng())*(1+.096*Math.cos(a-theta+.38*j)-notch)*(stand&&variant===3?1.047:1),
    sway=(rng()-.5)*.59*l;
   const ink=rng(),dip=droop*Math.pow(alpha,.77)*(.57+.72*ink),
    lift=(variant>1?.52+.74*ink:.16+.52*ink)*dip;
   const shadow=.50+.32*rng()+.19*u,tile=rng()>.5?1:0,flip=rng()>.5?1:-1,split=.38+.15*rng(),offset=(.05+.13*rng())*l;
   const P=(s,lat,dy)=>{const t=s/l,zz=sway*t*t+lat;return[p[0]+ca*s-sa*zz,root-dip*t+lift*t*t+dy,p[2]+sa*s+ca*zz];};
   // Sporadic broken low limbs reveal interior branches; neither continuous
   // rings nor an even crop on all sides; decision is shared by both LODs.
   const broken=u<.66&&shelter>.46&&Math.sin(j*81.72+i*37.1+variant*.25)>(variant===2?.80:.92);
   if(broken){if(!far)limb(P(0,0,0),P(.38*l,0,-.018*alpha),.0035*alpha);continue;}
   const retainBranch=stand?u<.91&&(2*i+j)%5<2:j%3===0;
   if(!far||retainBranch)limb(P(0,0,0),P((stand?.88:.68)*l,0,0),(.0010+.0064*alpha)*(.6+.4*n/7));
   const sw=l*(.39+.10*fill)*(1+.15*Math.sin(j*.86+i*.67));
   // Asymmetric, pitched branchlets fill a volume around their supporting limb.
   // Far LOD retains the slant and fold of the main spray and widens it slightly.
   const tilt=flip*(.30+.57*ink),primary=(r,lat,dy)=>P(r,lat*.83,dy+lat*tilt);
   if(stand){
    // Whole Douglas-fir bough photographs would cover up to eight metres
    // on the mature whorls. Divide those boughs into attached sprays at
    // the scale of a few twigs. Tips, inner forks and cedar droop survive
    // the lower-detail tier without joining the leaf fans into a solid deck.
    const terminal=(r,lat,dy)=>P(r,lat*.84,dy+lat*tilt+.011*alpha);
    spray(terminal,.52*l,1.064*l,sw*.57,.015+.035*alpha,offset*flip*.39,tile,shadow,
     alpha*.021,!far);
    if(far&&(i+j)%2===0){
     const inner=(r,lat,dy)=>P(r,lat*1.06+sw*.26*flip,dy-lat*tilt-.013*alpha);
     spray(inner,-.045*l,.66*l,sw*.72,.014+.035*alpha,-flip*offset*.39,1-tile,shadow*.89,
      (variant<2?-.008:.017)*alpha,false);
    }else if(!far){
     const section=3+(u<.64?1:0);
     for(let k=0;k<section;k++){
      const side=(k%2===0?1:-1)*flip;
      const at=(k*.176+.06+Math.sin(j*1.8+i+k)*.032)*l;
      const reach=Math.min(.991*l,at+(.39+.09*Math.cos(k*2.35+j*.83))*l);
      const rib=side*sw*(.44+.25*Math.sin(1.3*k+i));
      const sag=alpha*(variant<2?.042+.014*Math.cos(j+k):.011+.027*Math.sin(j+i+k));
      const vane=(r,lat,dy)=>P(r,lat*.74+rib*(.25+.88*(r-at)/(reach-at)),
       dy+lat*side*(.54+.32*ink)-sag*(r-at)/(reach-at));
      limb(P(at,0,0),vane(reach,0,0),(.0024+.0019*alpha)*(1-.11*k));
      spray(vane,at,reach,sw*(.40+.074*Math.cos(i-k*2)),(.010+.018*alpha),
       .037*l*side,k%2?tile:1-tile,shadow*(.88+.06*k),
       (variant<2?-.015:.019)*alpha,k%2===0);
     }
     const inside=(r,lat,dy)=>P(r,lat*.70-sw*.29*flip,dy+lat*tilt+.030*alpha);
     spray(inside,-.06*l,.44*l,sw*.48,.016+.012*alpha,.041*l*flip,tile,shadow*.80,.012*alpha,false);
    }
    continue;
   }
   // Mature branches are several laterally stepped shoots. Keep the main
   // photogrammetric fan narrow at the highest tier so the outer crown
   // resolves as individual tips, with cavities between those shoots.
   spray(primary,-.09*l,1.06*l,sw*(far?1.19:1),(.018+.034*alpha)*Math.pow(alpha,.55),offset*flip*.92,tile,shadow,alpha*.020,!far);
   if(!far&&u<.93){
    for(const k of [-1,1]){
     const side=k*flip,sg=sw*.30*side;
     const second=(r,lat,dy)=>P(r,lat+sg+offset*(r/l-.32)*side,
      dy-(.022+.062*ink)*alpha*k+lat*side*.68);
     const start=split*l;
     const reach=.91+.09*k;
     spray(second,start,reach*l,sw*.72,.010+.024*alpha,.13*l*side,1-tile,
      shadow*(k===1?.94:1.10),(variant<2?-.014:.011)*alpha,false);
    }
   }
  }
 }
 // A short leader sitting above the final whorl prevents a sawn-off crown.
 const head=spine(1),leader=spine(.94);
 for(let s=0;s<3;s++){const co=Math.cos(theta+s*TAU/3),si=Math.sin(theta+s*TAU/3);
  const P=(r,l,d)=>[leader[0]+co*r-si*l,head[1]-.102+1.95*r+d,leader[2]+si*r+co*l];
  spray(P,0,.054,.020,.011,0,s&1,.88,0,false);}
 const result=[mesh(T,...wood),mesh(T,...leaf)];all.set(key,result);return result;
}
function coarse(T){const n=40,w=n*2,data=new Uint8Array(w*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<w;x++){const Y=(y+.5)/n,X=(x%n+.5)/n*2-1,shape=Math.pow(Math.max(0,Math.sin(PI*Y)),.68)*(.70+.12*Math.cos(24*Y+.8*(x/n|0)+X*6));
  const point=(y*w+x)*4,shade=(.70+.22*Math.sin(5*Y)+.08*Math.sin(x*7+y*2.3));
  data[point]=73*shade;data[point+1]=100*shade;data[point+2]=59*shade;data[point+3]=Math.abs(X)<shape?250:0;}
 const t=new T.DataTexture(data,w,n,T.RGBAFormat);t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true;return t;
}
export function alderNeedles(T){
 let r=tex.get(T);if(!r){const preview=coarse(T);r={preview,photo:null};tex.set(T,r);
 if(canLoadCoastal())r.photo=coastalTexture(T,'woodland-v98/bough.webp').catch(()=>null);}
 return r;
}
const forestTextures=new WeakMap();
export function alderForestNeedles(T){
 if(!canLoadCoastal())return Promise.resolve(null);
 if(!forestTextures.has(T)){
  const photo=coastalTexture(T,'woodland-v98/alder-needles.webp').catch(error=>{
   forestTextures.delete(T);
   console.warn('Alder Mill needle atlas unavailable',error);
   return alderNeedles(T).photo;
  });
  forestTextures.set(T,photo);
 }
 return forestTextures.get(T);
}
export function dressAlderNeedles(T,material,far=false,{sugi=false,day=false}={}){
 lightFoliage(T,material,sugi?{center:.56,spread:1.86,transmission:.105}:
  {center:.44,spread:2.25,transmission:.39});
 if(sugi){
  shadeHarunaCanopy(T,material,false,day);
  material.color.setRGB(.80,.87,.72);
  if(material.isMeshStandardMaterial)material.roughness=.99;
 }
 const r=alderNeedles(T);
 const apply=t=>{
  material.map=t;
  material.alphaTest=sugi?(far?.155:.255):(far?.19:.27);
  material.alphaToCoverage=!far;
  material.envMapIntensity=sugi?.19:.35;
  material.needsUpdate=true;
 };
 apply(r.preview);return r.photo?r.photo.then(t=>{if(t)apply(t);return !!t;}):Promise.resolve(false);
}
