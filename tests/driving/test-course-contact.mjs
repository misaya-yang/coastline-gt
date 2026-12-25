// Signed wheel contact, material dynamics and true crest clearance. Direct
// physics replays at 120 Hz; no screen-space shakes or scripted jumps.
import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createVehicle,ROAD_MATERIALS} from '../../src/driving/physics.mjs';
const h=1/120,clamp=(x,l,u)=>Math.max(l,Math.min(u,x)),ang=a=>Math.atan2(Math.sin(a),Math.cos(a));
const flat={length:1e5,width:20,sample:s=>({s,x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,lateral:x,y:0,yaw:0}),hasRail:()=>false};
const pretty=obj=>JSON.stringify(obj,(_,v)=>typeof v==='number'?+v.toFixed(4):v);
function bench(id){
 const tr={...flat,circuitId:'bayin',surfaceType:()=>id},c=createVehicle(tr,{model:'r8',autoRecover:false}),q=c.state;
 let ride=0,n=0,air=0,turn=0;for(let i=0;i<3000&&q.speed<100/3.6;i++){
   c.update(h,{throttle:1});if(q.speed>18){n++;ride+=q.suspensionTravel**2;}air+=+q.airborne;
 }
 assert.equal(q.roadSegment,id);assert.equal(q.onCourse,true);assert.equal(air,0);
 const start=q.z;for(let j=0;j<1000&&q.speed>.08;j++)c.update(h,{brake:1});
 const stop=q.z-start,r=createVehicle(tr,{model:'r8',autoRecover:false}),u=r.state;
 for(let j=0;j<2400&&u.speed<22;j++)r.update(h,{throttle:1});
 for(let j=0;j<120;j++){r.update(h,{steer:1,throttle:.53,digitalSteer:true});turn=Math.max(turn,Math.abs(u.yawRate*u.speed));}
 return {stop,turn,ride:Math.sqrt(ride/n)};
}
const mats=Object.fromEntries(Object.keys(ROAD_MATERIALS).map(id=>[id,bench(id)]));
for(const [grippiest,lessGrip] of [['asphalt','chipSeal'],['chipSeal','wornAsphalt'],['wornAsphalt','packedGravel'],['packedGravel','gravel']]){
 const a=mats[grippiest],b=mats[lessGrip];assert(a.stop+.35<b.stop&&a.turn>b.turn+.10&&a.ride+.00028<b.ride,
   'measured stopping, turning and suspension RMS distinguish '+grippiest+' from '+lessGrip);
}
function drain(s,d){if(s<190||s>255)return 0;const x=(d-4.94)/.42;if(Math.abs(x)>=1)return 0;return Math.min(1,(s-190)/3,(255-s)/3)*.13*(1-x*x)**2;}
const plain={...flat,width:6.2,surfaceY:()=>0};
const channel={...plain,gutterAt:s=>s>190&&s<255?{side:1,center:4.94,width:.84,depth:.13}:null,
 gutterDepth:drain,surfaceY:(s,d)=>-drain(s,d)};
