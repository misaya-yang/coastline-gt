// A standalone showroom, an external embed and the race's own same-origin
// studio must not exchange navigation. Only the last one keeps a track alive.
export function connectStudio(host){
 const {parent,location,document}=host;
 if(!parent||parent===host||location.origin==='null')return;
 try{
  if(host.frameElement?.id!=='gtStudio'||parent.location.origin!==location.origin)return;
 }catch{return;}
 const back=document.getElementById('garage-back');
 for(const link of [back,document.getElementById('garage-home'),document.getElementById('garage-drive')]){
  // The URL is updated as the player changes model, route or layout.
  // A touch, Enter and a controller action all activate the native link.
  link.addEventListener('click',event=>{
   if(event.defaultPrevented)return;
   const url=new URL(link.href,location.href);
   if(url.origin!==location.origin)return;
   event.preventDefault();
   parent.postMessage({type:'coast:drive',href:url.href},location.origin);
  });
 }
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented||event.repeat||!document.getElementById('workshop').hidden)return;
  if(event.target?.matches?.('input,select,textarea,[contenteditable]'))return;
  event.preventDefault();back.click();
 });
 let sent=false;
 return ()=>{
  if(sent)return;
  sent=true;
  parent.postMessage({type:'coast:studio-ready'},location.origin);
 };
}
