// Real HUD event wiring, using a tiny focus-aware DOM. No browser or fake FPS claims.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHUD,gridInterval} from '../../src/presentation/ui.mjs';
import {PRACTICE_SECTIONS} from '../../src/race/practice.mjs';
import {GAME_CATALOG as catalog,GAME_PROVIDERS} from '../../src/catalog/game-catalog.mjs';
import * as T from '../../vendor/three/build/three.module.js';
import {readSelection,selectionHref} from '../../src/app/selection.mjs';
import {routeArt,formatDistance} from '../../src/presentation/tour-graphics.mjs';
import {grandRoute} from '../../assets/track/grand-routes.mjs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
const byId=new Map(),nodes=[],visible=e=>!!e&&!e.hidden&&(!e.parent||visible(e.parent));
class Bus{
  ls=new Map();
  addEventListener(k,f){let arr=this.ls.get(k);if(!arr)this.ls.set(k,arr=[]);arr.push(f);}
  fire(k,e={}){e={target:this,preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true},...e};for(const f of this.ls.get(k)||[])f.call(this,e);return e;}
}
class Element extends Bus{
  constructor(tag,id='',c='',parent=null,hidden=false){
    super();this.tagName=tag.toUpperCase();this.id=id;this.classes=c.split(' ');this.parent=parent;this.hidden=hidden;
    this.children=[];this.dataset={};this.style={};this.attr={};this.value='';this.disabled=false;this.text='';
    this.classList={toggle:()=>{}};if(id){assert.ok(!byId.has(id),'duplicate '+id);byId.set(id,this);}
  }
  appendChild(child){child.parent=this;this.children.push(child);return child;}
  append(...children){children.forEach(ch=>this.appendChild(ch));}
  setAttribute(k,v){this.attr[k]=String(v);}
  getAttribute(k){return this.attr[k]??null;}
  get textContent(){return this.text;}set textContent(v){this.text=String(v);this.children=[];}
  focus(){if(visible(this)&&!this.disabled)document.activeElement=this;}
  showModal(){if(this.open)throw Error('already open');this.open=true;}
  close(){if(this.open){this.open=false;this.fire('close');}}
}
const stack=[],voidTags=new Set(['meta','link','br','input','img','path','use','circle','rect']);
for(const m of html.matchAll(/<(\/?)([a-z][\w-]*)\b([^<>]*)>/gi)){
  const [,end,name,attrs]=m;
  if(end){const i=stack.findLastIndex(x=>x.tagName===name.toUpperCase());if(i>=0)stack.length=i;continue;}
  const attr=k=>attrs.match(new RegExp('(?:^|\\s)'+k+'="([^"]*)"'))?.[1]??'';
  const n=new Element(name,attr('id'),attr('class'),stack.at(-1)??null,/(?:^|\s)hidden(?:\s|\/|$)/.test(attrs));
  nodes.push(n);if(n.parent)n.parent.children.push(n);
  n.disabled=/(?:^|\s)disabled(?:\s|$)/.test(attrs);
  if(!voidTags.has(name)&&!attrs.trimEnd().endsWith('/'))stack.push(n);
}
const el=k=>byId.get(k),hub=el('hud'),doc=new Bus(),win=new Bus();
globalThis.document=doc;globalThis.window=win;doc.activeElement=null;
doc.getElementById=el;doc.createElement=tag=>new Element(tag);doc.createElementNS=(_,tag)=>new Element(tag);
hub.querySelectorAll=s=>s==='[id]'?[...byId.values()]:[];
hub.querySelector=s=>nodes.find(n=>n.classes.includes(s.slice(1)))??null;
const store=new Map();win.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
assert.deepEqual(catalog.cars.map(x=>x.id),['930','svj','f40','gt3','chiron','r8','amggt','gtr']);
assert.deepEqual(catalog.circuits.map(x=>x.id),['ginestre','alpine','desert','city','forest','akina','bayin','yunling']);
let assigned='';win.location={search:'?car=gt3&circuit=alpine',assign(href){assigned=href;}};
let practiceClicks=0;
const hud=createHUD({catalog,track:{length:2457,checkpoints:[400,800,1200]},onStart(){},onRivals(){},onPractice(){practiceClicks++}});
const fire=(id,k='click',event)=>el(id).fire(k,event);
const getTitle=(id)=>el(id).textContent;
assert.equal(getTitle('eventCircuit'),catalog.circuit('alpine').localName);assert.equal(getTitle('eventCar'),catalog.car('gt3').shortLabel);
assert.equal(getTitle('circuitIndex'),'CIRCUIT 02 / 08');assert.equal(doc.title,'Coastline GT · '+catalog.circuit('alpine').localName);
assert.equal(el('garageLink').getAttribute('href'),'./garage.html?car=gt3&circuit=alpine');
assert.equal(el('routeLayoutLink').getAttribute('href'),'./?car=gt3&circuit=alpine&layout=grand');
assert.equal(getTitle('routeLayoutDistance'),formatDistance(routeArt('alpine','grand').length));
const rally={engine:'r8',drive:'awd',intake:'supercharger',weight:'race',ecu:'race'};
for(const carId of ['gt3','f40'])store.set('coast-gt-workshop-v1:'+carId,
 JSON.stringify({carId,version:1,current:rally,saves:[]}));
