// Optional world-space contact query for a swept yawed car bounding box.
// This module proposes contacts, never edits the physics state or road position.
const EPS=1e-9, ORDER=(a,b)=>a.time-b.time||b.approach-a.approach||a.index-b.index||a.edge-b.edge;
export function createBarrierContact(track,{halfWidth,halfLength,clearance=.025}={}){
 if(typeof track?.barrierSegmentsIn!=='function'||![halfWidth,halfLength,clearance].every(Number.isFinite)||
   halfWidth<=0||halfLength<=0||clearance<0)throw new TypeError('barrier contact needs a world index and positive car half-extents');
 const W=halfWidth+clearance,L=halfLength+clearance,radius=Math.hypot(W,L),bounds={},pieces=[],found=[],pool=[];
 const result={time:0,contacts:found};
 let used=0;
 const corner={nx:0,nz:0,kind:''};
 const scratch={time:0,depth:0,axisX:0,axisZ:0,axisEdge:-1,gap:0,face:null};
 function boxSupport(nx,nz,cos,sin){
  return W*Math.abs(nx*cos-nz*sin)+L*Math.abs(nx*sin+nz*cos);
 }
 function interval(p,x,z,cos,sin,dx,dz,extra){
  let enter=0,exit=1,depth=Infinity,penX=0,penZ=0,penEdge=-1,axisX=0,axisZ=0,axisEdge=-1;
  const vertices=p.vertices,edges=p.edges;
  // 4 obstacle axes + the longitudinal and lateral car axes.
  for(let k=0;k<6;k++){
   const e=edges[k],nx=e?e.nx:k===4?cos:sin,nz=e?e.nz:k===4?-sin:cos;
   let lo=Infinity,hi=-Infinity;
   for(const v of vertices){const d=v.x*nx+v.z*nz;lo=Math.min(lo,d);hi=Math.max(hi,d);}
   const d=x*nx+z*nz,r=boxSupport(nx,nz,cos,sin)+extra,step=dx*nx+dz*nz,dl=d+r-lo,dh=hi-d+r;
   if(dl<depth){depth=dl;penX=-nx;penZ=-nz;penEdge=e?-1:k;}
   if(dh<depth){depth=dh;penX=nx;penZ=nz;penEdge=k;}
   if(Math.abs(step)<EPS){if(dl< -EPS||dh< -EPS)return false;continue;}
   const t1=(lo-d-r)/step,t2=(hi-d+r)/step;
   const next=Math.min(t1,t2),end=Math.max(t1,t2);
   if(next>enter+EPS){
    enter=next;axisX=step>0?-nx:nx;axisZ=step>0?-nz:nz;axisEdge=e&&step<0?k:e?-1:k;
   }
   exit=Math.min(exit,end);
   if(enter>exit+EPS)return false;
  }
  scratch.time=enter;scratch.depth=enter<=EPS?Math.max(0,depth):0;
  scratch.axisX=enter<=EPS?penX:axisX;scratch.axisZ=enter<=EPS?penZ:axisZ;
  scratch.axisEdge=enter<=EPS?penEdge:axisEdge;
  return true;
 }
 function selectEdge(p,x,z,cos,sin,dx,dz){
  // When a terminal vertex touches a flat side of the vehicle, the vehicle
  // axis is the separating normal. The adjacent beam face can be moving
  // *away* even while that vertex enters the door. Only real ends qualify:
  // a support vertex at a chord seam must not block longitudinal traffic.
  if(scratch.axisEdge>=4&&(p.edges[1].exposed||p.edges[3].exposed)){
   let best=-Infinity,index=0;
   for(let i=0;i<4;i++){
    const v=p.vertices[i],d=v.x*scratch.axisX+v.z*scratch.axisZ;
    if(d>best){best=d;index=i;}
   }
   const cap=index===1||index===2?1:3;
   if(p.edges[cap].exposed){
    corner.nx=scratch.axisX;corner.nz=scratch.axisZ;corner.kind=p.edges[cap].kind;
    scratch.face=corner;scratch.gap=-scratch.depth;
    return cap;
   }
  }
  let edge=-1,best=-Infinity,bestGap=0;
  for(let k=0;k<p.edges.length;k++){
   const e=p.edges[k];if(!e.exposed)continue;
   const align=e.nx*scratch.axisX+e.nz*scratch.axisZ;
   if(align<.05)continue;
   const gap=(x-e.ax)*e.nx+(z-e.az)*e.nz-boxSupport(e.nx,e.nz,cos,sin);
   // Prefer the actual swept axis. Never use an internal segment end as a
   // blocking normal. For a car-axis entry into an obstacle vertex return the
   // adjacent physical edge on the incident side, not an artificial seam.
   const approach=-(dx*e.nx+dz*e.nz);
   const score=align*.80+Math.max(-.5,Math.min(.5,gap))*.65+(k===scratch.axisEdge?.16:0)+(approach>0?.03:0);
   if(score>best){best=score;bestGap=gap;edge=k;}
  }
  scratch.face=p.edges[edge];scratch.gap=bestGap;return edge;
 }
 function record(p,edge,time,depth,approach,tilt){
  const e=scratch.face,rawX=scratch.axisX,rawZ=scratch.axisZ;
  for(const q of found)if(q.id===p.id&&q.nx*e.nx+q.nz*e.nz>.985){
   // Adjacent model chords are one surface when both report the same support.
   if(time>q.time+EPS||Math.abs(time-q.time)<=EPS&&depth<=q.depth)return;
   q.nx=e.nx;q.nz=e.nz;q.rawX=rawX;q.rawZ=rawZ;q.time=time;q.depth=depth;q.approach=approach;q.kind=e.kind;q.index=p.index;q.edge=edge;q.tilt=tilt;return;
  }
  const q=pool[used]??(pool[used]={});used++;
  q.id=p.id;q.type=p.type;q.side=p.side;q.nx=e.nx;q.nz=e.nz;q.rawX=rawX;q.rawZ=rawZ;q.time=time;q.depth=depth;
  q.approach=approach;q.kind=e.kind;q.index=p.index;q.edge=edge;q.tilt=tilt;found.push(q);
 }
 function sweep(from,to){
  if(![from?.x,from?.z,from?.yaw,to?.x,to?.z,to?.yaw].every(Number.isFinite))return null;
  found.length=0;used=0;
  const dx=to.x-from.x,dz=to.z-from.z,dyaw=Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw));
  const c0=Math.cos(from.yaw),s0=Math.sin(from.yaw),c1=Math.cos(to.yaw),s1=Math.sin(to.yaw);
  const yawSlack=radius*Math.abs(dyaw);
  const rx=Math.min(radius,Math.max(boxSupport(1,0,c0,s0),boxSupport(1,0,c1,s1))+yawSlack);
  const rz=Math.min(radius,Math.max(boxSupport(0,1,c0,s0),boxSupport(0,1,c1,s1))+yawSlack);
  bounds.minX=Math.min(from.x,to.x)-rx;bounds.maxX=Math.max(from.x,to.x)+rx;
  bounds.minZ=Math.min(from.z,to.z)-rz;bounds.maxZ=Math.max(from.z,to.z)+rz;
  track.barrierSegmentsIn(bounds,pieces);
  if(!pieces.length)return null;
  // Exact continuous SAT for fixed yaw. With rotation, a midpoint support
  // bound rejects intervals without any possible contact. Bisect a candidate
  // interval until the time bracket and spatial slack are both tiny. This
  // tightens grazing contacts without sampling the whole frame at tiny steps.
  const slices=Math.min(24,Math.max(1,Math.ceil(yawSlack/.062)));
  function rotatedInterval(p,a,b,steps){
   const m=(a+b)*.5,cos=Math.cos(from.yaw+m*dyaw),sin=Math.sin(from.yaw+m*dyaw),
     h=b-a,margin=yawSlack*h*.5;
   if(!interval(p,from.x+a*dx,from.z+a*dz,cos,sin,dx*h,dz*h,margin))return -1;
   if(steps===0||(margin<=.0015&&h<=.045))return a+scratch.time*h;
   const left=rotatedInterval(p,a,m,steps-1);
   return left>=0?left:rotatedInterval(p,m,b,steps-1);
  }
  function turnGrowth(p,e,cos,sin){
   if(yawSlack<=EPS)return 0;
   if(e!==corner)return boxSupport(e.nx,e.nz,c1,s1)-boxSupport(e.nx,e.nz,c0,s0);
   // In the rotating vehicle frame the side stays flat. Project the beam
   // onto the same signed car axis at both poses. Subtract translation
   // along the contact normal because sweep accounts for it separately.
   const side=scratch.axisEdge===4,sign=Math.sign(side?e.nx*cos-e.nz*sin:e.nx*sin+e.nz*cos);
   const ax=sign*(side?c0:s0),az=sign*(side?-s0:c0),bx=sign*(side?c1:s1),bz=sign*(side?-s1:c1);
   let a=-Infinity,b=-Infinity;
   for(const v of p.vertices){
    a=Math.max(a,(v.x-from.x)*ax+(v.z-from.z)*az);
    b=Math.max(b,(v.x-to.x)*bx+(v.z-to.z)*bz);
   }
   return b-a+dx*e.nx+dz*e.nz;
  }
  let earliest=Infinity;
  for(const p of pieces){
   if(interval(p,from.x,from.z,c0,s0,0,0,0)){
    const edge=selectEdge(p,from.x,from.z,c0,s0,dx,dz);
    if(edge>=0){
     const e=scratch.face,growth=turnGrowth(p,e,c0,s0);
     const approach=growth-dx*e.nx-dz*e.nz,depth=Math.max(0,-scratch.gap);
     // An already-touching car that drives away is not re-captured by the
     // same strip next tick. Keep a genuine penetration only while advancing
     // toward it or while nearly stationary (for bounded depenetration).
     // A cap and the flat car side touch on a car axis, so its padding is
     // exactly clearance. A stationary side inside just this margin must
     // still be free to slide or rotate away from the tip.
     const embedded=e===corner?depth>clearance+EPS&&approach>=-EPS:depth>.012&&approach>=-.006;
     if(approach>EPS||embedded){
      record(p,edge,0,depth,approach,growth);earliest=0;
     }
    }
    continue;
   }
   for(let j=0;j<slices;j++){
    const t=j/slices;if(t>earliest+.07)break;
    const time=yawSlack<=EPS?(interval(p,from.x,from.z,c0,s0,dx,dz,0)?scratch.time:-1):rotatedInterval(p,t,(j+1)/slices,9);
    if(time<0)continue;
    const cos=Math.cos(from.yaw+time*dyaw),sin=Math.sin(from.yaw+time*dyaw),edge=selectEdge(p,from.x+dx*time,from.z+dz*time,cos,sin,dx,dz);
    if(edge<0)continue;
    const e=scratch.face,growth=turnGrowth(p,e,cos,sin),approach=growth-dx*e.nx-dz*e.nz;
    // For a fixed-yaw box entering a real terminal vertex on a car axis, the
    // two long faces may both be separating while the vertex still blocks.
    if(approach<=EPS&&yawSlack<=EPS&&-(dx*scratch.axisX+dz*scratch.axisZ)<=EPS)continue;
    record(p,edge,time,0,approach,growth);earliest=Math.min(earliest,time);break;
   }
  }
  if(!found.length)return null;
  found.sort(ORDER);
  result.time=found[0].time;
  let n=found.length;
  while(n>1&&found[n-1].time>result.time+.07)n--;
  found.length=n;
  return result;
 }
 // At a real end-cap both road-lateral and longitudinal separation matter.
 // Sweep to the first time of impact,
 // then spend the unused time sliding along its tangent. A side mirror/body
 // corner cannot yaw through a cap even if the centre has no normal velocity.
 // Contact manifolds are tiny; bound iterations and depenetration per tick.
 const planes=[],planePool=[],start={x:0,z:0,yaw:0},end={x:0,z:0,yaw:0};
 const resolved={x:0,z:0,yaw:0,planes};
 function slide(from,to){
  let x=from.x,z=from.z,dx=to.x-x,dz=to.z-z,a=from.yaw;
  const da=Math.atan2(Math.sin(to.yaw-a),Math.cos(to.yaw-a));
  planes.length=0;
  function addPlanes(h,rotation){
   const f=h.time;
   for(const n of h.contacts){
    if(n.time>f+.001)break;
    // At an exposed endpoint the true separating axis can be the vehicle's
    // long side against the end vertex, not either incident barrier face.
    // Internal segment borders must NEVER become longitudinal walls.
    const feature=n.kind==='start'||n.kind==='end';
    const useAxis=feature&&!rotation&&n.rawX*n.nx+n.rawZ*n.nz<.999&&dx*n.rawX+dz*n.rawZ<-.000001;
    const nx=useAxis?n.rawX:n.nx,nz=useAxis?n.rawZ:n.nz;
    let seen=false;for(const k of planes)if(k.nx*nx+k.nz*nz>.9996){seen=true;break;}
    if(!seen){const k=planePool[planes.length]??(planePool[planes.length]={});k.nx=nx;k.nz=nz;k.type=n.type;k.kind=n.kind;planes.push(k);}
    if(!rotation){
     const sep=Math.min(.006,Math.max(0,n.depth)+.00020);
     x+=sep*nx;z+=sep*nz;
    }
   }
  }
  // Do translation exactly with fixed box axes, then rotate at that point.
  // In particular, an over-conservative angular bracket must not swallow the
  // distance already available *along* a face or lie to the speedometer.
  for(let step=0;step<4;step++){
   start.x=x;start.z=z;start.yaw=a;end.x=x+dx;end.z=z+dz;end.yaw=a;
   const h=sweep(start,end);
   if(!h){x=end.x;z=end.z;break;}
   const f=h.time;x+=dx*f;z+=dz*f;dx*=1-f;dz*=1-f;
   addPlanes(h,false);
   for(let k=0;k<2;k++)for(const n of planes){
    const d=dx*n.nx+dz*n.nz;if(d<0){dx-=d*n.nx;dz-=d*n.nz;}
   }
   if(Math.abs(dx)+Math.abs(dz)<.000001)break;
  }
  if(Math.abs(da)>1e-8){
   start.x=end.x=x;start.z=end.z=z;start.yaw=a;end.yaw=a+da;
   const h=sweep(start,end);
   if(h){a+=da*h.time;addPlanes(h,true);}else a+=da;
  }
  if(!planes.length)return null;
  resolved.x=x;resolved.z=z;resolved.yaw=a;return resolved;
 }
 // Combined tiny translation/rotation check for the separate bumper
 // torque response. Translating first can fall straight back onto the same
 // vertex and lock rotation; evaluating a safe final orientation is sufficient
 // for this bounded (< .025 rad) nudge with the already-padded hull.
 const pivotResult={x:0,z:0,yaw:0};
 function pivot(to,normal){
  const a=to.yaw,c=Math.cos(a),s=Math.sin(a),tiny=.0005;
  for(let n=0;n<=3;n++){
   const sep=n*.0055,x=to.x+normal.nx*sep,z=to.z+normal.nz*sep;
   const rx=boxSupport(1,0,c,s),rz=boxSupport(0,1,c,s);
   bounds.minX=x-rx;bounds.maxX=x+rx;bounds.minZ=z-rz;bounds.maxZ=z+rz;track.barrierSegmentsIn(bounds,pieces);
   let clear=true;for(const p of pieces){
    if(interval(p,x,z,c,s,0,0,0)&&scratch.depth>tiny){clear=false;break;}
   }
   if(clear){pivotResult.x=x;pivotResult.z=z;pivotResult.yaw=a;return pivotResult;}
  }
  return null;
 }
 // Static support test used as a postcondition on calculated road-normal
 // corrections and traffic pushes. Test the physical hull (not the larger
 // padded sweep hull). Reuse broadphase buffers; no per-mesh raycasts.
 function intersectsBody(x,z,yaw,tolerance=.001) {
  if(![x,z,yaw,tolerance].every(Number.isFinite)||tolerance<0)return false;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const rx=boxSupport(1,0,c,s),rz=boxSupport(0,1,c,s);
  bounds.minX=x-rx;bounds.maxX=x+rx;bounds.minZ=z-rz;bounds.maxZ=z+rz;
  track.barrierSegmentsIn(bounds,pieces);
  for(const p of pieces) {
    // The support of a box enlarged by clearance varies between clearance
    // and sqrt(2)*clearance depending on axis, so subtract it per axis.
    let separate=false;
    for(let k=0;k<6;k++) {
      const e=p.edges[k],nx=e?e.nx:k===4?c:s,nz=e?e.nz:k===4?-s:c;
      const reach=halfWidth*Math.abs(nx*c-nz*s)+halfLength*Math.abs(nx*s+nz*c);
      const d=x*nx+z*nz;let lo=Infinity,hi=-Infinity;
      for(const v of p.vertices){const q=v.x*nx+v.z*nz;lo=Math.min(lo,q);hi=Math.max(hi,q);}
      if(d+reach-lo<=tolerance || hi-d+reach<=tolerance){separate=true;break;}
    }
    if(!separate)return true;
  }
  return false;
 }
 return {sweep,slide,pivot,intersectsBody};
}
