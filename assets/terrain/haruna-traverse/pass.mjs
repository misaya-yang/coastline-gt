import {installWayside,planWayside} from './wayside.mjs';
import {installCuts} from './hillside.mjs';
import {paintTraverse} from './substrate.mjs';
import {paintRegion,captureRegion} from '../region-light.mjs';
import {bakeGroundCover} from '../../../src/render/ground-cover.mjs';
import {installStands,laneIndex} from './woods.mjs';

function calderaWater(T,group,wet){
 const mat=new T.MeshStandardMaterial({name:'Haruna / open valley water',color:0x356061,
  metalness:.02,roughness:wet?.42:.28,envMapIntensity:.32});
 const clock={value:0};
 mat.onBeforeCompile=s=>{
  s.uniforms.waveTime=clock;
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 waterAt;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nwaterAt=(modelMatrix*vec4(position,1.)).xz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   varying vec2 waterAt; uniform float waveTime;
   float rippleHash(vec2 q){
    vec3 w=fract(vec3(q.xyx)*vec3(.1031,.1327,.1387));
    w+=dot(w,w.zxy+33.33);
    return fract((w.x+w.y)*w.z);
   }
   float ripple(vec2 p){
    vec2 q=floor(p),v=fract(p);
    v=v*v*(3.-2.*v);
    return mix(mix(rippleHash(q),rippleHash(q+vec2(1,0)),v.x),
       mix(rippleHash(q+vec2(0,1)),rippleHash(q+1.),v.x),v.y);
   }`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 pWind=mat2(.8,.6,-.6,.8)*waterAt;
    float wake=ripple(waterAt*.048+waveTime*.03);
    float fetch=1.-smoothstep(58.,222.,length(vViewPosition));
    vec2 current=pWind*vec2(.34,.92)+vec2(.08,.32)*waveTime+2.1*wake;
    vec2 chop=vec2(ripple(current),ripple(current.yx*1.42+21.*wake))*2.-1.;
    chop+=fetch*vec2(ripple(pWind*2.37+.72*waveTime)-.5,ripple(pWind.yx*3.17-.62*waveTime)-.5);
    normal=normalize(normal+mat3(viewMatrix)*vec3(chop.x*.046,0.,chop.y*.033));
    float angleToEye=abs(dot(normal,normalize(vViewPosition)));
    float shore=clamp(1.-3.8*angleToEye,.0,1.);
    diffuseColor.rgb*=vec3(.63,.83,.87)*(.81+.22*wake+.57*shore);
   `);
 };
 const lake=new T.Mesh(new T.PlaneGeometry(587,1046),mat);
 lake.position.set(32,26.80,-702);lake.rotation.x=-Math.PI*.5;lake.receiveShadow=true;
 lake.name='Haruna / caldera lake and lower marshes';
 lake.userData.skyOccluder=false;group.add(lake);
 return (_camera,time)=>{clock.value=time;};
}

export async function installPass(T,group,{scene,sky,field,soil,track,landmarks,weather,sunDirection,low}){
 const wet=weather==='rain',index=laneIndex(track);
 const water=calderaWater(T,group,wet);
 const plan=planWayside(track,field.ground),reservations=plan.reservations;
 // An optional failed texture must not keep the remaining LODs hidden.
 const jobs=await Promise.all([
  installStands(T,group,{track,field,index,low,wet,reservations}),
  installWayside(T,group,{track,index,field,low,wet,plan,landmarks}),
  installCuts(T,group,{field,index,reservations,wet,low}),
  paintRegion(T,'akina',soil,{}),
  sunDirection?null:captureRegion(T,scene,sky,'akina')
 ].map(p=>Promise.resolve(p).catch(error=>{console.warn('Haruna traverse detail unavailable',error);return null;})));
 const [woods,wayside,cuts,painted]=jobs;
 if(painted)paintTraverse(soil,wet);
 group.userData.traverseStands=woods?.counts;
 bakeGroundCover(T,group,soil,field.ground,track);
 return {update(camera,time,pose){water(camera,time);woods?.update(camera,pose);wayside?.(camera);cuts?.(camera);}};
}
