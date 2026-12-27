import {installBeddedEscarpments} from './bedded-escarpments.mjs';

// Each cut follows the exposed side of a different reach of the extended
// survey. Station, side (+ is driver left), setback, strike width, footprint
// depth, maximum rise, local strike rotation and bed type, in world units.
const shelves=[
 ['Claron gate',1082,1,57,83,31,17,-.07,'red'],
 ['North buttress',1188,1,67,84,35,14,-.14,'red'],
 ['Juniper headland',1536,-1,68,113,45,16,.07,'red'],
 ['East varnish cut',4292,-1,54,109,38,19,-.05,'dark'],
 ['East jointed flank',4385,-1,64,78,45,17,.17,'dark'],
 ['Chalk apron',5210,1,61,82,37,17,-.10,'chalk'],
 ['Chalk dip slope',5315,1,65,80,38,13,.14,'chalk'],
 ['South rim front',5646,-1,65,82,39,23,-.13,'dark'],
 ['South rim buttress',5750,-1,71,109,43,21,.19,'dark'],
 ['South rim inner rail',5708,1,55,89,37,13,.12,'red'],
 ['Dry creek bench',6610,1,82,87,38,24,.11,'chalk'],
 ['Southern outlier',6757,-1,126,139,83,47,.21,'chalk'],
 null, // Salt Pan north remnant now uses its surveyed strike section.
 ['Salt Pan detached table',7635,-1,185,172,110,54,-.18,'chalk'],
 ['Salt Pan wash bank',7626,1,82,101,62,26,.18,'red'],
 ['White stratum',5204,-1,50,82,34,15,.09,'chalk'],
 ['Dry basin west spur',6742,1,136,124,84,37,.30,'red'],
 ['Dry basin outer bench',6639,-1,92,113,64,46,-.13,'chalk'],
 ['Middle Flat caliche shelves',1996,-1,59,81,33,8.7,-.18,'chalk'],
 ['Middle Flat exposed sandstone',2047,1,67,109,43,13.4,.23,'red'],
 ['Salt Pan split brow',7490,-1,61,87,53,17.4,-.25,'red'],
 ['Salt Pan scoured lower contact',7531,1,52,89,41,19.7,.29,'dark']
];

const beds={
 red:{
  // A broad lower talus and interlocking, short resistant ribs.
  section:[[-.70,0],[-.55,.06],[-.38,.16],[-.31,.29],[-.33,.41],[-.22,.49],
   [-.11,.52],[-.14,.65],[-.035,.73],[-.04,.86],[.095,.95],[.22,1],
   [.38,.89],[.57,.55],[.75,.19],[.93,0]],
  lower:[.408,.219,.119],upper:[.502,.274,.151],joint:.26,dip:.060
 },
 dark:{
  // Thick basal ledges and hard, varnished ribs over shallow recesses.
  section:[[-.63,0],[-.47,.065],[-.30,.15],[-.22,.28],[-.25,.44],[-.135,.47],
   [-.115,.52],[-.17,.70],[-.04,.74],[-.015,.83],[-.026,.93],[.13,1],
   [.32,.93],[.56,.57],[.74,.19],[.92,0]],
  lower:[.304,.143,.082],upper:[.369,.175,.105],joint:.40,dip:.042
 },
 chalk:{
  // Friable gypsum beds, small shelves and a wider tongue of deposited fines.
  section:[[-.83,0],[-.61,.05],[-.44,.13],[-.32,.26],[-.25,.33],[-.27,.43],
   [-.175,.53],[-.11,.56],[-.129,.69],[-.047,.76],[.06,.89],[.15,1],
   [.37,.96],[.62,.71],[.81,.30],[.97,0]],
  lower:[.451,.292,.191],upper:[.587,.405,.276],joint:.16,dip:.024
 }
};

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{
 const q=clamp((x-a)/(b-a),0,1);
 return q*q*(3-2*q);
};

function rimFrame(track,station,side,offset,strike){
 const road=track.sample(station);
 const east=Math.cos(road.yaw),north=-Math.sin(road.yaw);
 const x=road.x+east*side*offset,z=road.z+north*side*offset;
 const ux=Math.sin(road.yaw+strike),uz=Math.cos(road.yaw+strike);
 return (u,v)=>[x+ux*u+side*uz*v,z+uz*u-side*ux*v];
}

// Planar joint offsets persist through successive beds. The former
// row-index wave displaced alternate sections in opposite directions
// and made a regular row of teeth below the playa.
function blockOffset(u,seed){
 const i=Math.floor(u),t=smooth(.16,.85,u-i);
 function hash(k){
  const v=Math.imul(k+seed,0x2d51f58d);
  return (Math.imul(v^(v>>>16),0x476ba34d)>>>0)/2147483648-1;
 }
 return mix(hash(i),hash(i+1),t);
}

