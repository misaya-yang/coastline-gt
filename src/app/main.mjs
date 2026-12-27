import {onWorldExit,releaseWorld} from '../render/lifetime.mjs';
import {driverControls,enableCockpitButton} from '../presentation/cockpit-control.mjs';
import {padEdges,padDriveButtons,menuPad} from '../presentation/menu-pad.mjs';
import {drivingRenderer,profileClock,renderProfile} from '../render/targets.mjs';
import {driverFactory,selectedBuild,stageDriver} from './driver-session.mjs';
import {mountStudio,planSelection} from './paddock.mjs';
import {connectTourBook} from '../presentation/tour-book.mjs';
import {driverSettings,installPaddles} from '../driving/driver-settings.mjs';
import {touchSteeringResponse} from '../presentation/touch-driving.mjs';
import {createEntryLens} from '../presentation/entry-camera.mjs';
import {createPhoneLandscape} from '../presentation/phone-landscape.mjs';
import {focusSun} from '../render/sun-shadow.mjs';
import {createOptics,drawingPixelRatio,nativePixelRatio,drivingDetail} from '../render/optics.mjs';
import {makeTimingPosts} from '../render/timing-posts.mjs';
import {alignPursuit,bonnetPose,chaseDistance,createPursuitGuard,drivingFov,hasBonnetView,quarterPose,roadPreview} from '../render/pursuit-lens.mjs';
import {createLaunchFrame,paintEntryFrame,wantsSceneTick,uploadEntryTextures,prepareEntryPrograms} from '../../assets/lighting/launch-frame.mjs';
import {createNightLighting} from '../render/night-lighting.mjs';
import {createGripCamera} from '../driving/grip-feedback.mjs';
import {installHeightAtmosphere} from '../render/height-atmosphere.mjs';
import {createSkillProps} from '../render/skill-props.mjs';
import {createSkillChain} from '../race/skill-chain.mjs';
import {applyWeather} from '../weather/weather.mjs';
import {weatherId} from '../weather/weather-profile.mjs';
import {buildGhostCar} from '../vehicles/ghost-car.mjs';
import {createTelemetry} from '../race/race-telemetry.mjs';
import {createCornerCoach} from '../race/corner-coach.mjs';
import * as T from 'three';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../catalog/game-catalog.mjs';
import {readSelection,selectionHref} from './selection.mjs';
import {roadAhead} from '../world/road-network.mjs';
import {createTerrain} from '../world/terrain.mjs';
import {installWorldSolids} from '../world/solid-world.mjs';
import {createHUD} from '../presentation/ui.mjs';
import {readStorage} from '../workshop/build.mjs';
import {wrap} from '../race/race.mjs';
import {settleGrid,freeRecovery} from '../driving/grid-contact.mjs';
import {createSpeedFX} from '../render/speed-fx.mjs';
import {loadEquirectCapture,applyCoastalLight} from '../../assets/lighting/automotive-light.mjs';

const smaller=matchMedia('(pointer:coarse)').matches;
const scene=new T.Scene();
scene.background=new T.Color(0xb2a093);
let canvas=document.querySelector('#world');
// One accessible recovery surface for unsupported GL, asset failure or device loss.
let recoveryPanel=null;
function showRecovery(title,description){
 recoveryPanel?.remove?.();
 const panel=document.createElement('section'),h=document.createElement('h2'),p=document.createElement('p');
 panel.setAttribute('role','alert');panel.className='renderer-failure';h.textContent=title;p.textContent=description;
 const actions=document.createElement('div'),retry=document.createElement('button'),garage=document.createElement('a');
 retry.type='button';retry.textContent='重新载入';retry.addEventListener('click',()=>window.location.reload());
 garage.href=selectionHref(catalog,readSelection(catalog,window.location?.search??''),'garage');garage.textContent='查看车库';actions.append(retry,garage);
 panel.append(h,p,actions);document.body.append(panel);recoveryPanel=panel;const hud=document.getElementById('hud');if(hud)hud.inert=true;retry.focus();
}
const params=new URLSearchParams(window.location?.search??'');
const selection=readSelection(catalog,params);
const preferFull=selection.quality==='high'||selection.lighting==='ultra'&&!['low','eco'].includes(selection.quality);
const performanceHint=preferFull?'high-performance':'default';
let renderer;
try{renderer=drivingRenderer(T,canvas,performanceHint);canvas=renderer.domElement??canvas;}
catch(e){showRecovery('当前窗口无法启动车辆渲染','WebGL 2 初始化失败。可重试，或使用支持硬件加速的 Chrome / Safari。车库仍提供真实车模静态预览。');throw e;}
const phase=document.getElementById('startText');
const actualGPU=renderer.isWebGLRenderer&&typeof renderer.getContext==="function";
let launchReady=!actualGPU,worldPaintAllowed=!actualGPU;
const loadingMark={scene:0,road:0,terrain:0,geometry:0,ready:0,firstFrame:0,hdr:0,art:0,warm:0,assets:0,shaders:0,firstGpuMs:0};
const began=performance.now(), elapsed=()=>Math.round(performance.now()-began);
let selectedCar=selection.carId;
const {circuitId:selectedCircuit,time:sessionTime,layout}=selection;
// The course, timing and record IDs never change with the lighting rig.
const day=sessionTime==='day';
const yunling=selectedCircuit==='yunling';
const skyId=day?'haruna':yunling?'bayin':selectedCircuit;
const rainRegion=yunling?'alpine':selectedCircuit;
const mesa=params.get('scene')==='mesa'&&selectedCircuit==='desert'&&actualGPU;
const weather=weatherId(params.get('weather')),weatherSeed=selection.weatherSeed;
const dynamic=weather==='dynamic',baseSky=dynamic?'clear':weather;
const storm=actualGPU&&(weather==='rain'||dynamic);
const profile=actualGPU?renderProfile(renderer,selection,smaller,()=>{
 const w=Math.max(1,canvas.clientWidth||window.innerWidth),h=Math.max(1,canvas.clientHeight||window.innerHeight);
 const ratio=nativePixelRatio(w,h,devicePixelRatio);
 return [Math.floor(w*ratio),Math.floor(h*ratio)];
}):{compact:smaller,ultra:false};
const {compact,ultra}=profile;
const quality=profile.quality??'high',low=!!profile.low,eco=actualGPU?profileClock(profile):null;
const detail=drivingDetail(low,compact,mesa);
const regionalStorm=storm&&!mesa&&!dynamic;
const fixed=profile.fixed;
const native=!!fixed||!!profile.native;
const sampleLink=document.getElementById('mesaLink');
if(actualGPU&&sampleLink){
 const {quality:requestedQuality,resolution,grip,abs,tcs,esp,manual}=selection;
 const prefs={quality:requestedQuality,lighting:selection.lighting,resolution,grip,abs,tcs,esp,manual};
 if(mesa)sampleLink.textContent='返回巡游';
 sampleLink.href=selectionHref(catalog,{...prefs,...(mesa?{}:{scene:'mesa',carId:'f40',circuitId:'desert'})});
 const alternate=new URLSearchParams(params);
 alternate.set('quality',low?'high':'eco');
 const toggle=document.createElement('a');
 toggle.id='mesaQuality';toggle.href='./?'+alternate;
 toggle.textContent=profile.software?'软件绘制':low?'兼容 · 节能':profile.standard?'标准':'旗舰';
 toggle.title=low?'切换旗舰档并重新载入':'切换节能档并重新载入';
 sampleLink.before(toggle);
}
const lensRain=storm&&!low?(await import('../render/lens-rain.mjs')).installLensRain:null;
const vehicleReturn=storm&&profile.fullOptics?(await import('../render/vehicle-return.mjs')).installVehicleReturn:null;
const optics=createOptics(T,renderer,{circuit:selectedCircuit,day,weather:dynamic?'rain':weather,coarse:compact,mesa,low,lensRain,vehicleReturn,native,ultra,samples:profile.samples,balanced:profile.standard&&!ultra});
const eventId=mode=>selectedCircuit===catalog.defaultCircuitId?mode:selectedCircuit+'-'+mode;
const visualOptions={progressive:true,carId:selectedCar};
const rainLight=(regionalStorm||dynamic&&actualGPU)?import('../weather/regional-rain.mjs'):null;
const sunlight=actualGPU&&!low&&!compact?import('../render/sky-visibility.mjs'):null;
const localProbe=actualGPU&&!mesa&&!compact&&!low?import('../render/reflections.mjs'):null;
const coastArtTask=actualGPU&&selectedCircuit==='ginestre'
 ?import('../../assets/terrain/ginestre-outcoast.mjs').catch(error=>{
  console.warn('Using local coastal relief without optional outcrops',error);
  return null;
 }):null;
// Start the optional outer valley while the car and road are being built.
const divideTask=actualGPU&&layout==='grand'&&selectedCircuit==='forest'
 ?import('../../assets/terrain/grand/divide.mjs').then(m=>m.loadDivide())
   .catch(e=>{console.warn('Using the local logging-road relief',e);return null;}):null;
let carTask=providers.createCar(T,scene,visualOptions);
const registeredSky=actualGPU&&!profile.software&&!mesa&&baseSky==='clear'&&renderer.extensions.has('EXT_color_buffer_float')&&['ginestre','akina','city','forest','desert','bayin','alpine','yunling'].includes(selectedCircuit)
 ?await import('../../assets/lighting/sky/registered-light.mjs'):null;
