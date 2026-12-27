// Three independent drivers operate the same steering, pedals and nitro as the player.
// Track information is a read-only map for braking/sightlines, never a spline constraint.
import {createVehicle,VEHICLE_DYNAMICS,ROAD_MATERIALS} from '../driving/physics.mjs';
import {createRace} from './race.mjs';
import {surveyLine,navigateFork,inSight} from './rival-forks.mjs';

const H=1/120, THINK=4, START=8, CAR_SEPARATION=2.70;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const sat=v=>clamp(v,0,1);
const smooth=v=>{v=sat(v);return v*v*(3-2*v);};
const mix=(a,b,t)=>a+(b-a)*t;
const wrap=(s,l)=>((s%l)+l)%l;
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const secureSide=p=>Math.max(CAR_SEPARATION,p.wide+1.60);
const NO_TRAFFIC=Object.freeze([]);
export const RIVAL_PACES=Object.freeze(['club','sport','pro']);
const presets={
 club:{top:.85,grip:.72,brake:-1.05,power:.81,attack:.72,boost:false},
 sport:{top:1,grip:1,brake:0,power:1,attack:1,boost:true},
 pro:{top:1.11,grip:1.155,brake:.65,power:1.065,attack:1.12,boost:true}
};
// A stopped car needs room in front to steer around another parked car: its
// tyres cannot translate it sideways at zero speed. With a 4.06 m body, 9.5 m
// centre spacing leaves >5 m of manoeuvring distance; the back row does not
// occupy an escape lane before the two front drivers have chosen a line.
const variants=[
 {id:'mira',name:'Mira Costa',color:0xc5b193,grid:[-9.5,-2.48],seed:1.91,max:57.5,g:9.65,brake:8.1,power:.96,bias:-.56,look:.38,attack:.34},
 {id:'eli',name:'Eli Moretti',color:0x6f929c,grid:[-9.5,2.48],seed:3.69,max:54.5,g:9.90,brake:8.4,power:.91,bias:.57,look:.35,attack:.51},
 {id:'nina',name:'Nina Ferri',color:0xbb784a,grid:[-20,0],seed:5.19,max:58.6,g:9.15,brake:7.7,power:1,bias:.08,look:.40,attack:.83}
];

/** Three rival controllers using the same fixed-step vehicle as the player.
 * Optional extraTraffic for update(): [{id,state,halfWidth,halfLength,fixed}].
 * Entries are read-only, in metres along/across the circuit, max 24. A fixed
 * obstruction can span multiple lanes; it does not alter the shared physics.
 */
