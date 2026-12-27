import {addJunctionSigns} from '../../assets/track/junction-signs.mjs';
import {buildLigurianParapets} from '../../assets/track/ginestre-masonry.mjs';
import {hinge} from './roadside-posts.mjs';
import {railProperties,finishRails} from '../../assets/track/rail-finish.mjs';
import {regionalSignArt,finishSignPanels} from '../../assets/track/road-sign-art.mjs';
import {installRoadHardware} from '../../assets/track/road-hardware.mjs';
import {alderBridge,extendedBarriers} from '../../assets/track/grand-crossings.mjs';
import {grandRoute} from '../../assets/track/grand-routes.mjs';
import {regionalForks} from '../../assets/track/choices/index.mjs';
import {installNetwork} from './road-network.mjs';
import {buildBranchRoads,surveyMouths,finishFork} from './branch-roads.mjs';
import {courses,makeSections} from '../../assets/track/routes.mjs';
import {applyRoadScan} from './road-scans.mjs';
import {rimRock} from '../../assets/track/asphalt/rim-rock.mjs';
import {quayParapet,quaySpans,quayBack,approachLights} from '../../assets/track/quay-parapet.mjs';
import {cedarLane} from '../../assets/track/asphalt/cedar.mjs';
import {freightLane} from '../../assets/track/asphalt/freight.mjs';
import {bayinLaneEdge,ginestreLaneEdge,galibierLaneEdge,roadCourses} from '../../assets/track/asphalt/regional-course.mjs';
import {installUnsealedFinish} from '../../assets/track/asphalt/unsealed.mjs';
import {dressingProfile,surveyBraking,markingRun,makeRacingDeposits,installFinish,installMarkingFinish,shoulderFinish,chunkShoulders,installShoulderFilm} from '../../assets/track/road-finish.mjs';
import {harunaChannels,approachGrades,paintGradePlate,finishHarunaDrainage,harunaEdgeOffset,paintHarunaSpeedLimit} from '../../assets/track/haruna/road-section.mjs';
// Costa delle Ginestre | a sealed coast road re-used as a timed hill-climb.
// All dimensions in metres. No network assets or DOM dependency for route queries.
const anchors=[
 [-208,8,-170],[-208,9,-66],[-219,12,40],[-239,15,110],[-242,17,166],
 [-221,22,224],[-195,24,296],[-190,25,357],[-167,27,402],[-117,27,431],
 [-62,26,404],[-19,23,354],[31,25,331],[73,29,339],[114,31,373],
 [151,32,405],[184,32,402],[197,31,376],[172,30,348],[130,28,313],
 [121,28,276],[152,26,241],[211,25,205],[251,24,155],[271,20,88],
 [248,18,21],[222,15,-34],[225,16,-96],[256,17,-157],[262,15,-208],
 [234,13,-263],[167,12,-314],[79,10,-342],[15,8,-378],[-56,7,-402],
 [-120,6,-393],[-170,6,-357],[-198,7,-309],[-208,7,-277]
];
const PI=Math.PI,TAU=2*PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const wrap=(v,L)=>((v%L)+L)%L;
function ease(a,b,x){const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v);}
function angular(a){return Math.atan2(Math.sin(a),Math.cos(a));}
function randomGenerator(seed){let a=seed>>>0;return()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296;};}
const RAIL_PROFILE=[[.015,.386],[.078,.419],[.109,.470],[.008,.541],[.073,.608],[.123,.669],[.104,.732],[.042,.757]];
const PARAPETS=[[-21,29,-8.89,-.76,.67,.48],[32,108,-8.93,-.76,.55,.43],[443,465,-12.41,-1.20,.45,.43]];
const guardRailBase=end=>8.03+.75*(1-ease(0,4.6,end));
const railStationCount=(start,end)=>Math.ceil((end-start)/2.50);
const railStationS=(start,end,i,n)=>lerp(start,end,i/n);
const railBaseAt=(start,end,s)=>guardRailBase(Math.min(s-start,end-s));
const railInner=.15, railOuter=.17;
const GRID_SIZE=12, ORDER_BY_INDEX=(a,b)=>a.index-b.index;
function barriers(length,ranges,sample,parapets=PARAPETS,branches,quayLayout){
 // One stable id per physical run; stone and steel remain different even
 // where their tips overlap in route s. The wrapped stone wall is not split
 // physically at the start/finish. The legacy scalar view keeps its old ends.
 const runs=[],backings=[],byId=new Map(),sBinSize=16,sBins=Array.from({length:Math.ceil(length/sBinSize)},()=>[]);
 function add(f){
  runs.push(f);byId.set(f.id,f);
  const index=(a,b)=>{const lo=Math.max(0,Math.floor(a/sBinSize)),hi=Math.min(sBins.length-1,Math.floor(b/sBinSize));
   for(let c=lo;c<=hi;c++)sBins[c].push(f);};
  if(f.queryStart<0){index(0,f.queryEnd);index(length+f.queryStart,length);}
  else index(f.queryStart,f.queryEnd);
 }
 for(const side of [-1,1])for(const [a,b] of ranges[side]){
  const start=a*length,end=b*length;add({id:'steel:'+side+':'+a,type:'rail',side,start,end,queryStart:start,queryEnd:end});
  if(quayLayout){
   // The quay extends 33 cm behind the steel. Only the exposed rear
   // strip needs its own contact, with square ends at the mesh knots.
   // Keep it in the world hull only. A second road-normal wall here
   // would change inside grazes on the uninterrupted front of the rail.
   const n=railStationCount(start,end),half=(quayBack-railOuter)*.5;
   for(const {first,last} of quaySpans(quayLayout,start,end,n)){
    const lo=railStationS(start,end,first,n),hi=railStationS(start,end,last,n);
    backings.push({id:'quay:'+side+':'+lo,type:'wall',side,start:lo,end:hi,
     count:last-first,offset:railBaseAt(start,end,lo)+railOuter+half,half});
   }
  }
 }
 for(let i=0;i<parapets.length;i++){
  const [start,end,d,,,width]=parapets[i];
  add({id:'parapet:'+i,type:'wall',side:Math.sign(d),start,end,queryStart:start+.30,queryEnd:end-.18,
    offset:Math.abs(d),half:(width+.12)*.5+.04});
 }
 function localS(s,f){return f.queryStart<0&&s>length+f.start?s-length:s;}
 function face(f,t,o){
  const steel=f.type==='rail',mid=steel?(f.base?.(t)??railBaseAt(f.start,f.end,t)):f.offset;
  o.id=f.id;o.type=f.type;o.side=f.side;o.mid=mid;o.inner=mid-(steel?railInner:f.half);o.outer=mid+(steel?railOuter:f.half);
  return o;
 }
 function barrierFaces(s,out=[]){
  if(!Number.isFinite(s)){out.length=0;return out;}
  s=wrap(s,length);let n=0;
  for(const f of sBins[Math.floor(s/sBinSize)]){
   const t=localS(s,f);
   if(t>=f.queryStart&&t<=f.queryEnd){out[n]=face(f,t,out[n]||{});n++;}
  }
  out.length=n;return out;
 }
 function barrierFaceAt(s,id,out={}){
  const f=byId.get(id);if(!f||!Number.isFinite(s))return null;
  const t=localS(wrap(s,length),f);
  return t>=f.queryStart&&t<=f.queryEnd?face(f,t,out):null;
 }

 // World-space support strips. The W-beam uses the same sampled taper
 // profile offsets/station chords as its mesh (including the easing ends).
 // Stone is a deliberately solid planar envelope of its mortar, blocks and
 // coping, not a separate invisible inner rail or per-joint driving gap.
 const cellKey=(x,z)=>x*4096+z,cell=v=>Math.floor(v/GRID_SIZE);
 let world;
 function makeWorld(){
  const grid=new Map();let index=0,x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  // Branch beams only belong in the world index. The main-loop scalar
  // queries remain meaningful to AI and authored shoulder furniture.
  const all=branches?runs.concat(branches.flatMap(b=>b.rails.map(r=>({...r,type:'rail'})))):runs;
  for(const f of all.concat(backings)){
   const steel=f.type==='rail',count=steel?railStationCount(f.start,f.end):f.count??Math.ceil((f.end-f.start)/2.40);
   const station=i=>{
    const s=railStationS(f.start,f.end,i,count),p=(f.sample??sample)(s),x=Math.cos(p.yaw)*f.side,z=-Math.sin(p.yaw)*f.side;
    const b=face(f,s,{});
    return {s,
      inner:Object.freeze({x:p.x+x*b.inner,z:p.z+z*b.inner}),
      outer:Object.freeze({x:p.x+x*b.outer,z:p.z+z*b.outer})};
   };
   let a=station(0);
   for(let i=0;i<count;i++){
    const b=station(i+1),vertices=Object.freeze([a.inner,b.inner,b.outer,a.outer]);
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,area=0;
    for(let k=0;k<4;k++){
     const v=vertices[k],w=vertices[(k+1)%4];
     area+=v.x*w.z-v.z*w.x;minX=Math.min(minX,v.x);maxX=Math.max(maxX,v.x);minZ=Math.min(minZ,v.z);maxZ=Math.max(maxZ,v.z);
    }
    const wind=area>0?1:-1;
    const edges=Object.freeze(vertices.map((v,k)=>{
     const w=vertices[(k+1)%4],dx=w.x-v.x,dz=w.z-v.z,inv=wind/Math.hypot(dx,dz);
     return Object.freeze({ax:v.x,az:v.z,bx:w.x,bz:w.z,nx:dz*inv,nz:-dx*inv,
      kind:k===0?'inner':k===1?'end':k===2?'outer':'start',
      exposed:k===0||k===2||(k===1&&i===count-1)||(k===3&&i===0)});
    }));
    const piece=Object.freeze({id:f.id,type:f.type,side:f.side,index:index++,start:a.s,end:b.s,minX,maxX,minZ,maxZ,vertices,edges});
    const ax=cell(minX),bx=cell(maxX),az=cell(minZ),bz=cell(maxZ);
    x0=Math.min(x0,ax);x1=Math.max(x1,bx);z0=Math.min(z0,az);z1=Math.max(z1,bz);
    for(let x=ax;x<=bx;x++)for(let z=az;z<=bz;z++){
     const k=cellKey(x,z);let bin=grid.get(k);if(!bin){bin=[];grid.set(k,bin);}bin.push(piece);
    }
    a=b;
   }
  }
  return {grid,x0,x1,z0,z1};
 }
 function barrierSegmentsIn({minX,maxX,minZ,maxZ},out=[]){
  out.length=0;
  if(!Number.isFinite(minX)||!Number.isFinite(maxX)||!Number.isFinite(minZ)||!Number.isFinite(maxZ)||minX>maxX||minZ>maxZ)return out;
  world??=makeWorld();
  const loX=Math.max(world.x0,cell(minX)),hiX=Math.min(world.x1,cell(maxX)),loZ=Math.max(world.z0,cell(minZ)),hiZ=Math.min(world.z1,cell(maxZ));
  for(let x=loX;x<=hiX;x++)for(let z=loZ;z<=hiZ;z++){
   const bin=world.grid.get(cellKey(x,z));if(!bin)continue;
   for(const f of bin){
    if(f.maxX<minX||f.minX>maxX||f.maxZ<minZ||f.minZ>maxZ)continue;
    // A piece shared by cells is emitted in its first *queried* cell.
    // No HashSet allocation; deterministic, immutable candidates.
    if(x===Math.max(loX,cell(f.minX))&&z===Math.max(loZ,cell(f.minZ)))out.push(f);
   }
  }
  if(out.length>1)out.sort(ORDER_BY_INDEX);
  return out;
 }
 // A physical end face can stop longitudinal movement. The ordinary road-
 // normal solver is good at feathering sustained side grazes, but it cannot
 // choose a side at a taper/no-road/stone joint based only on lateral offset.
 const ends=runs.flatMap(q=>[wrap(q.start,length),wrap(q.end,length)]);
 function nearBarrierEnd(s,range){
  s=wrap(s,length);
  for(const end of ends){const gap=Math.abs(s-end);if(gap<=range||length-gap<=range)return true;}
  return false;
 }
 return {barrierFaces,barrierFaceAt,barrierSegmentsIn,nearBarrierEnd};
}
function route(T,circuitId='ginestre',extension){
 if(circuitId!=='ginestre'&&!Object.hasOwn(courses,circuitId))throw new RangeError('Unknown circuit '+circuitId);
 const meta=extension??(circuitId==='ginestre'?null:courses[circuitId]);
 const c=new T.CatmullRomCurve3((meta?meta.points:anchors).map(p=>new T.Vector3(...p)),true,'centripetal');
 c.arcLengthDivisions=16384;c.updateArcLengths();
 const length=c.getLength(),N=Math.ceil(length/2),ds=length/N, P=[];
 // A compact C2-smooth convex brow on the fast ridge return. It is the
 // physical centerline, not a camera animation or a scripted impulse.
 const brow=circuitId==='bayin'?{s:.8759*length,height:1.20,halfLength:21.5}:null;
 for(let i=0;i<N;i++){const q=c.getPointAt(i/N),s=i*ds,x=brow?(s-brow.s)/brow.halfLength:2;
  P.push({x:q.x,y:q.y+(Math.abs(x)<1?brow.height*(1-x*x)**3:0),z:q.z,s});}
 const seg=P.map((a,i)=>{const b=P[(i+1)%N],x=b.x-a.x,z=b.z-a.z;return{x,z,len2:x*x+z*z};});
 for(let i=0;i<N;i++){
  const a=P[(i+N-1)%N],b=P[(i+1)%N];
  P[i].yaw=Math.atan2(b.x-a.x,b.z-a.z);
 }
 for(let i=0;i<N;i++)seg[i].yawDelta=angular(P[(i+1)%N].yaw-P[i].yaw);
 function sample(s){const k=wrap(s,length)/ds,i=Math.min(N-1,k|0),f=k-i,a=P[i],b=P[(i+1)%N];
   return{x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f),z:lerp(a.z,b.z,f),yaw:a.yaw+seg[i].yawDelta*f};}
 function elevation(s){const k=wrap(s,length)/ds,i=Math.min(N-1,k|0);
   return lerp(P[i].y,P[(i+1)%N].y,k-i);}
 // Nearest line-segment, not nearest vertex; ensures smooth speed and lateral contact.
 const cellSize=36,grid=new Map(),key=(x,z)=>x*4096+z;
 for(let i=0;i<N;i++){const a=P[i],b=P[(i+1)%N],x0=Math.floor(Math.min(a.x,b.x)/cellSize),x1=Math.floor(Math.max(a.x,b.x)/cellSize),z0=Math.floor(Math.min(a.z,b.z)/cellSize),z1=Math.floor(Math.max(a.z,b.z)/cellSize);
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const k=key(x,z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i);}}
 // Precompute the occupied neighborhoods once. Keep the original cell
 // visit order so the first segment still wins any equal-distance tie.
 const offsets=[];
 for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)offsets.push(key(x,z));
 const neighborhoods=new Map(),seen=new Uint32Array(N),allSegments=P.map((_,i)=>i);
 for(const occupied of grid.keys())for(const offset of offsets){
  const cell=occupied-offset;
  if(neighborhoods.has(cell))continue;
  const candidates=[],stamp=neighborhoods.size+1;
  for(const delta of offsets){
   const bucket=grid.get(cell+delta);
   if(!bucket)continue;
   for(const i of bucket)if(seen[i]!==stamp){seen[i]=stamp;candidates.push(i);}
  }
  neighborhoods.set(cell,candidates);
 }
 function project(x,z,limit=Infinity){
   let best=Infinity,I=0,F=0;
   const gx=Math.floor(x/cellSize),gz=Math.floor(z/cellSize);
   let candidates=neighborhoods.get(key(gx,gz));
   if(!candidates&&limit<cellSize)return null;
   if(candidates||Number.isFinite(gx)&&Number.isFinite(gz)){
    candidates??=allSegments;
    for(;;){
     for(let k=0;k<candidates.length;k++){
      const i=candidates[k],a=P[i],b=seg[i],ax=x-a.x,az=z-a.z;
      const f=clamp((ax*b.x+az*b.z)/b.len2,0,1),dx=ax-f*b.x,dz=az-f*b.z,d=dx*dx+dz*dz;
      if(d<best){best=d;I=i;F=f;}
     }
     if(candidates===allSegments)break;
     const clearance=Math.min(x-(gx-1)*cellSize,(gx+2)*cellSize-x,z-(gz-1)*cellSize,(gz+2)*cellSize-z);
     if(!(clearance*clearance<Math.min(best,limit*limit)))break;
     candidates=allSegments;
    }
   }
   if(best>limit*limit)return null;
   const a=P[I],b=P[(I+1)%N],yaw=a.yaw+seg[I].yawDelta*F,px=lerp(a.x,b.x,F),pz=lerp(a.z,b.z,F);
   return{s:wrap((I+F)*ds,length),lateral:(x-px)*Math.cos(yaw)-(z-pz)*Math.sin(yaw),y:lerp(a.y,b.y,F),yaw,x:px,z:pz};
 }
 const width=6.2;
 // The two brief lay-bys and open fields are deliberate breaks in the restraint system.
 // Coast preserves the original turnout breaks. The new courses are closed-road
 // rallies: habitat, cut banks and furniture are behind demonstrably modeled steel.
 // Service openings on the approach straight stay clear of any structures.
 const defaults=meta&&circuitId!=='ginestre'?{'-1':[[.001,.071],[.077,.383],[.393,.778],[.785,.998]],'1':[[.001,.178],[.185,.547],[.554,.872],[.88,.998]]}:{'-1':[[.012,.178],[.19,.444],[.459,.621],[.704,.789],[.849,.976]],'1':[[.031,.116],[.204,.242],[.297,.387],[.423,.552],[.61,.745],[.806,.9]]};
 const ranges=extension?extendedBarriers(circuitId,defaults,length):defaults;
 const hasRail=(s,side)=>ranges[side>=0?'1':'-1'].some(([a,b])=>{const f=wrap(s,length)/length;return f>=a&&f<=b;});
 const checkpoints=meta?.checkpoints??[.155,.316,.491,.674,.84].map(v=>v*length);
 // The projected inside channel determines both the visible depression
 // and physical contact. Each alignment has its own measured stations.
 const gutterRanges=circuitId==='akina'?harunaChannels(meta,project,sample):[];
 const shape=u=>1-ease(.32,1,Math.abs(u));
 function getChannel(s){const p=(s>=0&&s<length)?s:wrap(s,length);for(const q of gutterRanges)if(p>=q.start&&p<=q.end)return q;return null;}
 function longitudinal(q,s){const p=(s>=0&&s<length)?s:wrap(s,length);return Math.min(ease(q.start,q.start+12,p),1-ease(q.end-12,q.end,p));}
 function gutterDepth(s,d){if(!gutterRanges.length)return 0;const q=getChannel(s);if(!q)return 0;return q.maxDepth*longitudinal(q,s)*shape((d-q.center)*2/q.width);}
 const surfaceY=(s,lateral=0)=>{
  const base=elevation(s),d=Math.abs(lateral);
  if(d<=width)return base+deck(d)-gutterDepth(s,lateral);
  const edge=clamp((d-width)/1.95,0,1);return base+deck(width)-.02-.16*edge-.08*edge*edge;
 };
 const track={circuitId,layout:extension?'grand':'classic',length,width,sample,surfaceY,project,points:P,checkpoints,checkpointNames:meta?.places??['Capo Basso','Belvedere','Tornanti','Pietra Alta','Vigneti'],name:meta?.name??'Costa delle Ginestre',hasRail,railRanges:ranges};
 const regional=regionalForks(circuitId,track.layout);
 const branches=regional??meta?.branches;
 if(regional?.length){track.routeChoices=true;track.rivalForks=true;}
 if(branches?.length)installNetwork(T,track,branches,{retainMainDynamics:!!regional});
 Object.assign(track,barriers(length,ranges,sample,circuitId==='ginestre'?PARAPETS:[],track.branches,
   circuitId==='city'?track.layout:null));
 if(circuitId==='akina'){
  if(meta.gradeStations){
   track.gradeBoards=approachGrades(track,meta.gradeStations);
   // Locate the lens tab on the pressed upper return of the real beam.
   // Align to its mesh knots, including through tight inside radii.
   track.reflectorSeat=(start,end,s,side)=>{
    const count=railStationCount(start,end);
    s=railStationS(start,end,Math.round(count*(s-start)/(end-start)),count);
    const p=sample(s),[dx,h]=RAIL_PROFILE.at(-1);
    return {s,d:side*(railBaseAt(start,end,s)-dx-.015),y:p.y-.19+h+.063,yaw:p.yaw,roll:PI};
   };
  }
  track.gutterRanges=Object.freeze(gutterRanges);track.gutterDepth=gutterDepth;
  track.gutterAt=s=>{const q=getChannel(s);return q?{...q,depth:q.maxDepth*longitudinal(q,s),profile:shape}:null;};
 }
 if(circuitId==='bayin'||meta?.surfaceSegments||track.branches){
  const parts=meta?.surfaceSegments?.map(q=>[q.id,q.label,q.type,q.from])??
    (track.branches?[['primary',meta.localName,'asphalt',0]]:[['steppe','草原高速','asphalt',0],['valley','河谷起伏','wornAsphalt',.177],['alluvium','砂石拉力','gravel',.366],['gorge','峡谷连续弯','packedGravel',.532],['ridge','九曲十八弯','chipSeal',.732]]);
  const segments=parts.map(([id,label,type,from],i)=>Object.freeze({id,label,type,from,to:parts[i+1]?.[3]??1,start:from*length,end:(parts[i+1]?.[3]??1)*length}));
  track.surfaceSegments=Object.freeze(segments);if(brow)track.crest=Object.freeze({...brow});
  track.segmentAt=s=>{const p=s>=0&&s<length?s:wrap(s,length);for(let i=segments.length-1;i>0;i--)if(p>=segments[i].start)return segments[i];return segments[0];};
  track.surfaceType=s=>track.segmentAt(s).type;
 }
 if(track.branches){
  const unsealed=track.surfaceSegments?.filter(q=>/gravel/i.test(q.type)).map(q=>[q.start,q.end])??[];
  track.paintGaps={0:unsealed};
  for(const side of [-1,1])track.paintGaps[side]=unsealed.concat(
   track.branches.flatMap(b=>b.mouths.filter(m=>m.side===side).map(m=>[m.lo,m.hi])));
 }
 if(meta)track.practiceSections=makeSections(track,meta);
 return track;
}
function raster(T,name,data,size,color=false,height=size){
 const tx=new T.DataTexture(data,size,height,T.RGBAFormat,T.UnsignedByteType);
 tx.name=name;if(color)tx.colorSpace=T.SRGBColorSpace;tx.wrapS=tx.wrapT=T.RepeatWrapping;
 tx.generateMipmaps=true;tx.minFilter=T.LinearMipmapLinearFilter;tx.magFilter=T.LinearFilter;tx.anisotropy=4;tx.needsUpdate=true;return tx;
}
function roadTexture(T,W=320){
 const count=W*W,rng=randomGenerator(67019),h=new Float32Array(count),a=new Uint8Array(count*4),n=new Uint8Array(count*4);
 // Fine chipped aggregate, tar/grit variation, shallow damp patches. Seamless at tile edges.
 let fields=[4,8,16,32].map(f=>[f,Float32Array.from({length:f*f},()=>rng())]);
 function snoise(arr,x,z){const [f,q]=arr,xx=x*f/W,zz=z*f/W,i=Math.floor(xx),j=Math.floor(zz),fx=ease(0,1,xx-i),fz=ease(0,1,zz-j);
  const ix=i%f,jz=j%f;return lerp(lerp(q[jz*f+ix],q[jz*f+(i+1)%f],fx),lerp(q[((j+1)%f)*f+ix],q[((j+1)%f)*f+(i+1)%f],fx),fz);}
 for(let z=0;z<W;z++)for(let x=0;x<W;x++){
  const i=z*W+x,j=4*i,lg=snoise(fields[0],x,z),md=snoise(fields[1],x,z),sm=snoise(fields[2],x,z),dust=snoise(fields[3],x,z),grit=rng(),chip=grit>.86?(grit-.86)*92:0;
  const moist=ease(.51,.84,lg*.70+md*.30),luma=67+3.1*(lg-.48)+6.4*(sm-.44)+8*(dust-.53)+(grit-.5)*19+chip-moist*4;
  h[i]=grit*.64+chip*.02+sm*.2+dust*.1;
  a[j]=luma*.993;a[j+1]=luma*1.009;a[j+2]=luma*1.028;a[j+3]=255;
 }
 for(let z=0;z<W;z++)for(let x=0;x<W;x++){const j=(z*W+x)*4;
  const nx=(h[z*W+(x+1)%W]-h[z*W+(x+W-1)%W])*.72,nz=(h[((z+1)%W)*W+x]-h[((z+W-1)%W)*W+x])*.72,k=1/Math.hypot(nx,nz,1);
  n[j]=127.5*(1-nx*k);n[j+1]=127.5*(1-nz*k);n[j+2]=127.5*(1+k);n[j+3]=255;
 }
 return {map:raster(T,'Weathered basalt aggregate / albedo',a,W,true),normalMap:raster(T,'Chipped asphalt / micro normal',n,W)};
}
// Circuit-wide aggregate age, edge dust and burnishing, independent of repeated microtexture.
// This returns only a sampler; dry does not allocate a full wet texture or imply standing water.
function roadMoisture(T,L,W,quick=false,paths){
 const [inside,outside]=paths??[1.88,4.12];
 const rnd=randomGenerator(842785),mk=(a,b)=>[a,b,Float32Array.from({length:a*b},rnd)];
 const clouds=mk(7,62),mottle=mk(13,213),traces=mk(5,86);
 function noise(field,u,v){const [a,b,A]=field,uu=clamp(u,0,.999999)*a,vv=wrap(v,1)*b;
   const i=uu|0,j=vv|0,x=ease(0,1,uu-i),y=ease(0,1,vv-j),j1=(j+1)%b,i1=Math.min(i+1,a-1);
   return lerp(lerp(A[i+j*a],A[i1+j*a],x),lerp(A[i+j1*a],A[i1+j1*a],x),y);}
 function read(d,s){const f=(d/W+1)*.5,st=s/L,lc=noise(clouds,f,st),md=noise(mottle,f,st),
   kink=(noise(traces,d>0?.62:.17,st)-.5)*.56,side=Math.abs(d),
   tire=Math.exp(-Math.pow((side-inside-kink)*2.25,2))+Math.exp(-Math.pow((side-outside-kink)*1.97,2)),
   gutter=ease(4.92,6.2,side),dp=.55*lc+.31*md+gutter*.31;
   const wet=ease(.24,.86,dp)*(1-.57*clamp(tire,0,1));
   return {wet,tire,md};}
 return {read};
}
function paintGrain(T,W=128,haruna=false){
 const r=randomGenerator(4441),a=new Uint8Array(W*W*4);
 const grid=16,cells=Float32Array.from({length:grid*grid},r);
 const sample=(i,j)=>cells[(i%grid)+(j%grid)*grid];
 for(let y=0;y<W;y++)for(let x=0;x<W;x++){
  const k=(x+y*W)*4,n=r(),u=x/W*grid,v=y/W*grid,i=u|0,j=v|0,du=ease(0,1,u-i),dv=ease(0,1,v-j);
  const grain=lerp(lerp(sample(i,j),sample(i+1,j),du),lerp(sample(i,j+1),sample(i+1,j+1),du),dv);
  const exposed=grain<.32&&n>.68 || n>.978;
  const c=clamp(haruna?208+27*grain+19*n:177+63*grain+19*n,0,255);
  a[k]=c;a[k+1]=c;a[k+2]=c*.976;a[k+3]=exposed?0:255;
 }
 return raster(T,'Limestone inlaid grit / worn waterborne traffic paint',a,W,true);
}
function zincGrain(T,W=128){
 const a=new Uint8Array(W*W*4),r=new Uint8Array(a.length),rnd=randomGenerator(6631),centres=[];
 for(let j=0;j<11;j++)for(let i=0;i<16;i++)centres.push([i+(rnd()-.5)*.89,j+(rnd()-.5)*.89,rnd()]);
 for(let y=0;y<W;y++)for(let x=0;x<W;x++){
  const p=x/W*16,q=y/W*11,i=p|0,j=q|0,k=(x+y*W)*4;
  let best=9,second=9,grain=.5;
  for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
   const a0=i+u,b0=j+v,xx=(a0+16)%16,yy=(b0+11)%11,c=centres[yy*16+xx];
   const dt=(p-(c[0]+a0-xx))**2+(q-(c[1]+b0-yy))**2;
   if(dt<best){second=best;best=dt;grain=c[2];}else if(dt<second)second=dt;
  }
  const t=y/W,border=1-ease(0,.15,second-best),streak=.5+.5*Math.cos(x/W*TAU*19+2*Math.sin(t*3)),n=rnd(),
   oxid=ease(.64,.92,grain*.63+.30*streak+.13*n),d=219+29*(grain-.44)-8*border-34*oxid+9*(n-.5),g=(.62+.12*grain+.14*oxid)*255;
  a[k]=d*(1+.030*oxid);a[k+1]=d;a[k+2]=d*(1-.045*oxid);a[k+3]=255;r[k]=r[k+1]=r[k+2]=g;r[k+3]=255;
 }
 return {map:raster(T,'Galvanized barrier / visible zinc spangle',a,W,true),roughnessMap:raster(T,'Zinc dulling and salt streaks',r,W)};
}
function arrays(){return {pos:[],uv:[],col:[],idx:[],uv1:null};}
function vbuf(a,x,y,z,u=0,v=0,c=[1,1,1]){const i=a.pos.length/3;a.pos.push(x,y,z);a.uv.push(u,v);a.col.push(c[0],c[1],c[2]);return i;}
function geometry(T,a){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a.pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(a.uv,2));if(a.uv1)g.setAttribute('uv1',new T.Float32BufferAttribute(a.uv1,2));if(a.paintEdge)g.setAttribute('paintEdge',new T.Float32BufferAttribute(a.paintEdge,2));g.setAttribute('color',new T.Float32BufferAttribute(a.col,3));g.setIndex(a.idx);g.computeVertexNormals();g.computeBoundingSphere();return g;}
function off(p,d,y=0){return [p.x+Math.cos(p.yaw)*d,p.y+y,p.z-Math.sin(p.yaw)*d];}
function deck(d){return -.085*Math.pow(Math.abs(d)/6.2,1.7);}
function travelA(v){return Math.sin(.0087*v+.83)*.014+Math.sin(.0251*v-.51)*.011+Math.sin(v*.184)*.009;}
function paintStrip(arr,track,s1,s2,d1,d2,h=.026,variation=1,step=2.55,shift){
 if(track.branches){
  // Cut paint at unsealed stretches and on the diverging side of each Y.
  // The Alpine and canyon edge stripes are 3.52 and 3.86 m from
  // the centre. Measure the stripe centre, not the inside of its paint.
  const edge=track.routeChoices?Math.abs((d1+d2)*.5)>3:Math.abs(d1)>4;
  const gaps=track.paintGaps[edge?Math.sign(d1):0];
  for(const [a,b] of gaps)if(s1<b&&s2>a){
   if(s1<a-.002)paintStrip(arr,track,s1,a,d1,d2,h,variation,step,shift);
   if(s2>b+.002)paintStrip(arr,track,b,s2,d1,d2,h,variation,step,shift);
   return;
  }
 }
 if(track.circuitId==='bayin'){const bands=track.surfaceSegments,from=bands[2].start,to=bands[3].end;
  if(s1<to&&s2>from){if(s1<from-.002)paintStrip(arr,track,s1,from,d1,d2,h,variation,step);if(s2>to+.002)paintStrip(arr,track,to,s2,d1,d2,h,variation,step);return;}}
 const {sample}=track,n=Math.max(1,Math.ceil((s2-s1)/step)),start=arr.pos.length/3;
 arr.paintEdge??=[];
 for(let i=0;i<=n;i++){const s=lerp(s1,s2,i/n),p=sample(s),w=variation+travelA(s),r=(shift?.(s)??0)+(h<.042?.008*(Math.sin(s*.78)+.42*Math.cos(s*1.63)):0);
  for(const d0 of [d1,d2]){const d=d0+r;vbuf(arr,...off(p,d,deck(d)+h-(track.gutterDepth?.(s,d)||0)),d*1.5,s*1.5,[w,w,w]);arr.paintEdge.push(d0-d1,d2-d1);}}
 for(let i=0;i<n;i++){const b=start+i*2;arr.idx.push(b,b+2,b+1,b+1,b+2,b+3);}
}
function closeMaterial(T,params){return new T.MeshStandardMaterial(params);}
export function createTrack(T,scene,{quickArt=false,circuitId='ginestre',layout,mesaSample=false}={}){
 const extension=layout==='grand'?grandRoute(circuitId):null;
 const track=route(T,circuitId,extension);
 if(!scene)return track;
 const meta=circuitId==='ginestre'?null:extension?.branches?.length?extension:courses[circuitId];
 const {length:L,sample,project,hasRail,width:W}=track,group=new T.Group();group.name=meta?meta.route+' • '+meta.name:'SP 24 • Costa delle Ginestre';scene.add(group);
 function mesh(label,a,mat,shadow=false,cast=false){if(!a.pos.length)return;const m=new T.Mesh(geometry(T,a),mat);m.name=label;m.receiveShadow=shadow;m.castShadow=cast;group.add(m);return m;}
 const scans=[];const addScan=(m,opts)=>{const p=applyRoadScan(T,m,opts);if(p)scans.push(p);};
 const road=arrays(),shoulder=arrays(),N=Math.ceil(L/(quickArt?3.1:2.6)),lanes=quickArt?[-W,-5.45,-4.12,-3.03,-1.88,-.49,0,.49,1.88,3.03,4.12,5.45,W]:[-W,-5.75,-5.15,-4.32,-3.91,-3.1,-2.3,-1.83,-.48,0,.48,1.83,2.3,3.1,3.91,4.32,5.15,5.75,W];
 const scenicRim=circuitId==='desert'&&!mesaSample;
 const paths=scenicRim?rimRock.wheelPaths:(circuitId==='alpine'||circuitId==='city'||circuitId==='forest')?roadCourses[circuitId].wheelPaths:undefined;
 const rn=randomGenerator(126),weather=roadMoisture(T,L,W,quickArt,paths),dress=dressingProfile(circuitId),braking=surveyBraking(track),finish=[];road.uv1=[];
 track.roadMarkingStyle=dress.style;
 // Longitudinal and lateral knots are adaptive. The dense drainage profile
 // exists only through the surveyed bends. Include exact Bayin material boundaries so tyre/art agree.
 const part={asphalt:[],wornAsphalt:[],gravel:[],packedGravel:[],chipSeal:[],channel:[]};
 if((!track.surfaceSegments||track.routeChoices)&&!track.gutterRanges){
  // Preserve the established V8 fast path: no per-row topology allocation or full
  // vertex/index clone when the course only has the original unbroken asphalt.
  for(let i=0;i<=N;i++){const s=i*L/N,p=sample(s);for(const d of lanes){const {wet,tire,md}=weather.read(d,s),side=d>0?1:0,fade=ease(4.7,6.25,Math.abs(d)),val=.954+.115*(md-.44)-.116*wet-.048*tire+Math.sin(s*.021+side)*.017+fade*.12+rn()*.009;
   vbuf(road,...off(p,d,deck(d)),d/2.1,s/(L/Math.round(L/2.1)),[val*(1+.025*fade),val,val*(1-.08*fade)]);road.uv1.push((d/W+1)*.5,s/L);finish.push(Math.round(255*clamp(.10+.74*md+.16*fade-.09*tire,0,1)));}
   for(let j=0;j<lanes.length-1&&i<N;j++){const b=i*lanes.length+j;road.idx.push(b,b+lanes.length,b+1,b+1,b+lanes.length,b+lanes.length+1);}}
  part.asphalt=road.idx;
 }else{
 const stations=Array.from({length:N+1},(_,i)=>i*L/N);
 if(track.surfaceSegments){for(const q of track.surfaceSegments.slice(1))stations.push(q.start);if(track.crest)for(let s=track.crest.s-22;s<track.crest.s+22;s+=1.2)stations.push(s);}
 const stops=[-1,-.83,-.67,-.50,-.32,0,.32,.50,.67,.83,1];
 for(const q of track.gutterRanges??[]){for(let t=q.start;t<q.end;t+=1.35)stations.push(t);stations.push(q.end);}
 stations.sort((a,b)=>a-b);let ss=stations.filter((v,k)=>!k||v-stations[k-1]>.00001);
 const rows=[];
 for(const s of ss){const p=sample(s),channel=track.gutterAt?.(s),cs=channel?[...lanes,...stops.map(t=>channel.center+t*.5*channel.width)].sort((a,b)=>a-b):lanes,first=road.pos.length/3;
  rows.push({s,cs,first});for(const d of cs){const {wet,tire,md}=weather.read(d,s),hSide=d>0?1:0,fade=ease(4.7,6.25,Math.abs(d));
   const val=.954+.115*(md-.44)-.116*wet-.048*tire+Math.sin(s*.021+hSide)*.017+fade*.12+rn()*.009,depth=track.gutterDepth?.(s,d)||0;
   const floorWear=channel&&Math.abs(channel.center-d)<channel.width*.512?.84+.14*tire+.035*Math.sin(s*.77):1;
   vbuf(road,...off(p,d,deck(d)-depth),d/2.1,s/(L/Math.round(L/2.1)),[val*(1+.025*fade)*floorWear,val*floorWear,val*(1-.08*fade)*floorWear]);road.uv1.push((d/W+1)*.5,s/L);finish.push(Math.round(255*clamp(.10+.74*md+.16*fade-.09*tire,0,1)));
  }
 }
 for(let i=0;i<rows.length-1;i++){const a=rows[i],b=rows[i+1],mid=(a.s+b.s)*.5,gm=track.gutterAt?.(mid),zone=track.surfaceType?.(mid)||'asphalt';let ai=0,bi=0;
  const pick=d=>gm&&Math.abs(d-gm.center)<gm.width*.50001?part.channel:part[zone];
  while(ai<a.cs.length-1||bi<b.cs.length-1){const av=a.cs[ai+1]??Infinity,bv=b.cs[bi+1]??Infinity,A=a.first+ai,B=b.first+bi;
   if(Math.abs(av-bv)<.00001){const arr=pick((a.cs[ai]+av)*.5);arr.push(A,B,A+1,A+1,B,B+1);ai++;bi++;}
   else if(av<bv){pick((a.cs[ai]+av+b.cs[bi])/3).push(A,B,A+1);ai++;}
   else{pick((a.cs[ai]+b.cs[bi]+bv)/3).push(A,B,B+1);bi++;}
  }
 }
 }
 const roadMaps=roadTexture(T,quickArt?96:320);
 const dryProfiles={yunling:[0xb4b1a9,.93,.41],ginestre:[0xe9e5df,.87,.56],alpine:[0xc5c7c7,.91,.46],desert:[0xb9a08a,.98,.24],city:[0xb5b7b1,.90,.50],forest:[0x898d85,.94,.28],akina:[0x9fa5aa,.92,.42],bayin:[0xbfbcb1,.97,.28]};
 const [roadTone,dryRoughness,reflections]=dryProfiles[circuitId]??dryProfiles.ginestre;
 // The moisture map is an authored pattern, not a perpetual wet surface.
 // Dry tarmac preserves the PBR texture without weather-specific highlights.
 const asphalt=closeMaterial(T,{...roadMaps,normalScale:new T.Vector2(.21,.21),color:roadTone,vertexColors:true,roughness:dryRoughness,metalness:0,envMapIntensity:reflections});
 const asphaltScan={albedo:'basalt-albedo.webp',normal:'basalt-normal.webp',normalWeight:.64,anisotropy:8};
 const wearingCourseScan={...asphaltScan,wear:'aerial-asphalt-wear.webp'};
 addScan(asphalt,wearingCourseScan);installFinish(asphalt,circuitId);
 // On a clear day the middle of the lane is open-grained and dry, with a little
 // retained moisture beyond the heavy tyre paths by the drains. Film is illumination,
 // not an acetate overlay or the always-wet road; active rain adds its own wider pool.
 if(circuitId==='city'){
  const prev=asphalt.onBeforeCompile,ck=asphalt.customProgramCacheKey;asphalt.customProgramCacheKey=()=>ck.call(asphalt)+'|port-catchpit';
  asphalt.onBeforeCompile=function(sh,r){prev.call(this,sh,r);sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 portLane;').replace('#include <begin_vertex>','#include <begin_vertex>\nportLane=uv;');
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 portLane;').replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   // Crossfall to the narrow heel of the open drain, not both wheel paths.
   float shoreEdge=1.-smoothstep(.05,.38,abs(2.1*abs(portLane.x)-5.86));
   float poolPhase=fract(portLane.y*.062-1.3*sign(portLane.x));
   float fadeDrain=1.-smoothstep(13.,48.,length(vViewPosition));
   float saltFilm=shoreEdge*smoothstep(.27,.45,poolPhase)*(1.-smoothstep(.46,.63,poolPhase))*fadeDrain;
   roughnessFactor*=1.-.23*saltFilm;diffuseColor.rgb*=1.-.25*saltFilm;`);};}

 // All regional road pieces share geometry buffer attributes (including smooth boundary normals)
 // but each gets its own tight culling bounds. No five full road vertex buffers.
 if(road.idx!==part.asphalt)for(const k of Object.keys(part))for(const n of part[k])road.idx.push(n);
 const sourceGeo=geometry(T,road);sourceGeo.setAttribute('roadFinish',new T.Uint8BufferAttribute(finish,1,true));const pos=sourceGeo.attributes.position,pt=new T.Vector3();
 if(track.branches)surveyMouths(T,sourceGeo,track);
 function surfaceMesh(key,title,material){const ids=part[key];if(!ids.length)return;if(ids.length===road.idx.length){const o=new T.Mesh(sourceGeo,material);o.name='Worn basalt asphalt / crowned & lightly damp'+title;o.userData.drivingSurface=key;o.receiveShadow=true;group.add(o);return o;}const sg=new T.BufferGeometry();for(const k in sourceGeo.attributes)sg.setAttribute(k,sourceGeo.attributes[k]);sg.setIndex(ids);const bounds=new T.Box3();
  for(const i of ids)bounds.expandByPoint(pt.fromBufferAttribute(pos,i));sg.boundingBox=bounds;sg.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
  const o=new T.Mesh(sg,material);o.name='Worn basalt asphalt / crowned & lightly damp'+title;o.userData.drivingSurface=key;o.receiveShadow=true;group.add(o);return o;}
 surfaceMesh('asphalt','',asphalt);
 if(part.channel.length){
  const concrete=closeMaterial(T,{color:0x8e8d76,vertexColors:true,roughness:.79,metalness:0,normalScale:new T.Vector2(.18,.18)});
  surfaceMesh('channel',' / Akina recessed concrete drainage',concrete);
  addScan(concrete,{albedo:'limewash.webp',normal:'plaster-normal.webp',normalWeight:.22,anisotropy:4});
  finishHarunaDrainage(concrete,track);
 }
 const materials={asphalt};
 if(track.surfaceSegments){
  const styles=[['wornAsphalt',' / river valley patchwork',0xacaaa1,.92,.33],['gravel',' / gravel fan',0xc0a681,1,.88],['packedGravel',' / compact canyon aggregate',0xab9384,.91,.42],['chipSeal',' / ridge rolled chip seal',0xc0bfaa,.91,.49]];
  for(const [key,title,color,roughness,norm] of styles){
   if(!part[key].length&&!track.branches?.some(b=>b.surface===key))continue;
   const m=materials[key]=closeMaterial(T,{...roadMaps,normalScale:new T.Vector2(norm,norm),roughness,metalness:0,color,vertexColors:true});surfaceMesh(key,title,m);if(key==='wornAsphalt'||key==='chipSeal')addScan(m,{...wearingCourseScan,normalWeight:key==='chipSeal'?.73:.34});
   if(key==='wornAsphalt'||key==='chipSeal')installFinish(m,circuitId);
  }
  async function addBallast(){
   const {paveBayin}=await import('../../assets/terrain/region-light.mjs');
   await Promise.all(['gravel','packedGravel'].map(async kind=>{
    const material=materials[kind];if(!material)return;
    await paveBayin(T,material,kind);
    installUnsealedFinish(T,material,track,kind==='packedGravel');
    if(track.branches)finishFork(material,true);
   }));
  }
  if(typeof window!=='undefined'&&typeof Image==='function'&&typeof requestAnimationFrame==='function')scans.push(new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(addBallast().catch(()=>false))))));
 }
 // The 1.95 m driveable shoulder retains the original physics cross-section. Beyond it
 // a different, 2.0–2.5 m deep siding descends into actual terrain triangles. Baked rail
 // contact shadow and plant/ballast transition are folded into this one existing draw.
 const foundationWidth=1.95,bands=13,vergeAttrib=[],toeRows=[],rock=new T.Color(dress.stone),soil=new T.Color(dress.soil);
 // A compacted quay and a loose mountain fill have very different margins.
 // Only the fill outside the surveyed shoulder can be cut or heaped.
 const bankRelief=({city:.028,ginestre:.092,alpine:.154,bayin:.123,desert:.145,akina:.119,forest:.137})[circuitId]??.09;
 const retain=deck(W)-.02-.16-.08,shade=(v,a,b)=>[(lerp(a.r,b.r,v)),lerp(a.g,b.g,v),lerp(a.b,b.b,v)];
 const seal=new T.Color(circuitId==='city'?0x545d5e:circuitId==='akina'?0x666968:circuitId==='desert'?0x77746a:0x686a68);
 for(const side of [-1,1]){
  const start=shoulder.pos.length/3,ranges=track.railRanges[side].map(([a,b])=>[a*L,b*L]);
  for(let i=0;i<=N;i++){const s=i*L/N,p=sample(s),run=ranges.find(([a,b])=>s>=a&&s<=b),
   fadeRail=run?ease(0,4.6,Math.min(s-run[0],run[1]-s)):0,
   railD=run?railBaseAt(run[0],run[1],s):8.03,railOffset=railD-W,post=run?(.5+.5*Math.cos((s-run[0]-2.1)*(2*PI/4.2)))**8:0;
   // The first and final station must have identical colors and lateral placement.
   // Vary at several wavelengths along the route, without a straight geometric seam.
   const angle=TAU*(i%N)/N,drift=.55*Math.sin(angle*9+side*.7)+.31*Math.sin(angle*23+side*1.8)+.14*Math.cos(angle*47-side),
    bankX=p.x+side*Math.cos(p.yaw)*9,bankZ=p.z-side*Math.sin(p.yaw)*9,
    wash=.57*Math.sin(bankX*.32+bankZ*.49+2.8*drift)+.43*Math.sin(.92*bankZ-.69*bankX+side),
    extra=2.25+.24*(.34*drift+.66*wash),outer=foundationWidth+extra,mid=foundationWidth+(.55+.10*wash)*extra,edgeB=Math.min(outer-.13,Math.max(foundationWidth+.14,railOffset+.40));
   const offsets=[0,.30,.54,1.03,Math.min(1.43,railOffset-.42),foundationWidth,railOffset-.16,railOffset,railOffset+.15,edgeB,mid,foundationWidth+.81*extra,outer].sort((a,b)=>a-b);
   // Keep below the elevated Bayin bridge, not a filled ballast embankment across its river.
   const bridgeCoverage=track.circuitId==='bayin'?1-ease(12,22,Math.abs(s-.171*L)):
    extension&&circuitId==='forest'?1-ease(alderBridge.halfSpan-3,alderBridge.halfSpan+6,Math.abs(s-alderBridge.centre)):0;
   const row=[];
   for(let j=0;j<bands;j++){
    const x=offsets[side>0?j:bands-1-j],d=(W+x)*side,e=clamp(x/foundationWidth,0,1),lin=clamp((x-foundationWidth)/extra,0,1);
    const mountain=circuitId==='akina';
    const str=mountain?ease(.27,1.65,x+.26*drift):clamp(e*.69+.28*ease(.42,1.35,x+.14*drift),0,1),plant=clamp(ease(mountain?.47:1.05,outer-.15,x+drift*(mountain?.46:.25))*(1-bridgeCoverage),0,1),
     base=shade(str,seal,rock),outerTone=shade(plant,rock,soil),v=.96+.10*drift+.018*Math.cos(angle*71+side*x*1.72);
    const dd=(x-railOffset)/.28,ao=fadeRail*Math.exp(-dd*dd*.73)*(.125+.085*post)+.090*Math.exp(-(((x-.21)/.26)**2));
    const c=base.map((b,k)=>lerp(b,outerTone[k],plant)*v*(1-ao));
    const y=lin?retain-.31*lin:deck(W)-.02-.16*e-.08*e*e;
    const ix=vbuf(shoulder,...off(p,d,y),d/2,s/(L/Math.round(L/2)),c);vergeAttrib.push(x,plant);
    if(lin>0){row.push(ix,lin);if(x===outer)row.toe=ix;}
   }
   toeRows.push([p.y+retain,row,bridgeCoverage,wash]);
   if(i<N)for(let j=0;j<bands-1;j++){const b=start+i*bands+j;shoulder.idx.push(b,b+bands,b+1,b+1,b+bands,b+bands+1);}
  }
 }
 // Keep opaque depth testing and write the same geometric depth. Only the
 // last grounded part of the batter mixes with the *already shaded* ground.
 // Keep the destination alpha intact (the rain pass uses it as a film mask).
 const grit=closeMaterial(T,{color:circuitId==='forest'?0xc7c0a4:0xfffdf7,roughness:1,metalness:.0,vertexColors:true,normalMap:roadMaps.normalMap,normalScale:new T.Vector2(.67,.67),
  blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor});
 shoulderFinish(grit,circuitId);addScan(grit,{albedo:'shoulder-gravel.webp'});
 let fitBranchBanks;
 if(track.branches){
  for(const m of ['asphalt','wornAsphalt','chipSeal'])if(materials[m])finishFork(materials[m]);
  fitBranchBanks=buildBranchRoads(T,group,track,materials,grit);
 }
 const apronSkirt=mesh('Sealed road shoulder / camber to limestone gravel',shoulder,grit,true);
 const groundContact=new T.Uint8BufferAttribute(new Uint8Array(shoulder.pos.length/3),1,true);
 apronSkirt.geometry.setAttribute('vergeContact',groundContact);
 apronSkirt.geometry.setAttribute('vergeBand',new T.Float32BufferAttribute(vergeAttrib,2));if(circuitId==='ginestre'){const moments=new Uint8Array(apronSkirt.geometry.attributes.position.count);moments.fill(128);apronSkirt.geometry.setAttribute('vergeHabitat',new T.BufferAttribute(moments,1,true));}apronSkirt.userData.verge={foundation:foundationWidth,added:[2.01,2.49],soil:dress.soil,stone:dress.stone,railOcclusion:'baked/local',regions:dress.locale};
 chunkShoulders(T,group,apronSkirt,N+1,bands);
 track.installShoulderFilm=()=>installShoulderFilm(T,group,foundationWidth);
 let bankReady;
 track.shoulderReady=new Promise(resolve=>{bankReady=resolve;});
 // One call from terrain startup. Sample the actual ground under each outer knot.
 track.conformShoulderToGround=function(ground,terrain,mayWork){
  if(typeof ground!=='function'||this.vergeConformed||this.vergeConforming)return false;
  if(fitBranchBanks){fitBranchBanks(ground,terrain);fitBranchBanks=null;}
  const g=apronSkirt.geometry,pos=g.getAttribute('position'),norm=g.getAttribute('normal');
  if(terrain?.scansReady)terrain.scansReady.then(()=>{let ref=null;terrain.group?.traverse?.(o=>{if(!ref)ref=o.material?.userData?.vergeScan;});
   if(ref?.map){grit.userData.vergeScan=ref;if(grit.userData.vergeUniforms){const u=grit.userData.vergeUniforms;u.vgScan.value=ref.map;u.vgScale.value=ref.scale;u.vgNeutral.value=ref.neutral;u.vgSource.value=1;
    if(u.vgWash&&ref.wash&&ref.scree){u.vgWash.value=ref.wash;u.vgScree.value=ref.scree;u.vgMeasured.value=1;}}}}).catch(()=>{});
  // Terrain texture is optional. The physics foundation and full-width fallback
  // are visible immediately. In a browser, update the optional soil toe while in
  // menu/paused, in 3.5ms slices; no landscaping work runs inside a live lap.
  const xyz=pos.array,nn=norm.array,cc=g.attributes.color.array,hab=g.attributes.vergeHabitat?.array,site={y:NaN,r:0,g:0,b:0,hab:.5},readVertex=typeof terrain?.groundVertexAt==='function',span=bands,len=N+1,slab=span*len,scope=this;
  const begin=performance.now(),asyncWork=typeof mayWork==='function'&&typeof requestAnimationFrame==='function';
  let pass=0,i=0,activeMs=0,slices=0,maxSlice=0;
  function one(index){
   const [top,row,bridge,wash]=toeRows[index];
   if(pass===0){const toe=row.toe,x=xyz[toe*3],z=xyz[toe*3+2];site.y=NaN;if(readVertex)terrain.groundVertexAt(x,z,site);
    const exact=Number.isFinite(site.y),floor=exact?site.y:ground(x,z);if(!Number.isFinite(floor))return;const target=lerp(floor-.048,top-.36,bridge);
    // A cut seen from the lower road can silhouette against sky. Its upper
    // bank has no terrain behind it to composite with. Keep the slope opaque
    // all the way down to its buried toe, mixing only on shallow transitions.
    const exposed=track.routeChoices&&circuitId!=='city'&&top-floor>.26&&track.branches.some(b=>
     b.side===(index>=len?1:-1)&&Math.abs((index%len)*L/N-(b.start+b.end)*.5)<(b.end-b.start)*.5+8);
    const blend=exposed?1-ease(.26,.58,top-floor):1;
    for(let k=0;k<row.length;k+=2){const ix=row[k],l=row[k+1],f=l*(.69+.31*l);
     // A single slope from the rail to the buried toe cut through knolls and
     // hovered over gullies. Fit the local grade, with a compacted shelf at
     // the top and a shallow fan or rill in the middle. The span stays dry.
     const measured=ix===toe?floor:ground(xyz[ix*3],xyz[ix*3+2]);
     const base=Number.isFinite(measured)?measured:floor;
     const apron=l*l*(3.-2.*l);
     const depth=clamp((top-base)*1.85,0,1);
     const runout=bankRelief*depth*16*l*l*(1-l)*(1-l)*
      (.72*wash+.28*Math.sin(1.6*xyz[ix*3]-.43*xyz[ix*3+2]));
     const bench=lerp(top-.28*l*(1-l),lerp(floor,base,.72)-.048,apron)+runout;
     const altitude=lerp(bench,lerp(top,target,f),bridge);
     xyz[ix*3+1]=altitude;
     // No bleed from the sky or river across a bridge, a high fill or
     // uninitialised terrain. Zero cover on the full physical foundation.
     const seat=1-ease(.0,.29,altitude-base);
     groundContact.array[ix]=Math.round(255*seat*(1-bridge)*ease(.04,.71,l)*blend);
     // The toe inherits the mesh's actual linear vertex colour, not a global biome colour.
     // Blend past the rail only, leave the suspended crossing and AO beneath the W-beam alone.
     if(exact){const w=ease(.28,1,l)*(1-bridge),j=ix*3;cc[j]=lerp(cc[j],site.r,w);cc[j+1]=lerp(cc[j+1],site.g,w);cc[j+2]=lerp(cc[j+2],site.b,w);
      if(hab)hab[ix]=Math.round(255*lerp(.5,clamp(site.hab??.5,0,1),w));}
    }return;}
   const side=index>=len?1:0,j=index%len,prev=((j-1+N)%N)*span+side*slab,nxt=((j+1)%N)*span+side*slab;
   for(let m=0;m<row.length;m+=2){const ix=row[m],col=ix%span,at=ix*3,l=3*(ix-(col?1:0)),r=3*(ix+(col+1<span?1:0)),a=3*(prev+col),b=3*(nxt+col);
    const lx=xyz[r]-xyz[l],ly=xyz[r+1]-xyz[l+1],lz=xyz[r+2]-xyz[l+2],tx=xyz[b]-xyz[a],ty=xyz[b+1]-xyz[a+1],tz=xyz[b+2]-xyz[a+2];
    const nx=ty*lz-tz*ly,ny=tz*lx-tx*lz,nz=tx*ly-ty*lx,inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);nn[at]=nx*inv;nn[at+1]=ny*inv;nn[at+2]=nz*inv;
   }
  }
  function advance(){
   if(asyncWork&&!mayWork()){setTimeout(schedule,650);return;}
   const t=performance.now();do{
    one(i++);if(i>=toeRows.length){i=0;pass++;}
    if(pass===2)break;
   }while(!asyncWork||performance.now()-t<3.5);
   const took=performance.now()-t;maxSlice=Math.max(maxSlice,took);activeMs+=took;slices++;
   if(pass===2){pos.needsUpdate=true;norm.needsUpdate=true;groundContact.needsUpdate=true;if(readVertex){g.attributes.color.needsUpdate=true;if(hab)g.attributes.vergeHabitat.needsUpdate=true;}if(g.boundingSphere)g.boundingSphere.radius+=8;
    scope.vergeConformed=true;scope.vergeConforming=false;toeRows.length=0;scope.vergeTiming={wall:performance.now()-begin,active:activeMs,slices,maxSlice};bankReady();return;}
   schedule();
  }
  function schedule(){if(typeof requestIdleCallback==='function')requestIdleCallback(advance,{timeout:400});else requestAnimationFrame(advance);}
  scope.vergeConforming=true;if(asyncWork)schedule();else advance();return true;
 };
 const line=arrays(),dark=arrays(),akinaCenter=circuitId==='ginestre'?line:arrays();
 // Region paint follows actual changes in sight distance. Lanes and rail geometry are not altered.
 const freshRanges=meta?[[0,.045*L],...track.practiceSections.map(p=>[p.start,p.end]),[L-90,L]]:[[0,136],[267,351],[905,1116],[1363,1450],[1948,2028],[L-90,L]];
 const cuts=[...new Set([0,L,...freshRanges.flat()])].sort((a,b)=>a-b);
 const edgePaint=scenicRim?rimRock.edge:({forest:cedarLane,city:freightLane,bayin:bayinLaneEdge,ginestre:ginestreLaneEdge,alpine:galibierLaneEdge})[circuitId]??5.57;
 const bridgePaint=extension&&circuitId==='forest'?track.practiceSections.find(section=>section.id==='ridge'):null;
 for(const side of [-1,1])for(let i=0;i+1<cuts.length;i++){
   const a=cuts[i],b=cuts[i+1],mid=(a+b)*.5,fresh=freshRanges.some(([m,n])=>mid>=m&&mid<=n),w=dress.ew*(fresh?1:.83),d=side*edgePaint;
   // Timber-road side stripes fade/intermit on straight, quiet sections between actual bends.
   if(circuitId==='forest'&&!fresh){
    for(let u=a;u<b;u+=16.5){
     const solid=markingRun(track,braking,u);
     // Keep the dash pattern anchored to the existing intervals. Lengthen
     // the last few dashes into the curve leading to the truss, and reverse
     // the transition on the way out. Both joins share the new stripe's ink.
     const bridgeJoin=bridgePaint?(u<bridgePaint.start?ease(bridgePaint.start-68,bridgePaint.start-15,u):
      1-ease(bridgePaint.end,bridgePaint.end+48,u)):0;
     const span=lerp(solid?16.5:5.2,16.5,bridgeJoin);
     const halfWidth=lerp(w,dress.ew,bridgeJoin);
     paintStrip(line,track,u,Math.min(b,u+span),d-halfWidth,d+halfWidth,.018,lerp(solid?.83:.65,.96,bridgeJoin),2.3);
    }
   }
   else if(circuitId==='alpine'){
    // On the high pass ploughing wears away the middle of each old
    // edge stripe. Runs bridge the narrow turns and open on straights.
    const period=6.5;
    for(let u=a;u<b;u+=period){
     const bend=!!markingRun(track,braking,u),end=Math.min(b,u+(bend||fresh?period:3.42));
     paintStrip(line,track,u,end,d-w,d+w,.016,bend?.85:fresh?.78:.63,1.2);
    }
   }
   else if(circuitId==='akina')paintStrip(line,track,a,b,d-w,d+w,.012,fresh?.94:.84,1.22,
    s=>harunaEdgeOffset(track,s,side)-d);
   else paintStrip(line,track,a,b,d-w,d+w,.018,fresh?.96:.80,1.85);
 }
 let unbroken=null;
 const solidAt=(s,q)=>circuitId==='akina'||!!q||circuitId==='desert'&&s>L*.8||circuitId==='bayin'&&track.surfaceType(s)==='wornAsphalt';
 const flush=(s)=>{if(unbroken===null)return;const a=unbroken,w=dress.cw;
  if(circuitId==='akina'){
   // Renewed no-overtaking stripes through the switchbacks. Other sectors
   // retain the single orange centre line.
   let from=a;
   for(const q of track.gutterRanges){
    const begin=Math.max(a,q.start-28),end=Math.min(s,q.end+7),half=.060,offset=.093;
    if(begin>=end)continue;
    if(from<begin)paintStrip(akinaCenter,track,from,begin,-.091,.091,.012,.89,1.25);
    for(const side of [-1,1])paintStrip(akinaCenter,track,begin,end,side*offset-half,side*offset+half,.012,side<0?.91:.88,1.12);
    from=end;
   }
   if(from<s)paintStrip(akinaCenter,track,from,s,-.091,.091,.012,.89,1.25);
  }else if(['mesa','coast','forest'].includes(dress.style)){const mid=.124;paintStrip(akinaCenter,track,a,s,-mid-w,-mid+w,.021,.88,1.85);paintStrip(akinaCenter,track,a,s,mid-w,mid+w,.021,.84,1.85);}
  else paintStrip(akinaCenter,track,a,s,-w,w,.021,dress.style==='steppe'?.75:.91,1.85);unbroken=null;};
 // Group contiguous runs into one strip instead of hundreds of clipped 3m ribbons.
 const strips=Math.ceil(L/4);for(let i=0;i<=strips;i++){
   const s=i*L/strips,solid=i<strips&&solidAt(s,markingRun(track,braking,s));
   if(solid&&unbroken===null)unbroken=s;else if(!solid)flush(s);}
 for(let s=2.9;s<L;s+=dress.cycle){const e=Math.min(s+dress.dash,L);
   if(solidAt((s+e)/2,markingRun(track,braking,(s+e)/2)))continue;
   if(circuitId==='alpine'&&sample(s).y>103)continue;
   paintStrip(akinaCenter,track,s,e,-dress.cw,dress.cw,.02,.88,1.5);}
 const checker=arrays();
 for(let row=0;row<2;row++)for(let col=0;col<20;col++){
   const min=-5.45+col*.545,max=min+.545,smin=-.55+row*.55;
   paintStrip((row+col)%2===0?checker:dark,track,smin,smin+.55,min,max,.045,.89);
 }
 // Local hill-climb crew uses a single staging rectangle and numbered temporary
 // paint, rather than a Formula grid transposed to a road.
 for(const [s0,d0] of [[-17,-2.65],[8,0]]){
   paintStrip(line,track,s0-.10,s0,d0-1.14,d0+1.14,.023,.69);
   for(const dd of [-1.14,1.14])paintStrip(line,track,s0-.82,s0,d0+dd-.055,d0+dd+.055,.023,.70);}
 const ivoryTape=checker,ochreTape=arrays();
 function stencil(label,s,d,scale,ink,labelLength=scale*1.64){
   // A constrained, original traffic stencil; no fonts/dependency needed.
   const glyphs={S:['11111','11000','11000','11111','00011','00011','11111'],
    P:['11110','11011','11011','11110','11000','11000','11000'],
    1:['00100','01100','00100','00100','00100','00100','01110'],
    3:['11110','00011','00011','01110','00011','00011','11110'],
    6:['01111','11000','11000','11110','11011','11011','01110'],
    9:['01110','11011','11011','01111','00011','00011','11110'],
    7:['11111','00011','00011','00110','00110','01100','01100'],
    0:['01110','11011','11011','11011','11011','11011','01110'],
    2:['11111','00011','00011','11111','11000','11000','11111'],
    4:['11011','11011','11011','11111','00011','00011','00011'],
    5:['11111','11000','11000','11111','00011','00011','11111']};
   const letterHeight=labelLength/7,letterWidth=scale/5,totW=(label.length*6-1)*letterWidth,pp=s,rr=randomGenerator(1950+Math.floor(pp+120));
   for(let j=0;j<label.length;j++){
    const g=glyphs[label[j]];if(!g)continue;
    for(let y=0;y<7;y++){let x=0;while(x<5){if(g[y][x]==='0'){x++;continue;}const i0=x;
      while(x<5&&g[y][x]==='1')x++;
      const a=d+totW*.5-(j*6+x)*letterWidth,b=d+totW*.5-(j*6+i0)*letterWidth;
      const q=pp+(3-y)*letterHeight;
      paintStrip(ink,track,q-letterHeight*.50,q+letterHeight*.50,a+.0006,b-.0006,.035,.83+rr()*.12,.46);
    }}
   }
 }
 if(!meta)stencil('SP24',11.87,-3.06,.51,ivoryTape,.97);
 if(!meta)stencil('24',15.96,2.8,.55,ochreTape,1.28);
 if(!meta)stencil('SP24',118.4,-2.80,.37,ivoryTape,.99);
 // Real local road grammar. Urban loading approach bars vs alpine chevrons vs
 // Japan's transverse anti-skid blocks; protected gravel zones reject road paint.
 if(circuitId==='city'){const o=[.116,.39,.685,.895];for(const f of o){for(let j=0;j<8;j++)paintStrip(ivoryTape,track,f*L,f*L+1.78,-4.17+j*1.09,-3.65+j*1.09,.029,.72,1.);
  for(const side of [-1,1]){const d=side*4.91;for(let j=0;j<4;j++)paintStrip(ochreTape,track,f*L-10+j*2.48,f*L-9.49+j*2.48,d-.26,d+.26,.028,.71);}
  stencil('09',f*L-14,-2.72,.49,ochreTape,1.46);}}
 else if(circuitId==='akina'){for(const q of (track.gutterRanges??[])){
  for(let k=0;k<3;k++)for(const lane of [-1,1]){const a=q.start-19+k*4.8,e=lane*3.16;
    paintStrip(ochreTape,track,a,a+.31,e-.86,e+.86,.023,.64+.045*k,1.);}
  paintHarunaSpeedLimit(T,track,ochreTape,q.start-28,1);
  paintHarunaSpeedLimit(T,track,ochreTape,q.end+16,-1);
 }}
 else if(circuitId==='alpine'){
  for(const q of braking.filter(x=>x.mag>.023).slice(0,7)){const a=q.s-q.approach-10;
    for(let j=0;j<3;j++)for(const side of [-1,1]){const d=side*4.72;paintStrip(ivoryTape,track,a+j*4,a+j*4+.38,d-.34,d+.34,.024,.81);}}}
 else if(circuitId==='desert'){stencil('66',.082*L,-2.6,.60,ivoryTape,1.81);stencil('66',.64*L,2.6,.56,ivoryTape,1.70);}
 else if(circuitId==='forest'){stencil('17',.043*L,-2.59,.44,ochreTape,1.20);}
 else if(circuitId==='bayin'){for(const q of [track.surfaceSegments[1],track.surfaceSegments[4]]){
    stencil(q.type==='chipSeal'?'40':'60',q.start+15,2.5,.55,ivoryTape,1.68);}}
 else stencil('30',963.2,-2.72,.58,ivoryTape,1.75);
 // Leading break in the temporary start paint leaves some older lime edges visible.
 for(const at of [-4.83,1.63])for(const side of [-1,1])paintStrip(ochreTape,track,at-.08,at+.08,side*4.63-1.12,side*4.63+1.12,.037,side>0?.81:.91,.95);
 const grains=paintGrain(T,128,circuitId==='akina'),paintMaterial=(c)=>{
  const material=closeMaterial(T,{color:c,map:grains,bumpMap:grains,bumpScale:.00076,alphaTest:.52,
   roughness:.86,metalness:0,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1});
  if(circuitId!=='desert')installMarkingFinish(material,circuitId);
  return material;
 };
 if(akinaCenter!==line)mesh((circuitId==='akina'?'Akina / amber central paint':dress.locale+' / central road paint')+' / gypsum-white paint family',akinaCenter,paintMaterial(dress.ink),true);
 mesh('Reflective gypsum-white paint and dotted grit',line,paintMaterial(dress.edgeInk),true);
 mesh('Hand stencilled hill-climb lettering',ivoryTape,paintMaterial(0xe8e3d5),true);
 mesh('Ochre temporary hill-climb timing paint',ochreTape,paintMaterial(0xb38b54),true);
 mesh('Graphite cells / starting line',dark,closeMaterial(T,{color:0x363c3f,roughness:.82,vertexColors:true}),true);
 const apron=arrays();
 function turnout(s0,s1,width,layby){
  // Never cut into the clean driving surface. The old foundations of the lay-by
  // are slightly lower than the modern lane, and continue into the treeless cliff verge.
  const count=Math.ceil((s1-s0)/1.65),basis=apron.pos.length/3;
  for(let i=0;i<=count;i++){
    const s=lerp(s0,s1,i/count),p=sample(s),inset=layby?Math.pow(Math.sin(PI*i/count),.82):1,outer=8.12+inset*width;
    for(const [d,h,w] of [[-outer,-.468-.48*(1-inset),.75],[-lerp(8.12,outer,.58),-.397,.91],[-8.04,-.28,1.07]]){
      const c=lerp(.65,.93,ease(0,.8,rn())),val=w*c;
      vbuf(apron,...off(p,d,h),d/2.65,s/2.65,[val,val*.99,val*.965]);
    }
  }
  for(let i=0;i<count;i++)for(let j=0;j<2;j++){const b=basis+i*3+j;apron.idx.push(b,b+3,b+1,b+1,b+3,b+4);}
 }
 if(!meta)turnout(438,468,4.92,true);
 const turnoutSurface=closeMaterial(T,{...roadMaps,color:0xc6c8be,normalScale:new T.Vector2(.20,.24),vertexColors:true,roughness:.78,envMapIntensity:.55});
 addScan(turnoutSurface,asphaltScan);mesh('Clifftop pull-off / old patched approach to the belvedere',apron,turnoutSurface,true);
 // Rain collects on the original crowned road. A raised decal here used to
 // occlude reflections with an abrupt outline on top of the water film.
 const repair=arrays();
 const thinMark=(p,d,s,colour)=>vbuf(repair,...off(p,d,deck(d)+.014),d*.32,s*.28,colour);
 for(let begin=12.8;circuitId==='desert'&&begin<L-3;begin+=25+rn()*48){
   if(/gravel/i.test(track.surfaceType?.(begin)||''))continue;
   const side=rn()<.5?-1:1,d0=side*(.70+rn()*1.7),ext=side*(1.65+rn()*2.9),slant=(rn()-.5)*1.6,
     ph=rn()*6.28,n=8,idx=repair.pos.length/3,w=.007+rn()*.014;
   for(let j=0;j<=n;j++){const f=j/n,d=d0+ext*f,s=begin+slant*f+.15*Math.sin(f*8+ph)+.08*(rn()-.5);
    const c=.75+rn()*.14,col=[c,c,c];
    thinMark(sample(s-w),d,s-w,col);thinMark(sample(s+w),d,s+w,col);
    if(j<n){const k=idx+2*j;if(ext>0)repair.idx.push(k,k+1,k+2,k+1,k+3,k+2);else repair.idx.push(k,k+2,k+1,k+1,k+2,k+3);}
   }
 }
 mesh('Tar-filled hairline repairs in the worn surface course',repair,closeMaterial(T,{color:0x25231f,vertexColors:true,roughness:.83,metalness:0}),true);
 makeRacingDeposits(T,group,track,braking);
 // A single swept profile per W-beam captures folded steel highlights unlike a rectangular ribbon.
 const furnitureSigns=[];const steel=arrays();const boxes=new Map(),sets=[];
 const boxMat=(name,c,roughness,metalness=0,emissive=0)=>{const m=closeMaterial(T,{color:c,roughness,metalness,emissive,emissiveIntensity:.35});sets.push([name,m]);return name;};
 const interim=boxMat('Interim beam-post silhouettes',0x95978f,.64,.49);
 const postMat=boxMat('Galvanized support posts',0x7c8384,.56,.57),
  housing=boxMat('Pale impact delineators',0xd6d4bc,.85),rubber=boxMat('Black reflector bezels',0x303334,.81),
  red=boxMat('Oxblood red retroreflectors',0xa7352c,.36,.04,0x9d1a10),
  pale=boxMat('Glass studs and face reflectors',0xf3efc8,.28,.08,0xcbc790), backMat=boxMat('Road sign posts',0x777d79,.55,.64);
 let flex=null;
 function bx(key,x,y,z,w,h,len,yaw=0,xRot=0){if(!boxes.has(key))boxes.set(key,[]);boxes.get(key).push([x,y,z,w,h,len,yaw,xRot,flex]);}
 function roadbox(type,s,d,h,w,height,len,r=0){const p=sample(s);bx(type,...off(p,d,h),w,height,len,p.yaw+r);}
 // The early road gets a real profiled parapet at every original physical
 // world barrier, not an invisible physics fence. Individually chipped and
 // mortared stones are cosmetic; only spend that CPU after the first paint.
 const deferredStone=!meta&&quickArt&&typeof window!=='undefined'&&typeof requestAnimationFrame==='function';
 let tempStone=null;
 if(deferredStone){const low=arrays();
  for(const [start,end,d,bot,top,width] of PARAPETS){
   const len=end-start,count=Math.ceil(len/2.4),h=(width+.12)*.5+.022;
   function at(i){const s=lerp(start,end,i/count),p=sample(s),ratio=.78+.22*ease(0,5,Math.min(s-start,end-s)),H=bot+(top-bot)*ratio;
    return [[...off(p,d-h,bot)],[...off(p,d-h,H-.087)],[...off(p,d-h+.036,H)],[...off(p,d+h-.036,H)],[...off(p,d+h,H-.075)],[...off(p,d+h,bot)]];}
   let v=at(0);for(let i=0;i<count;i++){const w=at(i+1);for(let j=0;j<5;j++){const k=low.pos.length/3,c=[.88,.86,.81],t=j/5;for(const [p,u,vv] of [[v[j],i,t],[w[j],i+1,t],[w[j+1],i+1,t+.2],[v[j+1],i,t+.2]])vbuf(low,...p,u,vv,c);low.idx.push(k,k+1,k+2,k,k+2,k+3);}v=w;}
  }
  const m=closeMaterial(T,{color:0xa19988,roughness:.90,side:T.DoubleSide,vertexColors:true});
  tempStone=mesh('Limestone parapet / profiled first-frame shell',low,m,true,true);
 }
 function buildStone(){if(meta)return;
  buildLigurianParapets(T,group,sample,PARAPETS);
  if(tempStone){group.remove(tempStone);tempStone.geometry.dispose();tempStone.material.dispose();tempStone=null;}
 }
 if(deferredStone)requestAnimationFrame(()=>requestAnimationFrame(()=>{if(typeof requestIdleCallback==='function')requestIdleCallback(buildStone,{timeout:2600});else setTimeout(buildStone,5);}));else buildStone();
 const tarmacPedestal=boxMat('Cast concrete footings and road kilometer stones',0xa6a294,.98);
 for(const [s,d] of [[-7.5,-8.57],[20.6,8.28],[111.2,-8.80],[436,-8.91],[471,-8.95]]){
   const top=s>425?.43:.495;
   roadbox(tarmacPedestal,s,d,-.36,.34,.235,.31);roadbox(tarmacPedestal,s,d,top-.335,.24,.69,.24);
   roadbox(red,s,d,top-.017,.258,.084,.259);
   roadbox(pale,s-.126,d,top-.029,.13,.048,.018);
 }
 const profile=RAIL_PROFILE,railRunOrigins=[],upstand=circuitId==='city'?arrays():null;
 function beamRun(distA,distB,side,edge){
  const n=railStationCount(distA,distB),b0=steel.pos.length/3,per=profile.length;
  for(let i=0;i<=n;i++){
   const s=railStationS(distA,distB,i,n),p=(edge?.sample??sample)(s),end=Math.min(s-distA,distB-s),fade=edge?.cap?1:ease(0,4.6,end),d0=edge?.base(s)??railBaseAt(distA,distB,s),top=-.19-.36*(1-fade);
   for(let j=0;j<per;j++){const v=profile[j],d=side*(d0-v[0]),t=j/(per-1),k=(.77+.14*t)+.05*Math.sin(s*.017);
    vbuf(steel,...off(p,d,top+v[1]),s*.53,t*.52,[k,k*.995,k*.969]);railRunOrigins.push(side*(distA+1));}
   if(i<n)for(let j=0;j<per-1;j++){const b=b0+i*per+j;steel.idx.push(b,b+1,b+per,b+1,b+per+1,b+per);}
  }
  if(upstand&&!edge)quayParapet(track.layout,distA,distB,n,side,
   {sample,offset:off,at:railStationS,base:railBaseAt,buffer:upstand,vertex:vbuf});
  // Light silhouettes for first paint; replaced, in place, by folded steel C-posts.
  for(let s=distA+2.1;s<distB-1.3;s+=4.2){
   const p=(edge?.sample??sample)(s),y=deck(W)-.16,base=edge?.base(s)??railBaseAt(distA,distB,s);
   // New side roads have sloping rock or fill outboard of the gutter.
   // Embed the pile in the slope without lifting the beam.
   const pile=edge&&track.routeChoices?.39:0;
   bx(edge?postMat:interim,...off(p,side*(base+.10),y+.39-pile*.5),.115,.79+pile,.17,p.yaw);
  }
 }
 for(const side of [-1,1])for(const [a,b] of track.railRanges[side])beamRun(a*L,b*L,side);
 for(const b of track.branches??[])for(const run of b.rails)beamRun(run.start,run.end,run.side,run);
 // Drainage channels among the sealed shoulders: aligned grilles and individual cross-slats.
 const drainMat=boxMat('Dark drainage pockets',0x323939,.59,.36),slatMat=boxMat('Slim cast iron gutter slats',0x585f5e,.50,.57);
 for(const s0 of [23,92,253,411,678,946,1062,1248,1439,1660,1835,1991,2179,2324]){const side=s0%3?-1:1,d=side*(W+.25);
  if(track.routeChoices&&track.inJunction(s0,side))continue;
  // Tuck each drain into the bevel of the apron; top surface is ≈0.115m below calibrated centreline.
  roadbox(drainMat,s0,d,-.110,.32,.032,.78);
  for(let j=0;j<7;j++)roadbox(slatMat,s0-.306+j*.102,d,-.084,.286,.016,.038);
 }
 // The first bit of human scale: a modest working transit halt, not a city bus
 // terminal. Sited on a rail opening clear of the driven surface. Five materials
 // total, with concrete and galvanized fixings shared with other route furniture.
 const haltFrame=boxMat('Fermata / bottle green enamelled steel',0x3b5352,.68,.36),
       slats=boxMat('Fermata / sun bleached chestnut slats',0x8b7457,.89),
       fascia=boxMat('Fermata / faded ivory fascia',0xc3beaa,.83,.10);
 const hs=44.2;
 // Slight fall follows the road datum, legs extend through the stepped plinth.
 if(!meta){for(let k=0;k<6;k++){
   roadbox(tarmacPedestal,hs-2.5+k,9.73,-.50,3.30,.54,.987);
   roadbox(backMat,hs-2.5+k,8.16,-.204,.11,.097,.98);
 }
 for(const u of [-2.10,0,2.10]){
   roadbox(haltFrame,hs+u,10.94,.98,.08,2.37,.078);
   roadbox(slatMat,hs+u,10.94,-.174,.19,.079,.18);
   roadbox(haltFrame,hs+u,9.97,2.12,2.12,.072,.07);
 }
 for(const u of [-2.10,2.10]){roadbox(haltFrame,hs+u,9.22,.99,.064,2.32,.065);roadbox(backMat,hs+u,9.21,-.18,.15,.072,.15);}
 for(let k=0;k<6;k++)roadbox(slats,hs,10.91,.51+k*.154,.054,.098,4.09);
 // Roof: raised standing seams, fascia and real underside at eye level, no alpha panes.
 roadbox(haltFrame,hs,10.04,2.18,2.36,.064,4.59);
 for(let q=0;q<12;q++)roadbox(postMat,hs-2.18+q*.394,10.04,2.222,2.32,.046,.025);
 roadbox(fascia,hs,8.876,2.153,.063,.154,4.67);
 for(const d of [10.21,10.36,10.51,10.66])roadbox(slats,hs-.36,d,.27,.116,.057,2.78);
 for(const u of [-1.36,.65]){
   roadbox(haltFrame,hs+u,10.48,.025,.086,.44,.083);
   roadbox(haltFrame,hs+u,10.45,.224,.57,.075,.08);
 }
 for(const d of [10.7,10.89])roadbox(fascia,hs+1.44,d,1.35,.04,.69,.42);
 }
 if(upstand?.idx.length){
  const cast=closeMaterial(T,{color:0xaba79e,vertexColors:true,roughness:.86,side:T.DoubleSide});
  addScan(cast,{albedo:'limewash.webp',normal:'plaster-normal.webp',normalWeight:.38,anisotropy:4});
  mesh('Meridian / freight viaduct edge beams',upstand,cast,true,true);
 }
 if(circuitId==='city'&&track.layout==='grand'){
  const masts=arrays();approachLights(track,masts,vbuf);
  mesh('Meridian / cantilever luminaires on the tidal cut',masts,
    closeMaterial(T,{color:0xc7c7c3,roughness:.56,metalness:.38,vertexColors:true,side:T.DoubleSide}),true,true);
 }
 const steelMat=closeMaterial(T,{...railProperties(circuitId),...zincGrain(T,quickArt?40:128),vertexColors:true,side:T.DoubleSide});
 finishRails(T,steelMat,circuitId);
 addScan(steelMat,{coating:'galvanized-wear.webp'});
 const railMesh=mesh('W-beam / formed galvanized roadside barriers',steel,steelMat,true,true);
 if(railMesh)railMesh.geometry.setAttribute('railRunOrigin',new T.Float32BufferAttribute(railRunOrigins,1));
 for(let s=7;circuitId!=='akina'&&s<L;s+=14.3){for(const side of [-1,1]){
   if(track.inJunction?.(s,side))continue;
   const barrier=hasRail(s,side);
   if(barrier){if(Math.floor(s/14.3)%2===1){const d=7.90;roadbox(rubber,s,side*d,.507,.064,.161,.123);
      roadbox(side<0?red:pale,s-.071,side*d,.51,.049,.086,.023);}continue;}
   if(Math.floor(s/14.3)%2===0)continue;
   const d=7.12,[x,,z]=off(sample(s),side*d,0),base=track.surfaceY(s,side*d);
   flex=hinge(T,track,'edge:'+side+':'+s.toFixed(1),[x,base,z],sample(s).y+.93-base,[[x,z,.0745]]);
   roadbox(housing,s,side*d,.37,.145,1.12,.135);roadbox(rubber,s,side*d,.748,.149,.255,.14);
   roadbox(side<0?red:pale,s-.071,side*d,.746,.086,.134,.02);roadbox(side>0?red:pale,s+.071,side*d,.746,.086,.134,.02);
   flex=null;
 }}
 // Low-profile road studs catch the headlamps without night-game glow.
 for(let s=4.2;circuitId!=='akina'&&s<L;s+=17){for(const side of [-1,1]){if(track.inJunction?.(s,side)||/gravel/i.test(track.surfaceType?.(s))&&track.branches)continue;const dd=side*5.81;roadbox(rubber,s,dd,deck(dd)+.040,.075,.045,.10);roadbox(pale,s-.038,dd,deck(dd)+.058,.054,.02,.024);}}
 // Shared sign face atlas: enamel black/yellow chevrons, 1970s direction signs, plausible local graphics.
 const signFaces=arrays(),signNames=['left','right','blue','60','danger','faro','vigneti','capo','30','route','blueKm','start','100','50','bus'];
 // Branch directions are on dedicated backed plates. The three spare
 // cells in this course's atlas carry measured slope warnings.
 if(track.gradeBoards){
  for(const unused of ['bus','blueKm'])signNames.splice(signNames.indexOf(unused),1);
  signNames.push(...track.gradeBoards.map(b=>b.kind));
 }
 const tileW=256,tileH=128,atlasCols=4,atlasRows=4;
 let atlas=null;
 if(typeof document!=='undefined'||typeof OffscreenCanvas!=='undefined'){
   const canvas=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(tileW*atlasCols,tileH*atlasRows):document.createElement('canvas');canvas.width=tileW*atlasCols;canvas.height=tileH*atlasRows;
   const g=canvas.getContext('2d');
   if(g){
    for(let i=0;i<signNames.length;i++){
     const name=signNames[i];g.save();g.translate((i%atlasCols)*tileW,Math.floor(i/atlasCols)*tileH);
     g.fillStyle='#818783';g.fillRect(0,0,256,128);
     const slope=track.gradeBoards?.find(b=>b.kind===name);
     if(slope)paintGradePlate(g,slope.grade);
     else if(regionalSignArt(g,circuitId,meta,name)){/* drawn above */}
     else if(circuitId==='desert'&&name==='blue'){
       // High-contrast route shield and after-crest arrow. Geometry, not a font: at 33m the prior text-only board read as a blank blue block.
       g.fillStyle='#b8b195';g.fillRect(0,0,256,128);g.fillStyle='#1d3335';g.fillRect(4,4,248,120);g.fillStyle='#d8d4bc';g.fillRect(7,7,242,114);
       g.fillStyle='#304143';g.fillRect(10,10,236,108);
       g.fillStyle='#f0e5bd';g.beginPath();for(const [i,xy] of [[23,18],[52,24],[76,18],[102,23],[120,17],[117,58],[106,83],[70,106],[35,87],[21,62]].entries()){i?g.lineTo(...xy):g.moveTo(...xy);}g.closePath();g.fill();
       g.strokeStyle='#263234';g.lineWidth=7;g.lineJoin='round';g.lineCap='square';
       const line=q=>{g.beginPath();q.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();};
       // Follow SR 66 on the route marker as on the downstream boards.
       for(const x of [42,76])line([[x+18,41],[x+9,41],[x,54],[x,76],[x+6,82],[x+16,82],[x+22,75],[x+22,64],[x+16,59],[x+1,59]]);
       // The bend arrow has a wide stem and cream triangular nose, clearly legible at early approach.
       g.strokeStyle='#f4eacb';g.lineWidth=11;line([[153,97],[153,76],[159,65],[186,48],[197,32]]);g.fillStyle='#f4eacb';g.beginPath();g.moveTo(179,28);g.lineTo(218,20);g.lineTo(209,58);g.closePath();g.fill();
     }else if(name==='left'||name==='right'){
       g.fillStyle='#d9dbcf';g.fillRect(0,0,256,128);g.fillStyle='#252926';g.fillRect(4,4,248,120);g.fillStyle='#efeee0';
       if(name==='left'){g.translate(256,0);g.scale(-1,1);}
       for(let n=0;n<2;n++){const x=19+n*113;g.beginPath();g.moveTo(x,9);g.lineTo(x+52,9);g.lineTo(x+103,64);g.lineTo(x+52,119);g.lineTo(x,119);g.lineTo(x+53,64);g.fill();}
     }else if(name==='bus'){
       g.fillStyle='#eedf9e';g.fillRect(0,0,256,128);g.fillStyle='#24454b';g.fillRect(6,6,244,116);
       g.fillStyle='#ede5b7';g.textAlign='left';g.font='bold 18px sans-serif';g.fillText('COSTA  ·  SP 24',18,29);
       g.fillRect(18,39,217,3);g.font='bold 35px sans-serif';g.fillText('FERMATA',17,79);
       g.font='17px sans-serif';g.fillText('04   /   Capo Basso',18,107);
     }else if(name==='100'||name==='50'){
       // Curvature-linked braking references on restrained black/ivory road furniture.
       g.fillStyle='#ebe8d8';g.fillRect(0,0,256,128);g.strokeStyle='#28312f';g.lineWidth=6;g.strokeRect(5,5,246,118);
       g.fillStyle='#29312e';g.font='bold 72px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(name+' m',128,67);
     }else if(name==='60'||name==='30'||name==='danger'){
       // Atlas circular signs use a transparent border (the metal back board follows the outline).
       g.clearRect(0,0,256,128);g.save();g.scale(2,1);
       if(name==='danger'){g.lineJoin='round';g.beginPath();g.moveTo(64,8);g.lineTo(122,115);g.lineTo(6,115);g.closePath();g.strokeStyle='#c23d2a';g.lineWidth=10;g.fillStyle='#eae9dd';g.fill();g.stroke();
        g.fillStyle='#30332f';g.font='bold 58px sans-serif';g.textAlign='center';g.fillText('!',64,101);
       }else{g.beginPath();g.arc(64,64,61,0,TAU);g.fillStyle='#b73828';g.fill();g.beginPath();g.arc(64,64,50.5,0,TAU);g.fillStyle='#eee9dd';g.fill();g.fillStyle='#302d2b';g.font='bold 51px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(name,64,67);}
       g.restore();
     }else{
       const darkBlue=name==='route'||name==='blueKm',start=name==='start';
       g.fillStyle=start?'#eee7cc':darkBlue?'#f1ebda':'#334d63';g.fillRect(0,0,256,128);
       g.strokeStyle=start?'#2f473e':darkBlue?'#364d57':'#d8decb';g.lineWidth=3.3;g.strokeRect(5,5,246,118);
       g.fillStyle=start?'#374e43':darkBlue?'#384c59':'#f1efdf';g.textAlign='left';g.font='bold 17px sans-serif';g.fillText(meta?meta.region:start?'CRONOSCALATA  /  024':darkBlue?'STRADA PROVINCIALE':'RIVIERA  •  SP 24',18,30);
       const label=meta?({blue:meta.name.toUpperCase(),faro:meta.boards[0],capo:meta.boards[1],vigneti:meta.boards[2],route:meta.route,blueKm:meta.km,start:meta.start}[name]??meta.route):({blue:'COSTA',faro:'IL FARO',vigneti:'VIGNETI',capo:'BELVEDERE',route:'SP  24',blueKm:'km  32',start:'PARTENZA'})[name]||'COSTA';
       g.font='bold '+(label.length>7?'35':'42')+'px sans-serif';g.fillText(label,16,83,225);
       g.font='bold 16px sans-serif';g.fillText(meta?meta.region+'  ↑':start?'COSTA DELLE GINESTRE':darkBlue?'COSTA DELLE GINESTRE':'COSTA DELLE GINESTRE  ↑',18,109);
     }
     g.restore();
    }
    atlas=new T.CanvasTexture(canvas);atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=6;atlas.name='Road furniture • enamel / permanent route signs';
   }
 }
 function sign(s,d,kind,w,h,cy=2.0,ang=0){
   if(track.inJunction?.(s,Math.sign(d)))return;

   const p=sample(s),ctr=off(p,d,cy),yaw=p.yaw+PI+ang,tx=Math.cos(yaw),tz=-Math.sin(yaw),nx=Math.sin(yaw),nz=Math.cos(yaw);
   const dw=w>.95&&kind!=='left'&&kind!=='right'?w*.325:0;
   const supports=dw?[-dw,dw]:[0];
   const feet=supports.map(dx=>[ctr[0]+tx*dx-nx*.07,ctr[2]+tz*dx-nz*.07,.038]);
   const base=track.surfaceY(s,d);
   flex=hinge(T,track,'sign:'+furnitureSigns.length,[ctr[0],base,ctr[2]],p.y+cy+h*.5-base,feet,'sign');
   furnitureSigns.push({s,d,kind,w,h,cy,ang,hinge:flex});
   for(const dx of supports)bx(backMat,ctr[0]+tx*dx-nx*.07,p.y+(cy-h*.37-.20)*.5,ctr[2]+tz*dx-nz*.07,.070,cy-h*.37+.22,.075,yaw);
   flex=null;
   const k=signNames.indexOf(kind),dI=signFaces.pos.length/3,x0=k%atlasCols/atlasCols+.00045,x1=(k%atlasCols+1)/atlasCols-.00045,y1=1-Math.floor(k/atlasCols)/atlasRows-.001,y0=y1-1/atlasRows+.002;
   for(const [xx,yy,u,vv] of [[-.5,-.5,x0,y0],[.5,-.5,x1,y0],[.5,.5,x1,y1],[-.5,.5,x0,y1]])vbuf(signFaces,ctr[0]+tx*xx*w,ctr[1]+yy*h,ctr[2]+tz*xx*w,u,vv);
   signFaces.idx.push(dI,dI+1,dI+2,dI,dI+2,dI+3);
 }
 // Right-hand-facing sign placements: while looking +Z screen right is -X.
 if(track.gradeBoards){
  // Left-hand traffic. Name boards precede the corresponding section.
  for(const b of track.gradeBoards)sign(b.s,9.48,b.kind,2.42,1.21,1.88,-.08);
  for(const [s,name] of [[290,'blue'],[714,'faro'],[3980,'capo'],[6742,'vigneti'],[L-63,'start']])
   sign(s,9.42,name,2.75,1.38,2.14,-.06);
  for(const q of track.gutterRanges)sign(q.apex-81,8.95,'30',.86,.86,1.74,-.08);
 }else for(const [s,d,k,w,h,y] of [[.016,-8.72,'blue',2.65,1.18,2.19],[.071,-8.71,'60',.69,.69,1.80],[.195,-8.8,'faro',2.26,1.05,2.18],[.275,-8.6,'danger',.88,.83,1.87],[.388,-8.6,'30',.66,.66,1.85],[.564,-8.7,'capo',2.16,1.0,2.18],[.676,-8.84,'route',1.04,.66,1.95],[.776,-8.7,'vigneti',2.15,1.0,2.1],[.927,-8.6,'blueKm',.81,.52,1.79],[.9956,-8.65,'start',2.14,1.05,2.22]])sign(s*L,d,k,w,h,y);
 // Distance boards exactly 120 / 60 m before the tight inland bend's apex,
 // measured at 100 / 50 metres before physical turn-in, not fractions of a lap.
 const apex=track.practiceSections?track.practiceSections[1].apex:project(197,376).s, turnIn=apex-20;
 for(const metres of [100,50])sign(turnIn-metres,-8.66,String(metres),1.30,.71,1.48,.065);
 if(!meta)sign(hs-3.47,8.43,'bus',.86,.47,1.94,.08);
 // Stagger two warning plates in advance of the southern sweep, not on its apex.
 const southernApex=track.practiceSections?track.practiceSections[2].apex:project(-145,-387).s;
 sign(southernApex-105,-8.65,'danger',.84,.82,1.85);
 // Place direction chevrons outside the bend, not on the driving surface.
 let lastCurve=-100;
 for(let s=8;s<L-17;s+=5.3){const a=sample(s-12),b=sample(s+12),dy=angular(b.yaw-a.yaw);
   if(Math.abs(dy)<.43||s-lastCurve<20)continue;
   // Haruna's five signed hairpins use the terrain-fitted backplate assemblies.
   if(circuitId==='akina'&&!extension&&track.gutterRanges.some(turn=>s>turn.start-22&&s<turn.end+16))continue;
   const side=dy>0?-1:1;sign(s+7,side*8.84,dy>0?'left':'right',1.44,.65,1.33,-side*.065);lastCurve=s;
 }
 const signMat=closeMaterial(T,{color:atlas?0xffffff:0x677a74,map:atlas,alphaTest:.46,roughness:.56,metalness:.09,side:T.DoubleSide});
 finishSignPanels(signMat,circuitId);
 const plaques=mesh('Direction plaques and curve chevrons',signFaces,signMat,true,true);
 furnitureSigns.forEach((e,i)=>e.hinge.face(plaques.geometry,i*4));
 const box=new T.BoxGeometry(1,1,1),dummy=new T.Object3D();
 for(const [key,material] of sets){const arr=boxes.get(key);if(!arr?.length)continue;const im=new T.InstancedMesh(box,material,arr.length);im.name=key;im.receiveShadow=true;im.castShadow=key===housing||key===postMat||key===backMat;
   for(let i=0;i<arr.length;i++){const [x,y,z,w,h,len,yaw,rx]=arr[i];dummy.position.set(x,y,z);dummy.rotation.set(rx,yaw,0,'YXZ');dummy.scale.set(w,h,len);dummy.updateMatrix();im.setMatrixAt(i,dummy.matrix);arr[i][8]?.mount(im,i);}
   im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere();group.add(im);
 }
 installRoadHardware(T,group,track,{railBaseAt,deck,signs:furnitureSigns,steelMat});
 if(circuitId==='akina'&&typeof document!=='undefined'&&typeof location!=='undefined'&&location.protocol!=='file:'){
  track.harunaRoadReady=Promise.allSettled([
   import('../../assets/track/haruna/road-hardware.mjs')
    .then(({installHarunaRoadHardware})=>installHarunaRoadHardware(T,group,track)),
   import('../../assets/track/haruna/verge-litter.mjs')
    .then(({addHarunaLitter})=>addHarunaLitter(T,group,track))
  ]).then(results=>{
   for(const result of results)if(result.status==='rejected')console.warn('Optional Haruna roadside: '+result.reason.message);
  });
 }
 if(track.branches)addJunctionSigns(T,group,track);
 track.quickArt=quickArt;track.root=group;track.scansReady=Promise.all(scans);return track;
}