const stormLight=rainLight?(await rainLight).rainLighting(yunling?rainRegion:skyId):null;
const sunDirection=regionalStorm?stormLight.direction:registeredSky?.celestialDirection(skyId);
const captureTask=!registeredSky&&!profile.software&&selectedCircuit==='ginestre'&&baseSky==='clear'?loadEquirectCapture(T,renderer,{deadlineMs:18000}):Promise.resolve(null);
if(phase) phase.textContent='正在搭建赛道…';
// Let the loading poster paint before synchronous world assembly. Node's
// renderer shim bypasses the browser frame and keeps the regressions deterministic.
if(renderer.isWebGLRenderer)await new Promise(resolve=>setTimeout(resolve,0));
renderer.shadowMap.enabled=!compact;renderer.shadowMap.type=T.PCFSoftShadowMap;
// Include the outer watershed when looking across the full grassland.
const farPlane=mesa?5400:yunling?4200:selectedCircuit==='bayin'&&layout==='grand'?3650:3100;
const camera=new T.PerspectiveCamera(smaller?67:57,1,.12,farPlane);
const software=profile.software?(await import('../render/software-drive.mjs')).softwareDrive(T,renderer,scene):null;
const track=providers.createTrack(T,scene,{quickArt:!!renderer.isWebGLRenderer,circuitId:selectedCircuit,layout,mesaSample:mesa});
if(day)track.day=true;
loadingMark.road=elapsed();
const cornerCoach=createCornerCoach(track,{circuitId:selectedCircuit,weather});
if(renderer.isWebGLRenderer){if(phase)phase.textContent='正在构建环境…';await new Promise(resolve=>setTimeout(resolve,0));}
let photographicLight=null;
async function makeSample(){
 try{
  const {createMesaScene}=await import('../world/mesa/scene.mjs');
  return await createMesaScene(T,scene,track,baseSky,{low,model:selectedCar});
 }catch(error){
  showRecovery('峡谷样板未载入','请检查本地素材并重新载入。其余路线仍可从车库进入。');
  console.error(error);throw error;
 }
}
if(divideTask)track.divideElevation=await divideTask;
const terrain=mesa?await makeSample():yunling?
 (await import('../../assets/terrain/yunling/landscape.mjs')).buildYunlingLandscape(T,scene,track,{low,weather:baseSky,sunDirection}):
 createTerrain(T,scene,track,{photographicSky:selectedCircuit==='ginestre',quickArt:!!renderer.isWebGLRenderer,low,weather:baseSky,coastArt:await coastArtTask,sunDirection});
// Fit to the final triangular surface before the sky-visibility pass
// photographs the static geometry. The classic layouts load none of it.
let routeFeature;
if(actualGPU&&track.layout==='grand'&&selectedCircuit!=='city'){
 terrain.scansReady=Promise.all([terrain.scansReady,import('../../assets/terrain/grand/places.mjs')])
  .then(([,m])=>m.buildGrandPlace(T,terrain,track,{low,weather:baseSky}))
  .then(place=>{routeFeature=place;})
  .catch(e=>console.warn('Extra route structures unavailable',e));
}
applyCoastalLight(T,renderer,scene,terrain,null);
terrain.light?.(renderer);
const skyExposure=registeredSky?.installCelestial(T,renderer,scene,terrain,skyId,low,track.layout)
 .catch(async e=>{
  console.warn('Using local fallback sky',e);
  if(selectedCircuit==='ginestre')return;
  // The registered route skipped its packed probe. Recover it if the HDR
  // hemisphere or prefilter fails, keeping the original dome on screen.
  try{
   const {captureRegion}=await import('../../assets/terrain/region-light.mjs');
   await captureRegion(T,scene,terrain.sky,yunling?skyId:selectedCircuit);
  }catch(error){console.warn('Regional probe unavailable',error);}
 });
if(low&&terrain.sun?.shadow)terrain.sun.shadow.mapSize.set(768,768);
else if(sunlight&&!mesa)focusSun(terrain,track,baseSky,ultra);
if(localProbe){
 const {localReflections}=await localProbe;
 terrain.reflections=(renderer,vehicle)=>localReflections(T,renderer,scene,vehicle,{regional:true,woodland:selectedCircuit==='akina',ultra});
}
let reflections=null,siteLighting=null,practicals=null;
const wx=applyWeather(T,scene,terrain,track,{weather:storm&&mesa?'clear':baseSky,physicalRain:regionalStorm,stormLight,
 byteSky:regionalStorm&&!renderer.extensions.has('EXT_color_buffer_float'),reducedEffects:matchMedia('(prefers-reduced-motion: reduce)').matches});
// Weather owns the sky and diffuse response. The surface controller
// owns the per-station drainage and the local reflection strength.
let regionalArt=null;
if(actualGPU&&!mesa){
 const {installRegionalAsphalt}=await import('../../assets/track/asphalt/regional.mjs');
 regionalArt=installRegionalAsphalt(T,track,{low}).firstPaint;
}
if(regionalStorm)terrain.air=(await rainLight).regionalAir(rainRegion,low,{T,track});
let night=null,frontLight=null;
const heightAir=installHeightAtmosphere(T,scene,terrain,track,{weather});
const weatherReady=dynamic&&actualGPU?
 import('../weather/front-light.mjs')
  .then(m=>m.prepareFront(T,renderer,scene,terrain,track,yunling?rainRegion:skyId,heightAir,stormLight,mesa))
  .then(controller=>{frontLight=controller;}):
 regionalStorm?Promise.all([terrain.scansReady,rainLight]).then(([,m])=>
  m.lightRain(T,renderer,scene,terrain,rainRegion,low,track)):null;
terrain.scansReady?.then(()=>{wx.refresh();heightAir.refresh();night?.refresh();loadingMark.art=elapsed();}).catch(()=>{});
if(terrain?.groundY&&Object.isExtensible(track)){track.groundY=terrain.groundY;}
loadingMark.scene=loadingMark.terrain=elapsed();
if(phase) phase.textContent='正在载入车辆…';
let car;
try{car=await carTask;}
catch(error){
 if(phase)phase.textContent='车模未载入';
 showRecovery('这辆车没有载入','检查网络后可以重新载入当前组合，也可以从车库选择另一款座驾。');
 console.error(error);throw error;
}
loadingMark.geometry=elapsed();carTask=null;
const store=readStorage();
const requestedHandling=params.get('handling');
const handling=['legacy','foundation','polished-v1','polished','grip-v96'].includes(requestedHandling)?requestedHandling:'grip-v96';
let assists=driverSettings(params),wheelDynamics=selection.grip==='wheel';
const makeDriver=(assists,wheelDynamics)=>driverFactory({T,catalog,providers,track,terrain,store,eventId,handling,weather,weatherSeed,
 assists,wheelDynamics,low,mesa,wet:regionalStorm||dynamic&&actualGPU,optics,sunlight});
function warnSetup(message){
 const warning=document.getElementById('setupWarning');
 if(warning){warning.textContent=message;warning.hidden=!message;}
}
let pilot=await makeDriver(assists,wheelDynamics)(car,car.fallback?null:await selectedBuild(store,car.model),{
 onStockFallback(error){
  console.warn('Could not install selected parts',error);
  warnSetup('改件未能载入，本次使用原厂车。');
 }
});
let {equipment,setup,tuned,beads,carEntry,vehicle,state,contactShadow,heat,cameraOffsets,
 audio,sectors,soloRace,gridRace,practiceRace}=pilot;
const rainSystem=storm?(await import('../weather/storm.mjs')).startStorm(T,scene,track,car,{low,resolve:!!optics,regional:!mesa,dynamic,stormLight,bankClock:terrain.air?.uniforms?.mesaWeatherClock}):null;
wx.setFootprint?.(car.footprint);
night=createNightLighting(T,scene,track,{terrain,weather,footprint:car.footprint,reducedEffects:matchMedia('(prefers-reduced-motion: reduce)').matches});
const propOptions={footprint:car.footprint};
const props=createSkillProps(T,scene,track,propOptions);
const gripCamera=createGripCamera();
const speedFX=createSpeedFX(T,scene,{track,footprint:car.footprint});
let race=soloRace,raceMode='solo',rivalRun=null,rivalView=null,rivalLoad=null,rivalPace='sport',rivalModule=null,rivalVisualModule=null,rosterFor=null;
let currentStandings=[],modeGeneration=0;
const rivalSnapshots=new Map();
const visualRivals=[];
function sampleRivals(reset=false){
 if(!rivalRun)return;
 if(reset){rivalSnapshots.clear();visualRivals.length=0;}
 for(const e of rivalRun.rivals){
  if(!rivalSnapshots.has(e.id)){
   const view={id:e.id,state:{}};visualRivals.push(view);
   rivalSnapshots.set(e.id,{view,x:0,y:0,z:0,yaw:0});
  }
  const a=rivalSnapshots.get(e.id),q=e.state;
  a.x=q.x;a.y=q.y;a.z=q.z;a.yaw=q.yaw;
 }
}
function paintRivals(dt){
 const alpha=T.MathUtils.clamp(accumulator/FIXED_STEP,0,1);
 for(const e of rivalRun.rivals){
  const a=rivalSnapshots.get(e.id),q=e.state,view=a.view.state;
  Object.assign(view,q);
  view.x=a.x+(q.x-a.x)*alpha;view.y=a.y+(q.y-a.y)*alpha;view.z=a.z+(q.z-a.z)*alpha;
  view.yaw=a.yaw+angleDelta(q.yaw,a.yaw)*alpha;
 }
 rivalView.update(visualRivals,dt,camera.position);
}
function rankRacers(){
 if(raceMode!=='rivals'){currentStandings=[];return;}
 const entry=(id,name,r,carState)=>({id,name,model:carState.model,done:r.done,time:r.time,progress:r.progress,s:carState.s});
 currentStandings=[entry('player','你',race.state,vehicle.state),...(rivalRun?.rivals??[]).map(v=>entry(v.id,v.name,v.race.state,v.state))].sort((a,b)=>{
  if(a.done!==b.done)return a.done?-1:1;
  if(a.done)return a.time-b.time;
  return b.progress-a.progress;
 });
}
function selectRace(next){
 raceMode=next;race=next==='rivals'?gridRace:next==='practice'?practiceRace:soloRace;
 if(next==='rivals'){rivalRun.reset(race.start);sampleRivals(true);}
 rivalView?.setVisible(next==='rivals');rankRacers();
}
async function openRivals(requested){
 if(mode!=='menu'||!launchReady)return;
 if(phoneGrid.gate(()=>openRivals(requested)))return;
 invokeAudio();
 const started=++modeGeneration;
 rivalLoad??=Promise.all([import('../race/rivals.mjs'),import('../vehicles/rival-cars.mjs'),import('../../assets/rivals/loader.mjs')]).then(([game,visual,models])=>{
   rivalModule=game;rivalVisualModule=visual;rosterFor=models.rosterFor;
 }).catch(error=>{rivalLoad=null;throw error;});
 await rivalLoad;
 if(mode==='menu'&&started===modeGeneration){
  rivalPace=['club','sport','pro'].includes(requested)?requested:'sport';
  // The Bayin rally silhouettes are independent cars, represented by
  // existing RWD coupe and AWD drivetrains in the physics and sound mix.
  const field=selectedCircuit==='bayin'?['gt3','r8','gtr']:rosterFor(selectedCircuit,car.model);
  rivalRun=rivalModule.createRivals(track,{model:carEntry.physicsModel,field,pace:rivalPace,handling,weather,weatherSeed});
  rivalView??=rivalVisualModule.createRivalCars(T,scene,rivalRun.rivals);
  if(actualGPU){await rivalView.setRaceCourse?.(selectedCircuit,car.model,{fidelity:!low,day});if(mode!=='menu'||started!==modeGeneration)return;
   rivalView.setVisible(true);rivalView.update(rivalRun.rivals,0,camera.position);try{if(!software)await (optics?optics.compile(scene,camera):renderer.compileAsync?.(scene,camera));}catch{}if(mode!=='menu'||started!==modeGeneration)return;rivalView.setVisible(false);
  }else void rivalView.setRaceCourse?.(selectedCircuit,car.model);start('rivals');
 }
}
function openPractice(id){if(mode!=='menu'||!launchReady)return;practiceRace.choose(id);start('practice');}
function goMenu(){
 if(mode!=='finished'&&mode!=='paused')return;
 phoneGrid.leave();
 cabinPending=null;if(view>=3)view=exterior;
 const exiting=metrics();tour.leave(exiting);
 rivalView?.cancelPending?.();modeGeneration++;mode='menu';selectRace('solo');hardReset();audio.pause(true);ui.setMode('menu',exiting);
}

