// Load-bearing pieces only. A lamp and its horizontal arm often share a
// material. A whole bridge can be one draw. Never use a draw's world bounds.
const shafts=new Set([
 'Distribution feeder / tapered treated wood','Wharf lamps / tapered posts',
 'Pier / inspection canopy and operator cabin / pole',
 'Working pier / weathered concrete pilings','Water tower / embedded piers',
 'Water tower / cylindrical steelwork','Haruna / approach and outer bend lanterns / fixture'
]);
const piers=new Set([
 'Avalanche gallery / exterior tapered supports','Avalanche gallery / reinforced portals',
 'Avalanche gallery / exterior pier footings','Avalanche gallery / roof downpipes',
 'Red Mesa pump shed / dock guard posts','Meridian / exchange bollard and loading buffer',
 'Water tower / rolled steel and plates','Harbor cranes / box legs',
 'Pier / inspection canopy and operator cabin / cube','nineBendsBridge / box'
]);
const towers=new Set([
 'pendulumGondola / box','gondolaPylon / box','meteorologicalStation / box',
 'timberLookout / box','timberTrestle / box','mesaRelay / box','trabocco / box',
 'windRidge / box'
]);

// Keep inclined legs at their own elevations. Projecting an entire raked
// tower onto the ground would close several metres of the opening below it.
function column(api,source,lower,upper){
 const shift=Math.hypot(lower[0].x-upper[0].x,lower[0].z-upper[0].z);
 const cuts=Math.max(1,Math.ceil(shift/.16));
 let prev=lower;
 for(let k=1;k<=cuts;k++){
  const next=k===cuts?upper:lower.map((p,j)=>p.clone().lerp(upper[j],k/cuts));
  const xz=[];
  let bottom=Infinity,top=-Infinity;
  for(const ring of [prev,next])for(const p of ring){
   xz.push(p.x,p.z);
   bottom=Math.min(bottom,p.y);top=Math.max(top,p.y);
  }
  api.hull('pole',xz,bottom,top,source);
  prev=next;
 }
}

function box(T,api,source,m,width,height,depth){
 const ring=y=>[-1,1].flatMap(a=>[-1,1].map(b=>
  new T.Vector3(a*width/2,y,b*depth/2).applyMatrix4(m)));
 column(api,source,ring(-height/2),ring(height/2));
}

// A positive list of upright components within the mixed civil-engineering
// batches. The bridge deck, transverse beams, cables and carriers stay open.
function support(id,name,civil,w,h,d){
 if(civil){
  if(name.endsWith('base/plate'))return h>.35&&w<4&&d<4;
  if(id==='forest')return name.endsWith('steel/plate')&&h>1.2&&w<.5&&d<1.25;
  if(id==='bayin')return name.endsWith('zinc/plate')&&h>2&&w>.2;
  if(id==='desert')return h>2&&w>.2&&w<.8&&d<.8;
  return false;
 }
 switch(name){
  case 'Pier / inspection canopy and operator cabin / cube':return h>.35&&w>.13&&d>.13;
  case 'nineBendsBridge / box':return h>.5&&w>1&&d<3;
  case 'Water tower / rolled steel and plates':return h>4;
  default:return !towers.has(name)||(h>.55&&w<1.1&&d<1.1);
 }
}

export function collectPoles(T,track,terrain,api){
 const m=new T.Matrix4(),seen=new Set(),id=track.circuitId;
 function visit(o){
  const name=o.name;
  if(o.userData.gantry?.legs){
   // Both crane LODs can be resident simultaneously on a cold launch.
   o.updateWorldMatrix(true,false);
   const world=p=>new T.Vector3(...p).applyMatrix4(o.matrixWorld);
   for(const {rings:[a,b],truck} of o.userData.gantry.legs){
    const p=world(a[0]),key=p.x+':'+p.z+':'+p.y;
    if(seen.has(key)||!api.near(p.x,p.z,4))continue;
    seen.add(key);
    const end=side=>truck.outline.map(([z,y])=>world([truck.x+side*truck.halfWidth,y,z]));
    const wheels=[...end(-1),...end(1)];
    api.hull('pole',wheels.flatMap(v=>[v.x,v.z]),Math.min(...wheels.map(v=>v.y)),
     Math.max(...wheels.map(v=>v.y)),name+' / wheel truck');
    column(api,name+' / leg',a.map(world),b.map(world));
   }
   return;
  }
  if(!o.isMesh)return;
  const g=o.geometry;
  if(name==='Meridian / cantilever luminaires on the tidal cut'){
   o.updateWorldMatrix(true,false);
   const ring=row=>row.map(i=>new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld));
   for(const [a,b,c,d] of track.approachLightFeet??[]){
    column(api,name,ring(a),ring(b));
    column(api,name,ring(c),ring(d));
   }
   return;
  }
  const feeder=name==='Haruna / concrete feeder poles';
  const civil=o.isInstancedMesh&&name.includes(' / long alignment / ');
  const overlook=o.parent?.name==='Takane / open hillside overlook'&&o.isInstancedMesh;
  const aqueduct=id==='ginestre'&&!o.isInstancedMesh&&o.parent?.name.endsWith(' / long alignment');
  const round=g.type==='CylinderGeometry'&&(shafts.has(name)||/^sodiumStand\d+ \/ rod$/.test(name)||civil);
  const square=g.type==='BoxGeometry'&&(piers.has(name)||towers.has(name)||civil||overlook||aqueduct);
  if(!feeder&&!round&&!square)return;
  // If ship-to-shore cranes loaded, the placeholder is retired by excluding
  // layer zero. Do not confuse that replacement with distance/LOD visibility.
  if(name==='Harbor cranes / box legs'&&!(o.layers.mask&1))return;
  o.updateWorldMatrix(true,false);
  const source=name||o.parent.name;
  if(feeder&&!g.boundingBox)g.computeBoundingBox();
  for(let i=0;i<(o.isInstancedMesh?o.instanceMatrix.count:1);i++){
   if(o.isInstancedMesh){o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);}
   else m.copy(o.matrixWorld);
   const e=m.elements,x=e[12],y=e[13],z=e[14];
   // Purely horizontal crossheads and diagonal rigging also use local +Y.
   if(!(e[5]>0)||Math.hypot(e[4],e[6])>e[5]*.38||!api.near(x,z,5))continue;
   const sx=Math.hypot(e[0],e[1],e[2]),sz=Math.hypot(e[8],e[9],e[10]);
   if(feeder){
    // Both Blender tiers share the poured section. Its origin is at grade,
    // with a buried toe, not at the centre of the mesh.
    const {min,max}=g.boundingBox;
    const r=Math.max(sx*-min.x,sx*max.x,sz*-min.z,sz*max.z);
    api.circle('pole',x,z,r,y+min.y*e[5],y+max.y*e[5],name);
   }else if(round){
    const p=g.parameters,h=e[5]*p.height,r=p.radiusBottom*Math.max(sx,sz);
    if(civil&&(id!=='alpine'||h<5))continue;
    if(name==='Water tower / cylindrical steelwork'&&h<3)continue;
    if(h<.4)continue;
    api.circle('pole',x,z,r,y-h/2,y+h/2,source);
   }else{
    const {width,height,depth}=g.parameters;
    if(support(id,name,civil,width*sx,height*e[5],depth*sz))box(T,api,source,m,width,height,depth);
   }
  }
 }
 terrain?.group?.traverse(visit);
 track.root?.traverse(visit);
}