export function createRivals(track,{model='930',field,pace='sport',handling='foundation',weather='clear',weatherSeed}={}) {
 if(!(track?.length>70)||typeof track.sample!=='function'||typeof track.project!=='function')throw new TypeError('createRivals needs a sampled race circuit');
 if(!RIVAL_PACES.includes(pace))pace='sport';
 const dynamic=weather==='dynamic';
 const sky=dynamic||weather==='rain'||weather==='fog'?weather:'clear';
 // Weather changes the pace *plan*, not a hidden governor on the vehicle.
 // Rain reserves braking traction; fog limits the distance a driver can
 // comfortably commit to at speed while dry handling remains unchanged.
 const sightSpeed=sky==='fog'?.79:sky==='rain'?.90:1;
 const sightGrip=sky==='fog'?.86:sky==='rain'?.78:1;
 const sightBrake=sky==='fog'?.88:sky==='rain'?.78:1;
 const setup=presets[pace];
 const length=track.length, halfWidth=track.width||6.2;
 const offsetLimit=Math.max(.2,halfWidth-1.43);
 const distance=(to,from)=>wrap(to-from+length/2,length)-length/2;
 const main=surveyLine(track);
 const branches=track.rivalForks?track.branches.filter(b=>!b.deadEnd).map(b=>surveyLine(track,b)):[];
 // A short steering lookahead is not enough to commit to an overtake:
 // there must also be space to pass and come back before a sharp bend.
 function clearPassRun({read,severity},s,headway,egoPace,leaderPace){
  const horizon=clamp(headway+8+Math.max(egoPace,leaderPace)*4.0,36,75);
  for(let m=0;m<=horizon;m+=5)if(read(severity,s+m)>.0175)return false;
  return read(severity,s+horizon)<=.0175;
 }
 function bypassAt({read,severity},p,s,pace,curve){
  if(!p||Math.abs(p.pace)>=.45)return false;
  // While stationary only the bend under us and the next short stretch
  // matter. The regular 18–48 m curve guard here used to prevent any
  // bypass on the real start straight because of the bend *beyond* it.
  return curve<.012||(pace<3.3&&Math.max(read(severity,s),read(severity,s+4.5),read(severity,s+9.5))<.016);
 }
 // Survey the mapped convex crest, rather than imposing a circuit-wide cap.
 // A driver can send it at normal speed when settled. Only an approach with
 // a yaw/line mismatch needs a lift, and the jump itself isn't a passing lane.
 let crest=null;
 if(track.crest&&Number.isFinite(track.crest.s)){
  const s=track.crest.s,h=4,lo=track.sample(s-h).y,hi=track.sample(s+h).y,ctr=track.sample(s).y;
  const slope=(hi-lo)/(2*h),curvature=(lo+hi-2*ctr)/(h*h*Math.pow(1+slope*slope,1.5));
  if(curvature<-.002)crest={s,lift:Math.sqrt(9.81/(Math.sqrt(1+slope*slope)*-curvature))};
 }
 const signedStyle=(s,p)=>Math.sin(2*Math.PI*(2*s/length)+p.seed)*.5 + Math.sin(2*Math.PI*(5*s/length)+p.seed*2)*.5;
 function wall({edge},s,side){
  if(edge&&s>=edge.start){
   const d=s-edge.start;
   if(d<=edge.length){
    const run=edge.rails.find(r=>r.side===side&&d>=r.start&&d<=r.end);
    return run?{outer:run.base(d)+.17}:null;
   }
   s=edge.end+d-edge.length;
  }
  if(typeof track.barrierFaces==='function')return track.barrierFaces(wrap(s,length)).find(f=>f.side===side)??null;
  if(track.hasRail?.(wrap(s,length),side))return {inner:halfWidth+1.4,outer:halfWidth+1.7};
  return null;
 }
 function makeSpeedMap(p,model,{edge,start,count,ds,severity,grade,surface}) {
  const performanceOffset={930:0,svj:5,f40:3,gt3:4,chiron:7,r8:4,amggt:3,gtr:3}[model]??0;
  const gripOffset={930:0,svj:.25,f40:.08,gt3:.55,chiron:.15,r8:.28,amggt:.22,gtr:.32}[model]??0;
  const spec=VEHICLE_DYNAMICS[model]||VEHICLE_DYNAMICS['930'];
  // The heavy quad-turbo can reach a switchback substantially faster than
  // the lightweight RWD cars. Give its driver the actual chassis yaw-settle
  // margin in the braking map; don't nerf its engine, teleport to an apex,
  // or brake late only after the bumper has reached the outer verge.
  const heavy=smooth((spec.kg-1660)/325);
  const cornerBudget=p.g+gripOffset-heavy*1.42;
  const max=p.max+performanceOffset;
  const mixed=typeof surface==='function';
  const limits=Float64Array.from(severity,(k,i)=>{
   const mat=mixed?ROAD_MATERIALS[surface(start+i*ds)]:null;
   return Math.min(max+1.45*signedStyle(start+i*ds,p), Math.sqrt(cornerBudget*(mat?.lateral??1)/Math.max(k,.0016)));
  });
  // Back-propagate a real braking budget to the preceding straight. Second
  // pass smooths the seam; no changes are applied to a vehicle's velocity.
  for(let i=edge?count-2:count*2-1;i>=0;i--){
   const j=i%count,next=limits[(j+1)%count];
   limits[j]=Math.min(limits[j],Math.sqrt(next*next+2*clamp(p.brake+5*grade[j]-heavy*1.35,5.35,10)*(mixed?(ROAD_MATERIALS[surface(start+j*ds)]?.longitudinal??1):1)*ds));
  }
  return limits;
 }
 const units=variants.map((original,i)=>{
  // Single-make replays may omit the field. In a live race the visible grid
  // supplies the chassis, axle load, transmission and engine of each driver.
  const chassis=Object.hasOwn(VEHICLE_DYNAMICS,field?.[i])?field[i]:model;
  const style={...original,risk:original.attack,max:original.max*setup.top*sightSpeed,g:original.g*setup.grip*sightGrip,brake:(original.brake+setup.brake)*sightBrake,
   power:Math.min(1,original.power*setup.power),attack:sat(original.attack*setup.attack)};
  // Humans may use the existing off-course reset. Robots drive back instead.
  const car=createVehicle(track,{model:chassis,handling,weather:sky,weatherSeed,autoRecover:false,roadsidePosts:true}),race=createRace(track);
  const plan={};
  // Calculate both plans once. Blend only the current braking targets
  // as water accumulates, never the car's velocity or position.
  const survey=line=>({line,speedMap:makeSpeedMap(style,chassis,line),
   rainMap:dynamic?makeSpeedMap({...style,max:.90*style.max,g:.78*style.g,brake:.78*style.brake},chassis,line):null});
  return {style,car,state:car.state,race,plan,...survey(main),forks:branches.map(survey),
   input:{steer:0,throttle:0,brake:0,boost:0,handbrake:0},offset:0,sideOffset:0,target:null,passClock:0,releaseClock:0,boostClock:0,boostWait:0,
   recovery:null};
 });
 const rivals=units.map(({style,car,state,race,plan})=>({id:style.id,name:style.name,color:style.color,vehicle:car,state,race,plan}));
 const reservedIds=['player',...units.map(u=>u.style.id)];
 let accumulator=0,ticks=0,elapsed=0,start=START;
 const copyTraffic=(id,q,meta=q,nav=null)=>{
  // Equal race progress on two canyon walls is not an overtaking hazard.
  // The actual contact solver still uses the vehicles' world-space OBBs.
  if(!q||!Number.isFinite(q.s)||!Number.isFinite(q.lateral))return null;
  const road=nav?.pose??q,intent=nav?.option?.line.edge;
  const edge=intent&&road.s>=intent.start?intent:q.branchId?track.branchById?.get(q.branchId):null;
  if(q.branchId&&(!branches.length||!edge||!Number.isFinite(q.branchS)))return null;
  const r=road.roadYaw??(edge?edge.sample(q.branchS):track.sample(q.s)).yaw, hasVelocity=Number.isFinite(q.vx)&&Number.isFinite(q.vz)&&Number.isFinite(r);
  const delta=Number.isFinite(q.yaw)?angle(q.yaw-r):0;
  const pace=hasVelocity?q.vx*Math.sin(r)+q.vz*Math.cos(r):Number.isFinite(q.speed)?q.speed*Math.cos(delta):0;
  const lateralSpeed=hasVelocity?clamp(q.vx*Math.cos(r)-q.vz*Math.sin(r),-9,9):0;
  const wide=Number.isFinite(meta.halfWidth)?clamp(meta.halfWidth,.25,halfWidth):.85;
  const long=Number.isFinite(meta.halfLength)?clamp(meta.halfLength,.6,12):2.03;
  return {id,s:wrap(q.s,length),lateral:road.lateral,pace,lateralSpeed,edge,intent,d:intent?road.s-intent.start:q.branchS,x:q.x,z:q.z,roadYaw:r,
   wide:wide*Math.abs(Math.cos(delta))+long*Math.abs(Math.sin(delta)),
   long:long*Math.abs(Math.cos(delta))+wide*Math.abs(Math.sin(delta)),fixed:!!meta.fixed};
 };
 function reset(playerStart=START){
  start=Number.isFinite(playerStart)?playerStart:START;
  ticks=0;elapsed=0;accumulator=0;
  for(const unit of units) {
   const {style,car,state,race,plan,input}=unit;
   const raw=start+style.grid[0],s=wrap(raw,length),d=clamp(style.grid[1],-offsetLimit,offsetLimit);
   car.reset(s);
   unit.nav=null;
   for(const fork of unit.forks)fork.take=null;
   plan.forkId=plan.mergeId=null;
   // This is the only coordinate placement, once on the starting grid. From
   // this point even the move from grid position to racing line uses tyres.
   const p=track.sample(s);
   state.x=p.x+Math.cos(p.yaw)*d;state.z=p.z-Math.sin(p.yaw)*d;
   state.y=track.surfaceY?.(s,d)??p.y;state.lateral=d;
   race.reset(raw);race.state.progress=raw;
   Object.assign(plan,{mode:'line',targetOffset:d,targetSpeed:0,passingSide:0,leaderId:null,
    passAttempts:0,passes:0,yields:0,closestM:Infinity,contactRiskTicks:0,decisions:0,
    recoveries:0,rejoins:0,waitTicks:0,turnAttempts:0,recoveryMode:null,blocked:false});
   Object.assign(unit,{offset:d,sideOffset:d,target:null,passClock:0,releaseClock:0,
    boostClock:0,boostWait:3.4+style.attack,recovery:null});
   Object.assign(input,{steer:0,throttle:0,brake:0,boost:0,handbrake:0});
  }
  return rivals;
 }
 function gridBlend(s,progress,done){
  if(done||elapsed>21||progress>start+52)return 1;
  return smooth((distance(s,start)+1)/47);
 }
 function planDrive(unit,traffic,reservations) {
  const {style,state:q,race,input,plan}=unit;
  const nav=unit.nav;
  const {line,speedMap,rainMap}=nav?.option??unit,road=nav?.pose??q;
  const {read,curves,severity}=line;
  const halfWidth=line.edge&&road.s>=line.edge.start-15?line.edge.halfWidth:track.width||6.2;
  const offsetLimit=Math.max(.2,halfWidth-1.43);
  const step=THINK*H,pace=Math.max(0,q.speed),s=road.s;
  const progress=race.state.progress;
  // Release the stagger only once, after departure; don't recreate the
  // grid colours' starting lanes on approach to the race seam.
  let opening=gridBlend(s,progress,race.state.done);
  // Grid partners start abreast. Keep the stagger while their longitudinal
  // footprints overlap, rather than converging simply because s passed a
  // marker. This only applies to a *moving* front row, never a parked player
  // or a slow-car bypass; a trailing second-row car can still choose a lane.
  // Fast/heavy chassis also requires this footprint-aware lookahead. Its
  // shorter nose still covers 4.56m and the fast closing rate at launch
  // exceeds the two-second, thin point-car merge assumption.
  const longInertia=handling==='grip-v96'&&(VEHICLE_DYNAMICS[q.model]?.kg??0)>1850;
  const extendedHull=unit.car.halfLength>2.33||longInertia; // long rear quarters (GT-R, SVJ) need a delayed crossing
  // Rain slows lateral reattachment even on shorter cars. Two accelerating
  // front-row cars must not merge their wet front corners immediately after
  // the grid marker, particularly on Bayin's gently curving launch straight.
  // Wide high-speed starts on a mixed-surface rally can fan back together
  // before there is rear-quarter clearance, even on a dry track. The extra
  // lane reservation is conditional on a live, longitudinally overlapping
  // peer. It never cuts throttle or caps speed for a clear lead car.
  const extendedLaunch=sky==='rain'||dynamic||typeof track.surfaceType==='function'||longInertia;
  const holdLaunchLanes=extendedHull||extendedLaunch;
  if(holdLaunchLanes&&elapsed<(extendedLaunch?11:8)&&progress<start+(extendedLaunch?180:86)&&pace>7&&Math.abs(style.grid[1])>1){
    for(const peer of traffic){
      if(peer.id===style.id||peer.id==='player'||peer.fixed||peer.pace<6.5)continue;
      const station=Math.abs(distance(peer.s,s)),aheadClear=unit.car.halfLength+peer.long;
      if(station>=aheadClear+3.6||Math.abs(peer.lateral-road.lateral)>5.5)continue;
      const direction=Math.sign(style.grid[1]);
      if(direction*(peer.lateral-road.lateral)>-.08)continue;
      const release=smooth((station-aheadClear-1.2)/2.4);
      opening=Math.min(opening,.45+.55*release);
    }
  }
  const turnEarly=read(curves,s+Math.min(33,7+pace*.55));
  const turnNow=read(curves,s+Math.min(17,4+pace*.26));
  const apexMix=sat(Math.abs(turnNow)*45), setupMix=sat(Math.abs(turnEarly)*40);
  const turnOffset=.72*apexMix*Math.sign(turnNow)-.41*setupMix*Math.sign(turnEarly);
  const lineBias=style.bias+.35*signedStyle(s,style)+turnOffset;
  const preferred=clamp(nav?mix(lineBias,nav.lane,nav.split):lineBias,-offsetLimit,offsetLimit);
  let natural=mix(style.grid[1],preferred,opening);
  // On a curved grid the player's car faces down the opening straight.
  // A parked rear corner can then intrude into a front-row lane. Reserve
  // its projected width while we still have room to steer past it. Once
  // stopped alongside it, the ordinary bumper-to-bumper pass is too late.
  if(progress<start+7&&elapsed<8&&style.grid[1]){
   const side=Math.sign(style.grid[1]);
   const parked=traffic.find(p=>p.id==='player'&&Math.abs(p.pace)<.45&&Math.abs(p.lateralSpeed)<.30&&
    Math.abs(distance(p.s,start))<1&&Math.abs(p.lateral)<.5);
   if(parked&&side*(natural-parked.lateral)<parked.wide+1.29){
    natural=clamp(parked.lateral+side*secureSide(parked),-offsetLimit,offsetLimit);
   }
  }
  const stoppingLook=clamp(9+pace*.26,9,24);
  let targetSpeed=Math.min(read(speedMap,s),read(speedMap,s+Math.min(7,pace*.13))+1.25);
  if(rainMap){
   const wetPlan=Math.min(read(rainMap,s),read(rainMap,s+Math.min(7,pace*.13))+1.25);
   targetSpeed=mix(targetSpeed,wetPlan,q.wetness)*(1-.105*q.fogBank);
  }
  const curveRisk=Math.max(read(severity,s),read(severity,s+stoppingLook),read(severity,s+stoppingLook*1.95));
  const gapToCrest=crest?distance(crest.s,s):Infinity;
  const approachCrest=!!crest&&gapToCrest>-3&&gapToCrest<Math.max(47,2.2*pace)&&pace>crest.lift*.93;
  const noBlindPass=!!crest&&gapToCrest> -Math.max(28,pace*.78)&&gapToCrest<Math.max(62,2.5*pace);
  let runoutRisk=0;
  if(approachCrest){
   // Heading conserved in free flight, body keeps angular momentum. Look
   // through the landing corridor, not just at the apex under the bumper.
   const tf=clamp(.68*Math.sqrt(Math.max(0,pace*pace/(crest.lift*crest.lift)-1)),.22,1.03),
    land=track.sample(crest.s+pace*tf*.74),futureYaw=q.yaw+(q.yawRate||0)*tf*.82;
   const allowedAngle=setup===presets.pro?.37:setup===presets.club?.15:.18;
   const yawRisk=smooth((Math.abs(angle(futureYaw-land.yaw))-allowedAngle)/.25);
   const flank=smooth((Math.abs(road.lateral)-2.25)/2.1);
   runoutRisk=sat(yawRisk*(.48+.52*flank)+flank*.18*(setup===presets.pro?0:1));
   if(runoutRisk>.02)targetSpeed=Math.min(targetSpeed,mix(targetSpeed,crest.lift*1.02,runoutRisk));
  }
  const finish=!!race.state.done;
  if(finish){
   const afterLine=Math.max(0,distance(s,0));
   targetSpeed=Math.min(targetSpeed,Math.max(18,48-afterLine*.32));
  }
  const peers=[],merge={id:null,speed:Infinity};
  for(const actor of traffic){
   if(actor.id===style.id)continue;
   const p=line.edge||actor.edge?inSight(track,line.edge,road,pace,actor,merge):actor;
   if(p)peers.push({...p,gap:distance(p.s,s)});
  }
  plan.mergeId=merge.id;
  const narrowing=nav&&(nav.split>0||line.edge&&s>line.edge.start-110);
  // A previously clear pass can run out of road before a narrow
  // entrance or hairpin. Release the attempt while still nose-to-tail.
  const abortPass=unit.target&&branches.length&&peers.find(p=>p.id===unit.target&&p.pace>1);
  if(abortPass&&(narrowing||curveRisk>.033&&abortPass.gap>unit.car.halfLength+abortPass.long+1)){
   unit.target=null;unit.releaseClock=.65;
  }
  const yawOff=Math.abs(angle(q.yaw-road.roadYaw)),edge=halfWidth-1.13;
  if(unit.recovery&&Math.abs(road.lateral)<halfWidth-1.68&&yawOff<.27){
   unit.recovery=null;plan.rejoins++;unit.releaseClock=.70;
  }
  if(!unit.recovery&&(Math.abs(road.lateral)>edge||yawOff>1.04)){
   unit.recovery={side:Math.sign(road.lateral)||Math.sign(style.bias),merged:0,turning:false};
   unit.offset=road.lateral;unit.target=null;unit.passClock=unit.boostClock=0;plan.recoveries++;
  }
  let goal=finish?clamp(1.9+style.bias,-offsetLimit,offsetLimit):natural;
  let leader=null,prevMode=plan.mode;
  const keep=(p,d)=>Math.abs(p.lateral-d)<Math.max(CAR_SEPARATION,1.60+p.wide);
  // A parked car on a wet downhill needs earlier braking than moving
  // traffic. Project the same grade and surface budget as the speed plan.
  const edgeGrip=line.edge?ROAD_MATERIALS[line.edge.surface]?.longitudinal??1:1;
  const stopBrake=line.edge?clamp((style.brake*(dynamic?1-.22*q.wetness:1)+5*read(line.grade,s))*edgeGrip,4,6.8):6.8;
  const range=Math.min(76,14+pace*1.55);
  const stoppingRange=line.edge?Math.max(range,Math.min(155,12+pace*.25+pace*pace/(2*stopBrake))):range;
  const visible=p=>p.gap<=(p.pace<1?stoppingRange:range);
  for(const p of peers){
   const near=Math.hypot(p.gap,p.lateral-road.lateral);
   plan.closestM=Math.min(near,plan.closestM);
   if(Math.abs(p.gap)<4.4&&Math.abs(p.lateral-road.lateral)<1.88)plan.contactRiskTicks++;
   if(p.gap<=(p.fixed?-Math.max(1.4,p.long-1):-1.4)||p.gap>=range||(!keep(p,road.lateral)&&!keep(p,goal)))continue;
   if(!leader||p.gap<leader.gap)leader=p;
  }
  // A car beside our rear quarter is not the forward blockage. Longitudinal
  // speed control below still accounts for every peer, independently.
  const gridWindow=!finish&&progress<start+25&&progress>start-25&&pace<4&&elapsed>.65;
  const parkedAhead=gridWindow&&peers.find(p=>p.id==='player'&&Math.abs(p.pace)<.45&&Math.abs(p.lateralSpeed)<.30&&p.gap>4.5&&p.gap<18&&keep(p,road.lateral));
  if(parkedAhead)leader=parkedAhead;
  plan.mode=finish?'finish':'line';
  plan.passingSide=0;plan.leaderId=leader?.id||null;plan.recoveryMode=null;
  unit.passClock=Math.max(0,unit.passClock-step);
  unit.releaseClock=Math.max(0,unit.releaseClock-step);
  unit.boostWait=Math.max(0,unit.boostWait-step);
  const pass=unit.target&&peers.find(p=>p.id===unit.target);
  const stalledBypass=bypassAt(line,pass,s,pace,curveRisk)&&Math.abs(road.lateral-pass.lateral)>.9&&pass.gap>4.05&&pass.gap<14;
  if(unit.target && (!pass||pass.gap<-7.5||pass.gap>range+18||!unit.passClock&&!stalledBypass)){
   if(pass&&pass.gap<-7.5)plan.passes++;
   unit.target=null;unit.releaseClock=.66;
  }
  // A candidate gap is checked in both the current and predicted footprint.
  // Rivals that picked a lane earlier this tick reserve it for cars behind.
  function openLane(d,obstacle,side) {
   const switchTime=clamp(Math.abs(d-road.lateral)/2.5,.35,1.9);
   for(const peer of peers) {
    if(peer===obstacle)continue;
    const reserved=reservations.get(peer.id);
    const endLat=peer.lateral+peer.lateralSpeed*switchTime*.48;
    const low=Math.min(peer.lateral,endLat),high=Math.max(peer.lateral,endLat);
    // Check the full swept lateral corridor when the peer is close enough to
    // cross it, not just the lane's final centre. The leader's own bumper
    // gets its separate forward constraint below during the maneuver.
    const livePath=peer.gap<3.25+peer.long&&peer.gap>-(3.25+peer.long);
    const targetLo=livePath?Math.min(d,road.lateral):d,targetHi=livePath?Math.max(d,road.lateral):d;
    const separation=(a,b)=>Math.max(0,targetLo-b,a-targetHi);
    const closeness=Math.min(separation(low,high),Number.isFinite(reserved)?separation(reserved,reserved):Infinity);
    if(closeness>Math.max(CAR_SEPARATION,1.58+peer.wide))continue;
    const future=peer.gap+(peer.pace-pace)*switchTime;
    if(Math.min(peer.gap,future)<6.67+peer.long&&Math.max(peer.gap,future)>-5.07-peer.long)return false;
   }
   if(obstacle&&Math.abs(obstacle.lateral-d)<Math.max(CAR_SEPARATION,1.59+obstacle.wide))return false;
   if(obstacle&&side&&obstacle.gap<5.65&&Math.abs(road.lateral-obstacle.lateral)<2.1&&
      !(Math.abs(obstacle.pace)<.45&&pace<2.2&&obstacle.gap>4.95))return false;
   return true;
  }
  // The pack keeps the stagger at launch. If the leading car never sets off,
  // however, opening is permanently zero for the car stopped behind it. Only
  // allow an early bypass at crawl speed after a clear swept corridor exists.
  const gridBlock=bypassAt(line,leader,s,pace,curveRisk)&&pace<3.3&&(elapsed>2.5||parkedAhead)&&leader.gap>4.95&&leader.gap<15.5;
  if(!unit.recovery&&!unit.target&&leader&&!finish&&!unit.releaseClock&&(opening>.25||gridBlock)){
   const closeRate=pace-leader.pace;
   const straight=!narrowing&&!noBlindPass&&curveRisk<.012 && read(speedMap,s+clamp(pace*1.85,18,74))>=pace*.86 &&
     (leader.pace<1||clearPassRun(line,s,leader.gap,pace,leader.pace));
   const slowBlock=leader.pace<5&&pace<10&&curveRisk<.044;
   // A parked car in a blind or tight corner may be bypassed at walking
   // speed only if the local arc has room; never force a fast blind pass.
   const crawl=leader.pace<1&&pace<4.2&&leader.gap<16&&curveRisk<.075;
   const timeToTraffic=leader.gap/Math.max(2.4,closeRate);
   // A heavy car several car-lengths behind cannot commit to a new
   // overtaking lane if its observed closing rate would not even carry
   // its rear bumper past the leader before the chequered flag. Keep the
   // current racing line; committed/side-by-side finishes remain free.
   const noRoomBeforeFlag=longInertia&&progress>length*.72&&leader.pace>9&&leader.gap>9&&
     (leader.gap+unit.car.halfLength+leader.long)/Math.max(1,closeRate)*pace>length-s;
   if(!noRoomBeforeFlag&&(straight||slowBlock||crawl)&&leader.gap>4.35 && timeToTraffic>.56 && timeToTraffic<6.7 &&
      ((targetSpeed-leader.pace)>3.8||closeRate>2.9)){
    let choice=null;
    for(const side of [-1,1])for(const width of (leader.fixed||leader.pace<.45&&pace<8?[3.13,3.83,4.57]:[3.13])){
     const d=clamp(leader.lateral+side*Math.max(width,leader.wide+1.60),-offsetLimit,offsetLimit);
     if(!openLane(d,leader,side))continue;
     const cost=Math.abs(d-road.lateral)+.38*Math.abs(d-preferred)-side*style.bias*.23;
     if(!choice||cost<choice.cost)choice={side,d,cost};
    }
    if(choice){
     unit.target=leader.id;unit.sideOffset=choice.d;unit.passClock=7.4;
     plan.passAttempts++;
    }
   }
  }
  const passing=unit.target&&peers.find(p=>p.id===unit.target);
  if(passing){
   const room=Math.abs(passing.lateral-unit.sideOffset);
   const side=Math.sign(unit.sideOffset-passing.lateral);
   const latest=clamp(passing.lateral+side*3.13,-offsetLimit,offsetLimit);
   if(room<CAR_SEPARATION&&openLane(latest,passing,side))unit.sideOffset=latest;
   // If a second car fills our gap, stay behind until a new opening. Don't
   // improvise a lane change into a teammate that is already alongside.
   if(!openLane(unit.sideOffset,passing,side)&&passing.gap>6.8&&Math.abs(road.lateral-unit.sideOffset)>1.35){
    unit.target=null;unit.releaseClock=.55;plan.mode='yield';
   } else {
    plan.mode='pass';plan.passingSide=side;plan.leaderId=passing.id;goal=unit.sideOffset;
    if(passing.pace<1&&curveRisk>.020)targetSpeed=Math.min(targetSpeed,passing.gap>1.4?4.6:6.5);
   }
  }
  if(!unit.target&&unit.releaseClock>0&&Math.abs(road.lateral-natural)>1&&
     !openLane(natural,null,0))goal=clamp(road.lateral,-offsetLimit,offsetLimit);
  // Do not merge across a car that's alongside, even if it's already behind
  // the forward speed-control cone.
  for(const p of peers){
   if(p.gap<-6.0||p.gap>6.8||Math.abs(p.lateral-road.lateral)<1.58)continue;
   // A pair already abreast in a bend may have legal target lanes yet
   // sweep towards each other while both front tyres are loaded. Do not
   // start the return to the normal racing line just because the peer's
   // *centre* is currently outside it. Reserve the moving hulls until
   // their longitudinal overlap clears. No change to an empty track,
   // and no global AI speed reduction or extra ghost collision radius.
   if(handling==='grip-v96'&&pace>12&&!p.fixed&&p.id!=='player'&&Math.abs(p.gap)<unit.car.halfLength+p.long+1.35){
    const signed=road.lateral-p.lateral,side=Math.sign(signed),roadYaw=road.roadYaw??track.sample(s).yaw;
    const egoSide=q.vx*Math.cos(roadYaw)-q.vz*Math.sin(roadYaw),closing=side*(p.lateralSpeed-egoSide);
    if(closing>.22&&Math.abs(signed)-Math.min(4,closing)*.52<unit.car.halfWidth+p.wide+.46&&side*(goal-road.lateral)<.10){
     const safeEdge=Math.max(1,halfWidth-unit.car.halfWidth-.44);
     goal=clamp(road.lateral+side*Math.min(.48,closing*.18),-safeEdge,safeEdge);
     if(!finish)plan.mode='yield';
     continue;
    }
   }
   if(Math.abs(goal-p.lateral)<2.5&&Math.abs(goal-p.lateral)<Math.abs(road.lateral-p.lateral)-.12){
    // A side-by-side driver must leave space for its rival, but cannot
    // keep ratcheting the chosen line out onto the verge. Reserve enough
    // width to arrest the outward motion while both cars remain on track.
    const margin=unit.car.halfWidth+clamp(.75+.018*pace,1.36,1.96);
    const room=typeof track.surfaceType==='function'&&pace>24?Math.min(offsetLimit,halfWidth-margin):offsetLimit;
    goal=clamp(road.lateral,-room,room);
    if(!finish)plan.mode='yield';
   }
  }
  // A moving driver alongside may be crossing into our lane. At 30 m/s a
  // .35 s extrapolation sees this late. Ease away only if that swept corridor
  // is also free of the third/fourth car; braking for the intruder still
  // happens independently in the longitudinal pass below. No teleport.
  if(!unit.recovery&&!finish&&pace>8){
   for(const p of peers){
    const side=Math.sign(road.lateral-p.lateral),closingSide=side*p.lateralSpeed;
    if(p.id!=='player'||!side||closingSide<.5||Math.abs(p.gap)>7.3)continue;
    const projected=side*(road.lateral-p.lateral)-closingSide*.90;
    if(projected>=p.wide+1.25)continue;
    const refuge=clamp(p.lateral+p.lateralSpeed*.90+side*(p.wide+1.43),-offsetLimit,offsetLimit);
    if(side*(refuge-goal)>.12&&openLane(refuge,p,0)){
     goal=refuge;
     if(!unit.target)plan.mode='yield';
    }
   }
  }
  if(unit.recovery){
   const r=unit.recovery,d=road.lateral,side=r.side,outer=d*side;
   const currentWall=wall(line,s,side),nearWall=wall(line,s+Math.min(8,3+pace*.8),side);
   const outside=outer>halfWidth+1.2&&(r.outside||outer>(currentWall?.outer??nearWall?.outer??halfWidth+1.55)+.2);
   r.outside=!!outside;
   let open=true;
   if(outside){
    // Never point through an active barrier. Search a run of open road long
    // enough to make the full shallow crossing, rather than a seam between posts.
    // About one car-half length at each end plus the projected travel of
    // a shallow 4–6 m/s merge. A 13 m opening can be safe for 2 m of
    // transverse movement but never for a car twenty metres out in a field.
    const need=clamp(10+Math.max(0,outer-(halfWidth+1.55))*1.45,12,35);
    // Once the crossing is underway, use the remaining transverse distance
    // and don't recheck a barrier end we already cleared behind our bumper.
    for(let m=r.merged?0:-2.4;m<=need;m+=1.25)if(wall(line,s+m,side)){open=false;break;}
    if(open&&wall(line,s+need,side))open=false;
   }
   const aim=clamp(preferred,-halfWidth+.75,halfWidth-.75),swing=yawOff>1.04;
   const edgeAim=side*Math.max(0,halfWidth-2.43);
   const target=swing?aim:Math.abs(d)>halfWidth-1.85?edgeAim:aim;
   const span=clamp(Math.abs(d-target)/1.35,1.0,4.6);
   const cross=peers.some(p=>{
    const clear=1.12+p.wide,lo=Math.min(d,target)-clear,hi=Math.max(d,target)+clear;
    const now=p.lateral,then=now+p.lateralSpeed*span*.65;
    if(Math.max(now,then)<lo||Math.min(now,then)>hi)return false;
    const closing=p.gap+(p.pace-Math.max(2,Math.min(pace,7)))*span;
    const bumper=3.75+p.long;
    return Math.min(p.gap,closing)<bumper+5&&Math.max(p.gap,closing)>-bumper;
   });
   // A spun car facing toward following traffic can deadlock the lane it is
   // trying to rejoin. Let it crawl/turn in its own lateral pocket once
   // everybody coming from behind has settled, not across a live lane.
   const pathPocket=Math.abs(d)>halfWidth-3.1&&yawOff>1.15;
   const pocketClear=!peers.some(p=>{
    const future=p.gap+(p.pace-Math.max(0,pace)*Math.cos(yawOff))*1.3;
    const dist=Math.min(Math.abs(p.lateral-d),Math.abs(p.lateral+p.lateralSpeed*.9-d));
    return dist<1.06+p.wide&&Math.min(p.gap,future)<4.5+p.long&&Math.max(p.gap,future)>-4.5-p.long;
   });
   // Once a clear merge begins, keep the signal/lane intent for a short
   // interval; the headway guard below can still brake for sudden traffic.
   if(open&&!r.merged&&cross&&pathPocket&&pocketClear){
    // A shallow inward command would steer the wrong way from the fully
    // reversed heading. Give the turning arc room, then check the merge again.
    goal=side*Math.min(Math.abs(d)+.40,halfWidth+1.6);
    targetSpeed=Math.min(targetSpeed,1.65);
    if(!r.turning)plan.turnAttempts++;
    r.turning=true;plan.mode='rejoin-turn';
   }else if(!open||(!r.merged&&cross)){
    goal=outside?side*Math.max(Math.min(outer,halfWidth+9.5),(currentWall?.outer??nearWall?.outer??halfWidth+1.7)+1.22):d;
    targetSpeed=Math.min(targetSpeed,!open?(yawOff>.83?4.15:6.4):0);
    r.merged=0;r.turning=false;plan.mode=!open?'rejoin-skirt':'rejoin-wait';
    if(open)plan.waitTicks++;
   }else{
    r.merged+=step;
    r.turning=false;goal=target;targetSpeed=Math.min(targetSpeed,swing?3.5:outside?5.4:7.7);plan.mode='rejoin';
   }
   plan.recoveryMode=plan.mode;
  }
  const fullStop=peers.find(p=>{
   if(!p.fixed||p.gap<-(p.long+2)||!visible(p))return false;
   const swept=p.wide+1.08;
   return p.lateral-swept<=-offsetLimit&&p.lateral+swept>=offsetLimit;
  });
  if(fullStop&&!unit.recovery){
   goal=clamp(road.lateral,-offsetLimit,offsetLimit);unit.target=null;unit.passClock=0;
   plan.mode=finish?'finish':'yield';plan.leaderId=fullStop.id;plan.passingSide=0;
  }
  let blocked=false, emergency=false;
  for(const p of peers) {
   if(!visible(p)||(p.gap<=.20&&(!p.fixed||p.gap<-(2+p.long))))continue;
   // Give a converging lane extra room, but don't make two separated cars
   // brake for each other at the same longitudinal station. Clear parallel
   // footprints end the longitudinal hold even before the full lane change.
   const lateralNow=Math.abs(p.lateral-road.lateral);
   const signedOffset=road.lateral-p.lateral;
   // For an established crawl pass use short-horizon physical clearance,
   // not a centreline-following buffer. Releasing the brake here lets the
   // tires steer; if clearance is already safe, staying stopped is worse.
   // A joined field can still be two abreast at the following hairpin.
   // On these roads include the actual wheelbase class of shorter cars too.
   const sweptHull=extendedHull||branches.length&&curveRisk>.0175;
   const ownHalfW=sweptHull&&Math.abs(p.pace)>6?unit.car.halfWidth:.85;
   const ownHalfL=sweptHull&&Math.abs(p.pace)>6?unit.car.halfLength:2.03;
   const ownWide=ownHalfW*Math.abs(Math.cos(yawOff))+ownHalfL*Math.abs(Math.sin(yawOff));
   const offsetOpening=Math.sign(signedOffset||unit.sideOffset-p.lateral)*(goal-road.lateral)>.06;
   const bypass=p.id===unit.target&&bypassAt(line,p,s,pace,curveRisk)&&Math.abs(unit.sideOffset-p.lateral)>=secureSide(p);
   const aimClearance=bypass&&offsetOpening?Math.max(2.03,ownWide+p.wide+.14):null;
   const sideClosing=Math.sign(road.lateral-p.lateral)*p.lateralSpeed;
   const lookSide=p.id==='player'&&p.gap<11&&pace>8&&sideClosing>.45?.90:.35;
   const predicted=Math.abs(p.lateral+p.lateralSpeed*lookSide-mix(road.lateral,goal,.47));
   const converging=predicted<lateralNow-.10;
   const separation=Math.min(lateralNow,predicted);
   // Long rigid bodies sweep farther across a curve than point centres.
   // The follower protects that extra side and nose clearance at speed;
   // leave a parked-car crawl alone.
   const bendEnvelope=sweptHull&&pace>9&&p.pace>6 ? Math.min(.56,curveRisk*(ownHalfL+p.long+2.2)*1.90) : 0;
   const egoExtra=(unit.recovery?Math.max(0,2.1*Math.sin(yawOff)-.20):0)+bendEnvelope;
   // If our intended exit is on the far side of a nearby car, first
   // drop behind it. A clear lateral gap now disappears as the arms part.
   const crossing=nav?.entering&&(line.edge||p.intent)&&signedOffset*nav.lane<0;
   const rejoined=nav&&!nav.entering&&!line.edge&&!p.edge;
   const singleFile=narrowing&&p.pace>1&&Math.abs(p.lateral)<halfWidth+p.wide&&
    (crossing||rejoined||line.edge&&line.edge===(p.intent??p.edge));
   if(!singleFile&&separation>=(aimClearance??(Math.max(converging?2.53:2.17,p.wide+(sweptHull&&Math.abs(p.pace)>6?ownWide+(converging?.44:.19):(converging?1.29:1.04)))+egoExtra)))continue;
   const gap=p.gap,front=Math.max(0,p.pace);
   // Leave space to route round a stationary obstacle, rather than stop
   // bumper-to-bumper and have too little forward motion to move sideways.
   const standing=Math.abs(p.pace)<.45,standstill=(p===fullStop?9.05:standing&&curveRisk<.012?8.10:curveRisk>.038?6.04:5.67)+Math.max(0,p.long-2.03);
   const closing=Math.max(0,pace-p.pace),headway=standstill+pace*(.39+bendEnvelope*.18)+Math.max(0,-p.pace)*.55;
   let safeSpeed=Math.max(0,Math.min(front+(gap-headway)*.72,
    Math.sqrt(front*front+2*(standing?stopBrake:6.8)*Math.max(0,gap-standstill))));
   if(p===fullStop&&gap<standstill+2.63){
    // Stop several metres clear of a genuinely blocked road. A short hill
    // hold prevents oscillation between tiny throttle and brake corrections;
    // removing the obstacle releases it in the next deterministic AI tick.
    safeSpeed=0;
    if(pace>.56)emergency=true;
   }
   // At a crosswise heading the nose projects less distance forward. Keep
   // creeping until the steering can establish lateral clearance, but leave
   // room for the stationary obstacle's actual front-to-back footprint.
   const ownLong=2.03*Math.abs(Math.cos(yawOff))+.85*Math.abs(Math.sin(yawOff));
   const sideGap=Math.abs(road.lateral-p.lateral);
   // Use the four separating axes for a stationary car already at our
   // shoulder: the rear outer corner may be close on paper yet the two
   // angled footprints no longer overlap. A quick sweep checks where the
   // current crawl actually leads before releasing any headway.
   const crawlFloor=ownLong+p.long+(sideGap>1.05?.26:.86);
   let crawlClear=false;
   if(bypass&&offsetOpening&&sideGap>1.65&&pace<3.3){
    const forward=Math.max(1.35,pace)*.35,sz=Math.sin(angle(q.yaw-road.roadYaw)),cz=Math.cos(angle(q.yaw-road.roadYaw));
    const ownAcross=.85*Math.abs(cz)+2.03*Math.abs(sz);
    const axis=(da,db)=>Math.abs(da)*p.wide+Math.abs(db)*p.long;
    crawlClear=[0,.5,1].every(t=>{
     const dx=p.lateral-road.lateral-forward*t*sz,dz=gap-forward*t*cz;
     return Math.abs(dx)>ownAcross+p.wide+.17||Math.abs(dz)>ownLong+p.long+.17||
            Math.abs(dx*cz-dz*sz)>.85+axis(cz,sz)+.17||Math.abs(dx*sz+dz*cz)>2.03+axis(sz,cz)+.17;
    });
   }
   if(bypass&&(gap>crawlFloor||crawlClear)){
    const novice=pace<3.3&&setup===presets.club; safeSpeed=Math.max(safeSpeed,Math.min(novice?2.80:2.45,(novice?1.72:1.48)+(gap-crawlFloor)*.46));
   }
   if(safeSpeed<targetSpeed-.32){
    targetSpeed=safeSpeed;blocked=true;
    if(!plan.leaderId)plan.leaderId=p.id;
    if(((gap<standstill+closing*.48&&closing>1.1)||(gap<4.85&&closing>.28))&&
       !(bypass&&safeSpeed>1.0&&pace<safeSpeed+.35))emergency=true;
   }
  }
  if(merge.speed<targetSpeed){
   targetSpeed=merge.speed;blocked=true;plan.mode='yield';plan.leaderId=merge.id;
  }
  if(blocked&&plan.mode==='line')plan.mode=emergency?'yield':'follow';
  plan.blocked=blocked||plan.mode==='rejoin-wait';
  if(plan.mode==='yield'&&prevMode!=='yield')plan.yields++;
  const shoulder=Math.abs(road.lateral)>(halfWidth-1.25);
  if(yawOff>.52||shoulder)targetSpeed=Math.min(targetSpeed,yawOff>.95?7.5:16.5);
  // Gradual lane steps and a speed-dependent lookahead keep a car's centre
  // and heading continuous at a lane change or a rejoin.
  const move=(unit.recovery?2.45:unit.target?2.90:1.72)*step;
  unit.offset+=clamp(goal-unit.offset,-move,move);
  plan.targetOffset=unit.offset;plan.targetSpeed=targetSpeed;plan.decisions++;
  const parkedPass=unit.target&&bypassAt(line,passing,s,pace,curveRisk)&&pace<6;
  const reach=unit.recovery?clamp(4.5+pace*.52,4.5,8.8):parkedPass?clamp(2.15+pace*.28,2.15,5.0):clamp(6.1+pace*style.look,6.1,24);
  const point=line.sample(s+reach+(approachCrest?4.2*runoutRisk:0)),x=point.x+Math.cos(point.yaw)*unit.offset,z=point.z-Math.sin(point.yaw)*unit.offset;
  const desire=plan.mode==='rejoin-turn'?road.roadYaw+unit.recovery.side*.43:Math.atan2(x-q.x,z-q.z);
  input.steer=clamp(angle(q.yaw-desire)*(2.9-.55*smooth((pace-28)/30))+.074*(q.yawRate||0),-1,1);
  const error=targetSpeed-pace;
  input.brake=emergency?.99:clamp((-error-.42)*.33,0,.95);
  if(pace<.43)input.brake=Math.min(input.brake,.40);
  input.throttle=input.brake>.06||error<-1.0?0:clamp(.18+error*.31,0,style.power);
  if(targetSpeed<1.5&&pace<.6)input.throttle=0;
  if(fullStop&&targetSpeed===0&&pace<.56)input.brake=Math.max(input.brake,.28);
  input.handbrake=0;
  // A bottle is the same resource the player gets, used in occasional bursts
  // based on visible straight room and the car's own remaining reserve.
  const boostClear=!(approachCrest&&runoutRisk>.19)&&setup.boost&&!blocked&&!unit.recovery&&!unit.target&&!finish&&curveRisk<.0062&&input.throttle>.70&&
    (leader==null||leader.gap>38)&&pace>15&&pace<targetSpeed-3.7&&
    read(speedMap,s+Math.min(pace*2.1,100))>=targetSpeed-3.3&&q.surface==='asphalt';
  if(!boostClear&&unit.boostClock>0){unit.boostClock=0;unit.boostWait=8.2+style.attack;}
  if(boostClear&&unit.boostClock<=0&&!unit.boostWait&&elapsed>5&&q.boostReserve>.30&&
     signedStyle(s,style)>-.40+(.55-style.attack)*.57){
   unit.boostClock=.65+.58*style.attack;unit.boostWait=12.5-2.8*style.attack;
  }
  input.boost=boostClear&&unit.boostClock>0?1:0;
  unit.boostClock=Math.max(0,unit.boostClock-step);
  if(unit.target||unit.recovery)reservations.set(style.id,goal);
 }
 function update(dt,playerState,extraTraffic=NO_TRAFFIC) {
  if(!Number.isFinite(dt)||dt<=0)return rivals;
  accumulator+=Math.min(dt,.20);
  while(accumulator+1e-12>=H){
   accumulator-=H;elapsed+=H;
   if(ticks%THINK===0){
    const traffic=units.map(u=>{
     if(branches.length)u.nav=navigateFork(u);
     return copyTraffic(u.style.id,u.state,u.state,u.nav);
    }).filter(Boolean);
    const player=copyTraffic('player',playerState);if(player)traffic.push(player);
    if(Array.isArray(extraTraffic)&&extraTraffic.length){
     const used=new Set(reservedIds);
     for(let i=0;i<Math.min(24,extraTraffic.length);i++){
      const actor=extraTraffic[i];
      if(typeof actor?.id!=='string'||used.has(actor.id))continue;
      const q=copyTraffic(actor.id,actor.state??actor,actor);
      if(q){traffic.push(q);used.add(q.id);}
     }
    }
    const planned=new Map(),queue=units.slice().sort((a,b)=>b.race.state.progress-a.race.state.progress);
    for(const unit of queue)planDrive(unit,traffic,planned);
   }
   for(const {car,input,race,state} of units){
    car.update(H,input);race.update(H,state);
   }
   ticks++;
  }
  return rivals;
 }
 reset();
 return {rivals,reset,update,pace,weather:sky};
}