const telemetry=createTelemetry(),skills=createSkillChain();let lastSkillSerial=0;
let mode='menu',view=0,muted=false,countdown=0,clock=0,last=0,accumulator=0,hudT=0;
if(yunling||selectedCircuit==='akina'&&track.layout==='grand')await terrain.groundReady;
if(terrain?.groundY){
 const fit=()=>track.conformShoulderToGround?.(terrain.renderedGroundY??terrain.groundY,terrain,renderer.isWebGLRenderer?()=>mode!=='drive':undefined);
 // The deep cut at a diverging road needs the final surveyed elevation.
 // Do not serialize loading unrelated textures, foliage or vehicle models.
 if(terrain.roadSurvey)terrain.roadSurvey.then(fit);else fit();
}
let roadSteering=true;
try{roadSteering=store?.getItem('coast-gt-road-steering')!=='0';}catch{}
function setRoadSteering(value){
 roadSteering=value;
 try{store?.setItem('coast-gt-road-steering',value?'1':'0');}catch{}
}
const coachOptions=['auto','practice','all','off'];
let cornerHint=null,coachMode='auto';
try{const pref=store?.getItem('coast-gt-corner-hints');if(coachOptions.includes(pref))coachMode=pref;}catch{}
function setCoach(value){if(!coachOptions.includes(value))return;coachMode=value;cornerHint=null;cornerCoach.reset();try{store?.setItem('coast-gt-corner-hints',value);}catch{}}
const keys={},padKey=padEdges(),padActions=padDriveButtons();
let faceButtons=0;
let paddles=installPaddles(document,assists?.manual);
const views=['追车','低机位','引擎盖','驾驶舱','竞速驾驶员'];
let hasCockpit=actualGPU&&!car.fallback;
let studioOpen=false,switching=false,queuedChoice=null;
const carSwitch={count:0,elapsedMs:0,failed:0};
let cockpit,cabinPending=null,exterior=0,retired=false;
let quarterSide=0;
const look=new T.Vector3(),want=new T.Vector3(),target=new T.Vector3(),v=new T.Vector3(),cameraAnchor=new T.Vector3(),cameraShift=new T.Vector3();
let cameraInitialized=false,ui,smoothedSpeed=0,carYaw=0,steering='balanced',boostView=0;
let pursuitOffset=0,pursuitLag=0;
const prefersReduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
let reducedEffects=prefersReduced();
function setReducedEffects(on){reducedEffects=!!on;wx.setReducedEffects(reducedEffects);night.setReducedEffects(reducedEffects);if(reducedEffects){boostView=0;speedFX.reset();}}
const mobileInput={throttle:0,brake:0,steer:0,handbrake:false,nitro:false};
const FIXED_STEP=1/120;
const previousPose={}, visiblePose={};
const poseFields=['x','y','z','speed','yaw','steer','accel','longitudinalAccel','lateralAccel','driftAngle','roadPitch','roadBank','roll','pitch','groundClearance','suspensionTravel'];
const angleDelta=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
function capturePose(){for(const field of poseFields)previousPose[field]=state[field]||0;previousPose.s=state.s;}
function interpolatePose(){
 const alpha=T.MathUtils.clamp(accumulator/FIXED_STEP,0,1);
 Object.assign(visiblePose,state);
 for(const f of poseFields){
  const b=state[f]||0, a=previousPose[f];
  visiblePose[f]=a+(f==='yaw'?angleDelta(b,a):b-a)*alpha;
 }
 const length=track.length;
 const pathDelta=((state.s-previousPose.s+1.5*length)%length)-.5*length;
 visiblePose.s=wrap(previousPose.s+pathDelta*alpha,length);
}
function resetVisual(){
 cornerCoach.reset();cornerHint=null;gripCamera.reset();rainSystem?.reset();
 accumulator=0;capturePose();interpolatePose();cameraInitialized=false;speedFX.reset();
 smoothedSpeed=Math.abs(state.speed);carYaw=state.yaw;boostView=0;
}
try{muted=store?.getItem('coast-gt-mute')==='1';const stored=store?.getItem('coast-gt-steer');if(['smooth','balanced','sharp'].includes(stored))steering=stored}catch{}
audio.mute(muted);
function invokeAudio(){try{Promise.resolve(audio.start()).catch(()=>{})}catch{}}
function hardReset(){paddles?.reset();sectors.reset();telemetry.reset();skills.reset();lastSkillSerial=0;vehicle.reset(race.start,{startingGrid:raceMode!=='practice'});race.reset(race.start);props.reset(state);heat.reset();if(raceMode==='rivals')race.state.progress=race.start;resetVisual();car.update(state,0);}
function start(next=raceMode){
 if(!launchReady||switching||studioOpen)return;
 if(phoneGrid.gate(()=>start(next)))return;
 modeGeneration++;selectRace(next);hardReset();tour.start();if(next==='solo'&&soloRace.best&&!ghostCarBuilt){const m=buildGhostCar(T,car.root);if(m)ghost.add(m);ghostCarBuilt=true;}rankRacers();countdown=catalog.event(eventId(next)).countdown;mode='drive';audio.pause(false);invokeAudio();ui.setMode('drive',metrics());audio.cue('countdown');last=0;
 if(hasCockpit&&!cabinBuild&&!navigator.connection?.saveData)
  prepareCockpit().catch(()=>{});
}
function togglePause(){
 if(mode==='drive'){cabinPending=null;cameraUI?.show(view);mode='paused';ui.setMode('paused',metrics());audio.pause(true);for(const k of Object.keys(keys))delete keys[k];}
 else if(mode==='paused'&&launchReady){
  if(phoneGrid.gate(togglePause,true))return;
  mode='drive';ui.setMode('drive',metrics());audio.pause(false);invokeAudio();last=0;
 }
}
function resetActive(){if(mode==='drive'){
  if(raceMode==='practice'){audio.cue('reset');start('practice');return;}
  const occupied=track.project(state.x,state.z);
  const branch=occupied.branchId&&track.branchById.get(occupied.branchId);
  // Reset to the choice before the turn, never to an unrelated equivalent
  // metre on the other road. Invalid transitions recover at the last gate.
  // A long reverse run can look like the lap is nearly complete after
  // the projection wraps. It must never grant progress towards gate one.
  const beforeStart=race.state.next===0&&race.state.progress<0;
  const projected=beforeStart?race.start:race.state.routeBlocked?race.state.resetS:
   race.state.missedGate!=null?race.state.missedGate-8:branch?branch.start-8:occupied.s;
  const lo=race.state.next===0?race.start:race.marks[race.state.next-1]+2;
  const hi=(race.marks[race.state.next]??track.length)-3;
  const near=projected+(projected<track.length*.17&&race.state.lapProgress>.86?track.length:0)-(projected>track.length*.89&&race.state.next===0?track.length:0);
  let s=T.MathUtils.clamp(near,lo,hi);
  if(raceMode==='rivals'){
   const cap=beforeStart||track.branches||race.state.missedGate!=null;
   s=freeRecovery(track,s,lo,cap?Math.max(lo,s):hi,rivalRun.rivals.filter(e=>!e.race.state.done).map(e=>e.state),{halfWidth:vehicle.halfWidth,halfLength:vehicle.halfLength});
   if(s===null){ui.recoveryNotice?.(false);return;}
  }
  skills.drop();tour.invalidate();vehicle.reset(s,{refillBoost:false});props.relocate?.(state);sectors.relocate();heat.reset();race.relocate(s);
  rankRacers();
  resetVisual();car.update(state,0);audio.cue('reset');
  ui.recoveryNotice?.();
 }
}
let cabinBuild=null,gridPass=null;
function prepareCockpit(){
 if(cabinBuild)return cabinBuild;
 const owner=car;
 cabinBuild=Promise.all([import('../render/cockpit.mjs'),
  import('../vehicles/cabin-fit.mjs').then(m=>m.loadCabin(owner.model))
 ]).then(async ([{createCockpit},fitting])=>{
  if(retired||car!==owner)return;
  cockpit??=createCockpit(T,car,camera,storm,!low&&!mesa,
   selectedCircuit==='city'||(selectedCircuit==='akina'&&!day),fitting);
  try{const pass=!software&&await cockpit.prepare(renderer,scene,optics);if(car===owner&&!retired)gridPass=pass;}
  catch(error){if(!retired)console.warn('Driver view will link on entry',error.message);}
 }).catch(error=>{if(car===owner)cabinBuild=null;throw error;});
 return cabinBuild;
}
function changeView(){
 cabinPending=null;view=view>=3?exterior:(view+1)%3;cameraInitialized=false;
 cameraUI?.show(view);
}
function toggleCockpit(direct=false){
 if(mode!=='drive'||!hasCockpit)return;
 if(cabinPending){cabinPending=null;cameraUI.show(view);return;}
 if(view>=3&&(!direct||view===4)){changeView();return;}
 selectCockpit(direct?4:cameraUI.options.preferred);
}
async function selectCockpit(id){
 if(!hasCockpit||!['drive','paused'].includes(mode)||retired)return;
 if(!id||id===view){
  cabinPending=null;
  if(!id&&view>=3)changeView();
  cameraUI.show(view);return;
 }
 const request=cabinPending={};
 cameraUI.show(view,true);
 try{
  await prepareCockpit();
  if(retired||cabinPending!==request||!['drive','paused'].includes(mode))return;
  if(view<3)exterior=view;
  view=id;cameraInitialized=false;cameraUI.show(view);
 }catch(error){
  if(cabinPending===request){cameraUI.show(view,false,true);console.warn('Cockpit unavailable',error.message);}
 }
 finally{if(cabinPending===request)cabinPending=null;}
}
let cameraUI=null;
function mountControls(){
 if(hasCockpit&&!cameraUI){
  cameraUI=driverControls(document,store,selectCockpit);
  enableCockpitButton(document.getElementById('viewBtn'),toggleCockpit);
 }
}
mountControls();
function toggleMute(){muted=!muted;audio.mute(muted);if(!muted)invokeAudio();try{store?.setItem('coast-gt-mute',muted?'1':'0')}catch{}}
function setSteering(preset){if(['smooth','balanced','sharp'].includes(preset)){steering=preset;try{store?.setItem('coast-gt-steer',preset)}catch{}}}
const phoneGrid=createPhoneLandscape({window,document,coarse:smaller,driving:()=>mode==='drive',
 onPortrait(){togglePause();phoneGrid.gate(togglePause,true);}});
