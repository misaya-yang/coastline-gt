import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createPostContact} from '../../../src/driving/post-contact.mjs';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createPractice} from '../../../src/race/practice.mjs';
import {createSkillProps} from '../../../src/render/skill-props.mjs';

const HZ=120,dt=1/HZ,model='gt3',body=VEHICLE_DYNAMICS[model];
const marker=(x,z)=>({id:'test-post',x,z,minY:0,maxY:.857,radius:.119,shaftMinY:.067,shaftRadius:.077});
function plaza(post,hasRail=false){
  const events=[];
  const track={
    length:1e6,width:6.2,hasRail:()=>hasRail,
    sample:s=>({x:0,y:0,z:s,yaw:0}),
    project:(x,z)=>({x:0,y:0,z,s:z,lateral:x,yaw:0}),
    postContactsIn(box,out){
      out.length=0;
      if(post&&post.x+post.radius>=box.minX&&post.x-post.radius<=box.maxX&&post.z+post.radius>=box.minZ&&post.z-post.radius<=box.maxZ)out.push(post);
      return out;
    },
    hitPost(id,event){events.push([id,event]);}
  };
  return {track,events};
}

for(const {name,goal,post,hit} of [
  {name:'low-speed head-on',goal:4,post:marker(0,30),hit:true},
  {name:'high-speed head-on',goal:35,post:marker(0,135),hit:true},
  {name:'high-speed graze',goal:32,post:marker(body.half+.047,126),hit:true},
  {name:'millimetre shaft miss',goal:32,post:marker(body.half+.079,126),hit:false}
]){
  const {track,events}=plaza(post);
  const actual=createVehicle(track,{model,roadsidePosts:true});
  const control=createVehicle(track,{model});
  let reached=false,impact=0,loss=0;
  for(let i=0;i<25*HZ;i++){
    const q=actual.state;
    const input={throttle:Math.min(1,Math.max(0,(goal-q.speed)*.51+.16))};
    control.update(dt,input);
    actual.update(dt,input);
    if(!q.postHits){
      assert.equal(q.speed,control.state.speed,name+' cannot cause an early speed shunt');
      assert.equal(q.z,control.state.z,name+' cannot clip translation');
    }
    impact=Math.max(impact,q.impact);
    if(q.postHits&&!loss)loss=control.state.speed-q.speed;
    if(q.z>post.z+8){reached=true;break;}
  }
  assert(reached,name+' crosses the object station');
  if(hit){
    assert.equal(events.length,1,name+' releases each object once');
    const [,event]=events[0];
    assert(event.impulse>0&&event.impulse<390);
    assert(event.speed>(goal===4?3:21));
    assert(loss>=0&&loss<.43,name+' leaves a small physical pulse without a rigid wall');
    assert(impact>0&&impact<.13);
  }else{
    assert.equal(events.length,0);
    assert.equal(actual.state.postHits,0);
    assert.equal(impact,0);
  }
}

// A standing thin post is not a three-dimensional metre-wide sheet.
// Use genuine horizontal or vertical sweeps without changing the vehicle state.
const pos=(x,y,z,yaw=0)=>({x,y,z,yaw});
const live=plaza(marker(0,0));
const contact=createPostContact(live.track,{halfWidth:body.half,halfLength:body.span,mass:body.kg});
assert.equal(contact.apply(pos(0,.96,-4),pos(0,.96,4),0,40,dt),null,'A car above the object has no contact');
assert.equal(contact.apply(pos(0,0,-body.span-.027),pos(0,0,-4),0,-32,dt),null,'Leaving a shallow overlap must be inert');
const cross=contact.apply(pos(-3,0,0),pos(3,0,0),105,0,dt);
assert(cross&&cross.count===1&&cross.vx>104.60,'Long lateral travel cannot tunnel or hit an invisible wall');
assert(contact.apply(pos(-3,0,0),pos(3,0,0),105,0,dt)===null,'Already yielded objects do not impart additional force');

