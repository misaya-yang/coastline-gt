// Col des Aiguilles, classic. Longitudinal stations below are physical metres
// on the open alignment. The outside of a bend can be metres above its crown.
// Always seat retaining works and fractured rock on the rendered triangles.
import {offsetPoint} from '../../../src/world/road-network.mjs';
import {alpineFrames,alpineSurface} from '../alpine-snowmelt.mjs';
import {buildAlpineRetaining} from '../alpine-retaining.mjs';
import {firnSections} from '../alpine-cirques/firn-data.mjs';
import {seeded95} from '../natural-cuts.mjs';

const mix=(a,b,t)=>a+(b-a)*t;
const ramp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>ramp(t)**2*(3-2*ramp(t));
const ledge=[[0,0],[.065,.09],[.19,.17],[.23,.28],[.26,.57],[.35,.59],[.39,.65],
 [.40,.82],[.48,.92],[.62,1],[.79,.70],[.94,.32],[1,0]];
const toe=[[0,0],[.12,.23],[.28,.58],[.46,.86],[.53,1],[.66,.64],[.76,.33],[.88,.17],[1,0]];
// Each survey row sets station, offset, width, and height over the graded
// hillside. The upstream gneiss strikes obliquely across the climb. Below
// the col the broad limestone benches split around a snow-fed side gully.
const rise=[
 [12,14,10,0],[22,10,16,1.8],[34,8,23,4.1],[43,9,19,2.6],[52,12,17,1.8],
 [64,7,22,5.6],[73,6.5,24,7.6],[84,8,18,6],[92,8.6,20,3.8],[96,9,20,4.1],
 [103,10,21,2.6],[110,11,19,1.2],[119,12,17,0],
];
const descent=[
 [8,14,19,0],[18,9,18,2.3],[27,7.6,23,3.3],[38,8,24,3.9],[48,10,22,2.2],
 [56,8,21,3.4],[70,8.2,25,6.4],[79,8,25,5.7],[92,9,24,4.8],[106,9,19,2.8],
 [119,8,22,4.1],[128,9,20,3.3],[135,10,18,1.5],[148,14,22,0],
];
const streamAt=d=>107.5-.64*(d-7)+.75*Math.sin(d*.39)+.28*Math.cos(d)
 +.64*Math.sin(1.38*d+.4)*smooth((d-7.4)*.9);
const darkSlate=[.52,.58,.64],paleLime=[.65,.63,.59],chips=[.45,.44,.39];

function crossAt(rows,s){
 const i=rows.findIndex(r=>r[0]>=s);
 if(i<=0)return rows[i===0?0:rows.length-1];
 const a=rows[i-1],b=rows[i],u=(s-a[0])/(b[0]-a[0]);
 return [s,mix(a[1],b[1],u),mix(a[2],b[2],u),mix(a[3],b[3],u)];
}
function frame(edge,ground){
 return (s,d,lift=0)=>{
  const {x,z}=offsetPoint(edge.sample(s),d);
  return [x,ground(x,z)+lift,z];
 };
}