fire('setupBtn');assert.equal(el('setupDialog').open,true);assert.equal(doc.activeElement.id,'setupCircuit-alpine');
assert.equal(el('setupCar').children.length,8);assert.equal(el('setupCircuit').children.length,8);
const routeCards=el('setupCircuitCards').children,carCards=el('setupCarCards').children;
assert.equal(routeCards.length,8);assert.equal(carCards.length,8);
assert.equal(routeCards[1].getAttribute('aria-checked'),'true');
assert.match(routeCards[1].getAttribute('aria-label'),/岔路/);
assert.match(el('setupLayoutCards').children[0].children[0].textContent,/经典线.*2 条捷径/);
assert.equal(el('setupJunctions').children.length,2);
assert.match(el('setupJunctions').children[0].children[1].textContent,/旧柏油.*净升 16 m/);
assert.match(el('setupJunctions').children[1].children[1].textContent,/压实砂石.*净降 16 m/);
assert.match(getTitle('setupRouteCharacter'),/左侧/);
assert.equal(el('setupRouteElevation').children[0].children.filter(p=>p.getAttribute('data-branch')).length,2);
assert.equal(routeCards[0].getAttribute('tabindex'),'-1');
const nextCard=routeCards[1].fire('keydown',{key:'ArrowRight'});
assert.ok(nextCard.prevented);
assert.equal(el('setupCircuit').value,'desert');
assert.equal(doc.activeElement.id,'setupCircuit-desert');
assert.ok(el('setupRouteRise').textContent.endsWith(' m'));
assert.equal(el('setupRouteMap').children[0].children.length,7);
for(const [slot,name,side,road] of [[2,'赭岩棚道','↖','压实砂石'],[3,'地磅便道','↗','旧柏油']]){
 routeCards[slot].fire('click');
 const [classic,long]=el('setupLayoutCards').children;
 assert.match(long.children[0].textContent,/长线.*1 条捷径/);
 assert.match(routeCards[slot].getAttribute('aria-label'),/长线有岔/);
 assert.equal(el('setupJunctions').hidden,true);
 long.fire('click');
 const rows=el('setupJunctions').children;
 assert.equal(rows.length,1);
 assert.ok(rows[0].children[0].textContent.includes(name)&&rows[0].children[0].textContent.includes(side));
 assert.ok(rows[0].children[1].textContent.includes(road));
 assert.match(getTitle('setupRouteCharacter'),slot===2?/左岔.*砂石/:/右岔.*地磅/);
 assert.doesNotMatch(el('setupRouteMap').getAttribute('aria-label'),/红叉/);
 classic.fire('click');
 assert.equal(el('setupJunctions').hidden,true);
 assert.equal(el('setupRouteMap').children[0].children.length,7);
}
routeCards[2].fire('keydown',{key:'End'});
assert.equal(el('setupCircuit').value,'yunling');
assert.equal(el('setupLengthLabel').textContent,'主路');
assert.equal(el('setupJunctions').hidden,false);
assert.equal(el('setupJunctions').children.length,4);
assert.equal(el('setupRouteMap').children[0].children.filter(path=>path.getAttribute('data-branch')).length,4);
assert.equal(el('setupLayoutGroup').hidden,true);
routeCards[2].fire('click');
assert.equal(el('setupJunctions').hidden,true);
assert.equal(el('setupLengthLabel').textContent,'全程');
assert.equal(getTitle('setupCarPower'),'375','the installed stock car wins over a stale or failed saved build');
carCards[2].fire('click');
assert.match(getTitle('setupCarProfile'),/机械增压 V10.*AWD.*改装/);
assert.equal(getTitle('setupCarRedline'),'8875');
assert.notEqual(getTitle('setupCarMass'),'1254');
assert.notEqual(getTitle('setupCarPower'),'352');
assert.equal(carCards[2].children[1].textContent,'AWD');
carCards[3].fire('click');
assert.equal(getTitle('setupCarPower'),'375');
for(const carId of ['gt3','f40'])store.delete('coast-gt-workshop-v1:'+carId);
routeCards[1].fire('click');
assert.equal(routeCards[1].getAttribute('aria-checked'),'true');
assert.equal(el('applySetup').disabled,true);el('setupCar').value='chiron';fire('setupCar','change');assert.equal(el('applySetup').disabled,false);
el('setupCircuit').value='city';fire('setupCircuit','change');fire('cancelSetup');
assert.equal(el('setupDialog').open,false);assert.equal(doc.activeElement.id,'setupBtn');assert.equal(assigned,'');
fire('setupBtn');assert.equal(el('setupCar').value,'gt3','dismissing pending setup cannot change current car');
const defaultRoute={carId:'930',circuitId:'ginestre'};
for(const q of ['?car=./bad&circuit=javascript:hi','?car=__proto__&circuit=toString','?car=&circuit='])assert.deepEqual(readSelection(catalog,q),defaultRoute);
const shell=html.match(/<script>\s*(\/\/ A non-Porsche grid entry[\s\S]+?)<\/script>/)[1];
const poster=html.match(/<script>\s*(\/\/ Show the requested model[\s\S]+?)<\/script>/)[1];
for(const [search,expected] of [['','930'],['?scene=mesa','f40'],['?scene=mesa&car=930','930'],['?scene=mesa&car=r8','r8']]){
 const preloads=[],style={};
 const ctx={URLSearchParams,location:{search},document:{head:{appendChild:n=>preloads.push(n)},
  getElementById:()=>({style,content:{cloneNode:()=>1}}),documentElement:{classList:{add(){}}}}};
 runInNewContext(shell,ctx);
 runInNewContext(poster,ctx);
 assert.equal(preloads.length,Number(expected==='930'),'preload only the actual starting car for '+search);
 if(expected!=='930')assert(style.backgroundImage.includes('/'+expected+'/garage-front.webp'));
}
for(const vehicle of catalog.cars)for(const route of catalog.circuits){
 const selection={carId:vehicle.id,circuitId:route.id};
 el('setupCar').value=vehicle.id;fire('setupCar','change');el('setupCircuit').value=route.id;fire('setupCircuit','change');
 assert.equal(el('applySetup').disabled,vehicle.id==='gt3'&&route.id==='alpine');
 if(!el('applySetup').disabled){fire('applySetup');assert.equal(assigned,selectionHref(catalog,selection));}
 for(const mode of ['race','garage']){
   const next=new URL(selectionHref(catalog,selection,mode),'https://example.test/build/');
   assert.equal(next.origin,'https://example.test');assert.equal(next.pathname,mode==='race'?'/build/':'/build/garage.html');
   assert.deepEqual(readSelection(catalog,next.search),selection);
 }
 const preloads=[],classes=[];
 const location=new URL(selectionHref(catalog,selection),'https://example.test/build/');
 runInNewContext(shell,{URLSearchParams,location,document:{head:{appendChild:n=>preloads.push(n)},getElementById:()=>({content:{cloneNode:()=>1}}),documentElement:{classList:{add(...ids){classes.push(...ids);}}}}});
 assert.equal(preloads.length,vehicle.id==='930'?1:0,'no unconditional 930 download: '+vehicle.id);
 assert.equal(classes.includes('poster-930'),vehicle.id==='930','no incorrect 930 poster: '+vehicle.id);
}
routeCards[5].fire('click');
assert.equal(el('setupTimeGroup').hidden,false,'Akina exposes both supported lighting setups');
el('setupTimeCards').children[0].fire('click');
fire('applySetup');
assert.equal(new URL(assigned,'https://example.test/build/').searchParams.get('time'),'day');
routeCards[4].fire('click');
assert.equal(el('setupTimeGroup').hidden,true);
fire('applySetup');
assert.equal(new URL(assigned,'https://example.test/build/').searchParams.has('time'),false);
assert.equal(el('setupLayoutGroup').hidden,false);
const [classicLayout,longLayout]=el('setupLayoutCards').children;
assert.equal(classicLayout.getAttribute('aria-checked'),'true');
const classicMap=el('setupRouteMap').children[0].children[0].getAttribute('d');
const selectLong=classicLayout.fire('keydown',{key:'ArrowRight'});
assert.ok(selectLong.prevented);
assert.equal(doc.activeElement,longLayout);
assert.equal(longLayout.getAttribute('aria-checked'),'true');
const forestGrand=routeArt('forest','grand');
assert.equal(getTitle('setupRouteLabel'),grandRoute('forest').localName);
assert.equal(getTitle('setupRouteDistance'),formatDistance(forestGrand.length));
assert.equal(getTitle('setupRouteRise'),Math.round(forestGrand.rise)+' m');
const longMap=el('setupRouteMap').children[0].children[0].getAttribute('d');
assert.equal(longMap,forestGrand.outline);
assert.notEqual(longMap,classicMap);
assert.ok(routeCards[4].getAttribute('aria-label').includes(formatDistance(forestGrand.length)));
assert.ok(routeCards[4].getAttribute('aria-label').endsWith('长线'));
fire('applySetup');
assert.equal(new URL(assigned,'https://example.test/build/').searchParams.get('layout'),'grand');
routeCards[5].fire('click');
assert.equal(el('setupLayoutGroup').hidden,false);
assert.ok(routeCards[4].getAttribute('aria-label').includes(formatDistance(routeArt('forest').length)));
const akinaLong=routeArt('akina','grand');
assert.equal(getTitle('setupRouteLabel'),grandRoute('akina').localName);
assert.equal(getTitle('setupRouteDistance'),formatDistance(akinaLong.length));
assert.equal(getTitle('setupRouteRise'),Math.round(akinaLong.rise)+' m');
assert.equal(el('setupRouteMap').children[0].children[0].getAttribute('d'),akinaLong.outline);
assert.equal(el('setupJunctions').children.length,2);
for(const [i,b] of grandRoute('akina').branches.entries()){
 const net=Math.round(b.points.at(-1)[1]-b.points[0][1]);
 assert(i===0?net< -60:net>90);
 assert.ok(el('setupJunctions').children[i].children[1].textContent.endsWith((i===0?'净降 ':'净升 ')+Math.abs(net)+' m'));
}
assert.equal(el('setupJunctions').hidden,false);
assert.match(getTitle('setupRouteTerritory'),/砂石/);
assert.doesNotMatch(el('setupRouteMap').getAttribute('aria-label'),/红叉/);
fire('applySetup');
const pass=new URL(assigned,'https://example.test/build/').searchParams;
assert.equal(pass.get('time'),'day');assert.equal(pass.get('layout'),'grand');
classicLayout.fire('click');
assert.equal(el('setupTimeGroup').hidden,false);
assert.equal(el('setupJunctions').hidden,true);
assert.equal(el('setupRouteMap').children[0].children[0].getAttribute('d'),routeArt('akina').outline);
fire('applySetup');
assert.equal(new URL(assigned,'https://example.test/build/').searchParams.has('layout'),false);
longLayout.fire('click');routeCards[7].fire('click');
assert.equal(el('setupLayoutGroup').hidden,true);
fire('applySetup');
assert.equal(new URL(assigned,'https://example.test/build/').searchParams.has('layout'),false);
routeCards[5].fire('click');
assert.equal(el('setupAdvanced').hidden,true);
fire('setupAdvancedToggle');
assert.equal(el('setupAdvanced').hidden,false);
assert.equal(el('setupAdvancedToggle').getAttribute('aria-expanded'),'true');
assert.equal(doc.activeElement,el('setupQuality'));
assert.equal(el('setupABS').checked,true);assert.equal(el('setupManual').checked,false);
el('setupQuality').value='eco';fire('setupQuality','change');
el('setupResolution').value='1440p';fire('setupResolution','change');
el('setupABS').checked=false;fire('setupABS','change');
assert.equal(el('setupGrip').value,'advanced');
assert.equal(el('setupGrip').children[0].disabled,true);
assert.equal(el('setupGripNote').hidden,false);
el('setupManual').checked=true;fire('setupManual','change');
fire('applySetup');
const configured=new URL(assigned,'https://example.test/build/').searchParams;
assert.equal(configured.get('quality'),'eco');assert.equal(configured.get('resolution'),'1440p');
assert.equal(configured.get('grip'),'advanced');assert.equal(configured.get('abs'),'0');assert.equal(configured.get('manual'),'1');
assert.equal(configured.has('esp'),false);assert.equal(configured.has('tcs'),false);
assert.equal(el('setupGrip').children[2].textContent,'四轮动态');
el('setupGrip').value='wheel';fire('setupGrip','change');
el('setupESP').checked=false;fire('setupESP','change');
assert.equal(el('setupGrip').value,'wheel');
assert.equal(el('setupGrip').children[0].disabled,true);
assert.match(getTitle('setupGripNote'),/四轮动态/);
fire('applySetup');
const wheel=new URL(assigned,'https://example.test/build/').searchParams;
assert.equal(wheel.get('grip'),'wheel');assert.equal(wheel.get('esp'),'0');assert.equal(wheel.get('manual'),'1');
fire('cancelSetup');
fire('setupBtn');
assert.equal(el('setupAdvanced').hidden,true);assert.equal(el('setupQuality').value,'auto');
assert.equal(el('setupGrip').value,'classic');assert.equal(el('applySetup').disabled,true);
win.__coastState=()=>({drawingBuffer:[1688,780],resolution:'fixed',lighting:'ultra',limited:false});
fire('setupAdvancedToggle');
assert.equal(el('setupActiveRendering').hidden,false);
assert.match(getTitle('setupActiveRendering'),/1688 × 780（固定），增强光照/);
fire('setupAdvancedToggle');
win.__coastState=()=>({drawingBuffer:[1266,585],resolution:'adaptive',lighting:'standard',limited:true});
fire('setupAdvancedToggle');
assert.match(getTitle('setupActiveRendering'),/1266 × 585（自适应），标准光照/);
assert.match(getTitle('setupActiveRendering'),/偏好已保留/);
assert.equal(el('applySetup').disabled,true,'the effective settings never alter the pending preference');
fire('cancelSetup');
const stage=(mode,event,extra={})=>{const d={raceMode:event,countdown:0,time:3,rank:null,practice:null,standings:[],...extra};hud.setMode(mode,d);};
assert.equal(el('bendPreset').disabled,false);
assert.deepEqual(el('bendPreset').children.map(o=>o.value),PRACTICE_SECTIONS.map(s=>s.id));
for(const s of PRACTICE_SECTIONS){el('bendPreset').value=s.id;fire('bendPreset','change');assert.ok(el('practiceDistance').textContent.includes(String(Math.round(s.end-s.start))));}
const anchorKey=fire('garageLink','keydown',{code:'Enter'});assert.ok(anchorKey.stopped&&!anchorKey.prevented,'Enter belongs to the garage link, not the global Start shortcut');
const longKey=fire('routeLayoutLink','keydown',{code:'Enter'});assert.ok(longKey.stopped&&!longKey.prevented,'Enter on long-route link navigates');
for(const code of ['Enter','Space']){
  const key=fire('guideToggle','keydown',{code});assert.ok(key.stopped&&!key.prevented,'pause guide keyboard does not accidentally resume');
}
assert.deepEqual(gridInterval([{id:'player',progress:90},{id:'car',progress:72}],true),['折算领先','18 m']);
assert.deepEqual(gridInterval([{id:'car',progress:85},{id:'player',progress:72}],true),['折算落后','13 m']);
const section=PRACTICE_SECTIONS.at(-1),stats={...section,apexKmh:51.2,peakSpeed:63.7,peakAngle:22,contact:false};
// Even an immediate Escape/return, before any drive telemetry was painted,
 // must restore the clicked mode, not the previous session or the solo button.
