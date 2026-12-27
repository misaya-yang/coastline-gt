// Forces use metres, seconds and newtons. Positive wheel x points left and
// positive wheel z points forward. Positive yaw rotates toward wheel x.
const G=9.81;
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const mix=(a,b,t)=>a+(b-a)*t;
const ramp=(lo,hi,value)=>{
  const t=clamp((value-lo)/(hi-lo),0,1);
  return t*t*(3-2*t);
};

// Keep the calibrated 120 Hz response when refining the pressure updates.
function splitResponse(fraction,substeps){
  return substeps===1?fraction:1-(1-fraction)**(1/substeps);
}

export function createWheelDynamics(track,{mass,wheelbase,trackWidth,cg,frontMass,radius,inertia,suspension,tires,diffLock,assists,surfaceFor,substeps=1}){
  if(substeps!==1&&substeps!==2&&substeps!==4)throw new RangeError('wheelSubsteps must be 1, 2 or 4');
  const halfTrack=trackWidth*.5;
  const frontArm=wheelbase*(1-frontMass),rearArm=-wheelbase*frontMass;
  const yawInertia=mass*wheelbase*wheelbase*.24*inertia;
  // The wheel assembly and attached drivetrain have different inertia.
  // Semi-implicit contact below keeps both stable at the chassis step rate.
  const wheelMass=mass*.009;
  const driveWheelMass=wheelMass+mass*.008;
  const spring=mass*G/(4*.088)*(suspension?.spring??1);
  const damper=2*Math.sqrt(spring*mass*.25)*.63*(suspension?.damper??1);
  const rollFront=clamp(frontMass+.10+(suspension?.trackTransfer??0),.32,.72);
  const wheels=['FL','FR','RL','RR'].map(id=>({
    id,normalLoad:0,slipRatio:0,slipAngle:0,omega:0,forceLong:0,forceLat:0,
    compression:0,grounded:false,longLimit:0,latLimit:0,surface:'asphalt',steerAngle:0,
  }));
  const patches=wheels.map((wheel,i)=>({
    wheel,x:i%2?-halfTrack:halfTrack,z:i<2?frontArm:rearArm,
    front:i<2,height:0,surface:null,material:null,edge:0,
    grass:0,pressure:1,traction:1,rough:0,load:0,
  }));
  const result={};
  const height=track.surfaceY;
  const terrain=track.groundY;
  const materialAt=track.surfaceType;
  const pavement=surfaceFor('asphalt');
  const width=track.width??6.2;
  const footprintReach=Math.hypot(halfTrack,Math.max(frontArm,-rearArm))+.30;

  function readGround(state){
    const angle=state.yaw-state.roadYaw;
    const sin=Math.sin(angle),cos=Math.cos(angle);
    const worldSin=Math.sin(state.yaw),worldCos=Math.cos(state.yaw);
    // Preserve the established footprint on uninterrupted pavement. Only a
    // branch or a footprint reaching its mouth needs four world projections.
    const junction=track.branches&&(!track.retainMainDynamics||state.branchId||
      Math.abs(state.lateral)+footprintReach>width&&
      track.inJunction(state.s,Math.sign(state.lateral)));
    for(const p of patches){
      // A straddling axle can have two tyres already on the shortcut.
      // Resolve the patch in world space on networks only.
      const world=junction?track.project(state.x+p.z*worldSin+p.x*worldCos,state.z+p.z*worldCos-p.x*worldSin):null;
      const hit=track.retainMainDynamics&&!state.branchId&&!world?.branchId?null:world;
      const edge=hit?.branchId?track.branchById.get(hit.branchId):null;
      const s=hit?hit.s:state.s+p.z*cos-p.x*sin;
      const lateral=hit?hit.lateral:state.lateral+p.x*cos+p.z*sin;
      const off=Math.abs(lateral)-(hit?.width??width);
      p.edge=ramp(-.10,.66,off);
      p.grass=ramp(1.55,2.55,off);
      p.surface=edge?.surface??materialAt?.(s)??'asphalt';
      p.material=p.surface==='asphalt'?pavement:surfaceFor(p.surface);
      p.height=edge?edge.surfaceY(hit.branchS,lateral):height?.(s,lateral)??0;
      if(terrain&&off>1.2){
        const x=state.x+p.z*worldSin+p.x*worldCos;
        const z=state.z+p.z*worldCos-p.x*worldSin;
        const ground=terrain(x,z,s,lateral);
        if(Number.isFinite(ground))p.height=mix(p.height,ground,ramp(1.2,5.8,off));
      }
      p.wheel.surface=p.grass>.5?'grass':p.edge>.5?'gravel':p.surface;
    }
  }

  function reset(state){
    readGround(state);
    for(const p of patches){
      const f=p.front?frontMass:1-frontMass;
      p.rough=0;p.pressure=1;p.traction=1;
      Object.assign(p.wheel,{normalLoad:mass*G*f*.5,slipRatio:0,slipAngle:0,omega:0,
        forceLong:0,forceLat:0,longLimit:0,latLimit:0,compression:mass*G*f*.5/spring,grounded:true,steerAngle:0});
    }
  }

  function unload(){
    for(const wheel of wheels){
      wheel.grounded=false;
      wheel.normalLoad=wheel.compression=wheel.forceLong=wheel.forceLat=wheel.longLimit=wheel.latLimit=wheel.slipRatio=0;
    }
  }

  function transmissionSpeed(frontDrive){
    const front=wheels[0].omega+wheels[1].omega;
    const rear=wheels[2].omega+wheels[3].omega;
    return Math.abs(mix(rear,front,frontDrive))*(radius*.5);
  }

  function step(h,state,v,beta,yawRate,lateralAccel,frontLoad,frontDrive,driveDirection,driveAccel,brakeAccel,
    brakeBias,handAccel,engineBrake,capLong,capLat,wet,aloft){
    const speed=Math.abs(v);
    const lateralSpeed=-v*Math.sin(beta),forwardSpeed=v*Math.cos(beta);
    // Footprint height samples include road crown, gutters and adjacent terrain.
    // Removing the rigid footprint plane leaves the diagonal suspension warp.
    readGround(state);
    const frontBank=patches[0].height-patches[1].height;
    const rearBank=patches[2].height-patches[3].height;
    const bank=clamp((frontBank+rearBank)*.5/trackWidth,-.38,.38);
    const warp=clamp((frontBank-rearBank)*.25,-.18,.18);
    const vertical=aloft?0:clamp(state.normalLoad,0,1.8)*mass*G;
    const transfer=mass*cg/trackWidth*(lateralAccel+G*bank);
    const travelRate=Math.min(1,h*(4+speed*6));
    const rawSteer=-state.steer;
    const steerCurve=Math.tan(rawSteer)/wheelbase;
    const desiredYaw=clamp(steerCurve*v,-capLat/Math.max(6,speed),capLat/Math.max(6,speed));
    const yawError=yawRate-desiredYaw;
    const esp=assists.esp&&driveDirection>0?ramp(.09,.27,Math.max(Math.abs(beta),.17*Math.abs(yawError)))*
      ramp(8,18,speed)*(1-ramp(1.5,3.4,handAccel)):0;
    // Braking on the left produces positive yaw; braking on the right
    // produces negative yaw. Oversteer favours the outside front tyre.
    const espBrake=esp*clamp(-1.25*yawError-1.65*beta,-2.2,2.2);
    const sameTurn=espBrake*desiredYaw>0;
    const tyreDt=h/substeps;
    const relaxation=1-Math.exp(-tyreDt*(speed+2)/(.43+.15*wet));
    const releaseBrake=splitResponse(Math.min(1,h*54),substeps);
    const restoreBrake=splitResponse(Math.min(1,h*22),substeps);
    const cutTorque=splitResponse(Math.min(1,h*43),substeps);
    const restoreTorque=splitResponse(Math.min(1,h*17),substeps);

    let loadSum=0;
    for(let i=0;i<patches.length;i++){
      const p=patches[i];
      const axle=p.front?frontLoad:1-frontLoad;
      const side=Math.sign(p.x);
      const roll=p.front?rollFront:1-rollFront;
      const old=p.rough;
      p.rough=mix(old,warp*(i===0||i===3?1:-1),travelRate);
      const uneven=clamp(p.rough*spring+(p.rough-old)*damper/h,-vertical*.21,vertical*.21);
      const load=Math.max(0,vertical*axle*.5-side*transfer*roll+uneven);
      p.load=vertical>0?Math.min(vertical,load):0;
      loadSum+=p.load;
    }

    let longForce=0,latForce=0,yawMoment=0,brakePower=0,frontReserve=0,rearReserve=0,frontLimit=0,rearLimit=0;
    let frontLock=0,rearLock=0,wheelspin=0,absActive=false,tcsActive=false,espActive=false;
    const normalized=loadSum>0?vertical/loadSum:0;
    for(let i=0;i<patches.length;i++){
      const p=patches[i];
      const wheel=p.wheel,front=p.front;
      const load=p.load*normalized;
      wheel.normalLoad=load;
      wheel.compression=load/spring;
      wheel.grounded=load>1;
      // Low-speed Ackermann geometry and actual contact velocity at each hub.
      const angle=front?Math.atan2(wheelbase*steerCurve,1-p.x*steerCurve):0;
      wheel.steerAngle=angle;
      const sin=Math.sin(angle),cos=Math.cos(angle);
      const u=forwardSpeed-yawRate*p.x,side=lateralSpeed+yawRate*p.z;
      const rolling=u*cos+side*sin,sideSlip=side*cos-u*sin;
      const slipTarget=Math.atan2(sideSlip,Math.max(1.7,Math.abs(rolling)));
      const driveShare=front?frontDrive:1-frontDrive;
      const bias=front?brakeBias:1-brakeBias;
      const neighbourLoad=patches[i^1].load*normalized;
      const split=clamp(.5+diffLock*.48*(load-neighbourLoad)/Math.max(1,load+neighbourLoad),.10,.90);
      const accelerated=mass*driveShare*split*driveAccel*(1-.52*esp);
      const engineDrag=mass*driveShare*.5*engineBrake;
      const service=mass*bias*.5*brakeAccel;
      const hand=front?0:mass*.5*handAccel;
      const selective=((p.x>0)===(espBrake>0)&&front!==sameTurn)?mass*Math.abs(espBrake)*.94:0;
      const rimMass=driveShare>.04?driveWheelMass:wheelMass;
      const rollingSign=Math.sign(rolling)||driveDirection;

      // Blend the material across the actual shoulder footprint. Wet grip
      // acts on asphalt and a smaller part of the loose-surface envelope.
      const material=p.material;
      const loose=mix(material.loose,mix(.76,1,p.grass),p.edge);
      const wetness=wet*(1-ramp(0,1,loose)*.42);
      const wetGrip=1-(.163+.057*ramp(19,49,speed))*wetness;
      const compound=tires?mix(wet===1?tires.wet:mix(tires.dry,tires.wet,wet),tires.loose,loose):1;
      const loadSensitivity=clamp(1-.145*(load/(mass*G*.25)-1),.75,1.14);
      const scale=load/G*loadSensitivity*wetGrip;
      const xPeak=capLong*scale*mix(material.longitudinal,mix(.76,.48,p.grass),p.edge)*
        (tires?mix(1,compound,.72)*tires.longitudinal:1);
      const yPeak=capLat*scale*mix(material.lateral,mix(.77,.51,p.grass),p.edge)*compound;
      wheel.longLimit=xPeak;wheel.latLimit=yPeak;
      const softness=1+.29*loose+.11*wetness;
      const slipScale=Math.max(3.8,Math.abs(rolling));
      const slipThreshold=.15*softness;
      const maxSpin=Math.max(18,Math.abs(rolling)+15,speed*1.52);
      let sumFx=0,sumFy=0,remaining=1;
      // The chassis velocity, material and suspension load belong to this
      // 120 Hz interval. Only the wheel spin, tyre deformation and aid
      // pressure evolve inside it. Average force delivers the full impulse.
      for(let substep=0;substep<substeps;substep++){
        wheel.slipAngle=mix(wheel.slipAngle,slipTarget,relaxation);
        const oldRim=wheel.omega*radius;
        const oldSlip=(oldRim-rolling)/slipScale;
        const brakeSign=Math.abs(oldRim)>.4?Math.sign(oldRim):rollingSign;
        // Rear slip stiffness is higher on the road-car profiles so a small
        // angle gives restoring yaw before the rear reaches saturation.
        const cornerDemand=wheel.slipAngle*((front?10.2:15.4)/softness);
        const latRequest=-cornerDemand/Math.sqrt(1+cornerDemand*cornerDemand);
        const room=Math.sqrt(Math.max(0,1-latRequest*latRequest));

        // Aids regulate contact pressure and torque. The independent rear
        // handbrake remains mechanical even when service ABS is enabled.
        const reserved=xPeak*Math.max(room,selective>0?.52*esp:0);
        const brakeCut=assists.abs&&speed>2.6&&service>0?
          Math.min(1,.985*reserved/service)*(1-.52*ramp(slipThreshold,slipThreshold*2.5,-oldSlip*rollingSign)):1;
        const driveCut=assists.tcs&&accelerated>0?
          Math.min(1,.99*reserved/accelerated)*(1-.52*ramp(slipThreshold,slipThreshold*3,oldSlip*driveDirection)):1;
        p.pressure=mix(p.pressure,brakeCut,brakeCut<p.pressure?releaseBrake:restoreBrake);
        p.traction=mix(p.traction,driveCut,driveCut<p.traction?cutTorque:restoreTorque);
        if(wheel.grounded){
          absActive||=assists.abs&&service>mass*.035&&brakeCut<.97;
          tcsActive||=assists.tcs&&accelerated>mass*.035&&driveCut<.97;
          espActive||=selective>mass*.024;
        }
        const free=oldRim+tyreDt*accelerated*p.traction*driveDirection/rimMass;
        // Service pad work follows the disc's rotation and actual ABS
        // pressure. A locked tyre may slide fast while its rotor is still.
        brakePower+=Math.abs(oldRim)*service*p.pressure;
        const brake=service*p.pressure+hand+engineDrag+selective;
        // Use a stop-limited brake impulse; the rotor cannot reverse independently.
        const delta=free-Math.sign(free)*Math.min(Math.abs(free),tyreDt*brake/rimMass)-rolling;
        const stiffness=reserved/(slipThreshold*slipScale);
        // Backward Euler on the elastic branch. If the patch is saturated,
        // retain a load-dependent sliding force and let the rim gain slip.
        const elastic=delta*stiffness/(1+tyreDt*stiffness/rimMass);
        const sliding=clamp(reserved*(1-(.24-.08*loose)*
          ramp(slipThreshold,slipThreshold*4.5,Math.abs(oldSlip))),0,reserved);
        let fx=clamp(elastic,-sliding,sliding);
        const used=xPeak>0?fx/xPeak:0;
        let fy=latRequest*yPeak*(1-.37*ramp(slipThreshold*1.35,slipThreshold*5,Math.abs(oldSlip)));
        // A locked wheel slides opposite footprint velocity. Residual
        // lateral force follows the same ellipse rather than a new yaw kick.
        if(brake>0&&speed>2.6&&Math.abs(oldRim)<Math.abs(rolling)*.14){
          const lateralWeight=clamp(Math.abs(sideSlip)/Math.max(.8,Math.abs(rolling)),0,1);
          fy=clamp(-Math.sign(sideSlip)*yPeak*.68*lateralWeight,-Math.abs(fy),Math.abs(fy));
        }
        remaining=Math.sqrt(Math.max(0,1-used*used));
        fy=clamp(fy,-yPeak*remaining,yPeak*remaining);
        let rim=rolling+delta-tyreDt*fx/rimMass;
        // Under a held brake at low speed, nylon bush and tyre reconnection
        // must not let a stopped wheel pull the car backwards at a timestep.
        if(!wheel.grounded){fx=fy=0;}
        if(brakeSign*rim<0&&brake>accelerated&&speed<1.7)rim=0;
        wheel.omega=clamp(rim,-maxSpin,maxSpin)/radius;
        wheel.slipRatio=wheel.grounded?(wheel.omega*radius-rolling)/slipScale:0;
        sumFx=substep===0?fx:sumFx+fx;
        sumFy=substep===0?fy:sumFy+fy;
      }
      const fx=sumFx/substeps,fy=sumFy/substeps;
      wheel.forceLong=fx;wheel.forceLat=fy;
      const left=fx*sin+fy*cos,forward=fx*cos-fy*sin;
      longForce+=forward;latForce+=left;
      yawMoment+=left*p.z-forward*p.x;
      const spinning=ramp(.16,.85,wheel.slipRatio*driveDirection);
      const lock=ramp(.18,.91,-wheel.slipRatio*rollingSign);
      const reserve=remaining*(1-.60*lock-.20*spinning);
      const limit=yPeak>0?Math.abs(fy)/yPeak:0;
      if(front){
        frontReserve+=reserve*.5;
        frontLimit+=limit*.5;
        frontLock=Math.max(frontLock,lock);
      }else{
        rearReserve+=reserve*.5;
        rearLimit+=limit*.5;
        rearLock=Math.max(rearLock,lock);
      }
      wheelspin=Math.max(wheelspin,spinning);
    }
    const velocitySine=Math.sin(beta),velocityCosine=Math.cos(beta);
    const lateralForce=latForce/mass-G*bank;
    result.longAccel=longForce/mass*velocityCosine-lateralForce*velocitySine;
    result.brakePower=brakePower/(mass*substeps);
    result.lateralAccel=longForce/mass*velocitySine+lateralForce*velocityCosine;
    result.yawAccel=yawMoment/yawInertia;
    result.frontSlip=.5*(wheels[0].slipAngle+wheels[1].slipAngle);
    result.rearSlip=.5*(wheels[2].slipAngle+wheels[3].slipAngle);
    result.frontReserve=frontReserve;result.rearReserve=rearReserve;
    result.frontLimit=frontLimit;result.rearLimit=rearLimit;
    result.frontLock=frontLock;result.rearLock=rearLock;
    result.wheelspin=wheelspin;result.absActive=absActive;
    result.tcsActive=tcsActive;result.espActive=espActive;
    result.lateralShare=clamp(frontLoad*frontReserve+(1-frontLoad)*rearReserve,.15,1);
    result.recovery=1-.28*Math.max(frontLock,rearLock,wheelspin);
    return result;
  }
  return {wheels,reset,step,unload,transmissionSpeed};
}