ui=createHUD({onSelect:actualGPU?chooseEntry:null,onPreview:actualGPU?previewEntry:null,tuned,installed:setup,catalog,carId:car.model,carFallback:!!car.fallback,track,onStart:()=>start(mode==='menu'?'solo':raceMode),onRivals:openRivals,onPractice:openPractice,onMenu:goMenu,onPause:togglePause,onReset:resetActive,onView:changeView,onMute:toggleMute,onSteering:setSteering,onRoadSteering:setRoadSteering,roadSteering,onReducedEffects:setReducedEffects,reducedEffects,steering,onCoach:setCoach,coachMode});
const tour=connectTourBook({catalog,track,storage:store,getSelection:()=>({...selection,carId:car.model}),onSelect:chooseEntry,onMenu:goMenu});
ui.setMode('menu');hardReset();
const softwareHint='软件绘制 · 已简化远景与反射，开启浏览器硬件加速可改善流畅度。';
if(software&&!car.fallback)warnSetup(softwareHint);
function setLaunchLoading(waiting,label){for(const id of ['startBtn','raceAiBtn','practiceBtn']){const e=document.getElementById(id);if(e){e.disabled=waiting;e.setAttribute('aria-busy',String(waiting));}}if(phase)phase.textContent=label;}
if(actualGPU)setLaunchLoading(true,'正在准备高画质环境…');
const hasHudStart=!!document.getElementById('startSequence');
const callout=document.createElement('div');callout.id='legacyStartCallout';callout.setAttribute('aria-hidden','true');callout.style.cssText='pointer-events:none;position:fixed;left:50%;top:28%;transform:translate(-50%,-50%);font:italic 900 clamp(48px,10vw,108px)/1 system-ui;color:#fff3e0;text-shadow:0 5px 24px #141d22b0;z-index:14;display:none';document.body.appendChild(callout);
const validKeys=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight','KeyR','KeyC','KeyV','Escape','KeyM','KeyN','Enter','KeyP']);
if(hasCockpit)validKeys.add('KeyB').add('KeyF');
if(paddles){validKeys.add('KeyQ');validKeys.add('KeyE');}
addEventListener('keydown',e=>{
 if(e.code==='KeyX'&&mode==='menu'&&!studioOpen&&!switching&&!recoveryPanel&&
    !e.repeat&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!['SELECT','INPUT','TEXTAREA'].includes(e.target?.tagName)&&
    !document.querySelector('dialog[open]')){
  e.preventDefault();document.getElementById('garageLink')?.click();return;
 }
 if(studioOpen||switching||recoveryPanel||!validKeys.has(e.code)||e.altKey||e.metaKey||e.ctrlKey)return;
 if(mode!=='drive'&&e.code!=='Escape'&&['SELECT','INPUT','TEXTAREA'].includes(e.target?.tagName))return;
 if((e.code==='Enter'||(e.code==='Space'&&mode!=='drive'))&&e.target instanceof HTMLButtonElement)return;
 e.preventDefault();keys[e.code]=true;if(e.repeat)return;
 if(mode==='drive'&&countdown<=0)paddles?.press(e.code);
 if(e.code==='Enter'&&(mode==='menu'||mode==='finished'))start();
 else if(e.code==='Enter'&&mode==='paused')togglePause();
 else if(e.code==='Escape'||e.code==='KeyP'){
  togglePause();
 }else if(e.code==='KeyR')resetActive();else if(e.code==='KeyC')changeView();else if(e.code==='KeyB')toggleCockpit();else if(e.code==='KeyF')toggleCockpit(true);else if(e.code==='KeyM')toggleMute();
});
addEventListener('keyup',e=>{delete keys[e.code]});
function clear(){for(const k in keys)delete keys[k];if(mode==='drive')togglePause();}
addEventListener('blur',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
function menuButtons(){
 if(switching||studioOpen)return;
 let pad;try{pad=Array.from(navigator.getGamepads?.()||[]).find(x=>x?.connected)}catch{}
 faceButtons=padActions(pad,mode==='drive');
 const pressed=padKey(pad,performance.now());
 if(pressed>=0&&actualGPU){
  const dialog=document.querySelector('dialog[open]');
  if(dialog){
   if(pressed===1)dialog.close();
   else menuPad(pad,pressed,dialog,document.getElementById('applySetup'));
  }else if(pressed===9&&(mode==='drive'||mode==='paused'))togglePause();
  else if(mode==='menu'&&pressed===2)document.getElementById('garageLink')?.click();
  else if(mode==='drive'&&pressed===2&&countdown<=0)resetActive();
  else if(mode==='drive'&&pressed===3)changeView();
  else if(mode==='drive'&&(pressed===11||pressed===10))toggleCockpit(pressed===10);
  else if(mode==='paused'&&pressed===1)togglePause();
  else if(mode==='menu'||mode==='paused'){
   const home=document.getElementById(mode==='menu'?'startBtn':'resumeBtn');
   if(pressed===0&&!document.activeElement?.getClientRects?.().length)home?.click();
   else menuPad(pad,pressed,document.body,home);
  }else if(mode==='finished'){
   if(pressed===1)goMenu();
   else menuPad(pad,pressed,document.getElementById('overlay'),document.getElementById('againBtn'));
  }
 }
 return pad;
}
function input(){
 const t=ui?.touch||mobileInput;
 const pad=menuButtons();
 const p=(idx)=>pad?.buttons[idx]?.value||0;
 paddles?.poll(p,mode==='drive'&&countdown<=0);
 const x=pad?.axes[0]||0;
 const stick=Math.sign(x)*Math.max(0,(Math.abs(x)-.13)/.87);
 const keysTurn=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
 // A thumb on the centre detent is an explicit neutral command, not a release
 // to a drifting gamepad. Only actual keys take the digital steering ramp.
 const digitalSteer=!t.steeringTouch&&(!!keysTurn||(!t.touchDriver&&Math.abs(stick)<=.001));
 const turn=t.steeringTouch?touchSteeringResponse(t.steer,steering):digitalSteer?keysTurn:stick;
 const turnStrength=steering==='smooth'?.77:steering==='sharp'?1.14:1.0;
 return {throttle:Math.max(keys.KeyW||keys.ArrowUp?1:0,+t.throttle||0,p(7),t.nitro&&!t.brake?1:0),brake:Math.max(keys.KeyS||keys.ArrowDown?1:0,+t.brake||0,p(6)),
 steer:T.MathUtils.clamp(turn,-1,1),digitalSteer,roadSteering:roadSteering&&digitalSteer,steeringGain:turnStrength,steeringPreset:steering,handbrake:!!(keys.Space||keys.ShiftLeft||keys.ShiftRight||t.handbrake||(faceButtons&1)),
 boost:!!(keys.KeyN||t.nitro||(faceButtons&2)),gamepad:!!pad};
}
const gate=makeTimingPosts(T,track);scene.add(gate);
const ghost=new T.Group();scene.add(ghost);ghost.name='Best lap ghost';ghost.visible=false;
let ghostCarBuilt=false,ghostBuildQueued=false;
function queueGhost(){
 if(ghostCarBuilt||ghostBuildQueued||!soloRace.best)return;ghostBuildQueued=true;
 const owner=car;
 const run=()=>{if(owner!==car)return;ghostBuildQueued=false;if(mode==='drive'){return;}if(ghostCarBuilt)return;
  const mesh=buildGhostCar(T,car.root);if(mesh)ghost.add(mesh);ghostCarBuilt=true;
 };
 if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:1200});else setTimeout(run,0);
}
function cameraFloor(x,z){
 const road=track.project(x,z);
 const width=road.width??track.width;
 const mix=T.MathUtils.smoothstep(Math.abs(road.lateral),width+.8,width+3.2);
 return (mix===0?road.y:T.MathUtils.lerp(road.y,track.groundY?.(x,z)??road.y,mix))+.46;
}
let entryLens=createEntryLens(camera,vehicle,document.querySelector('.index-menu'));
if(actualGPU)mountStudio({host:window,catalog,onSelect:chooseEntry,
 enter(){
  if(mode!=='menu'||retired||switching||studioOpen)return false;
  clear();modeGeneration++;rivalView?.cancelPending?.();rivalView?.setVisible(false);
  studioOpen=true;audio.pause(true);return true;
 },
  leave(){
   studioOpen=false;last=0;lastSceneTick=0;
   // Consume the held showroom button once. The next A must be a new press.
   try{padKey(Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected),performance.now());}catch{}
  }
});

