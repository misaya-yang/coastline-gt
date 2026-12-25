// Inject with page.evaluate. The game still reads production Gamepad input and
// runs its own solver. Only the test pad's buttons and stick are generated here.
async (options=105)=>{
  const {goalKmh,feedback}=typeof options==='number'?{goalKmh:options}:options;
  let priorYaw=null,priorTime=0;
  const [T,{createTrack},{VEHICLE_DYNAMICS}]=await Promise.all([
    import('three'),import('/src/world/track.mjs'),import('/src/driving/physics.mjs')
  ]);
  const initial=window.__coastState();
  const track=createTrack(T,null,{circuitId:initial.circuitId,layout:initial.layout});
  const car=VEHICLE_DYNAMICS[initial.requestedCarModel??initial.carModel]??VEHICLE_DYNAMICS.svj;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const angle=d=>Math.atan2(Math.sin(d),Math.cos(d));
  const axes=[0,0,0,0],buttons=Array.from({length:17},()=>({value:0,pressed:false}));
  const pad={id:'Coastline GT browser driving fixture',index:0,connected:true,mapping:'standard',axes,buttons};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad,null,null,null]});

  function safeSpeed(station,lateralLimit){
    let speed=goalKmh/3.6;
    for(let ahead=0;ahead<=85;ahead+=5){
      const s=station+ahead;
      const turn=Math.abs(angle(track.sample(s+4).yaw-track.sample(s-4).yaw))/8;
      const curveSpeed=Math.sqrt(lateralLimit/Math.max(.0001,turn));
      // Braking distance before the tightest point in the preview.
      speed=Math.min(speed,Math.sqrt(curveSpeed*curveSpeed+2*4.2*Math.max(0,ahead-7)));
    }
    return speed;
  }

  window.driveInput=()=>{
    const state=window.__coastState();
    const kmh=state.speed,u=kmh/3.6;
    const [x,,z]=state.position;
    const lookAhead=6+.43*u;
    const aim=track.sample(state.s+lookAhead);
    const headingError=angle(Math.atan2(aim.x-x,aim.z-z)-state.yaw);
    let curvature=2*Math.sin(headingError)/Math.max(4,Math.hypot(aim.x-x,aim.z-z));
    if(feedback==='yaw'||feedback==='slip'){
      // The test driver can observe yaw continuing to build during lift-off.
      // Use the same pad as a player, including its dead zone and travel.
      const elapsed=state.time-priorTime;
      const yawRate=priorYaw!==null&&elapsed>.001?angle(state.yaw-priorYaw)/elapsed:0;
      priorYaw=state.yaw;priorTime=state.time;
      curvature+=clamp((Math.max(u,5)*curvature-yawRate)*.015,-.035,.035);
      if(feedback==='slip')curvature+=clamp(-state.driftAngle*.14,-.030,.030);
    }
    const lock=.045+car.lock/(1+(u/10.3)**1.42);
    const steer=clamp(-Math.atan(car.wheelbase*curvature)/lock,-1,1);
    const lateralLimit=(state.roadSurface==='gravel'||state.roadSurface==='packedGravel'?4.4:5.8)*(state.weather==='rain'?.79:1);
    const target=safeSpeed(state.s,lateralLimit);
    const error=target-u;
    let gas=state.mode==='drive'?clamp(.11+error*.24,0,1):0;
    if(feedback==='slip')gas*=1-.85*clamp((Math.abs(state.driftAngle)-.065)/.15,0,1);
    const brake=state.mode==='drive'?clamp((-error-.20)*.30,0,.95):0;
    // Invert the game's stick dead zone to make the fixture's requested
    // steering value and the live input() returned value agree.
    axes[0]=Math.abs(steer)<.002?0:Math.sign(steer)*(.13+.87*Math.abs(steer));
    buttons[6].value=brake;buttons[6].pressed=brake>.5;
    buttons[7].value=gas;buttons[7].pressed=gas>.5;
    return [steer,gas,brake];
  };
}