function gutterTape(tr,enter){
 const c=createVehicle(tr,{model:'gt3'}),q=c.state;c.reset(8);q.x=q.lateral=enter?4.30:1;
 let peak=0,depth=0,low=0,early=null,clears=false;
 for(let i=0;i<3000&&q.s<230;i++){
   c.update(h,{throttle:q.speed<18.1?.75:.2,brake:q.speed>18.4?.15:0,steer:enter&&q.s>192&&q.s<206?-.23:0});
   if(q.s>193&&q.s<202)low=Math.min(low,q.y);
   if(!early&&q.s>196)early={vx:q.vx,yaw:q.yaw,s:q.s};
   peak=Math.max(peak,q.gutterSupport);depth=Math.max(depth,q.gutterDepth);
   if(q.s>220&&!q.gutterContact&&q.gutterSupport===0)clears=true;
 }
 return {peak,depth,low,early,clears,endX:q.x};
}
const g=gutterTape(channel,true),p=gutterTape(plain,true),miss=gutterTape(channel,false);
assert(g.peak>.5&&g.depth>.055&&g.low<-.025&&g.clears,'wheel drops into finite channel and can escape');
assert(miss.peak===0&&miss.low===0&&miss.endX===1&&p.peak===0);
assert(Math.abs(g.early.vx)<Math.abs(p.early.vx)-.10&&Math.abs(g.early.yaw-p.early.yaw)<.0001,'support slows outward velocity instead of auto steering');
function leap(tr,start,stop,target,follow){
 const c=createVehicle(tr,{model:'chiron',autoRecover:false}),q=c.reset(start);let peak=0,air=0,land=0,impact=0,once=false,yawChange=0,landingS=null;
 for(let i=0;i<15000&&q.s<stop;i++){
   const was=q.airborne,old=Math.atan2(q.vx,q.vz),v=q.speed;
   let steer=0;if(follow){const point=tr.sample(q.s+7+v*.40);steer=clamp(ang(q.yaw-Math.atan2(point.x-q.x,point.z-q.z))*2.65,-1,1);}
   c.update(h,{throttle:q.speed<target?1:0,brake:was?.8:q.speed>target+.3?.30:0,steer:was?.82:steer});
   if(was&&q.airborne){yawChange=Math.max(yawChange,Math.abs(ang(old-Math.atan2(q.vx,q.vz))));assert(v-q.speed<.022,'no in-air tire braking');}
   if(q.airborne){peak=Math.max(peak,q.groundClearance);air+=h;once=true;assert.equal(q.normalLoad,0);}
   if(was&&!q.airborne){land++;impact=Math.max(impact,q.landingImpact);landingS=q.s;}
   assert(q.groundClearance>=0&&Number.isFinite(q.y),'nonnegative physical clearance');
 }
 assert(q.s>=stop,'reach end of measured crest');return {peak,air,land,impact,yawChange,landingS};
}
const hump=s=>{const x=(s-430)/21.5;return Math.abs(x)<1?1.2*(1-x*x)**3:0;};
const hill={...flat,crestPhysics:true,sample:s=>({s,x:0,y:hump(s),z:s,yaw:0}),project:(x,z)=>({s:z,lateral:x,y:hump(z),yaw:0}),surfaceY:s=>hump(s)};
const slow=leap(hill,8,500,16),fast=leap(hill,8,500,42),noRamp=leap({...plain,crestPhysics:true},8,500,42);
assert(!slow.land&&!slow.air&&!noRamp.land&&!noRamp.air,'slow or flat must never invent a jump');
assert(fast.land===1&&fast.air>.18&&fast.peak>.07&&fast.impact>.55&&fast.yawChange<1e-6,'single real gravity-driven flight, no midair steering');
assert.equal(noRamp.peak,0);console.log('Five quantitative materials',pretty(mats),'physical gutter',pretty(g),'ballistic fixture',pretty(fast));
function actualGutter(track,model,channel,enable){
 const tr=enable?track:{...track,gutterAt:undefined,gutterDepth:undefined},c=createVehicle(tr,{model,autoRecover:false}),q=c.state;
 c.reset(channel.start-54);let n=0,side=0,peak=0,depth=0,rail=0,escaped=false;
 for(let i=0;i<3600&&q.s<channel.end+14;i++){
   const v=q.speed,look=3.9+.22*v,p=track.sample(q.s+look);
   const d=channel.side*(Math.abs(channel.center)-c.halfWidth*.82+.022)*
     clamp(1-Math.max(0,channel.start-q.s)/54,0,1)*clamp(1-Math.max(0,q.s-channel.end)/26,0,1);
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const steer=clamp(ang(q.yaw-Math.atan2(x-q.x,z-q.z))*3.45,-1,1);
   c.update(h,{steer,throttle:clamp(.22+(12.3-v)*.55,0,.83),brake:clamp((v-12.6)*.35,0,.85)});
   if(q.gutterContact){n++;assert(q.gutterWheels!==0);}
   if(q.gutterSupport>0){peak=Math.max(peak,q.gutterSupport);side=q.gutterSide;}
   depth=Math.max(depth,q.gutterDepth);rail=Math.max(rail,q.impact);
   if(q.s>channel.end+6&&!q.gutterContact)escaped=true;
 }
 return {channel:channel.id,side,n,peak,depth,rail,escaped};
}
if(!process.argv.includes('--fixtures')){
 const tr=createTrack(T,null,{circuitId:'bayin'}),at=tr.crest.s;
 for(const [i,f] of [.1,.22,.43,.6,.85].entries())assert.equal(tr.surfaceType(tr.length*f),Object.keys(ROAD_MATERIALS)[i]);
 const terrainSlow=leap(tr,at-116,at+43,16,true),terrainFast=leap(tr,at-148,at+43,39,true);
 assert(!terrainSlow.land&&!terrainSlow.air,'actual Bayin crest at 58 km/h stays weighted');
 assert(terrainFast.land===1&&terrainFast.peak>.025&&terrainFast.air>.13&&Math.abs(at-terrainFast.landingS)<30,'actual integrated ridge yields measured underbody clearance');
 const m=createTrack(T,null,{circuitId:'akina'});let sections=0,previous=false,maxDepth=0,seen=new Set();
 for(let s=0;s<m.length;s+=1){const q=m.gutterAt(s),present=!!(q&&q.depth>.018&&m.gutterDepth(s,q.center)>.018);
   if(present){if(!previous)sections++;seen.add(q.side);maxDepth=Math.max(maxDepth,m.gutterDepth(s,q.center));}
   previous=present;
 }
 assert(sections>=4&&seen.size===2&&maxDepth>.043,'real geometric inside drains on both alternating turns');
 for(const [model,channel] of [['gt3',m.gutterRanges[0]],['f40',m.gutterRanges[1]]]){
  const a=actualGutter(m,model,channel,true),b=actualGutter(m,model,channel,false);
  assert(a.n>150&&a.depth>.07&&a.peak>.4&&a.side===channel.side&&a.escaped&&a.rail===0&&b.n===0&&b.peak===0,'drive actual left and right open U-sections, exit on normal tires');
  console.log('Actual wheel / gutter',model,pretty(a));
 }
 console.log('Production Akina gutter runs + sides',sections,[...seen],maxDepth,'Bayin crest slow/fast',pretty(terrainSlow),pretty(terrainFast));
}
console.log('PASS five material bands, signed real-wheel groove contact, no free steering, grounded / actual travel / real landing.');
