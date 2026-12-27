import {keyboardRack,gridBearing} from './road-steering.mjs';
import {roadAhead,roadSupport} from '../world/road-network.mjs';
import {createBarrierContact} from './barrier-contact.mjs';
import {createPostContact} from './post-contact.mjs';
import {createSolidContact} from './solid-contact.mjs';
import {createTyreContact} from './tyre-contact.mjs';
import {AXLES,VEHICLE_DYNAMICS} from './vehicle-specs.mjs';
import {performanceFor} from '../workshop/performance.mjs';
import {advanceBoost,availableThrust,brakeForceWithBias,configureWorkshop,engineRpm,powerCut,wheelAcceleration} from './workshop-drive.mjs';
import {createGripAssists,resolveAssists} from './grip-assists.mjs';
import {createWheelDynamics} from './wheel-dynamics.mjs';
import {createFront} from '../weather/dynamic-weather.mjs';
import {ENGINES} from '../workshop/performance-data.mjs';

export {VEHICLE_DYNAMICS} from './vehicle-specs.mjs';
/*
  Arcadia vehicle dynamics. Distances in metres; clock in seconds; speed in m/s.
  The drivetrain, chassis heading and velocity heading are separate. This lets
  a hard brake transfer load forward, the tail step out and a rail glance retain
  tangential speed instead of simply rotating a mesh around its origin.
  No dependency on a renderer. Fixed-rate simulation / persistent state object.
*/
const H = 1 / 120;
const landingFade=Math.exp(-9*H),impactFade=Math.exp(-H*6.3);
const clamp = (a, lo, hi) => Math.min(hi, Math.max(lo, a));
const sat = a => clamp(a, 0, 1);
const mix = (a, b, t) => a + (b-a)*t;
const ramp = (a, b, x) => { const t=sat((x-a)/(b-a)); return t*t*(3-2*t); };
// Pneumatic tyre shoulder on a normalized force request: linear on the
// elastic branch, derivative-continuous on the finite contact patch, never
// gains force above the old 1.0-gain cap.
function patchForce(x,edge){const t=Math.abs(x);if(t<=edge)return x;return Math.sign(x)*(1-(1-edge)*Math.exp(-(t-edge)/(1-edge)));}
const approach = (a,b,n) => a + clamp(b-a,-n,n);
const damp = (a,b,k,h) => mix(a,b,-Math.expm1(-k*h));
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
const unit = n => Number.isFinite(+n) ? clamp(+n,0,1) : 0;
// Game material calibrations, not tire-compound measurements. Longitudinal
// traction and side bite do not decline in lockstep; compacted canyon gravel
// is firmer than the loose floodplain, while chip seal remains a hard road.
// Rolling loss is extra m/s² at cruising speed; roughness is normalized.
const patch=(longitudinal,lateral,rolling,rough,loose,freq)=>Object.freeze({longitudinal,lateral,rolling,rough,loose,freq});
export const ROAD_MATERIALS=Object.freeze({
  asphalt:patch(1,1,0,.055,0,1.62),
  wornAsphalt:patch(.942,.962,.095,.30,.035,1.82),
  gravel:patch(.755,.765,.69,.84,1,2.02),
  packedGravel:patch(.854,.825,.36,.58,.64,2.40),
  chipSeal:patch(.966,.986,.15,.21,.10,2.88)
});
const roadPatch=id=>ROAD_MATERIALS[id]??ROAD_MATERIALS.asphalt;
const UP = 9.81;
const BOOST_BURN = 4.45;  // full-power seconds per full bottle
const BOOST_FILL = 7.65;  // recharge time at reference load
const BOOST_COOLDOWN = 1.15, BOOST_REARM = .10;
const SCRAPE_TICKS=Math.round(.05/H);
// At higher speeds a sustained opposite-lock catch exposes tyre scrub and
// briefly interrupts engine torque. Neither a speed clamp nor speed scaling.
const smoothCatchSpeed=(speed,gesture)=>
  ramp(18,23,speed)*ramp(.15,.38,gesture)*(1-ramp(.78,1.02,gesture));
// Contact patches cross the painted shoulder before the centre of the car does.
// A wheel footprint, rather than one centre-point switch, also makes diagonal
// entries progressive. No decorative noise or artificial camera movement.
function roadMaterials(state,pose,px,pz,width,trackHalf,axleHalf,junction,fork) {
  const a=state.yaw-pose.yaw, c=trackHalf*Math.cos(a), s=axleHalf*Math.sin(a);
  const lat=pose.lateral;
  const sn=junction?Math.sin(state.yaw):0,cs=junction?Math.cos(state.yaw):0;
  let shoulder=0, grass=0;
  if(fork){fork.front=fork.rear=fork.pitch=fork.bank=0;fork.surface=null;}
  for(let i=0;i<4;i++) {
    let d=Math.abs(lat+(i&1?c:-c)+(i&2?s:-s))-width;
    if(junction){
      const x=i&1?trackHalf:-trackHalf,z=i&2?axleHalf:-axleHalf;
      const q=junction.project(px+x*cs+z*sn,pz-x*sn+z*cs);
      if(!junction.retainMainDynamics||pose.branchId||q.branchId)d=Math.abs(q.lateral)-q.width;
      if(fork){
        const y=roadSupport(junction,q);
        fork.pitch+=i&2?y:-y;
        fork.bank+=i&1?y:-y;
        if(q.branchId){
          fork.surface=junction.branchById.get(q.branchId).surface;
          if(i&2)fork.front+=.5;else fork.rear+=.5;
        }
      }
    }
    shoulder+=ramp(-.10,.66,d);grass+=ramp(1.6,2.55,d);
  }
  state.shoulderRatio=shoulder*.25;
  state.grassRatio=grass*.25;
  if(fork){
    fork.pitch=clamp(fork.pitch/(4*axleHalf),-.4,.4);
    fork.bank=clamp(fork.bank/(4*trackHalf),-.22,.22);
  }
}