function buildRim(T,{site,track,ground,datum,low,material,index}){
 const [name,station,side,offset,width,depth,rise,strike,lithology]=site;
 const style=beds[lithology],world=rimFrame(track,station,side,offset,strike);
 const original=style.section;
 const section=low?original:original.flatMap((a,i)=>{
  const b=original[i+1];
  return b?[a,[mix(a[0],b[0],.57),mix(a[1],b[1],.57)]]:[a];
 });
 const scoured=station>=7400&&station<=7660||station>1900&&station<2200;
 const isolated=offset>94;
 const columns=low?(isolated?27:16):isolated?86:scoured?67:39,rows=section.length;
 const summit=ground(...world(0,depth*.18));
 const p=[],col=[],curve=[],runoff=[],indices=[];
 for(let i=0;i<=columns;i++){
  const t=2*i/columns-1,reach=t*width*.5;
  const extent=t<0?.48:.69;
  const edge=1-smooth(extent,1,Math.abs(t));
  // Fold along the road cut. Joint locations are shared by all beds while
  // cap-fragment size and the softer ledge horizons change in each cross section.
  const joint=(.55*Math.sin(14.7*t+index*.97)+.29*Math.sin(33.11*t+index*.61)+.16*Math.sin(57.6*t-index));
  const split=smooth(.17,.93,joint);
  const incised=(.13*Math.sin(9.6*t+index*.84)+.094*Math.sin(23*t-1.2*index));
  const block=isolated?1.01+.37*incised:.91+incised;
  const toe=.62*Math.sin(4.2*t+index)+.38*Math.sin(12.4*t-2.1*index);
  for(let j=0;j<rows;j++){
   const [cross,altitude]=section[j],crest=smooth(.60,.99,altitude);
   const cleft=split*(.29+.71*smooth(.11,.5,altitude))*(1-.62*crest);
   const slab=blockOffset((reach+6*altitude)/16,index*27);
   const crack=blockOffset((reach-4*altitude)*.183,index*7);
   const step=blockOffset(altitude*5.2,index*9);
   const detail=(scoured||isolated)?edge*altitude*(1-altitude)*(.44*slab+.29*crack+.16*step):0;
   const recession=.19*style.joint*cleft+.10*toe*(1-altitude)+
     (isolated?.052*slab+.021*crack+.029*step:.022*Math.sin(1.6*j+19.6*t))+.042*detail;
   const [x,z]=world(reach+edge*1.1*Math.sin(j*.67+7.1*t),depth*(cross+edge*recession));
   if(datum.near(x,z).d<track.width+9)return null;
   const h=ground(x,z),burial=.86+(1-edge)*.84;
   const capPitch=summit+.042*reach;
   const floor=isolated?mix(h,capPitch,.76*crest*edge):h;
   // No sealed seam above grade. Both long ends and the whole back/toe
   // perimeter pass beneath the actual drawn terrain.
   const dip=style.dip*reach;
   const lift=rise*altitude*edge*block+edge*smooth(.21,.64,altitude)*dip;
   const incision=lift*cleft*(.12+.60*style.joint);
   const pluck=isolated?edge*crest*rise*(.077*slab-.12*smooth(.35,.81,crack)):0;
   const y=floor+lift-incision-burial+detail*rise*.46+pluck;
   p.push(x,y,z);
   const bedTint=.87+.14*Math.sin(15.6*altitude+.064*reach)+.10*toe;
   const br=bedTint*(1-.30*cleft);
   const capPigment=.45*crest+.24*smooth(.29,.48,altitude)*(1-smooth(.65,.83,altitude));
   for(let c=0;c<3;c++)col.push(mix(style.lower[c],style.upper[c],capPigment)*br);
   curve.push(.13*cleft-.27*crest+.11*Math.sin(24*altitude)*edge);
   runoff.push(.54*cleft*edge,.46*edge*(1-smooth(.03,.30,altitude)));
   if(i>0&&j>0){
    const a=(i-1)*rows+j-1,b=a+rows,c=a+1,d=b+1;
    if(side<0)indices.push(a,c,b,b,c,d);
    else indices.push(a,b,c,b,d,c);
   }
  }
 }
 const g=new T.BufferGeometry();
 for(const [name,values,size] of [
  ['position',p,3],['color',col,3],['landformCurvature',curve,1],['arroyos',runoff,2]
 ])g.setAttribute(name,new T.Float32BufferAttribute(values,size));
 g.setAttribute('ridgeLight',new T.Uint8BufferAttribute(new Uint8Array(curve.length*2).fill(255),2,true));
 g.setIndex(indices);
 g.computeVertexNormals();
 g.computeBoundingBox();
 g.computeBoundingSphere();
 const mesh=new T.Mesh(g,material);
 mesh.name='Painted Rim / '+name;
 mesh.userData.station=station;
 mesh.receiveShadow=true;
 // The whole-route depth survey includes these fixed shelves. Casting
 // again in the following shadow camera clips their long shadows at its
 // moving rectangular boundary across the asphalt.
 return mesh;
}

