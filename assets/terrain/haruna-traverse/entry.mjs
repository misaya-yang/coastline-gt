import {followSun} from '../../../src/render/sun-shadow.mjs';

// Only the long line imports the survey, caldera and forest. The classic
// approach keeps its original route-specific cuts, landings and terrain.
export function twinRidges(T,scene,track,{group,sky,sun,dir,low,weather,localArt,sunDirection}){
 if(weather==='clear'&&track.day)scene.fog.density=.00054;
 const shadow=followSun(T,sun,dir),start=track.sample(0),landmarks={};
 const soil=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,envMapIntensity:.47});
 let field,setting;
 const groundY=(x,z)=>field?field.ground(x,z):track.project(x,z).y-.88;
 groundY.rendered=groundY;
 const groundVertexAt=(x,z,out={})=>field?field.vertexAt(x,z,out):Object.assign(out,{y:groundY(x,z),r:.071,g:.072,b:.044,hab:.5});
 const groundReady=import('./land.mjs').then(async({loadTraverse})=>{
  field=await loadTraverse(T,low).catch(e=>{if(low)throw e;return loadTraverse(T,true);});
  field.mount(group,soil);
  group.userData.topographicalSurvey={type:'Haruna Twin Ridges / GLO-30',grid:[field.w,field.h]};
 });
 const scansReady=groundReady.then(async()=>{
  if(!localArt)return;
  const {installPass}=await import('./pass.mjs');
  setting=await installPass(T,group,{scene,sky,field,soil,track,landmarks,weather,sunDirection,low});
 });
 function update(time,camera,pose){
  if(!camera?.position)return;
  shadow(camera);setting?.update(camera,time,pose);
 }
 update(0,{position:new T.Vector3(start.x,start.y+4,start.z)});
 return {group,sky,sun,groundY,renderedGroundY:groundY,groundVertexAt,groundReady,landmarks,scansReady,update,climate:'akina'};
}
