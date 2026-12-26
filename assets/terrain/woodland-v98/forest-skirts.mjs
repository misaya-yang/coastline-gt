// The logging corridor retains clonal sword-fern patches and broadleaf scrub.
// Branchlets are fixed in world space. Each tuft follows its own point on the
// surveyed ground. Adjacent plants never share the orientation of a billboard.
import {alderCreek,alderWater} from '../alder-ridge.mjs';
import {alderLandingIsClear,alderOnLandingSpur} from '../alder-working-landing.mjs';
import {alderTimberClearings} from '../alder-timber.mjs';
import {alderOutwashAt,alderOutwashLandingAt} from '../alder-outwash-basin.mjs';
import {alderCedarCreekAt} from '../alder-cedar-creek.mjs';
import {forestHabitat,forestStemIndex} from '../forest-habitat.mjs';

const tau=2*Math.PI;
const clamp=x=>Math.min(1,Math.max(0,x));
const generator=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

// Mill, wheel, sorting shed and the timber access off the right verge.
// These are shared by the long and short alignments. The view from the
// left bank crosses the space in front of the wheel, not the entire glade.
function millAccess(s,d,margin){
 if(d>=0||s>197)return false;
 return ((s-115)/(34+margin))**2+((d+30)/(16+margin))**2<1||
   ((s-163)/(24+margin))**2+((d+24)/(9+margin))**2<1;
}

