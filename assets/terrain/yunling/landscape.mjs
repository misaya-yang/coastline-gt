import {skyDome} from '../regional-landscape.mjs';
import {followSun} from '../../../src/render/sun-shadow.mjs';
import {canLoadCoastal} from '../coastal-scans.mjs';

import {loadBasin} from './basin.mjs';
import {keepClear,installForest,canopyMask} from './forest.mjs';
import {waterways} from './water.mjs';
import {installVerge} from './verge.mjs';
import {fitScans} from './surface.mjs';

const climate={horizon:0xa8c3d5,zenith:0x396590,sun:0xffedd8,dir:[-.56,.58,-.38]};

export function buildYunlingLandscape(T,scene,track,{low=false,weather='clear',sunDirection=null}={}){
 const group=new T.Group();
 group.name='Yunling / Meili headwaters';
 scene.add(group);
 const cl={...climate,dir:sunDirection??climate.dir};
 const sky=skyDome(T,group,cl,'yunling');
 scene.background=new T.Color(cl.horizon);
 scene.fog=new T.FogExp2(cl.horizon,.00037);
 scene.environmentIntensity=.78;
 const sun=new T.DirectionalLight(cl.sun,3.06);
 const dir=new T.Vector3(...cl.dir).normalize();
 sun.name='Yunling / sun';
 sun.castShadow=true;
 sun.shadow.mapSize.set(1024,1024);
 Object.assign(sun.shadow.camera,{near:.1,far:290,left:-40,right:40,bottom:-40,top:40});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=.022;
 sun.shadow.bias=-.00024;
 const skyLight=new T.HemisphereLight(0xc4dcf8,0x857967,.83);
 skyLight.name='Regional skylight';
 group.add(sun,sun.target,skyLight);
 const shadow=followSun(T,sun,dir);
 const p=track.sample(0);
 let basin,water,forest,verge;
 const groundY=(x,z)=>basin?.groundY(x,z)??(track.project(x,z).y-.44);
 const groundVertexAt=(x,z,out={})=>basin?.vertexAt(x,z,out)??Object.assign(out,{y:groundY(x,z),r:.19,g:.18,b:.12,hab:.5});
 const surface=new T.MeshStandardMaterial({name:'Yunling / schist, pasture and firn',color:0x887846,roughness:.89,envMapIntensity:.57});
 const browser=canLoadCoastal();
 const groundReady=browser?loadBasin(T,group,low,surface).catch(error=>{
  if(low)throw error;
  console.warn('Yunling full survey unavailable. Using the low tier.',error);
  return loadBasin(T,group,true,surface);
 }).then(result=>{basin=result;}):Promise.resolve();
 const habitat=browser?groundReady.then(async()=>{
  water=waterways(T,group,basin,weather,low);
  const clearance=keepClear(track);
  const [stand,floor]=await Promise.allSettled([
   installForest(T,group,basin,low,clearance,water),
   installVerge(T,group,{track,basin,clearance,water,low})
  ]);
  for(const detail of [stand,floor])if(detail.status==='rejected')console.warn('Optional Yunling detail unavailable',detail.reason);
  forest=stand.value;verge=floor.value;
  surface.userData.yunlingCanopy=canopyMask(T,forest?.sites??[],low);
  surface.needsUpdate=true;
  forest?.update({position:p});
 }):groundReady;
 const scansReady=browser?Promise.all([habitat,fitScans(T,surface,low,weather==='rain',habitat)]):groundReady;
 function update(time,camera,pose){
  if(camera?.position){shadow(camera);water?.update(time);forest?.update(camera,pose);verge?.(camera);}
 }
 update(0,{position:new T.Vector3(p.x,p.y+4,p.z)});
 return {group,sun,sky,groundY,renderedGroundY:groundY,groundVertexAt,climate:'yunling',landmarks:{},groundReady,scansReady,update};
}