fire('practiceBtn');assert.equal(practiceClicks,1);
hud.setMode('drive');hud.setMode('paused');stage('menu','solo');
assert.equal(doc.activeElement,el('practiceBtn'),'picker remembers synchronous launch with no interim update');
fire('practiceBtn');
stage('drive','practice',{practice:stats});assert.equal(doc.activeElement,el('world'));
assert.equal(el('positionLine').hidden,true);
assert.equal(el('distanceCaption').textContent,'距终点');
stage('paused','practice',{practice:stats});assert.equal(doc.activeElement,el('resumeBtn'));
assert.equal(el('restartBtn').textContent,'从弯前重来');assert.match(el('guideReset').textContent,/重新计时/);
assert.equal(el('pauseTimeLabel').textContent,'路段用时');
fire('hudCompact');assert.equal(el('displayBtn').getAttribute('aria-pressed'),'false','Compact is a visible HUD');
stage('drive','practice',{practice:stats});
fire('displayBtn');assert.equal(hub.dataset.instrument,'hidden');assert.equal(el('displayBtn').getAttribute('aria-pressed'),'true');
fire('displayBtn');assert.equal(hub.dataset.instrument,'compact');assert.equal(el('displayBtn').getAttribute('aria-pressed'),'false');
const hint={phase:'preview',direction:'left',label:'发卡弯',distance:68,recommended:74};
hud.update({cornerHint:hint,countdown:2,time:0});assert.equal(el('cornerNote').hidden,true,'start lamps win over coach');
hud.update({cornerHint:hint,countdown:0,time:2});assert.equal(el('cornerNote').hidden,false);assert.equal(el('cornerDirection').textContent,'↖');
hud.update({nitro:0,nitroActive:false,nitroLocked:true,nitroHeld:true});
assert.equal(el('nitroState').textContent,'松开恢复');
hud.update({nitroHeld:false});
assert.equal(el('nitroState').textContent,'已耗尽');
hud.update({postHits:1,impact:.065,impactType:'post'});
assert.match(el('caution').textContent,/路桩/,'a light breakaway still gives feedback');
assert.equal(el('cornerNote').hidden,true);
hud.recoveryNotice(true);hud.update({cornerHint:hint});assert.equal(el('cornerNote').hidden,true,'recovery toast wins over coach');
assert.match(el('caution').textContent,/最近赛道/);
hud.update({s:section.end+14,missedGate:section.end});
assert.match(el('caution').textContent,/错过练习终点.*R/);
assert.equal(el('caution').dataset.severity,'critical');
assert.equal(el('resetBtn').dataset.recovery,'true');
assert.equal(getTitle('distanceLeft'),'↶ 14 m');
hud.update({missedGate:null});
assert.equal(el('resetBtn').dataset.recovery,'false');
stage('finished','practice',{practice:stats});
assert.equal(el('finishApex').textContent,'51 km/h');assert.equal(el('finishBest').textContent,'64 km/h');assert.equal(el('againText').textContent,'再练这个弯');
stage('menu','solo');assert.equal(doc.activeElement,el('practiceBtn'),'focus the last mode only after the page is unhidden');
const me={id:'player',name:'你',progress:118,done:false},ai={id:'ai',name:'车手',progress:130,done:false};
stage('drive','rivals',{standings:[ai,me],rank:2});assert.equal(el('gridRank').textContent,'2 / 2');
assert.equal(el('positionLine').hidden,false);assert.equal(el('lapBest').textContent,'12 m');assert.equal(el('paceLabel').textContent,'距前车');
hud.update({rank:1,standings:[{...me,progress:2605},ai]});
assert.equal(el('lapBest').textContent,'2475 m','track seam is no shortcut');
assert.equal(el('paceLabel').textContent,'领先后车');
hud.update({rank:2,standings:[{...ai,done:true},me]});assert.equal(el('lapBest').textContent,'已完赛');
stage('paused','rivals');assert.equal(el('restartBtn').textContent,'重新发车');assert.match(el('guideReset').textContent,/计时继续/);
stage('menu','solo');assert.equal(doc.activeElement,el('raceAiBtn'));
stage('drive','solo',{checkpoint:0,checkpointTotal:3,impact:0,postHits:0,cornerHint:null});assert.equal(el('positionLine').hidden,true);assert.equal(el('paceLabel').textContent,'个人最佳');assert.equal(el('distanceCaption').textContent,'距检查点');
// A split banner and a camera toast cannot hide a turn call. Missed gates
// still take priority, and only the finish line is labelled as the finish.
hud.update({s:405,checkpoint:1,checkpointTotal:3,impact:0,postHits:0,cornerHint:{...hint,phase:'brake'}});
assert.equal(el('cornerNote').hidden,false);
assert.match(getTitle('cornerInstruction'),/刹车/);
hud.update({s:822,checkpoint:1,missedGate:800,gamepad:true});
assert.match(getTitle('caution'),/错过检查点.*手柄 X/);
assert.equal(el('cornerNote').hidden,true);
hud.update({s:17,checkpoint:3,missedGate:2457});
assert.match(getTitle('caution'),/错过终点/);
assert.equal(getTitle('distanceLeft'),'↶ 17 m');
hud.update({missedGate:null,cornerHint:null,gamepad:false});
const bothLines='旧石坎上行线 · 融雪养护便道';
stage('menu','solo');
stage('drive','solo',{lapLine:'主路',best:139.1});
assert.equal(getTitle('paceLabel'),'参考圈速');
stage('finished','solo',{lapLine:bothLines,lapPreviousBest:null,time:140,best:140,newBest:true,checkpoint:5,checkpointTotal:5});
assert.equal(getTitle('resultText'),bothLines+'  /  首次记录这条线路');
assert.equal(getTitle('finishBestLabel'),'已过检查点');
stage('drive','solo',{lapLine:'主路',best:139.1});
stage('finished','solo',{lapLine:bothLines,lapPreviousBest:140,time:137.5,best:137.5,newBest:true});
assert.equal(getTitle('resultText'),bothLines+'  /  比此前最佳快 2.500 s');
assert.equal(getTitle('finishBest'),'2:20.000');
stage('finished','solo',{lapLine:'主路',lapPreviousBest:139.1,time:140,best:139.1,newBest:false});
assert.equal(getTitle('resultText'),'主路  /  距同线最佳 +0.900 s');
assert.equal(getTitle('finishBestLabel'),'同线最佳');
stage('finished','rivals',{rank:1});
assert.doesNotMatch(getTitle('resultText'),/主路|同线最佳/);
assert.deepEqual(gridInterval([me]),['前车距离','—']);assert.deepEqual(gridInterval([ai]),['前车距离','—']);
const sect=[{id:'alp-1',name:'山脊弯',start:110,end:251}];
createHUD({catalog,track:{length:2100,checkpoints:[420],practiceSections:sect},onPractice(){}});
assert.deepEqual(el('bendPreset').children.map(n=>n.value),['alp-1']);
assert.equal(el('practiceDistance').textContent,'141 米 · 可反复练');
win.location.search='?car=930&circuit=desert';
createHUD({catalog,carId:'svj',track:{length:1800,checkpoints:[]}});
assert.equal(el('eventCar').textContent,catalog.car('svj').shortLabel,'show real fallback car, not the one that failed to load');
assert.equal(el('eventCircuit').textContent,catalog.circuit('desert').localName);
assert.equal(el('setupWarning').hidden,false);assert.ok(el('setupWarning').textContent.includes(catalog.car('930').shortLabel));
assert.equal(el('garageLink').getAttribute('href'),'./garage.html?car=svj&circuit=desert');
win.location.search='?car=f40&circuit=forest&layout=grand&weather=rain';
createHUD({catalog,track:{...forestGrand,layout:'grand',checkpoints:[]}});
assert.equal(el('eventCircuit').textContent,grandRoute('forest').localName);
assert.equal(el('eventLength').textContent,(forestGrand.length/1000).toFixed(2));
assert.equal(el('eventLayoutName').textContent,'长线');
assert.equal(el('routeLayoutLink').getAttribute('href'),'./?car=f40&circuit=forest&weather=rain');
assert.equal(el('garageLink').getAttribute('href'),'./garage.html?car=f40&circuit=forest&weather=rain&layout=grand');
win.location.search='?circuit=city&layout=grand&car=r8';
const portTrack=GAME_PROVIDERS.createTrack(T,null,{circuitId:'city',layout:'grand'});
createHUD({catalog,track:portTrack});
assert.equal(hub.dataset.routeChoices,'true');
assert.equal(getTitle('routeTitleLead')+' '+getTitle('routeTitleTail'),catalog.circuit('city').name);
assert.equal(getTitle('eventCircuit'),grandRoute('city').localName);
assert.equal(getTitle('eventLayoutName'),'长线 · 1 条捷径');
assert.equal(el('surveyJunctions').children[0].getAttribute('data-branch'),'bonded-scale');
assert.doesNotMatch(el('routeMap').getAttribute('aria-label'),/红叉/);
win.location.search='?scene=mesa&circuit=desert&layout=grand';
createHUD({catalog,track:{length:2430,layout:'classic',checkpoints:[]}});
assert.equal(el('routeLayoutLink').hidden,true);
assert.equal(el('garageLink').getAttribute('href'),'./garage.html?car=f40&circuit=desert&scene=mesa');
console.log('PASS catalogue UI: all 64 race↔garage URL round-trips, invalid param fallbacks, route and car pickers, cancel/reopen, focus, actual course headings and drill, conditional 930 preload.');
console.log('PASS HUD: native section list/distance, garage Enter, hidden-safe last-mode focus, race-vs-practice labels, distinct apex/peak, compact visibility toggle, advisory prioritization, end/seam intervals and solo cleanup.');