function lockPaddock(busy){
 switching=busy;
 for(const id of ['setupBtn','tourBtn']){
  const button=document.getElementById(id);
  if(button)button.disabled=busy;
 }
 if(launchReady)setLaunchLoading(busy,busy?'正在装配座驾…':'开始计时赛');
}

// The picker may prepare one deliberately selected car. Hovering or racing
// never preloads the fleet. A cancelled preview owns no live game state.
let preview=null,previewDelay=0;
function previewEntry(target){
 clearTimeout(previewDelay);
 const plan=target&&planSelection(catalog,selection,target);
 if(preview&&preview.href!==plan?.href){
  const outgoing=preview;preview=null;
  outgoing.cancelled=true;
  outgoing.promise.then(p=>p?.dispose([car.root]),()=>{});
 }
 if(!plan?.local||preview||!launchReady||low||navigator.connection?.saveData)return;
 previewDelay=setTimeout(()=>{
  if(mode!=='menu'||retired||switching||studioOpen||!launchReady)return;
  const task=preview={...plan,cancelled:false};
  task.promise=selectedBuild(store,task.next.carId).then(build=>{
   task.build=build;
   return task.cancelled?null:stageEntry(task.next,build,task);
  });
  // Report failure only on explicit confirmation, not while browsing.
  task.promise.catch(()=>{});
 },240);
}

async function stageEntry(next,build,task){
 const t=performance.now();
 const config=driverSettings(new URLSearchParams(selectionHref(catalog,next).split('?')[1]));
 const candidate=await stageDriver(T,providers,makeDriver(config,next.grip==='wheel'),next.carId,build,car);
 try{
  if(task.cancelled||retired||!launchReady)return candidate;
  const root=candidate.car.root;
  root.visible=false;
  scene.add(root);
  rainSystem?.prepareCar(candidate.car);
  // Bind in the same order as the boot path. Keep the live cube and atlas
  // assigned to the active car until the new one is completely prepared.
  reflections?.prepareCar(candidate.car);
  siteLighting?.attachCar?.(root);
  const loaded=performance.now();
  if(!software){
   const {linkVehicle}=await import('../render/cabin-programs.mjs');
   await linkVehicle(renderer,camera,scene,root,optics,()=>task.cancelled||retired||!launchReady);
  }
  candidate.cost={modelMs:Math.round(loaded-t),compileMs:Math.round(performance.now()-loaded)};
  return candidate;
 }catch(error){candidate.dispose([car.root]);throw error;}
}

async function chooseEntry(target,fromGarage=false){
 if(mode!=='menu'||retired||switching||studioOpen)return;
 const {href,next,local}=planSelection(catalog,selection,target);
 if(!local){previewEntry(null);window.location.assign(href);return;}
 if(!launchReady){queuedChoice={next,fromGarage};return;}
 const started=performance.now();
 const warmed=preview?.href===href?preview:null;
 if(warmed)preview=null;
 previewEntry(null);
 clear();modeGeneration++;rivalView?.cancelPending?.();rivalView?.setVisible(false);
 lockPaddock(true);
 let candidate;
 try{
  const build=await selectedBuild(store,next.carId);
  const previousHref=selectionHref(catalog,selection);
  if(!car.fallback&&href===previousHref&&JSON.stringify(build)===JSON.stringify(equipment))return;
  if(warmed){
   candidate=await warmed.promise;
   if(JSON.stringify(build)!==JSON.stringify(warmed.build)){
    candidate?.dispose([car.root]);candidate=null;
   }
  }
  candidate??=await stageEntry(next,build,{});
  if(retired||!launchReady)return;
  const old=pilot;
  exchangeDriver(candidate,next);
  candidate=null;
  old.dispose([car.root]);
  const url=new URL(href,location.href);
  if(requestedHandling===handling)url.searchParams.set('handling',handling);
  history.replaceState(history.state,'',url);
  warnSetup(software?softwareHint:'');
  ui.switchCar(carEntry,setup,selection);
  const paintAt=performance.now();
  step(paintAt,true);
  Object.assign(carSwitch,pilot.cost,{count:carSwitch.count+1,preview:!!warmed,
   paintMs:Math.round(performance.now()-paintAt),elapsedMs:Math.round(performance.now()-started)});
 }catch(error){
  carSwitch.failed++;
  console.warn('Car switch incomplete',error);
  warnSetup('未能装配 '+catalog.car(next.carId).shortLabel+'，当前座驾仍可驾驶。请重试。');
 }finally{
  candidate?.dispose([car.root]);
  lockPaddock(false);
  if(!retired){
   last=0;
   if(fromGarage)document.getElementById('startBtn')?.focus({preventScroll:true});
   tour.refresh();
  }
 }
}

function exchangeDriver(next,choice){
 // Detach every borrower before disposing old geometry. A ghost borrows
 // the body buffers, but owns its own single translucent material.
 cockpit?.dispose();cockpit=cabinPending=cabinBuild=gridPass=null;
 ghost.children[0]?.children[0]?.material?.dispose();
 ghost.clear();ghost.visible=false;ghostCarBuilt=ghostBuildQueued=false;
 entryLens.dispose();
 rivalRun=null;rivalSnapshots.clear();visualRivals.length=0;
 car.root.removeFromParent();
 pilot=next;
 ({car,equipment,setup,tuned,beads,carEntry,vehicle,state,contactShadow,heat,cameraOffsets,
   audio,sectors,soloRace,gridRace,practiceRace}=next);
 selectedCar=car.model;car.root.visible=true;
 reflections?.setCar(car);
 for(const key of Object.keys(selection))delete selection[key];
 Object.assign(selection,choice);
 assists=next.assists;wheelDynamics=next.wheelDynamics;
 paddles?.dispose();paddles=installPaddles(document,assists?.manual);
 for(const code of ['KeyQ','KeyE'])paddles?validKeys.add(code):validKeys.delete(code);
 propOptions.footprint=car.footprint;
 wx.setFootprint?.(car.footprint);night.setFootprint?.(car.footprint);
 rainSystem?.setCar(car);speedFX.setFootprint(car.footprint);
 audio.mute(muted);
 entryLens=createEntryLens(camera,vehicle,document.querySelector('.index-menu'));
 view=exterior=quarterSide=0;hasCockpit=true;validKeys.add('KeyB').add('KeyF');mountControls();cameraUI.show(0);
 frameInput=null;shadowX=Infinity;
 selectRace('solo');hardReset();queueGhost();
}

