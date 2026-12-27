import {readSelection,selectionHref} from './selection.mjs';

// A car or saved build change is local. Normalise the *game* selection
// rather than comparing literal hrefs (query order, omitted defaults, etc.).
export function planSelection(catalog,current,target){
 const href=selectionHref(catalog,target);
 const next=readSelection(catalog,href.split('?')[1]);
 const key=({circuitId,layout,time,weather,weatherSeed,quality,resolution,lighting,scene})=>
  selectionHref(catalog,{circuitId,layout,time:time==='night'?undefined:time,weather,weatherSeed,quality,resolution,lighting,scene});
 return {href,next,local:key(current)===key(next)};
}

// A separate renderer keeps the workshop's camera, materials, shortcuts and
// history independent. Suspend the track until the frame is actually removed.
export function mountStudio({host,catalog,onSelect,enter,leave}){
 const {document:doc,location,history}=host;
 const link=doc.getElementById('garageLink');
 if(!link)return;
 let frame,dialog,veil,backingOut=false,pending;
 function close(){
  if(!frame)return;
  frame.remove();dialog.close();dialog.remove();dialog=frame=veil=null;
  leave();
  link.focus({preventScroll:true});
 }
 function finish(next){
  if(!frame||backingOut)return;
  pending=next;
  if(history.state?.gtStudio){
   backingOut=true;
   history.back();
  }else returnToTrack();
 }
 function returnToTrack(){
  if(!frame)return;
  const target=pending;pending=null;backingOut=false;
  close();onSelect(target??readSelection(catalog,location.search),!!target);
 }
 host.addEventListener('popstate',returnToTrack);
 host.addEventListener('message',e=>{
  if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin)return;
  if(e.data?.type==='coast:studio-ready'){
   veil.hidden=true;frame.focus();return;
  }
  if(e.data?.type!=='coast:drive'||typeof e.data.href!=='string')return;
  let url;
  try{url=new URL(e.data.href);}catch{return;}
  if(url.origin!==location.origin||url.pathname!==new URL('./',location.href).pathname)return;
  finish(readSelection(catalog,url.search));
 });
 link.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button>0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();
  if(frame||!enter())return;
  dialog=doc.createElement('dialog');dialog.className='race-studio';
  dialog.setAttribute('aria-label','3D 车库与改装工坊');
  frame=doc.createElement('iframe');frame.id='gtStudio';frame.title='3D 车库与改装工坊';
  frame.src=link.href;
  veil=doc.createElement('div');
  const hint=doc.createElement('p'),cancel=doc.createElement('button');
  hint.textContent='正在打开车库 · 赛道已保留';cancel.textContent='返回选赛';
  cancel.addEventListener('click',()=>finish());
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
  veil.append(hint,cancel);
  history.pushState({gtStudio:true},'',location.href);
  dialog.append(frame,veil);doc.body.append(dialog);dialog.showModal();
 });
}
