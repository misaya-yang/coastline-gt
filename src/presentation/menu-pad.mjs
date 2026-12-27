// A single edge detector for the non-driving screens. No simulated keyboard
// events, no per-frame layout queries and no extra animation loop without a pad.
const axis=value=>{
 const v=Number(value)||0;
 return Math.sign(v)*Math.max(0,(Math.abs(v)-.17)/.83);
};
function focus(el){
 el?.focus({preventScroll:true});
 el?.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'});
}
function choice(el,dx){
 if(el.matches('input[type=range]')){
  const old=el.value;
  if(dx>0)el.stepUp();else el.stepDown();
  if(old!==el.value)el.dispatchEvent(new Event('input',{bubbles:true}));
 }else if(el.matches('select')){
  const next=el.selectedIndex+dx;if(next<0||next>=el.options.length)return;
  el.selectedIndex=next;
 }else return;
 el.dispatchEvent(new Event('change',{bubbles:true}));
}
function navigate(scope,key,home){
 const doc=scope.ownerDocument;
 const active=doc.activeElement;
 const items=Array.from(scope.querySelectorAll('button:not(:disabled),a[href],summary,input:not(:disabled),select:not(:disabled)'))
  .filter(el=>!el.closest('[hidden],[inert]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
 if(!items.includes(active)){focus(items.includes(home)?home:items[0]);return;}
 if(key===0){
  if(active.tagName==='SELECT')choice(active,1);
  else active.click();
  return;
 }
 const horizontal=key===14||key===15,dir=key===12||key===14?-1:1;
 if(horizontal&&active.matches('input[type=range],select')){choice(active,dir);return;}
 const from=active.getBoundingClientRect();
 let nearest,weight=Infinity;
 for(const el of items){
  if(el===active)continue;
  const box=el.getBoundingClientRect();
  const dx=(box.left+box.right-from.left-from.right)*.5;
  const dy=(box.top+box.bottom-from.top-from.bottom)*.5;
  const along=dir*(horizontal?dx:dy),cross=Math.abs(horizontal?dy:dx);
  if(along<=2)continue;
  const cost=along+cross*2.75+cross*cross/(along+90);
  if(cost<weight){nearest=el;weight=cost;}
 }
 if(nearest)focus(nearest);
}
export function menuPad(pad,down,scope,home){
 const doc=scope.ownerDocument;
 if(down<0)return;
 doc.body.dataset.input='pad';
 if(down===0&&!scope.contains(doc.activeElement))home?.click();
 else if(down===0&&doc.activeElement===doc.body)home?.click();
 else if(down===0||down>=12&&down<=15)navigate(scope,down,home);
}
// A and B confirm or leave a menu but are also the handbrake and boost.
// Consume the menu press through release. A paused scene ticks less often
// than the controller, so sample this on the menu poll, not the paint tick.
export function padDriveButtons(){
 let consumed=0;
 return (pad,driving)=>{
  const down=(pad?.buttons?.[0]?.value>.5?1:0)|(pad?.buttons?.[1]?.value>.5?2:0);
  consumed=driving?consumed&down:down;
  return down&~consumed;
 };
}
export function padEdges(){
 let held=0,repeat=0;
 return (pad,now)=>{
  if(!pad){held=0;return -1;}
  let active=0;
  for(const i of [0,1,2,3,4,5,9,10,11,12,13,14,15]){
   const b=pad.buttons?.[i];
   if(b?.pressed||b?.value>.5)active|=1<<i;
  }
  const sx=pad.axes?.[0]||0,sy=pad.axes?.[1]||0;
  if(Math.max(Math.abs(sx),Math.abs(sy))>.58)
   active|=1<<(Math.abs(sx)>Math.abs(sy)?(sx>0?15:14):(sy>0?13:12));
  const fresh=active&~held;held=active;
  const pressed=fresh||(now>=repeat?active&0xf000:0);
  if(!pressed)return -1;
  repeat=now+(fresh?390:126);
  return 31-Math.clz32(pressed&-pressed);
 };
}
export function bindGaragePad({workshop,advance,look,move}){
 const read=padEdges();
 let loop=0,then=0;
 function attach(){if(!document.hidden&&!loop)loop=requestAnimationFrame(poll);}
 function poll(now){
  loop=0;
  let pad;
  try{pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);}catch{return;}
  const key=read(pad,now);
  if(!pad)return;
  const inside=!workshop.hidden;
  const dt=Math.min(.05,(now-then)*.001);then=now;
  const x=axis(pad.axes?.[2]),y=axis(pad.axes?.[3]);
  const z=(pad.buttons?.[6]?.value||0)-(pad.buttons?.[7]?.value||0);
  if(x||y||Math.abs(z)>.04)move(x,y,z,dt);
  if(key>=0){
   const get=id=>document.getElementById(id);
   document.body.dataset.input='pad';
   if(key===1)get(inside?'wk-cancel':'garage-back')?.click();
   else if(key===2)get(inside?'wk-listen':'garage-workshop')?.click();
   else if(key===3)look();
   else if(key===9)get(inside?'wk-apply':'garage-drive')?.click();
   else if(key===4||key===5){
    const direction=key===4?-1:1;
    if(inside){
     const tabs=[...workshop.querySelectorAll('[id^="wk-tab-"]')];
     const at=tabs.findIndex(el=>el.getAttribute('aria-selected')==='true');
     const next=tabs[(at+direction+tabs.length)%tabs.length];
     next?.click();focus(next);
    }else advance(direction);
   }else menuPad(pad,key,inside?workshop:document.body,get(inside?'wk-tab-exterior':'garage-drive'));
  }
  attach();
 }
 addEventListener('gamepadconnected',attach);
 document.addEventListener('visibilitychange',attach);
 const hidePads=()=>{delete document.body.dataset.input;};
 for(const e of ['pointerdown','keydown'])document.addEventListener(e,hidePads,{passive:true});
 attach();
 return ()=>{
  if(loop)cancelAnimationFrame(loop);
  removeEventListener('gamepadconnected',attach);
  document.removeEventListener('visibilitychange',attach);
  for(const e of ['pointerdown','keydown'])document.removeEventListener(e,hidePads);
 };
}
