import {createShowroomCache,retireShowroomCar,requireShowroomCar} from '../../assets/lighting/garage-cache.mjs';
import {CAR_CHARACTER, ROUTE_DETAIL} from '../catalog/tour-profile.mjs';
import * as T from 'three';
import {readSelection,selectionHref,fillOptions} from './selection.mjs';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../catalog/game-catalog.mjs';
import {createShowroomStudio} from '../../assets/lighting/studio/showroom.mjs';
import {VEHICLE_DYNAMICS} from '../driving/physics.mjs';
import {routeArt} from '../presentation/tour-graphics.mjs';

const canvas=document.querySelector('#garage-view');
const status=document.querySelector('#garage-status');
const picker=document.querySelector('#garage-car');
const spin=document.querySelector('#garage-spin');
const doc=document;
const cars=catalog.cars,tracks=catalog.circuits;
const stage=doc.getElementById('garage-stage'),lineup=doc.getElementById('garage-lineup');
const routePicker=doc.querySelector('#garage-circuit'),buttons=[...doc.querySelectorAll('[data-view]')];
const badge=doc.querySelector('#studio-badge'),camLabel=doc.querySelector('#cam-readout');
const offline=doc.querySelector('#offline-view'),offlineImage=doc.querySelector('#offline-image'),empty=doc.querySelector('#no-preview');
const initial=readSelection(catalog,location.search),selection={...initial};
let active=null,offlineMode=false,view='front',generation=0,controller=null,deviceLost=false;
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
 name.className='car-card-name';name.textContent=car.shortLabel;
 const drive=doc.createElement('span');
 drive.className='car-card-drive';drive.textContent=statsFor(car).layout;
 caption.appendChild(name);caption.appendChild(drive);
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
 doc.getElementById('garage-power').textContent=stats.kw;
 doc.getElementById('garage-weight').textContent=stats.kg;
 doc.getElementById('garage-redline').textContent=stats.red;
 carCards.forEach((card,i)=>card.setAttribute('aria-pressed',String(i===index)));
}
function updateDriveLinks(){
 for(const id of ['garage-drive','garage-back','garage-home'])doc.getElementById(id).href=selectionHref(catalog,selection);
}
function updateRoute(){
 const art=routeArt(selection.circuitId),detail=ROUTE_DETAIL[selection.circuitId];
 const captions=[(art.length/1000).toFixed(2)+' km',detail.surface,detail.difficulty];
 doc.getElementById('garage-route-info').textContent=captions.join(' · ');
 doc.getElementById('garage-route-path').setAttribute('d',art.mini);
 const start=doc.getElementById('garage-route-start');
 start.setAttribute('cx',art.start[0]);
 start.setAttribute('cy',art.start[1]);
 doc.getElementById('garage-route-art').removeAttribute('hidden');
 updateDriveLinks();
}
fillOptions(doc,picker,cars,e=>e.label,selection.carId);
fillOptions(doc,routePicker,tracks,e=>e.id==='akina'?'秋名山':e.localName,selection.circuitId);
label();
updateRoute();
function remember(){
 // Replacing the current garage entry preserves the Back button as “leave garage”.
 try{history.replaceState(history.state,'',selectionHref(catalog,selection,'garage'));}catch{}
}
function noteCamera(){
 const names={front:'前 45°',side:'侧面',rear:'后 45°',orbit:'自由视角'};
 camLabel.textContent=names[view]||names.orbit;
 camLabel.setAttribute('data-orbit',String(view==='orbit'));
 for(const b of buttons)b.setAttribute('aria-pressed',String(view===b.dataset.view));
}
function loadStill(item,face,serial,offlineOnly){
 const url=item.preview?.[face];
 empty.hidden=true;
 offlineImage.hidden=true;
 if(!url){empty.hidden=!offlineOnly;return;}
 const img=new Image();
 img.onload=()=>{
   if(serial!==generation)return;
   offlineImage.src=url;offlineImage.alt=item.shortLabel+(face==='rear'?' · 车尾':' · 车头')+'预览';
   offlineImage.hidden=false;
 };
 img.onerror=()=>{if(serial===generation)empty.hidden=!offlineOnly;};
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
 offlineMode=true;controller?.pauseSpin();spin.disabled=true;canvas.hidden=true;offline.hidden=false;
 stage.dataset.model='';
 status.textContent=message;doc.querySelector('#garage-retry').hidden=!controller||deviceLost;plate();
}
async function showCar(){
 const serial=++generation,obj=catalog.car(selection.carId);
 if(!controller||deviceLost){if(offlineMode)plate();return;}
 offlineMode=false;offline.hidden=true;canvas.hidden=false;spin.disabled=true;
 doc.querySelector('#garage-retry').hidden=true;
 buttons.forEach(b=>b.disabled=true);
 if(active)active.visible=false;active=null;controller.setCar(null);
 stage.dataset.model='';
 badge.textContent='加载 3D';doc.querySelector('#gesture-note').textContent='拖动旋转 · 双指或滚轮缩放';
 status.textContent='正在加载 '+obj.shortLabel+'…';controller.frame('front');
 const stillTimer=setTimeout(()=>{
   if(serial!==generation||!obj.preview)return;
   offline.hidden=false;
   loadStill(obj,'front',serial,false);
 },160);
 try{
   const root=await controller.get(obj);
   // Other promises may finish later; only the latest selection becomes visible.
   if(serial!==generation)return;
   active=root;root.visible=true;controller.setCar(root);status.textContent='';controller.resize();controller.frame('front');
   offline.hidden=true;
   badge.textContent='实时 3D';
   spin.disabled=false;
   buttons.forEach(b=>b.disabled=false);
   stage.dataset.model=obj.id;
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
routePicker.addEventListener('change',()=>{selection.circuitId=routePicker.value;updateRoute();remember();});
for(const b of buttons)b.addEventListener('click',()=>{
 if(offlineMode){view=b.dataset.view;plate();}else controller?.frame(b.dataset.view);
});
spin.addEventListener('click',()=>controller?.toggleSpin());
async function run(){
  const renderer=new T.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.06;
  const scene=new T.Scene();
  const small=matchMedia('(pointer: coarse)').matches||renderer.capabilities.maxTextureSize<4096;
  const studio=createShowroomStudio(T,renderer,scene,()=>new T.PMREMGenerator(renderer),{small});
  function setStudioExposure(){scene.environmentIntensity=.83;}
  setStudioExposure();
  const camera=new T.PerspectiveCamera(34,1,.1,140);
  const orbit=new OrbitControls(camera,canvas);
  orbit.target.set(0,.60,0);orbit.enableDamping=true;orbit.enablePan=false;
  orbit.minDistance=4;orbit.maxDistance=15;orbit.maxPolarAngle=1.54;

  // The entire scene is static while the dealership is idle. Render only when
  // orbit controls, the turntable, resizing or a model change invalidates it.
  let dirty=true,loop=0;
  const invalidate=()=>{dirty=true;if(!loop&&!document.hidden&&!offlineMode)loop=requestAnimationFrame(draw);};
  function draw(){
   loop=0;if(document.hidden||offlineMode)return;
   const moving=orbit.update();
   if(dirty||moving||orbit.autoRotate){studio.prepare();renderer.render(scene,camera);dirty=false;}
   if(moving||orbit.autoRotate)invalidate();
  }
  orbit.addEventListener('change',invalidate);
  orbit.addEventListener('start',()=>{view='orbit';noteCamera();});
  const views={front:[.82,.23,.90],side:[1,.13,.02],rear:[-.80,.22,-.90]};
  const defaultBounds=new T.Box3(new T.Vector3(-1,0,-2.35),new T.Vector3(1,1.3,2.35));
  const centre=new T.Vector3(),size=new T.Vector3(),vertex=new T.Vector3();
  const back=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
  function pauseSpin(){orbit.autoRotate=false;spin.setAttribute('aria-pressed','false');}
  function frame(which){
   pauseSpin();view=which;const pos=views[which]||views.front;
   // A preset should start at its named angle even if a drag was still damping.
   orbit.enableDamping=false;
   orbit.update();
   const bounds=active?.userData?.showroomBounds??defaultBounds;
   bounds.getCenter(centre);
   bounds.getSize(size);
   // Fit the projected bounds against both axes. A wide, short phone canvas
   // can reach its vertical limit first, especially on the tall GT-R.
   centre.y-=size.y*.025;
   const lowAngle=canvas.clientHeight<260&&camera.aspect>2;
   back.set(pos[0],lowAngle?pos[1]*.74:pos[1],pos[2]).normalize();
   right.crossVectors(camera.up,back).normalize();
   up.crossVectors(back,right).normalize();
   const fovY=Math.tan(camera.fov*Math.PI/360);
   const fitX=fovY*camera.aspect*.99,fitY=fovY*(lowAngle?1.04:.93);
   let distance=5.2;
   for(let i=0;i<8;i++){
     vertex.set(i&1?bounds.min.x:bounds.max.x,i&2?bounds.min.y:bounds.max.y,i&4?bounds.min.z:bounds.max.z).sub(centre);
     distance=Math.max(distance,vertex.dot(back)+Math.max(Math.abs(vertex.dot(right))/fitX,Math.abs(vertex.dot(up))/fitY));
   }
   orbit.target.copy(centre);
   camera.position.copy(back).multiplyScalar(distance).add(centre);
   orbit.update();
   orbit.enableDamping=true;
   noteCamera();invalidate();
  }
  let lastW=0,lastH=0;
  function resize(){
   if(!canvas.clientWidth||!canvas.clientHeight)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;if(lastW===w&&lastH===h)return;
   lastW=w;lastH=h;
   const pixels=small?690000:1900000;
   renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2,Math.sqrt(pixels/(w*h))));
   renderer.setSize(w,h,false);
   camera.aspect=w/h;camera.updateProjectionMatrix();
   if(view==='orbit')invalidate();else frame(view);
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  orbit.autoRotateSpeed=.65;
  const models=createShowroomCache(2);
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
     car.update({x:0,y:0,z:0,yaw:0,gear:1,speed:0,surface:'asphalt'},0);
     const bounds=new T.Box3().setFromObject(root,true);
     if(!bounds.isEmpty())root.userData.showroomBounds=bounds;
     return root;
   },retireShowroomCar,key=>key===selection.carId);
  
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();deviceLost=true;fallback('图形上下文已中断，暂时显示离线视图。');});
  canvas.addEventListener('webglcontextrestored',()=>{if(!deviceLost)return;try{studio.restore();setStudioExposure();deviceLost=false;showCar();}
   catch(e){console.warn('Showroom lighting restore failed:',e.message);fallback('灯光恢复失败，暂时显示静态车辆。');}});
  const toggleSpin=()=>{if(offlineMode)return;orbit.autoRotate=!orbit.autoRotate;spin.setAttribute('aria-pressed',String(orbit.autoRotate));if(orbit.autoRotate){view='orbit';noteCamera();}invalidate();};
  controller={get,resize,frame,toggleSpin,pauseSpin,setCar:studio.setCar};
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(loop)cancelAnimationFrame(loop);loop=0;}else invalidate();});
  resize();frame('front');requestAnimationFrame(revealActiveCard);
  studio.load(()=>{setStudioExposure();invalidate();}).then(()=>{stage.dataset.light='ready';});
  await showCar();
}
run().catch(e=>{console.warn('3D showroom unavailable:',e.message);fallback('此设备暂时无法打开 3D 车库。');});
