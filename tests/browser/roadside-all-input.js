// Observe the actual scene and feed production gamepad input. No test changes
// the player pose, physics, course data, collider state or obstacle matrices.
async () => {
  const T = await import('three');
  const {VEHICLE_DYNAMICS} = await import('/src/driving/physics.mjs');
  const {createBarrierContact} = await import('/src/driving/barrier-contact.mjs');
  const {track, props, scene} = window.roadsideAudit;
  const spec = VEHICLE_DYNAMICS[__coastState().carModel];
  const rail = createBarrierContact(track,{halfWidth:spec.half,halfLength:spec.span});
  const minimum = key => Math.min(...track.points.map(p=>p[key]))-30;
  const maximum = key => Math.max(...track.points.map(p=>p[key]))+30;
  const bounds = {minX:minimum('x'),maxX:maximum('x'),minZ:minimum('z'),maxZ:maximum('z')};
  const clamp = (n,low,high) => Math.max(low,Math.min(high,n));
  const angle = n => Math.atan2(Math.sin(n),Math.cos(n));
  const smooth = n => {const t=clamp(n,0,1);return t*t*(3-2*t);};
  const state = () => __coastState();
  const faceAt = (s, side) => track.barrierFaces(s).find(face=>face.side===side);
  const isProtected = (s, side, offset) => [-1.5,0,1.5].some(ds=>{
    const face=faceAt(s+ds,side);
    return face&&face.inner<Math.abs(offset)-.08;
  });
  const turning = s => Math.abs(angle(track.sample(s+12).yaw-track.sample(s-12).yaw));
  const resting = track.postContactsIn(bounds).map(p=>{
    const {s,lateral}=track.project(p.x,p.z),side=Math.sign(lateral);
    return {id:p.id,kind:p.kind,x:p.x,z:p.z,radius:p.radius,shaftRadius:p.shaftRadius??p.radius,
      s,lateral,side,covered:isProtected(s,side,lateral),curvature:turning(s)};
  });
  const inventory = {};
  for(const p of resting)inventory[p.kind]=(inventory[p.kind]??0)+1;

  function choices(type) {
    const options=resting.filter(p=>p.s>75&&p.s<track.length-85&&(
      type==='post' ? p.kind!=='sign'&&!p.covered : type==='sign' ? p.kind==='sign'&&!p.covered :
      p.kind==='sign'&&p.covered&&[-28,-16,-8,0,8].every(ds=>faceAt(p.s+ds,p.side)?.type==='rail')
    ));
    const weight = p => p.s+420*p.curvature+(type==='post'&&p.kind==='cone'?40:0);
    return options.sort((a,b)=>weight(a)-weight(b));
  }

  const matrix = new T.Matrix4();
  function watch(p) {
    if(p.kind==='sign') {
      const mesh=scene.getObjectByName('Direction plaques and curve chevrons');
      const index=Number(p.id.split(':')[1]),positions=mesh.geometry.attributes.position.array;
      return ()=>Array.from(positions.slice(index*12,(index+1)*12));
    }
    const marker=props.markers.find(m=>m.id===p.id);
    if(marker){
      const kind=marker.kind, index=props.markers.filter(m=>m.kind===kind).indexOf(marker);
      const batch=props.root.getObjectByName(kind==='cone'?'Reflective traffic cones':'Breakaway roadside delineators');
      return ()=>{batch.getMatrixAt(index,matrix);return matrix.toArray();};
    }
    const label=p.kind==='stake'?'Snow stakes / bamboo':'Pale impact delineators';
    let best=.18, closest=null;
    scene.traverse(mesh=>{
      if(!mesh.isInstancedMesh||mesh.name!==label)return;
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);
        const world=new T.Vector3().setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
        const error=Math.hypot(world.x-p.x,world.z-p.z);
        if(error<best){best=error;closest=[mesh,i];}
      }
    });
    if(!closest)throw Error('No rendered instance for '+p.id);
    const [mesh,index]=closest;
    return ()=>{mesh.getMatrixAt(index,matrix);return matrix.toArray();};
  }

  function clearance(p) {
    const marker=props.markers.find(m=>m.id===p.id);
    if(!marker)return null;
    const kind=marker.kind,index=props.markers.filter(m=>m.kind===kind).indexOf(marker);
    const mesh=props.root.getObjectByName(kind==='cone'?'Reflective traffic cones':'Breakaway roadside delineators');
    mesh.getMatrixAt(index,matrix);
    const positions=mesh.geometry.attributes.position;
    const point=new T.Vector3();
    let low=Infinity;
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i).applyMatrix4(matrix);
      const {s,lateral}=track.project(point.x,point.z);
      low=Math.min(low,point.y-track.surfaceY(s,lateral));
    }
    return low;
  }

  const axes=[0,0,0,0],buttons=Array.from({length:17},()=>({value:0,pressed:false}));
  const pad={id:'Roadside regression pad',index:0,connected:true,mapping:'standard',axes,buttons};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad,null,null,null]});
  function centeredSpeed(s) {
    let limit=27;
    for(let d=0;d<72;d+=8){
      const a=track.sample(s+d+4),b=track.sample(s+d-4);
      const curve=Math.abs(angle(a.yaw-b.yaw))/8;
      limit=Math.min(limit,Math.sqrt(5.25/Math.max(.0001,curve)+7.8*d));
    }
    return limit;
  }
  function control(target, test, margin) {
    const q=state(),[x,,z]=q.position,u=q.speed/3.6;
    const look=5+.40*u,aimS=q.s+look;
    const edge=Math.abs(target.lateral);
    const contact=edge-spec.half-target.shaftRadius;
    const railTest=test==='rail', signTest=test==='sign';
    const desired=railTest ? 8.15 : signTest ? contact+.28+margin :
      test==='clear' ? contact-.32+margin : contact+.12+margin;
    const ramp=smooth((aimS-target.s+68)/48);
    const signGroup=target.id.slice(0,target.id.lastIndexOf(':')+1);
    const folded=signTest&&events?.some(event=>event.id.startsWith(signGroup));
    const returnToCentre=folded?1-smooth((q.s-target.s+3)/8):1-smooth((aimS-target.s-6)/40);
    let offset=desired*ramp*returnToCentre;
    const wall=faceAt(aimS,target.side);
    if(wall&&!railTest) offset=Math.min(offset,Math.max(0,wall.inner-spec.half-.29));
    const aim=track.sample(aimS);
    const a=aim.x+Math.cos(aim.yaw)*offset*target.side,b=aim.z-Math.sin(aim.yaw)*offset*target.side;
    const theta=angle(Math.atan2(a-x,b-z)-q.yaw);
    const curve=2*Math.sin(theta)/Math.max(4,Math.hypot(a-x,b-z));
    const maxLock=.045+spec.lock/(1+(Math.abs(u)/10.3)**1.42);
    const need=clamp(-Math.atan(spec.wheelbase*curve)/maxLock,-1,1);
    const near=(railTest?48:signTest?34:51)/3.6;
    const goal=Math.min(centeredSpeed(q.s),near+Math.max(0,target.s-q.s-60)*.13);
    const error=goal-u;
    axes[0]=Math.abs(need)<.002?0:Math.sign(need)*(.13+.87*Math.abs(need));
    buttons[7].value=clamp(.16+error*.37,0,1);
    buttons[6].value=clamp(-.33*(error+.28),0,.86);
    return q;
  }

  function reset() {
    window.driveInput=null;axes[0]=0;buttons[6].value=buttons[7].value=0;
    const click=id=>document.getElementById(id).click();
    if(state().mode==='drive')click('pauseBtn');
    if(state().mode==='paused')click('pauseMenuBtn');
    if(state().mode!=='menu')throw Error('Cannot return to the start grid from '+state().mode);
    click('startBtn');
  }
  const rawHit=track.hitPost;
  let events=null;
  track.hitPost=(id,impact)=>{
    const accepted=rawHit(id,impact);
    if(accepted&&events)events.push({id,...impact});
    return accepted;
  };

  const capture=()=>document.querySelector('#world').toDataURL('image/png').split(',')[1];
  const gl=document.querySelector('#world').getContext('webgl2');
  function beamAt(target) {
    const p=track.sample(target.s),face=faceAt(target.s,target.side);
    const mesh=scene.getObjectByName('W-beam / formed galvanized roadside barriers');
    if(!face||!mesh)return null;
    const ray=new T.Raycaster(),hits=[];
    const normal=new T.Vector3(target.side*Math.cos(p.yaw),0,-target.side*Math.sin(p.yaw));
    for(const y of [.39,.44,.48,.53,.60]){
      ray.set(new T.Vector3(p.x,p.y+y,p.z),normal);
      const hit=ray.intersectObject(mesh)[0];
      if(hit)hits.push(hit.distance);
    }
    return hits.length?{inner:face.inner,visible:Math.min(...hits),delta:Math.min(...hits)-face.inner}:null;
  }
  function replay({target,test,margin=0,stills=false}) {
    const observer=watch(target),before=observer(),samples=[],railHits=[],pictures={};
    const group=target.kind==='sign'?target.id.slice(0,target.id.lastIndexOf(':')):target.id;
    const siblings=resting.filter(p=>target.kind==='sign'?p.id.startsWith(group+':'):p.id===group).map(p=>p.id);
    const isTarget=id=>siblings.includes(id);
    const registered=()=>track.postContactsIn(bounds).filter(p=>isTarget(p.id)).map(p=>p.id).sort();
    const startRegistration=registered();
    const beam=test==='rail'?beamAt(target):null;
    let first=null,peakRail=0,penetration=0,minGap=Infinity,farthest=0,startTime=0;
    reset();events=[];
    window.driveInput=()=>control(target,test,margin);
    for(let i=0;i<120*180;i++){
      const prior=state(),hasTarget=events.some(event=>isTarget(event.id));
      window.roadsideSkip=true;
      let photo=null;
      if(stills){
        if(!pictures.before&&prior.s>=target.s-11)photo='before';
        else if(!pictures.after&&(hasTarget||test==='rail'&&peakRail>0||test==='clear'&&prior.s>=target.s+5)&&prior.s>target.s+4)photo='after';
      }
      if(photo)window.roadsideSkip=false;
      advance(1,1000/120);
      const q=state();
      if(photo)pictures[photo]=capture();
      const [x,,z]=q.position;
      farthest=Math.max(farthest,q.s);
      if(q.impactType==='rail'){
        peakRail=Math.max(peakRail,q.impact);
        if(q.impact>prior.impact+.015)railHits.push({s:q.s,pulse:q.impact});
      }
      if(Math.abs(q.s-target.s)<13){
        const r=track.project(x,z), yaw=angle(q.yaw-r.yaw),
          dx=target.x-x,dz=target.z-z,c=Math.cos(q.yaw),s=Math.sin(q.yaw);
        const gap=Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-spec.half),Math.max(0,Math.abs(dx*s+dz*c)-spec.span))-target.shaftRadius;
        minGap=Math.min(minGap,gap);
        if(rail.intersectsBody(x,z,q.yaw,.007))penetration++;
        if(i%15===0)samples.push({s:q.s,lateral:r.lateral,speed:q.speed,angle:Math.abs(yaw)*180/Math.PI,gap});
        if(hasTarget&&!first){const p=events.find(event=>isTarget(event.id));
          first={id:p.id,impulse:p.impulse,angle:Math.abs(yaw)*180/Math.PI,velocity:q.speed,before:prior.speed,time:q.time};}
      }
      if(q.s>target.s+24){startTime=q.time;break;}
      if(q.mode!=='drive')break;
    }
    const result={test,target,beam,first,events,penetratingTicks:penetration,peakRail,railHits,minGap,farthest,then:registered(),
      startedWith:startRegistration,visualDelta:Math.max(...observer().map((n,i)=>Math.abs(n-before[i]))),
      restClearance:clearance(target),samples,
      complete:startTime>0,glError:gl.getError(),stills:pictures};
    events=null;
    reset();
    result.resetPresent=registered();
    result.resetDifference=Math.max(...observer().map((n,i)=>Math.abs(n-before[i])));
    return result;
  }

  scene.updateMatrixWorld(true);
  window.roadsideReplay=replay;
  return {inventory,targets:{post:choices('post').slice(0,5),sign:choices('sign').slice(0,10),rail:choices('rail').slice(0,5)}};
}