// Asymmetric blocks recovered from the real scans, fitted at selected
// slip planes between the continuous beds and talus. Source texture charts
// stay intact. Open backs and side boundaries are seated into terrain.
function installSlab(T,{group,track,datum,ground,low,resources,materials,variant,station,side,offset,
                       angle,lithology,scale,label,burial=1.13,alignment=track}){
 const world=rimFrame(alignment,station,side,offset,angle);
 const [anchorX,anchorZ]=world(0,0);
 const r=resources[variant],geometry=r.geometry.clone(),p=geometry.attributes.position;
 const color=new Float32Array(p.count*3);
 const max=geometry.boundingBox.max,anchor=ground(anchorX,anchorZ);
 let raised=0;
 for(let i=0;i<p.count;i++){
  const u=p.getX(i),v=p.getZ(i),w=p.getY(i),[x,z]=world(u*scale,-v*scale);
  if(datum.near(x,z).d<track.width+8){
   geometry.dispose();
   return;
  }
  const h=ground(x,z),sideFall=smooth(.67,.97,Math.abs(u)/max.x);
  const back=1-smooth(-.07,.15,v);
  const heel=Math.max(sideFall,back,alignment!==track?1-smooth(.015,.11,w):0);
  const trace=ground(...world(u*scale,0))-anchor;
  const slab=anchor+.62*trace+w*scale*(lithology==='dark'?.72:.71)-burial;
  const y=mix(slab,Math.min(slab,h-.71),heel);
  p.setXYZ(i,x,y,z);
  if(y>h+.30)raised++;
  const tone=.79+.21*smooth(.08,1.7,y-h);
  color[i*3]=tone*(lithology==='chalk'?1.27:.98);
  color[i*3+1]=tone*(lithology==='chalk'?1.25:.91);
  color[i*3+2]=tone*(lithology==='chalk'?1.19:.88);
 }
 if(raised<p.count*.11){
  geometry.dispose();
  return;
 }
 geometry.setAttribute('color',new T.BufferAttribute(color,3));
 geometry.computeVertexNormals();
 geometry.computeBoundingBox();
 geometry.computeBoundingSphere();
 const mesh=new T.Mesh(geometry,materials[variant]);
 mesh.name=label;
 mesh.receiveShadow=true;
 mesh.castShadow=!low;
 group.add(mesh);
}

const slips=[
 [0,0,7,23],[1,1,-9,19],[3,0,-13,34],[4,1,7,24],[5,1,8,25],
 [6,0,-5,29],[7,0,-10,33],[8,1,12,18],[9,1,5,20],
 [10,0,17,26],[14,0,-11,27],[15,1,6,24]
];

// Meter-scale detached faces seated below the breach in the source bed.
// A few substantial blocks interrupt the talus and widen into the existing
// flash-wash fans. Their two side/back scars stay under the surveyed ground.
const rockfall=[
 [2999,1,28,-.35,'red',1,9.6,.64],
 [4997,1,29,-.27,'chalk',0,13.8,1.05],
 [5015,-1,27,.32,'dark',1,11.1,.91],
 [5184,-1,28,.19,'red',0,18.4,1.28],
 [5413,-1,28,-.25,'dark',1,10.8,1.41],
 [5442,-1,38,-.52,'dark',0,14.0,1.42],
 [5695,1,26,-.14,'red',1,10.7,.86],
];

export function installGrandRedMesaCuts(T,group,{track,datum,ground,low,rockMaterial,resources,materials,chalk}){
 if(track.layout!=='grand'||!rockMaterial)return;
 const placed=new Set();
 shelves.forEach((site,index)=>{
  if(!site)return;
  if(low&&[1,4,6,9,14,16].includes(index))return;
  const mesh=buildRim(T,{site,track,ground,datum,low,material:rockMaterial,index});
  if(mesh){
   group.add(mesh);
   placed.add(index);
  }
 });
 installBeddedEscarpments(T,group,{track,datum,ground,low,material:rockMaterial});
 for(const [index,variant,slide,view] of slips){
  if(!placed.has(index)||low&&index%3===2)continue;
  const [,station,side,setback,,depth,,strike,lithology]=shelves[index];
  installSlab(T,{group,track,datum,ground,low,resources,materials,variant,lithology,side,
   station:station+slide,offset:setback-.47*depth,angle:strike+.19,scale:view,label:'Painted Rim / fallen bed '+station});
 }
 for(const [station,side,offset,angle,lithology,variant,scale,burial] of rockfall){
  if(chalk&&(station===5413||station===5442))continue;
  installSlab(T,{group,track,datum,ground,low,resources,materials,lithology,variant,
   station,side,offset,angle,scale,burial,label:'Painted Rim / detached rockfall '+station});
 }
 const shelf=track.branchById?.get('painted-shelf');
 // Only the joint facing the saddle breaks through the upper fill.
 if(shelf)installSlab(T,{group,track,datum,ground,low,resources,materials,alignment:shelf,
  station:166,side:-1,offset:18.9,angle:-.18,variant:1,scale:12.5,burial:1.57,
  lithology:'dark',label:'Painted Shelf / split cap 166'});
}
