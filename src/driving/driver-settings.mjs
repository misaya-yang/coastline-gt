// Default URLs retain their original fixed-step handling, times and ghosts.
// Both adjustable models share the same driver assistance settings.
export function driverSettings(params){
 const read=k=>params.get(k)!=='0';
 const assists={abs:read('abs'),tcs:read('tcs'),esp:read('esp'),manual:params.get('manual')==='1'};
 const mode=params.get('grip');
 if(mode==='advanced'||mode==='wheel'||assists.manual||!assists.abs||!assists.tcs||!assists.esp)return assists;
}

export function installPaddles(doc,manual){
 if(!manual)return null;
 let edge=0,last=0;
 const group=doc.createElement('div');
 group.className='manual-shifts';
 function paddle(text,label,dir){
  const button=doc.createElement('button');
  button.textContent=text;button.type='button';button.setAttribute('aria-label',label);
  button.addEventListener('pointerdown',e=>{e.preventDefault();edge=dir;});
  button.addEventListener('click',e=>{if(e.detail===0)edge=dir;});
  group.appendChild(button);
 }
 paddle('−','降挡',-1);paddle('+','升挡',1);
 doc.querySelector('.touch-pad')?.appendChild(group);
 return {
  dispose(){group.remove();},
  reset(){edge=last=0;},
  press(code){if(code==='KeyE')edge=1;if(code==='KeyQ')edge=-1;},
  poll(button,active){
   const next=(button(5)>.5?1:0)-(button(4)>.5?1:0);
   if(next&&!last)edge=next;
   last=next;if(!active)edge=0;
  },
  consume(k){k.shiftUp=edge>0;k.shiftDown=edge<0;edge=0;}
 };
}