function cutBank(T,group,ctx,sections,median=false){
 const {low,at,upper,materials}=ctx;
 const from=sections[0][0],to=sections.at(-1)[0],grid=[];
 const n=Math.ceil((to-from)/(low?2.35:1.12)),base=upper?darkSlate:paleLime;
 const cross=median?toe:ledge;
 const strike=median?-.42:upper?-.74:.36;
 for(let i=0;i<=n;i++){
  const s=mix(from,to,i/n),[,start,span,h]=crossAt(sections,s);
  const row=[];
  for(const [u,y] of cross){
   const weight=Math.sin(Math.PI*u);
   const d=start+u*span;
   const joint=s+strike*d+.43*Math.sin(.3*s+1.5*u);
   const fault=Math.abs(Math.sin(.17*joint)+.54*Math.cos(.31*joint));
   const shade=smooth((fault-.025)*3.15);
   // Narrow till bars need a narrower fault, or the eroded crest can
   // double back over its own toe when sampled at the lower resolution.
   const shift=weight*Math.min(.62,.075*span)*
    (.47*Math.cos(.56*joint)+.30*Math.sin(1.28*joint)+.82*(1-shade));
   const station=s+(median?0:1.32)*weight*Math.sin(.16*s+.93*u);
   const lateral=(median?-1:1)*(d+shift);
   const ravine=upper||median?1:smooth((Math.abs(station-streamAt(lateral))-1.55)/(2.9+.14*d));
   const ragged=.92+.12*Math.sin(.52*joint+4.6*u)+.07*Math.cos(1.8*joint+u);
   const grade=median?.47+.53*shade:.68+.32*shade;
   const lift=y*h*ragged*grade*ravine-(median?.22:.51);
   const point=at(station,lateral,lift);
   const hue=base.map((v,k)=>mix(chips[k],v,median?.22:smooth(u*4)));
   const value=(.63+.34*shade)*(.88+.12*ravine)*(.86+.17*ragged)*(median?.78:1);
   row.push({point,tint:hue.map(c=>c*value),tex:[station*.21,(d+lift)*.29]});
  }
  grid.push(row);
 }
 const mesh=alpineSurface(T,group,median?'Fork / glacial till divide':
   upper?'Old pass / fractured gneiss':'Meltwater shelf / split limestone',materials.stone,grid);
 mesh.geometry.userData.passCut=true;
 mesh.castShadow=!low&&!median;
 if(!median&&ctx.scans)scannedFaces(T,group,ctx,mesh,from,to,n);
}

// Project each crop of the Mountainside scan onto the *new* exposed rock.
// Scan rows are already in road coordinates. The contact search only needs
// the neighbouring rows, including the 1.32 m displacement of a folded bed.
function scannedFaces(T,group,{upper,scans,ground,edge,low},mesh,from,to,n){
 const {patches,material}=scans;
 const {position}=mesh.geometry.attributes,indices=mesh.geometry.index.array;
 const width=(ledge.length-1)*6;
 const verts=Array.from({length:position.count},(_,i)=>new T.Vector3().fromBufferAttribute(position,i));
 const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),hit=new T.Vector3();
 function bed(s,x,z){
  let y=ground(x,z);
  ray.origin.set(x,y+20,z);
  const i=Math.floor(n*(s-from)/(to-from));
  for(let k=Math.max(0,i-2)*width;k<Math.min(n,i+3)*width;k+=3){
   if(ray.intersectTriangle(verts[indices[k]],verts[indices[k+1]],verts[indices[k+2]],false,hit))
    y=Math.max(y,hit.y);
  }
  return y;
 }
 const points=[],uv=[],mask=[],faces=[];
 // Centre, uphill offset, half-length, half-depth, displacement, dip and crop.
 const sites=upper?[[31,13,11,4.4,3.4,1.4,3],[50,16,13,6.4,3.8,-1.1,2],
  [70,12.5,11,4.8,4.6,.62,5],[86,14.3,9,5.2,3.3,1.4,4],[103,15.4,10,5.3,3.4,1.8,0]]:
  [[24,14.4,12,5,3.6,-1.7,1],[42,13.4,8,4.8,3.3,1.9,0],[61,14,10,4.8,4.1,1.1,3],
   [80,14,12,5.3,4.4,-1.3,2],[91,12.4,5.8,4.1,2,.77,4],[122,15,10,5.8,3.1,.88,5]];
 for(const [s0,d0,length,depth,h,dip,form] of sites){
  const src=patches[form],base=points.length/3;
  for(let i=0;i<src.edge.length;i++){
   const u=src.points[3*i],v=src.points[3*i+2],relief=src.points[3*i+1];
   const s=s0-u*length,d=d0+depth*v+dip*u;
   const {x,z}=offsetPoint(edge.sample(s),d),y=bed(s,x,z);
   const t=src.edge[i]/255;
   points.push(x,y+(h*(.45+.71*relief)+.46)*t-.46,z);
   uv.push(src.uv[2*i],src.uv[2*i+1]);mask.push(src.edge[i]);
  }
  for(const i of src.indices)faces.push(i+base);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('uv',new T.Uint16BufferAttribute(uv,2,true));
 g.setAttribute('limestoneEdge',new T.Uint8BufferAttribute(mask,1,true));
 g.setIndex(faces);g.computeVertexNormals();g.computeBoundingSphere();
 const rock=new T.Mesh(g,material);
 rock.name='Fork / scanned cleavage';rock.castShadow=!low;rock.receiveShadow=true;group.add(rock);
}

