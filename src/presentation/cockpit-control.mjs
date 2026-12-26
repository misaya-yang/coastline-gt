import {defaultRaceFov,raceFov} from '../render/race-seat.mjs';

// A short tap continues to cycle the original three exterior views. Holding the
// camera control works even on a phone with another finger on the throttle.
export function enableCockpitButton(button,toggle){
 if(!button)return;
 const tip='C 切换视角 · 按住 V 侧后跟拍 · 长按相机 / B / RS 驾驶舱 · F / LS 竞速驾驶员';
 button.title=tip;button.setAttribute('aria-label',tip);button.setAttribute('aria-keyshortcuts','C B F');
 for(const e of document.querySelectorAll('[data-cabin-hint]'))e.hidden=false;
 let timer,skip=false,pointer;
 function cancel(){clearTimeout(timer);pointer=undefined;}
 button.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointer!==undefined)return;
  pointer=e.pointerId;skip=false;
  button.setPointerCapture?.(pointer);
  timer=setTimeout(()=>{skip=true;toggle();},460);
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,e=>{
  if(e.pointerId===pointer)cancel();
 });
 button.addEventListener('contextmenu',e=>e.preventDefault());
 button.addEventListener('click',e=>{
  if(skip&&e.detail){e.stopImmediatePropagation();e.preventDefault();}
  skip=false;
 },true);
}

// Camera preferences stay local to the device. They never enter the car build,
// handling profile, lap record or the shareable route selection.
export function driverControls(doc,store,select){
 const el=id=>doc.getElementById(id);
 const buttons=['viewOutside','viewStandard','viewDriver'].map(el);
 const panel=el('driverTune'),angle=el('driverAngle'),slider=el('driverFov'),hint=el('driverHelp');
 const options={preferred:3,fov:defaultRaceFov};
 try{
  const data=JSON.parse(store?.getItem('coast-gt-driver-view')??'null');
  options.preferred=data?.race===true?4:3;
  options.fov=raceFov(data?.fov);
 }catch{}
 // A cached entry shell can briefly precede the new pause controls.
 if(!panel)return {options,show(){}};
 function save(){
  try{store?.setItem('coast-gt-driver-view',JSON.stringify({race:options.preferred===4,fov:options.fov}));}catch{}
 }
 function show(view,pending=false,error=false){
  const idx=view<3?0:view-2;
  for(const [i,btn] of buttons.entries())btn.setAttribute('aria-pressed',String(i===idx));
  angle.hidden=view!==4;
  hint.textContent=error?'驾驶舱暂不可用，保留原视角。':pending?'正在准备驾驶舱…':view===4?
   '眼位抬高前移，随车头看向弯内。可拖动调整视野。':view===3?
   '原车坐姿，能看到更多方向盘与仪表细节。':'长按相机或按 B / RS 进入座舱，F / LS 直达竞速驾驶员。';
 }
 function setFov(value){
  options.fov=raceFov(value);
  slider.value=String(options.fov);
  el('driverDegrees').textContent=options.fov+'°';
  slider.setAttribute('aria-valuetext',options.fov+' 度');
 }
 panel.hidden=false;
 for(const [i,btn] of buttons.entries())btn.addEventListener('click',()=>{
  const id=[0,3,4][i];
  if(id){options.preferred=id;save();}
  select(id);
 });
 slider.addEventListener('input',()=>{setFov(slider.valueAsNumber);save();});
 el('driverDefault').addEventListener('click',()=>{setFov(defaultRaceFov);save();});
 setFov(options.fov);show(0);
 return {options,show};
}
