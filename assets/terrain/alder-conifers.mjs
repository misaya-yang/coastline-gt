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
 const bole=[[.12,.020],[.37,.014],[.62,.009],[.84,.0045],[1.018,.0008]];
 // The living Alder buttresses flow out of a single trunk skin. The dull
 // bark near the bed wraps under the toe, including on the downhill side.
 const collar=[[-.064,.045,.019],[-.027,.039,.021],[-.004,.034,.017],
  [.020,.028,.010],[.049,.023,.0035],[.082,.021,.0008]];
 const flare=stand?(far?[collar[0],collar[2],collar[4]]:collar):[[-.022,.035],[.025,.026]];
 const profile=[...flare,...bole],rings=far?6:stand?12:9;
 function radius(j,a,lobe){
  const [,core,rib=0]=profile[j];
  const surface=stand?.032*Math.cos(5*a+.07*j):(j<2?.21:.025)*Math.cos(5*a+.1*j);
  return (core*(1+surface)+rib*lobe)*(.93+.2*spread);
 }
 for(let j=0;j<profile.length;j++){
  const [y]=profile[j],s=spine(y);
  for(let i=0;i<=rings;i++){
   const a=theta+(stand?i%rings:i)*TAU/rings,ca=Math.cos(a),sa=Math.sin(a);
   const lobe=(.5+.5*Math.cos(3.0*(a-theta)-.34))**2*(.79+.22*Math.cos(a-cleft));
   const R=radius(j,a,lobe),below=Math.max(0,j-1),above=Math.min(j+1,profile.length-1);
   const slope=stand&&j<flare.length?(radius(below,a,lobe)-radius(above,a,lobe))/(profile[above][0]-profile[below][0]):.04;
   const norm=stand?Math.hypot(1,slope):1,moss=stand?.24*clamp((.053-y)/.09,0,1)*(1-.34*lobe):0;
   wood[0].push(s[0]+R*ca,y,s[2]+R*sa);
   wood[1].push(ca/norm,slope/norm,sa/norm);
   wood[2].push(.79-.28*moss,.79-.12*moss,.72-.32*moss);
   wood[3].push(i/rings*2,(y+.022)*3.5);
   if(i&&j){const t=j*(rings+1)+i;wood[4].push(t-rings-2,t-1,t,t-rings-2,t,t-rings-1);}}
 }
 if(stand)for(let k=1;k<rings-1;k++)wood[4].push(0,k,k+1);
 function limb(a,b,r,taper=.24){const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],len=Math.hypot(ax,ay,az)||1,x=ax/len,y=ay/len,z=az/len,hs=Math.hypot(x,z)||1;
  const ex=-z/hs,ez=x/hs,fx=y*ez,fz=-y*ex,fy=z*ex-x*ez,j=wood[0].length/3,N=far?3:4;
  if(far&&stand){
   // The far boughs still reach the trunk. A single tip
   // replaces the end ring. The finest forks keep two folded faces.
   for(let i=0;i<=3;i++){
    const co=Math.cos(i*TAU/3),sn=Math.sin(i*TAU/3),nx=ex*co+fx*sn,ny=fy*sn,nz=ez*co+fz*sn;
    wood[0].push(...(i===3?b:[a[0]+r*nx,a[1]+r*ny,a[2]+r*nz]));
    wood[1].push(nx,ny,nz);wood[2].push(.6,.54,.46);wood[3].push(i/3,i===3?.86:.19);
    if(i<2||i===2&&r>.005)wood[4].push(j+i,j+(i+1)%3,j+3);
   }
   return;
  }
  for(let k=0;k<2;k++)for(let i=0;i<=N;i++){const p=k?b:a,R=k?r*taper:r,co=Math.cos(i*TAU/N),sn=Math.sin(i*TAU/N),nx=ex*co+fx*sn,ny=fy*sn,nz=ez*co+fz*sn;
   wood[0].push(p[0]+R*nx,p[1]+R*ny,p[2]+R*nz);wood[1].push(nx,ny,nz);wood[2].push(.60,.54,.46);wood[3].push(i/N,.19+k*.69);
   if(k&&i){const t=j+k*(N+1)+i;wood[4].push(t-N-2,t-N-1,t,t-N-2,t,t-1);}}
 }
 // Buttress roots merge into the bole above ground and end below its foot.
 // Both distance tiers retain the ground silhouette.
 for(let k=0;!stand&&k<4;k++){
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
 // A short dense sheath wraps the twig behind the photographed needle
 // tips. Its sides overlap in depth when the spray is viewed edge-on.
 function sheath(point,start,length,width,depth,tile,tint){
  const first=leaf[0].length/3;
  const profile=far?[[0,-.15,-.11],[.42,-.91,.05],[.54,.63,.04],[.40,-.08,.87],[1,.12,-.16]]:
   [[0,-.15,-.11],[.33,-.74,.05],[.69,-.61,.14],[1,.12,-.09],
    [.68,.44,.05],[.31,.52,-.05],[.30,-.13,.68],[.62,-.03,.57]];
  for(const [r,side,up] of profile){
   const [x,y,z]=point(start+r*length,side*width,up*depth),radius=Math.hypot(x,z)||1;
   leaf[0].push(x,y,z);
   leaf[1].push(x/radius*.55,.79,z/radius*.55);
   const light=tint*(.66+.26*r+.17*Math.max(0,up));
   leaf[2].push(light*.90,light,light*.87);
   leaf[3].push((tile+.50+.37*side)/2,-(.18+.64*r));
  }
  const sides=far?[0,1,3,0,3,2,1,4,3,3,4,2]:
   [0,1,6,0,6,5,1,2,6,2,7,6,2,3,7,3,4,7,4,5,7,5,6,7];
  for(const i of sides)leaf[4].push(first+i);
 }
 let phase=theta;
 for(let j=0;j<tiers;j++){
  phase+=2.39996+(rng()-.5)*.90;const u=j/(tiers-.10),alpha=clamp(1-u,0,1);
  const step=stand ? .014*Math.sin(j*1.93+variant)*Math.sin(PI*u) : 0;
  const h=base+(1-base-.018)*u+step;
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
   if(broken){
    if(stand){
     const snap=(.30+.15*ink)*l,bend=-.017*alpha;
     const fork=P(snap,offset*.21,bend);
     limb(P(0,0,0),fork,.0042*alpha);
     if(!far){
      limb(fork,P(.61*l,-.23*offset,bend-.030*alpha),.0021*alpha);
      limb(fork,P(.47*l,.79*offset,bend+.021*alpha),.0019*alpha);
      limb(fork,P(.53*l,.52*offset,bend+.009*alpha),.00125*alpha);
     }
    }else if(!far)limb(P(0,0,0),P(.38*l,0,-.018*alpha),.0035*alpha);
    continue;
   }
   const diameter=(.0010+.0064*alpha)*(.6+.4*n/7);
   if(!stand&&(!far||j%3===0))limb(P(0,0,0),P(.68*l,0,0),diameter);
   const sw=l*(.39+.10*fill)*(1+.15*Math.sin(j*.86+i*.67));
   // Asymmetric, pitched branchlets fill a volume around their supporting limb.
   // Far LOD retains the slant and fold of the main spray and widens it slightly.
   const tilt=flip*(.30+.57*ink),primary=(r,lat,dy)=>P(r,lat*.83,dy+lat*tilt);
   if(stand){
    // Whole Douglas-fir bough photographs would cover up to eight metres
    // on the mature whorls. Divide those boughs into attached sprays at
    // the scale of a few twigs. Tips, inner forks and cedar droop survive
    // the lower-detail tier without joining the leaf fans into a solid deck.
    const drooping=variant<2;
    // The weight of a cedar bends its supporting wood, not just the
    // needles. Share the two actual segments with every sprout growing
    // on them. A straight spar used to poke out between the hanging fans.
    const crotch=drooping?.49:.41,tip=.79;
    const curve=t=>{
     const load=alpha*(drooping?-.042*Math.sin(1.75*t):.035*t*t)*(.7+.40*ink);
     const drape=drooping?-.088*l*t:.103*l*ink*t*t;
     return P(t*l,0,load+.042*l*Math.sin(7*t+i)*t+drape);
    };
    const hinge=curve(crotch),spur=curve(tip);
    if(far)limb(p,hinge,diameter);
    else{
     limb(p,hinge,diameter,.55);
     limb(hinge,spur,diameter*.55);
    }
    const axis=(r,lat,dy)=>{
     const t=r/l;
     if(t>tip){
      const end=curve(t);
      return [end[0]-sa*lat,end[1]+dy,end[2]+ca*lat];
     }
     const inner=t<crotch,a=inner?p:hinge,b=inner?hinge:spur;
     const f=inner?t/crotch:(t-crotch)/(tip-crotch);
     return [a[0]+(b[0]-a[0])*f-sa*lat,a[1]+(b[1]-a[1])*f+dy,a[2]+(b[2]-a[2])*f+ca*lat];
    };
    const terminal=(r,lat,dy)=>axis(r,lat*.91,dy+lat*tilt);
    spray(terminal,(far?.015:crotch)*l,1.064*l,sw*(far?1.04:drooping?.63:.69),.016+.053*alpha,offset*flip*.36,tile,shadow,
     alpha*(drooping?.019:.033),!far);
    if(far&&(i+j)%2===0){
     const inner=(r,lat,dy)=>axis(r,lat+sw*.19*flip,dy-lat*tilt-.004*alpha);
     sheath(inner,.08*l,.89*l,sw*1.17,alpha*(drooping?.097:.081),1-tile,shadow*.91);
    }else if(!far){
     const section=3+(u<.64?1:0);
     for(let k=0;k<section;k++){
      const side=(k%2===0?1:-1)*flip;
      const at=(k*.176+.06+Math.sin(j*1.8+i+k)*.032)*l;
      const reach=Math.min(.991*l,at+(.39+.09*Math.cos(k*2.35+j*.83))*l);
      const rib=side*sw*(.44+.25*Math.sin(1.3*k+i));
      const sag=alpha*(variant<2?.042+.014*Math.cos(j+k):.011+.027*Math.sin(j+i+k));
      const vane=(r,lat,dy)=>axis(r,lat*.74+rib*1.13*(r-at)/(reach-at),
       dy+lat*side*(.54+.32*ink)-sag*(r-at)/(reach-at));
      // Where wind exposes a crotch, keep its short secondary in wood.
      if(k===0&&(i+j)%5===0)limb(axis(at,0,0),vane(at+.73*(reach-at),0,0),.0021+.0016*alpha);
      spray(vane,at,reach,sw*(.40+.074*Math.cos(i-k*2)),(.010+.018*alpha),
       .037*l*side,k%2?tile:1-tile,shadow*(.88+.06*k),
       (variant<2?-.015:.019)*alpha,k%2===0);
      if(k===0||k===2&&u<.76){
       const tuft=(r,lat,dy)=>vane(r,lat*.82,dy-.019*alpha*side);
       sheath(tuft,at,(reach-at)*1.11,sw*(drooping?.42:.39),alpha*(drooping?.045:.038),
        k===0?tile:1-tile,shadow*(k===0?.88:1.06));
      }
     }
     const inside=(r,lat,dy)=>axis(r,lat*.70-sw*.29*flip,dy+lat*tilt+.030*alpha);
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
// Haruna's shorter hinoki fronds keep their registered atlas. Long
// lateral boughs in the temperate forest have secondary branches.
const firTextures=new WeakMap(),lateralTextures=new WeakMap();
function sprayMap(T,cache,file){
 if(!canLoadCoastal())return Promise.resolve(null);
 if(!cache.has(T)){
  const photo=coastalTexture(T,file).catch(error=>{
   cache.delete(T);
   console.warn('Fir sprays unavailable',file,error);
   return null;
  });
  cache.set(T,photo);
 }
 return cache.get(T);
}
export const alderFirSprays=T=>sprayMap(T,firTextures,'woodland-v98/fir-sprays.webp');
export const alderFirLaterals=T=>sprayMap(T,lateralTextures,'woodland-v98/fir-laterals.webp');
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
 const r=sugi?{preview:coarse(T),photo:alderFirSprays(T)}:alderNeedles(T);
 const apply=t=>{
  material.map=t;
  material.alphaTest=sugi?(far?.30:.36):(far?.19:.27);
  material.alphaToCoverage=!far;
  material.envMapIntensity=sugi?.19:.35;
  material.needsUpdate=true;
 };
 apply(r.preview);return r.photo?r.photo.then(t=>{if(t)apply(t);return !!t;}):Promise.resolve(false);
}
