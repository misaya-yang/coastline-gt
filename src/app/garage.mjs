import {fittedSpecs,savedSetup} from '../presentation/workshop-specs.mjs';
import {onWorldExit,releaseWorld} from '../render/lifetime.mjs';
import {softwareRenderer} from '../render/targets.mjs';
import {bindGaragePad} from '../presentation/menu-pad.mjs';
import {createStudioCamera} from '../presentation/studio-camera.mjs';
import {createShowroomCache,retireShowroomCar,requireShowroomCar} from '../../assets/lighting/garage-cache.mjs';
import {CAR_CHARACTER, ROUTE_DETAIL} from '../catalog/tour-profile.mjs';
import * as T from 'three';
import {readSelection,selectionHref,fillOptions,routeLayout} from './selection.mjs';
import {connectStudio} from './garage-bridge.mjs';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../catalog/game-catalog.mjs';
import {createShowroomStudio} from '../../assets/lighting/studio/showroom.mjs';
import {VEHICLE_DYNAMICS} from '../driving/physics.mjs';
import {grandRoute} from '../../assets/track/grand-routes.mjs';
import {routeArt,formatDistance} from '../presentation/tour-graphics.mjs';

import {readStorage,stockBuild} from '../workshop/build.mjs';
import {createRig,restoreShowroomBuild} from '../workshop/rig.mjs';

const canvas=document.querySelector('#garage-view');
const status=document.querySelector('#garage-status');
const picker=document.querySelector('#garage-car');
const spin=document.querySelector('#garage-spin');
const doc=document;
const studioReady=doc.defaultView&&connectStudio(doc.defaultView);
const cars=catalog.cars,tracks=catalog.circuits;
const stage=doc.getElementById('garage-stage'),lineup=doc.getElementById('garage-lineup');
const routePicker=doc.querySelector('#garage-circuit'),buttons=[...doc.querySelectorAll('[data-view]')];
const layoutPicker=doc.querySelector('#garage-layout'),layoutGroup=doc.querySelector('#garage-layout-group');
const badge=doc.querySelector('#studio-badge'),camLabel=doc.querySelector('#cam-readout');
const offline=doc.querySelector('#offline-view'),offlineImage=doc.querySelector('#offline-image'),empty=doc.querySelector('#no-preview');
const initial=readSelection(catalog,location.search),selection={...initial};
let active=null,offlineMode=false,view='front',generation=0,controller=null,deviceLost=false,presented=false;
const workshopButton=doc.getElementById('garage-workshop'),host=doc.getElementById('workshop');
const parked=new WeakMap();
let editor,noticeTimer,restoring;
function warnWorkshop(e,fallback=false){
 const notice=doc.getElementById('workshop-notice');
 notice.textContent=fallback?'改件未能载入，暂用原厂车。已保留原方案，重新选择车辆可重试。':
  e?.message?.startsWith('当前浏览器')?e.message:'未能装配改件，请检查资源载入后重试。';
 notice.hidden=false;clearTimeout(noticeTimer);
 noticeTimer=setTimeout(()=>{notice.hidden=true;},4600);
 console.warn('Workshop',e);
}
const powerMass=spec=>Math.round(1000*spec.kw/spec.kg);
function cardDrive(car,info){
 const card=carCards[cars.indexOf(car)],stats=info??statsFor(car);
 card.querySelector('.car-card-drive').textContent=stats.layout;
 card.querySelector('.car-card-ratio').textContent=powerMass(stats)+' kW/t';
 card.setAttribute('aria-label',car.label+'，'+stats.layout+'，'+powerMass(stats)+' kW/t'+(info?'，已调校':''));
}
function showPerformance(stats,fitted=false){
 doc.getElementById('garage-power-source').textContent=fitted?'曲线峰值':'原厂功率';
 doc.getElementById('garage-power').textContent=stats.kw;
 doc.getElementById('garage-weight').textContent=stats.kg;
 doc.getElementById('garage-redline').textContent=stats.red;
 doc.getElementById('garage-ratio').textContent=powerMass(stats);
}
function specs(perf){
 const info=fittedSpecs(selection.carId,perf);
 cardDrive(catalog.car(selection.carId),info);
 workshopButton.querySelector('span').textContent=info?'改装工坊 · 已调校':'改装工坊';
 if(!info)return;
 showPerformance(info,true);
 doc.getElementById('garageDriveProfile').textContent=info.engine+' / '+info.layout+' · 改装';
 // A conversion can change both driven axles and the engine. Do not keep
 // the factory tip (e.g. managing rear traction on an AWD conversion).
 const tire={street:'公路胎',rally:'拉力胎',drift:'漂移胎',track:'赛道胎',stock:'原厂胎'}[perf.tires];
 const tip=perf.tires==='track'?'湿地抓地力较低，雨中提前制动':
  perf.tires==='rally'?'砂石抓地更强，柏油弯前留出余量':
  perf.tires==='drift'?'侧滑更容易，车尾滑开后及时反打':
  info.layout==='AWD'?'四轮分担驱动力，过弯心后渐加油门':'后轮承担驱动力，出弯随回正补油';
 doc.getElementById('garageCharacter').textContent=tire+' · '+tip;
}
function exposeEditor(open){
 doc.body.classList.toggle('workshop-open',open);
 host.hidden=!open;
 for(const el of doc.querySelectorAll('.garage-header,.model-info,.drive-settings,.studio-controls,.lineup,.garage-footer'))el.inert=open;
}
workshopButton.addEventListener('click',async()=>{
 if(editor||!active||offlineMode||deviceLost)return;
 const id=selection.carId,root=active;
 workshopButton.disabled=true;
 try{
  const {openSession}=await import('../workshop/session.mjs');
  if(active!==root||deviceLost)return;
  const entry=parked.get(root);
  const palette=await entry.rig.factoryPalette();
  if(active!==root||deviceLost)return;
  const factoryPaint=zone=>palette[['body','hood','mirrors'].includes(zone)?'shell':zone]??null;
  exposeEditor(true);
  editor=openSession({host,carId:id,factoryPaint,mountedBuild:entry.build,mount:entry.rig.update,onError:warnWorkshop,
   camera:which=>controller.frame(which),
   onExit(build,perf){
    editor=null;exposeEditor(false);
    entry.build=build;entry.performance=perf;
    label();specs(perf);
    controller.resize();controller.frame('front');
    workshopButton.focus({preventScroll:true});
   }});
  controller.resize();controller.frame('front');
 }catch(e){exposeEditor(false);warnWorkshop(e);}
 finally{if(root===active)workshopButton.disabled=false;}
});
const fmt=n=>String(n).padStart(2,'0');
const statsFor=car=>VEHICLE_DYNAMICS[car.physicsModel];