// Reuse the bevelled Blender solids from the higher cuts. The largest
// frost-heaved slabs remain on the head scarp, the lower fans are finer.
function dislodged(T,group,ctx,sections,divide){
 const {upper,at,ground,low,stoneKit}=ctx;
 if(!stoneKit)return;
 const {kit,material}=stoneKit;
 const batches=[[],[],[]],random=seeded95(upper?5633:35612);
 const obj=new T.Object3D(),corner=new T.Vector3();
 function seat(slot,x,y,z,size,luma){
  const shape=kit[upper?slot*2:slot*2+1];
  let place=y+.02*size;
  for(const [a,b,c] of shape.userData.base){
   corner.set(a,b,c).multiply(obj.scale).applyQuaternion(obj.quaternion);
   place=Math.min(place,ground(x+corner.x,z+corner.z)-corner.y-.045*size);
  }
  if(place<y-size*.48)return;
  obj.position.set(x,place,z);obj.updateMatrix();
  batches[slot].push([obj.matrix.clone(),luma]);
 }
 const fans=upper?[27,38,60,70,85,98,111]:[24,37,54,64,79,96,116,132];
 for(const center of fans){
  const az=ctx.edge.sample(center).yaw+(upper?-.39:.28);
  for(let i=0;i<24;i++){
   const r=random(),s=center+(random()+random()-1)*(4+7*r);
   const [,left,width,h]=crossAt(sections,s);
   const size=(.17+random()**1.5*(1.25+3.3*r))*Math.min(1,h*.42);
   const d=left+width*(.255*r**2)-1.6*random();
   const yaw=az+(random()-.5)*(2.4-1.9*r),slot=i%3;
   const slope=upper?.29:-.34,pitch=slope+.51*(random()-.5);
   const tilt=.3+.46*random(),luma=.34+.28*random();
   if(size<(low?1.21:.27)||d<size+6.48||(!upper&&Math.abs(streamAt(d)-s)<1.8+size))continue;
   const [x,y,z]=at(s,d);
   obj.scale.set(size*.92,size*(.52+.22*r),size*1.28);
   obj.rotation.set(pitch,yaw,tilt,'YXZ');
   seat(slot,x,y,z,size,luma);
  }
 }
 // The outer edge of each fork exposes a shallower toe, not a continuous
 // sand ridge. Use its own measured gap to the main rail at either end.
 for(let i=0;i<56;i++){
  const s=mix(divide[1][0],divide.at(-2)[0],random());
  const [,d,width,h]=crossAt(divide,s);
  const size=.24+1.12*random()**1.41,slot=i%3;
  const [x,y,z]=at(s,-d-width*((i%3?.74:.05)+.26*random()));
  obj.scale.set(size*.86,size*.76,size*1.18);
  obj.rotation.set(.14*random(),random()*3,.16+random()*.46,'YXZ');
  const value=.32+.29*random();
  if(size<h*.17||low&&size<.8)continue;
  seat(slot,x,y,z,size,value);
 }
 // A spring crosses shattered bedding in small steps, then divides around
 // the boulders at the inlet. Keep the low-flow channel exposed in places.
 if(!upper)for(let i=0;i<62;i++){
  const d=7.9+8.1*random(),side=i%2===0?1:-1;
  const s=streamAt(d)+side*(.19+2.4*random()**1.35);
  const [x,y,z]=at(s,d),size=.28+1.27*random()**1.65;
  const slope=Math.atan2(at(s,d+.4)[1]-at(s,d-.4)[1],.8);
  obj.scale.set(size*1.24,size*.95,size*.83);
  obj.rotation.set(.26*random(),ctx.edge.sample(s).yaw+.36*(random()-.5),slope,'YXZ');
  const wet=.23+.31*random();
  if(low&&size<.84)continue;
  seat(i%3,x,y,z,size,wet);
 }
 const col=new T.Color();
 batches.forEach((batch,i)=>{
  if(!batch.length)return;
  const mesh=new T.InstancedMesh(kit[upper?i*2:i*2+1],material,batch.length);
  batch.forEach(([m,v],j)=>{mesh.setMatrixAt(j,m);mesh.setColorAt(j,col.setRGB(v,v*.97,v*(upper?.96:.88)));});
  mesh.name='Fork / frost-shattered toe';mesh.castShadow=!low;mesh.receiveShadow=true;
  mesh.computeBoundingSphere();group.add(mesh);
 });
}

