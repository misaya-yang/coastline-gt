import {installHarunaLedges} from './saddle-ledges.mjs';
import {coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';

const forms=['split','brow','broken'];
const palette=[0xd5d4cf,0xc2bdb3,0xcacbbe,0xb6b9b1];

// Station, target bank, half-run and setback from the road centre in metres.
// The optional last value scales the original metre-sized scan assemblage.
// These windows expose intact rock between scree fans, retaining structures
// and woodland. The measured local slope decides the strike.
const exposures=[
 [71,-1,23,21],[124,1,20,22],[462,-1,13,22],[844,1,22,25],
 [1109,-1,12,23],[1144,-1,14,27],[1182,-1,21,21],
 [1527,1,18,22],[1800,-1,14,23],[2226,1,20,25],
 [2470,-1,16,29],[2598,1,19,31],[2857,1,19,24],
 [2998,-1,18,24],[3188,-1,11,29],[3301,-1,17,31],
 [3363,1,15,45,1.78],[3378,1,24,28],[3406,1,15,46,1.61],[3430,1,19,27],
 [3534,1,16,23],[3702,1,23,24],
 [3862,1,16,26],[4010,-1,15,25],
 // Lower seams at the west spurs. The toes continue down to the apron
 // instead of stopping at the visual transition from stony to wooded soil.
 [3919,1,11,25,1.25],[3944,1,12,31,1.65],[3964,1,10,42,1.70],
 [3995,1,12,36,1.60],[4024,1,12,43,1.45],[4047,1,10,33,1.40],
 [4061,1,11,26,1.38],[4084,1,12,23,1.16],
 // Colluvium at the mouth of the drainages. Avoid isolated rounded
 // boulders set high on a concrete cut.
 [1908,1,8,17,.57],[1926,1,9,18,.68],[1982,1,8,17,.75],[2022,1,11,20,.72],
 [1927,-1,14,19,.66],[1970,-1,11,20,.95],[2027,-1,16,19,.74],
 // Volcanic noses and broken seams across the lower traverse. The rocks
 // expose the flank of the same incised slope rather than masking its toe.
 [1816,-1,12,34,1.33],
 [2102,1,15,28,1.85],[2162,1,11,34,1.48],[2293,-1,16,25,1.44],
 [2392,-1,21,34,1.86],[2492,-1,15,32,1.47],[2542,1,9,37,1.41],
 [2671,1,12,30,1.33],[2694,-1,10,34,1.58],
];

function localGround(surface,x,z,span){
 return [
  (surface(x+span,z)-surface(x-span,z))/(2*span),
  (surface(x,z+span)-surface(x,z-span))/(2*span),
 ];
}

export function harunaExposureSites(track,ground,datum){
 const sites=[];
 for(const [i,[station,side,halfRun,setback,scale=1]] of exposures.entries()){
  const step=[3.25,4.40,3.75][i%3];
  for(let j=0;j<9;j++){
   const s=station+(j-4)*halfRun/4;
   const p=track.sample(s);
   const d=side*(setback+(j%3-1)*step+(j===5?2.45:0));
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const [dx,dz]=localGround(ground,x,z,2.7);
   const grade=Math.hypot(dx,dz);
   const crown=1-Math.abs(j-4)/4;
   const size=scale*(.64+.88*crown+.24*((i+j*2)%5)/4)+(station>=1109&&station<=1144?.76*crown:0);
   if(grade<.25||grade>2.5||datum.near(x,z).d<track.width+5.9+size*2.1)continue;
   if(sites.some(other=>Math.hypot(x-other.x,z-other.z)<1.17*(size+other.size)))continue;
   const strike=Math.atan2(-dx,-dz);
   const variation=.13*((j*5+i)%7-3);
   sites.push({s,x,z,strike:strike+variation,grade,size,form:(i+j*2)%3,tint:(i*3+j)%palette.length});
  }
 }
 return sites;
}

async function loadGeometry(T,name,tier){
 const file=new URL('./'+name+'-'+tier+'.geo.gz',import.meta.url);
 const response=await fetch(file,{signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Haruna outcrop HTTP '+response.status);
 let buffer=await response.arrayBuffer();
 const header=new Uint8Array(buffer,0,2);
 if(header[0]===31&&header[1]===139){
  buffer=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 return decodeCoastalGeometry(T,buffer);
}

function poseOutcrop(T,geo,{x,z,strike,grade,size},ground,datum,width){
 const rock=new T.Object3D();
 rock.position.set(x,0,z);
 rock.rotation.set(-Math.atan(grade)*.41,strike,.035,'YXZ');
 rock.scale.set(size*1.21,size*(.95+grade*.19),size*.85);
 rock.updateMatrix();
 const points=geo.attributes.position,point=new T.Vector3();
 const support=[];
 for(let k=0;k<points.count;k++){
  point.fromBufferAttribute(points,k).applyMatrix4(rock.matrix);
  if(k%3===0&&datum.near(point.x,point.z).d<width+5.1)return null;
  support.push(ground(point.x,point.z)-point.y);
 }
 support.sort((a,b)=>a-b);
 rock.position.y=support[Math.floor(support.length*.37)]-.12;
 // A meaningful strip of visible stone and a buried uphill joint.
 if(rock.position.y-support[Math.floor(support.length*.068)]<size*.07)return null;
 rock.updateMatrix();
 return rock.matrix;
}

export async function installHarunaOutcrops(T,group,{track,groundY,datum,low=false,weather='clear'}){
 const jobs=forms.map(async name=>{
  const distant=loadGeometry(T,name,'low');
  return low?[null,await distant]:Promise.all([loadGeometry(T,name,'high'),distant]);
 });
 const [geometries,map,normalMap]=await Promise.all([
  Promise.all(jobs),coastalTexture(T,'regions/akina-moss-color.webp'),
  coastalTexture(T,'regions/akina-moss-normal.webp',false),
 ]);
 const material=new T.MeshStandardMaterial({
  name:'Haruna andesite / weathered rock and moss',
  map,normalMap,normalScale:new T.Vector2(.68,.68),
  color:weather==='rain'?0x9b9c93:0xb6b1a3,
  envMapIntensity:weather==='rain'?.31:.24,
  roughness:weather==='rain'?.84:.96,
 });
 const ground=groundY.rendered??groundY,layers=[],sectors=new Map(),tint=new T.Color();
 let placed=0;
 for(const site of harunaExposureSites(track,ground,datum)){
  const [near,far]=geometries[site.form];
  const matrix=poseOutcrop(T,near??far,site,ground,datum,track.width);
  if(!matrix)continue;
  const key=Math.floor(site.x/112)+'/'+Math.floor(site.z/112)+'/'+site.form;
  if(!sectors.has(key))sectors.set(key,{near,far,instances:[]});
  sectors.get(key).instances.push([matrix,site.tint]);
  placed++;
 }
 for(const {near,far,instances} of sectors.values()){
  const batch=(geo,detail)=>{
   const mesh=new T.InstancedMesh(geo,material,instances.length);
   mesh.name='Haruna / embedded fractured outcrops / '+detail;
   if(near&&detail==='far')mesh.userData.farRock=true;
   mesh.receiveShadow=true;
   mesh.castShadow=detail==='near';
   mesh.userData.groundOccluder=detail==='far';
   for(let i=0;i<instances.length;i++){
    const [matrix,color]=instances[i];
    mesh.setMatrixAt(i,matrix);
    mesh.setColorAt(i,tint.setHex(palette[color]));
   }
   mesh.computeBoundingSphere();
   mesh.visible=false;
   group.add(mesh);
   return mesh;
  };
  layers.push({near:near&&batch(near,'near'),far:batch(far,'far')});
 }
 if(!placed)throw Error('No Haruna outcrop could be seated');
 // Retire the procedural stand-ins after all real rock geometry is seated.
 for(const object of group.getObjectsByProperty('name','Verge boulders / weathered joints'))object.removeFromParent();
 const ledges=await installHarunaLedges(T,group,track,ground,datum,low,weather).catch(e=>{
  console.warn('Haruna ledge scan unavailable',e);return null;
 });
 group.userData.harunaOutcrops={placed,sectors:sectors.size,high:!low};
 function update(camera){
  if(!camera?.position)return;
  ledges?.(camera);
  const {x,z}=camera.position;
  for(const {near,far} of layers){
   const {center,radius}=far.boundingSphere;
   const distance=Math.hypot(x-center.x,z-center.z)-radius;
   // The lower mesh keeps the photographed silhouette and captures the
   // far wall. The near mesh adds precision only within the visual verge.
   if(near)near.visible=distance<44;
   far.visible=distance<(low?126:181)&&(!near||!near.visible);
  }
 }
 return {update};
}
