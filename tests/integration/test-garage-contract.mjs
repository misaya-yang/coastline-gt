import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,new URL('../../',import.meta.url)),'utf8');
const html=read('./garage.html');
const mjs=read('./src/app/garage.mjs');
for(const id of ['garage-view','garage-status','garage-car','garage-spin']) assert.ok(html.includes('id="'+id+'"'));
assert.match(html,/name="color-scheme" content="dark"/);
for(const view of ['front','side','rear']) assert.ok(html.includes('data-view="'+view+'"'));
assert.match(mjs,/new OrbitControls/);
assert.match(mjs,/PMREMGenerator/);
assert.match(mjs,/providers\.createCar\(T,scene,\{carId:item\.id\}\)/);
assert.match(mjs,/const cars=catalog\.cars/);
console.log('Dark garage controls, shared lighting and model routing verified.');

// Execute the production offline initialization against the actual catalogue,
// including navigation and crossing in-flight image requests. No claims about GPU.
const {runInNewContext}=await import('node:vm');
const {GAME_CATALOG:catalog}=await import('../../src/catalog/game-catalog.mjs');
const {readSelection,selectionHref,fillOptions,routeLayout}=await import('../../src/app/selection.mjs');
const {CAR_CHARACTER,ROUTE_DETAIL}=await import('../../src/catalog/tour-profile.mjs');
const {VEHICLE_DYNAMICS}=await import('../../src/driving/physics.mjs');
const {routeArt,formatDistance}=await import('../../src/presentation/tour-graphics.mjs');
const {grandRoute}=await import('../../assets/track/grand-routes.mjs');
const ids=new Map(),angles=[];
class Element{
 constructor(id){this.id=id;this.handlers={};this.attributes={};this.children=[];this.value='';this.hidden=false;this.disabled=false;this.dataset={};}
 addEventListener(k,f){(this.handlers[k]??=[]).push(f);}
 fire(k){for(const f of this.handlers[k]||[])f({target:this});}
 appendChild(a){this.children.push(a);}
 setAttribute(k,v){this.attributes[k]=String(v);}
 removeAttribute(k){delete this.attributes[k];}
 getAttribute(k){return this.attributes[k]??null;}
 set textContent(v){this.text=String(v);this.children.length=0;}get textContent(){return this.text||'';}
}
for(const [,id] of html.matchAll(/ id="([^"]+)"/g))ids.set(id,new Element(id));
for(const view of ['front','side','rear']){const e=new Element('angle-'+view);e.dataset.view=view;angles.push(e);}
const el=id=>ids.get(id),doc={getElementById:el,querySelector:s=>el(s.slice(1)),querySelectorAll:s=>s==='[data-view]'?angles:[],createElement:()=>new Element('option')};
const heading=new Element('label');
el('garage-circuit').labels=[heading];
const imageLoads=[];const history={state:null,replaced:[],replaceState(_,title,url){this.replaced.push(url);}};
const source=mjs.replace(/^import [^\n]+;$/gm,'');
const vm={document:doc,URLSearchParams,console:{warn(){}},history,location:{search:'?car=f40&circuit=forest'},catalog,readSelection,selectionHref,fillOptions,routeLayout,CAR_CHARACTER,ROUTE_DETAIL,VEHICLE_DYNAMICS,routeArt,formatDistance,grandRoute,
 T:{WebGLRenderer:class{constructor(){throw Error('no WebGL test');}}},Image:class{set src(url){this.url=url;imageLoads.push(this);}},providers:{}};
runInNewContext(source,vm);await Promise.resolve();await Promise.resolve();
assert.equal(el('garage-title').textContent,catalog.car('f40').shortLabel);assert.equal(el('garage-index').textContent,'CAR 03 / 08');
assert.equal(el('garage-car').children.length,8);assert.equal(el('garage-circuit').children.length,8);
assert.equal(el('offline-view').hidden,false);assert.equal(el('garage-spin').disabled,true);assert.match(el('garage-status').textContent,/3D 车库/);
const cards=el('garage-lineup').children;
assert.equal(cards.length,8);
assert.equal(cards[2].getAttribute('aria-pressed'),'true');
for(const car of catalog.cars)for(const circuit of catalog.circuits){
 el('garage-car').value=car.id;el('garage-car').fire('change');
 el('garage-circuit').value=circuit.id;el('garage-circuit').fire('change');
 assert.equal(el('garage-title').textContent,car.shortLabel);
 assert.equal(el('garageDriveProfile').textContent,CAR_CHARACTER[car.id].engine+' / '+CAR_CHARACTER[car.id].layout);
 const stats=VEHICLE_DYNAMICS[car.physicsModel];
 assert.deepEqual(['garage-power','garage-weight','garage-redline'].map(id=>Number(el(id).textContent)),[stats.kw,stats.kg,stats.red]);
 assert.equal(Number(el('garage-ratio').textContent),Math.round(stats.kw*1000/stats.kg));
 const survey=routeArt(circuit.id);
 assert.equal(el('garage-route-path').getAttribute('d'),survey.mini);
 assert.equal(el('garage-route-forks').getAttribute('d'),survey.branches.filter(b=>!b.deadEnd).map(b=>b.trace).join(''));
 assert.equal(el('garage-route-spurs').getAttribute('d'),survey.branches.filter(b=>b.deadEnd).map(b=>b.trace).join(''));
 assert.equal(survey.branches.length,({yunling:4,alpine:2})[circuit.id]??0);
 if(circuit.id==='alpine'){
  assert.match(el('garage-route-info').textContent,/2 条捷径.*砂石/);
  assert.match(heading.textContent,/经典线.*2 条捷径/);
  assert.equal(el('garage-layout').children[0].textContent,'经典线 '+formatDistance(survey.length));
  assert.doesNotMatch(el('garage-layout').children[1].textContent,/捷径/);
 }
 assert.deepEqual(cards.filter(card=>card.getAttribute('aria-pressed')==='true'),[cards[catalog.cars.indexOf(car)]]);
 for(const id of ['garage-home','garage-back','garage-drive'])assert.equal(el(id).href,selectionHref(catalog,{carId:car.id,circuitId:circuit.id}));
 assert.equal(history.replaced.at(-1),selectionHref(catalog,{carId:car.id,circuitId:circuit.id},'garage'));
 if(car.preview){const img=imageLoads.at(-1);assert.equal(img.url,car.preview.front);img.onload();assert.equal(el('offline-image').src,car.preview.front);}
 assert.equal(angles[1].disabled,true,'offline side view is not synthesized');
}