// Sheltered remnants above the ditch, with dirt mixed into the concave toe.
// Reuse the editable ploughed-snow cross-sections, tapering each end back
// into the slope rather than continuing their upper-pass vertical wall.
function drifts(T,group,{at,low,materials}){
 const {knots,shapes,rows}=firnSections;
 const grid=[],step=low?2:1;
 for(const [start,length,form,offset,thick] of [[17,22,1,7.7,1.03],[41,12,3,8.9,.76],
   [62,28,4,7.2,1.19],[94,9,0,7.7,.63],[112,18,2,7.55,1.02],[95,13,4,15.1,.84]]){
  for(let i=0;i<rows;i+=step){
   const t=i/(rows-1),s=start+length*t,edge=Math.sin(t*Math.PI)**.68;
   const depth=thick*edge*(.85+.17*Math.cos(s*.78)+.13*Math.sin(s*1.37));
   const base=offset+.56*Math.cos(.14*s)+.34*Math.sin(.64*s);
   const row=[];
   for(const j of low?[0,2,4,6,8,10,13,14]:knots.keys()){
    const q=2*(knots.length*i+j),rough=shapes[form];
    // A thinning bank keeps a little of the unweathered profile. In a
    // centimetre-quantised undercut two adjacent samples can otherwise meet.
    const w=knots[j][0]+.0095*rough[q],h=knots[j][1]+.0095*rough[q+1];
    const d=base+w*(.67+.63*edge),rim=j===0||j===knots.length-1;
    const lift=rim?-.31:(depth+.015)*h-.093;
    const shade=(.40+.33*edge+.12*Math.cos(s+5*w))*(1-.42*smooth(1-h));
    row.push({point:at(s,d,lift),tint:[shade,shade*.98,shade*(.85+.17*h)],tex:[w,s*.24]});
   }
   grid.push(row);
  }
 }
 // One draw for the disconnected drifts in this short sheltered reach.
 alpineSurface(T,group,'Meltwater shelf / thawing cornice',materials.snow,grid,Math.ceil(rows/step));
}

function spring(T,group,{low,at,edge,materials}){
 const bed=[],water=[],n=low?30:56;
 for(let i=0;i<=n;i++){
  const t=i/n,d=mix(7.4,16.05,t),s=streamAt(d);
  const width=.95+.79*Math.sin(Math.PI*t)+.24*Math.sin(d*1.9)+.14*Math.sin(d*6);
  const wet=.19+.61*Math.cos(d*3)**2;
  const stony=[];
  for(const [v,lift,light] of [[-1,-.24,.8],[-.69,.19,.41],[-.33,.12,.32],
   [-.27,.035,.17],[.28,.035,.16],[.41,.109,.3],[.76,.17,.52],[1,-.23,.62]]){
   stony.push({point:at(s+width*v,d,lift+.12*Math.abs(v)*Math.cos(s*9+v*4)),
    tint:[light,light*.97,light*.88],tex:[s*.27+v,d*.35]});
  }
  bed.push(stony);
  const luma=.019+.054*(.5+.5*Math.cos(5*d));
  water.push([-.27,0,.27].map(v=>({point:at(s+width*wet*v,d,.051),
    tint:[luma,luma*1.32,luma*1.46],tex:[v,d]})));
 }
 alpineSurface(T,group,'Meltwater shelf / scoured rock channel',materials.stone,bed);
 alpineSurface(T,group,'Meltwater shelf / running water',materials.melt,water);

 // Inlet grill at the bottom of the runnel. The apron and the two raked
 // returns span separate heights, clear of the driveable gravel shoulder.
 const s=streamAt(7.4),yaw=edge.sample(s).yaw;
 const dam=alpineFrames(T,group,materials.concrete,'Meltwater shelf / collector');
 const grille=alpineFrames(T,group,materials.steel,'Meltwater shelf / grate');
 const sill=at(s,7.36)[1];
 const point=(delta,d,y)=>{const p=at(s+delta,d);p[1]=sill+y;return p;};
 for(const side of [-1,1]){
  dam.put(point(side*1.13,7.1,.09),[.97,1.35,.32],0x6c6a60,yaw);
  dam.beam(point(side*1.13,7.2,.52),at(s+side*1.43,8.98,.08),.35,.31,0x585852);
 }
 dam.put(point(0,7.17,.72),[.86,.19,2.68],0x5d5c56,yaw);
 dam.put(point(0,7.04,-.05),[.9,.28,2.16],0x626562,yaw);
 grille.put(point(0,7.09,.31),[.18,.72,2.02],0x262a28,yaw);
 for(let j=-4;j<=4;j++)grille.put(point(j*.214,6.94,.31),[.10,.72,.061],0x676d6c,yaw);
 dam.finish();grille.finish();
}