function renderCamera(dt,state){
 const quarter=mode==='drive'&&!!keys.KeyV;
 if(quarter!==!!quarterSide){
  quarterSide=quarter?(state.lateral<-.5?-1:1):0;
  cameraInitialized=false;
 }
 const cut=!cameraInitialized,blend=(rate)=>-Math.expm1(-dt*rate);
 const feel=gripCamera.step(state,dt,mode==='drive'&&countdown===0&&!reducedEffects,view===2);
 if(camera.userData.roadLift){camera.position.sub(camera.userData.roadLift);camera.userData.roadLift.set(0,0,0);}
 if(view>=3&&!quarter&&cockpit&&mode!=='menu'){
  entryLens.clear();
  if(cut)optics?.resetMotion();
  cockpit.update(state,mode==='drive'?dt:0,cut,reducedEffects,view===4,cameraUI.options.fov);
  cameraInitialized=true;
  return;
 }
 cockpit?.hide();
 if(!cameraInitialized){carYaw=state.yaw;smoothedSpeed=Math.abs(state.speed);pursuitOffset=0;pursuitLag=0;}
 boostView+=((!reducedEffects && mode==='drive' && countdown===0 && state.boostActive ? 1 : 0)-boostView)*blend(5);
 smoothedSpeed+=((Math.abs(state.speed)||0)-smoothedSpeed)*(blend(3.3));
 // In a grip corner two successive camera filters used to trail the nose
 // by almost a quarter of a second. Shorten that delay while still retaining
 // a separate velocity-following camera on a drifting car.
 const gripTurn=mode==='drive'&&!reducedEffects&&!quarter&&view<2?
  T.MathUtils.smoothstep(Math.abs(state.yawRate||0),.065,.58)*
  (1-T.MathUtils.smoothstep(Math.abs(state.driftAngle||0),.07,.22)):0;
 carYaw+=angleDelta(state.yaw,carYaw)*blend(view===2?20:6.8+6*gripTurn);
 v.set(Math.sin(carYaw+feel.yawBias),0,Math.cos(carYaw+feel.yawBias));
 const sideX=-v.z,sideZ=v.x;
 const pursue=chaseDistance(view,smoothedSpeed,boostView)+cameraOffsets[0]+(mesa&&view===0?.50:0);
 const pose=mode==='menu'?track.sample(race.start):null;
 if(pose){
  const side=mesa?4.05:4.96,along=mesa?-6.96:6.5;
  want.set(pose.x-sideX*side+v.x*along,pose.y+(mesa?1.37:1.76),pose.z-sideZ*side+v.z*along);
  target.set(pose.x,pose.y+.76,pose.z);
 }else if(quarter){
  quarterPose(want,target,state,v,mesa?-quarterSide:quarterSide,cameraFloor);
 } else if(view===2){
  const sampleBonnet=mesa&&car.model==='f40'&&hasBonnetView(car,actualGPU);
  const grade=Math.tan(state.roadPitch||0);
  if(sampleBonnet){
   want.set(state.x+v.x*.78,state.y+.99+grade*.78,state.z+v.z*.78);
   target.set(state.x+v.x*22,state.y+.25+grade*22,state.z+v.z*22);
  }else if(!hasBonnetView(car,actualGPU)||!bonnetPose(want,target,car,feel.yawBias,cameraFloor)){
   want.set(state.x+v.x*1.14,state.y+1.08+grade*1.14,state.z+v.z*1.14);
   target.set(state.x+v.x*22,state.y+1.59+grade*22,state.z+v.z*22);
  }
 }else{
  // Keep the car's drift on screen without making tyre transients into camera input.
  // On a 430px-high far chase at Bayin, the old framing placed the
  // bumper at y≈401; everything 3m behind the rear wheel was off-screen.
  // Keep the compact racing / hood cameras, but leave room around this car.
  const desiredOffset=(view===1?.42:0)+(reducedEffects?0:state.steer*.24+T.MathUtils.clamp((state.driftAngle||0)*1.5,-.65,.65));
  const desiredLag=reducedEffects?0:T.MathUtils.clamp(-(state.accel||0)*.019,-.12,.16);
  pursuitOffset+=(desiredOffset-pursuitOffset)*blend(6);
  pursuitLag+=(desiredLag-pursuitLag)*blend(6);
  want.set(state.x-v.x*(pursue+pursuitLag)+sideX*pursuitOffset,state.y+(view===1?(mesa?1.43:1.65):(mesa?2.14:2.42))+smoothedSpeed*.010+cameraOffsets[1]+(reducedEffects?0:(state.suspensionTravel??0)*.19),state.z-v.z*(pursue+pursuitLag)+sideZ*pursuitOffset);
  const lookAhead=8+smoothedSpeed*.20+gripTurn*Math.min(5,smoothedSpeed*.24);
  const preview=roadPreview(state,track.width);
  target.set(state.x+v.x*7,state.y+(view===1?.85:.43),state.z+v.z*7);
  alignPursuit(want,target,state,smoothedSpeed);
  want.y=Math.max(want.y,cameraFloor(want.x,want.z));
  if(preview){
   const curve=roadAhead(track,state,lookAhead);
   target.x+=(curve.x-target.x)*preview;target.y+=(curve.y+(view===1?1.33:.62)-target.y)*preview;target.z+=(curve.z-target.z)*preview;
  }
 }
 if(!cameraInitialized){camera.position.copy(want);look.copy(target);cameraInitialized=true;}
 else {
  // Smooth local orbit and bearing, not forward travel: otherwise speed/8.5
  // metres of accumulated camera lag made the car shrink on the straight.
  if(mode!=='menu'){
   cameraShift.set(state.x-cameraAnchor.x,state.y-cameraAnchor.y,state.z-cameraAnchor.z);
   camera.position.add(cameraShift);look.add(cameraShift);
  }
  camera.position.lerp(want,blend(view===2?24:8.5+3.4*gripTurn));look.lerp(target,blend(8.5+4.2*gripTurn));
 }
 cameraAnchor.set(state.x,state.y,state.z);
 if(mode!=='menu'&&view!==2)camera.position.y=Math.max(camera.position.y,cameraFloor(camera.position.x,camera.position.z));
 // Keep both collision correction and surface heave out of the next orbit
 // sample. The hood and the two interior seats stay on their real mounts.
 want.copy(camera.position);target.copy(look);
 if(!pose&&(quarter||view<2)){
  const guard=camera.userData.pursuitGuard??=createPursuitGuard();
  guard(camera.position,target,state,track,dt,cut);
 }
 camera.lookAt(target);
 if(feel.elevation||feel.roll||feel.pitch){cameraShift.set(0,feel.elevation,0).applyQuaternion(camera.quaternion);camera.position.add(cameraShift);camera.rotateX(feel.pitch);camera.rotateZ(feel.roll);}
 (camera.userData.roadLift??=new T.Vector3()).subVectors(camera.position,want);
 if(cut)optics?.resetMotion();
 if(pose){entryLens.apply(pose,v);return;}
 entryLens.clear();
 const f=quarter?(smaller?58:mesa?43:48):
    drivingFov(view,smoothedSpeed,boostView,smaller,reducedEffects)-(mesa&&!smaller?(view===0?7:4):0);
 if(Math.abs(camera.fov-f)>.008){camera.fov+= (f-camera.fov)*(cut?1:blend(4.5));camera.updateProjectionMatrix();}
}
function metrics(lastInput){
 const rank=raceMode==='rivals'?1+currentStandings.findIndex(e=>e.id==='player'):null;
 const practice=raceMode==='practice'?{name:practiceRace.section.name,id:practiceRace.section.id,start:practiceRace.section.start,end:practiceRace.section.end,remaining:(1-race.state.lapProgress)*(practiceRace.section.end-practiceRace.section.start),contact:race.state.impact,result:race.state.result,peakAngle:race.state.maxSlip,apexSpeed:race.state.apexKmh,apexKmh:race.state.apexKmh,peakSpeed:race.state.peakSpeed}:null;
 return {sector:raceMode==='solo'?sectors.last:null,manual:!!assists?.manual,
 brakeHeat:state.brakeHeat,brakeFade:state.brakeFade,boostRecharge:state.boostRecharge,railContact:state.railContact,
 roadSteering,roadSteerLimit:state.roadSteerLimit,roadOffset:state.lateral,roadYaw:state.roadYaw,
 postHits:state.postHits,gamepad:!!lastInput?.gamepad,nitroHeld:!!lastInput?.boost,
 activeAid:!assists?'':state.absActive?'ABS':state.espActive?'ESP':state.tcsActive?'TCS':'',
 weatherSeed,wetness:state.wetness,precipitation:state.precipitation,cloudCover:state.cloudCover,
 fogBank:state.fogBank,roadFilm:state.roadFilm,puddles:state.puddles,weatherTime:state.weatherTime,
 telemetry:telemetry.snapshot(),weather,skill:skills.snapshot(),roadSegment:state.roadSegment,roadSectionName:state.roadSectionName,roadSurface:state.roadSurface,roadRoughness:state.roadRoughness,altitude:state.y,airborne:state.airborne,gutter:state.gutterSupport,raceMode,rivalPace:raceMode==='rivals'?rivalPace:null,practice,rank,standings:currentStandings,speed:Math.abs(state.speed)*3.6,gear:state.gear,rpm:state.rpm,redline:state.redline,time:race.state.time,
 lapLine:raceMode==='solo'?race.state.lapLine:undefined,
 lapPreviousBest:raceMode==='solo'?race.state.lapPreviousBest:undefined,
 best:race.state.best,splitDelta:raceMode==='solo'?(race.state.splitDelta??null):null,splitTime:raceMode==='solo'?(race.state.splitTime??null):null,lap:1,checkpoint:race.state.next,checkpointTotal:race.marks.length,
 x:state.x,z:state.z,branchId:state.branchId,branchS:state.branchS,routeBlocked:race.state.routeBlocked,missedGate:race.state.missedGate??null,
 s:state.s,yaw:state.yaw,lapProgress:race.state.lapProgress,impact:state.impact,surface:state.surface,onCourse:state.onCourse,roadSurface:state.roadSurface,
 paused:mode==='paused',camera:quarterSide?'侧后跟拍':views[view],muted,steering,drift:state.drift||0,drifting:!!state.drifting,driftAngle:state.driftAngle||0,handbrake:!!lastInput?.handbrake,slip:state.slip||0,wrongWay:race.state.wrongWay,countdown:Math.max(0,countdown),newBest:race.state.newBest,nitro:state.boostReserve??1,nitroLocked:!!state.boostLocked,nitroActive:mode==='drive'&&countdown===0&&!!state.boostActive,boostReserve:state.boostReserve??1,boostActive:mode==='drive'&&countdown===0&&!!state.boostActive,throttle:lastInput?.throttle||0,brake:lastInput?.brake||0,steer:lastInput?.steer||0,impactType:state.impactMaterial,reducedEffects,cornerHint};
}
let renderedOnce=false,frameInput;
let fastWindows=0;
let renderScale=1, frameSamples=0, frameTotal=0, shadowAt=-1,shadowX=Infinity,shadowZ=Infinity,shadowYaw=Infinity,shadowCX=Infinity,shadowCZ=Infinity,drawAt=-1,slowWindows=0,qualityAge=0;
let nativeClamped=false;
function resize(){
 // Measure the displayed canvas. On mobile, URL bars and safe-area changes
 // need not change the layout viewport at the same time as the visible one.
 const w=Math.max(1,canvas.clientWidth||window.innerWidth),h=Math.max(1,canvas.clientHeight||window.innerHeight);
 const requestedRatio=native?nativePixelRatio(w,h,devicePixelRatio)
  :drawingPixelRatio(w,h,devicePixelRatio,renderScale,compact,!!optics);
 const [maxWidth,maxHeight]=profile.maxRaster??[Infinity,Infinity];
 const ratio=Math.min(requestedRatio,maxWidth/w,maxHeight/h);
 nativeClamped=profile.native&&ratio<requestedRatio;
 if(fixed||eco?.adaptive){
  const [targetWidth,targetHeight]=fixed??eco.raster(w,h,devicePixelRatio);
  const fit=Math.min(1,maxWidth/targetWidth,maxHeight/targetHeight);
  const width=Math.max(1,Math.floor(targetWidth*fit)),height=Math.max(1,Math.floor(targetHeight*fit));
  renderer.setDrawingBufferSize(width,height,1);
  renderScale=width/w;
 }else{
  const drawRatio=low?Math.min(ratio,renderScale*Math.sqrt(1280*720/(w*h))):ratio;
  if(actualGPU)renderer.setDrawingBufferSize(w,h,drawRatio);
  else{renderer.setPixelRatio(drawRatio);renderer.setSize(w,h,false);}
 }
 optics?.resize();camera.aspect=w/h;camera.updateProjectionMatrix();entryLens.resize();
}
addEventListener('resize',resize);resize();
const sizeObserver=smaller&&typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
sizeObserver?.observe(canvas);
let lastSceneTick=0;
function step(now,force=false){
 if((studioOpen||switching)&&!force)return;
 // Idle scene ticks use a separate clock; relaunch/resume still resets 'last'
 // so the driver's countdown doesn't inherit any parked/menu elapsed time.
 if(actualGPU&&!force&&!wantsSceneTick(mode,now,lastSceneTick,!renderedOnce)){
  if(mode!=='drive')menuButtons();
  return;
 }
 if(eco&&!force&&mode==='drive'&&!eco.due(now))return;
 lastSceneTick=now;
 const actual=last?Math.max(.001,(now-last)/1000):.016;
 const dt=Math.min(actualGPU&&mode!=='drive'?.5:.15,actual);last=now;clock+=dt;hudT+=dt;
 if(eco&&mode==='drive'&&actual<.50&&eco.observe(actual))resize();
 if(!native&&!eco&&mode==='drive'&&actual<.50){
   frameTotal+=actual;frameSamples++;qualityAge+=dt;
   if(frameSamples>=24){const average=frameTotal/frameSamples;
     slowWindows=average>.028?slowWindows+1:0;
     fastWindows=average<.019?fastWindows+1:0;
     if(slowWindows>=2&&qualityAge>2){
       if(renderScale>detail.floor){renderScale=Math.max(detail.floor,renderScale*.82);resize();}
       slowWindows=0;fastWindows=0;qualityAge=0;
     }else if(fastWindows>=8&&qualityAge>5){
       if(renderScale<.99){renderScale=Math.min(1,renderScale*1.12);resize();}
       fastWindows=0;qualityAge=0;
     }
     frameSamples=0;frameTotal=0;
   }
 }
 const beforeInput=mode,k=input();
 // A Start / A / B edge can resume during the slow pause tick. Never
 // simulate the previous menu interval as the first instant of driving.
 if(mode!==beforeInput)return;
 frameInput=k;
 if(mode==='drive'){
  const prev=countdown;countdown=Math.max(0,countdown-dt);
  if(prev>0&&countdown<=0){audio.cue('go');}
  else if(Math.ceil(prev)>Math.ceil(countdown))audio.cue('countdown');
  if(countdown===0){
   accumulator+=prev>0?Math.max(0,dt-prev):dt;const sub=FIXED_STEP;let i=0;
   while(accumulator>=sub&&i++<19){
    capturePose();
    const priorImpact=state.impact;
    paddles?.consume(k);
    vehicle.update(sub,k);telemetry.tick(state,sub);
    let wreckage=0;props.update(state,sub,()=>{wreckage++;});
    if(raceMode!=='practice'){
     const side=Math.sign(state.lateral)||1;let nearRail=false;
     if(!state.branchId&&Math.abs(state.lateral)>track.width-3.1){const face=track.barrierFaces?.(state.s).find(v=>v.side===side&&v.type==='rail');if(face){const gap=face.inner-Math.abs(state.lateral)-vehicle.halfWidth;nearRail=gap>=0&&gap<.85;}}
     skills.tick(state,sub,{nearRail,wreckage});
     const chain=skills.snapshot();if(chain.serial!==lastSkillSerial){lastSkillSerial=chain.serial;if(chain.last==='bank')audio.cue('skill-bank');else if(chain.last!=='lost')audio.cue('skill');}
    }
    if(state.impact>.072&&state.impact>priorImpact+.035)audio.hit?.({severity:state.impact,side:-Math.sign(state.lateral)*.8,material:state.impactMaterial??'rail'});
    accumulator-=sub;
    // Auto-recovery can teleport to a safe pose. Never sweep the view across the map.
    if(Math.hypot(state.x-previousPose.x,state.z-previousPose.z)>4||Math.abs(state.y-previousPose.y)>1.1){
     tour.invalidate();capturePose();cameraInitialized=false;
    }
    if(raceMode==='rivals'){
     sampleRivals();rivalRun.update(sub,state);
     const hit=settleGrid([vehicle,...rivalRun.rivals.filter(e=>!e.race.state.done).map(e=>e.vehicle)]);
     if(hit?.impulse>1.05)audio.hit?.({severity:Math.min(1,hit.impulse/5.5),side:-hit.side,material:'car'});
    }
    const event=race.update(sub,state);
    if(raceMode==='solo')sectors.tick(state,event,race.state);
    tour.observe(state,race.state,event,sectors.last);
    if(event==='checkpoint')audio.cue('checkpoint');
    if(event==='finish'){skills.bank();rankRacers();tour.finish(metrics(k));audio.cue('finish');mode='finished';ui.setMode('finished',metrics(k));queueGhost();break;}
   }
   if(accumulator>.14)accumulator=0;
  }
 }
 let show=countdown>0?String(Math.ceil(countdown)):'';
 if(!show&&mode==='drive'&&race.state.time<.60)show='GO';
 callout.textContent=show;callout.style.display=!hasHudStart&&mode==='drive'&&show?'':'none';
 interpolatePose();
 car.update({...visiblePose,boostActive:mode==='drive'&&countdown===0&&!!state.boostActive,throttle:k.throttle,braking:k.brake},dt);
 car.root.visible=view!==2||hasBonnetView(car,actualGPU)||mode==='menu'||(mode==='drive'&&!!keys.KeyV);
 if(mode==='drive'&&countdown===0)heat.update(visiblePose,dt);
 speedFX.update(visiblePose,dt,!reducedEffects&&mode==='drive'&&countdown===0);
 if(raceMode==='rivals')paintRivals(dt);
 const gt=raceMode==='solo'?race.ghost(Math.max(0,race.state.time+(mode==='drive'&&countdown===0?Math.min(accumulator,FIXED_STEP)-FIXED_STEP:0))):null;
 ghost.visible=ghostCarBuilt&&!!gt&&mode==='drive'&&countdown===0&&Math.hypot(gt.x-state.x,gt.z-state.z)>2.7;
 if(ghost.visible){ghost.position.set(gt.x,gt.y,gt.z);ghost.rotation.y=gt.yaw;}
 const mark=race.marks[race.state.next]??0;
 gate.setTarget(mark,mode==='drive'&&countdown===0,state.s);
 renderCamera(dt,visiblePose);
 terrain?.update?.(clock,camera,visiblePose,reducedEffects);
 routeFeature?.update?.(clock,camera,reducedEffects);
 if(frontLight){
  frontLight.update(visiblePose,reducedEffects);
  beads?.(visiblePose.speed,reducedEffects?0:visiblePose.weatherTime,visiblePose.bodyWater);
 }
 if(mesa&&!dynamic)beads?.(visiblePose.speed,reducedEffects?0:clock);
 if(regionalStorm){
  terrain.air.update(reducedEffects?0:clock);
  beads?.(visiblePose.speed,reducedEffects?0:clock);
 }
 rainSystem?.update(camera,visiblePose,dt,reducedEffects,mode==='drive'&&countdown===0);
 wx.update(camera,visiblePose,dt,optics?.volumeLights);
 night.update(visiblePose,camera,k.brake,optics?.volumeLights);
 practicals?.(camera);
 // The sun's shadow matrix is updated by Three when its depth pass runs. Never
 // leave a fast car's silhouette several metres behind it (the old 150ms timer).
 // Parked and paused poses still reuse their shadow map instead of paying a pass.
 if(terrain?.sun&&renderer.shadowMap.enabled){
  const moved=(visiblePose.x-shadowX)**2+(visiblePose.z-shadowZ)**2;
  const camShift=(camera.position.x-shadowCX)**2+(camera.position.z-shadowCZ)**2;
  const changed=moved>.055**2||camShift>.36**2||Math.abs(visiblePose.yaw-shadowYaw)>.012;
  if(changed&&(moved>.11**2||clock-shadowAt>=(profile.targetHz===30 ? .061 : .030))){terrain.sun.shadow.needsUpdate=true;shadowAt=clock;
   shadowX=visiblePose.x;shadowZ=visiblePose.z;shadowYaw=visiblePose.yaw;shadowCX=camera.position.x;shadowCZ=camera.position.z;}
 }
 audio.setView?.(quarterSide?'quarter':view>=3?'cockpit':view===2?'hood':view===1?'low':'chase');
 audio.update(mode==='drive'?state:{rpm:900,speed:0,gear:0,throttle:0,slip:0,impact:0,surface:'asphalt'},dt,rainSystem?.pickup,mode==='drive'&&raceMode==='rivals'?rivalRun?.rivals:null);
 if(hudT>.035){hudT=0;rankRacers();
  cornerHint=cornerCoach.update({s:state.s,yaw:state.yaw,branchId:state.branchId,branchS:state.branchS,wetness:state.wetness,speed:Math.abs(state.speed),brake:k.brake,
   limits:vehicle.coachLimits,brakeFade:state.brakeFade,
   direction:state.speed<0||race.state.wrongWay?-1:1,
   section:raceMode==='practice'?practiceRace.section:null,
   brakingOnly:coachMode==='auto'&&raceMode!=='practice',
   active:mode==='drive'&&countdown===0&&(state.onCourse??state.surface==='asphalt')&&
    coachMode!=='off'&&(coachMode!=='practice'||raceMode==='practice')});
  ui.update(metrics(k));
  if(mode==='drive'&&view>=3&&!quarterSide)cockpit?.syncInstruments?.(state);
 }
 if(worldPaintAllowed&&(actualGPU||mode==='drive'||clock-drawAt>(mode==='menu'?.23:.32))){const firstAt=renderedOnce?0:performance.now();
   // Direct rendering must prime and clear in the same frame. A late
   // download can skip the pass, but must never interrupt a moving car.
   if(gridPass){
    const paint=gridPass;gridPass=null;
    if(mode==='drive'&&countdown>.75&&view<3){
     try{paint();}catch(error){console.warn('Cabin preview skipped',error.message);}
    }
   }
   // All physics and visible transforms have settled. Each camera and
   // shadow pass still has its own frustum, but they share this world pose.
   const shareWorld=actualGPU&&scene.matrixWorldAutoUpdate===true;
   if(shareWorld){scene.updateMatrixWorld();scene.matrixWorldAutoUpdate=false;}
   try{
   reflections?.update(visiblePose,renderScale);
   if(!software&&camera.userData.cockpit&&mode==='drive')cockpit.rearView(renderer,scene,dt);
   if(software)software.render(camera);
   else if(optics)optics.render(scene,camera,!!photographicLight,visiblePose,dt,mode==='drive'&&!reducedEffects&&countdown===0,car,track);
   else renderer.render(scene,camera);
   drawAt=clock;
   }finally{if(shareWorld)scene.matrixWorldAutoUpdate=true;}
   if(!renderedOnce){renderedOnce=true;loadingMark.firstGpuMs=Math.round(performance.now()-firstAt);loadingMark.firstFrame=elapsed();queueGhost();canvas.classList.toggle('is-live',true);document.getElementById('startup-poster')?.remove?.();}}
}
const frame=now=>step(now);if(!actualGPU)renderer.setAnimationLoop(frame);
loadingMark.ready=elapsed();
// Image and HDR setup is strictly after startup and never interrupts countdown.
const hdrApplied=captureTask.then(capture=>new Promise(resolve=>{
 if(!capture){resolve();return;}
 function applyWhenIdle(){
  // A late environment changes every PBR shader. Never first-install it while the driving loop is active.
  if(mode==='drive'){setTimeout(applyWhenIdle,1000);return;}
  if(selectedCircuit==='ginestre'){photographicLight=capture;applyCoastalLight(T,renderer,scene,terrain,capture);if(low&&terrain.sun?.shadow)terrain.sun.shadow.mapSize.set(768,768);wx.refresh();heightAir.refresh();}
  else{scene.environment=capture.probe;scene.environmentIntensity=selectedCircuit==='city'?.35:.7;}
  loadingMark.hdr=elapsed();drawAt=-1;
  // Prepare environment-enabled material programs during the menu rather than on the first driven frame.
  renderer.initTexture?.(capture.probe);renderer.initTexture?.(capture.plate);
  resolve();
 }
 if(typeof requestIdleCallback==='function')requestIdleCallback(applyWhenIdle,{timeout:2500});else setTimeout(applyWhenIdle,0);
})).catch(e=>console.warn('Using lightweight sky fallback',e));
// Do not start a race while its real scene, final shader/material flags and initial
// GPU uploads are still arriving. The interactive menu remains visible while loading.
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();phoneGrid.leave();
 gridPass=null;cabinPending=null;if(view>=3)view=exterior;clear();});
