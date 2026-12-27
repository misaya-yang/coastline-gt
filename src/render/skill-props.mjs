// Coastline GT • shoulder skill furniture and heat events. All geometries are
// authored here. Shared by the player contact grid and the skill animation.
import {postRegistry} from '../world/roadside-posts.mjs';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),PI=Math.PI;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const profiles={
 ginestre:[14,.011,2],alpine:[12,.036,3],desert:[15,.021,1],city:[16,.038,0],forest:[13,.016,4],akina:[17,.027,6],bayin:[11,.032,7]
};
function worldAt(track,s,sideOffset){
 const p=track.sample(s),x=p.x+Math.cos(p.yaw)*sideOffset,z=p.z-Math.sin(p.yaw)*sideOffset;
 return {x,y:track.surfaceY(s,sideOffset),z,yaw:p.yaw};
}
function edgeLimit(track,s,side){
 let limit=track.width+1.2;
 for(const offset of [-.55,0,.55,3.8])
  for(const f of track.barrierFaces?.(s+offset)??[])
   if(f.side===side&&Number.isFinite(f.inner))limit=Math.min(limit,f.inner-.45);
 return limit;
}
function arranged(track,options){
 const [normal,phase,seed]=profiles[track.circuitId]??profiles.ginestre;
 const count=clamp(Math.floor(options.count??normal),0,128),anchors=[];
 const requested=options.placements??Array.from({length:count},(_,i)=>({
  s:(.047+phase+(.859/count)*(i+.18*Math.sin(i*2.31+seed)))*track.length,
  side:(i*7+Math.floor(i/3)+seed)%4<2?-1:1,kind:(i+seed)%3===1?'bollard':'cone'}));
 for(const [i,a] of requested.entries()){
  const s=a.s,side=a.side<0?-1:1,kind=a.kind==='bollard'?'bollard':'cone';
  if(!Number.isFinite(s)||s<10||s>track.length-10)continue;
  if(!options.placements&&track.checkpoints?.some(v=>Math.abs(v-s)<9))continue;
  if(track.inJunction?.(s,side))continue;
  const limit=edgeLimit(track,s,side);
  if(limit<track.width+.24)continue;
  const lateral=side*Math.min(limit,track.width+(kind==='cone'?.40:.64)+.05*(i%3));
  const pos=worldAt(track,s,lateral);
  anchors.push(Object.freeze({id:`${track.circuitId||'route'}:${i}`,kind,s,side,lateral,limit,
   radius:kind==='cone'?.20:.12,...pos}));
 }
 return Object.freeze(anchors);
}
// A radial reflective band is part of the topology, not a transparent decal.
// Flat rubber feet and rounded cone/bollard rings share a single material/draw.
function geometry(T,kind){
 const pos=[],col=[],normal=[],palette=new Map();
 function paint(hex){if(!palette.has(hex))palette.set(hex,new T.Color(hex).toArray());return palette.get(hex);}
 function tri(a,b,c,t){
  let ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,il=1/(Math.hypot(nx,ny,nz)||1);
  pos.push(...a,...b,...c);col.push(...t,...t,...t);for(let i=0;i<3;i++)normal.push(nx*il,ny*il,nz*il);
 }
 function ring(n,y,r,base=false){
  const ua=[];for(let i=0;i<n;i++){
   const a=i*2*PI/n,cs=Math.cos(a),sn=Math.sin(a);
   // Regularly tessellated bevel-square rubber foot with clipped corners.
   const k=base?Math.min(1.29,1/Math.max(Math.abs(cs),Math.abs(sn))):1;
   ua.push([r*k*cs,y,r*k*sn]);
  }return ua;
 }
 function loft(rows,n,sq=false){
  let last;for(const [y,r,c] of rows){const next=ring(n,y,r,sq),t=paint(c);
   if(last)for(let j=0;j<n;j++){const k=(j+1)%n;tri(last[j],next[j],last[k],t);tri(last[k],next[j],next[k],t);}last=next;}
  const ctr=[0,rows.at(-1)[0],0],t=paint(rows.at(-1)[2]);for(let j=0;j<n;j++)tri(last[j],ctr,last[(j+1)%n],t);
 }
 if(kind==='cone'){
  loft([[0,.187,'#222729'],[.016,.198,'#25282b'],[.049,.195,'#34393b'],[.059,.178,'#373b3b']],16,true);
  loft([[.050,.151,'#ea5514'],[.067,.158,'#e34b13'],[.100,.143,'#fa5c13'],[.268,.111,'#ed4e12'],
   [.361,.092,'#edead9'],[.442,.078,'#ef5819'],[.505,.066,'#deded2'],[.641,.040,'#f25e1a'],[.655,.032,'#dc4d1a'],[.655,.023,'#6e402d']],20);
 }else{
  loft([[0,.111,'#202b2a'],[.018,.119,'#292d2a'],[.045,.110,'#353a3a'],[.054,.094,'#313536']],16,true);
  loft([[.050,.085,'#353a3a'],[.083,.077,'#3b3d3c'],[.123,.072,'#e3dfd0'],[.514,.067,'#e9e2cf'],
   [.568,.066,'#1b262a'],[.655,.066,'#dc4e21'],[.702,.066,'#282c2b'],[.804,.065,'#e5dfca'],[.841,.057,'#f4ead2'],[.852,.035,'#d9d6ca']],16);
 }
 const g=new T.BufferGeometry();
 for(const [name,a] of [['position',pos],['color',col],['normal',normal]])g.setAttribute(name,new T.Float32BufferAttribute(a,3));
 g.computeBoundingSphere();return g;
}
const dist2=(x,z,a,b,c,d)=>{let dx=c-a,dz=d-b,f=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);return(x-a-dx*f)**2+(z-b-dz*f)**2};
function segBox(ax,az,bx,bz,hw,hl){
 let low=0,high=1;
 for(const [n,d,e] of [[ax,bx-ax,hw],[az,bz-az,hl]]){
  if(Math.abs(d)<1e-9){if(Math.abs(n)>e)return false;continue;}
  let a=(-e-n)/d,b=(e-n)/d;if(a>b){let x=a;a=b;b=x;}
  low=Math.max(low,a);high=Math.min(high,b);if(low>high)return false;
 }return true;
}
// Exact segment vs rounded rectangle for a constant local yaw. Brief angular
// subdivisions resolve genuine corner sweeps when turning between updates.
function touches(m,p,q,hw,hl){
 if(dist2(m.x,m.z,p.x,p.z,q.x,q.z)>(Math.hypot(hw,hl)+m.radius+.04)**2)return false;
 const dyaw=wrap(q.yaw-p.yaw),n=clamp(Math.ceil(Math.abs(dyaw)/.052),1,64);
 for(let i=0;i<n;i++){
  const a=i/n,b=(i+1)/n,u=(a+b)*.5,cs=Math.cos(p.yaw+dyaw*u),sn=Math.sin(p.yaw+dyaw*u);
  const footY=Number.isFinite(p.y)&&Number.isFinite(q.y)?p.y+(q.y-p.y)*u:null;
  if(footY!==null&&Math.abs(footY-m.y)>1.20)continue;
  if((p.airborne||q.airborne)&&Math.max(p.clearance+(q.clearance-p.clearance)*u,
    footY===null?0:footY-m.y)>(m.kind==='cone'?.55:.70))continue;
  const dx=q.x-p.x,dz=q.z-p.z,x=m.x-(p.x+dx*a),z=m.z-(p.z+dz*a);
  const ax=x*cs-z*sn,az=x*sn+z*cs,bx=ax-(dx*cs-dz*sn)*(b-a),bz=az-(dx*sn+dz*cs)*(b-a),r=m.radius;
  if(segBox(ax,az,bx,bz,hw+r,hl)||segBox(ax,az,bx,bz,hw,hl+r))return true;
  for(const sx of [-hw,hw])for(const sz of [-hl,hl])if(dist2(sx,sz,ax,az,bx,bz)<=r*r)return true;
 }return false;
}
const pose=s=>s&&Number.isFinite(s.x)&&Number.isFinite(s.z)&&Number.isFinite(s.yaw)?{x:s.x,z:s.z,y:s.y,yaw:s.yaw,airborne:!!s.airborne,clearance:Number.isFinite(s.groundClearance)?s.groundClearance:0}:null;
export function createSkillProps(T,scene,track,options={}){
 const markers=arranged(track,options),group=new T.Group(),mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.70,metalness:.04}),scratch=new T.Object3D();
 group.name='Skill | breakaway shoulder furniture';scene?.add(group);
 const by={},states=[],slot={cone:0,bollard:0};
 for(const kind of ['cone','bollard']){
  const num=markers.filter(m=>m.kind===kind).length;if(!num)continue;
  const batch=new T.InstancedMesh(geometry(T,kind),mat,num);batch.instanceMatrix.setUsage(T.DynamicDrawUsage);batch.frustumCulled=false;batch.receiveShadow=true;
  batch.name=kind==='cone'?'Reflective traffic cones':'Breakaway roadside delineators';group.add(batch);by[kind]=batch;
 }
 for(const m of markers)states.push({index:slot[m.kind]++,hit:false,active:false,t:0,end:null,spin:0});
 const posts=postRegistry(track),released=new Set();
 const unregister=markers.map((m,i)=>posts.add({
  id:m.id,kind:m.kind,x:m.x,z:m.z,minY:m.y+.008,maxY:m.y+(m.kind==='cone'?.663:.860),
  radius:m.kind==='cone'?.198:.119,shaftRadius:m.kind==='cone'?.151:.077,shaftMinY:m.y+.067,
  hitBy(event){states[i].contact=event;released.add(i);}
 }));
 function orient(m,roll,tilt){scratch.rotation.set(0,m.yaw,0);scratch.rotateZ(roll);scratch.rotateX(tilt);}
 const write=(m,d,pos=m,roll=0,tilt=0)=>{
  scratch.position.set(pos.x,pos.y+.008,pos.z);orient(m,roll,tilt);
  scratch.updateMatrix();by[m.kind].setMatrixAt(d.index,scratch.matrix);by[m.kind].instanceMatrix.needsUpdate=true;
 };
 function restingLift(m,d,s,lateral){
  // Find the supporting part of the tilted foot or shell against the local
  // shoulder plane. Solve once at release, including on transverse slopes.
  orient(m,d.roll,d.spin);scratch.updateMatrix();
  const {yaw}=track.sample(s),c=Math.cos(yaw),sn=Math.sin(yaw),r=.24;
  const longitudinal=(track.surfaceY(s+r,lateral)-track.surfaceY(s-r,lateral))/(2*r);
  const across=(track.surfaceY(s,lateral+r)-track.surfaceY(s,lateral-r))/(2*r);
  const gx=longitudinal*sn+across*c,gz=longitudinal*c-across*sn,e=scratch.matrix.elements;
  const x=gx*e[0]+gz*e[2]-e[1],y=gx*e[4]+gz*e[6]-e[5],z=gx*e[8]+gz*e[10]-e[9];
  const vertices=by[m.kind].geometry.attributes.position.array;
  let lift=0;
  for(let i=0;i<vertices.length;i+=3)lift=Math.max(lift,x*vertices[i]+y*vertices[i+1]+z*vertices[i+2]);
  return lift;
 }
 let last=null,hits=0,disposed=false;
 function reset(state){released.clear();posts.reset();last=pose(state);hits=0;markers.forEach((m,i)=>{Object.assign(states[i],{contact:null,hit:false,active:false,t:0,end:null,spin:0});write(m,states[i]);});}
 function update(state,dt,onHit){
  if(disposed||!Number.isFinite(dt)||dt<=0)return 0;
  posts.tick(dt);
  // Live contacts are emitted by the swept vehicle solver. Only airborne
  // posts need a pose or instance upload between releases.
  const live=Number.isFinite(state?.postHits);
  if(live&&!released.size)return 0;
  const curr=live?null:pose(state),prev=last;last=curr;let nHits=0;const speed=Math.abs(state?.speed??0);
  const d=prev&&curr?Math.hypot(prev.x-curr.x,prev.z-curr.z):0;
  const canHit=prev&&curr&&d>.007&&speed>2.2&&d<=Math.min(32,4.5+speed*dt*2.25);
  const hw=options.footprint?.width/2||state?.halfWidth||.99,hl=options.footprint?.length/2||state?.halfLength||2.16;
  for(const i of live?released:markers.keys()){
   const m=markers[i],a=states[i];
   // Replay-only callers can supply poses without a vehicle solver.
   // In a live race only the swept contact event can release an instance.
   if(!a.hit&&(a.contact||(!Number.isFinite(state.postHits)&&canHit&&touches(m,prev,curr,hw,hl)))){
    const contact=a.contact;a.contact=null;
    a.hit=a.active=true;a.t=0;hits++;nHits++;
    const direction=contact?contact.dirX*Math.sin(m.yaw)+contact.dirZ*Math.cos(m.yaw):Math.cos(curr.yaw-m.yaw)*Math.sign(state.speed);
    const launch=contact?.speed??speed,heading=direction||1,run=clamp(launch*.095,.13,3.15);
    const s2=m.s+Math.sign(heading)*run,edge=Math.min(edgeLimit(track,s2,m.side),m.limit);
   let landingS=s2,landingLateral=m.side*Math.min(edge,Math.abs(m.lateral)+.16);
   a.end=worldAt(track,landingS,landingLateral);
    // Arc length on the road center can be much shorter than the same sweep
    // at its outside shoulder. Bound the actual world-space throw, not chainage.
    const throwDistance=Math.hypot(a.end.x-m.x,a.end.z-m.z);
    if(throwDistance>3.22){const k=3.22/throwDistance;a.end.x=m.x+(a.end.x-m.x)*k;a.end.z=m.z+(a.end.z-m.z)*k;
     const landing=track.project(a.end.x,a.end.z);landingS=landing.s;landingLateral=landing.lateral;
     a.end.y=track.surfaceY(landingS,landingLateral);}
    a.flight=clamp(.53+.0045*launch,.55,.87);a.arc=clamp(.055+.018*launch,.075,1.25);
    a.sweep=contact?launch:0;
    a.spin=contact?1.49*direction:m.side*(i%2?1:-1)*1.38;
    a.roll=contact?-1.49*(contact.dirX*Math.cos(m.yaw)-contact.dirZ*Math.sin(m.yaw)):m.side*.65;
   a.lift=restingLift(m,a,landingS,landingLateral);
    // A rival can knock a marker over, but must not earn the player points.
    if(typeof onHit==='function'&&(!live||state.lastPostHit===contact))
     onHit({type:'destruction',kind:m.kind,id:m.id,points:m.kind==='cone'?100:150,x:m.x,y:m.y,z:m.z});
   }
   if(a.active){
    a.t=Math.min(a.flight,a.t+Math.min(dt,.12));const u=a.t/a.flight,e=1-(1-u)**2;
    const w={x:m.x+(a.end.x-m.x)*e,z:m.z+(a.end.z-m.z)*e,
     y:m.y+(a.end.y-m.y)*e+4*a.arc*u*(1-u)+a.lift*e};
    const tip=Math.min(1,Math.max(e,Math.atan2(a.sweep*a.t,.165)/1.49));
    write(m,a,w,a.roll*tip,a.spin*tip);if(u>=1){a.active=false;released.delete(i);}
   }
  }return nHits;
 }
 reset();return {root:group,markers,update,reset,relocate(state){last=pose(state);},get hitCount(){return hits},get flyingCount(){return states.filter(a=>a.active).length},
  dispose(){if(disposed)return;disposed=true;unregister.forEach(fn=>fn());group.removeFromParent();for(const b of Object.values(by)){b.dispose();b.geometry.dispose();}mat.dispose();}};
}