// Stepped plinths follow the four real gondola foundations. Their
// former freestanding silhouettes were particularly conspicuous from the Y.
function liftApron(T,group,root,ground,materials,low){
 const feet=group.getObjectByName('pendulumGondola / box');
 if(!feet?.isInstancedMesh||feet.count!==4)return;
 const pad=alpineFrames(T,root,materials.concrete,'Old pass / stepped gondola foundations');
 const matrix=new T.Matrix4(),point=new T.Vector3();
 for(let i=0;i<feet.count;i++){
  feet.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix);
  const {x,z}=point,e=matrix.elements,yaw=Math.atan2(e[8],e[10]),base=ground(x,z);
  pad.put([x,base-.25,z],[1.7,1.02,1.7],0x797668,yaw);
  pad.put([x,base+.26,z],[1.33,.26,1.33],0x8d887b,yaw);
 }
 feet.castShadow=!low;
 pad.finish().castShadow=!low;
}

export function install(T,group,{track,groundY,low}){
 if(track.circuitId!=='alpine'||track.layout!=='classic'||!groundY.passMaterials)return;
 const ground=groundY.rendered??groundY,materials=groundY.passMaterials;
 for(const edge of track.branches){
  const upper=edge.id==='alpine-kept-road';
  const root=new T.Group();
  root.name='Col des Aiguilles / '+edge.name;root.userData.passRoad=edge.id;
  const at=frame(edge,ground),ctx={upper,at,ground,materials,edge,low,
   stoneKit:groundY.passCleavage,scans:groundY.passScans};
  cutBank(T,root,ctx,upper?rise:descent);
  const divide=upper?[[38,6.9,1.7,0],[50,7,2.8,1.09],[65,6.5,5.7,1.96],
    [73,6.7,6,1.56],[87,6.4,4.1,.96],[98,7,1.3,0]]:
   [[48,7.6,1.8,0],[58,7.5,3.4,1.13],[77,7,4.6,1.48],[93,7.4,4.8,.78],
    [104,7.5,3.3,1.44],[116,7.2,2.8,.85],[130,7,1.6,0]];
  cutBank(T,root,ctx,divide,true);
  dislodged(T,root,ctx,upper?rise:descent,divide);
  if(upper){
   liftApron(T,group,root,ground,materials,low);
   const clearance=(x,z)=>Math.min(edge.project(x,z).distance-edge.halfWidth,
    Math.abs(track.projectMain(x,z).lateral)-track.width);
   buildAlpineRetaining(T,root,materials.stone,[
    {name:'Old pass / outer retaining spine',start:33,end:94,side:1,setback:6.9,height:1.46},
    {name:'Old pass / valley parapet',start:39,end:78,side:-1,setback:6.45,height:1.12},
   ],{at,clearance,low,minimumClearance:2.2});
  }else{
   drifts(T,root,ctx);
   spring(T,root,ctx);
  }
  group.add(root);
 }
 // Source windows are needed only for the projection pass.
 delete groundY.passScans;
}