// The original timber stands are spaced for full-grown trees. Fill the
// sunlit margins and moist benches with uneven-age regeneration, following
// terrain contours instead of placing an equally wide row down each verge.
// Shorter members of a group share its parentage, not its exact orientation.
export function alderSuccession(track,ground,datum,landmarks,stems,low){
 const grand=track.layout==='grand',decks=alderTimberClearings(track);
 const mill=landmarks?.sawmill,taken=forestStemIndex();
 // The POI pack and forest finish independently. Derive the two reserve
 // centres from the same track offsets as region-poi, so which fetch
 // finishes first cannot change the regeneration pattern.
 function reserveAt(fraction,radius){
  const p=track.sample(fraction*track.length);
  const x=p.x+38*Math.cos(p.yaw),z=p.z-38*Math.sin(p.yaw);
  return {x,z,y:ground(x,z),s:track.project(x,z).s,radius};
 }
 const tower=reserveAt(.62,5),trestle=grand?null:reserveAt(.394,16);
 const approach=trestle&&tower?track.sample(trestle.s-90):null;
 function reserved(x,z,top,width){
  if(Math.hypot(tower.x-x,tower.z-z)<tower.radius+3+.33*width)return true;
  if(!approach)return false;
  if(Math.hypot(trestle.x-x,trestle.z-z)<trestle.radius+2+.30*width)return true;
  // Preserve the view across the classic timber trestle approach to the
  // fire tower. Stems below the viewing plane can still colonise the valley.
  const dx=tower.x-approach.x,dz=tower.z-approach.z;
  const t=((x-approach.x)*dx+(z-approach.z)*dz)/(dx*dx+dz*dz);
  return t>0&&t<1&&Math.hypot(x-approach.x-t*dx,z-approach.z-t*dz)<11+.42*width&&
   top>(approach.y+1.1)*(1.-t)+(tower.y+12)*t;
 }
 const conifers=[],riparian=[],ridge=[],outwash={},stream={},field={};
 for(const p of stems){
  if((p.distance??0)>220)continue;
  taken.add(p.x,p.z,Math.min(4.1,1.35+.093*p.height));
 }
 const waterFree=(x,z,y)=>{
  if(Math.abs(z-alderCreek(x))<19&&y<alderWater(x)+.98)return false;
  if(!grand)return true;
  if(alderOutwashAt(x,z,outwash).water>.09||alderCedarCreekAt(x,z,stream,field).stream>.10)return false;
  return !alderLandingIsClear(x,z)&&!alderOnLandingSpur(x,z,3)&&!alderOutwashLandingAt(x,z,5);
 };
 for(const side of [-1,1]){
  const cursor=generator(179032+side*3197);
  // Keep the survey of the established groves. The mill reach has a
  // separate regeneration age, extending across the start/finish seam.
  const regen=generator(810772+side*3041);
  const sections=[];
  for(let s=199;s<track.length-65;s+=11+cursor()*15)sections.push(s);
  for(let s=-65;s<199;s+=7+regen()*9)sections.push(s<0?track.length+s:s);
  for(const s of sections){
   const q=track.sample(s),sn=Math.sin(q.yaw),cs=Math.cos(q.yaw);
   const millReach=s<199||s>track.length-65;
   if(grand&&(s>4240&&s<4505||s>5060&&s<5200||s>5530&&s<5675))continue;
   // Alder poles colonise a broken fringe on the moist side of the
   // nearest cut. Unlike the nursery this thin layer follows drainage,
   // with whole dry runs left open to the stands across the valley.
   for(let band=0;band<(millReach?3:4);band++){
    const seed=Math.round(169.7*s)+band*15173+side*207;
    const random=generator(seed),edge=band===3,young=band===0||edge,back=band===2;
    const d=side*(edge?14.4+random()*5.3:young?14+random()*11:back?72+random()*99:30+random()*29);
    const x=q.x+cs*d,z=q.z-sn*d,y=ground(x,z);
    const habitat=forestHabitat(s,track.length,side,x,z);
    const dx=ground(x+4,z)-ground(x-4,z),dz=ground(x,z+4)-ground(x,z-4);
    const hollow=clamp(.51+.43*((ground(x+5,z)+ground(x-5,z)+ground(x,z+5)+ground(x,z-5))*.25-y));
    const wet=clamp(.74*hollow+.54*clamp(1.-Math.abs(z-alderCreek(x))/61));
    const grove=clamp(.28+.59*habitat.density+.26*wet+.12*Math.sin(.031*x+.039*z));
    if(edge&&.57*wet+.43*habitat.density+.16*Math.sin(.033*x-.057*z)<.35)continue;
    if(random()>grove+(young?.08:0)+(millReach?.38:0)||y>208)continue;
    const angle=(Math.hypot(dx,dz)<.22?random()*tau:Math.atan2(dz,dx)+Math.PI*.5)+(random()-.5)*.68;
    const along=Math.cos(angle),across=Math.sin(angle);
    const length=edge?5+random()*6:young?9+random()*8:back?32+random()*32:17+random()*11;
    const hardwood=edge||!back&&random()<(young?.30:.18)+.44*wet;
    const height=(edge?5.2+random()*4.5:young?6.4+random()*5.7:back?17+random()*16:10+random()*11)*habitat.height;
    const count=edge?6:young?10:back?18:13;
    for(let i=0;i<count;i++){
     const a=i*2.4+random(),r=Math.sqrt(random()),u=length*r*Math.cos(a),v=length*r*Math.sin(a)*.57;
     const px=x+along*u-across*v,pz=z+across*u+along*v;
     const age=.49+.39*random()+.25*(1.-r),ink=random(),yaw=tau*random();
     const broad=edge|| (hardwood?ink>.16:!back&&ink<.14);
     const h=broad?Math.min(13.4,Math.max(3.9,height*age*(.94+.21*wet))):Math.max(3.1,height*age);
     const w=h*(broad?1.04+.34*ink:.81+.26*ink);
     if(low&&i%2)continue;
     const distance=datum?.near?.(px,pz)?.d??Math.abs(track.project(px,pz).lateral);
     if(distance<track.width+5.9+.44*w||distance>215)continue;
     if(mill&&Math.hypot(px-mill.x,pz-mill.z)<31)continue;
     if(grand&&(Math.hypot(px-675,pz-155)<112||
         Math.hypot((px-74)/157,(pz-495)/62)<1||
         Math.hypot((px-796)/106,(pz+448)/115)<1))continue;
     const onRoad=s+(px-q.x)*sn+(pz-q.z)*cs;
     const station=millReach?(onRoad+track.length)%track.length:onRoad;
     if(millReach&&(millAccess(station,side*distance,.51*w)||
        side<0&&station>25&&station<155&&distance<Math.min(62,station*.38+4.5+.5*w)))continue;
     if(decks.some(([at,off,wd,len])=>((station-at)/(len+4))**2+((side*distance-off)/(wd+4))**2<1))continue;
     const py=ground(px,pz);
     if(!Number.isFinite(py)||py<(millReach||edge?9.1:11.5)||py>203||reserved(px,pz,py+h,w)||!waterFree(px,pz,py))continue;
     const root=Math.max(.22,.026*w);
     const a0=ground(px-root,pz),a1=ground(px+root,pz),b0=ground(px,pz-root),b1=ground(px,pz+root);
     if(Math.hypot(a0-a1,b0-b1)>2.14*root||!taken.add(px,pz,1.43+.185*w))continue;
     const place={x:px,z:pz,y:Math.min(py,a0,a1,b0,b1)-.062,s:station,lateral:side*distance,
      distance,height:h,yaw,young:h<14,old:h>20};
     if(broad){
      riparian.push({...place,aspect:w/h,species:'river',variant:i%3,watershed:true,edge,
       color:wet>.55?0xb7c999:0xc3c398});
     }else if(distance>109){
      ridge.push({...place,ink,kind:ink<.28?1:wet>.45?2:0,width:w,radius:Math.hypot(.56*h,.63*w)});
     }else{
      // Sheltered second growth fills the gap beneath the taller light-
      // demanding pines. Follow humid draws and the lee side of slopes
      // across both alignments, leaving dry gaps to the open pine forms.
      const lee=clamp(.27+.48*wet+.15*Math.sin(.033*x-.024*z)+.10*Math.cos(.062*z+.01*x));
      const sheltered=h>6.5&&(ink<lee||millReach&&h>11);
      const habit=sheltered?{interiorHemlock:Number(h>16&&ink<.42)}:
       {seedling:h<6?0:h<16?1+Number(ink>.44):3};
      conifers.push({...place,type:h>15?2:1,width:w,community:h<11?2:3,
       ...habit,color:young?0xa7bb9f:0xa3b3a1});
     }
    }
   }
  }
 }
 // Coppice returns along seep lines on the old harvest blocks. Search the
 // actual cross-section for a concave toe and grow a broken contour from it.
 // Leave crests, approach views, mill access and log landings uncovered.
 const swales=grand?[[543,958],[1750,1930],[2380,2750],[2920,3220],[3820,4120],
   [4520,4790],[5080,5750],[6280,6970],[7020,7350]]:
   [[191,446],[580,728],[915,1110],[1430,1690],[1735,1960],[1960,2076]];
 for(const [from,to] of swales)for(const side of [-1,1]){
  const cursor=generator(551487*from+side*911);
  for(let station=from+8;station<Math.min(track.length-32,to);station+=17+cursor()*24){
   const p=track.sample(station),c=Math.cos(p.yaw)*side,s=-Math.sin(p.yaw)*side;
   const random=generator((station*31581|0)+side*17117);
   let core=null;
   for(let i=0;i<8;i++){
    const r=track.width+11+i*5.46+random()*3.2;
    const x=p.x+r*c,z=p.z+r*s,y=ground(x,z);
    const inboard=ground(x-4*c,z-4*s),outboard=ground(x+4*c,z+4*s);
    const seep=(outboard+inboard)*.5-y;
    const slope=Math.abs(outboard-inboard)/8;
    const score=.78*seep+.32*random()-.72*slope-.008*r;
    if(y>11&&y<175&&slope<.87&&(!core||score>core.score))core={x,z,score};
   }
   if(!core||core.score<-.18&&random()>.45)continue;
   const {x,z}=core;
   const dx=ground(x+3,z)-ground(x-3,z),dz=ground(x,z+3)-ground(x,z-3);
   const angle=Math.atan2(dz,dx)+Math.PI*.5;
   const u=Math.cos(angle),v=Math.sin(angle);
   const cut=grand&&station>4980&&station<5730;
   const damp=clamp(.46+core.score+.24*Math.sin(.053*x+.041*z));
   const span=9+random()*16,amount=6+Math.floor(damp*7);
   for(let i=0;i<amount;i++){
    const run=(random()-.5)*span*1.72,cross=(random()-.5)*span*.58;
    const a=x+u*run-v*cross,b=z+v*run+u*cross;
    const py=ground(a,b),stock=random(),yaw=tau*random();
    const h=(4.2+10.4*stock)*(1.-.51*Math.abs(run)/span)*(cut?.81:1);
    const broad=random()<.24+damp*.53,w=h*(broad?1.04:.89);
    if(low&&i%2||py<10||py>190||!waterFree(a,b,py)||reserved(a,b,py+1.53*h,w))continue;
    const hit=track.project(a,b),distance=Math.abs(hit.lateral);
    if(distance<track.width+6.3+.49*w||distance>87)continue;
    if(mill&&Math.hypot(a-mill.x,b-mill.z)<31)continue;
    if(decks.some(([at,off,wd,len])=>((hit.s-at)/(len+4))**2+((hit.lateral-off)/(wd+4))**2<1))continue;
    const radius=.04*w+.1;
    const feet=[ground(a-radius,b),ground(a+radius,b),ground(a,b-radius),ground(a,b+radius)];
    if(Math.max(...feet)-Math.min(...feet)>1.65*radius||!taken.add(a,b,1.85+.21*w))continue;
    const site={s:hit.s,x:a,y:Math.min(py,...feet)-.07,z:b,distance,lateral:hit.lateral,
     height:h,young:true,yaw,recruit:true};
    if(broad)riparian.push({...site,species:'river',watershed:true,aspect:1.04,
     variant:i%3,color:damp>.46?0xb0c5a5:0xc8c791});
    else conifers.push({...site,community:2,width:w,type:stock>.43?1:0,color:0xb8c9b1});
   }
  }
 }
 return {conifers,riparian,ridge};
}

