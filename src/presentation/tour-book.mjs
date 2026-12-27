import {createTourBook,TOUR_STOPS,matchesTour,tourTarget} from '../race/tour-book.mjs';
import {formatTime} from '../race/race.mjs';
import {ROUTE_CHARACTER} from '../catalog/tour-profile.mjs';
import {routeArt,routeGlyph,formatDistance} from './tour-graphics.mjs';

const levels=['铜','银','金'];
const modes={solo:'计时',practice:'练习',rivals:'竞速'};
const launch={solo:'startBtn',practice:'practiceBtn',rivals:'raceAiBtn'};
const climate={clear:'晴天',dynamic:'动态天气',rain:'雨天',fog:'雾天'};
const pad=i=>String(i).padStart(2,'0');
const all=TOUR_STOPS.flatMap(s=>s.jobs);
const intentKey='coast-gt-tour-selection';
const shortCar=(catalog,id)=>({'930':'911 Turbo',gt3:'911 GT3',svj:'SVJ'}[id]??catalog.car(id).shortLabel);
const nameOf=(catalog,id)=>catalog.circuit(id).localName.split(' · ')[0];
function goal(job){
 if(job.section)return '干净通过'+job.title;
 const parts=[];
 if(job.podium)parts.push('跻身前三');
 if(job.noBoost)parts.push('不用氮气');
 if(job.branches)parts.push('走完 '+job.branches+' 条捷径');
 if(job.peak)parts.push('达到 '+job.peak+' km/h');
 if(job.clean)parts.push(job.clean+' 个干净赛段');
 if(job.gravel)parts.push(job.gravel+' 个含砂石的干净赛段');
 if(job.score)parts.push(job.score+' 技术分');
 return parts.join(' · ');
}
function guidance(job){
 if(job.section)return '通过弯心和出口，全段不越界、不碰撞。';
 if(job.podium)return '任选对手强度，跑完一圈，以冲线名次为准。';
 if(job.branches)return '沿青色捷径驶入并汇回主路，过完检查点再冲线。';
 if(job.score)return '精准过弯、极速巡航或漂移都能得分，冲线时结算。';
 if(job.peak)return '在路面上达到目标车速，随后完整跑完一圈。';
 if(job.gravel)return '完整跑完一圈。含碎石或压实砂石的赛段都算。';
 return '完整跑完一圈。干净赛段要求不碰撞、不越界、不逆行。';
}
function requirements(job,catalog){
 return [job.layout==='grand'?'长线':'经典线',modes[job.mode],job.carId&&shortCar(catalog,job.carId),
  job.time&&({day:'白天',night:'夜间'})[job.time],climate[job.weather]].filter(Boolean).join(' · ');
}
function shortfall(job,fact){
 if(fact.mode!==job.mode||!matchesTour(job,fact))return '';
 if(job.noBoost&&fact.boost)return '下圈不用氮气';
 if(job.peak>fact.peak)return '还差 '+(job.peak-fact.peak)+' km/h';
 if(job.gravel>fact.gravel)return '干净砂石赛段 '+fact.gravel+' / '+job.gravel;
 if(job.branches>fact.branches)return '捷径 '+fact.branches+' / '+job.branches;
 if(job.clean>fact.clean)return '干净赛段 '+fact.clean+' / '+job.clean;
 if(job.score>fact.score)return '还差 '+(job.score-fact.score)+' 技术分';
 if(job.podium&&fact.rank>3)return '争取前三';
 return '';
}
function add(parent,tag,cls,copy){
 const node=document.createElement(tag);
 if(tag==='button')node.type='button';
 if(cls)node.className=cls;
 if(copy!=null)node.textContent=copy;
 parent.appendChild(node);return node;
}
function navLine(button,title,progress,hint){
 if(!button)return;
 button.textContent='';
 add(button,'strong','',title);
 if(progress)add(button,'b','',progress);
 add(button,'span','',hint);
 add(button,'i','','→').setAttribute('aria-hidden','true');
 button.hidden=false;
 button.setAttribute('aria-haspopup','dialog');
}

