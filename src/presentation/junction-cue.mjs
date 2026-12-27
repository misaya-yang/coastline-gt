import {junctions,MAIN_JOIN_LEAD} from '../../assets/track/junction-guide.mjs';

const sideName=side=>side>0?'左':'右';
const icons={
 approach:'M13 22H9L4 17V7M1 10L4 6L7 10',
 blocked:'M13 22H9L4 17V8 M.8 7H7.2',
 active:'M13 27V4 M8 9L13 4L18 9',
 merge:'M4 28V22L13 13',
 dead:'M20 27V12C20 1 5 1 5 12V23 M1 19L5 24L9 19',
 return:'M19 28V19Q19 10 10 10H4 M9 5L4 10L9 15'
};
// Track metres on the main loop represent race order. On a branch, the
// distance to the next common gate is the remaining physical branch length
// plus the section of main road after its exit.
export function toGate(junction,branchS,gate){
 const {start,end,length,deadEnd}=junction;
 if(deadEnd)return branchS+gate-start;
 return length-branchS+gate-end;
}
export function cueAt(track,d,held=null){
 if(!Number.isFinite(d.s)||d.practice||d.countdown>0||d.routeBlocked)return null;
 const entries=junctions(track),speed=Math.abs(d.speed||0)/3.6;
 const active=d.branchId&&entries.find(item=>item.id===d.branchId);
 if(active){
  const at=Math.max(0,Math.min(active.length,d.branchS||0));
  const remaining=active.length-at;
  if(active.deadEnd){
   const bearing=active.road.sample(at).yaw;
   const returning=Math.cos(d.yaw-bearing)*(d.gear<0?-1:1)<-.15;
   return {entry:active,phase:returning?'return':'dead',distance:returning?at:remaining};
  }
  if(d.wrongWay)return null;
  // On a 148 m mountain cut, a fixed 85 m warning can replace the road
  // instruction before the first bend. Allow at least half the cut, while
  // still calling the merge before its shoulders start to converge.
  const exit=active.road.mouths[1];
  const warning=Math.min(Math.max(85,speed*3),Math.max(active.length*.46,exit.d+18));
  return {entry:active,phase:remaining<warning?'merge':'active',distance:remaining};
 }
 if(d.wrongWay||d.gear<0)return null;
 const lookahead=Math.min(280,Math.max(155,speed*5.3));
 let nearest=null;
 for(const e of entries){
  const gap=e.start-d.s;
  if(gap>=-e.decision&&gap<(e.id===held?280:lookahead)&&(!nearest||gap<nearest.distance))
   nearest={entry:e,phase:'approach',distance:Math.max(0,gap)};
  const merge=e.end-d.s;
  if(!e.deadEnd&&merge>=0&&merge<Math.max(MAIN_JOIN_LEAD,speed*2.6)&&(!nearest||merge<nearest.distance))
   nearest={entry:e,phase:'main-merge',distance:merge};
 }
 return nearest;
}
export function connectJunctionCue(track,el,put,say){
 const root=el('junctionCue');
 if(!root||!track.branches?.length)return null;
 let last='',held=null,leaving=null;
 return d=>{
  const info=cueAt(track,d,held);
  if(!info){
   if(!root.hidden)root.hidden=true;
   last='';held=null;leaving=null;return;
  }
  const {entry:e,phase,distance}=info;
  held=phase==='approach'?e.id:null;
  // Once the wheels have moved from the side road onto shared pavement,
  // don't tell the same driver that a new road is about to join from behind.
  if(phase==='main-merge'&&e.id===leaving){root.hidden=true;last='';return;}
  leaving=d.branchId??null;
  const step=distance>100?5:1;
  put('junctionDistance',distance<1?'当前':Math.round(distance/step)*step+' m');
  const key=e.id+phase;
  if(last===key)return;
  last=key;
  const initial=phase==='approach',main=phase==='main-merge';
  const side=main||phase==='merge'?e.joinSide:e.side;
  const fork=sideName(side)+'岔';
  let title,detail;
  switch(phase){
   case 'approach':
    title=fork+' · '+(e.deadEnd?'不通':e.name);
    detail=e.deadEnd?e.name+'需折返':e.material+' · '+e.gain;
    break;
   case 'active':title=e.name;detail=(e.technique??e.material)+' · 距合流';break;
   case 'main-merge':title=sideName(side)+'侧合流';detail='主路 · 留意支线';break;
   case 'merge':title='汇入主路';detail='注意'+sideName(-side)+'侧来车';break;
   case 'dead':title='前方不通';detail='掉头或复位';break;
   case 'return':title='返回主路';detail=sideName(side)+'转回赛道';break;
  }
  put('junctionTitle',title);put('junctionDetail',detail);
  const icon=initial&&e.deadEnd?'blocked':main?'merge':phase;
  el('junctionArrow').setAttribute('d',icons[icon]);
  root.dataset.branch=e.id;
  root.dataset.phase=phase;
  root.dataset.side=side>0?'left':'right';
  root.dataset.route=e.deadEnd?'closed':'through';
  root.hidden=false;
  say(title+'，'+detail);
 };
}
