import {weatherLabel} from '../weather/weather-profile.mjs';
import {routeNote} from '../catalog/tour-profile.mjs';
import {grandRoute} from '../../assets/track/grand-routes.mjs';
import {formatTime} from '../race/race.mjs';
import {PRACTICE_SECTIONS} from '../race/practice.mjs';
import {readSelection,selectionHref} from '../app/selection.mjs';
import {connectSetup} from './setup-panel.mjs';
import {routeArt,formatDistance,branchLegend} from './tour-graphics.mjs';
import {connectJunctionCue,toGate} from './junction-cue.mjs';
import {junctions} from '../../assets/track/junction-guide.mjs';
import {makeMap} from './route-map.mjs';
import {createRoadBook,mountainReadout} from './road-profile.mjs';
import {createRevCounter} from './rev-counter.mjs';
import {connectTouchDriving} from './touch-driving.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const pct=(v)=>clamp(Number.isFinite(v)?v:0,0,1);
const pad=(v)=>String(v).padStart(2,'0');
const seconds=(v)=>Number.isFinite(v)&&v>=0?formatTime(v):'—';
const displays=['full','compact','hidden'],displayLabels={full:'完整',compact:'精简',hidden:'隐藏'};
const activityName={solo:'单圈计时',rivals:'四车竞速',practice:'单弯练习'};

const preferenceKeys={display:'coast-gt-instruments',motion:'coast-gt-motion'};
const allow=(value,list,fallback)=>list.includes(value)?value:fallback;
const namedSurface={asphalt:'柏油',road:'柏油',gravel:'碎石',grass:'草地',sand:'沙地',dirt:'砂土',shoulder:'路肩'};
const bayinSection={asphalt:'草原高速',wornAsphalt:'河谷起伏',gravel:'砂石拉力',packedGravel:'峡谷连续弯',chipSeal:'九曲十八弯'};
const bayinSurface={asphalt:'柏油',wornAsphalt:'旧柏油',gravel:'松散砂石',packedGravel:'压实砂石',chipSeal:'粗粒封层'};
const trackSurface={wornAsphalt:'旧柏油',packedGravel:'压实砂石',chipSeal:'粗粒封层'};
const impactCopy={rock:'撞到岩石',trunk:'撞到树干',pole:'撞到立柱',building:'碰到建筑',stone:'碰到石墙',masonry:'碰到石墙',wall:'碰到石墙',steel:'擦到钢护栏',rail:'擦到钢护栏',
  rival:'与对手接触',traffic:'与对手接触',car:'与对手接触'};
const steeringOptions={
  smooth:['steerSmooth','方向输入更缓，适合高速和长弯。'],
  balanced:['steerBalanced','平衡转向速度与稳定性。'],
  sharp:['steerSharp','方向响应更快，适合发卡弯和反打。'],
};

