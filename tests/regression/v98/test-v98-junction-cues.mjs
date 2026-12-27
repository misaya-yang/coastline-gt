import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../../../src/catalog/game-catalog.mjs';
import {junctions} from '../../../assets/track/junction-guide.mjs';
import {cueAt,toGate,connectJunctionCue} from '../../../src/presentation/junction-cue.mjs';
import {postRegistry} from '../../../src/world/roadside-posts.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {routeArt} from '../../../src/presentation/tour-graphics.mjs';
import {createRoadBook,measureSection,mountainReadout} from '../../../src/presentation/road-profile.mjs';
import {grandRoute} from '../../../assets/track/grand-routes.mjs';

const originals=['ginestre','alpine','desert','city','forest','akina','bayin'];
// The quay is several metres below its return ramp. A metre-space post
// offset can still leave a leg in the air when the final shoulder is fitted.
function checkMounts(track,scene,legs,panel,posts){
 const land=createTerrain(T,scene,track,{quickArt:true,low:true});
 const floor=land.renderedGroundY??land.groundY;
 track.conformShoulderToGround(floor,land);
 scene.updateMatrixWorld(true);
 const fill=track.root.children.filter(o=>o.userData.vergeSector||o.userData.verge||o.name.startsWith('Branch embankment /'));
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,16);
 const matrix=new T.Matrix4(),foot=new T.Vector3();
 for(let slot=0;slot<legs.count;slot+=5){
  for(const leg of [slot,slot+1]){
   legs.getMatrixAt(leg,matrix);
   foot.set(0,-.5,0).applyMatrix4(matrix);
   const {x,y,z}=foot;
   assert.ok(posts.some(p=>Math.hypot(p.x-x,p.z-z)<.001),'both physical posts follow the rendered supports');
   ray.ray.origin.set(x,y+11,z);
   const shoulder=ray.intersectObjects(fill,false)[0]?.point.y??-Infinity;
   assert.ok(Math.max(shoulder,floor(x,z))-y>.05,track.circuitId+' floating approach or merge board');
  }
 }
 const {position:p}=panel.geometry.attributes;
 for(let i=0;i<p.count;i++){
  const q=track.project(p.getX(i),p.getZ(i));
  assert.ok(Math.abs(q.lateral)>q.width+.4,'panel does not project over a running lane');
  assert.ok(p.getY(i)>floor(p.getX(i),p.getZ(i))+1,'legend is clear of the cut bank');
  if(!q.branchId)assert.ok(track.checkpoints.every(s=>Math.abs(s-q.s)>16),'panel clears the timing gantry');
 }
}
assert.deepEqual(catalog.circuits.slice(0,7).map(c=>c.id),originals);
assert.deepEqual(originals.filter(id=>grandRoute(id)),originals);
for(const id of originals){
 assert.equal(routeArt(id).branches.length,id==='alpine'?2:0);
 assert.equal(routeArt(id,'grand').branches.length,({akina:2,city:1,desert:1})[id]??0);
}
for(const [circuitId,layout,shortcuts,spurs] of [['yunling','classic',3,1],['akina','grand',2,0],
 ['alpine','classic',2,0],['city','grand',1,0],['desert','grand',1,0]]){
const scene=new T.Scene();
const track=providers.createTrack(T,scene,{circuitId,layout,quickArt:true});
const forks=junctions(track),survey=routeArt(circuitId,layout);
const title=layout==='grand'?grandRoute(circuitId).localName:catalog.circuit(circuitId).localName;
assert.equal(survey.gravelFork,circuitId!=='city');
assert.equal(survey.length,track.length);
assert.equal(forks.filter(e=>e.deadEnd).length,spurs);
assert.equal(forks.filter(e=>!e.deadEnd).length,shortcuts);
assert.equal(survey.branches.length,forks.length);
const cue={hidden:true,dataset:{}},labels={},icon={setAttribute(k,v){this[k]=v;}},said=[];
const update=connectJunctionCue(track,k=>k==='junctionCue'?cue:icon,(k,v)=>{labels[k]=v;},s=>said.push(s));
for(const [i,e] of forks.entries()){
 const {road,start,end,length,deadEnd,side}=e;
 const fork=survey.branches[i];
 assert.equal(fork.id,e.id);
 assert(!fork.trace.includes('NaN')&&fork.trace.startsWith('M'));
 assert.equal(fork.trace.includes('l-3.6 3.6'),deadEnd);
 const [x,y,w,h]=survey.bounds.split(' ').map(Number);
 const [u,v]=fork.marker;
 assert.ok(u>=x+5&&v>=y+5&&u<=x+w-5&&v<=y+h-5,'numbered junction marker fits inside the detail map');
 if(!deadEnd){
  const xy=fork.profile.match(/-?\d+(?:\.\d+)?/g).map(Number);
  assert.ok(Math.abs(xy[0]-start*220/track.length)<.051&&Math.abs(xy.at(-2)-end*220/track.length)<.051,
   'the branch elevation trace connects at the same main-road stations as the drivable geometry');
 }
 // Check actual screen direction with Three's camera, independently of the
 // track lateral used to place the panels.
 const a=track.sample(start),b=road.sample(24),c=track.sample(start+24);
 const camera=new T.PerspectiveCamera(65,16/9,.1,500);
 camera.position.set(a.x,a.y+1.8,a.z);camera.lookAt(a.x+Math.sin(a.yaw),a.y+1.8,a.z+Math.cos(a.yaw));camera.updateMatrixWorld();
 const screen=p=>new T.Vector3(p.x,p.y,p.z).project(camera).x;
 assert.equal(side,screen(b)<screen(c)?1:-1);
 const d={s:start-98,speed:110};
 assert.equal(cueAt(track,{...d,practice:{}}),null);
 assert.equal(cueAt(track,{...d,countdown:1}),null);
 assert.equal(cueAt(track,{...d,routeBlocked:true}),null);
 assert.equal(cueAt(track,{...d,wrongWay:true}),null);
 update(d);assert.equal(cue.hidden,false);assert.equal(cue.dataset.branch,e.id);
 assert.equal(cue.dataset.phase,'approach');assert.equal(cue.dataset.side,side>0?'left':'right');
 assert.equal(labels.junctionDistance,'98 m');
 const before=said.length;
 update({...d,s:d.s+.9});
 assert.equal(said.length,before,'speech should announce a direction only once');
 const shared=road.sample(e.decision-4);
 const onMain=track.projectMain(shared.x,shared.z);
 assert.equal(cueAt(track,{s:onMain.s,speed:65})?.phase,'approach','no lost cue on the shared pavement');
 const at=length*.5;
 const onRoad={s:road.progressAt(at),branchId:e.id,branchS:at,yaw:road.sample(at).yaw,speed:80};
 const gate=track.checkpoints.find(s=>s>(end??start))??track.length;
 if(deadEnd){
  assert.match(labels.junctionTitle,/不通/);assert.doesNotMatch(labels.junctionDetail,/短/);
  update(onRoad);
  assert.equal(cue.dataset.phase,'dead');assert.match(labels.junctionDetail,/掉头/);
  assert.equal(toGate(e,at,gate),at+gate-start);
  update({...onRoad,yaw:onRoad.yaw+Math.PI});assert.equal(cue.dataset.phase,'return');
  update({...onRoad,gear:-1});assert.equal(cue.dataset.phase,'return');
 }else{
  assert(e.saved>0&&labels.junctionDetail.includes(String(Math.round(end-start-length))));
  update(onRoad);assert.equal(cue.dataset.phase,'active');
  if(['alpine','city','desert'].includes(circuitId)){
   assert.ok(e.technique&&labels.junctionDetail.includes(e.technique));
   assert.equal(cueAt(track,{...onRoad,branchS:length-road.mouths[1].d-4}).phase,'merge');
  }
  assert.equal(toGate(e,at,gate),length-at+gate-end);
  update({...onRoad,branchS:length-48});assert.equal(cue.dataset.phase,'merge');
  update({s:end-10,speed:70});assert(cue.hidden,'no second merge alert after taking the shortcut');
  update({s:end-180,speed:70});
  update({s:end-30,speed:70});assert.equal(cue.dataset.phase,'main-merge');
 }
}
update({s:10});assert.equal(cue.hidden,true);

// Pausing on the shortcut must not report the elevation or distance of
// the longer road, even when both are credited with the same race progress.
const controls={};
const el=id=>controls[id]??={children:[],hidden:true,setAttribute(k,v){this[k]=v;},appendChild(){},addEventListener(_event,fn){this.input=fn;}};
let inspected;
const map={mark(){},draw(){},enlarge(){},inspect(d,id){inspected={d,id};}};
const book=createRoadBook(track,el,map,title);
for(const {road,id,length} of forks){
 const branchS=length*.5;
 book('paused',{branchId:id,branchS,s:road.progressAt(branchS)});
 assert.equal(el('surveyLength').textContent,length<1000?Math.round(length)+' m':(length/1000).toFixed(2)+' km');
 assert.equal(el('profileLocation').textContent,Math.round(branchS)+' m');
 const expected=measureSection(road.sample,0,length);
 assert.equal(el('profileLine').d,expected.trace);
 assert.equal(el('profileRange').textContent,expected.rise.toFixed(1)+' m');
 el('roadCursor').value='250';el('roadCursor').input();
 assert.deepEqual(inspected,{d:length*.25,id});
}
book('paused',{branchId:null,s:1200});
assert.equal(el('surveyLength').textContent,(track.length/1000).toFixed(2)+' km');
assert.equal(el('surveyTitle').textContent,title+' · 主路');

const panel=scene.getObjectByName('Junctions / approach, fork, merge and turnaround');
const legs=scene.getObjectByName('Junctions / galvanized posts and backed panels');
const signs=forks.reduce((count,e)=>count+(e.deadEnd?3:4),0);
assert.equal(panel.geometry.attributes.position.count,4*signs);
assert.equal(legs.count,5*signs);
const posts=track.postContactsIn({minX:-1200,maxX:1200,minZ:-1200,maxZ:1200}).filter(p=>p.id.startsWith('junction:'));
assert.equal(posts.length,2*signs);
if(['alpine','city','desert'].includes(circuitId))checkMounts(track,scene,legs,panel,posts);
for(const post of posts){
 const near=track.project(post.x,post.z);
 assert(Math.abs(near.lateral)>near.width+1.8,post.id+' does not obstruct either road');
 assert.equal(post.radius,.046);
}
const raw=panel.geometry.attributes.position.array,rest=raw.slice();
assert(track.hitPost('junction:'+forks[0].id+':fork:0',{speed:24,dirX:0,dirZ:1}));
postRegistry(track).tick(.65);
const moved=Array.from(raw.keys()).filter(i=>Math.abs(rest[i]-raw[i])>.005);
assert(moved.length>=6&&moved.every(i=>i>=12&&i<24),'only the struck sign folds');
postRegistry(track).reset();
assert.deepEqual(rest,raw);
}
for(const layout of ['classic','grand']){
 const track=providers.createTrack(T,null,{circuitId:'akina',layout});
 const read=mountainReadout(track);
 let climbing=0,falling=0;
 for(const road of [track,...track.branches??[]]){
  for(let s=10;s<road.length-10;s+=11){
   const pose=road===track?{s}:{branchId:road.id,branchS:s,s:road.progressAt(s)};
   const info=read(pose);
   const grade=10*(road.sample(s+5).y-road.sample(s-5).y);
   assert.ok(Math.abs(info.grade-grade)<1e-7);
   assert.equal(info.height,Math.round(road.sample(s).y));
   if(grade>3){climbing+=11;assert.match(info.label,/上坡/);}
   if(grade< -3){falling+=11;assert.match(info.label,/下坡/);}
  }
 }
 assert.ok(climbing>(layout==='grand'?3000:800)&&falling>(layout==='grand'?3000:800));
}
console.log('PASS five networks, matching branch and profile projections, physical guidance, recovery and yielding signs.');
