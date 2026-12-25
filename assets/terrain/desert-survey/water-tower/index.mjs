import {vehicleStream} from '../../../cars/geometry-stream.mjs';
import {decodeTerraceArchive} from '../canyon-reaches.mjs';
import {surveySurface} from '../survey-surface.mjs';

const anchors=[
 [410,'Scarp below the first chute'],
 [578,'Eroded buttress and shale contact'],
 [704,'Iron-cemented sandstone bed'],
 [872,'West flats gravel cap'],
];
const detail=[
 new URL('./cliffs.bin.gz',import.meta.url),
 new URL('./cliffs-low.bin.gz',import.meta.url),
];
const decoded=[];
const mix=(a,b,t)=>a+(b-a)*t;

export function decodeWaterTowerCliffs(raw){
 return decodeTerraceArchive(raw,anchors.length);
}

export function loadWaterTowerCliffs(low){
 const tier=Number(low);
 return decoded[tier]??=vehicleStream(detail[tier],300000).then(decodeWaterTowerCliffs).catch(error=>{
  delete decoded[tier];
  throw error;
 });
}

export function buildWaterTowerCliffs(T,track,rockMaterial,shapes,pigment){
 return shapes.map(({p,idx,pigment:rock,water},slot)=>{
  const [station,title]=anchors[slot];
  const {x,z}=track.sample(station);
  const count=p.length/3,positions=p.slice(),colour=new Float32Array(p.length);
  const drainage=new Float32Array(count*2),curvature=new Float32Array(count);
  const horizon=new Uint8Array(count*2).fill(255);
  for(let i=0;i<count;i++){
   const k=i*3,j=i*2;
   positions[k]+=x;
   positions[k+2]+=z;
   const soil=pigment?.(positions[k],positions[k+2])??
    {r:.42,g:.23,b:.12,channel:0,deposit:0,curvature:0};
   const cover=water[k]/255;
   colour[k]=mix(soil.r,rock[k]/255,cover);
   colour[k+1]=mix(soil.g,rock[k+1]/255,cover);
   colour[k+2]=mix(soil.b,rock[k+2]/255,cover);
   drainage[j]=mix(soil.channel,water[k+1]/255,cover);
   drainage[j+1]=mix(soil.deposit,water[k+2]/255,cover);
   curvature[i]=mix(soil.curvature,-.16,cover);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.BufferAttribute(colour,3));
  geometry.setAttribute('arroyos',new T.BufferAttribute(drainage,2));
  geometry.setAttribute('landformCurvature',new T.BufferAttribute(curvature,1));
  geometry.setAttribute('ridgeLight',new T.Uint8BufferAttribute(horizon,2,true));
  geometry.setIndex(new T.BufferAttribute(idx,1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const face=new T.Mesh(geometry,rockMaterial);
  face.name='Red Mesa / Water Tower / '+title;
  face.userData.station=station;
  face.receiveShadow=true;
  return face;
 });
}

export async function installWaterTowerCliffs(T,group,{track,rockMaterial,low}){
 if(!rockMaterial||!group.userData.topographicalSurvey?.waterTower)return;
 const details=await loadWaterTowerCliffs(low);
 group.add(...buildWaterTowerCliffs(T,track,rockMaterial,details,surveySurface(group)));
}
