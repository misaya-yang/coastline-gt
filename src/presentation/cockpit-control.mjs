// A short tap continues to cycle the original three exterior views. Holding the
// camera control works even on a phone with another finger on the throttle.
export function enableCockpitButton(button,toggle){
 if(!button)return;
 const tip='C 切换视角 · 按住 V 侧后跟拍 · 长按相机 / B / RS 驾驶舱';
 button.title=tip;button.setAttribute('aria-label',tip);button.setAttribute('aria-keyshortcuts','C B');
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
