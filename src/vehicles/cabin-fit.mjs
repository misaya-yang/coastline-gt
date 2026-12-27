// Load only the selected car after launch, with a lazy path for data savers.
// Explicit imports keep the static build's graph and the offline exporter in sync.
import {cabinIslands,cabinSubset} from '../../assets/cars/cabin-mesh-kit.mjs';
import {roadSeat} from '../render/race-seat.mjs';

const fittings={
 '930':()=>import('../../assets/cars/cabins/porsche.mjs'),
 gt3:()=>import('../../assets/cars/cabins/porsche.mjs'),
 r8:()=>import('../../assets/cars/cabins/sport.mjs'),
 amggt:()=>import('../../assets/cars/cabins/sport.mjs'),
 gtr:()=>import('../../assets/cars/cabins/super.mjs'),
 svj:()=>import('../../assets/cars/cabins/super.mjs'),
 chiron:()=>import('../../assets/cars/cabins/chiron.mjs')
};
const f40={eye:[.332,.946,.064],fov:62,ratio:11.8,glass:'F40 / F40_Window'};

function f40Windshield(T,skin){
 const pane=skin.getObjectByName(f40.glass);
 if(!pane?.geometry.index)return null;
 const original=pane.geometry,retained=[];
 for(const island of cabinIslands(original).islands){
  const [x,y,z]=island.min,[u,v,w]=island.max;
  // The donor places a second pane directly over the upper windshield.
  // From the driver seat it double-blends the glass tint across its abrupt
  // lower edge. The complete pane continues behind that short overlay.
  const redundant=x<-.53&&u>.53&&y>1.055&&v<1.119&&z>.264&&w<.386;
  if(!redundant)retained.push(...island.triangles);
 }
 if(retained.length===original.index.count)return null;
 const single=cabinSubset(T,original,retained);
 const hide=()=>{if(pane.geometry===single)pane.geometry=original;};
 return {show(){pane.geometry=single;},hide,dispose(){hide();single.dispose();}};
}

export async function loadCabin(model){
 if(model==='f40')return {config:roadSeat(model,f40),mount:f40Windshield};
 if(!Object.hasOwn(fittings,model))throw Error('Missing seat fit for '+model);
 const {specs,mount}=await fittings[model]();
 if(!specs[model]?.eye||typeof mount!=='function')throw Error('Missing driver mount for '+model);
 return {config:roadSeat(model,specs[model]),mount};
}