// Motorsports art-only visual response: wheel-mounted rotor overlay, and a
// single short shift flame at the geometry-derived emitter (never a boost jet).
export function createCarHeatFX(T,car,{shortBursts=false}={}){
 const pivots=[],emitter=[],rings=[],flames=[];car?.root?.traverse(o=>{
  if(o.name.endsWith('steering pivot'))pivots.push(o);
  if(o.isMesh&&o.geometry?.getAttribute('gasRing'))emitter.push(o);
 });
 const ringGeo=new T.RingGeometry(.48,.66,28,1);ringGeo.rotateY(PI/2);
 const fronts=new T.MeshBasicMaterial({color:0xf33a0a,side:T.DoubleSide,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
 const rears=fronts.clone();fronts.forceSinglePass=rears.forceSinglePass=true;
 for(const p of pivots){
  const front=p.name.startsWith('front'),ring=new T.Mesh(ringGeo,front?fronts:rears),radius=car.footprint?.axles?.[front?0:1]?.r??p.position.y;
  ring.name='Visual | rotor heat annulus';ring.scale.setScalar(radius);ring.position.x=Math.sign(p.position.x)*.065;
  ring.renderOrder=3;ring.visible=false;p.add(ring);rings.push({ring,front});
 }
 // A hot pressure pulse thins as it entrains ambient air. The near-side
 // shell blends at grazing incidence so there is no luminous cone outline.
 const fireMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
  blending:T.AdditiveBlending,uniforms:{amp:{value:0},elapsed:{value:0}},
  vertexShader:`
   uniform float amp,elapsed;
   varying vec2 jetUV;
   varying vec3 jetNormal,jetView;
   void main(){
    vec3 p=position;
    float phase=6.2831853*uv.x;
    float down=uv.y;
    p.xy*=1.+.105*sin(3.*phase+18.*down+elapsed*76.)*down;
    p.y+=.006*down*down;
    vec4 eye=modelViewMatrix*vec4(p,1.);
    jetNormal=normalize(normalMatrix*normal);
    jetView=-eye.xyz;
    jetUV=uv;
    gl_Position=projectionMatrix*eye;
   }`,
  fragmentShader:`
   uniform float amp,elapsed;
   varying vec2 jetUV;
   varying vec3 jetNormal,jetView;
   void main(){
    float down=jetUV.y,angle=jetUV.x*6.2831853;
    float facing=abs(dot(normalize(jetNormal),normalize(jetView)));
    float envelope=smoothstep(.015,.18,down)*(1.-smoothstep(.27,.98,down));
    float grain=.71+.21*cos(angle*3.+down*15.-elapsed*87.)+
                         .08*sin(angle*7.-down*13.+elapsed*121.);
    float core=exp(-9.*down*down);
    vec3 glow=mix(vec3(.72,.22,.044),vec3(.24,.39,.88),core);
    float opacity=amp*envelope*grain*smoothstep(.01,.59,facing)*(.24+.18*core);
    if(opacity<.002)discard;
    gl_FragColor=vec4(glow,opacity);
    #include <colorspace_fragment>
   }`});
 fireMat.forceSinglePass=true;
 // Rounded discharge profile. Keep the plated emitter behind the outlet
 // lip and soften the tip over a length, so an upshift is a brief flash.
 const fireGeo=new T.LatheGeometry([
   new T.Vector2(.043,0),new T.Vector2(.065,.11),new T.Vector2(.067,.23),
   new T.Vector2(.062,.36),new T.Vector2(.050,.52),new T.Vector2(.035,.70),
   new T.Vector2(.017,.88),new T.Vector2(0,1)
  ],18);
 fireGeo.rotateX(-PI/2);
 const restrained=car.model==='chiron'||car.model==='amggt';
 for(const src of emitter){
  const p=src.geometry.getAttribute('position'),ports=src.userData.exhaustPorts??[[p.getX(0),p.getY(0),p.getZ(0),.041,.041]];
  for(const [x,y,z,rx,ry] of ports){
   const fire=new T.Mesh(fireGeo,fireMat);fire.name='Visual | momentary shift afterfire';
   fire.position.set(x,y,z+.006);fire.scale.set(rx/.065,ry/.065,.1);fire.renderOrder=8;fire.visible=false;src.parent.add(fire);flames.push(fire);
  }
 }
 let heat=0,amplitude=0,time=0,remaining=0,cooldown=0,oldShift=false,lastThrottle=0,initial=true,pulses=0,dead=false;
 function reset(){heat=amplitude=time=remaining=cooldown=pulses=0;oldShift=false;lastThrottle=0;initial=true;
  fronts.opacity=rears.opacity=fireMat.uniforms.amp.value=0;for(const {ring} of rings)ring.visible=false;for(const f of flames)f.visible=false;}
 function update(s,dt){
  if(dead||!s||!Number.isFinite(dt)||dt<=0)return;dt=Math.min(dt,.14);time+=dt;
  const speed=Math.abs(s.speed||0),brake=clamp(s.brake??s.braking??0,0,1),throttle=s.throttle||0;
  // Heat comes from brake work (speed * pedal), not a stationary brake lamp.
  const load=clamp((brake-.22)/.78,0,1)*clamp((speed-4)/36,0,1.6);
  heat=Number.isFinite(s.brakeHeat)?s.brakeHeat:clamp(heat+dt*(load*.46-heat*(.070+.0011*speed)),0,1.25);
  // Normalised visual heat. Brake work accumulates below visible red heat
  // and dissipates between bends. A single stop should leave the fixed
  // caliper visible in daylight without turning every spoke opening red.
  fronts.opacity=.27*clamp((heat-.69)/.56,0,1)**2;
  rears.opacity=.13*clamp((heat-.81)/.44,0,1)**2;
  fronts.color.setRGB(1,.038+.22*Math.max(0,heat-.5),.009);rears.color.setRGB(.90,.026+.12*Math.max(0,heat-.55),.006);
  for(const {ring,front} of rings)ring.visible=(front?fronts:rears).opacity>.012;
  const shift=!!s.shifting,loaded=(s.rpm||0)>(s.redline||7600)*.64;
  cooldown=Math.max(0,cooldown-dt);remaining=Math.max(0,remaining-dt);
  if(!initial&&!s.boostActive&&cooldown<=0&&speed>9&&loaded&&((shift&&!oldShift&&s.shiftDirection>0)||(lastThrottle>.78&&throttle<.18))){
   remaining=.115;cooldown=.55;pulses++;
  }
  if(s.boostActive)remaining=0;amplitude=remaining/.115;
  fireMat.uniforms.amp.value=amplitude*(restrained?.43:.78);
  fireMat.uniforms.elapsed.value=time%16;
  for(const f of flames){
   f.visible=amplitude>.018;
   f.scale.z=shortBursts?.035+.080*amplitude:restrained?.027+.044*amplitude:.034+.103*amplitude;
  }
  oldShift=shift;lastThrottle=throttle;initial=false;
 }
 reset();return {update,reset,get stats(){return {heat,pulses,amplitude,rings:rings.length,ports:flames.length,hotRings:rings.filter(r=>r.ring.visible).length}},
  dispose(){if(dead)return;dead=true;for(const {ring} of rings)ring.removeFromParent();for(const f of flames)f.removeFromParent();ringGeo.dispose();fireGeo.dispose();fronts.dispose();rears.dispose();fireMat.dispose();}};
}