function createCarCard(car){
 const card=doc.createElement('button');
 card.type='button';card.className='car-card';
 if(car.preview){
   const image=doc.createElement('img');
   image.src=car.preview.front;image.alt='';image.decoding='async';image.loading='lazy';
   card.appendChild(image);
 }
 const caption=doc.createElement('span');
 caption.className='car-card-caption';
 const name=doc.createElement('span');
 // Keep just the model in the selector. The full identity stays in the
 // heading, native picker and accessible label, even on a narrow phone.
 name.className='car-card-name';
 name.textContent=car.id==='svj'?car.shortLabel.split(' · ').at(-1):car.shortLabel.split(/ · | \(/)[0];
 card.title=car.label;
 const drive=doc.createElement('span');
 drive.className='car-card-drive';drive.textContent=statsFor(car).layout;
 const ratio=doc.createElement('span');
 ratio.className='car-card-ratio';ratio.textContent=powerMass(statsFor(car))+' kW/t';
 caption.appendChild(name);caption.appendChild(drive);caption.appendChild(ratio);
 card.appendChild(caption);
 card.setAttribute('aria-label',car.label+'，'+drive.textContent);
 card.addEventListener('click',()=>selectCar(car.id));
 lineup.appendChild(card);
 return card;
}
const carCards=cars.map(createCarCard);

function label(){
 const car=catalog.car(selection.carId);
 const index=cars.indexOf(car),stats=statsFor(car);
 doc.title='Coastline GT · '+car.shortLabel+' · 车库';
 const title=doc.querySelector('#garage-title');
 title.textContent=car.shortLabel;
 title.dataset.long=String(car.shortLabel.length>9);
 doc.querySelector('#garage-label').textContent=car.label;
 const info=CAR_CHARACTER[car.id];
 const drivetrain=doc.querySelector('#garageDriveProfile'),character=doc.querySelector('#garageCharacter');
 if(drivetrain)drivetrain.textContent=info?info.engine+' / '+info.layout:'';
 if(character)character.textContent=info?.character??'';
 doc.querySelector('#garage-index').textContent='CAR '+fmt(index+1)+' / '+fmt(cars.length);
 showPerformance(stats);
 carCards.forEach((card,i)=>card.setAttribute('aria-pressed',String(i===index)));
}
function updateDriveLinks(){
 for(const id of ['garage-drive','garage-back','garage-home'])doc.getElementById(id).href=selectionHref(catalog,selection);
}
function updateRoute(){
 const {circuitId,scene}=selection;
 const alternate=routeLayout(circuitId,'grand',scene)?grandRoute(circuitId):null;
 selection.layout=routeLayout(circuitId,selection.layout,scene);
 layoutGroup.hidden=!alternate;
 let branchesOn='';
 if(alternate)fillOptions(doc,layoutPicker,[{id:'classic',label:'经典线'},{id:'grand',label:'长线'}],
   entry=>{
     const art=routeArt(circuitId,entry.id),count=art.branches.filter(b=>!b.deadEnd).length;
     if(count)branchesOn=entry.label+'有 '+count+' 条捷径';
     return entry.label+' '+formatDistance(art.length);
   },selection.layout??'classic');
 const art=routeArt(circuitId,selection.layout),detail=ROUTE_DETAIL[circuitId];
 const routeName=selection.layout==='grand'?alternate.localName:null;
 const forks=art.branches.filter(b=>!b.deadEnd),spurs=art.branches.filter(b=>b.deadEnd);
 // Landscape phones hide the long caption. Leave the version and distance
 // untruncated in the native picker, with the route choice on its own label.
 const heading=routePicker.labels?.[0];
 if(heading){
   const turn=forks.length===1?(forks[0].side>0?'左岔':'右岔')+' '+forks[0].gain:branchesOn;
   heading.textContent='试驾赛道'+(turn?' · '+turn:'');
 }
 const captions=art.branches.length?[
  routeName??'主路 '+formatDistance(art.length),forks.length+' 条捷径',art.gravelFork?'柏油 / 砂石':forks[0]?.material??detail.surface]:
  [alternate?routeName:formatDistance(art.length),detail.surface,detail.difficulty].filter(Boolean);
 if(circuitId==='akina')captions.push(selection.time==='day'?'白天':'夜间');
 doc.getElementById('garage-route-forks').setAttribute('d',forks.map(b=>b.trace).join(''));
 doc.getElementById('garage-route-spurs').setAttribute('d',spurs.map(b=>b.trace).join(''));
 doc.getElementById('garage-route-info').textContent=captions.join(' · ');
 doc.getElementById('garage-route-path').setAttribute('d',art.mini);
 const start=doc.getElementById('garage-route-start');
 start.setAttribute('cx',art.start[0]);
 start.setAttribute('cy',art.start[1]);
 doc.getElementById('garage-route-art').removeAttribute('hidden');
 updateDriveLinks();
}
fillOptions(doc,picker,cars,e=>e.label,selection.carId);
function fillRoutes(){
 // The surface and time of day already have their own route caption.
 fillOptions(doc,routePicker,tracks,e=>e.id==='desert'&&selection.scene==='mesa'?'赤岩峡谷':e.localName.split(' · ')[0],selection.circuitId);
}
fillRoutes();
label();
updateRoute();
function remember(){
 // On extensionless hosts keep the incoming /garage bookmark. Local static
 // builds still use /garage.html. Neither form should add a history step.
 try{
  const next=selectionHref(catalog,selection,'garage');
  history.replaceState(history.state,'',location.pathname?.endsWith('/garage')?next.slice(next.indexOf('?')):next);
 }catch{}
}
function noteCamera(){
 const names={front:'前 45°',side:'左侧',sideRight:'右侧',rim:'轮圈',hood:'车头',rear:'后 45°',orbit:'自由视角'};
 camLabel.textContent=names[view]||names.orbit;
 camLabel.setAttribute('data-orbit',String(view==='orbit'));
 for(const b of buttons)b.setAttribute('aria-pressed',String(view===b.dataset.view));
}
function loadStill(item,face,serial,offlineOnly){
 const url=item.preview?.[face];
 empty.hidden=true;
 // Keep the previous, already decoded angle until its replacement is ready.
 // Never carry the previous model's plate across a change of vehicle.
 if(offlineImage.dataset.car!==item.id)offlineImage.hidden=true;
 if(!url){empty.hidden=!offlineOnly;return;}
 const img=new Image();
 img.onload=()=>{
   if(serial!==generation)return;
   offlineImage.dataset.car=item.id;
   offlineImage.src=url;offlineImage.alt=item.shortLabel+(face==='rear'?' · 车尾':' · 车头')+'预览';
   offlineImage.hidden=false;
 };
 img.onerror=()=>{if(serial===generation){offlineImage.hidden=true;empty.hidden=!offlineOnly;}};
 img.src=url;
}
function plate(){
 const item=catalog.car(selection.carId);
 const face=view==='rear'?'rear':'front';
 view=face;noteCamera();
 for(const b of buttons)b.disabled=b.dataset.view==='side'||!item.preview?.[face];
 badge.textContent='离线预览';doc.querySelector('#gesture-note').textContent='离线展示仅提供已存档角度';
 loadStill(item,face,++generation,true);
}
function fallback(message){
 workshopButton.disabled=true;
 if(editor){restoring=editor.dispose();editor=null;exposeEditor(false);}
 offlineMode=true;controller?.setCar(null);controller?.pauseSpin();spin.disabled=true;canvas.hidden=true;offline.hidden=false;
 stage.dataset.model='';
 status.textContent=message;doc.querySelector('#garage-retry').hidden=!controller||deviceLost;plate();
 studioReady?.();
}
async function showCar(){
 workshopButton.disabled=true;
 const serial=++generation,obj=catalog.car(selection.carId);
 if(!controller||deviceLost){if(offlineMode)plate();return;}
 clearTimeout(noticeTimer);doc.getElementById('workshop-notice').hidden=true;
 offlineMode=false;offline.hidden=true;canvas.hidden=false;spin.disabled=true;
 doc.querySelector('#garage-retry').hidden=true;
 buttons.forEach(b=>b.disabled=true);
 const shot=['side','sideRight','rear'].includes(view)?view:'front';
 if(active)active.visible=false;active=null;controller.setCar(null);
 stage.dataset.model='';
 badge.textContent='加载 3D';doc.querySelector('#gesture-note').textContent='拖动旋转 · 双指或滚轮缩放';
 status.textContent='正在加载 '+obj.shortLabel+'…';controller.pauseSpin();
 const stillTimer=setTimeout(()=>{
   if(presented||serial!==generation||!obj.preview)return;
   offline.hidden=false;
   loadStill(obj,shot==='rear'?'rear':'front',serial,false);
 },160);
 try{
   const priorEdit=restoring;
   if(priorEdit){await priorEdit;if(restoring===priorEdit)restoring=null;}
   if(serial!==generation||deviceLost)return;
   const root=await controller.get(obj);
   // Other promises may finish later; only the latest selection becomes visible.
   if(serial!==generation||deviceLost)return;
   const entry=parked.get(root),priorBuild=entry.build;
   const error=await restoreShowroomBuild(entry,readStorage());
   if(serial!==generation||deviceLost)return;
   if(error)warnWorkshop(error,true);
   if(!root.userData.showroomBounds||priorBuild!==entry.build){
    const bounds=new T.Box3().setFromObject(root,true);
    if(!bounds.isEmpty())root.userData.showroomBounds=bounds;
   }
   active=root;root.visible=true;controller.setCar(root);controller.resize();controller.frame(shot,true);
   const current=()=>serial===generation&&!deviceLost&&!offlineMode;
   if(!await controller.present(root,current)||!current())return;
   presented=true;
   status.textContent='';
   offline.hidden=true;
   badge.textContent='实时 3D';
   spin.disabled=false;
   buttons.forEach(b=>b.disabled=false);
   stage.dataset.model=obj.id;
   specs(entry.performance);workshopButton.disabled=false;
   studioReady?.();
 }catch(error){
   if(serial!==generation)return;
   console.warn('Vehicle preview failed:',obj.id,error.message);
   fallback('此车型的 3D 模型未载入。');
 }finally{clearTimeout(stillTimer);}
}
function selectCar(id){
 if(selection.carId===id)return;
 selection.carId=id;
 picker.value=id;
 label();
 updateDriveLinks();
 remember();
 showCar();
 revealActiveCard();
}
function revealActiveCard(){
 if(lineup.scrollWidth<=lineup.clientWidth||!lineup.getBoundingClientRect)return;
 const activeCard=carCards[cars.findIndex(car=>car.id===selection.carId)];
 const card=activeCard.getBoundingClientRect(),list=lineup.getBoundingClientRect();
 if(card.left<list.left)lineup.scrollLeft+=card.left-list.left;
 else if(card.right>list.right)lineup.scrollLeft+=card.right-list.right;
}
doc.querySelector('#garage-retry').addEventListener('click',()=>showCar());
picker.addEventListener('change',()=>selectCar(picker.value));
lineup.addEventListener('keydown',e=>{
 const current=carCards.indexOf(e.target);
 if(current===-1)return;
 const next={ArrowLeft:(current+cars.length-1)%cars.length,ArrowRight:(current+1)%cars.length,Home:0,End:cars.length-1}[e.key];
 if(next===undefined)return;
 e.preventDefault();
 carCards[next].focus();
 selectCar(cars[next].id);
});
routePicker.addEventListener('change',()=>{
 selection.circuitId=routePicker.value;
 if(selection.scene==='mesa'&&selection.circuitId!=='desert'){delete selection.scene;fillRoutes();}
 updateRoute();remember();
});
layoutPicker.addEventListener('change',()=>{selection.layout=layoutPicker.value;updateRoute();remember();});
for(const b of buttons)b.addEventListener('click',()=>{
 if(offlineMode){view=b.dataset.view;plate();}else controller?.frame(b.dataset.view);
});
spin.addEventListener('click',()=>controller?.toggleSpin());
async function run(){
  const saving=selection.quality==='low'||selection.quality==='eco';
  const renderer=new T.WebGLRenderer({canvas, antialias:true, powerPreference:saving?'low-power':'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.06;
  const scene=new T.Scene();
  const software=softwareRenderer(renderer.getContext());
  const small=software||saving||matchMedia('(pointer: coarse)').matches||renderer.capabilities.maxTextureSize<4096;
  const studio=createShowroomStudio(T,renderer,scene,()=>new T.PMREMGenerator(renderer),{small});
  function setStudioExposure(){scene.environmentIntensity=.83;}
  setStudioExposure();
  const camera=new T.PerspectiveCamera(34,1,.1,140);
  const orbit=new OrbitControls(camera,canvas);
  orbit.target.set(0,.60,0);orbit.enableDamping=true;orbit.enablePan=false;
  orbit.minDistance=4;orbit.maxDistance=15;orbit.maxPolarAngle=1.54;

  // The entire scene is static while the dealership is idle. Render only when
  // orbit controls, the turntable, resizing or a model change invalidates it.
  let dirty=true,loop=0,paintSubject=null,firstPaint=null;
  const invalidate=()=>{dirty=true;if(!loop&&!document.hidden&&!offlineMode)loop=requestAnimationFrame(draw);};
  function draw(now){
   loop=0;if(document.hidden||offlineMode||!active||paintSubject!==active)return;
   const traveling=lens.advance(now);
   const moving=orbit.update()||traveling;
   if(dirty||moving||orbit.autoRotate){
    lens.limitDistance();studio.prepare();renderer.render(scene,camera);dirty=false;
    if(firstPaint){const finish=firstPaint;firstPaint=null;requestAnimationFrame(()=>finish(true));}
   }
   if(moving||orbit.autoRotate)invalidate();
  }
  const lens=createStudioCamera(T,camera,orbit,{canvas,stage,subject:()=>parked.get(active)?.car,invalidate});
  orbit.addEventListener('change',invalidate);
  orbit.addEventListener('start',()=>{lens.interrupt();pauseSpin();view='orbit';noteCamera();});
  function pauseSpin(){orbit.autoRotate=false;spin.setAttribute('aria-pressed','false');}
  function frame(which,jump=false){
   pauseSpin();view=which;lens.move(which,!!editor,jump);noteCamera();
  }
  window.addEventListener('coast-studio-frame',()=>{
   if(active&&editor&&view!=='orbit')frame(view);
  });
  let lastW=0,lastH=0;
  function resize(){
   if(!canvas.clientWidth||!canvas.clientHeight)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;if(lastW===w&&lastH===h)return;
   lastW=w;lastH=h;
   const pixels=software?640*360:small?960000:3686400;
   renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2,Math.sqrt(pixels/(w*h))));
   renderer.setSize(w,h,false);
   camera.aspect=w/h;camera.updateProjectionMatrix();
   if(view==='orbit')invalidate();else frame(view,true);
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  orbit.autoRotateSpeed=.65;
  const models=createShowroomCache(2);
  const storage=readStorage();
  for(const car of cars)if(car.id!==selection.carId)cardDrive(car,fittedSpecs(car.id,savedSetup(storage,car.id)));
  async function get(item){
   return models.get(item.id,async()=>{
     const car=await providers.createCar(T,scene,{carId:item.id});
     const root=requireShowroomCar(item,car);root.visible=false; // guard against asynchronous re-selection
     if(item.id==='f40'&&!small){
       try{
         const {loadPanels}=await import('../../assets/cars/f40/coachwork.mjs');
         const mount=await loadPanels(T);mount(car);
       }catch(error){
         console.warn('Optional F40 coachwork unavailable:',error.message);
       }
     }
     car.park();
     const rig=createRig(T,car,{low:small,draw:rebuild=>{
       if(root!==active)return;
       if(rebuild)studio.setCar(root);
       else studio.invalidateAppearance();
       invalidate();
     }});
     parked.set(root,{car,rig,build:stockBuild()});
     return root;
   },(root,keep)=>{
     parked.get(root)?.rig.dispose();
     parked.delete(root);retireShowroomCar(root,keep);
   },key=>key===selection.carId);
  
  }
  canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();deviceLost=true;generation++;studio.loseContext();
   fallback('图形上下文已中断，暂时显示离线视图。');
  });
  canvas.addEventListener('webglcontextrestored',()=>{if(!deviceLost)return;try{studio.restore();setStudioExposure();deviceLost=false;showCar();}
   catch(e){console.warn('Showroom lighting restore failed:',e.message);fallback('灯光恢复失败，暂时显示静态车辆。');}});
  const toggleSpin=()=>{if(offlineMode)return;lens.interrupt();orbit.autoRotate=!orbit.autoRotate;spin.setAttribute('aria-pressed',String(orbit.autoRotate));if(orbit.autoRotate){view='orbit';noteCamera();}invalidate();};
  function setCar(root){
   paintSubject=null;firstPaint?.(false);firstPaint=null;studio.setCar(root);
  }
  const lightingReady=studio.load(()=>{setStudioExposure();invalidate();}).then(()=>{stage.dataset.light='ready';});
  async function present(root,current){
   await lightingReady;
   if(!current())return false;
   orbit.update();
   try{await studio.compileAsync(camera,current);}
   catch(error){if(current())console.warn('Optional showroom shader warm-up unavailable:',error.message);}
   if(!current())return false;
   paintSubject=root;
   return new Promise(resolve=>{firstPaint=resolve;invalidate();});
  }
  controller={get,resize,frame,toggleSpin,pauseSpin,setCar,present,
   joystick(x,y,z,dt){
    pauseSpin();
    if(view!=='orbit'){view='orbit';noteCamera();}
    lens.joystick(x,y,z,dt);
   }
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(loop)cancelAnimationFrame(loop);loop=0;}else invalidate();});
  const stepCar=dir=>{
   const i=cars.findIndex(c=>c.id===selection.carId);
   selectCar(cars[(i+dir+cars.length)%cars.length].id);
  };
  const cycleCamera=()=>{
   const options=['front','side','rear','sideRight'];
   const next=options[(options.indexOf(view)+1)%options.length];
   const button=editor?doc.getElementById('wk-camera-'+next):null;
   if(button)button.click();else frame(next);
  };
  const unbindPad=bindGaragePad({workshop:host,advance:stepCar,look:cycleCamera,move:controller.joystick});
  window.__coastStudioState=()=>({car:active?.userData.model,retained:models.retained,view,traveling:lens.moving,
    gpuMemory:{...renderer.info.memory,programs:renderer.info.programs?.length},
    drawingBuffer:[canvas.width,canvas.height]});
  onWorldExit(window,()=>!!editor,()=>{
   offlineMode=true;generation++;
   firstPaint?.(false);firstPaint=null;
   if(loop)cancelAnimationFrame(loop);
   unbindPad();observer.disconnect();orbit.dispose();editor?.dispose();
   studio.dispose();models.dispose();releaseWorld(scene,renderer);
  });
  doc.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target?.matches?.('input,select,textarea,[contenteditable]'))return;
   if(e.code==='KeyC')cycleCamera();
   else if(!editor&&e.code==='KeyX')workshopButton.click();
   else if(!editor&&e.code==='BracketLeft')stepCar(-1);
   else if(!editor&&e.code==='BracketRight')stepCar(1);
   else return;
   e.preventDefault();
  });
  resize();frame('front',true);requestAnimationFrame(revealActiveCard);
  await showCar();
}
run().catch(e=>{console.warn('3D showroom unavailable:',e.message);fallback('此设备暂时无法打开 3D 车库。');});