export function alderSkirtSites(track,ground,datum,landmarks,stems,low){
 const group={sword:[],brush:[]},grand=track.layout==='grand';
 const decks=alderTimberClearings(track),mill=landmarks?.sawmill;
 const occupied=new Set(),wash={},stream={},field={};
 function colony(s,side,x,z,radius,age,moisture,seed,skirt=false){
  const random=generator(seed);
  if(grand&&s>4270&&s<4486)return;
  const patch=clamp(.48+.32*Math.sin(.072*x+.044*z)+.26*Math.cos(.091*z-.038*x));
  const gap=clamp(.51+.32*Math.cos(.027*x-.037*z)+.25*Math.sin(.041*z+.15));
  const wet=clamp(.23+.25*age+.36*moisture+.33*patch);
  const millReach=s<198||s>track.length-65;
  if(random()>clamp(.25+.43*wet+.45*gap-.23*(1-patch)+(millReach?.27:skirt?.16:0)))return;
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
   const bush=(shade>.49+.23*wet||age<.18&&i%3===2)&&!(s<162&&side<0&&s>24);
   const height=(bush?.74+variation*1.19:.34+variation*.69)*size*(.74+.43*wet)*(skirt?1.22-.38*r/radius:1);
   if(occupied.has(k)||low&&i%3===2)continue;
   const d=datum.near(px,pz)?.d??Math.abs(track.project(px,pz).lateral);
   if(d<track.width+3.6+height*1.18||d>(low?37:52))continue;
   if(millReach&&millAccess(s,side*d,height))continue;
   if(mill&&Math.hypot(px-mill.x,pz-mill.z)<25)continue;
   if(grand&&(alderLandingIsClear(px,pz,true)||alderOnLandingSpur(px,pz,1.5)||
    alderOutwashLandingAt(px,pz,1.4)||alderOutwashAt(px,pz,wash).water>.12||
    alderCedarCreekAt(px,pz,stream,field).stream>.1))continue;
   if(decks.some(([at,off,w,l])=>((s-at)/(l+radius))**2+((side*d-off)/(w+2.5))**2<1))continue;
   const y=ground(px,pz);
   if(Math.abs(pz-alderCreek(px))<12&&y<alderWater(px)+.42)continue;
   const dx=ground(px+.50,pz)-ground(px-.50,pz),dz=ground(px,pz+.50)-ground(px,pz-.50);
   if(!Number.isFinite(y)||Math.hypot(dx,dz)>.82)continue;
   const layer=bush?'brush':'sword';
   const tint=bush?(variation>.60?0xcedeaf:0xa9c2ad):(shade>.36?0xd3d9a1:0xa9c6ab);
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
 // The fern edge reaches beyond individual root flares on the protected
 // side of a slope. Repeated contour beds converge in swales and open
 // out where the rocky crest sheds water. Their footprint is independent
 // of the road's lateral mesh samples and doesn't form parallel stripes.
 for(const side of [-1,1]){
  const drift=generator(197327+side*3317);
  for(let s=3;s<track.length;s+=6+13*drift()){
   const q=track.sample(s),sn=Math.sin(q.yaw),cs=Math.cos(q.yaw);
   const d=side*(track.width+5.8+12*drift()**1.4);
   const x=q.x+cs*d,z=q.z-sn*d,y=ground(x,z);
   const hollow=(ground(x+4,z)+ground(x-4,z)+ground(x,z+4)+ground(x,z-4))*.25-y;
   const wet=clamp(.43+1.1*hollow+.19*Math.sin(.081*x+.069*z));
   const slope=Math.hypot(ground(x+2,z)-ground(x-2,z),ground(x,z+2)-ground(x,z-2))*.25;
   if(slope>.89||wet<.18&&slope>.29)continue;
   const radius=4.7+4.1*wet,age=clamp(.28+.45*slope+.25*wet);
   const seed=Math.round(s*8189+side*6967);
   colony(s,side,x,z,radius,age,wet,seed,true);
   if(wet<.40||low)continue;
   const span=Math.min(10,radius*(.79+drift()));
   const shift=side*(.8+3.5*drift());
   colony(s+span,side,x+sn*span+cs*shift,z+cs*span-sn*shift,radius*.73,age,wet,seed+6983,true);
  }
 }
 // On the open inner bank, collect in shallow depressions along the toe.
 for(const side of [-1,1]){
  const random=generator(36298+side*131);
  const sections=[];
  for(let s=grand?153:150;s<track.length;s+=4.6+random()*7.1)sections.push([s,random()]);
  const bed=generator(48715+side*9281);
  for(let s=0;s<151;s+=2.7+bed()*4.2)sections.push([s,bed()]);
  for(const [s,r] of sections){
   const p=track.sample(s),d=side*(track.width+6.3+10.7*r**1.77);
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const hollow=.25*(ground(x+3,z)+ground(x-3,z)+ground(x,z+3)+ground(x,z-3))-ground(x,z);
   const wet=clamp(.52+hollow*1.35);
   colony(s,side,x,z,4.6+random()*4.1,.25,wet,Math.round(12135*s*side));
   // Extend the lower clonal patch across damp openings below the old
   // growth. Follow the contour and keep the hard clearances in colony().
   if(!low&&wet>.38&&Math.abs(d)>track.width+10.5){
    const foot=side*(track.width+6.4+1.9*wet);
    colony(s,side,p.x+Math.cos(p.yaw)*foot,p.z-Math.sin(p.yaw)*foot,
      3.8+2.1*wet,.09,wet,Math.round(76283*s*side));
   }
  }
 }
 return group;
}

// Accumulated sedges and bunchgrass at the ditch lip. Colonies grow in
// irregular, overlapping fans with both sun gaps and damp, taller pockets.
// Each bent blade has a tapered tip and a shaded base. The same mesh is
// instanced for short, matted tufts and for tall seed-bearing patches.
export function alderSedgeSites(track,ground,datum,landmarks){
 const sites=[],grand=track.layout==='grand',decks=alderTimberClearings(track),mill=landmarks?.sawmill;
 for(const side of [-1,1]){
  const rng=generator(61703+side*356);
  for(let s=0;s<track.length;s+=4.6+3.1*rng()){
   if(grand&&s>4281&&s<4490)continue;
   const q=track.sample(s),sn=Math.sin(q.yaw),cs=Math.cos(q.yaw);
   const d=side*(track.width+4.2+8.1*rng()**2);
   const x=q.x+cs*d,z=q.z-sn*d,y=ground(x,z);
   const water=clamp(.42+(ground(x+3,z)+ground(x-3,z)+ground(x,z+3)+ground(x,z-3))*.5-2*y);
   const opening=clamp(.50+.24*Math.sin(.077*x-.06*z)+.31*Math.cos(.18*x+.067*z));
   if(rng()>.40+.41*opening+.38*water)continue;
   // Moist bunchgrass follows the hollow, then trails into shorter,
   // sparser tufts on the outer gravel. A group has a footprint rather
   // than a line of equally isolated plants along the pavement.
   const length=3.6+6.8*rng(),yaw=q.yaw+.51*(rng()-.5),breadth=1.4+2.9*rng();
   const count=13+Math.round(21*water+9*opening);
   for(let i=0;i<count;i++){
    const r=Math.sqrt(rng()),a=2.4*i+rng();
    const u=length*r*Math.sin(a),v=breadth*r*Math.cos(a);
    const px=x+u*Math.sin(yaw)+v*Math.cos(yaw),pz=z+u*Math.cos(yaw)-v*Math.sin(yaw);
    const height=(.31+.49*rng()+.32*water+.16*opening)*(1.18-.51*r);
    const clear=datum.near(px,pz).d;
    if(clear<track.width+3.54+height*1.36||mill&&Math.hypot(px-mill.x,pz-mill.z)<24||
       millAccess(s+u,side*clear,height))continue;
    if(grand&&(alderLandingIsClear(px,pz)||alderOnLandingSpur(px,pz,.9)||alderOutwashLandingAt(px,pz,2)))continue;
    if(decks.some(([at,off,w,l])=>((s+u-at)/(l+1.5))**2+((side*clear-off)/(w+2))**2<1))continue;
    const bed=ground(px,pz);
    if(!Number.isFinite(bed)||Math.abs(pz-alderCreek(px))<12&&bed<alderWater(px)+.42)continue;
    const dx=ground(px+.5,pz)-ground(px-.5,pz),dz=ground(px,pz+.5)-ground(px,pz-.5);
    if(Math.hypot(dx,dz)>.91)continue;
    const tint=water>.43?0xc3d29c:opening>.53?0xe1c791:0xb0bc8e;
    sites.push({x:px,z:pz,y:bed-height*.14,scale:height,tint,yaw:tau*rng(),dx,dz,d:clear});
   }
  }
 }
 return sites;
}

export function alderSedgeMesh(T){
 const p=[],tint=[],uv=[],idx=[],random=generator(129951);
 // Taper every individual blade to a point. The old atlas rectangles
 // included unrelated dry shoot fragments at grazing camera angles.
 for(let i=0;i<24;i++){
  const a=i*2.39996+random()*.77,s=Math.sin(a),c=Math.cos(a);
  const inner=i/24,start=p.length/3,roll=(random()-.5)*1.12;
  const rise=.35+.54*inner+.29*random(),lean=(1.-inner)*(.55+.32*random())+.086;
  const root=(1.-inner)*.29,width=.022+.022*random();
  const dry=random(),pigment=[.106+.088*dry,.195+.029*dry,.053+.012*dry];
  for(const t of [0,.61,1]){
   const reach=root+lean*t*t;
   const light=.24+.91*t;
   for(const edge of t===1?[0]:[-1,1]){
    const k=edge*width*(1.-.44*t);
    p.push(c*reach-s*k,rise*t+.09*Math.sin(t*Math.PI)+roll*k,s*reach+c*k);
    tint.push(pigment[0]*light,pigment[1]*light,pigment[2]*light);
    uv.push(.5+.5*edge,t);
   }
  }
  idx.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4);
 }
 const g=new T.BufferGeometry();
 for(const [name,list,n] of [['position',p,3],['color',tint,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(list,n));
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingBox();
 return g;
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
