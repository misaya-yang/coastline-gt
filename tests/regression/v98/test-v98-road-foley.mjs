import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mountRoadFoley,roadTargets} from '../../../assets/audio/traction/road-foley.mjs';
import {TREAD,RATE} from '../../../assets/audio/traction/slices.mjs';

const source=await readFile(new URL('../../../assets/audio/traction/tread.mp3',import.meta.url));
assert(source.length>80000&&source.length<250000,'one compressed bank');
let end=0;
for(const [first,count,loop] of Object.values(TREAD)){
 assert(first>end+.06*RATE);
 assert(count>RATE*.28&&(!loop||count>1.5*RATE));
 end=first+count;
}
const cruise={speed:25,surface:'asphalt',frontScrub:0,rearScrub:0,throttle:1,frontLoad:.54};
const sliding={...cruise,frontScrub:.35,rearScrub:.82,driftAngle:.28,rearTyreWork:.84};
const dry=roadTargets(sliding,'clear'),rain=roadTargets(sliding,'rain');
assert(dry.slide>.7&&dry.skate>.55&&dry.rub>.4);
const catching={...sliding,steer:.14,handbrake:.01};
const opposite=roadTargets(catching,'clear');
assert(opposite.counter>.9&&opposite.rub>dry.rub,'corrective front slip joins the moving rear');
assert.equal(roadTargets({...catching,steer:-.14},'clear').counter,0);
assert.equal(roadTargets({...catching,steer:-.14,driftAngle:-.28},'clear').counter,opposite.counter);
assert.equal(roadTargets({...catching,handbrake:.95},'clear').counter,0);
assert.equal(roadTargets({...cruise,steer:.29,handbrake:1},'clear').slide,0,'the key alone cannot trigger drift audio');
assert(rain.spray>1.7*roadTargets(cruise,'rain').spray);
assert(roadTargets({...sliding,speed:35},'clear').scrubSpeed>roadTargets({...sliding,speed:13},'clear').scrubSpeed);
assert.equal(rain.boost,0,'turbo pressure and throttle never operate the bottle');
assert(rain.spray>.2&&rain.slide<dry.slide*.36);
const residual=roadTargets({...sliding,wetness:.54,precipitation:0},'dynamic',.7);
assert(residual.spray>0&&residual.slide>rain.slide&&residual.slide<dry.slide);
assert.equal(roadTargets({...cruise,wetness:0,precipitation:1},'dynamic',.92).spray,0,
 'roof rain does not produce tyre spray without a wet surface');
assert(roadTargets({...sliding,roadSurface:'packedGravel'},'clear').gravel>.5);
assert.equal(roadTargets({...sliding,surface:'gravel'},'clear').slide,0);
assert.equal(roadTargets({...sliding,surface:'grass'},'clear').gravel,0);
for(const source of [cruise,{...cruise,brake:1,frontTyreWork:.99,boostPressure:1},
 {...sliding,airborne:true,boostActive:true},{...sliding,speed:0}]){
 const v=roadTargets(source,'clear');
 assert.equal(v.rub+v.slide+v.skate+v.spray+v.gravel+v.boost,0);
}
const contact=(normalLoad,slipRatio=0)=>({normalLoad,slipRatio,grounded:true,slipAngle:.011});
const wheels=[contact(2800),contact(3600),contact(1700),contact(4100,-.87)];
const spin=roadTargets({...cruise,wheels},'clear');
assert(spin.pan>0&&spin.slide>.3,'a loaded, locking wheel produces directional tyre slip');
wheels[0].surface='gravel';
assert(roadTargets({...cruise,wheels},'clear').gravelPan<0,
 'a left wheel contacting loose stone is distinct from a heavier right axle load');
assert(roadTargets({...cruise,lateral:-5,shoulderRatio:.5},'clear').gravelPan>.5);
assert(roadTargets({...cruise,lateral:5,shoulderRatio:.5},'clear').gravelPan<-.5);
assert(Math.abs(roadTargets({...cruise,lateral:-4,roadGravelRatio:1,shoulderRatio:.5},'clear').gravelPan)<1e-6,
 'continuous dirt track is not heard as a narrow shoulder');
wheels[0].surface='asphalt';
wheels[3].grounded=false;
assert.equal(roadTargets({...cruise,wheels},'clear').slide,0,'a free wheel cannot squeal');
for(const w of wheels)w.grounded=false;
assert.equal(roadTargets({...sliding,wheels},'rain').spray,0);
const wetJump=roadTargets({...sliding,boostActive:true,boostLocked:true},'clear');
assert.equal(wetJump.boost,0);

