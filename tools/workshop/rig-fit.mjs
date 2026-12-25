import {readFile} from 'node:fs/promises';
import * as T from '../../vendor/three/build/three.module.js';
import {createCar} from '../../src/vehicles/car.mjs';
import {createRig} from '../../src/workshop/rig.mjs';
import {preset} from '../../src/workshop/build.mjs';
import {GAME_CATALOG} from '../../src/catalog/game-catalog.mjs';
import {triangleAreaCheck} from './transfer-area.mjs';

const styles=['street','track','drift','rally'];
const number=n=>Number(n.toFixed(5));
const vector=v=>v.toArray().map(number);
const posed=new T.Vector3(),bounds=new T.Box3();
const surfaceBounds=new T.Box3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
const hasArea=triangleAreaCheck();
const atlas=new URL('../../assets/workshop/aero/',import.meta.url).href;
// The production loader requests one archive by URL. Read the same local
// bytes through a file response for this offline command.
globalThis.fetch=async (url,{signal}={})=>{
  if(!url.href?.startsWith(atlas))throw Error('Unexpected asset request '+url);
  return new Response(await readFile(url,{signal}));
};

function meshFit(mesh){
  bounds.makeEmpty();
  surfaceBounds.makeEmpty();
  const geometry=mesh.geometry;
  const positions=geometry.getAttribute('position');
  const index=geometry.index;
  const count=index?.count??positions.count;
  const read=(vector,i)=>vector.fromBufferAttribute(positions,index?index.getX(i):i);
  let surfaceTriangles=0;
  for(let i=0;i<count;i+=3){
    read(a,i);read(b,i+1);read(c,i+2);
    const surface=hasArea(a,b,c);
    a.applyMatrix4(mesh.matrixWorld);b.applyMatrix4(mesh.matrixWorld);c.applyMatrix4(mesh.matrixWorld);
    bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    if(surface){
      surfaceTriangles++;
      surfaceBounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    }
  }
  return {
    name:mesh.name,kind:mesh.userData.workshopPart,material:mesh.material.name,
    uv0:geometry.hasAttribute('uv'),
    local:{translation:vector(mesh.position),quaternion:vector(mesh.quaternion),scale:vector(mesh.scale)},
    matrixWorld:mesh.matrixWorld.elements.map(number),
    bounds:{min:vector(bounds.min),max:vector(bounds.max)},triangles:count/3,surfaceTriangles,
    surfaceBounds:surfaceTriangles?{min:vector(surfaceBounds.min),max:vector(surfaceBounds.max)}:null
  };
}

function wheelsAt(car){
  car.root.updateMatrixWorld(true);
  return car.roadPlane.children.filter(node=>node.name.endsWith('steering pivot')).map(pivot=>{
    const [carrier]=pivot.children;
    const [spin,fixed]=carrier.children;
    const group=parent=>parent.children.filter(child=>child.isMesh&&child.visible).map(meshFit);
    const turning=group(spin);
    const tyre=turning.find(mesh=>mesh.kind==='tyre'||/tyre|tread|Scene_-_Root.002/i.test(mesh.name));
    return {
      pivot:pivot.name,hub:vector(pivot.position),carrierQuaternion:vector(carrier.quaternion),
      axle:vector(new T.Vector3(1,0,0).applyQuaternion(carrier.quaternion)),
      tyreGroundY:tyre?.bounds.min[1],turning,fixed:group(fixed)
    };
  });
}

function aeroAt(car){
  car.root.updateMatrixWorld(true);
  const skin=car.root.getObjectByName(car.model+' | coachwork');
  const parts=skin.getObjectByName('Workshop / aero and exhaust');
  const plume=skin.children.find(child=>child.userData.exhaustPorts);
  return {
    shellY:number(skin.getWorldPosition(posed).y),
    parts:parts?.children.flatMap(group=>group.children.filter(child=>child.isMesh).map(meshFit))??[],
    outlets:plume?.userData.exhaustPorts.map(port=>[
      ...vector(posed.fromArray(port).applyMatrix4(plume.matrixWorld)), ...port.slice(3,5).map(number)
    ])
  };
}

const cars={};
for(const {id:model} of GAME_CATALOG.cars){
  const car=await createCar(T,new T.Scene(),{model});
  await car.visualsReady;
  if(car.fallback||car.model!==model)throw Error('Missing licensed geometry for '+model);
  car.update({x:0,y:0,z:0,yaw:0,gear:1,speed:0,surface:'asphalt'},0);
  const result={footprint:car.footprint,stock:{wheels:wheelsAt(car),outlets:aeroAt(car).outlets},workshop:{}};
  for(const tier of ['high','low']){
    const rig=createRig(T,car,{low:tier==='low'});
    result.workshop[tier]={};
    for(const style of styles){
      const build=preset(style);
      await rig.update(build);
      result.workshop[tier][style]={
        exhaust:build.exhaust,brakes:build.brakes,rideHeightCm:build.tune.rideHeight,
        wheels:wheelsAt(car),aero:aeroAt(car)
      };
    }
    rig.dispose();
  }
  cars[model]=result;
}
console.log(JSON.stringify({
  unit:'metre',coordinate:'Coastline GT neutral road frame. X across the vehicle, +Y up, +Z forward.',
  blender:'Convert positions and normals to [x,-z,y]. Transform complete assemblies only once.',
  matrixLayout:'Column-major in the game axes, suitable for a glTF node matrix.',
  cars
},null,2));