export function createVehicle(track,{model='svj',handling='grip-v96',autoRecover=true,inputTelemetry=false,
  weather='clear',weatherSeed,tyreModel=null,build,performance,roadsidePosts=false,assists,wheelDynamics=false,wheelSubsteps=1}={}) {
  if (!track || !(track.length>0) || !track.sample || !track.project) throw new TypeError('createVehicle needs a sampled circuit');
  const modelId=Object.hasOwn(VEHICLE_DYNAMICS,model)?model:'svj';
  const classic=modelId==='930', originalV12=modelId==='svj', fleet=!classic&&!originalV12;
  const forecast=weather==='dynamic'?createFront(track,weatherSeed):null;
  const sky=(forecast||weather==='rain'||weather==='fog')?weather:'clear';
  const stockSpec=VEHICLE_DYNAMICS[modelId],stockAxle=AXLES[modelId];
  const applied=performance?.carId===modelId?performance:performanceFor(modelId,build);
  const workshop=applied?.stock===false?applied:null;
  const modified=workshop?configureWorkshop(stockSpec,stockAxle,workshop):null;
  const spec=modified?.driveSpec??stockSpec,ax=modified?.axleSpec??stockAxle;
  const {wheelbase,half,span}=spec,tops=spec.tops,REDLINE=spec.red;
  const driverAssists=resolveAssists(wheelDynamics?assists??{}:assists);
  const gripAssists=driverAssists&&!wheelDynamics?
    createGripAssists(driverAssists,{wheelbase,trackWidth:1.64*half,cg:ax.cg,diffLock:workshop?.tune.lock??.35}):null;
  const tunedPower=workshop?.setup.powertrain,tunedBrake=workshop?.setup.effectiveBrake;
  const tunedTraction=tunedPower||workshop&&(workshop.tune.lock!==.35||workshop.weight!=='stock');
  const tire=workshop?.setup.tires,suspension=workshop?.setup.suspension;
  // Tyre refinement preserves the fixed chassis and contact geometry step.
  const wheelContact=wheelDynamics?createWheelDynamics(track,{
    mass:spec.kg,wheelbase,trackWidth:1.64*half,cg:ax.cg,frontMass:ax.frontMass,
    radius:ENGINES[modelId].wheelRadius,inertia:ax.inertia,suspension,tires:tire,
    diffLock:workshop?.tune.lock??.35,assists:driverAssists,surfaceFor:roadPatch,substeps:wheelSubsteps,
  }):null;
  // Fixed substep: response constants are not recomputed for every tyre
  // on every 120 Hz update. Prior revision retains bit-identical reference driving
  // and opt into the new tyre instrumentation only when diagnostics request it.
  const response=t=>-Math.expm1(-t*H),weightBlend=response(9.2),clutchBlend=response(ax.clutchRate),
    loadBlend=response(10),loadRise=response(3.8),loadFall=response(2.7),bodyAccelBlend=response(16),
    spinRise=response(5.5),spinFall=response(12),tailSensitivity=clamp((ax.tail-.6)/.58,.46,1.08);
  const chassisBlend=response(suspension?10*suspension.damper:10);

  // Keep last round's tyre model selectable to reproduce handling A/Bs.
  // Existing public profile names and ghost storage remain unchanged.
  const profile=['legacy','foundation','polished-v1'].includes(handling)?handling:'polished';
  const foundation=profile!=='legacy',polished=profile==='polished'||profile==='polished-v1';
  // An explicit old profile is an actual deterministic replay, including lap records.
  const newPatch=profile==='polished'&&(tyreModel==='v96'||(handling==='grip-v96'&&tyreModel!=='v94'));
  const axleDriven=fleet||newPatch;
  const brakeHardware=applied.setup.brakes;
  const brakeBias=workshop?.setup.brakeBias??clamp(ax.frontMass+.20,.58,.76);
  const adaptiveSplit=newPatch&&tunedBrake&&!gripAssists&&!wheelContact&&brakeBias===workshop.setup.factoryBrakeBias;
  // Specific energy (J/kg) which adds one game heat unit. Actual hardware
  // capacity stays fixed when an engine swap or weight reduction changes kg.
  const heatPerWork=spec.kg/(1430*stockSpec.kg*brakeHardware.capacity);
  const fadeAt=heat=>.10*ramp(brakeHardware.fadeStart,brakeHardware.fadeStart+.78,heat);
  // Estimate closed-throttle loss from a fraction of off-boost torque.
  // Divide by redline road speed in the engaged gear to get m/s².
  const overrunScale=.25*ENGINES[modelId].torque[0][1]*(REDLINE*Math.PI/30)/spec.kg;
  const tyreContact=newPatch&&!wheelContact?createTyreContact(modelId,ax,spec,workshop?.setup):null;
  const reportedHandling=newPatch?'grip-v96':profile;
  const shiftScale=spec.red/8600;
  const loop = s => (s%track.length+track.length)%track.length;
  const state = {};
  let v=0, velocityYaw=0, yawRate=0, pedal=0, brakePedal=0, lock=0, drift=0;
  let acc=0, shiftTime=0, shiftHold=0, shiftDirection=0, pendingShift=0, reverseWait=0, impactHold=0, grade=0, gradeAge=0, offTime=0;
  let previousLateral=0,spool=0,railRecovery=0,railOutward=0,railPulse=0,brakeHeat=0;
  let frontDrive=ax.frontIdle,frontLoad=ax.frontMass,shaftLoad=0,rearUse=0,frontUse=0,wheelspin=0;
  const barrierSide=new Map();
  // Only actual end-cap neighborhoods use swept corner contact; steady rails
  // retain the existing side-brush steering and feedback. Open track, legacy
  // tracks and the optional whole-track contact experiment are unaffected.
  const terminal=track.barrierSegmentsIn?createBarrierContact(track,{halfWidth:half,halfLength:span}):null;
  const solids=createSolidContact(track,{halfWidth:half,halfLength:span,
    height:({'930':1.30,svj:1.14,f40:1.13,gt3:1.28,gtr:1.37,amggt:1.29,r8:1.24,chiron:1.21})[modelId]});
  const priorPose={},proposed={};
  let solidLatch=0;
  const posts=roadsidePosts?createPostContact(track,{halfWidth:half,halfLength:span,mass:spec.kg}):null;
  let driftLine=0, driftWindow=0, driftDirection=0, previousHand=0, releasedRear=1;
  let keyAge=0, keyDir=0, catchGrace=0, loadedFront=0;
  let catchKey=0,catchStart=0,catchSettled=0,catchBlend=0,brushBlend=0,relink=0,nextDrift=0;
  let boostFuel=1, boostBlend=0, boostDelay=0, boostLocked=false;
  const roadHeight=typeof track.surfaceY==='function'?track.surfaceY:null;
  const mixedRoad=typeof track.surfaceType==='function';
  const retained=track.retainMainDynamics===true;
  const forkContact=retained?{front:0,rear:0,surface:null,pitch:null,bank:0}:null;
  const liveGutter=typeof track.gutterAt==='function'&&typeof track.gutterDepth==='function';
  const verticalCourse=liveGutter||track.circuitId==='akina'||track.circuitId==='bayin'||track.crestPhysics===true;
  const stripBlend=response(14),treadHalf=half*.82;
  let longPatch=1,latPatch=1,roadLoss=0,patchFreq=1.62,susp=0,suspV=0,airV=0,airY=0,airYaw=0,afterLanding=0;
  let grooveForce=0,grooveBank=0,wheelDrop=0,curveAge=0,verticalK=0,deckSlope=0;
  function readStrip(station,h,edge,fork){
    // A front axle enters a new surface before its rear axle. The finite
    // contact-patch blend prevents an instantaneous patch-index impulse.
    const seg=(edge||track).segmentAt?.(station),id=seg?.type??track.surfaceType(loop(station));
    // An oblique fork can split *either* axle. Reuse the four world-space
    // shoulder samples to blend branch and original pavement by axle load.
    let fr,rr,f=ax.frontMass;
    if(retained){
      fr=roadPatch(fork?.surface??edge?.surface);
      rr=ROAD_MATERIALS.asphalt;
      f=fork?mix(fork.rear,fork.front,ax.frontMass):edge?1:0;
    }else{
      const halfAxle=wheelbase*.5*Math.cos(state.yaw-state.roadYaw);
      fr=roadPatch(edge?edge.surface:track.surfaceType(loop(station+halfAxle)));
      rr=edge?fr:roadPatch(track.surfaceType(loop(station-halfAxle)));
    }
    const primary=retained&&!edge&&!fork?.surface,g=1-f;
    const t=h&&!(primary&&state.roadRoughness<1e-5)?stripBlend:1;
    longPatch=mix(longPatch,fr.longitudinal*f+rr.longitudinal*g,t);
    latPatch=mix(latPatch,fr.lateral*f+rr.lateral*g,t);
    roadLoss=mix(roadLoss,fr.rolling*f+rr.rolling*g,t);
    state.roadGravelRatio=mix(state.roadGravelRatio||0,fr.loose*f+rr.loose*g,t);
    const rough=fr.rough*f+(retained?0:rr.rough*g);
    state.roadRoughness=mix(state.roadRoughness||0,rough,t);
    state.roadLongGrip=longPatch;state.roadLatGrip=latPatch;state.roadRollingResistance=roadLoss;
    state.roadSurface=state.roadSegment=id;state.roadSection=primary?null:seg?.id??null;state.roadSectionName=primary?null:seg?.label??null;
    patchFreq=roadPatch(id).freq;
  }
  // Only a real inside tire on the channel wall can obtain lateral support.
  // Gravity/contact supplies resistance while the wheel *climbs out*. It
  // cannot add speed, yaw towards an apex, snap to a line, or cross the
  // channel on the driver's behalf. There is no force in its flat bottom.
  function readGutter(station,d,yaw,vx,vz){
    grooveForce=grooveBank=wheelDrop=0;state.gutterContact=false;state.gutterSupport=0;state.gutterDepth=0;state.gutterSide=0;state.gutterWheels=0;
    // Equivalent race progress on a branch is not a physical main-road gutter.
    if(state.branchId||state.airborne||Math.abs(d)<(track.width||6.2)-3.25)return;
    if(!track.gutterAt(station))return;
    const rel=yaw-state.roadYaw,cs=Math.cos(rel),sn=Math.sin(rel);
    const vlat=vx*Math.cos(state.roadYaw)-vz*Math.sin(state.roadYaw);
    for(const front of [1,-1]){
      const z=wheelbase*.5*front,w=(front===1?ax.frontMass:1-ax.frontMass);
      // Track geometry defines the signed inside; 4 physical footprint
      // projections ensure a spin or near-perpendicular car is not captured.
      for(const side of [-1,1]){
        const x=treadHalf*side,st=station+z*cs-x*sn,lat=d+x*cs+z*sn,g=track.gutterAt(st);
        if(!g||side*Math.sign(cs||1)!==g.side||Math.abs(lat-g.center)>g.width*.54)continue;
        const depth=track.gutterDepth(st,lat);
        if(depth<.002)continue;
        const dd=(track.gutterDepth(st,lat+.055)-track.gutterDepth(st,lat-.055))/.11;
        const drivenUp=dd*vlat<-.008;
        const given=drivenUp?Math.min(4.75,9.81*Math.abs(dd))*w*.86:0;
        grooveForce+=given*Math.sign(dd);
        state.gutterContact=true;state.gutterSide=g.side;state.gutterWheels|=1<<((front===1?0:2)+(side===1?1:0));state.gutterDepth=Math.max(state.gutterDepth,depth);
        wheelDrop+=depth*w*.5;
        grooveBank-=side*depth*w/(treadHalf*2);
      }
    }
    state.gutterSupport=sat(Math.abs(grooveForce)/4.3);
  }
  // Body datum is the virtual wheel contact plane (the mesh supplies its
  // own ride height). Crest unloading follows *actual wheelbase-smoothed
  // vertical curvature*: N/m = g cos(theta) + v_along²*k. Normal ground
  // cannot pull a car down; only then do we integrate a ballistic arc.
  function verticalStep(gy,station,along,h,edge){
    const rough=mixedRoad?state.roadRoughness:0;
    // Two spatial wavelengths plus a spring/damper. Passing twice through
    // the same station gives the same input; parked cars don't jiggle.
    const groundInput=.047*rough*(.64*Math.sin(station*patchFreq)+.36*Math.sin(station*(patchFreq*.394)+.9))*
      ramp(1,9,Math.abs(along))*(state.airborne?0:1);
    const springA=suspension?
      285*suspension.spring*(groundInput*suspension.roughness-susp)-18*suspension.damper*suspV:
      285*(groundInput-susp)-18*suspV;
    suspV+=springA*h;susp+=suspV*h;
    if(!verticalCourse&&!edge&&!rough&&Math.abs(susp)+Math.abs(suspV)*h<1e-5)susp=suspV=0;
    state.suspensionTravel=susp;
    state.landingImpact*=landingFade;afterLanding=Math.max(0,afterLanding-h);
    // True geometric centre profile, filtered over a wheelbase and two road
    // samples. Roughness/gutter Art never invent launch ramps on flat ground.
    const span=Math.max(3.5,wheelbase*1.6);
    curveAge-=h;
    if((verticalCourse||edge)&&Math.abs(along)>6){if(curveAge<=0){
      const yh=edge?edge.surfaceY(station,0):track.sample(station).y,
       a=edge?edge.surfaceY(station+span,0):track.sample(station+span).y,
       b=edge?edge.surfaceY(station-span,0):track.sample(station-span).y;
      deckSlope=(a-b)/(span*2);verticalK=(a-2*yh+b)/(span*span*Math.pow(1+deckSlope*deckSlope,1.5));
      curveAge=3*H;
    }}else{deckSlope=verticalK=curveAge=0;}
    const roadV=along*deckSlope,normal=UP/Math.sqrt(1+deckSlope*deckSlope)+along*along*verticalK;
    state.normalLoad=state.airborne?0:clamp(normal/UP,0,2.5);
    if(state.airborne){
      airY+=airV*h-.5*UP*h*h;airV-=UP*h;state.airTime+=h;
      if(airY<=gy+.0001&&airV<=roadV+.10&&normal>0){
        state.airborne=false;state.landingImpact=Math.max(0,roadV-airV);
        state.lastAirTime=state.airTime;state.airTime=0;state.groundClearance=0;afterLanding=.20;
        state.normalLoad=clamp(normal/UP,0,2.5);airV=roadV;airY=gy;
      }else{
        // Unilateral contact, no false second hop on the outward shoulder
        // where a wheelbase-filtered slope may lag the exact crown slightly.
        if(airY<gy){airY=gy;airV=Math.max(airV,roadV);}
        state.groundClearance=Math.max(0,airY-gy);
      }
    }else{
      airY=gy;airV=roadV;state.groundClearance=0;
      if(Math.abs(along)>9&&normal<-.55&&!afterLanding&&state.onCourse){
        state.airborne=true;state.normalLoad=0;state.airTime=0;airYaw=yawRate;
      }
    }
    state.verticalSpeed=airV;return airY+susp;
  }
  const rack=keyboardRack(track);
  function reset(s=8,options) {
    rack.reset();state.roadSteerLimit=1;
    if(forkContact)forkContact.pitch=null;
    boostBlend=railPulse=0;barrierSide.clear();
    posts?.reset();
    solidLatch=0;state.solidHits=0;state.lastSolidHit=null;
    if(posts){state.postHits=0;state.lastPostHit=null;}
    if(!newPatch||options?.refillBoost!==false)brakeHeat=0;
    if(options?.refillBoost!==false) {
      boostFuel=1;boostDelay=0;boostLocked=false;
      forecast?.reset(state);
    } else if(boostFuel<1) {
      // Checkpoint / terrain recovery is not a full restart.
      boostDelay=Math.max(boostDelay,BOOST_COOLDOWN);
    }
    if(!forecast)state.precipitation=state.wetness=sky==='rain'?1:0;
    const p=track.sample(loop(Number.isFinite(s)?s:8));
    const rs=Number.isFinite(s)?s:8, front=track.sample(loop(rs+1.5)),rear=track.sample(loop(rs-1.5));
    const facing=options?.startingGrid?gridBearing(track,rs,p):p.yaw;
    const resetGrade=clamp((front.y-rear.y)/3,-.4,.4);
    Object.assign(state,{x:p.x,y:roadHeight?.(loop(rs),0)??p.y,z:p.z,yaw:facing,s:loop(Number.isFinite(s)?s:8),lateral:0,
      speed:0,steer:0,gear:1,model:modelId,weather:sky,driveLayout:spec.layout,maxGear:tops.length-1,halfWidth:half,halfLength:span,rpm:spec.idle,slip:0,impact:0,accel:0,surface:'asphalt',redline:spec.red,
      throttle:0,brake:0,handbrake:0,roll:0,pitch:Math.atan(resetGrade),roadPitch:Math.atan(resetGrade),roadBank:0,wheelRotation:0,
      driftAngle:0,drifting:false,drift:0,handling:reportedHandling,
      impactMaterial:null,railContact:0,boostActive:false,boostReserve:boostFuel,boostAmount:0,boostLocked,boostRecharge:0,
      brakeHeat:newPatch||workshop?brakeHeat:undefined,brakeFade:newPatch?fadeAt(brakeHeat):0,
      vx:0,vz:0,sideSpeed:0,yawRate:0,roadYaw:p.yaw,lateralAccel:0,longitudinalAccel:0,shifting:false,
      shiftDirection:0,frontScrub:0,rearScrub:0,tireUsage:0,shoulderRatio:0,grassRatio:0});
    v=0; velocityYaw=facing; yawRate=pedal=brakePedal=lock=drift=0;
    acc=shiftTime=shiftHold=shiftDirection=pendingShift=reverseWait=impactHold=gradeAge=offTime=previousLateral=spool=railRecovery=railOutward=0;grade=resetGrade;
    longPatch=latPatch=1;curveAge=verticalK=deckSlope=0;roadLoss=susp=suspV=airV=airYaw=afterLanding=grooveForce=grooveBank=wheelDrop=0;airY=state.y;
    Object.assign(state,{onCourse:true,roadSurface:'asphalt',roadSegment:'asphalt',roadSection:null,roadSectionName:null,roadLongGrip:1,roadLatGrip:1,roadRollingResistance:0,roadGravelRatio:0,roadRoughness:0,
      airborne:false,airTime:0,lastAirTime:0,groundClearance:0,verticalSpeed:0,normalLoad:1,suspensionTravel:0,landingImpact:0,
      gutterSupport:0,gutterDepth:0,gutterContact:false,gutterSide:0,gutterWheels:0});
    if(track.branches){state.branchId=null;state.branchS=0;state.roadWidth=track.width;}
    if(mixedRoad&&!retained){readStrip(rs,0);state.surface=state.roadSurface;}
    frontDrive=ax.frontIdle;frontLoad=ax.frontMass;shaftLoad=rearUse=frontUse=wheelspin=0;
    tyreContact?.reset();
    Object.assign(state,{frontLoad,frontDriveShare:frontDrive,boostPressure:0,frontTyreWork:0,rearTyreWork:0,driveWheelspin:0,
      frontSlipAngle:0,rearSlipAngle:0,frontLateralReserve:1,rearLateralReserve:1,
      staticFrontLoad:newPatch?ax.frontMass:undefined,centreOfGravityHeight:newPatch?ax.cg:undefined});
    if(workshop)Object.assign(state,{
      donorId:workshop.donorId,rideHeight:modified.rideHeight,mass:spec.kg,
      shiftDuration:workshop.shiftDuration,
    });
    if(gripAssists||wheelContact){
      gripAssists?.reset();
      Object.assign(state,{manualTransmission:driverAssists.manual,absActive:false,tcsActive:false,espActive:false,
        frontBrakeLock:0,rearBrakeLock:0,lateralGripReserve:1});
    }
    if(wheelContact){
      wheelContact.reset(state);
      state.wheels=wheelContact.wheels;
    }
    driftLine=driftWindow=driftDirection=previousHand=0;releasedRear=1;
    keyAge=keyDir=catchGrace=loadedFront=0;
    catchKey=catchStart=catchSettled=catchBlend=brushBlend=relink=nextDrift=0;
    return state;
  }
  function advance(gas,b,steerInput,hand,digital,gain,boostInput,shiftRequest,assistRack) {
    const h=H;
    forecast?.step(state,h);
    const wet=state.wetness;
    const oldV=v, abs=Math.abs(v),preStepYaw=state.yaw;
    const splitControl=foundation&&digital&&(classic||fleet);
    const refined=polished&&digital&&(classic||fleet);
    const priorSurface=state.surface;
    const grass=state.grassRatio;
    const gravel=state.shoulderRatio-grass,onPavement=1-state.shoulderRatio;
    const dryGrip=1-.22*gravel-.38*grass-(mixedRoad?(1-latPatch)*onPavement:0);
    const dryLong=mixedRoad?1-.22*gravel-.38*grass-(1-longPatch)*onPavement:dryGrip;
    const aloft=state.airborne;
    // Damp tarmac remains predictable: less available stopping/cornering
    // force and slightly softer driven traction, never a random hydroplane.
    // Gravel/grass is affected less than the wet asphalt. Fog is visibility
    // only and intentionally uses the identical dry player simulation.
    const soakedGrip=.83-.055*ramp(19,48,abs)+.045*grass;
    const wetGrip=forecast?mix(1,soakedGrip,wet):wet?soakedGrip:1;
    const baseGrip=wet?dryGrip*wetGrip:dryGrip;
    const baseDriveGrip=wet?dryLong*mix(1,wetGrip,spec.layout==='AWD'?.39:.66):dryLong;
    const baseLongGrip=wet?dryLong*wetGrip:dryLong;
    const loose=workshop?clamp((state.roadGravelRatio??0)*onPavement+gravel+grass*.66,0,1):0;
    const compound=tire?mix(wet===1?tire.wet:mix(tire.dry,tire.wet,wet),tire.loose,loose):1;
    const grip=workshop?baseGrip*compound:baseGrip;
    const longitudinal=workshop?mix(1,compound,.72)*tire.longitudinal:1;
    const driveGrip=workshop?baseDriveGrip*longitudinal:baseDriveGrip;
    const longGrip=workshop?baseLongGrip*longitudinal:baseLongGrip;
    pedal=damp(pedal,gas,gas>pedal?12:20,h);
    brakePedal=damp(brakePedal,b,b>brakePedal?20:25,h);
    // A quick pull should release the rear before the driver has to hold
    // the button. Speed-gate the extra bite; a fast tug isn't an instant spin.
    lock=damp(lock,hand,hand>lock?12+(digital?3*(1-ramp(24,40,abs)):0):6,h);
    shiftTime=Math.max(0,shiftTime-h);shiftHold=Math.max(0,shiftHold-h);
    const drivePrev=state.gear<0?-1:1;
    let drive=drivePrev, targetV=0;
    if (drive===1) {
      if (abs<.32 && b>.52 && gas<.06) reverseWait+=h;
      else reverseWait=0;
      if (reverseWait>.27) { drive=-1; state.gear=-1; reverseWait=0; }
    } else if (gas>.08 && v>-.32) { drive=1; state.gear=1; reverseWait=0; }
    const power=drive===1?pedal:brakePedal;
    const braking=drive===1?brakePedal:pedal;
    const shaftSpeed=wheelContact?.transmissionSpeed(frontDrive)??abs;
    // A light pedal short-shifts. Pushing hard holds the gear to redline;
    // braking brings the next gear in sooner but never risks over-revving it.
    // A minimum dwell prevents hunting on a hill or when feathering a bend.
    if(drive>0&&!shiftHold&&driverAssists?.manual){
      const next=state.gear+shiftRequest;
      const rpmOnNewGear=Math.max(abs,shaftSpeed)/tops[next]*REDLINE;
      if(shiftRequest&&next>=1&&next<tops.length&&(shiftRequest>0||rpmOnNewGear<=REDLINE*1.018)){
        state.gear=next;
        shiftDirection=shiftRequest;
        shiftTime=shiftRequest<0?.81*spec.cut:spec.cut;
        shiftHold=Math.max(.15,shiftTime*1.30);
      }
    }else if(drive>0&&!shiftHold&&!driverAssists?.manual) {
      const g=state.gear, r=shaftSpeed/tops[g]*REDLINE;
      // The filtered throttle sweeps through light load on both lift and
      // reapplication. Only a requested light pedal should short-shift.
      const demand=newPatch?gas:power;
      const load=ramp(.12,.93,Math.max(demand,power));
      const upRpm=tunedPower?mix(.57*REDLINE,workshop.upshiftRpm[g-1],load):shiftScale*(5300+2920*load);
      const downRpm=shiftScale*(4080+1580*ramp(.18,.85,power)+1840*braking);
      if(g<tops.length-1 && r>upRpm && braking<.14 && (demand>.085&&power>.085||r>shiftScale*8370)) {
        state.gear++;shiftTime=spec.cut;shiftHold=.38;shiftDirection=1;
      } else if(g>1 && Math.max(abs,shaftSpeed)/tops[g-1]*REDLINE<downRpm) {
        state.gear--;shiftTime=.81*spec.cut;shiftHold=.32;shiftDirection=-1;
      }
    }
    const wheelRPM=shaftSpeed/(drive<0?13.5:tops[state.gear])*REDLINE;
    const runningRpm=tunedPower?engineRpm(workshop,wheelRPM,abs,power):0;
    let motor;
    if(tunedPower){
      spool=advanceBoost(workshop,spool,runningRpm,drive>0?power:0,h);
      motor=drive>0?wheelAcceleration(workshop,runningRpm,state.gear,spool):3.8*sat((10.6-abs)/2.25);
    }else{
      const torqueScale=.94+.06*Math.sin(Math.PI*sat(wheelRPM/REDLINE));
      const targetSpool=spec.turbo?power*ramp(1400,modelId==='f40'?4300:3600,wheelRPM):0;
      if(spec.turbo)spool=damp(spool,targetSpool,targetSpool>spool?(fleet?ax.spoolRise:3.4):(fleet?ax.spoolFall:7.5),h);
      const turboFactor=(1-spec.turbo)+spec.turbo*spool;
      motor=drive>0?Math.min(spec.torque,spec.specificPower/(abs+12))*torqueScale*turboFactor:3.8*sat((10.6-abs)/2.25);
      if(workshop)motor*=stockSpec.kg/spec.kg;
      if(driverAssists?.manual&&drive>0)motor*=1-ramp(.978,1.009,wheelRPM/REDLINE);
    }
    const engineCoupling=tunedPower?powerCut(workshop,shiftTime,shiftDirection):(shiftTime>0?.16:1);
    const slipBefore=wrap(state.yaw-velocityYaw);
    const slideLoad=Math.max(lock*.58,ramp(.070,.32,Math.abs(slipBefore))*(.52+.48*drift));
    let axleDiff=0,workCorner=0,pitchYaw=1,tailFactor=1,axleDrive=1,brakeSplit=brakeBias;
    const axleForces=axleDriven||inputTelemetry;
    const turnSpeed=axleDriven?ramp(7,22,abs):0;
    if(axleForces||tyreContact||wheelContact){
      // Springs take a short time to unload the rear axle on a lift or trail brake.
      // Negative acceleration pitches weight forward. Rear slip also commands
      // the active coupling towards its front-drive limit, not instant full AWD.
      frontLoad=mix(frontLoad,clamp(ax.frontMass-state.accel/UP*ax.cg/wheelbase,.22,.77),weightBlend);
      if(ax.frontLock){
        const clutchDemand=sat(.23*power+.47*slideLoad+.30*ramp(.35,.9,rearUse));
        frontDrive=mix(frontDrive,mix(ax.frontIdle,ax.frontLock,clutchDemand),clutchBlend);
      }
      const wheelThrust=drive>0?motor*power*engineCoupling:0;
      const friction=spec.grip*grip;
      if(adaptiveSplit)brakeSplit=frontLoad;
      const stopDemand=spec.brake*braking*(newPatch?1-state.brakeFade:1);
      const fxF=wheelThrust*frontDrive-stopDemand*brakeSplit;
      const fxR=wheelThrust*(1-frontDrive)-stopDemand*(1-brakeSplit);
      const fxUseF=clamp(Math.abs(fxF)/(friction*frontLoad),0,1.42);
      const fxUseR=clamp(Math.abs(fxR)/(friction*(1-frontLoad))+.72*lock,0,1.42);
      // Combined tyre workload; the front/rear axles can reach their
      // friction limit at different times. Avoid hypot()'s rescaling cost:
      // these normalized quantities are already bounded by construction.
      const fy=Math.abs(previousLateral)/Math.max(friction,1);
      const loadF=fy*ax.frontMass/frontLoad,loadR=fy*(1-ax.frontMass)/(1-frontLoad);
      frontUse=mix(frontUse,Math.sqrt(fxUseF*fxUseF+loadF*loadF),loadBlend);
      rearUse=mix(rearUse,Math.sqrt(fxUseR*fxUseR+loadR*loadR),loadBlend);
      if(axleForces)axleDiff=clamp(rearUse-frontUse,-.9,.95);
      const pedalRate=power-shaftLoad;
      shaftLoad=mix(shaftLoad,power,power>shaftLoad?loadRise:loadFall);
      const entryLoad=clamp((frontLoad-ax.frontMass)*2.1+Math.max(0,-pedalRate)*.35,0,.70);
      workCorner=turnSpeed*ramp(.26,.78,fy)*(1-.68*lock);
      pitchYaw=1+workCorner*(entryLoad*(.63-ax.frontMass)*2.9+axleDiff*.16);
      tailFactor=clamp(ax.tail*(1+workCorner*(axleDiff*.17+entryLoad*(.58-ax.frontMass)*.58)),.66,1.56);
      // In a fast loaded corner the front share cannot be reassigned
      // to a magical unlimited rear. Only spin up the wheels with leftover
      // torque. Neither effect requires a Shift gesture or a timer.
      let spinGoal=0;
      if(axleDriven&&wheelThrust>.05&&turnSpeed>0&&fy>.30){
        const fyF=clamp(loadF,0,.98),fyR=clamp(loadR+.25*lock,0,.985);
        const rearRoom=Math.sqrt(1-fyR*fyR);
        axleDrive=mix(1,(Math.min(wheelThrust*frontDrive,friction*frontLoad*Math.sqrt(1-fyF*fyF))+
            Math.min(wheelThrust*(1-frontDrive),friction*(1-frontLoad)*rearRoom))/wheelThrust,
            turnSpeed*ramp(.30,.83,fy));
        if(drive>0&&power>.72&&fy>.42&&turnSpeed>.01&&lock<.10){
          const rearExcess=wheelThrust*(1-frontDrive)/(friction*(1-frontLoad))-rearRoom;
          spinGoal=ramp(.07,.58,rearExcess)*ramp(.72,.97,power)*turnSpeed*tailSensitivity*(1-1.28*frontDrive);
        }
      }
      wheelspin=mix(wheelspin,spinGoal,spinGoal>wheelspin?spinRise:spinFall);
    }
    // A caught slide can leave time on the powered-slide window even after
    // the tyres track straight. A fresh steering input would then reapply
    // the old yaw bias and bypass the keyboard rack. Only disarm on settled
    // ground contact, never while passing through centre in a countersteer.
    if(newPatch&&driftWindow>0&&!aloft&&hand<.10&&lock<.10&&Math.abs(steerInput)<.08&&
       Math.abs(state.steer)<.015&&Math.abs(slipBefore)<.025&&Math.abs(yawRate)<.08){
      driftWindow=driftDirection=catchGrace=0;
    }
    const sameHandAtTyre=driftDirection&&Math.sign(steerInput)===-driftDirection;
    const oppositeHandAtTyre=driftDirection&&Math.sign(steerInput)===driftDirection;
    if(!refined)catchKey=catchStart=catchSettled=catchBlend=brushBlend=relink=nextDrift=0;
    if(brushBlend>0)brushBlend*=Math.exp(-h*8);
    const postShift=splitControl&&hand<.30&&driftWindow>.03&&drive>0;
    const sustainHold=postShift?(sameHandAtTyre?ramp(.115,.28,keyAge):!steerInput?.105:0):0;
    const angleEnergy=ramp(.09,.38,Math.abs(slipBefore))*ramp(6,14,abs)*(1-.77*lock);
    const slideEnergy=sustainHold*angleEnergy;
    // With the handbrake released, sustained inside lock should eventually
    // steer the *velocity vector*, not just rotate the shell over the tyres.
    // Load returns as the rear brake unwinds. Don't interfere with the first
    // flick, neutral balance, or an intentional opposite-lock correction.
    const cornerBite=profile==='polished'&&postShift&&sameHandAtTyre?
      ramp(.16,.34,keyAge)*(1-ramp(.075,.295,lock))*ramp(.09,.22,Math.abs(slipBefore))*mix(.02,1,ramp(16.5,24.5,abs)):0;
    loadedFront=damp(loadedFront,cornerBite,cornerBite>loadedFront?11:3,h);
    if(loadedFront<.00001)loadedFront=0;
    const slideWork=cornerBite*(1.35+Math.min(2.6,abs*.105))*Math.abs(Math.sin(slipBefore));
    const catchSpeed=refined&&catchKey&&catchKey===Math.sign(steerInput)&&hand<.30?smoothCatchSpeed(abs,catchStart):0;
    const turnLoad=ramp(13,30,abs)*Math.abs(steerInput);
    // W needn't be an on/off launch command in a bend. Keep less engine
    // torque when the car is already sliding, plus progressive tyre scrub.
    // Through a slide, drive torque has to share grip with lateral load.
    // AWD distributes it across the axles, but cannot pull a fully locked
    // rear through a fast bend without real tyre work. No velocity cap.
    const fleetDrift=driftWindow>0||lock>.02?Math.max(lock,ramp(.10,.34,Math.abs(slipBefore))*drift):0;
    const driftWork=fleet?fleetDrift:fleetDrift*ramp(26.9,33.4,abs);
    const driveTraction=classic?(1-.48*slideLoad)*(1-.10*turnLoad)*(1-.40*driftWork):
      (1-.54*spec.driveShare*driftWork)*(1-(fleet?.075:0)*turnLoad);
    let accelPower=axleDrive*motor*power*engineCoupling*driveGrip*(1-.65*lock)
      *driveTraction*(1-.24*slideEnergy)*(1-.77*catchSpeed);
    if(tunedTraction&&drive>0&&!gripAssists&&!wheelContact){
      accelPower=availableThrust(accelPower,spec.grip*grip,frontLoad,frontDrive,previousLateral,
        spec.grip*driveGrip,state.normalLoad,workshop.tune.lock,ax.cg,1.64*half);
    }
    const boostHeld=boostInput>.16;
    const forward=drive===1 && (v>3.6||(v>.75&&gas>.60));
    // Nitrous enters the powertrain upstream of the rev limiter. Without
    // this gate a manual car could double first-gear speed on the bottle.
    // Do not bill a full pulse when the engine is already at the torque cap.
    const boostRoom=Math.max(0,14.45-accelPower);
    const revRoom=newPatch&&driverAssists?.manual&&drive===1?
      1-ramp(.94,.985,Math.max(abs,shaftSpeed)/tops[state.gear]):1;
    const injection=boostInput*revRoom;
    const canBoost=boostHeld&&forward&&(!newPatch||boostRoom>0&&injection>.01)&&!boostLocked&&boostFuel>0&&b<.16&&braking<.28
        &&!aloft&&hand<.16&&lock<.28&&priorSurface!=='grass'&&state.impact<(newPatch?.24:.66);
    boostDelay=Math.max(0,boostDelay-h);
    let boostDemand=0;
    state.boostRecharge=0;
    if(canBoost) {
      const want=h*injection/BOOST_BURN, used=Math.min(boostFuel,want);
      boostFuel-=used;boostDelay=BOOST_COOLDOWN;
      boostDemand=injection*used/want;
      if(boostFuel<1e-9){boostFuel=0;boostLocked=true;}
    } else if(!boostHeld&&boostDelay===0&&drive===1&&v>4.5&&boostFuel<1&&(priorSurface==='asphalt'||mixedRoad&&state.onCourse)) {
      // Recharge from forward travel on the course. A loaded, rolling tyre
      // replenishes faster than a straight cruise. A rail ride, holding a
      // brake, a spin or a ballistic arc cannot be used to fill the bottle.
      let rate=1/BOOST_FILL;
      if(newPatch){
        const rolling=state.onCourse&&!aloft&&state.impact<.06&&
          b<.10&&braking<.14&&hand<.10&&lock<.18;
        const progress=rolling?v*Math.cos(velocityYaw-state.roadYaw):0;
        const load=Math.abs(previousLateral)/Math.max(1,spec.grip*grip);
        const contact=(1-ramp(.09,.45,Math.abs(slipBefore)))*(1-state.shoulderRatio);
        rate*=ramp(4.5,14,progress)*contact*(.54+.66*ramp(.16,.82,load));
      }
      boostFuel=Math.min(1,boostFuel+h*rate);
      state.boostRecharge=boostFuel<1?rate:0;
      if(boostFuel>=BOOST_REARM)boostLocked=false;
    }
    boostBlend=damp(boostBlend,boostDemand,boostDemand>boostBlend?20:19,h);
    if(boostBlend<.001)boostBlend=0;
    // Apply actual drive force, not a target velocity. Soft launch and shift
    // torque, traction-limited shoulder and taper toward the aero ceiling.
    const boostTorque=((classic?3.60:4.55)+(classic?2.10:2.55)*ramp(7,42,abs))*(1-.75*ramp(82,110,abs));
    const pressBite=1+.40*(1-boostBlend);
    // The four-wheel and advanced solvers already apply tyre limits to
    // additional torque. The arcade path needs the same wet/loose transition.
    const boostGrip=!newPatch?(priorSurface==='gravel'?.68:1):wheelContact||gripAssists?1:Math.min(1,longGrip);
    let boostDrive=Math.min(boostRoom,boostTorque*pressBite*Math.min(boostBlend,boostDemand)
      *(shiftTime>0?.58:1)*boostGrip*(classic?(1-.67*slideLoad)*(1-.30*turnLoad):1)*(1-.52*slideEnergy)*(1-.76*catchSpeed));
    const drag=.12+spec.aero*abs*abs+(1-power)*Math.min(1,.020*abs)
      +gravel*.55+grass*(1.3+.009*abs*abs)+(mixedRoad?roadLoss*onPavement:0)
      +Math.min(2.0,Math.abs(Math.sin(slipBefore))*abs*.16)+ (classic?slideLoad*(1.0+.95*ramp(17,31,abs)):0)
      +driftWork*(spec.scrub+(fleet?drift*(.55+Math.max(0,axleDiff)*1.20):0))*(.55+.64*ramp(13,31,abs))+slideEnergy*(.68+.54*ramp(14,31,abs))+catchSpeed*(1.55+1.95*ramp(19,26,abs))+slideWork;
    // One contact patch can't simultaneously stop and turn at its straight-line maximum.
    // Reserve lateral authority under ABS; reducing brake pressure frees steering.
    // previousLateral is the *path* acceleration, not the chassis turning in a slide.
    // Retain a little more mechanical grip at hill-climb speeds. This is
    // independent of the circuit and fades out at fast sweepers, where tyre
    // limits and braking still matter even with a key fully pressed.
    const hairpinGrip=(classic?.70:.55)*(1-ramp(23,38,abs))*ramp(.10,.37,keyAge)*(1-.85*lock);
    const lateralCapacity=((spec.grip+Math.min(spec.down,abs*abs*spec.downK))+hairpinGrip)*grip;
    const lateralDemand=sat(Math.abs(previousLateral)/lateralCapacity);
    const brakeGrip=Math.sqrt(1-(.72*lateralDemand)**2);
    let serviceBrake=wheelContact?spec.brake*braking:spec.brake*braking*longGrip*brakeGrip;
    if(newPatch){
      // Heat lags applied work by a single physics tick. A cold stop or
      // short trail brake keeps the original force. The hardware's thermal
      // capacity and cooling matter on repeated approaches and long descents.
      serviceBrake*=1-state.brakeFade;
    }else if(tunedBrake){
      // Earlier handling profiles retain their workshop replay calibration.
      const cooling=(.12+.0027*abs)*brakeHardware.cooling;
      const powerIntoRotors=aloft?0:serviceBrake*abs*spec.kg/stockSpec.kg;
      brakeHeat=clamp(brakeHeat+h*(powerIntoRotors/(730*brakeHardware.capacity)-cooling*brakeHeat),0,1.7);
      state.brakeFade=.24*ramp(brakeHardware.fadeStart,1.58,brakeHeat);
      serviceBrake*=1-state.brakeFade;
    }
    if(tunedBrake&&!gripAssists&&!wheelContact){
      const normal=clamp(state.normalLoad,.30,1.24);
      // A brake-only upgrade must not discard the stock car's pressure
      // distribution. On the default arcade split the controller follows
      // dynamic load. An explicit workshop split still fixes the balance.
      const baseline=adaptiveSplit?Math.max(spec.grip*1.07,stockSpec.brake):spec.grip*1.07;
      const tyreLimit=(baseline+Math.min(spec.down,abs*abs*spec.downK)*.38)*longGrip*brakeGrip*normal;
      serviceBrake=brakeForceWithBias(serviceBrake,tyreLimit,frontLoad,brakeSplit);
    }
    let engineDrag=tunedPower&&drive>0?(1-power)*ramp(.34,.95,runningRpm/REDLINE)*workshop.setup.engineBrake:0;
    if(newPatch&&drive>0&&!tunedPower){
      const overrun=ramp(spec.idle*1.15,.9*REDLINE,wheelRPM);
      const closed=1-ramp(0,.19,power);
      engineDrag=overrunScale/tops[state.gear]*overrun*closed*engineCoupling*(1-braking);
    }
    const handBrakeForce=lock*(4.3+Math.min(2.2,abs*.055));
    const aeroLoad=Math.min(spec.down,abs*abs*spec.downK);
    const wheelStep=wheelContact?.step(h,state,v,slipBefore,yawRate,previousLateral,frontLoad,frontDrive,
      drive,motor*power*engineCoupling+boostDrive,serviceBrake,brakeBias,1.52*handBrakeForce,engineDrag,
      spec.grip*.97+aeroLoad*.41,spec.grip+aeroLoad,wet,aloft);
    const combined=wheelStep??gripAssists?.step(h,abs,accelPower+boostDrive,serviceBrake,braking,brakeBias,
      frontDrive,frontLoad,ax.frontMass,clamp(state.normalLoad,.30,1.38),
      (spec.grip*.97+Math.min(spec.down,abs*abs*spec.downK)*.41)*longGrip,lateralCapacity,
      state.steer,previousLateral,slipBefore,yawRate,state.frontSlipAngle,state.rearSlipAngle,
      lock,clamp((state.roadGravelRatio??0)*onPavement+gravel+grass,0,1),wet,!aloft,drive===1);
    if(wheelStep)wheelspin=wheelStep.wheelspin;
    if(combined&&!wheelStep&&drive===1){
      const request=accelPower+boostDrive;
      const share=request>0?combined.drive/request:1;
      accelPower*=share;
      boostDrive*=share;
      serviceBrake=combined.brake;
      wheelspin=.62*combined.wheelspin;
    }
    if(newPatch){
      const powerIntoRotors=aloft?0:(wheelStep?.brakePower??serviceBrake*abs);
      const cooling=(.037+.0010*abs+.016*wet)*brakeHardware.cooling;
      brakeHeat=clamp(brakeHeat+h*(powerIntoRotors*heatPerWork-cooling*brakeHeat),0,1.7);
      state.brakeFade=fadeAt(brakeHeat);
    }
    const brakeForce=serviceBrake+handBrakeForce;
    const coastForce=wheelStep?
      .12+spec.aero*abs*abs+(1-power)*Math.min(1,.020*abs)+gravel*.55+grass*(1.3+.009*abs*abs)
        +(mixedRoad?roadLoss*onPavement:0)+(tire?.rolling??0):
      drag+brakeForce+(tire?.rolling??0)+engineDrag+(combined?.correctiveDrag??0);
    gradeAge-=h;
    if(gradeAge<=0) {
      gradeAge=.13;
      const ahead=state.branchId?roadAhead(track,state,2):track.sample(loop(state.s+2)),
        before=state.branchId?roadAhead(track,state,-2):track.sample(loop(state.s-2));
      grade=clamp((ahead.y-before.y)/4,-.40,.40);
    }
    const roadYaw=state.roadYaw ?? state.yaw;
    const alongSlope=forkContact?.pitch??grade*Math.cos(state.yaw-roadYaw);
    // A near-stationary arcade hill hold prevents cars creeping away from the grid.
    const slope=(abs<.33 && power<.1)?0:UP*alongSlope;
    targetV=v+((wheelStep?wheelStep.longAccel:drive*accelPower+boostDrive)-slope)*h;
    if(wheelStep&&targetV*v<0&&braking>.10&&power<.10)targetV=0;
    // Brakes / rolling resistance dissipate kinetic energy and cannot reverse a
    // stopped car. Applying both pedals is always braking, not instant reverse.
    v=approach(targetV,0,coastForce*h);
    // Let existing momentum bleed away when the bottle is released at high
    // speed; dropping straight to the stock limiter would feel like a brake.
    v=clamp(v,-10.65,boostDrive>0?spec.boostMax:Math.max(spec.max,oldV));
    if(aloft)v=approach(oldV,0,spec.aero*abs*abs*h); // air drag only: tires cannot brake or propel in mid-air
    if(abs<.11 && Math.abs(v)<.11 && power<.06) v=0;

    const u=Math.abs(v);
    const surfaceAuthority=combined?mix(1,clamp(Math.sqrt(grip),.64,1.09),ramp(7,26,u)):1;
    const maxLock=(.045+spec.lock/(1+Math.pow(u/10.3,1.42)))*surfaceAuthority;
    const latBudget=wheelStep?lateralCapacity:combined?lateralCapacity*combined.lateralShare:lateralCapacity*Math.sqrt(1-(.57*braking)**2);
    const yawLimit=latBudget/Math.max(3.6,u);
    const beta=wrap(state.yaw-velocityYaw);
    const keyCorner=digital&&newPatch&&drive>0&&!aloft&&hand<.10&&lock<.10&&driftWindow<=0&&catchGrace<=0;
    let desiredSteer=steerInput*maxLock;
    if(digital) {
      const dir=Math.sign(steerInput);
      if(dir) {
        if(dir!==keyDir) keyAge=0;
        keyDir=dir;keyAge=Math.min(keyAge+h,.55);
      } else {
        // Brief gaps in a burst do not restart the steering ramp. Releasing
        // still centres immediately; only the next same-direction press uses
        // the accumulated ramp time.
        keyAge*=Math.exp(-h*12.5);
      }
      catchGrace=Math.max(0,catchGrace-h);
      const slipCatch=driftDirection && (dir*Math.sign(v)===driftDirection)
          && beta*driftDirection>.115 && u>8 && hand<.35;
      if(slipCatch)catchGrace=.43;
      if(refined){
        if(!dir||hand>.30||drive<0||u<7||dir!==catchKey)catchKey=catchStart=catchSettled=0;
        // Count time within one uninterrupted key gesture, not simply the
        // time since rear slip crossed a threshold. An explicit let-go/new
        // key requests fresh steering rather than extending that last catch.
        if(slipCatch&&!catchKey&&keyAge<.12){catchKey=dir;catchStart=0;catchSettled=0;}
        if(catchKey){
          catchStart+=h;
          if(beta*catchKey<.127||catchSettled>0)catchSettled+=h;
          if(catchStart>1.02||catchSettled>.75)catchKey=catchStart=catchSettled=0;
        }
        const settling=catchKey&&catchSettled>0?ramp(0,.085,catchSettled)*(1-ramp(.39,.75,catchSettled)):0;
        catchBlend=damp(catchBlend,settling,settling>catchBlend?18:26,h);
      }
      const atSpeed=ramp(3.5,17,u);
      const flick=hand>.35&&u>8;
      // Build steering sooner, with a longer ramp in fast sweepers. Even
      // the sharp preset stays within the available road lock on grip.
      const buildTime=keyCorner?mix(.145,.195,ramp(21,36,u)):(flick?.105:mix(.216,.252,ramp(16,38,u)));
      const held=ramp(flick?0:.049,buildTime/Math.pow(gain,.68),keyAge);
      const limit=clamp(gain,.975,keyCorner?1:1.06);
      const fine=(keyCorner?.49:flick?.54:.398)*gain;
      const authority=mix(fine,limit,held);
      // At 160 km/h it takes only a degree or two of wheel angle to use all
      // available lateral grip. A keyboard should not instantly ask for more.
      const roadLock=Math.min(maxLock,Math.atan(wheelbase*yawLimit/Math.max(2.3,u)));
      const parkLock=maxLock*clamp(gain,.86,1);
      desiredSteer=steerInput*mix(parkLock,roadLock*authority,atSpeed);
    } else {
      keyAge=keyDir=catchGrace=0;
    }
    state.roadSteerLimit=1;
    if(assistRack&&keyCorner&&steerInput){
      const clipped=rack.limit(state,desiredSteer,u,velocityYaw,yawRate,wheelbase,h);
      if(desiredSteer)state.roadSteerLimit=clipped/desiredSteer;
      desiredSteer=clipped;
    }else rack.reset();
    const isCentering=Math.abs(desiredSteer)<Math.abs(state.steer)||desiredSteer*state.steer<0;
    const lockRate=(isCentering?2.10:1.43)/(1+.012*u);
    const analogResponse=9.5-3.1*sat(u/56)+(isCentering?.85:0);
    // Faster rack and yaw decay on release keeps short taps precise. Leave
    // the handbrake, slide recovery and countersteer paths alone.
    const releasedKey=keyCorner&&Math.abs(steerInput)<.01&&Math.abs(beta)<.095;
    const unwindGain=releasedKey?ramp(9,30,u)*(1-ramp(.20,.36,drift)):0;
    const wheelResponse=digital?(isCentering?25.5+27.5*unwindGain:keyCorner?22:16.8):analogResponse;
    const steeringInertia=axleDriven?mix(1,1/ax.inertia,turnSpeed):1;
    const filtered=damp(state.steer,desiredSteer,wheelResponse*spec.steerResponse*steeringInertia,h);
    state.steer=approach(state.steer,filtered,(digital?lockRate*1.27:lockRate)*h);
    const request=-Math.tan(state.steer)*v/wheelbase;
    const cornering=sat(Math.abs(request)/yawLimit);
    const contact=wheelStep??(tyreContact&&(aloft||drive<0||u<3?tyreContact.reset():tyreContact.step(h,u,beta,yawRate,
      state.steer,previousLateral,frontLoad,frontDrive,accelPower+boostDrive,serviceBrake,lock,
      lateralCapacity,spec.brake*longGrip,clamp(state.normalLoad,.45,1.18),brakeSplit)));
    // The incremental axle forces assume small steering angles and an
    // even support surface. Blend back to geometric steering at full lock,
    // and progressively fade the correction as individual tyres cross the
    // shoulder. A designated gravel lane still uses its normal grip inputs.
    const roadSteering=1-ramp(.175,.24,Math.abs(state.steer));
    const uniformSupport=1-ramp(.025,.36,state.shoulderRatio);
    const movingContact=contact&&!aloft&&drive>0?ramp(7,17,u)*roadSteering*uniformSupport:0;
    // Retain the keyboard's steering ramp. Modify the available yaw moment
    // and path force from the actual axles, so steering either device responds
    // to the same brake, throttle and load changes at the grip limit.
    const scrubBlend=movingContact*(1-.76*lock);
    const frontSaturation=contact?scrubBlend*contact.frontLimit*(1-.62*ramp(.08,.25,Math.abs(beta))):0;
    const rearSaturation=contact?scrubBlend*contact.rearLimit*(1-contact.rearReserve):0;
    // Mobile/physical gamepads have a much wider low-speed steering range
    // than two keys. A genuine tyre softens only near saturation. A half-turn
    // in a slow hairpin, or a purposeful handbrake flick, retains its existing bite.
    const roadTyre=newPatch&&!aloft&&drive>0?ramp(20,32,u)*(1-ramp(.02,.25,lock))*(1-ramp(.055,.21,Math.abs(beta)))*(1-ramp(.40,.84,drift)):0;
    const dryEdge=Math.max(.69,.78-.27*(1-latPatch));
    const forceEdge=forecast?mix(dryEdge,.68,wet):wet?.68:dryEdge;
    const patchRequest=roadTyre>0?mix(clamp(request,-yawLimit,yawLimit),patchForce(request/yawLimit,forceEdge)*yawLimit,roadTyre*(digital?.36:.87)):clamp(request,-yawLimit,yawLimit);
    // Entry, balance and exit are distinct: a brief tug unsettles the rear;
    // afterwards throttle and modest opposite lock sustain sideslip. Letting off,
    // countersteering strongly, or driving straight tightens the rear's grip.
    const enter=drive>0 && u>7 && hand>.30 && Math.abs(steerInput)>.17;
    if(enter) {
      const dir=-Math.sign(steerInput);
      if(refined&&previousHand<=.30){
        const linking=driftDirection&&dir!==driftDirection&&driftWindow>.10;
        nextDrift=linking?dir:0;
        relink=linking&&dir*beta<-.075&&dir*request>.035 ? ramp(.06,.28,Math.abs(beta)) : 0;
      }
      if(!driftDirection || driftWindow<.08 || driftDirection===dir || Math.abs(beta)<.125 ||
        (refined&&dir!==driftDirection&&dir*beta>=-.085&&dir*request>.06)) driftDirection=dir;
      driftWindow=1.75;
    }
    if(refined&&relink>0){
      relink=Math.max(0,relink-h*(enter&&nextDrift===-Math.sign(steerInput)?2.1:4.3));
    }
    const counter=driftDirection&&Math.sign(request)===-driftDirection?Math.abs(steerInput):0;
    // Keyboard, pad and touch all release the same hydraulic pressure.
    // Only a sustained pull or an already-moving tail can carry a long
    // powered slide. A single input frame must not arm it for 1.75 seconds.
    const release=newPatch?previousHand>.30&&hand<=.30:previousHand>.4&&hand<=.4;
    if(enter)releasedRear=1;
    if(release&&newPatch&&drive>0){
      const loose=1-latPatch,begin=.265-wet*.03-.10*loose,end=.79-wet*.05-.15*loose;
      releasedRear=Math.max(ramp(begin,end,lock),ramp(.045,.17,Math.abs(beta)));
      if(releasedRear<1)driftWindow=Math.min(driftWindow,.11+1.64*releasedRear);
    }
    const poweredSlide=drive>0 && u>8 && driftWindow>.02 && power>.25 && (Math.abs(steerInput)>.12||Math.abs(beta)>.13);
    if(!enter) {
      const bleed=poweredSlide ? (counter>.78?3.25:.34) : (power<.26?2.35:1.2);
      driftWindow=Math.max(0,driftWindow-h*bleed);
    }
    const sustain=poweredSlide?sat((power-.18)/.45)*sat(driftWindow/.49)*sat((u-6)/8)*releasedRear:0;
    const skidDemand=sat((u-5)/11)*sat(lock*1.14+.20*sat((cornering-.67)/.33)+sustain*.84+wheelspin*.30);
    drift=damp(drift,skidDemand,skidDemand>drift?10.2:(poweredSlide?3.6:4.7),h);
    previousHand=hand;
    if(release && Math.abs(beta)>.035 && drive>0) driftWindow=Math.max(driftWindow,1.26*releasedRear);
    const stability=sat((Math.abs(beta)-.46)/.25);
    const opposite=counter>.08?counter:0;
    const counterCatch=(classic?opposite:fleet?opposite*(spec.layout==='AWD'?.58:.91):0)*ramp(.095,.28,Math.abs(beta))*(1-lock*.70);
    let yawGoal=patchRequest*(1+drift*(classic?.94-.37*opposite:.88-.52*opposite)+.25*counterCatch)
      +Math.sign(request)*yawLimit*wheelspin*.15*ramp(.42,.93,cornering)
      +sustain*driftDirection*yawLimit*(classic?.42*(1-.85*opposite):.34*(1-.52*opposite));
    if(movingContact>0){
      yawGoal*=1-.115*frontSaturation;
      // Throttle can sustain yaw while the rear is saturated. Drive to the
      // front axle uses some of that force for steering the path instead.
      const rearOut=rearSaturation*ramp(.24,.94,power)*(1-frontDrive)*ramp(.03,.20,Math.abs(beta));
      yawGoal+=.21*yawLimit*rearOut*Math.sign(beta);
    }
    const adjusting=postShift&&sameHandAtTyre&&u>6 ?
      ramp(.20,.55,drift)*ramp(.04,.19,Math.abs(beta))*ramp(6,13,u)*
      ramp(.105,.25,keyAge)*ramp(.04,.145,Math.abs(beta))*(1-.78*lock) : 0;
    if(adjusting>0) {
      const unwind=clamp((Math.abs(beta)-.22)*10.2,0,1.76)*adjusting;
      yawGoal-=driftDirection*yawLimit*unwind;
    }
    if(refined&&enter&&relink>0&&nextDrift===-Math.sign(steerInput)&&nextDrift*request>0){
      // A second deliberate handbrake pull shifts tyre load to the other
      // side. Consume residual chassis slip progressively while the front
      // follows the new key. A plain opposing key cannot activate this.
      const outgoing=nextDrift*beta<-.064;
      if(outgoing)yawGoal=nextDrift*(Math.abs(yawGoal)+yawLimit*.58*relink);
    }
    // Above about 28 degrees reduce additional outward yaw instead of suddenly
    // clamping the angle. Confidence at 170 km/h, readable tail at 75.
    let limitedYaw=Math.sign(yawGoal)===Math.sign(beta)?yawGoal*(1-.84*stability):yawGoal;
    if(digital && catchGrace>0 && Math.sign(limitedYaw)===-driftDirection) {
      // As the rear comes back in line, ease the last bit of opposite lock.
      // Otherwise a held key would snap straight into a second slide. This
      // gate expires so the driver can deliberately steer the other way.
      const relax=ramp(.018,.15,beta*driftDirection);
      limitedYaw*=mix(.08,1,relax);
    }
    if(refined&&catchKey&&Math.sign(limitedYaw)===-catchKey&&catchBlend>.001){
      // After catching, don't immediately feed a full new yaw request.
      // Keep some ordinary grip and blend it back in if the player still
      // holds the key. This gate cannot arm from a clean curve or gamepad.
      limitedYaw*=1-.87*catchBlend*ramp(16,23,u);
    }
    if(refined&&drive>0&&loadedFront>.001&&oppositeHandAtTyre&&hand<.30){
      // The front patch that bent the path can now unwind the chassis. Drive
      // this off the residual signed slip, so it cannot kick into a new slide.
      const biteCatch=loadedFront*ramp(.05,.26,beta*driftDirection);
      limitedYaw-=driftDirection*yawLimit*.50*biteCatch;
    }
    // Rear-driven cars can carry the tail around on power; front coupling
    // reclaims grip on exit. The 930 and SVJ retain their distinct Shift
    // gestures but now use the same load and torque path on current profiles.
    const responseTail=axleDriven?tailFactor:1;
    const newYaw=1+turnSpeed*(responseTail-1)*drift*.86;
    if(axleDriven)limitedYaw*=newYaw*pitchYaw;
    const yawResponse=(6.6+2.7*(1-drift))*spec.steerResponse*steeringInertia;
    const keyResponse=digital?(Math.abs(steerInput)<.01?9.6+21*unwindGain:5.8)*(1-.56*drift):0;
    const priorYawRate=yawRate;
    yawRate=damp(yawRate,limitedYaw,(yawResponse+keyResponse)*(u<2?1.65:1),h);
    if(wheelStep){
      // Near walking pace the elastic tyre patch converges to the parking
      // geometry. Above that, only moments at the four footprints turn the car.
      yawRate=mix(yawRate,priorYawRate+h*wheelStep.yawAccel,ramp(2.2,7,u));
    }else if(combined&&drive>0&&!aloft)yawRate+=h*(combined.yawMoment+combined.entryMoment);
    if(!wheelStep&&movingContact>0){
      const momentBlend=(.07*frontSaturation+.12*rearSaturation)*(1-.60*lock);
      yawRate+=h*momentBlend*clamp(contact.yawAccel,-6,6)*(1-.72*stability);
    }
    if(u<.1) yawRate=0;
    state.yaw=wrap(state.yaw+yawRate*h);
    const lowHold=sat((u-6)/11);
    const nominalRearSlip=classic?.86:!fleet?.875:clamp(.88+.24*(responseTail-1)-.10*frontDrive,.74,.977);
    const rearSlip=workshop?clamp(nominalRearSlip+.105*(workshop.tune.lock-.35),.69,.985):nominalRearSlip;
    let velFollow=(15.7/(1+.020*u))*grip*(1-rearSlip*drift*lowHold);
    if(combined)velFollow*=combined.recovery;
    velFollow+=stability*3.8+2.6*counterCatch+(opposite>.68?(classic?1.45:1.7)*opposite:0)
      +(digital?(2.8+2.0*ramp(.10,.29,keyAge))*(1-drift)*(1-lock)*grip:0);
    if(axleDriven){
      // In a slide the fronts of an AWD car can keep steering the path;
      // unloaded RWD rear tyres stay loose until torque or slip falls.
      const reserve=clamp(1.05-(rearUse-.74)*.69,.48,1.24);
      velFollow*=mix(1,clamp(reserve/(responseTail*responseTail)+frontDrive*.38,.39,1.8),turnSpeed*drift*.82);
      // Releasing throttle and steering together gives the rear contact
      // time to reattach; a gentle tap should not demand a second counter.
      // Realign the velocity progressively, strongest once lock is up; no
      // snap-to-heading and no interruption to a powered drift or reversal.
      const liftCatch=(1-ramp(.16,.46,power))*(1-ramp(.12,.45,Math.abs(steerInput)))*
        (1-lock)*turnSpeed*ramp(.025,.13,Math.abs(beta));
      velFollow+=4.3*liftCatch;
    }
    // Apart from the lower lateral force limit, a wet contact patch takes
    // longer to regain its heading after the rear is unlocked. The assist
    // remains bounded, so countersteering still works on wet switchbacks.
    if(wet&&drive>0){
      const wetSlip=ramp(.018,.19,Math.abs(beta))*ramp(5,20,u)*Math.max(drift,lock);
      velFollow*=1-.34*wetSlip*wet;
    }
    const oldHeading=velocityYaw;
    const alignmentSlip=wrap(state.yaw-velocityYaw);
    const naturalStep=alignmentSlip*(-Math.expm1(-velFollow*h));
    if(postShift&&u>9&&(sameHandAtTyre||oppositeHandAtTyre)) {
      // Allocate front tyre authority in the window where the rear is still
      // opening up after Shift. As lock recovers, share the lateral budget
      // rather than letting full lock continually feed chassis spin.
      const traction=ramp(.02,.11,keyAge)*ramp(.05,.16,Math.abs(alignmentSlip))*ramp(.2,.65,drift);
      const wheels=clamp(request,-yawLimit,yawLimit);
      const frontReady=ramp(.035,.29,lock);
      if(sameHandAtTyre){
        const rate=naturalStep/h + traction*wheels*mix(.05,1.4,frontReady);
        // Sustained inside lock earns up to 60% of ordinary lateral capacity
        // once the handbrake is off; before, this fell all the way to 22%.
        const tight=mix(mix(.22,.60,cornerBite),1.36,frontReady);
        const bounded=Math.sign(rate)*Math.min(Math.abs(rate),yawLimit*tight);
        velocityYaw=wrap(velocityYaw+mix(rate,bounded,adjusting)*h);
      } else {
        const initial=catchKey?ramp(17,23,u)*ramp(.025,.13,catchStart):0;
        const recovering=frontReady*traction*.92*(1-.88*initial);
        const align=clamp(naturalStep/h,-yawLimit,yawLimit);
        const catchFront=catchKey?1-.8*catchBlend-.1*ramp(20,25,u)*ramp(.055,.24,catchStart)*(1-catchBlend):1;
        velocityYaw=wrap(velocityYaw+mix(naturalStep/h,wheels*.55*catchFront+align*.37,recovering)*h);
      }
    } else velocityYaw=wrap(velocityYaw+naturalStep);
    if(refined&&drive>0&&loadedFront>.001&&!sameHandAtTyre){
      // Catching a long slide must unwind the chassis, not drag the whole
      // path inward as the two headings reunite. Cap only excess cornering
      // acceleration; retain a fraction of the new steering request while
      // the recovering tyres are loaded. The driver may still change sides.
      const travelled=wrap(velocityYaw-oldHeading)/h;
      const catchWheel=clamp(request,-yawLimit,yawLimit);
      const caught=clamp(travelled,-yawLimit,yawLimit)*.78+catchWheel*.22;
      velocityYaw=wrap(oldHeading+mix(travelled,caught,.80*loadedFront)*h);
    }
    // At fast entries the V12's driven front axle still pulls in the direction
    // of the wheels. Without this the body rotates but the velocity continues
    // along the old straight. Allocate actual cornering force, fading it out
    // at neighbourhood speeds and on release/opposite lock.
    if(originalV12&&drive>0&&driftWindow>0&&sameHandAtTyre){
      const load=ramp(26.9,33.4,u)*ramp(.025,.15,Math.abs(alignmentSlip))*ramp(.12,.45,drift);
      if(load>0){
        const wheel=clamp(request,-yawLimit,yawLimit),path=wrap(velocityYaw-oldHeading)/h;
        const shortfall=Math.max(0,Math.abs(wheel)*.94-path*Math.sign(wheel));
        velocityYaw=wrap(velocityYaw+Math.sign(wheel)*shortfall*load*h);
      }
    }
    if(fleet&&drive>0&&sameHandAtTyre&&driftWindow>0){
      // A rear slide still has two steered fronts. Preserve the flatter
      // front patch's turn-in (coasting as well as on power), then let
      // driven fronts pull the car further into a fast bend when available.
      const wish=clamp(request,-yawLimit,yawLimit),travelled=wrap(velocityYaw-oldHeading)/h;
      const remaining=Math.max(0,1.04*Math.abs(wish)-Math.sign(wish)*travelled);
      const frontReserve=clamp(1.3-frontUse*.38,.50,1.18);
      const link=Math.min(.92,(.56*frontReserve+frontDrive*power)*turnSpeed*ramp(.024,.14,Math.abs(alignmentSlip))*drift);
      velocityYaw=wrap(velocityYaw+Math.sign(wish)*remaining*link*h);
    }
    if(wheelStep){
      const path=wrap(velocityYaw-oldHeading);
      const increment=Math.atan2(wheelStep.lateralAccel*h*Math.sign(v),Math.max(2,u));
      velocityYaw=wrap(oldHeading+mix(path,increment,ramp(2.2,7,u)));
    } else if(movingContact>0){
      const path=wrap(velocityYaw-oldHeading)/h;
      // Track radius is set by lateral force, independent of the moment
      // that rotates the body. Limit the calibration to the envelope near
      // lateral and combined-slip saturation so gentle inputs remain linear.
      const lateralMix=(.11*frontSaturation+.16*rearSaturation)*(1-.75*lock);
      velocityYaw=wrap(oldHeading+mix(path,clamp(contact.pathRate,-yawLimit,yawLimit),lateralMix)*h);
    }
    if(combined&&!wheelStep&&drive>0&&!aloft&&u>1){
      // All the steering and catch paths share one tyre force envelope.
      // Limit the velocity-vector change before integrating position. The
      // chassis can still rotate faster than its centre of mass in a slide.
      const allowance=yawLimit*clamp(state.normalLoad,.30,1.38)*h;
      const attempted=wrap(velocityYaw-oldHeading)/allowance;
      velocityYaw=wrap(oldHeading+patchForce(attempted,.86)*allowance);
    }
    if(aloft){velocityYaw=oldHeading;airYaw*=Math.exp(-.42*h);yawRate=airYaw;state.yaw=wrap(preStepYaw+airYaw*h);}
    if(u<1) velocityYaw=state.yaw;
    const pathAccel=u>1?clamp(wrap(velocityYaw-oldHeading)*v/h,-2*lateralCapacity,2*lateralCapacity):0;
    previousLateral=damp(previousLateral,pathAccel,16,h);

    if(railRecovery>0){
      railRecovery=Math.max(0,railRecovery-h);
      const road=track.project(state.x,state.z),alignment=Math.cos(state.yaw-road.yaw);
      if(steerInput*alignment*railOutward>.16&&Math.abs(road.lateral)>(road.width??track.width)-1.55){
        const sign=alignment>=0?1:-1,travel=v<0?-1:1;
        const tangent=road.yaw+(sign<0?Math.PI:0);
        const away=-railOutward*sign*travel;
        const turn=wrap(state.yaw-tangent)*away;
        const brush=brushBlend<1e-5?0:brushBlend;
        const desiredYaw=mix(.28,.164,brush);
        if(turn<desiredYaw)state.yaw=wrap(state.yaw+away*Math.min(mix(5,3.3,brush)*h,desiredYaw-turn));
        const awayMotion=wrap(velocityYaw-tangent)*away;
        const desiredMotion=mix(.27,.156,brush);
        if(awayMotion<desiredMotion)velocityYaw=wrap(velocityYaw+away*Math.min(mix(7.5,4.35,brush)*h,desiredMotion-awayMotion));
      }else railRecovery=0;
    }

    let vx=Math.sin(velocityYaw)*v, vz=Math.cos(velocityYaw)*v;
    if(liveGutter){
      readGutter(state.s,state.lateral,state.yaw,vx,vz);
      const cn=Math.cos(state.roadYaw),sn=-Math.sin(state.roadYaw),vlat=vx*cn+vz*sn;
      if(grooveForce*vlat<0&&u>.12){
        const dv=Math.sign(grooveForce)*Math.min(Math.abs(vlat),h*Math.abs(grooveForce));
        vx+=cn*dv;vz+=sn*dv;const dir=Math.sign(v)||1;v=dir*Math.hypot(vx,vz);velocityYaw=Math.atan2(vx*dir,vz*dir);
      }
    }
    let x=state.x+vx*h,z=state.z+vz*h;
    let p=track.project(x,z);
    if(!p || !Number.isFinite(p.s)||!Number.isFinite(p.lateral)) {reset(state.s,{refillBoost:false});return;}
    let w=p.width??p.halfWidth??track.width??6.2;
    let lat=p.lateral;
    const simpleY=p.yaw;
    function footprint(q,old=false){
      const yaw=old?oldYaw:state.yaw,ang=wrap(yaw-q.yaw);
      const along=span*Math.abs(Math.cos(ang))+half*Math.abs(Math.sin(ang));
      const out=half*Math.abs(Math.cos(ang))+span*Math.abs(Math.sin(ang));
      return {along,out};
    }
    const fit=footprint(p),oldP={s:state.s,lateral:state.lateral,yaw:state.roadYaw},oldYaw=preStepYaw,prior=footprint(oldP,true);
    let hit=0,hitMaterial=null,collision=null,normalHit=0;
    // At a Y or a transverse terminal the nearest road axis need not
    // belong to the obstacle. Query the swept world hull, never a scalar
    // main-road barrier at the shortcut's *equivalent* race station.
    const active=p.branchId&&track.branchById.get(p.branchId);
    const inFork=active?active.atMouth(p.branchS):track.inJunction?.(p.s,Math.sign(lat));
    const endApron=active?.deadEnd&&p.branchS>active.length-45;
    const networkContact=!!(active||state.branchId||inFork);
    const nearRail=endApron||inFork||Math.max(Math.abs(lat)+fit.out,Math.abs(oldP.lateral)+prior.out)>Math.min(7.6,w+.60);
    if(terminal&&nearRail&&(networkContact||!track.nearBarrierEnd||track.nearBarrierEnd(p.s,7))){
      barrierSide.clear();
      const result=terminal.slide({x:state.x,z:state.z,yaw:oldYaw},{x,z,yaw:state.yaw});
      if(result){
        x=result.x;z=result.z;state.yaw=wrap(result.yaw);
        let strongest=0,dominant=null;
        for(let pass=0;pass<2;pass++)for(const n of result.planes){
          const toward=-(vx*n.nx+vz*n.nz);
          if(toward<=0)continue;
          if(toward>strongest){strongest=toward;hitMaterial=n.type;dominant=n;}
          vx+=toward*n.nx;vz+=toward*n.nz;
        }
        // The outer end of the bumper receives the force, rather than
        // pinning the centre and waiting for a stationary bicycle to steer.
        if(dominant&&strongest>.014){
         const {nx:bx,nz:bz}=dominant,sgn=Math.cos(state.yaw-p.yaw)>=0?1:-1;
         const cap=dominant.kind==='start'||dominant.kind==='end';
         let turn;
         if(cap){
           // Tip impacts oppose forward travel, not necessarily road-lateral
           // motion. Only steer around a tip when the driver actually asks.
           turn=-steerInput*drive;
         }else{
           let tangent=Math.atan2(-bz,bx);
           if(Math.cos(tangent-state.yaw)<0)tangent+=Math.PI;
           turn=wrap(tangent-state.yaw);
         }
         const dYaw=clamp(turn,-h*(1.12+Math.min(1.7,strongest*.18)),h*(1.12+Math.min(1.7,strongest*.18)));
         // Pivot around the contact face: give the rotating corner the
         // space it needs, sweep again in case another physical piece is there.
         const support=a=>(half+.025)*Math.abs(bx*Math.cos(a)-bz*Math.sin(a))+(span+.025)*Math.abs(bx*Math.sin(a)+bz*Math.cos(a));
         const advanceHeight=Math.max(0,support(state.yaw+dYaw)-support(state.yaw))+.00032;
         const release={x:x+bx*advanceHeight,z:z+bz*advanceHeight,yaw:state.yaw+dYaw};
         // On corner/edge contact the incidence can depend on the other hull
         // axis. Check the padded destination while allowing additional
         // outward compliance of at most 1.65 cm. Reject a blocked nudge.
         const swept=terminal.pivot(release,dominant)??{x,z,yaw:state.yaw};
         x=swept.x;z=swept.z;state.yaw=wrap(swept.yaw);
         if(yawRate*turn<0)yawRate*=.86;
         const towardSide=-(bx*Math.cos(p.yaw)-bz*Math.sin(p.yaw));
         if(Math.abs(towardSide)>.68&&steerInput*sgn*towardSide>.16){
          railRecovery=.38;railOutward=Math.sign(towardSide);brushBlend=1;
         }
        }
        const sg=Math.sign(v)||drive;
        v=Math.hypot(vx,vz)*sg;
        if(Math.abs(v)>.05)velocityYaw=Math.atan2(vx*sg,vz*sg);
        normalHit=strongest;
        hit=sat((strongest-.42)/12);
        p=track.project(x,z);lat=p.lateral;
      }
    }else if(track.barrierFaces&&nearRail){
      // Test actual oriented perimeter points. A longitudinal nose extent
      // and a lateral corner extent are rarely the same physical point.
      const candidates=new Map(),seen=new Set();
      const yaw=state.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw),ocs=Math.cos(preStepYaw),osn=Math.sin(preStepYaw);
      for(const de of [-1,0,1])for(const fo of [-1,-.5,0,.5,1]){
        if(de===0&&Math.abs(fo)<1)continue;
        const lx=de*half,lz=fo*span;
        const ox=state.x+ocs*lx+osn*lz,oz=state.z- osn*lx+ocs*lz;
        const px=x+cs*lx+sn*lz,pz=z-sn*lx+cs*lz;
        const prev=track.project(ox,oz),dest=track.project(px,pz);
        for(const [point,fraction] of [[dest,1],[track.project((ox+px)*.5,(oz+pz)*.5),.5]]){
          for(const f of track.barrierFaces(point.s)){
            const here=f.side*point.lateral,last=f.side*prev.lateral;
            if(Math.min(last,here)>f.outer+.16||Math.max(last,here)<f.inner-.12)continue;
            seen.add(f.id);
            if(!barrierSide.has(f.id)){
              const native=track.barrierFaces(prev.s).find(q=>q.id===f.id);
              // New beam tip: infer approach side from the point that
              // touched, not from the maximum separate chassis extents.
              const base=native?.mid??f.mid;
              barrierSide.set(f.id,last>base);
            }
            const fromOutside=barrierSide.get(f.id),wallNormal=f.side*(fromOutside?-1:1);
            const depth=fromOutside?f.outer+.035-here:here-(f.inner-.035);
            const delta=(here-last)*(fromOutside?-1:1);
            if(depth<=.001||depth>1.08&&delta<=0)continue;
            const strength=Math.min(.40,depth),old=candidates.get(f.id);
            if(!old||old.depth<depth)candidates.set(f.id,{depth,strength,boundary:lat-strength*wallNormal,wallNormal,type:f.type,fraction});
          }
        }
      }
      for(const id of barrierSide.keys())if(!seen.has(id))barrierSide.delete(id);
      const hits=[...candidates.values()].sort((a,b)=>a.fraction-b.fraction||b.depth-a.depth);
      collision=hits[0];
      if(collision&&hits.some(v=>v.wallNormal===-collision.wallNormal)){
        // There is no direct lateral correction when squeezed between two
        // real surfaces. Brake and allow steering/reverse, without oscillating.
        collision={...collision,boundary:lat,depth:0,squeezed:true};
      }
    }else if(track.barrierFaces){barrierSide.clear();
    }else{
      const side=Math.sign(lat)||1,railCenter=w+1.55,outside=state.lateral*side>railCenter;
      const boundary=railCenter+(outside?1:-1)*fit.out;
      const width=Math.abs(lat);
      const rail=typeof track.hasRail!=='function'||track.hasRail(p.s,side);
      if(rail&&(outside?width<boundary:width>boundary))collision={boundary:side*boundary,wallNormal:outside?-side:side,type:'rail'};
    }
    const ty=Math.sin(simpleY),tz=Math.cos(simpleY),nx=tz,nz=-ty;
    if(collision){
      const {wallNormal,boundary}=collision;
      hitMaterial=collision.type;
      const steeringOff=steerInput*Math.cos(state.yaw-p.yaw)*wallNormal>.16;
      const clipped=boundary-(steeringOff&&!collision.squeezed?.035:0)*wallNormal;
      x-=(lat-clipped)*nx;z-=(lat-clipped)*nz;lat=clipped;
      if(collision.squeezed){v*=.92;}
      const sideV=vx*nx+vz*nz,tanV=vx*ty+vz*tz, toward=sideV*wallNormal;
      if(toward>.01) {
        normalHit=toward;
        // Consume normal energy and scrape only a small proportion of tangent
        // speed. A true head-on costs speed; a grazing side tap does not.
        hit=Math.max(hit,sat((toward-.42)/12));
        const rebound=-wallNormal*Math.min(.6,toward*.075);
        const slide=tanV*(1-Math.min(.22,.007*toward));
        vx=slide*ty+rebound*nx;vz=slide*tz+rebound*nz;
        const nextSpeed=Math.hypot(vx,vz);
        const motionSign=Math.sign(v)||drive;
        v=nextSpeed*motionSign;
        if(nextSpeed>.18) velocityYaw=Math.atan2(vx*motionSign,vz*motionSign);
        // If steering away, do not overwrite the front axle's requested
        // heading with the barrier tangent every fixed step.
        if(refined&&steeringOff&&drive>0&&!collision.squeezed&&toward<3.3&&Math.abs(tanV)>7){
          // A shallow touch should release with the same modest lateral
          // speed after the driver asks for it, rather than applying the
          // harder rail escape kick each tick. Rebound must not add energy.
          const off=Math.min(Math.abs(tanV)*.105,.48+.31*toward);
          const escV=Math.hypot(slide,off),bounded=Math.min(Math.abs(oldV),escV);
          const scale=escV>.01?bounded/escV:0;
          vx=(slide*ty-wallNormal*off*nx)*scale;
          vz=(slide*tz-wallNormal*off*nz)*scale;
          v=bounded*motionSign;
          velocityYaw=Math.atan2(vx*motionSign,vz*motionSign);
          railRecovery=.38;railOutward=wallNormal;
          brushBlend=1;
        } else if(steeringOff){
          const off=Math.min(2.6,.50+.12*Math.abs(v));
          const escVX=slide*ty-wallNormal*off*nx,escVZ=slide*tz-wallNormal*off*nz;
          velocityYaw=Math.atan2(escVX*motionSign,escVZ*motionSign);
          railRecovery=.68;railOutward=wallNormal;
          v=Math.min(nextSpeed,Math.hypot(escVX,escVZ))*motionSign;
          vx=Math.sin(velocityYaw)*v;vz=Math.cos(velocityYaw)*v;
        } else {
          const tangentGoal=Math.cos(state.yaw-p.yaw)>=0?p.yaw:p.yaw+Math.PI;
          const nudge=.018+.22*sat(toward/14);
          state.yaw=wrap(state.yaw+wrap(tangentGoal-state.yaw)*nudge);
          yawRate*=1-.21*sat(toward/12);
        }
      }
      const correction=collision.squeezed?0:Math.min(.055,Math.max(0,footprint(p).out-fit.out));
      if(correction>0){const d=wallNormal*correction;x-=d*nx;z-=d*nz;lat-=d;}
    }
    // A lateral road-offset correction is cheap and produces a clean graze.
    // On a curved beam it may nevertheless leave the outside bumper over
    // the visible metal. Validate the final physical OBB, and only then
    // switch to a true swept translation + rotation from the last good pose.
    if(terminal&&nearRail&&terminal.intersectsBody(x,z,state.yaw)){
      const from={x:state.x,z:state.z,yaw:preStepYaw};
      const safe=terminal.slide(from,{x,z,yaw:state.yaw});
      if(safe){
        x=safe.x;z=safe.z;state.yaw=wrap(safe.yaw);
        for(let pass=0;pass<2;pass++)for(const n of safe.planes){
          const toward=-(vx*n.nx+vz*n.nz);
          if(toward<=0)continue;
          vx+=toward*n.nx;vz+=toward*n.nz;
          normalHit=Math.max(normalHit,toward);
          const pulse=sat((toward-.42)/12);
          if(pulse>hit){hit=pulse;hitMaterial=n.type;}
        }
        const sg=Math.sign(v)||drive;v=sg*Math.hypot(vx,vz);
        if(Math.abs(v)>.05)velocityYaw=Math.atan2(vx*sg,vz*sg);
      }
      // Multiple concave faces can oppose one another. Never place a car on
      // the rail to spend leftover movement: the next frame can steer out.
      if((!safe||terminal.intersectsBody(x,z,state.yaw))&&!terminal.intersectsBody(from.x,from.z,from.yaw)){
        x=from.x;z=from.z;state.yaw=from.yaw;
        v=0;vx=0;vz=0;yawRate=0;
      }
      p=track.project(x,z);lat=p.lateral;
    }
    // Resolve scenery on the motion still permitted by steel. A tree
    // behind a rail must never steal the impact from the actual beam.
    if(track.worldSolids){
      const width=p.width??w;
      const beyond=Math.abs(lat)>width+1.2;
      let predicted=state.y;
      if(aloft)predicted+=airV*h;
      else if(beyond||!state.onCourse){
        const deck=roadSupport(track,p,lat);
        const blend=sat((Math.abs(lat)-width-1.2)/4.6);
        const soil=blend>0?track.groundY?.(x,z,p.s,lat):deck;
        predicted=(Number.isFinite(soil)?mix(deck,soil,blend*blend*(3-2*blend)):deck)+susp;
      }
      priorPose.x=state.x;priorPose.z=state.z;priorPose.y=state.y;priorPose.yaw=preStepYaw;
      priorPose.roadPitch=state.roadPitch;priorPose.roadBank=state.roadBank;
      proposed.x=x;proposed.z=z;proposed.y=predicted;proposed.yaw=state.yaw;
      const solid=solids.slide(priorPose,proposed,vx,vz);
      solidLatch=Math.max(0,solidLatch-h);
      if(solid){
        const {object,nx,nz}=solid.hit;
        // At the corner of a wall and a rail reject a blocked separating
        // nudge, rather than exiting through the other side of the beam.
        if(terminal&&nearRail&&terminal.intersectsBody(solid.x,solid.z,solid.yaw)){
          x=priorPose.x;z=priorPose.z;state.yaw=preStepYaw;vx=vz=yawRate=0;
        }else{
          x=solid.x;z=solid.z;state.yaw=wrap(solid.yaw);
          vx=solid.vx;vz=solid.vz;
          yawRate*=.32;
        }
        normalHit=Math.max(normalHit,solid.peak);
        // Count the strike, not every throttle tick or neighbouring stone
        // in a continuous face. Still report a subsequent heavier impact.
        const lastHit=state.lastSolidHit;
        if(solid.peak>.12&&(!solidLatch||lastHit?.kind!==object.kind||solid.peak>lastHit.speed+3)){
          const pulse=sat(.12+solid.peak/13);
          if(pulse>=hit){hit=pulse;hitMaterial=object.kind;}
          state.solidHits++;
          state.lastSolidHit={kind:object.kind,source:object.source,id:object.id,
            x:object.x,z:object.z,nx,nz,speed:solid.peak};
          solidLatch=.22;
        }else if(solidLatch)solidLatch=.22;
        const sign=Math.sign(v)||drive;
        v=sign*Math.hypot(vx,vz);
        velocityYaw=Math.abs(v)>.05?Math.atan2(sign*vx,sign*vz):state.yaw;
        p=track.project(x,z);lat=p.lateral;w=p.width??w;
      }
    }
    // A hard oblique hit deforms bodywork and scrubs tyres along the wall.
    // Bound tangential loss by the largest normal impulse, even when two
    // contact solvers see the same corner. Preserve grazes and low-speed exits.
    if(newPatch&&normalHit>2&&Math.abs(v)>9){
      const loss=.78*normalHit*ramp(2,8,normalHit)*ramp(9,19,Math.abs(v));
      const keep=1-Math.min(.68,loss/Math.abs(v));
      vx*=keep;vz*=keep;v*=keep;
    }
    const offset=Math.abs(lat);
    state.onCourse=offset<w-.20;
    const edge=p.branchId?track.branchById.get(p.branchId):null;
    if(track.branches){
      if(state.branchId!==p.branchId){gradeAge=0;curveAge=0;}
      state.branchId=p.branchId;state.branchS=p.branchS;state.roadWidth=p.width;
    }
    const fork=retained&&inFork&&(edge||offset>w-2.4)?forkContact:null;
    const junction=retained?!!fork:inFork;
    roadMaterials(state,p,x,z,w,axleDriven?half*.82:.83,axleDriven?wheelbase*.5:1.34,junction?track:null,fork);
    if(mixedRoad&&(!retained||edge||fork?.surface||state.roadRoughness))readStrip(edge?p.branchS:p.s,h,edge,fork);
    const surface=state.onCourse?(state.roadSurface==='gravel'||state.roadSurface==='packedGravel'?'gravel':'asphalt'):offset<w+2.05?'gravel':'grass';
    if(offset>w+26) offTime+=h; else offTime=0;
    if(autoRecover&&(offset>w+65 || offTime>1.9)) {reset(edge?edge.start-8:p.s,{refillBoost:false});return;}
    const groundBlend=sat((offset-(w+1.2))/4.6);
    const deck=edge?edge.surfaceY(p.branchS,lat):roadHeight?.(p.s,lat)??p.y;
    const gy=groundBlend>0 && typeof track.groundY==='function' ? mix(deck,track.groundY(x,z,p.s,lat),groundBlend*groundBlend*(3-2*groundBlend)) : deck;
    const gbase=Number.isFinite(gy)?gy:track.sample(loop(p.s)).y;
    // surfaceY includes the depression. It is the wheels, not a point directly
    // under the middle of the chassis, that support its ride height.
    const gsafe=liveGutter&&!edge&&state.onCourse&&Math.abs(lat)>w-3.25?gbase+track.gutterDepth(p.s,lat)-wheelDrop:gbase;
    const finalY=verticalCourse||edge||state.airborne||susp||state.normalLoad!==1?
      verticalStep(gsafe,edge?p.branchS:p.s,vx*Math.sin(p.yaw)+vz*Math.cos(p.yaw),h,edge):gsafe;
    if(wheelStep&&!aloft&&state.airborne)wheelContact.unload();
    // Scrape audio samples less often than physical contact. Retain the
    // signed steel contact for 50 ms, independent of post and car impulses.
    if(collision?.type==='rail'||hitMaterial==='rail')railPulse=Math.sign(lat)*SCRAPE_TICKS;
    else if(railPulse)railPulse-=Math.sign(railPulse);
    state.railContact=railPulse/SCRAPE_TICKS;
    if(posts){
      const tap=posts.apply({x:state.x,y:state.y,z:state.z,yaw:preStepYaw},
        {x,y:finalY,z,yaw:state.yaw},vx,vz,h);
      if(tap){
        vx=tap.vx;vz=tap.vz;
        const sign=Math.sign(v)||drive;
        v=Math.hypot(vx,vz)*sign;
        if(Math.abs(v)>.05)velocityYaw=Math.atan2(vx*sign,vz*sign);
        state.postHits+=tap.count;state.lastPostHit=tap.last;
        if(tap.pulse>hit){hit=tap.pulse;hitMaterial='post';}
      }
    }
    const cornerAccel=yawRate*v;
    const measuredAccel=clamp((v-oldV)/h,-27,13.5);
    state.accel=damp(state.accel,measuredAccel,9,h);
    // The shell can rotate into a slide while its path is still almost
    // straight. Project the actual change in velocity onto the body axes
    // for presentation, limiting single-step impacts before smoothing.
    // The tyre solver continues to use its own path acceleration.
    const axWorld=(vx-state.vx)/h,azWorld=(vz-state.vz)/h;
    const bodySin=Math.sin(state.yaw),bodyCos=Math.cos(state.yaw);
    const lateralBody=clamp(axWorld*bodyCos-azWorld*bodySin,-18,18);
    const longBody=clamp(axWorld*bodySin+azWorld*bodyCos,-18,18);
    state.lateralAccel=mix(state.lateralAccel,state.airborne?0:lateralBody,bodyAccelBlend);
    state.longitudinalAccel=mix(state.longitudinalAccel,state.airborne?0:longBody,bodyAccelBlend);
    if(fork&&(edge||fork.surface)){
      // The two road axes disagree at a Y. Gravity and body attitude use
      // the same support plane under the tyres until the car clears it.
      state.roadPitch=Math.atan(fork.pitch);
      state.roadBank=Math.atan(fork.bank);
    }else{
      if(forkContact)forkContact.pitch=null;
      const relYaw=state.yaw-p.yaw,roadCos=Math.cos(relYaw),roadSin=Math.sin(relYaw);
      const crossGrade=roadHeight?clamp((roadSupport(track,p,lat+.63)-roadSupport(track,p,lat-.63))/1.26,-.22,.22)*(1-groundBlend):0;
      state.roadPitch=Math.atan(grade*roadCos+crossGrade*roadSin);
      state.roadBank=Math.atan(crossGrade*roadCos-grade*roadSin);
    }
    if(suspension){
      const compliance=suspension.roll*ax.cg/stockAxle.cg;
      state.pitch=mix(state.pitch,state.roadPitch+clamp(state.longitudinalAccel*.0025*compliance,-.055,.036),chassisBlend);
      state.roll=mix(state.roll,clamp(state.lateralAccel*.0042*compliance,-.096,.096)+(liveGutter?grooveBank:0),chassisBlend);
    }else{
      state.pitch=mix(state.pitch,state.roadPitch+clamp(state.longitudinalAccel*.0025,-.045,.028),chassisBlend);
      state.roll=mix(state.roll,clamp(state.lateralAccel*.0042,-.075,.075)+(liveGutter?grooveBank:0),chassisBlend);
    }
    state.driftAngle=wrap(state.yaw-velocityYaw);
    const driftAngle=Math.abs(state.driftAngle);
    // An impact can turn velocity abruptly while the body is still rotating.
    // Preserve the slip for the tyres, but don't score the rebound as a drift.
    const rebound=newPatch&&(hit>.12||state.impact>.12);
    driftLine=rebound?0:damp(driftLine,drive>0 && u>7 ? sat((driftAngle-.075)/.34)*sat((drift+.15)/.75) : 0, 9,h);
    state.drift=driftLine;state.drifting=driftLine>.25;
    if(driftWindow===0 && lock<.05 && drift<.18)driftDirection=0;
    const tyreScrub=sat((Math.abs(cornerAccel)/(latBudget||1)-.69)*1.07)*.64;
    const slipTarget=sat(driftAngle/.5+tyreScrub+lock*sat((u-3)/14)*.53);
    state.slip=damp(state.slip,slipTarget,slipTarget>state.slip?12:4,h);
    // Separate front tyre scrub (leaning on the grip limit) from rear tyre
    // slide (handover of the rear axle). Audio can warn of a wide exit before
    // the old aggregate drift/slip meter would light up.
    const usage=Math.min(1.16,Math.hypot(previousLateral/lateralCapacity,serviceBrake/(spec.brake*grip)));
    const frontTarget=ramp(.65,1.03,usage)*ramp(.16,.85,cornering)*(1-.35*drift);
    const rearTarget=sat(ramp(.055,.49,driftAngle)+.66*lock+.30*wheelspin)*ramp(2.5,12,u);
    state.frontLoad=frontLoad;state.frontDriveShare=frontDrive;state.boostPressure=spool;state.driveWheelspin=wheelspin;
    state.frontTyreWork=frontUse;state.rearTyreWork=rearUse;
    state.frontSlipAngle=contact?.frontSlip??0;state.rearSlipAngle=contact?.rearSlip??0;
    state.frontLateralReserve=combined?.frontReserve??contact?.frontReserve??1;
    state.rearLateralReserve=combined?.rearReserve??contact?.rearReserve??1;
    state.frontScrub=damp(state.frontScrub,Math.max(frontTarget,.77*frontSaturation)*(aloft?0:1),12,h);
    // A rear axle using its braking reserve can still be tracking the path.
    // Reserve alone does not justify the sustained loss-of-grip sound.
    const rearSlide=rearSaturation*ramp(.065,.185,driftAngle);
    state.rearScrub=damp(state.rearScrub,Math.max(rearTarget,.79*rearSlide)*(aloft?0:1),10,h);state.tireUsage=usage;
    const rpmFloor=spec.idle+Math.max(0,1-u/14.5)*power*(classic?1950:2850);
    state.rpm=damp(state.rpm,tunedPower?runningRpm:
      clamp(Math.max(rpmFloor,wheelRPM),spec.idle-50,spec.red+50),shiftTime>0?14:10,h);
    if(newPatch||workshop)state.brakeHeat=brakeHeat;
    if(combined){
      state.absActive=combined.absActive;state.tcsActive=combined.tcsActive;state.espActive=combined.espActive;
      state.frontBrakeLock=combined.frontLock;state.rearBrakeLock=combined.rearLock;
      state.lateralGripReserve=combined.lateralShare;
    }
    impactHold=Math.max(0,impactHold-h);
    state.impact*=impactFade;
    if(hit>.025 && (impactHold<=0||hit>state.impact+.23)) {
      state.impact=Math.max(hit,state.impact);state.impactMaterial=hitMaterial;impactHold=.115;
    }
    state.x=x;state.z=z;state.y=finalY;state.s=loop(p.s);state.roadYaw=p.yaw;
    state.lateral=lat;state.surface=surface;state.speed=v;state.throttle=power;
    state.brake=braking;state.handbrake=lock;state.vx=vx;state.vz=vz;
    state.sideSpeed=v*Math.sin(wrap(velocityYaw-state.yaw));
    state.yawRate=yawRate;state.shifting=shiftTime>0;
    state.shiftDirection=shiftTime>0?shiftDirection:0;
    state.boostActive=boostDrive>0&&boostFuel>0;
    state.boostReserve=boostFuel;state.boostAmount=boostBlend;state.boostLocked=boostLocked;
    state.wheelRotation=(state.wheelRotation+v*h/.347)%(Math.PI*2);
  }
  function update(dt,input={}) {
    if(!(Number.isFinite(dt)&&dt>0)) return state;
    const gas=unit(input?.throttle),b=unit(input?.brake),hand=unit(input?.handbrake),boost=unit(input?.boost);
    const steerInput=Number.isFinite(+input?.steer)?clamp(+input.steer,-1,1):0;
    const digital=input?.digitalSteer===true;
    const suggested=input?.steeringPreset==='smooth'?.77:input?.steeringPreset==='sharp'?1.14:1;
    const gain=digital&&Number.isFinite(input?.steeringGain)?clamp(input.steeringGain,.72,1.23):suggested;
    // A background tab or a break in the debugger must not launch the car.
    if(driverAssists?.manual){
      const up=input?.shiftUp===true,down=input?.shiftDown===true;
      if(up!==down)pendingShift=up?1:-1;
    }
    acc+=Math.min(dt,.20);
    while(acc+1e-12>=H) {
      acc-=H;
      const shift=pendingShift;pendingShift=0;
      advance(gas,b,steerInput,hand,digital,gain,boost,shift,input?.roadSteering===true);
    }
    return state;
  }
  // Arcade traffic contact: apply a short normal impulse through the same
  // velocity state as the tyres/rails. Half of the separation is offered to
  // each participant; neither is allowed to be pushed behind a guardrail.
  function trafficContact(nx,nz,depth,impulse){
    if(![nx,nz,depth,impulse].every(Number.isFinite))return;
    const shift=clamp(depth,0,.23);
    if(shift>0){
      const x=state.x+nx*shift,z=state.z+nz*shift,p=track.project(x,z);
      if(Math.abs(p.lateral)<=(p.width??track.width)-.12&&Math.abs(wrap((p.s-state.s)/track.length*2*Math.PI))<.018){
        // The center may be in the lane while the nose of a sideways car
        // is already against steel. A rival must not separate it *through*
        // the barrier just because the scalar road offset still fits.
        const nearBody=Math.abs(p.lateral)+Math.hypot(half,span)>(p.width??track.width)||!!p.branchId;
        if((!terminal||!nearBody||!terminal.intersectsBody(x,z,state.yaw))&&
           (!track.worldSolids||!solids.sweep(state,{x,z,y:state.y,yaw:state.yaw}))){
          state.x=x;state.z=z;state.s=p.s;state.lateral=p.lateral;
          if(track.branches){state.branchId=p.branchId;state.branchS=p.branchS;state.roadWidth=p.width;}
        }
      }
    }
    if(impulse<=0)return;
    const speedBefore=Math.abs(v),vx=Math.sin(velocityYaw)*v+nx*impulse,vz=Math.cos(velocityYaw)*v+nz*impulse;
    const keep=v<-.3?-1:1,target=Math.min(Math.hypot(vx,vz),speedBefore+Math.min(2,impulse));
    if(target>.12){const turn=wrap(Math.atan2(vx*keep,vz*keep)-velocityYaw);velocityYaw=wrap(velocityYaw+clamp(turn,-.24,.24));}
    else velocityYaw=state.yaw;
    v=target*keep;state.speed=v;state.vx=Math.sin(velocityYaw)*v;state.vz=Math.cos(velocityYaw)*v;
    const pulse=clamp((impulse-.52)/6,0,1);
    if(pulse>0&&pulse>=state.impact)state.impactMaterial='car';
    state.impact=Math.max(state.impact,pulse);
    state.boostActive=false;
  }
  reset();
  // Read-only inputs for the brake marker. No controls or steering assistance.
  const coachLimits=Object.freeze({brake:spec.brake,grip:spec.grip,tire});
  return {state,update,reset,trafficContact,halfWidth:half,halfLength:span,coachLimits};
}