if(actualGPU){
 const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 const conformDone=async()=>{while(track.vergeConforming)await new Promise(r=>setTimeout(r,40));};
 const marks={};const waitFor=(name,job)=>Promise.resolve(job).finally(()=>{marks[name]=elapsed();});
 const jobs={terrain:terrain.scansReady,paving:regionalArt,skyWeather:weatherReady,road:track.scansReady,furniture:track.furnitureReady,roadside:track.harunaRoadReady,effects:speedFX.ready,car:car.visualsReady,sky:skyExposure??hdrApplied,verge:conformDone()};
 const assets=Promise.allSettled(Object.entries(jobs).map(([name,job])=>waitFor(name,job))).then(()=>{loadingMark.assets=elapsed();loadingMark.stages={...marks};});
 const gate=createLaunchFrame({assets,nextPaint,
  prepare(){setLaunchLoading(true,'正在预热光照…');wx.refresh();heightAir.refresh();night.refresh();
   terrain.illuminate?.();frontLight?.prepare();
   if(terrain.reflections&&!compact&&!low){
    reflections??=terrain.reflections(renderer,car);reflections.reset();
    if(regionalStorm||dynamic)optics?.setWetSky(reflections.localSky);
   }
   worldPaintAllowed=false;last=0;step(performance.now(),true);},
  async compile(){
   if(software){installWorldSolids(T,track,terrain);return;}
   if(optics&&night.rainProjectors&&!low){
    const {mountHarunaRainAir}=await import('../render/haruna-rain-air.mjs');
    optics.rainAir(mountHarunaRainAir,night.rainProjectors);
   }
   if(sunlight){
    const {bakeSkyVisibility}=await sunlight;
    siteLighting??=bakeSkyVisibility(T,renderer,scene,terrain,track,baseSky);
    siteLighting?.capture();
    if(weather==='fog'&&optics){
     const {mountAirlight}=await import('../render/airlight.mjs');
     optics.airlight(mountAirlight,siteLighting,heightAir,night.fogProjectors);
    }
    if(selectedCircuit==='akina'||selectedCircuit==='city'){
     const {installPracticals}=await import('../render/practical-light.mjs');
     practicals??=installPracticals(T,scene,terrain,track,night,weather,{day});
     practicals(camera);
     if(practicals.sources&&optics){
      const {mountLanternAir}=await import('../render/lantern-air.mjs');
      optics.lanternAir(mountLanternAir,practicals.sources);
     }
    }
   }
   const contactStart=performance.now();
   installWorldSolids(T,track,terrain);
   loadingMark.solidMs=performance.now()-contactStart;
   const programs=optics?optics.compile(scene,camera):renderer.compileAsync(scene,camera);
   uploadEntryTextures(renderer,track);
   await programs;
   prepareEntryPrograms(renderer,track);
   loadingMark.shaders=elapsed();
  },
  paint(){worldPaintAllowed=true;drawAt=-1;last=0;paintEntryFrame(T,renderer,scene,track,()=>step(performance.now(),true));},
  commit(){launchReady=true;loadingMark.warm=elapsed();last=0;renderer.setAnimationLoop(frame);setLaunchLoading(false,'开始计时赛');
   if(queuedChoice){const {next,fromGarage}=queuedChoice;queuedChoice=null;void chooseEntry(next,fromGarage);}
   if(recoveryPanel){recoveryPanel.remove();recoveryPanel=null;const hud=document.getElementById('hud');if(hud)hud.inert=false;document.getElementById(mode==='paused'?'resumeBtn':'startBtn')?.focus();}},
  onError(error){console.error('Scene warm-up failed:',error);showRecovery('赛道画面没有准备好','可重新载入当前组合；计时和个人纪录没有改变。');}});
 canvas.addEventListener('webglcontextlost',()=>{gate.lose();launchReady=worldPaintAllowed=false;renderer.setAnimationLoop(null);
  setLaunchLoading(true,'等待图形设备…');showRecovery('图形设备暂时中断','已暂停驾驶。画面恢复后可手动继续；若长时间未恢复，可重新载入或查看车库。');});
 canvas.addEventListener('webglcontextrestored',()=>{if(terrain.sun)terrain.sun.shadow.needsUpdate=true;terrain.refreshSky?.(renderer);gate.restore();});
 gate.warm();
}
window.__coastReady=true;
const tyreSnapshot=()=>({
  frontSlipAngle:state.frontSlipAngle,rearSlipAngle:state.rearSlipAngle,
  frontLateralReserve:state.frontLateralReserve,rearLateralReserve:state.rearLateralReserve,
  frontLoad:state.frontLoad,frontDriveShare:state.frontDriveShare,normalLoad:state.normalLoad
});
// Read-only QA state snapshot; no controls or privileged routes are exposed.
window.__coastState=()=>({mode,countdown,handling,quality,layout:track.layout,
 lighting:profile.lighting,limited:!!(profile.limited||nativeClamped),probeSize:reflections?.size??null,sunSize:terrain.sun?.shadow.mapSize.x,
 gpuMemory:{...renderer.info?.memory,programs:renderer.info?.programs?.length??null},
 timeOfDay:selectedCircuit==='akina'?(day?'day':'night'):null,
 weatherLight:frontLight?.inspect(),waterPickup:rainSystem?.pickup??null,cockpit:cockpit?.snapshot()??null,cameraNear:camera.near,roadPitch:visiblePose.roadPitch,
 cameraPitch:Math.asin(T.MathUtils.clamp(-camera.matrixWorld.elements[9],-1,1)),
 grip:selection.grip??'classic',wheels:state.wheels?.map(w=>({...w})),
 assists:assists??null,absActive:!!state.absActive,tcsActive:!!state.tcsActive,espActive:!!state.espActive,manualTransmission:!!state.manualTransmission,
 lastPostHit:state.lastPostHit,solidHits:state.solidHits,lastSolidHit:state.lastSolidHit,impactMaterial:state.impactMaterial,
 environmentContacts:track.worldSolids?.counts,workshop:equipment?{tuned,engine:setup.donorId,power:setup.peakHp,drive:setup.layout,mass:setup.mass,
   aero:equipment.aero,rims:equipment.rims,tires:equipment.tires,paint:Object.keys(equipment.paint),layers:equipment.decals.length}:null,
 engineAudioDonor:audio.engineDonorId,engineAudioStatus:audio.engineStatus,shifting:state.shifting,shiftDirection:state.shiftDirection,
 tour:tour.snapshot(),recordKey:pilot.recordKey,lapRecordKey:soloRace.state.viaSuffix?pilot.recordKey+soloRace.state.viaSuffix:pilot.recordKey,carSwitch:{...carSwitch,switching,studioOpen},
 targetHz:profile.targetHz??null,software:!!profile.software,msaa:profile.samples,resolution:native?'fixed':'adaptive',scene:mesa?'mesa':'regional',launchReady:launchReady&&!studioOpen&&!switching,longitudinalAccel:state.longitudinalAccel,lateralAccel:state.lateralAccel,landingImpact:state.landingImpact,...metrics(frameInput),carModel:car.model,requestedCarModel:selectedCar,carFallback:!!car.fallback,circuitId:selectedCircuit,tyres:tyreSnapshot(),rivals:raceMode==='rivals'?(rivalRun?.rivals??[]).map(e=>({id:e.id,model:e.state.model,branchId:e.state.branchId??null,branchS:e.state.branchS??0,roadSurface:e.state.roadSurface,routeBlocked:!!e.race.state.routeBlocked,wetness:e.state.wetness,s:e.state.s,speed:e.state.speed*3.6,next:e.race.state.next,done:e.race.state.done,time:e.race.state.time,x:e.state.x,z:e.state.z})):[],loading:{...loadingMark},position:[state.x,state.y,state.z],visualPosition:[visiblePose.x,visiblePose.y,visiblePose.z],cameraPosition:camera.position.toArray(),cameraFov:camera.fov,trackLength:track.length,renderScale,shadows:renderer.shadowMap.enabled,photographicSky:!!photographicLight||!!terrain.sky?.userData.photographicSky,contactOcclusion:!!contactShadow.parent,depthOptics:!!optics?.active,drawingBuffer:[canvas.width,canvas.height],drawCalls:(optics?.stats??renderer.info.render).calls,triangles:(optics?.stats??renderer.info.render).triangles??null,pixelRatio:renderer.getPixelRatio?.()??null});

if(actualGPU)onWorldExit(window,()=>mode==='drive'||mode==='paused',()=>{
 previewEntry(null);renderer.setAnimationLoop(null);
 sizeObserver?.disconnect();entryLens.dispose();gridPass=null;retired=true;cockpit?.dispose();
 window.removeEventListener('resize',resize);
 audio.dispose();props.dispose();pilot.disposeRig();
 software?.dispose();siteLighting?.dispose();reflections?.dispose?.();optics?.dispose();rainSystem?.dispose();frontLight?.dispose();terrain.disposeSky?.();
 releaseWorld(scene,renderer);
});