el('garage-car').value='930';el('garage-car').fire('change');const stale=imageLoads.at(-1);
angles[2].fire('click');const latest=imageLoads.at(-1);assert.equal(latest.url,catalog.car('930').preview.rear);
stale.onload();assert.equal(el('offline-image').hidden,true,'late front image must not reappear over a pending rear view');
latest.onerror();assert.equal(el('no-preview').hidden,false);assert.equal(el('offline-image').hidden,true);
el('garage-car').value='gt3';el('garage-car').fire('change');latest.onload();
assert.equal(el('offline-image').hidden,true,'previous 930 rear must not be shown for GT3');
if(!catalog.car('gt3').preview)assert.equal(el('no-preview').hidden,false);
cards[4].fire('click');
assert.equal(el('garage-car').value,'chiron');
assert.match(el('garage-drive').href,/car=chiron/);
const startRoute=el('garage-circuit'),layoutControl=el('garage-layout');
startRoute.value='city';startRoute.fire('change');
assert.equal(el('garage-layout-group').hidden,false);
const grandArt=routeArt('city','grand');
assert.equal(layoutControl.children[1].textContent,'长线 '+formatDistance(grandArt.length));
assert.match(heading.textContent,/长线.*1 条捷径/);
layoutControl.value='grand';layoutControl.fire('change');
assert.equal(el('garage-route-path').getAttribute('d'),grandArt.mini);
assert.equal(el('garage-route-forks').getAttribute('d'),grandArt.branches[0].trace);
assert.match(el('garage-route-info').textContent,/1 条捷径.*旧柏油/);
assert.equal(heading.textContent,'试驾赛道 · 右岔 '+grandArt.branches[0].gain);
assert.notEqual(el('garage-route-path').getAttribute('d'),routeArt('city').mini);
for(const id of ['garage-home','garage-back','garage-drive'])assert.match(el(id).href,/layout=grand/);
assert.match(history.replaced.at(-1),/layout=grand/);
startRoute.value='akina';startRoute.fire('change');
assert.equal(el('garage-layout-group').hidden,false);
assert.equal(layoutControl.value,'grand');
const ridges=routeArt('akina','grand');
assert.equal(el('garage-route-path').getAttribute('d'),ridges.mini);
assert.equal(el('garage-route-forks').getAttribute('d'),ridges.branches.map(b=>b.trace).join(''));
assert.equal(el('garage-route-spurs').getAttribute('d'),'');
assert.match(el('garage-route-info').textContent,/2 条捷径/);
assert.match(el('garage-route-info').textContent,/砂石/);
for(const id of ['garage-home','garage-back','garage-drive'])assert.match(el(id).href,/circuit=akina&layout=grand/);
layoutControl.value='classic';layoutControl.fire('change');
assert.equal(el('garage-route-path').getAttribute('d'),routeArt('akina').mini);
assert.equal(el('garage-route-forks').getAttribute('d'),'');
for(const id of ['garage-home','garage-back','garage-drive'])assert.doesNotMatch(el(id).href,/layout=/);
layoutControl.value='grand';layoutControl.fire('change');
startRoute.value='yunling';startRoute.fire('change');
assert.equal(el('garage-layout-group').hidden,true);
assert.doesNotMatch(el('garage-drive').href,/layout=grand/);
vm.location.pathname='/game/garage';
startRoute.value='bayin';startRoute.fire('change');
assert.equal(history.replaced.at(-1),'?car=chiron&circuit=bayin','an extensionless bookmark keeps its pathname');
el('garage-car').value='f40';el('garage-car').fire('change');
angles[0].fire('click');imageLoads.at(-1).onload();
angles[2].fire('click');
assert.equal(el('offline-image').hidden,false,'a pending angle retains the decoded view of the same model');
assert.equal(el('offline-image').src,catalog.car('f40').preview.front);
imageLoads.at(-1).onload();
assert.equal(el('offline-image').src,catalog.car('f40').preview.rear);
console.log('PASS garage: real controller with WebGL disabled, 64 deep links/back actions, stale/failing preview never shows another vehicle, offline angle badges and controls.');
