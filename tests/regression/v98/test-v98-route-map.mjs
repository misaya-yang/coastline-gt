import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {makeMap} from '../../../src/presentation/route-map.mjs';
import {GAME_CATALOG,GAME_PROVIDERS} from '../../../src/catalog/game-catalog.mjs';

class SvgElement {
 constructor(tag){this.tag=tag;this.children=[];this.attributes=new Map();}
 append(child){this.children.push(child);}
 insertBefore(child,before){this.children.splice(this.children.indexOf(before),0,child);}
 setAttribute(key,value){this.attributes.set(key,String(value));}
 getAttribute(key){return this.attributes.get(key)??null;}
 removeAttribute(key){this.attributes.delete(key);}
 set textContent(text){this.label=text;this.children=[];}
}
function fixture(){
 const svg=new SvgElement('svg');
 svg.id='routeMap';
 svg.ownerDocument={createElementNS:(_ns,tag)=>new SvgElement(tag)};
 const map={routeMap:svg};
 for(const [id,tag] of [['mapBack','path'],['mapLine','path'],['mapPractice','path'],
  ['mapGates','g'],['mapRivals','g'],['playerPin','g']]){
  const node=new SvgElement(tag);
  map[id]=node;
  svg.append(node);
 }
 map.mapPractice.setAttribute('hidden','');
 map.playerPin.append(new SvgElement('circle'));
 return map;
}
function byRole(node,label){
 if(node.getAttribute('data-map')===label)return node;
 for(const child of node.children){
  const match=byRole(child,label);
  if(match)return match;
 }
 return null;
}
function pose(pin){return pin.getAttribute('transform').match(/-?[\d.]+/g).map(Number);}
const routes=new Set();
for(const circuit of GAME_CATALOG.circuits){
 const track=GAME_PROVIDERS.createTrack(T,null,{circuitId:circuit.id});
 let samples=0;
 track.groundY=(x,z)=>{samples++;return 240+.17*x-.21*z+8*Math.cos(x*.027);};
 const ids=fixture(),map=makeMap(track,id=>ids[id]);
 const {routeMap,mapLine,mapBack,mapRivals,mapGates,mapPractice,playerPin}=ids;
 assert.equal(routeMap.getAttribute('viewBox'),'0 0 220 154');
 const liveLayers=routeMap.children.flatMap(n=>n.tag==='defs'?[]:[n,...n.children]);
 assert.ok(liveLayers.every(n=>n.tag!=='rect'),'the route map must not paint a rectangular background');
 const road=mapLine.getAttribute('d');
 routes.add(road);
 assert.equal(mapBack.getAttribute('d'),road);
 assert.ok(road.startsWith('M')&&road.endsWith('Z')&&!road.includes('NaN'));
 assert.equal(playerPin.children.length,2);
 assert.equal(mapPractice.getAttribute('hidden'),null,'the practice overlay must be revealable');
 assert.equal(mapGates.children.filter(e=>e.getAttribute('data-map')==='checkpoint').length,track.checkpoints.length);
 assert.equal(byRole(routeMap,'next-checkpoint').getAttribute('display'),'inline');
 const relief=byRole(routeMap,'relief').getAttribute('d');
 assert.ok(relief?.startsWith('M')&&!relief.includes('NaN'));
 assert.ok(samples>100&&samples<600,'bounded ground sampling for the static map');
 const sampled=samples;

 const start=track.checkpoints[0]+10;
 map.mark(1,null);
 map.draw(start,track.sample(start).yaw,[{id:'player',s:start},{id:'first',s:start+60},{id:'last',progress:start-70}]);
 const [x,y,turn]=pose(playerPin);
 map.draw(start+7,null,[{id:'first',s:start+62}]);
 const [x2,y2]=pose(playerPin),radians=turn*Math.PI/180;
 assert.ok((x2-x)*Math.sin(radians)-(y2-y)*Math.cos(radians)>0,'the arrow points along the driving line');
 assert.equal(mapRivals.children[0].getAttribute('display'),'inline');
 assert.equal(mapRivals.children[1].getAttribute('display'),'none');
 assert.equal(mapRivals.children[2].getAttribute('display'),'none');
 const progress=byRole(routeMap,'progress');
 assert.equal(progress.getAttribute('display'),'inline');
 const extent=+progress.getAttribute('stroke-dasharray').split(' ')[0];
 assert.ok(extent>=140&&extent<=200,'progress uses the plotted road length');
 assert.equal(samples,sampled,'drawing never queries terrain');

 const flag=byRole(routeMap,'finish'),originalFlag=flag.getAttribute('transform');
 const practiceStart=track.length-45,practiceEnd=track.length+35;
 map.mark(0,{start:practiceStart,end:practiceEnd});
 map.draw(10,undefined,null);
 assert.equal(mapPractice.getAttribute('display'),'inline');
 assert.notEqual(flag.getAttribute('transform'),originalFlag);
 assert.equal(progress.getAttribute('display'),'none');
 assert.equal(byRole(routeMap,'next-checkpoint').getAttribute('display'),'none');
 const active=byRole(routeMap,'section-progress');
 assert.equal(active.getAttribute('display'),'inline');
 assert.ok(+active.getAttribute('stroke-dasharray').split(' ')[0]>550,'practice progress crosses the start line');
 map.draw(practiceStart-8,undefined,null);
 assert.equal(active.getAttribute('display'),'none');
 assert.ok(mapRivals.children.every(e=>e.getAttribute('display')==='none'));
 map.mark(track.checkpoints.length,null);
 map.draw(3,undefined,null);
 assert.equal(flag.getAttribute('transform'),originalFlag);
 assert.equal(mapPractice.getAttribute('display'),'none');
 assert.equal(progress.getAttribute('stroke-dasharray'),'1000 1000','crossing the finish keeps the complete lap visible');
 assert.equal(samples,sampled);
 const section={start:practiceStart,end:practiceEnd};
 map.frame(section);
 map.mark(0,section);
 assert(!mapLine.getAttribute('d').endsWith('Z'),'open practice road keeps approach and exit');
 const sampleBudget=samples;
 map.draw(practiceStart,null,null);
 const [firstX,firstY]=pose(playerPin);
 map.draw(practiceEnd,null,null);
 const [lastX,lastY]=pose(playerPin);
 assert(Math.hypot(firstX-lastX,firstY-lastY)>42,'the section should be readable at practice scale');
 map.frame(section);
 assert.equal(samples,sampleBudget,'same segment cannot trigger another relief build');
 map.enlarge(true);
 map.inspect(10);
 assert.equal(byRole(routeMap,'survey-cursor').getAttribute('display'),'inline');
 map.inspect(null);
 map.enlarge(false);
 map.frame(null);
 map.mark(0,null);
 assert.equal(mapLine.getAttribute('d'),road,'restoring the whole circuit');
 assert.equal(flag.getAttribute('transform'),originalFlag);
 assert.equal(mapPractice.getAttribute('display'),'none');
}
assert.equal(routes.size,GAME_CATALOG.circuits.length,'all seven maps follow distinct actual routes');
assert.doesNotThrow(()=>makeMap({points:[]},()=>null).draw(8,0,[]));
console.log('PASS seven route maps preserve actual bends, heading, relief, lap progress, rivals and wraparound practice.');
