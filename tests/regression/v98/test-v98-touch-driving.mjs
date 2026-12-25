import assert from 'node:assert/strict';
import {connectTouchDriving,railSteer,pedalTravel,touchSteeringResponse} from '../../../src/presentation/touch-driving.mjs';

const rect = (left,top,width,height) => ({left,top,width,height,right:left+width,bottom:top+height});
const box = rect(12,314,154,52), doc=new EventTarget(), win=new EventTarget();
const targets = new Map(['left','right','throttle','brake','handbrake','nitro'].map((name,i)=>{
  const b=new EventTarget();b.dataset={pedal:name};b.classList={toggle(){}};
  b.getBoundingClientRect=()=>rect([12,89,700,619,485,549][i],314,i<2?77:64,52);
  b.held=new Set();b.setPointerCapture=n=>b.held.add(n);b.hasPointerCapture=n=>b.held.has(n);b.releasePointerCapture=n=>b.held.delete(n);
  return [name,b];
}));
const hub={querySelectorAll:()=>[...targets.values()], querySelector:()=>({style:{setProperty(){}},getBoundingClientRect:()=>box})};
let driving=true;
const {touch,clear}=connectTouchDriving(hub,doc,win,()=>driving);
const fire=(target,type,args={})=>{
  const e=new Event(type,{cancelable:true});Object.assign(e,{pointerType:'touch',button:0,...args});(targets.get(target)??target).dispatchEvent(e);
};
const finger=(target,type,pointerId,clientX,clientY=340)=>fire(target,'pointer'+type,{pointerId,clientX,clientY});
const zero=()=>assert.deepEqual(touch,{throttle:0,brake:0,steer:0,steeringTouch:false,touchDriver:false,handbrake:false,nitro:false});
assert.equal(railSteer(86,12,154),0);assert.equal(railSteer(91,12,154),0);
assert.equal(railSteer(900,12,154),1);assert.equal(railSteer(0,12,154),-1);
assert.ok(Math.abs(railSteer(105,12,154)+railSteer(73,12,154))<1e-12);
assert.equal(pedalTravel(340,334,52),1);assert.ok(pedalTravel(340,313,52)>.4&&pedalTravel(340,313,52)<.6);assert.equal(pedalTravel(340,280,52),0);
for(const mode of ['smooth','balanced','sharp'])for(const x of [-1,0,1])assert.equal(touchSteeringResponse(x,mode),x);
assert.ok(touchSteeringResponse(.5,'smooth')<.5&&touchSteeringResponse(.5,'sharp')>.5);
assert.equal(touchSteeringResponse(.5,'balanced'),.5);assert.equal(touchSteeringResponse(-.5,'sharp'),-touchSteeringResponse(.5,'sharp'));
zero();driving=false;finger('right','down',1,120);zero();driving=true;
finger('right','down',1,106);assert.ok(touch.steer>.09&&touch.steer<.2);assert.equal(touch.steeringTouch,true);
finger('throttle','down',2,735);assert.equal(touch.throttle,1);
finger('left','down',3,13);assert.ok(touch.steer>0,'a stray thumb must not steal steering');
finger('right','move',1,158);assert.equal(touch.steer,1);finger('right','move',1,92);assert.equal(touch.steer,0);
finger('right','move',1,15);assert.equal(touch.steer,-1);assert.equal(touch.throttle,1);
finger('throttle','move',2,735,313);assert.ok(touch.throttle>.4&&touch.throttle<.6);
finger('throttle','move',2,640);assert.equal(touch.throttle,0);assert.equal(touch.brake,1);
finger('throttle','move',2,735);assert.equal(touch.throttle,1);assert.equal(touch.brake,0);
finger('throttle','move',2,515);assert.equal(touch.handbrake,true);assert.equal(touch.throttle,0);assert.equal(touch.steer,-1);
finger('throttle','move',2,579);assert.equal(touch.nitro,true);assert.equal(touch.handbrake,false);
finger('throttle','move',2,734);assert.equal(touch.nitro,false);assert.equal(touch.throttle,1);
finger('brake','down',4,640);assert.equal(touch.brake,1);assert.equal(touch.throttle,0,'independent brake overrides crossed feet');
finger('brake','cancel',4,640);assert.equal(touch.throttle,1);
finger('nitro','down',5,580);assert.equal(touch.nitro,true);finger('handbrake','down',6,515);assert.equal(touch.handbrake,true);
fire('right','lostpointercapture',{pointerId:1});assert.equal(touch.steer,0);assert.equal(touch.throttle,1);assert.equal(touch.steeringTouch,false);
finger('throttle','move',2,424);assert.equal(touch.throttle,0);
fire(win,'pagehide');zero();assert.equal(targets.get('throttle').held.size,0);
for(const name of ['orientationchange','blur']){finger('throttle','down',2,735);fire(win,name);zero();finger('throttle','move',2,735);zero()}
finger('left','down',7,15);doc.hidden=true;fire(doc,'visibilitychange');zero();doc.hidden=false;
// Fallback when pointer capture is unavailable: global move + release still work.
const a=targets.get('left');a.setPointerCapture=()=>{throw Error('unsupported')};
finger('left','down',8,25);finger(win,'move',8,146);assert.ok(touch.steer>.65);finger(win,'up',8,146);assert.equal(touch.steer,0);assert.equal(touch.touchDriver,true,'coasting preserves the analogue steering feel');fire(win,'keydown',{code:'KeyW'});zero();
finger('throttle','down',9,735);clear();zero();
console.log('Touch steering trim, full lock/reversal, pedal cross-slide/feathering, concurrent inputs and interruption safety passed.');