// Use unwrapped race progress, not distance between world positions. Adjacent
// switchbacks can be metres apart spatially while the drivers are far apart.
export function gridInterval(standings,network=false){
  const rows=Array.isArray(standings)?standings:[],i=rows.findIndex(e=>e.id==='player');
  if(i<0||rows.length<2)return ['前车距离','—'];
  const lead=i===0,me=rows[i],other=rows[lead?1:i-1],label=lead?'领先后车':'距前车';
  if(other.done&&!me.done)return [label,'已完赛'];
  if(me.done||!Number.isFinite(me.progress)||!Number.isFinite(other.progress))return [label,'—'];
  const diff=lead?me.progress-other.progress:other.progress-me.progress;
  return [network?(lead?'折算领先':'折算落后'):label,Math.round(Math.max(0,diff))+' m'];
}
function labelFromCourse(track,s){const f=Number.isFinite(s)?Math.max(0,s/track.length):0;return track.segmentAt?.(s)?.label??['草原高速','河谷起伏','砂石拉力','峡谷连续弯','九曲十八弯'][Math.min(4,Math.floor(f*5))];}
export function vehicleFallbackCopy(requested,actual,base=false){
 if(requested.id!==actual.id)return requested.shortLabel+' 未能载入，本次使用 '+actual.shortLabel+(base?' 的基础外观。':'。');
 if(base)return requested.shortLabel+' 的精细车模未能载入，本次使用同车型的基础外观。';
 return '';
}
export function createHUD({tuned=false,installed,catalog,onSelect,onPreview,carId:actualCarId,carFallback=false,track,onStart,onPause,onReset,onView,onMute,onSteering,onRoadSteering,roadSteering=true,onRivals,onPractice,onMenu,onReducedEffects,reducedEffects=false,steering='balanced',onCoach,coachMode='practice'}){
  const doc=document,hub=doc.getElementById('hud');
  if(!hub)throw Error('Coastline UI: missing #hud');
  const refs=Object.fromEntries(Array.from(hub.querySelectorAll('[id]'),e=>[e.id,e]));
  const el=k=>refs[k],put=(k,value)=>{
    const e=refs[k];if(!e)return;
    const text=String(value),node=e.firstChild;
    if(node?.nodeType===3&&node===e.lastChild){
      if(node.data!==text)node.data=text;
    }else if(e.textContent!==text)e.textContent=text;
  };
  const show=(element,visible)=>{
    const hidden=!visible;
    if(element.hidden!==hidden)element.hidden=hidden;
  };
  const fillSteps=Object.create(null);
  function fill(k,value,precision=1000){
    const step=Math.round(value*precision)/precision;
    if(fillSteps[k]===step)return;
    fillSteps[k]=step;
    el(k).style.transform='scaleX('+step+')';
  }
  const say=s=>put('statusLive',s);
  let switchCar;
  let circuitTitle=track?.name||'当前赛道';
  if(catalog){
    const selection=readSelection(catalog,window.location?.search||'');
    const requestedCarId=selection.carId;
    if(actualCarId&&catalog.cars.some(c=>c.id===actualCarId))selection.carId=actualCarId;
    const circuit=catalog.circuit(selection.circuitId),car=catalog.car(selection.carId),initialWeather=selection.weather??'clear';
    const alternate=selection.scene==='mesa'?null:grandRoute(circuit.id);
    const grand=alternate&&track?.layout==='grand';
    if(grand)selection.layout='grand';else delete selection.layout;
    hub.dataset.dial=car.id==='930'||car.id==='f40'?'analog':'digital';hub.dataset.route=circuit.id;
    hub.dataset.layout=grand?'grand':'classic';
    hub.dataset.routeChoices=String(!!track?.routeChoices);
    hub.dataset.weather=initialWeather;
    hub.dataset.time=circuit.id==='city'||circuit.id==='akina'&&selection.time!=='day'?'night':'day';
    put('seriesLabel',selection.scene==='mesa'?'FRUITA · UTAH':grand?'GRAND ROUTE':'TOURING SERIES');
    const conditions=weatherLabel(initialWeather,selection.weatherSeed);
    put('eventWeather',circuit.id==='akina'?(selection.time==='day'?'白天':'夜间')+' · '+conditions.split(' / ')[0]:conditions);
    circuitTitle=grand?alternate.localName:circuit.id==='akina'&&selection.time==='day'?'秋名山':circuit.localName;
    document.title='Coastline GT · '+circuitTitle;
    put('eventCircuit',circuitTitle);put('eventCar',car.shortLabel+(tuned?' · 改装':'')+(selection.grip==='wheel'?' · 四轮':''));
    put('routeCharacter',routeNote(circuit.id,grand&&alternate));
    const fallbackText=vehicleFallbackCopy(catalog.car(requestedCarId),car,carFallback);
    if(fallbackText&&el('setupWarning')){
      put('setupWarning',fallbackText);el('setupWarning').hidden=false;
    }
    // A retrofit keeps the original circuit masthead. Its chosen layout
    // and shortcut count are already shown in the event line below it.
    const name=grand&&alternate.branches?.length?alternate.name:circuit.name;
    const words=name.split(/\s+/),last=words.pop()||name;
    put('routeTitleLead',words.join(' '));put('routeTitleTail',last);
    if(el('routeTitleLead'))el('routeTitleLead').hidden=!words.length;
    const routeIndex=catalog.circuits.findIndex(e=>e.id===circuit.id);
    put('circuitIndex','CIRCUIT '+pad(routeIndex+1)+' / '+pad(catalog.circuits.length));
    doc.getElementById('world')?.setAttribute('aria-label',circuitTitle+'驾驶画面，按 Esc 暂停');
    el('garageLink')?.setAttribute('href',selectionHref(catalog,selection,'garage'));
    const variantLink=el('routeLayoutLink');
    if(variantLink)variantLink.hidden=!alternate;
    const variantBadge=el('eventLayout');
    if(variantBadge)variantBadge.hidden=!alternate;
    if(alternate&&variantLink){
      const target=grand?undefined:'grand',targetArt=routeArt(circuit.id,target);
      variantLink.setAttribute('href',selectionHref(catalog,{...selection,layout:target}));
      put('routeLayoutAction',grand?'切回经典线':circuit.id==='akina'?'双岭长线':'驾驶长线');
      put('routeLayoutDistance',formatDistance(targetArt.length));
      put('eventLayoutName',grand?'长线':'经典线');
      put('eventMobileLength',formatDistance(track.length));
    }
    const qualityLink=el('mesaQuality');
    if(qualityLink){
      const query=new URLSearchParams(qualityLink.getAttribute('href')?.split('?')[1]);
      if(grand)query.set('layout','grand');else query.delete('layout');
      qualityLink.setAttribute('href','./?'+query);
    }
    const fitted=el('setupDialog')&&connectSetup(doc,el,put,catalog,selection,installed,onSelect,onPreview);
    switchCar=(current,setup,next)=>{
      for(const key of Object.keys(selection))delete selection[key];
      Object.assign(selection,next,{carId:current.id});
      fitted?.(setup);
      hub.dataset.dial=current.id==='930'||current.id==='f40'?'analog':'digital';
      put('eventCar',current.shortLabel+(setup?.stock===false?' · 改装':'')+(selection.grip==='wheel'?' · 四轮':''));
      el('garageLink')?.setAttribute('href',selectionHref(catalog,selection,'garage'));
      if(alternate&&variantLink)variantLink.setAttribute('href',selectionHref(catalog,{...selection,layout:grand?undefined:'grand'}));
      if(qualityLink){
        const quality=new URLSearchParams(qualityLink.getAttribute('href').split('?')[1]).get('quality');
        qualityLink.setAttribute('href',selectionHref(catalog,{...selection,quality}));
      }
      say('已换车 · '+current.label);
    };
  }
  const chainLabels={line:'精准过弯',drift:'漂移',speed:'极速巡航',near:'贴栏飞驰',air:'腾空',wreck:'破坏物',bank:'已结算',lost:'连击中断'};let lastStage='',stageStart=0,lastChainSerial=-1,chainUntil=0;
  const overlay=el('overlay'),cockpit=hub.querySelector('.cockpit'),edge=hub.querySelector('.edge-alert');
  const pages={menu:hub.querySelector('.index-menu'),paused:hub.querySelector('.index-pause'),finished:hub.querySelector('.index-finish')};
  const stageIds={menu:'screenTitle',paused:'pauseTitle',finished:'finishTitle'};
  const lastData=Object.create(null);
  let mode='menu',lastGate=-1,lastView='',lastMute=null,toastEnd=0,toast='',hadImpact=0,postCount=0,splitTime=null;
  let underWrong=0,wrongUntil=0,lastOnCourse=true,steeringMode='',driftUntil=0,driftPeak=0,driftState='';
  let nitroState='',nitroPercent=-1,progressReading=-1,settingEffects=null,lastSequence='',previousBest=null;
  // This writes only two visual preferences. Session state and all timing/ghost
  // stores use the established race keys and remain independent of settings.
  const motionMedia=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const read=k=>{try{return window.localStorage?.getItem(k)}catch{return null}};
  const save=(k,v)=>{try{window.localStorage?.setItem(k,v)}catch{}};
  const labelButtons={full:'hudFull',compact:'hudCompact',hidden:'hudHidden'};
  const motionButtons={auto:'motionAuto',calm:'motionCalm',full:'motionFull'};
  let displayMode=allow(read(preferenceKeys.display),displays,'full');
  let motionMode=allow(read(preferenceKeys.motion),Object.keys(motionButtons),'auto');
  const hideLabels={full:'标准仪表：计时、路线和车况全部显示。',compact:'精简仪表：保留计时、检查点、车速、档位和氮气。',hidden:'隐藏驾驶仪表，不隐藏提示或触控。'};
  function setDisplay(value,persist=false,speak=false){
    displayMode=allow(value,displays,'full');hub.dataset.instrument=displayMode;hub.dataset.clean=displayMode==='hidden'?'yes':'no';
    const b=el('displayBtn'),info=displayMode==='hidden'?'恢复驾驶仪表 · H':'隐藏'+displayLabels[displayMode]+'仪表 · H';
    b.setAttribute('aria-pressed',String(displayMode==='hidden'));b.setAttribute('aria-label',info);b.title=info;
    for(const [value,id] of Object.entries(labelButtons))el(id)?.setAttribute('aria-pressed',String(displayMode===value));
    put('hudTuneHelp',hideLabels[displayMode]+' 按 H 切换。');
    if(persist)save(preferenceKeys.display,displayMode);
    if(speak)say('仪表 · '+displayLabels[displayMode]);
  }
  function setMotion(value,persist=false){
    motionMode=allow(value,Object.keys(motionButtons),'auto');
    const calm=motionMode==='calm'||(motionMode==='auto'&&(motionMedia?.matches??reducedEffects));
    hub.dataset.motion=calm?'reduced':'full';
    for(const [name,id] of Object.entries(motionButtons))el(id)?.setAttribute('aria-pressed',String(motionMode===name));
    put('motionTuneHelp',motionMode==='auto'?'跟随系统；当前'+(calm?'减少动态效果。':'为完整效果。'):calm?'减少车速镜头扩张、粒子和闪烁。驾驶物理不变。':'显示完整镜头和粒子效果。');
    if(persist)save(preferenceKeys.motion,motionMode);
    if(calm!==settingEffects){settingEffects=calm;onReducedEffects?.(calm);}
  }
  // H and the header button hide and restore the last chosen arrangement;
  // compact remains an explicit pause-menu preference, not a surprise toggle.
  let visibleMode=displayMode==='compact'?'compact':'full';
  function toggleClean(){
    if(mode!=='drive')return;
    if(displayMode==='hidden')setDisplay(visibleMode,true,true);
    else {visibleMode=displayMode;setDisplay('hidden',true,true);}
  }
  el('displayBtn').addEventListener('click',toggleClean);
  for(const [value,id] of Object.entries(labelButtons))el(id)?.addEventListener('click',()=>{if(mode==='paused'){if(value!=='hidden')visibleMode=value;setDisplay(value,true);}});
  for(const [value,id] of Object.entries(motionButtons))el(id)?.addEventListener('click',()=>{if(mode==='paused')setMotion(value,true);});
  const motionHover=()=>{if(motionMode==='auto')setMotion('auto');};
  motionMedia?.addEventListener?.('change',motionHover);
  if(!motionMedia?.addEventListener)motionMedia?.addListener?.(motionHover);
  setDisplay(displayMode);setMotion(motionMode);
  const cornerMode=el('cornerMode');
  if(cornerMode){
    const explain=()=>put('cornerModeHelp',({
      auto:'比赛只在需要明显减速时提示。练习会预报每个弯。',
      practice:'单弯练习显示弯向、距离和建议速度。',
      all:'每场都预报弯向和建议速度。油门和刹车由你控制。',
      off:'关闭弯前提示，保留岔路和安全提醒。'
    })[cornerMode.value]);
    cornerMode.value=coachMode;
    explain();
    cornerMode.addEventListener('change',()=>{explain();onCoach?.(cornerMode.value);});
  }
  function paintCorner(note){
    const box=el('cornerNote');if(!box)return;
    show(box,!!note);if(!note)return;
    if(box.dataset.phase!==note.phase)box.dataset.phase=note.phase;
    const left=note.direction==='left',dir=left?'左':'右';
    put('cornerDirection',left?'↖':'↗');
    const turn=/^(缓弯|中速弯|紧弯|发卡弯|连续弯)$/.test(note.label)?dir+note.label:dir+'弯';
    put('cornerInstruction',note.phase==='brake'?'刹车 · '+turn:turn);
    put('cornerDistance',note.distance+' m');
    put('cornerSpeed','建议 '+note.recommended+' km/h');
  }
  // Keep Enter on native links outside the page-wide driving shortcuts.
  for(const id of ['garageLink','routeLayoutLink','mesaLink','mesaQuality']){
    el(id)?.addEventListener('keydown',e=>{if(e.key==='Enter'||e.code==='Enter')e.stopPropagation();});
  }
  // A <summary> is natively keyboard-operable. Keep its Enter/Space out of
  // the page-wide driving shortcuts without preventing its default action.
  el('guideToggle')?.addEventListener('keydown',e=>{if(e.key==='Enter'||e.code==='Enter'||e.code==='Space'||e.key===' ')e.stopPropagation();});
  let lastLaunch='startBtn';
  const focusLaunch=()=>{const preferred=el(lastLaunch),target=preferred&&!preferred.disabled?preferred:el('startBtn');target?.focus();};
  const sectionSelect=el('bendPreset'),launchIds={solo:'startBtn',rivals:'raceAiBtn',practice:'practiceBtn'};
  const sections=Array.isArray(track.practiceSections)?track.practiceSections:PRACTICE_SECTIONS;
  if(sectionSelect){
    sectionSelect.textContent='';
    for(const section of sections){
      const opt=doc.createElement('option');opt.value=section.id;opt.textContent=section.name;sectionSelect.appendChild(opt);
    }
    sectionSelect.value=sections[0]?.id??'';
    sectionSelect.disabled=typeof onPractice!=='function';
    const describe=()=>{const s=sections.find(v=>v.id===sectionSelect.value);if(s)put('practiceDistance',Math.round(s.end-s.start)+' 米 · 可反复练');};
    sectionSelect.addEventListener('change',describe);describe();
  }
  for(const id of ['soloBtn','pauseMenuBtn'])el(id)?.addEventListener('click',()=>onMenu?.());
  const clearError=()=>{const e=el('modeError');if(e)e.hidden=true;};
  const practice=el('practiceBtn');
  if(practice&&typeof onPractice==='function'){practice.disabled=false;practice.addEventListener('click',()=>{if(mode!=='menu')return;clearError();lastLaunch='practiceBtn';onPractice(el('bendPreset')?.value);});}
  const ai=el('raceAiBtn');
  if(ai&&typeof onRivals==='function'){
    ai.disabled=false;
    ai.addEventListener('click',async()=>{
      if(ai.disabled||mode!=='menu')return;
      clearError();lastLaunch='raceAiBtn';ai.disabled=true;ai.textContent='载入中…';ai.setAttribute('aria-busy','true');
      try{await onRivals(el('rivalPace')?.value);}
      catch(err){console.warn(err);if(mode==='menu'){put('modeError','对手载入失败。可重试，或先跑计时赛。');if(el('modeError'))el('modeError').hidden=false;}}
      finally{ai.disabled=false;ai.textContent='与 AI 竞速';ai.setAttribute('aria-busy','false');}
    });
  }
  window.addEventListener('keydown',e=>{
    if(e.code!=='KeyH'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||mode!=='drive')return;
    e.preventDefault();toggleClean();
  });
  const now=()=>performance.now();
  let advisory=false;
  const toastFor=(text,ms=1100,optional=false)=>{
    if(optional&&!advisory&&now()<toastEnd)return;
    toast=text;toastEnd=now()+ms;advisory=optional;
  };
  function chooseSteering(value){
    if(value===steeringMode||!Object.hasOwn(steeringOptions,value))return;
    steeringMode=value;
    for(const [name,[id]] of Object.entries(steeringOptions))el(id).setAttribute('aria-pressed',String(name===value));
    steeringDescription();
  }
  function steeringDescription(){
    const note=roadSteering?'持续按键只限制过量转向，手刹漂移时退出。':'按键保留全舵量，适合自主控制切弯。';
    put('steeringHelp',steeringOptions[steeringMode][1]+(onRoadSteering?note:''));
    const control=el('roadSteer');
    if(control&&onRoadSteering){
      control.setAttribute('aria-pressed',String(roadSteering));
      put('roadSteer','键盘弯道辅助 · '+(roadSteering?'开':'关'));
    }
  }
  if(typeof onSteering==='function'){
    chooseSteering(Object.hasOwn(steeringOptions,steering)?steering:'balanced');
    el('steeringTune').hidden=false;
    el('roadSteer')?.addEventListener('click',()=>{
      if(mode!=='paused'||!onRoadSteering)return;
      roadSteering=!roadSteering;onRoadSteering(roadSteering);steeringDescription();
    });
    for(const [value,[id]] of Object.entries(steeringOptions)){
      el(id).addEventListener('click',()=>{
        if(mode!=='paused'||steeringMode===value)return;
        onSteering(value);chooseSteering(value);lastData.steering=value;
      });
    }
  }
  const {touch,clear}=connectTouchDriving(hub,doc,window,()=>mode==='drive');
  const tracks=Number.isFinite(track.length)?(track.length/1000).toFixed(2):'—';
  const gateNumber=track.checkpoints?.length||0;
  put('eventLength',tracks);put('eventGates',pad(gateNumber));put('startText','开始计时赛');el('startBtn').disabled=false;
  const map=makeMap(track,el);
  const slope=track.circuitId==='akina'?mountainReadout(track):null;
  const branches=junctions(track),cue=connectJunctionCue(track,el,put,say);
  if(branches.length){
    put('eventLengthLabel','主路');
    if(el('eventLayout'))el('eventLayout').hidden=false;
    const version=track.layout==='grand'?'长线 · ':grandRoute(track.circuitId)?'经典线 · ':'';
    put('eventLayoutName',version+branches.filter(e=>!e.deadEnd).length+' 条捷径');
    put('eventMobileLength','主路 '+formatDistance(track.length));
  }
  branchLegend(doc,el('surveyJunctions'),branches,!!slope||track.circuitId==='alpine');
  const revCounter=createRevCounter(el);
  const roadBook=createRoadBook(track,el,map,circuitTitle);
  el('openRoadBook')?.addEventListener('click',()=>{
    if(mode!=='drive'||typeof onPause!=='function')return;
    onPause();
    if(mode==='paused'&&!el('roadBook').hidden){
      el('roadBook').scrollIntoView({block:'center'});
      el('roadCursor').focus({preventScroll:true});
    }
  });
  el('returnToTiming')?.addEventListener('click',()=>{
    overlay.scrollTop=0;
    el(mode==='paused'?'resumeBtn':'againBtn').focus({preventScroll:true});
  });
  const events={
    startBtn:onStart,againBtn:onStart,restartBtn:onStart,resumeBtn:onPause,pauseBtn:onPause,
    viewBtn:onView,soundBtn:onMute,resetBtn:onReset
  };
  for(const [id,fn] of Object.entries(events)){
    el(id).addEventListener('click',e=>{e.preventDefault();if(id==='startBtn'){clearError();lastLaunch='startBtn';}if(fn)fn();});
  }
  function paceName(d){return ({club:'入门',sport:'标准',pro:'高手'}[d.rivalPace]??'标准');}
  function raceTitle(d){return d.practice?.name??(d.raceMode==='rivals'?'四车竞速 · '+paceName(d):'单圈计时');}
  function mapWindow(d){
    const p=d.practice;if(!p)return null;
    return Number.isFinite(p.start)&&Number.isFinite(p.end)?p:null;
  }
  const detail=(d)=>{
    put('pauseTime',seconds(d.time||0));
    const rivals=d.raceMode==='rivals',practice=d.practice;
    // These time trials commit to a record group at each physical fork.
    // A null baseline means the chosen line has no record yet, even if
    // there was a main-road best when the car was on the starting grid.
    const line=d.raceMode==='solo'&&d.lapLine;
    const baseline=line&&d.lapPreviousBest!==undefined?d.lapPreviousBest:previousBest;
    put('pauseTimeLabel',practice?'路段用时':'本圈用时');
    put('guideReset','按 R、手柄 X 或点右上角复位。'+(practice?'回到弯前重新计时。':'回到安全位置，计时继续。'));
    put('restartBtn',practice?'从弯前重来':rivals?'重新发车':'从起点再来');
    put('againText',practice?'再练这个弯':rivals?'再赛一场':'再跑一圈');
    put('pauseActivity',raceTitle(d));put('pauseCPLabel',practice?'训练进度':rivals?'当前名次':'已过检查点');
    put('pauseCP',practice?Math.round(100*pct(d.lapProgress))+'%':rivals?(d.rank??'—')+' / '+(d.standings?.length||4):(d.checkpoint??0)+' / '+(d.checkpointTotal??gateNumber));
    put('finishTime',seconds(d.time));put('finishTimeLabel',practice?'通过用时':'本圈用时');
    if(practice){
      put('finishBestLabel','弯中最高速度');
      put('finishBest',Number.isFinite(practice.peakSpeed)&&practice.peakSpeed>0?Math.round(practice.peakSpeed)+' km/h':'—');
    }else if(rivals){
      put('finishBestLabel','完赛名次');put('finishBest',(d.rank??'—')+' / '+(d.standings?.length||4));
    }else if(d.newBest&&!Number.isFinite(baseline)){
      put('finishBestLabel','已过检查点');put('finishBest',(d.checkpoint??0)+' / '+(d.checkpointTotal??gateNumber));
    }else{
      put('finishBestLabel',d.newBest?'此前最佳':line?'同线最佳':'个人最佳');put('finishBest',seconds(d.newBest?baseline:d.best));
    }
    if(el('finishDiagnostics'))el('finishDiagnostics').hidden=!practice;
    if(practice){put('finishApex',Number.isFinite(practice.apexKmh)?Math.round(practice.apexKmh)+' km/h':'—');put('finishDrift',Number.isFinite(practice.peakAngle)?Math.round(practice.peakAngle)+'°':'—');put('finishContact',practice.contact?'有碰撞':'无碰撞');}
    const tour=el('finishTelemetry');if(tour){tour.hidden=mode!=='finished'||!d.telemetry;if(d.telemetry){put('finishPeakSpeed',Math.round(d.telemetry.peak)+' km/h');put('finishRailHits',Math.round(d.telemetry.contacts??d.telemetry.rail));put('finishDriftTime',d.telemetry.drift.toFixed(1)+' s');put('finishOffroadTime',d.telemetry.offroad.toFixed(1)+' s');}}
    put('finishWeather',weatherLabel(d.weather,d.weatherSeed));const sf=el('finishSkill');if(sf){sf.hidden=!d.skill||practice;sf.textContent=d.skill?'技术分 '+Math.round(d.skill.total)+' · 最佳连击 '+Math.round(d.skill.best):'';}
    let practiceCopy=practice?practice.name+' · 成绩不计入单圈纪录':'';
    const run=practice?.result;
    if(mode==='finished'){
      const title=practice?(run?.status==='unranked'?'未计成绩':run?.status==='improved'?'路段新纪录':'练习完成'):
        rivals?(d.rank===1?'赢得比赛':'比赛结束'):d.newBest?'个人新纪录':'单圈完成';
      put('finishTitle',title);
      put('finishContext',activityName[d.raceMode]+'  /  '+(practice?.name??circuitTitle));
      pages.finished.dataset.result=run?.status==='unranked'?'unranked':'complete';
    }
    if(run){
      const signed=sec=>(Math.abs(sec)<.0005?'±':sec<0?'−':'+')+Math.abs(sec).toFixed(3)+' s';
      if(run.status==='unranked')practiceCopy=({contact:'发生碰撞',offroad:'超出赛道',skip:'未连续过弯'}[run.reason]||'本次未计入')+'，不计路段最佳';
      else if(run.status==='baseline')practiceCopy='首次干净过弯已记录。再跑可对比出弯用时。';
      else practiceCopy='比上次最佳 '+signed(run.delta)+' · 弯心到出口 '+signed(run.exitDelta)+' · 最佳 '+seconds(run.best);
    }
    const gap=Number.isFinite(d.best)?Math.max(0,d.time-d.best):null;
    const recordCopy=Number.isFinite(baseline)?'比此前最佳快 '+(baseline-d.time).toFixed(3)+' s':
      line?'首次记录这条线路':'下一圈可与本圈幽灵车同场。';
    const bestLabel=line?'同线最佳':'个人最佳';
    const soloCopy=d.newBest?recordCopy:gap===null?'单圈计时':gap<.0005?'追平'+bestLabel:'距'+bestLabel+' +'+gap.toFixed(3)+' s';
    put('resultText',practice?practiceCopy:rivals?paceName(d)+'对抗 · 一圈决胜':line?line+'  /  '+soloCopy:soloCopy);
    const board=el('gridBoard');
    if(board){board.hidden=!rivals||mode!=='finished';if(rivals&&mode==='finished'){
      const total=d.standings||[],rows=total.map((e,i)=>{
        // Positions are frozen at the player's finish. Branch progress is
        // in main-route metres, not physical distance still to be driven.
        const remaining=track.length-e.progress;
        const behind=remaining>0?(branches.length?'折算剩余 ':'距终点 ')+Math.ceil(remaining)+' m':'尚未完赛';
        return [e.name,e.done?seconds(e.time):behind,i,e.id==='player'];
      });
      const hash=rows.map(e=>e.join('·')).join('|');if(board.dataset.entries!==hash){
        board.dataset.entries=hash;board.textContent='';
        for(const [name,clock,i,player] of rows){
          const row=doc.createElement('li'),place=doc.createElement('span'),driver=doc.createElement('span'),stamp=doc.createElement('b');
          place.textContent=pad(i+1);place.className='result-pos';driver.textContent=name;driver.className='result-driver';stamp.textContent=clock;
          if(player)row.dataset.player='yes';row.append(place,driver,stamp);board.appendChild(row);
        }
      }
    }}
  };
  function sequence(d){
    const elSeq=el('startSequence');if(!elSeq||!Number.isFinite(d.countdown))return;
    const count=Math.min(3,Math.max(0,Math.ceil(d.countdown))),go=count===0&&d.time<.49&&d.time>=0;
    const active=mode==='drive'&&(count>0||go),key=active?count||'go':'idle';
    if(key===lastSequence)return;
    lastSequence=key;elSeq.hidden=!active;elSeq.dataset.step=String(key);
    if(active){put('startPhase',go?'出发':count);hub.dataset.countdownManaged='yes';}
    else hub.dataset.countdownManaged='no';
    if(key==='go')say('出发');
  }
  function controls(d){
    const p=el('inputRail');if(!p)return;
    const available=Number.isFinite(d.throttle)&&Number.isFinite(d.brake)&&Number.isFinite(d.steer);
    show(p,available);if(!available)return;
    fill('gasStrip',pct(d.throttle),100);
    fill('brakeStrip',pct(d.brake),100);
    // The signed transform is centred on neutral steering. The fixed meter
    // width stays out of the per-frame layout path.
    fill('steerStrip',clamp(d.steer,-1,1),100);
  }
  function updateSlide(d,t,speed){
    const intensity=typeof d.drift==='number'?pct(d.drift):(d.drift===true ? .58 : 0);
    const theta=Number.isFinite(d.driftAngle)?Math.abs(d.driftAngle)*180/Math.PI:undefined;
    const drifting=d.drifting??(intensity>.26);
    const brake=d.handbrake===true&&speed>9;
    if(d.impact>.12)driftUntil=0;
    else if(drifting){
      driftUntil=t+350;
      driftPeak=theta??driftPeak;
    }
    const live=t<driftUntil||brake;
    if(el('slidePlate').hidden!==!live)el('slidePlate').hidden=!live;
    if(!live)return;
    const state=t<driftUntil?'drift':'handbrake';
    if(state!==driftState){
      driftState=state;el('slidePlate').dataset.slide=state;
      put('slideName',state==='drift'?'DRIFT':'BRAKE');
    }
    // Signed body-to-travel angle uses positive yaw to the driver's
    // left. A positive steering input points right. Give advice only
    // on a developed slide, then acknowledge the driver's own catch.
    let prompt=state==='handbrake'?'手刹':'漂移';
    if(state==='drift'&&!brake&&speed>15&&theta!==undefined){
      if(!drifting||theta<6)prompt='回正';
      else if(theta>=10){
        const side=Math.sign(d.driftAngle);
        prompt=d.steer*side>.14?'反打中':side>0?'反打 →':'← 反打';
      }
    }
    put('slideCN',prompt);
    put('slideAngle',state==='drift'&&theta!==undefined?Math.round(drifting?theta:driftPeak)+'°':'');
    fill('slideBar',state==='handbrake'?1:Math.max(intensity,(driftUntil-t)/350*.13));
  }
  function updateNitro(d){
    if(!Number.isFinite(d.nitro))return;
    const panel=el('nitroReadout'),button=el('nitroBtn');
    show(panel,true);show(button,true);
    const reserve=pct(d.nitro), percent=reserve>0?Math.max(1,Math.round(reserve*100)):0;
    const charging=d.boostRecharge>0;
    const state=d.nitroActive?'active':reserve<=.0001?'empty':d.nitroLocked?'recovering':
      d.nitroHeld&&d.countdown===0?'blocked':charging?'charging':'ready';
    const wait=d.brake>.15?'松开刹车':d.handbrake?'松开手刹':d.speed<13?'先起步':!d.onCourse?'回到路面':d.manual&&d.rpm>=.97*d.redline?'请先升挡':'暂不可用';
    const label=state==='active'?'加速中':state==='blocked'?wait:state==='ready'?'氮气':state==='charging'?'回充中':
      d.nitroHeld?'松开恢复':charging?'恢复中':state==='empty'?'已耗尽':'冷却中';
    put('nitroState',label);
    if(state!==nitroState){
      nitroState=state;panel.dataset.state=state;button.dataset.state=state;
      if(state==='active')say('氮气加速中');
      else if(state==='empty')say('氮气已耗尽');
    }
    if(percent!==nitroPercent){nitroPercent=percent;put('nitroPercent',percent+'%');el('nitroMeter').setAttribute('aria-valuenow',String(percent));}
    fill('nitroBar',reserve);
  }
  function update(d={}){
    d=Object.assign(lastData,d);
    if(typeof onSteering==='function')chooseSteering(d.steering);
    const muted=!!d.muted;
    if(muted!==lastMute){
      lastMute=muted;el('soundIcon').setAttribute('href',muted?'#cg-muted':'#cg-sound');const b=el('soundBtn');b.setAttribute('aria-pressed',String(muted));b.setAttribute('aria-label',muted?'开启声音':'关闭声音');b.title=(muted?'开启':'关闭')+'声音 · M';
    }
    if(mode==='paused'||mode==='finished')detail(d);
    if(mode!=='drive')return;
    sequence(d);updateNitro(d);controls(d);cue?.(d);
    const event=d.raceMode??'solo';
    if(hub.dataset.event!==event)hub.dataset.event=event;
    if(launchIds[event])lastLaunch=launchIds[event];
    const reset=el('resetBtn');if(reset&&reset.dataset.practice!==String(!!d.practice)){
      reset.dataset.practice=String(!!d.practice);reset.title=d.practice?'重跑这一个弯 · R':'就近回赛道 · R';
      reset.setAttribute('aria-label',d.practice?'重跑这一个弯':'就近回赛道，计时继续');
    }
    const rank=el('gridRank'),withRivals=d.raceMode==='rivals';
    if(rank){
      show(rank,withRivals);
      if(el('positionLine'))show(el('positionLine'),withRivals);
      if(withRivals)put('gridRank',(d.rank??'—')+' / '+(d.standings?.length||4));
    }
    const spd=Math.abs(Number(d.speed)||0),rpm=clamp(Math.round(Number(d.rpm)||0),0,15000);
    put('speed',Math.round(spd));put('gear',d.gear==null||d.gear===0?'N':d.gear<0?'R':d.gear);put('rpmText',(d.manual?'M · ':'')+String(rpm)+' RPM'+(d.brakeFade>.01?' · 制动过热':d.activeAid?' · '+d.activeAid:''));
    const redline=Number.isFinite(d.redline)&&d.redline>=1000?d.redline:8650;
    if(displayMode==='full')revCounter(rpm,redline);
    put('liveMode',activityName[d.raceMode]??activityName.solo);
    // Before the last fork, the visible ghost can still represent another
    // compatible choice. Reserve "same line" for the committed result.
    const pace=withRivals?gridInterval(d.standings,branches.length>0):d.practice?['完成进度',Math.round(100*pct(d.lapProgress))+'%']:[d.lapLine?'参考圈速':'个人最佳',seconds(d.best)];
    put('paceLabel',pace[0]);put('lapTime',seconds(d.time||0));put('lapBest',pace[1]);
    const cp=clamp(Math.floor(d.checkpoint||0),0,d.checkpointTotal??gateNumber),total=Math.max(0,d.checkpointTotal??gateNumber);
    const ts=now();
    const cpUI=el('chainPlate'),sk=d.skill;
    if(cpUI){if(sk&&sk.serial!==lastChainSerial){lastChainSerial=sk.serial;chainUntil=sk.serial>0?ts+1500:0;}
      show(cpUI,!!sk&&(sk.active||ts<=chainUntil)&&event!=='practice'&&displayMode!=='hidden');
      if(sk){
        put('chainKind',chainLabels[sk.last]||'技术连击');
        put('chainPoints',Math.round(sk.active?sk.raw:sk.total));put('chainMultiplier','× '+sk.multi.toFixed(2));
        if(el('chainTime'))fill('chainTime',pct(sk.ttl/4));
        const state=sk.last||'idle';if(cpUI.dataset.state!==state)cpUI.dataset.state=state;
      }
    }
    const st=el('stageTelemetry');if(st){const route=track.circuitId;show(st,(route==='akina'||route==='bayin')&&displayMode==='full');
      if(!st.hidden&&slope){
        const reading=slope(d);
        put('stageLabel',d.gutter>.02?'内侧排水渠':reading.label);
        put('stageDetail',reading.height+' m 高程 · '+Math.round(Math.abs(d.driftAngle||0)*180/Math.PI)+'° 侧滑');
      }
      if(!st.hidden&&route==='bayin'){const info=typeof d.roadSegment==='object'?d.roadSegment:null,label=d.roadSectionName??info?.label??bayinSection[d.roadSegment]??labelFromCourse(track,d.s);if(lastStage!==label){lastStage=label;stageStart=d.time||0;if(d.countdown===0)toastFor('路段 · '+label,1200);}
        put('stageLabel',label);put('stageDetail',(bayinSurface[d.roadSurface]??'硬化路')+' · '+seconds((d.time||0)-stageStart));}
    }
    if(lastGate>=0&&cp>lastGate&&!d.practice) {
      const target=(track.checkpointNames||[])[cp-1];
      splitTime=Number.isFinite(d.splitTime)?d.splitTime:null;
      const sector=d.sector;
      const stamp=sector&&sector.number===cp?(sector.clean?(sector.improved?'最佳赛段':'干净赛段')+' · '+seconds(sector.seconds):'赛段未计入最佳'):null;
      toastFor(stamp||'已通过 · '+(target||'检查点 '+pad(cp)),stamp?2100:1250,true);say('已通过第 '+cp+' 个检查点'+(target?'，'+target:''));
    }
    const cname=String(d.camera||'追车'),lapPct=pct(d.lapProgress),part=mapWindow(d);
    if(lastView&&lastView!==cname)toastFor(cname+'视角',690,true);
    lastView=cname;lastGate=cp;map.mark(cp,part);
    if(displayMode==='full'||branches.length)map.draw(d.s,d.yaw,withRivals?d.standings:null,d);
    const label=(track.checkpointNames||[])[cp];
    put('timeLabel',d.practice?'路段用时':'本圈用时');
    put('liveSegment',d.practice?d.practice.name:cp>=total?'终点':label??'检查点 '+pad(cp+1));
    const wrapDistance=(a,b)=>((a-b)%(track.length||1)+(track.length||1))%(track.length||1);
    const gate=(track.checkpoints||[])[cp];
    const fallback=(1-lapPct)*(track.length||0);
    let remaining=d.practice?.remaining??(Number.isFinite(gate)&&Number.isFinite(d.s)?wrapDistance(gate,d.s):fallback);
    if(!d.practice&&Number.isFinite(gate)&&remaining>(track.length||0)*.65&&d.s>gate+2)remaining=fallback;
    const sideRoad=d.branchId&&branches.find(e=>e.id===d.branchId);
    if(sideRoad&&!d.practice&&Number.isFinite(d.branchS))remaining=toGate(sideRoad,d.branchS,gate??track.length);
    const missed=Number.isFinite(d.missedGate)&&!d.routeBlocked;
    if(missed&&Number.isFinite(d.s))remaining=Math.min(wrapDistance(d.missedGate,d.s),wrapDistance(d.s,d.missedGate));
    put('distanceCaption',missed?'错过':d.practice||cp>=total?'距终点':'距检查点');
    put('gateLabel',d.practice?'练习路段':cp>=total?'终点':'检查点');
    put('gateCount',d.practice?'FINISH':cp>=total?'FINISH':pad(cp+1)+' / '+pad(total));
    put('distanceLeft',missed?'↶ '+Math.round(remaining)+' m':Number.isFinite(remaining)?(remaining>=1000?(remaining/1000).toFixed(2)+' km':Math.max(0,Math.round(remaining))+' m'):'—');
    const bar=el('routeProgress'),n=Math.round(lapPct*100);
    if(bar&&n!==progressReading){bar.setAttribute('aria-valuenow',String(n));progressReading=n;}
    fill('progressBar',lapPct);
    const split=el('splitRow');
    if(split){
      if(Number.isFinite(d.splitTime)&&!withRivals&&!d.practice)splitTime=d.splitTime;
      show(split,!d.practice&&!withRivals&&Number.isFinite(splitTime));
      const delta=d.splitDelta,compared=Number.isFinite(delta);
      const direction=!compared?'time':Math.abs(delta)<.0005?'even':delta<0?'ahead':'behind';
      if(split.dataset.delta!==direction)split.dataset.delta=direction;
      put('splitLabel',compared?'相对最佳':'到检查点');
      if(!split.hidden)put('lastSplit',compared?(Math.abs(delta)<.0005?'±':delta<0?'−':'+')+Math.abs(delta).toFixed(3)+' s':seconds(splitTime));
    }
    const surface=trackSurface[d.onCourse&&d.roadSurface]??namedSurface[d.surface]??'柏油',impact=pct(d.impact);
    put('surface',surface);put('cameraView',cname);
    if(d.weather==='dynamic'&&el('liveWeather')){
      show(el('liveWeather'),true);
      const sky=d.precipitation>.64?'大雨':d.precipitation>.035?'阵雨':d.fogBank>.32?'薄雾':d.cloudCover>.48?'阴':d.cloudCover>.09?'多云':'晴';
      put('liveSky',sky);
      const road=d.puddles>.58?'pools':d.wetness>.53?'wet':d.wetness>.08?'damp':'dry';
      const live=el('liveWeather');
      if(live.dataset.road!==road){
        live.dataset.road=road;
        put('liveWater',({pools:'积水',wet:'湿滑',damp:'潮湿',dry:'干地'})[road]);
      }
    }
    const onCourse=d.onCourse??(surface==='柏油');
    if(lastOnCourse&&!onCourse&&Number(d.countdown||0)<=0)toastFor('离开路面 · '+surface,900);
    lastOnCourse=onCourse;
    // A flexible post registers below the hard-impact threshold. Count the
    // actual breakaway once, without turning a light tap into a crash.
    const struckPost=d.postHits>postCount;
    postCount=d.postHits??0;
    if(struckPost||impact>.12&&(hadImpact<=.12||impact-hadImpact>.23)){
      const hardRail=impact>.5&&(d.impactType==='rail'||d.impactType==='steel');
      const notice=struckPost?'碰倒路桩':hardRail?'撞上护栏':impactCopy[d.impactType]??'发生擦碰';
      toastFor(notice+(d.practice?.contact?' · 本次不计最佳':''),d.practice?1400:820);
    }
    hadImpact=impact;
    if(d.wrongWay&&!sideRoad?.deadEnd){if(underWrong===0)underWrong=ts;if(ts-underWrong>380)wrongUntil=ts+250}
    else underWrong=0;
    const missedFinish=missed&&(d.practice||cp>=total);
    const action=touch.touchDriver?'点右上角复位':d.gamepad?'按手柄 X':'按 R';
    const recovery=d.practice?'错过练习终点 · '+action+' 重练':
      (missedFinish?'错过终点':'错过检查点')+' · 回头补过或'+action;
    const safety=d.routeBlocked?'路线中断 · 请用复位键返回检查点':
      missed?recovery:ts<wrongUntil?'逆向行驶 · 请调头':'';
    const otherLine=sideRoad&&d.cornerHint?.branchId!==d.branchId;
    const note=otherLine||el('startSequence')?.hidden===false?null:d.cornerHint;
    // A split or camera announcement can occupy the whole braking zone.
    // Let requested pace notes take over. Retain incidents and recovery.
    if(advisory&&note)toastEnd=0;
    const message=safety||(ts<toastEnd?toast:'');
    paintCorner(message?null:note);
    if(reset&&reset.dataset.recovery!==String(missed||!!d.routeBlocked)){
      reset.dataset.recovery=String(missed||!!d.routeBlocked);
      if(missed)say(recovery);
    }
    put('caution',message);const warning=el('caution');
    const severity=safety?'critical':'info',opacity=String(settingEffects?0:Math.round(Math.min(.45,impact)*100)/100);
    if(warning.dataset.severity!==severity)warning.dataset.severity=severity;
    if(edge.style.opacity!==opacity)edge.style.opacity=opacity;
    updateSlide(d,ts,spd);
  }
  function setMode(m,data){
    if(!['menu','drive','paused','finished'].includes(m))return;
    const from=mode;mode=m;hub.dataset.mode=m;
    if(m==='menu')clearError();
    for(const [id,page] of Object.entries(pages))page.hidden=id!==m;
    overlay.hidden=m==='drive';cockpit.hidden=m!=='drive';
    if(m!=='drive')overlay.setAttribute('aria-labelledby',stageIds[m]);
    // Previously this ran while the menu was still hidden. Move focus only
    // once the destination is visible; browser scrolls it into the sheet.
    if(m==='menu'&&from!=='menu')focusLaunch();
    if(m==='drive'){
      const fresh=from!=='paused'||(data?.time===0&&data.countdown>0);
      if(fresh){postCount=0;previousBest=data?.best??null;map.frame?.(mapWindow(data??lastData));}
      lastSequence='';
      if(fresh){paintCorner(null);lastGate=-1;lastView='';lastOnCourse=true;lastStage='';stageStart=0;lastChainSerial=-1;chainUntil=0;splitTime=null;underWrong=0;wrongUntil=0;toast='';toastEnd=0;hadImpact=0;driftUntil=0;driftPeak=0;driftState='';el('slidePlate').hidden=true;}
      if(from!=='drive')doc.getElementById('world')?.focus({preventScroll:true});
    }else {clear();lastSequence='';if(el('startSequence'))el('startSequence').hidden=true;hub.dataset.countdownManaged='no';}
    if(m!=='drive'){edge.style.opacity='0';paintCorner(null);}
    if(data)update(data);else if(m==='paused'||m==='finished')detail(lastData);
    roadBook(m,lastData);
    if(m==='paused'||m==='finished')overlay.scrollTop=0;
    if(m==='paused') {say('比赛暂停');el('resumeBtn').focus({preventScroll:true})}
    if(m==='finished'){say('比赛完成，用时 '+seconds(lastData.time));el('againBtn').focus({preventScroll:true})}
  }
  setMode('menu');return {touch,update,setMode,switchCar,recoveryNotice:(ok=true)=>{
    const message=ok?'已回到最近赛道 · 计时继续':'暂时没有安全位置 · 先让对手通过';
    toastFor(message,ok?1280:1550);say(message);
  }};

}