// Only construct the interactive route survey when opened. The main menu,
// including the first frame, needs no extra car, track or preview assets.
export function connectTourBook({catalog,track,storage,getSelection,onSelect,onMenu}){
 const book=createTourBook({catalog,track,storage,getSelection});
 const get=id=>document.getElementById(id),entry=get('tourBtn'),result=get('tourResult');
 const choice=()=>({...getSelection(),layout:track.layout??'classic'});
 let selected,pinned,dialog,pendingId;
 function target(){
  return book.suggestion(choice(),pinned&&matchesTour(pinned,choice())?pinned:null);
 }
 function paint(){
  const s=book.snapshot(),job=target();
  const next=job.circuitId===track.circuitId?
   modes[job.mode]+' · '+job.title:nameOf(catalog,job.circuitId)+' · '+job.title;
  const saved=s.last&&!s.last.finished&&s.last.gain?'技术分 +'+s.last.gain+' · ':'';
  const hint=s.count===s.total?s.grade+' · '+s.score+' 技术分':saved+next;
  navLine(entry,'车手巡游',s.count+' / '+s.total,(s.persistent?'':'本页暂存 · ')+hint);
  if(!s.last?.finished)return;
  const {reason,earned,gain,fact,scoreEligible}=s.last;
  const done=all.filter(j=>earned.includes(j.id));
  let title=reason||'车手巡游';
  if(done.length)title=done.map(j=>levels[j.tier]+'章').join(' + ')+' · '+done.at(-1).title;
  else if(!reason&&fact.mode==='solo')title='干净赛段 '+fact.clean+' / '+(track.checkpoints.length+1);
  const retry=!reason&&!done.length&&shortfall(job,fact);
  const line=s.count===s.total?'巡游完成 · '+s.grade:'下一项 · '+next;
  const notice=!s.persistent?'本页暂存':!reason&&!scoreEligible&&fact.mode!=='practice'?'折返不计技术分':'';
  navLine(result,retry?job.title:title,gain?'+'+gain+' 分':'',notice||retry||line);
 }
 function prepare(job){
  if(job.mode!=='practice')return;
  const control=get('bendPreset');
  if(control&&control.value!==job.section){
   control.value=job.section;
   control.dispatchEvent(new Event('change',{bubbles:true}));
  }
 }
 function arrive(){
  let id=pendingId;pendingId=undefined;
  try{id??=window.sessionStorage?.getItem(intentKey);window.sessionStorage?.removeItem(intentKey);}catch{}
  const job=all.find(j=>j.id===id);
  // Consume only a recognised one-shot selection. Never auto-start a race,
  // resume an old attempt or take over an unrelated bookmark or garage visit.
  if(job&&matchesTour(job,choice())){
   pinned=job;prepare(job);return true;
  }
 }
 function open(fromResult=false){
  book.refresh();paint();
  selected=target();
  if(!dialog)dialog=makeDialog();
  dialog.show(fromResult);
 }
 function makeDialog(){
  const panel=add(document.body,'dialog','tour-dialog');
  panel.setAttribute('aria-labelledby','tourTitle');
  const head=add(panel,'header','tb-head');
  add(head,'h2','','车手巡游').id='tourTitle';
  const grade=add(head,'strong','tb-grade');
  const progress=add(head,'div','tb-progress');
  const exit=add(head,'button','tb-close','关闭');
  exit.addEventListener('click',()=>panel.close());
  const main=add(panel,'div','tb-main');
  const stations=add(main,'nav','tb-stops');
  stations.setAttribute('aria-label','巡游目的地');
  const details=add(main,'section','tb-details');
  const stage=add(details,'div','tb-stage');
  const lead=add(stage,'div','tb-lead');
  const tag=add(lead,'span','tb-tag');
  const title=add(lead,'h3');
  const info=add(lead,'p');
  const figure=add(stage,'div','tb-route');
  const list=add(details,'div','tb-list');
  list.setAttribute('role','group');list.setAttribute('aria-label','选择挑战');
  const tip=add(details,'div','tb-hint');
  tip.setAttribute('aria-live','polite');
  const footer=add(panel,'footer','tb-footer');
  const notes=add(footer,'div','tb-notes');
  const pursuit=add(notes,'strong'),rules=add(notes,'span');
  const go=add(footer,'button','tb-go primary');
  go.id='tourLaunch';
  let returning=false,s,stageIndex;
  const rows=TOUR_STOPS.map(({circuitId,jobs},i)=>{
   const row=add(stations,'button','tb-stop');
   add(row,'span','tb-number',pad(i+1));
   add(row,'strong','',nameOf(catalog,circuitId));
   const ticks=add(row,'span','tb-ticks');
   ticks.setAttribute('aria-hidden','true');
   const marks=jobs.map(()=>add(ticks,'i'));
   row.addEventListener('click',()=>pickStation(i));
   return {row,marks};
  });
  const tasks=levels.map((label,i)=>{
   const button=add(list,'button','tb-task');
   const medal=add(button,'b','tb-medal',label);
   const copy=add(button,'span','tb-task-copy');
   const heading=add(copy,'strong'),context=add(copy,'span');
   const best=add(button,'span','tb-stamp');
   button.addEventListener('click',()=>pick(TOUR_STOPS[stageIndex].jobs[i]));
   return {button,medal,heading,context,best};
  });
  function pickStation(i){
   const stop=TOUR_STOPS[i];
   pick(book.suggestion({...choice(),circuitId:stop.circuitId,layout:stop.circuitId===track.circuitId?track.layout:'classic'},
    stop.jobs.find(j=>j.id===pinned?.id)));
   if(selected.circuitId!==stop.circuitId)pick(stop.jobs[0]);
  }
  function action(){
   const here=matchesTour(selected,choice());
   const disabled=here&&get(launch[selected.mode])?.disabled;
   go.disabled=!!disabled;
   go.textContent=disabled?'正在载入…':here?({solo:'开始计时赛',rivals:'与 AI 竞速',practice:'进入练习'})[selected.mode]+'  →':'切换到目标  →';
  }
  function pick(job){
   selected=job;
   stageIndex=TOUR_STOPS.findIndex(s=>s.circuitId===job.circuitId);
   const stop=TOUR_STOPS[stageIndex],art=routeArt(job.circuitId,job.layout==='grand'?'grand':undefined);
   for(const [i,{row}] of rows.entries())row.setAttribute('aria-pressed',String(i===stageIndex));
   for(const [i,j] of stop.jobs.entries()){
    const {button,medal,heading,context,best}=tasks[i],fact=s.medals[j.id];
    button.setAttribute('aria-pressed',String(j.id===job.id));
    button.dataset.done=fact?'yes':'no';
    medal.textContent=levels[i];
    heading.textContent=goal(j);
    context.textContent=(j.section?'':j.title+' · ')+requirements(j,catalog);
    best.textContent=fact?'已获'+levels[i]+'章':j.id===job.id?'当前目标':'';
    if(fact)add(best,'b','',formatTime(fact.seconds));
   }
   const {accent,tag:caption}=ROUTE_CHARACTER[stop.circuitId];
   stage.style.setProperty('--route-ink',accent);
   tag.textContent=pad(stageIndex+1)+'  /  '+caption;
   title.textContent=nameOf(catalog,job.circuitId);
   const score=s.scores[job.circuitId+':'+job.layout]??0;
   info.textContent=(job.layout==='grand'?'长线':'经典线')+' · '+formatDistance(art.length)+' · 最高技术分 '+score;
   figure.replaceChildren(routeGlyph(document,art,{detail:true}));
   tip.textContent=guidance(job);
   action();
  }
  function show(fromResult){
   returning=fromResult;s=book.snapshot();
   grade.textContent=s.grade;
   progress.textContent='';
   add(progress,'b','',s.count+' / '+s.total);
   add(progress,'span','','徽章');
   add(progress,'b','',s.score);
   add(progress,'span','','技术分');
   pursuit.textContent=s.next?'晋升'+s.next.title+'还需 '+[
    s.next.medals>s.count?(s.next.medals-s.count)+' 枚徽章':'',
    s.next.score>s.score?(s.next.score-s.score)+' 技术分':''].filter(Boolean).join(' 和 '):'巡游大师 · 已达最高等级';
   rules.textContent=s.persistent?'挑战任选，复位后须重开。各布局只取最高技术分。':'存储不可用，进度仅在本页保留。';
   for(const [i,{row,marks}] of rows.entries()){
    const {circuitId,jobs}=TOUR_STOPS[i];
    let count=0;
    jobs.forEach((j,n)=>{const earned=!!s.medals[j.id];marks[n].dataset.done=earned?'yes':'no';if(earned)count++;});
    row.setAttribute('aria-label',nameOf(catalog,circuitId)+'，已获 '+count+' 枚徽章');
   }
   pick(selected);
   panel.showModal();
   reveal();
   tasks[selected.tier].button.focus({preventScroll:true});
   resize?.observe(main);
   watch.observe(get('hud'),{attributes:true,attributeFilter:['disabled'],subtree:true});
  }
  function reveal(){
   if(stations.scrollHeight>stations.clientHeight)rows[stageIndex].row.scrollIntoView({block:'nearest',inline:'nearest'});
   tasks[selected.tier].button.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(reveal):null;
  const watch=new MutationObserver(action);
  panel.addEventListener('close',()=>{if(!panel.open){watch.disconnect();resize?.disconnect();}});
  panel.addEventListener('keydown',event=>{
   event.stopPropagation();
   if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
   event.preventDefault();
   const stop=stations.contains(event.target);
   const move=(i,n)=>event.key==='Home'?0:event.key==='End'?n-1:(i+n+(event.key==='ArrowUp'?-1:1))%n;
   if(event.key==='ArrowLeft')rows[stageIndex].row.focus();
   else if(event.key==='ArrowRight')(stop||go.disabled?tasks[selected.tier].button:go).focus();
   else if(stop){pickStation(move(stageIndex,rows.length));rows[stageIndex].row.focus();}
   else{pick(TOUR_STOPS[stageIndex].jobs[move(selected.tier,3)]);tasks[selected.tier].button.focus();}
  });
  go.addEventListener('click',()=>{
   const job=selected;
   const here=matchesTour(job,choice());
   if(here&&get(launch[job.mode]).disabled)return;
   panel.close();
   if(returning)onMenu();
   if(here){
    pinned=job;prepare(job);get(launch[job.mode]).click();
   }else{
    pendingId=job.id;
    try{window.sessionStorage.setItem(intentKey,pendingId);}catch{}
    onSelect(tourTarget(job,choice()));
   }
  });
  return {show};
 }
 entry?.addEventListener('click',()=>open());
 result?.addEventListener('click',()=>open(true));
 function refresh(){
  // A change of layout/weather can navigate, a car swap can stay in-page.
  // Re-open the same challenge after either handoff for explicit confirmation.
  if(arrive())open();
  else{book.refresh();paint();}
 }
 refresh();
 return {...book,refresh,snapshot:()=>({...book.snapshot(),goal:target().id}),
  finish(d){const value=book.finish(d);paint();return value;},
  leave(d){const value=book.leave(d);paint();return value;}
 };
}
