// Deterministic chainage plan for local patch repairs. The road shader reads
// the same plan as the shallow drainage field, so repairs and ponding stay put.
import {serviceCovers} from '../road-services.mjs';

const plans={
 yunling:{bay:64,chance:.62,utility:.04,seed:389},
 ginestre:{bay:67,chance:.73,utility:.34,seed:82},
 desert:{bay:65,chance:.68,utility:.06,seed:675},
 alpine:{bay:60,chance:.64,utility:.14,seed:211},
 city:{bay:49,chance:.88,utility:.67,seed:121},
 forest:{bay:73,chance:.66,utility:.12,seed:179},
 akina:{bay:62,chance:.48,utility:.23,seed:61},
 bayin:{bay:56,chance:.71,utility:.15,seed:294}
};
const surveys=new WeakMap();
const mix=(a,b,t)=>a+(b-a)*t;
const hash=(i,seed)=>{
 let n=Math.imul(i+seed,0x7feb352d);
 n=Math.imul(n^(n>>>16),0x846ca68b);
 return ((n^(n>>>15))>>>0)/4294967296;
};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

export function surveyPavementRepairs(track){
 if(surveys.has(track))return surveys.get(track);
 const plan=plans[track.circuitId];
 if(!plan)return null;
 const {length,width}=track;
 const count=Math.max(1,Math.round(length/plan.bay)),pitch=length/count;
 const service=new Map(serviceCovers(track).map(([s,d,rotation])=>[Math.floor(s/pitch),[s,d,rotation]]));
 const repairs=Array.from({length:count},(_,i)=>{
  const r=k=>hash(31*i+k,plan.seed);
  const cover=service.get(i);
  if(cover){
   const [station,d,rotation]=cover;
   const halfLength=clamp(Math.min(station-i*pitch,(i+1)*pitch-station)-.20,.65,2.18);
   return {active:true,type:'trench',station:station+.01,d,halfLength,halfWidth:mix(.78,1.30,r(2)),
    age:mix(.28,.81,r(3)),skew:.18*Math.sin(rotation),bow:.035,depth:mix(.003,.013,r(5))};
  }
  const side=r(1)>.5?1:-1;
  const utility=r(2)<plan.utility;
  const lane=r(3)>.59&&!utility;
  const halfLength=utility?mix(.44,1.28,r(4)):lane?mix(5.3,16.8,r(4)):mix(1.09,4.98,r(4));
  const halfWidth=utility?mix(1.65,2.91,r(5)):lane?mix(1.96,2.94,r(5)):mix(.30,1.45,r(5));
  const safe=halfLength+3.1;
  const station=i*pitch+mix(safe,pitch-safe,r(6));
  const d=clamp(side*(lane?width*.5:utility?width*.42:width*mix(.51,.84,r(7))),-width+.11+halfWidth,width-.11-halfWidth);
  const type=utility?'trench':lane?'resurface':'hand-laid';
  const age=r(8);
  const fullyPaved=[station-halfLength,station,station+halfLength].every(s=>!/gravel/i.test(track.surfaceType?.(s)??''));
  const active=r(0)<plan.chance&&fullyPaved;
  return {
   active,type,station,d,halfLength,halfWidth,age,
   skew:(r(9)-.5)*(utility?1.03:lane?.10:.43),
   bow:(r(10)-.5)*(lane?.065:.17),
   depth:active?mix(.003,.023,age)*(utility?1:lane?.65:.80):0
  };
 });
 const survey={repairs,count,pitch};
 surveys.set(track,survey);
 return survey;
}

// GLSL uses this axis convention too. station is kept within the cell used by
// its plan, so the first and final sectors do not duplicate a patch.
export function pavementRepairSettlement(repair,station,lateral){
 if(!repair?.active)return 0;
 const x=lateral-repair.d,y=station-repair.station+x*repair.skew;
 const u=x+y*repair.bow;
 const rim=Math.max(Math.abs(u)/repair.halfWidth,Math.abs(y)/repair.halfLength);
 const blend=clamp((rim-.48)/.58,0,1);
 return repair.depth*(1-blend*blend*(3-2*blend));
}

export function makeRepairTexture(T,survey){
 const {repairs,count}=survey;
 const data=new Float32Array(count*8);
 repairs.forEach((r,i)=>{
  data.set([r.d,r.station,r.halfWidth,r.halfLength],i*4);
  data.set([r.skew,r.bow,r.age,r.active?(r.type==='trench'?1:r.type==='resurface'?2:3):0],4*(count+i));
 });
 const texture=new T.DataTexture(data,count,2,T.RGBAFormat,T.FloatType);
 texture.name='Road survey / patch dimensions and binder age';
 texture.needsUpdate=true;
 return texture;
}
