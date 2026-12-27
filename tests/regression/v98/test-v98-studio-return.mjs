import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {connectStudio} from '../../../src/app/garage-bridge.mjs';
import {createStudioCamera} from '../../../src/presentation/studio-camera.mjs';
import {createStudioFloorReflection} from '../../../assets/lighting/studio/floor-reflection.mjs';
import {buildStudioHall,STUDIO_FLOOR_SIZE} from '../../../assets/lighting/studio/hall.mjs';

const origin='https://race.example',href=origin+'/game/garage.html?car=930';
const messages=[];
const parent={location:{origin},postMessage:(...args)=>messages.push(args)};
const host={parent,location:{origin,href},frameElement:{id:'gtStudio'}};
assert.equal(connectStudio({...host,parent:null}),undefined);
const standalone={...host};standalone.parent=standalone;
assert.equal(connectStudio(standalone),undefined);
assert.equal(connectStudio({...host,frameElement:{id:'preview'}}),undefined);
assert.equal(connectStudio({...host,frameElement:null}),undefined);
assert.equal(connectStudio({...host,parent:{location:{origin:'https://other.example'}}}),undefined);
assert.equal(connectStudio({...host,parent:{get location(){throw Error('Cross-origin');}}}),undefined);

const ids=['garage-home','garage-back','garage-drive'];
const elements=Object.fromEntries(ids.map(id=>[id,Object.assign(new EventTarget(),{
 href:'./?car=930',
 click(){return this.dispatchEvent(new Event('click',{cancelable:true}));}
})]));
elements.workshop={hidden:true};
host.document=Object.assign(new EventTarget(),{getElementById:id=>elements[id]});
const ready=connectStudio(host);
assert.equal(messages.length,0);
ready();ready();
assert.deepEqual(messages.shift(),[{type:'coast:studio-ready'},origin]);
const target='./?car=chiron&circuit=akina&weather=dynamic&forecast=7&time=day&layout=grand&manual=1';
const drive=[{type:'coast:drive',href:new URL(target,href).href},origin];
for(const id of ids){
 const link=elements[id];link.href=target;
 assert.equal(link.click(),false,'the iframe must not navigate on '+id);
 assert.deepEqual(messages.shift(),drive);
}
const escape=()=>host.document.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'}));
elements.workshop.hidden=false;
assert.ok(escape(),'the workshop owns its cancel action');
elements.workshop.hidden=true;
assert.equal(escape(),false);
assert.deepEqual(messages.shift(),drive);
elements['garage-home'].href='https://other.example/';
assert.equal(elements['garage-home'].click(),true);
assert.equal(messages.length,0);

// A front-to-rear cut should travel around one side of the vehicle, without
// flashing through an end-on view. Check the actual lens at intermediate poses.
globalThis.matchMedia=()=>({matches:false});
globalThis.getComputedStyle=()=>({getPropertyValue:()=>''});
const camera=new T.PerspectiveCamera(34,1440/626,.1,140);
camera.position.set(8,1,7);
const orbit={target:new T.Vector3(0,.6,0),update(){}};
const lens=createStudioCamera(T,camera,orbit,{stage:{},canvas:{clientWidth:1440,clientHeight:626},
 subject:()=>({root:new T.Group()}),invalidate(){}});
lens.move('front',false,true);
assert.ok(camera.position.z>0);
lens.move('rear',false);
for(let elapsed=0;elapsed<=900;elapsed+=12){
 lens.advance(performance.now()+elapsed);
 assert.ok(camera.position.x>4,'camera crossed the end of the car');
}
assert.ok(camera.position.z<0);
camera.lookAt(orbit.target);camera.updateMatrixWorld();

// A shifted lens crops the reflected frame on the wrong side if the optical
// centre is not mirrored. Floor points must line up at both focal offsets.
const renderer={extensions:{has:()=>true},getRenderTarget(){return null;},setRenderTarget(){}};
const reflection=createStudioFloorReflection(T,renderer);
for(const shift of [-.24,.18]){
 camera.setViewOffset(1440,626,1440*shift,626*.1,1440,626);
 reflection.compile(camera,mirror=>{
  for(const x of [-1.5,0,1.5])for(const z of [-2,0,2]){
   const p=new T.Vector3(x,0,z),image=p.clone().project(camera),echo=p.project(mirror);
   assert.ok(Math.abs(image.x+echo.x)<1e-6&&Math.abs(image.y-echo.y)<1e-6);
  }
 });
}
reflection.dispose();
const shell=buildStudioHall(T,new T.Scene(),new T.Scene());
const walls=new T.Box3().setFromObject(shell);
for(const [i,axis] of ['x','z'].entries()){
 assert.ok(Math.max(Math.abs(walls.min[axis]),Math.abs(walls.max[axis]))<=STUDIO_FLOOR_SIZE[i]/2,
  'a world-aligned slab must reach the corners of the rotated hall');
}
console.log('Studio return bridge, rear camera, mirrored off-axis projection and hall footprint verified.');