// The two Chiron TFTs have decorative stripes in the exterior model. The
// Type 42 and C190 share a seven-position gear display that reads 0 in
// reverse. Fit the recesses themselves so the readings keep their proper
// perspective, depth and occlusion with either driver eye.
function instruments(T,skin,model,gauge){
 const chiron=model==='chiron',amg=model==='amggt';
 if(!chiron&&(!gauge||(!amg&&model!=='r8')))return;
 const gearGroup=skin.getObjectByName(model+' / live gear readout');
 const strips=[];
 // Keep all numerals on the analogue dials and the original exterior.
 // These batches contain both fixed screen graphics and real gauge trim.
 function unprint(name,printed){
  const node=skin.getObjectByName(name),source=node?.geometry;
  if(!source?.index)return;
  const pos=source.attributes.position,indices=source.index.array,kept=[];
  const inside=i=>printed(pos.getX(i),pos.getY(i),pos.getZ(i));
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i],b=indices[i+1],c=indices[i+2];
   if(!inside(a)||!inside(b)||!inside(c))kept.push(a,b,c);
  }
  if(kept.length!==indices.length)strips.push([node,source,cabinSubset(T,source,kept)]);
 }
 if(chiron){
  const wing=(x,y,z)=>Math.abs(Math.abs(x-.395)-.075)<.027&&Math.abs(y-.792)<.018&&Math.abs(z-.7655)<.001;
  unprint('Chiron / Instrument graduations',wing);
  unprint('Chiron / Instrument and console inlays',wing);
 }

 // One indexed draw, no screen texture or per-frame text rasterization.
 // Build the physical strokes once. Change only their indices on a new
 // speed, gear or rev segment. Letter R has a diagonal leg of its own.
 const points=[],normals=[],colours=[],cells=[],bars=[],labels=[],ice=[.60,.88,.99],amber=[1,.59,.15];
 const masks=[63,1536,91,79,102,109,125,7,127,111,243,310]; // 0–9, 1 with a leading stroke, R, N
 const lines=[[-1,2,1,2],[1,2,1,0],[1,0,1,-2],[1,-2,-1,-2],
  [-1,-2,-1,0],[-1,0,-1,2],[-1,0,1,0],[-1,0,1,-2],[-1,2,1,-2],
  [-.90,1.10,.18,1.95],[.14,2.1,.14,-2]];
 function panel(x,y,z,angle=0){
  const c=Math.cos(angle),s=Math.sin(angle);
  return (u,v,a,b,width,colour)=>{
   const start=points.length/3,r=width*.5/Math.hypot(a-u,b-v);
   const dx=(b-v)*r,dy=(u-a)*r;
   for(const [h,k] of [[u-dx,v-dy],[u+dx,v+dy],[a-dx,b-dy],[a+dx,b+dy]]){
    points.push(x-h*c,y+k,z+h*s);normals.push(-s,0,-c);colours.push(...colour);
   }
   return start;
  };
 }
 function digit(line,u,v,h,place){
  const marks=lines.map(([a,b,c,d])=>line(u+a*h*.26,v+b*h*.25,u+c*h*.26,v+d*h*.25,h*.118,place?ice:amber));
  cells.push({marks,place});
 }
 function speed(line,u,v,h){
  for(const [i,place] of [100,10,1].entries())digit(line,u+(i-1)*h*.80,v,h,place);
 }
 function revs(line,u,v,w,h){
  for(let i=0;i<12;i++){
   const a=u-w*.5+i*w/12;
   bars.push(line(a,v,a+w*.062,v,h,i<9?ice:i<11?amber:[1,.095,.04]));
  }
 }
 function label(line,text,u,v){
  // Three-column type at the physical size of the console legends.
  const print={K:[[0,6],[2,3,8]],M:[[6,0,4,2,8]],'/':[[6,2]],H:[[0,6],[3,5],[2,8]],
   G:[[2,0,6,8,5,4]],E:[[2,0,6,8],[3,5]],A:[[6,0,2,8],[3,5]],R:[[6,0,2,5,3,8]]};
  for(let i=0;i<text.length;i++){
   const x=u+(i-(text.length-1)*.5)*.010;
   for(const path of print[text[i]])for(let j=1;j<path.length;j++){
    const a=path[j-1],b=path[j];
    labels.push(line(x+(a%3-1)*.003,v+(1-Math.floor(a/3))*.005,
     x+(b%3-1)*.003,v+(1-Math.floor(b/3))*.005,.0012,[.34,.55,.65]));
   }
  }
 }
 if(chiron){
  const left=panel(.470,.792,.767,-.18);
  digit(left,0,.003,.018,0);
  revs(left,0,-.011,.039,.0034);
  speed(panel(.320,.792,.767,.18),0,0,.019);
 }else{
  const [x,y,z]=gauge;
  const centre=panel(x,y,z-.006);
  digit(centre,0,amg?.011:.010,amg?.021:.016,0);
  if(amg){
   const screen=panel(.008,.918,-.077);
   // Keep the figures on the driver's side, high on the fascia. The
   // lower passenger-side part sits underneath the full HUD on laptops.
   label(screen,'KM/H',-.073,.026);
   label(screen,'GEAR',-.018,.026);
   speed(screen,-.073,.010,.018);
   digit(screen,-.018,.010,.018,0);
   revs(screen,0,.040,.188,.0045);
  }else{
   speed(centre,0,-.007,.013);
   revs(centre,0,.023,.032,.003);
  }
 }
 const geometry=new T.BufferGeometry(),material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 const index=new T.Uint16BufferAttribute(new Uint16Array((points.length/12)*6),1);
 geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
 geometry.setIndex(index.setUsage(T.DynamicDrawUsage));
 geometry.setDrawRange(0,0);
 const display=new T.Mesh(geometry,material);
 display.name='Driver / speed, gear and shift lights';
 display.visible=false;skin.add(display);
 let count=0,lastKph,lastGear,lastLights;
 function emit(k){
  const a=index.array;
  a[count++]=k;a[count++]=k+1;a[count++]=k+2;
  a[count++]=k+2;a[count++]=k+1;a[count++]=k+3;
 }
 function update(state){
  const kph=Math.min(999,Math.round(Math.abs(state.speed||0)*3.6));
  const gear=state.gear<0?10:state.gear>0?Math.min(9,state.gear):11;
  const lights=state.redline>0?Math.min(12,Math.round(12*(state.rpm||0)/state.redline)):0;
  if(kph===lastKph&&gear===lastGear&&lights===lastLights)return;
  lastKph=kph;lastGear=gear;lastLights=lights;
  count=0;
  for(const k of labels)emit(k);
  for(const {marks,place} of cells){
   if(place>1&&kph<place)continue;
   const mask=masks[place?Math.floor(kph/place)%10:gear];
   for(let i=0;i<marks.length;i++)if(mask&(1<<i))emit(marks[i]);
  }
  for(let i=0;i<lights;i++)emit(bars[i]);
  geometry.setDrawRange(0,count);index.needsUpdate=true;
 }
 function set(on){
  display.visible=on;
  if(gearGroup)gearGroup.visible=!on;
  for(const [mesh,original,clean] of strips)mesh.geometry=on?clean:original;
 }
 return {set,update,dispose(){
  set(false);display.removeFromParent();geometry.dispose();material.dispose();
  for(const [,,clean] of strips)clean.dispose();
 }};
}

export function registerDriver(T,car,fitting){
 const {model}=car,skin=car.root.getObjectByName(model+' | coachwork');
 if(!skin||car.fallback)throw Error('Missing original vehicle shell');
 const {config,mount}=fitting;
 const interior=mount?.(T,skin,model);
 const wheel=skin.getObjectByName('driver-steering-wheel');
 const ledStrip=skin.getObjectByName('SVJ / RPM light segments');
 if(!wheel?.getObjectByName('steering-grip-left')||!wheel.getObjectByName('steering-grip-right')){
  ledStrip?.dispose();interior?.dispose();throw new Error('Incomplete grip frame on '+model);
 }
 const display=instruments(T,skin,model,interior?.gauge);
 let disposed=false;
 const kit={
  show(){if(!disposed){interior?.show();display?.set(true);}},
  hide(){if(!disposed){display?.set(false);interior?.hide();}},
  update(state,dt){if(!disposed){interior?.update?.(state,dt);display?.update(state);}},
  dispose(){
   if(disposed)return;
   disposed=true;
   // The kit owns LED geometry and material, the InstancedMesh its own
   // colour and transform buffers. Release both before changing cars.
   ledStrip?.dispose();display?.dispose();interior?.dispose();
  }
 };
 return {config,kit,skin,wheel};
}