let requests=0;
const previous=globalThis.fetch;
globalThis.fetch=async (url,opt)=>{
 assert(url.endsWith('/assets/audio/traction/tread.mp3')&&opt.signal);
 requests++;return {ok:true,arrayBuffer:async()=>source};
};
const names=new Map(Object.entries(TREAD).map(([name,[i]])=>[i,name])),started=[],active=new Set();
const param=()=>({value:0,setTargetAtTime(n,t,q){assert(Number.isFinite(n+t+q)&&q>0);this.value=n;}});
const node=()=>({connect(dest){this.dest=dest;},disconnect(){this.dest=null;},gain:param(),frequency:param(),Q:param(),pan:param()});
const shots=[];
const loop=key=>[...active].find(n=>n.key===key);
const ctx={state:'running',currentTime:0,createGain:node,createBiquadFilter:node,createStereoPanner:node,
 async decodeAudioData(arr){assert.equal(arr,source);return {duration:(end+400)/RATE};},
 createBufferSource(){return {...node(),playbackRate:param(),start(t,offset){
  const key=names.get(Math.round((this.loop?this.loopStart:offset)*RATE));assert(key);
  this.key=key;started.push(key);active.add(this);
  if(!this.loop){shots.push({key,rate:this.playbackRate.value,level:this.dest.gain.value});this.stop();}
 },stop(){active.delete(this);this.onended?.();}}}
};
try{
 const audio=mountRoadFoley(ctx,node(),{voice:{tyre:1},weather:'clear',low:false});
 const play=(frame,n=1)=>{
  for(let i=0;i<n;i++){ctx.currentTime+=1/60;audio.update(frame,0,'chase',1);}
 };
 play({speed:0,gear:0});assert.equal(requests,0,'silent menu');
 play(cruise);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(audio.status,'ready');
 const boost={...cruise,boostActive:true,boostAmount:1,boostReserve:.4,longitudinalAccel:9};
 play(boost,2);
 const jet=loop('jet'),onset=jet.dest.gain.value,rise=jet.playbackRate.value;
 play(boost,55);
 const loaded=jet.dest.gain.value;
 assert(onset>loaded*1.24&&jet.playbackRate.value>rise,'opening rush settles into loaded flow');
 play({...boost,shifting:true},4);
 assert(jet.dest.gain.value<loaded*.75,'the held jet yields through a shift');
 play(boost,7);play(cruise,38);
 assert.deepEqual(started,['open','jet','vent'],'one pressure attack, one held loop and a single valve release');
 assert(shots[0].rate>1.5&&shots[1].level>0&&shots[1].level<shots[0].level);
 play(sliding,32);
 const rear=loop('slide'),priorRate=rear.playbackRate.value,priorLevel=rear.dest.gain.value,priorRub=loop('rub').dest.gain.value;
 play(catching,12);
 assert(rear.playbackRate.value<priorRate*.90&&rear.dest.gain.value<priorLevel*.76&&loop('rub').dest.gain.value>priorRub,
   'opposite lock transfers work to the front contact patch before grip returns');
 play(cruise,70);
 assert.deepEqual(started.slice(3),['rub','slide','skate','bite']);
 assert.equal(active.size,0,'quiet loops retire');
 for(const end of [{...cruise,airborne:true},{...cruise,impact:.66},{...cruise,surface:'gravel'}]){
  play(sliding,19);play(end);play(cruise,58);
 }
 play({...sliding,wetness:1},33);play({...cruise,wetness:1},8);play(cruise,60);
 assert(started.includes('spray'));
 assert.equal(started.filter(k=>k==='bite').length,1,'no dry grip chirp over water, a jump, a strike or a loose verge');
 play(boost,16);audio.clear();play(boost,1);
 assert.equal(started.filter(k=>k==='open').length,2,'no replayed activation on resume');
 assert.equal(requests,1);audio.dispose();assert.equal(active.size,0);
 globalThis.fetch=async()=>({ok:false});
 const failed=mountRoadFoley(ctx,node(),{weather:'rain',low:true});
 failed.update(cruise,.5,'cockpit',.5);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(failed.status,'unavailable');failed.dispose();
}finally{
 globalThis.fetch=previous;
}
console.log('Tyre loads, shoulder, residual water, bottle edge gating and lazy loop disposal PASS');