// Even a yielded object with a pulse below the hard-rail threshold counts
// as contact in practice. Clean repeats should still be saved after reset.
{
 const {track}=plaza(marker(0,30));
 track.practiceSections=[{id:'cone',start:8,apex:36,end:65}];
 const saved=new Map();
 const course=createPractice(track,{key:'practice',storage:{setItem:(k,v)=>saved.set(k,v)}});
 const car=createVehicle(track,{model,roadsidePosts:true});
 for(const contact of [true,false]){
  car.reset(course.start);course.reset();
  if(!contact)track.postContactsIn=(_,out)=>{out.length=0;};
  for(let i=0;i<12*HZ&&!course.state.done;i++)course.update(dt,car.update(dt,{throttle:.7}));
  assert.equal(car.state.postHits,Number(contact));
  assert.equal(course.state.impact,contact);
  assert.equal(course.state.result.status,contact?'unranked':'baseline');
  if(contact)assert.equal(course.state.result.reason,'contact');
  assert.equal(saved.size,Number(!contact));
 }
}

const forestScene=new T.Scene();
const cityForest=createTrack(T,forestScene,{circuitId:'forest',quickArt:true});
const props=createSkillProps(T,null,cityForest);
const bollard=props.markers.find(m=>m.kind==='bollard');
const p=cityForest.sample(bollard.s),side=Math.sign(bollard.lateral),fx=Math.cos(p.yaw)*side,fz=-Math.sin(p.yaw)*side;
const x=bollard.x+fx,z=bollard.z+fz;
const rails=cityForest.barrierSegmentsIn({minX:x-2,maxX:x+2,minZ:z-2,maxZ:z+2});
assert(rails.some(r=>r.type==='rail'),'The real forest W-beam remains separately registered');
assert(!rails.some(r=>r.type==='bollard'||r.type==='post'));
const face=cityForest.barrierFaces(bollard.s).find(f=>f.side===side);
const beam=forestScene.getObjectByName('W-beam / formed galvanized roadside barriers');
forestScene.updateMatrixWorld(true);
const visualRay=new T.Raycaster(new T.Vector3(p.x,p.y+.479,p.z),new T.Vector3(fx,0,fz),5.6,10);
const visibleFace=visualRay.intersectObject(beam)[0]?.distance;
assert(Number.isFinite(visibleFace)&&visibleFace-face.inner>=0&&visibleFace-face.inner<.04,
  'The real W-beam contact face is within 4 cm of its visible steel crest');
const residents=cityForest.postContactsIn({minX:bollard.x-.05,maxX:bollard.x+.05,minZ:bollard.z-.05,maxZ:bollard.z+.05});
assert(residents.some(p=>p.id===bollard.id&&p.shaftRadius<.09),'The rendered thin forest marker registers its narrow shaft');
props.dispose();

// A fallen cone and a fallen bollard must both rest on the shoulder. Their
// separate meshes and the verge crossfall determine which vertices support them.
for(const kind of ['cone','bollard']){
 const surfaceY=(s,lateral)=>s*.09-lateral*.08;
 const track={length:240,width:6.2,sample:s=>({x:0,y:surfaceY(s,0),z:s,yaw:0}),surfaceY,
  project:(x,z)=>({s:z,lateral:x}),barrierFaces:()=>[]};
 const props=createSkillProps(T,null,track,{placements:[{s:65,side:1,kind}]});
 const [marker]=props.markers;
 const batch=props.root.children[0],matrix=new T.Matrix4(),point=new T.Vector3();
 assert.equal(track.hitPost(marker.id,{dirX:.37,dirZ:Math.sqrt(1-.37**2),speed:12}),true);
 const pose={x:0,y:surfaceY(65,0),z:65,yaw:0,speed:12,postHits:1};
 for(let i=0;i<HZ;i++)props.update(pose,dt);
 assert.equal(props.hitCount,1);assert.equal(props.flyingCount,0);
 batch.getMatrixAt(0,matrix);
 const vertices=batch.geometry.attributes.position;
 let clearance=Infinity;
 for(let i=0;i<vertices.count;i++){
  point.fromBufferAttribute(vertices,i).applyMatrix4(matrix);
  clearance=Math.min(clearance,point.y-surfaceY(point.z,point.x));
 }
 assert.ok(clearance>=.005&&clearance<=.011,`${kind} must sit on the crossfall, clearance=${clearance}`);
 props.dispose();
}
console.log('Roadside posts: low- and high-speed front/side contacts, clear pass, height, leaving overlap and separate forest beams');
