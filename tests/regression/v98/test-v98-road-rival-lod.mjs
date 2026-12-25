import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createRivalCars} from '../../../src/vehicles/rival-cars.mjs';
import {loadRival,mountRival,rosterFor} from '../../../assets/rivals/loader.mjs';
import * as finish from '../../../assets/rivals/finish.mjs';

const scene=new T.Scene();
const grid=[{id:'mira'},{id:'eli'},{id:'nina'}];
const expected=rosterFor('ginestre','930');
const view=createRivalCars(T,scene,grid);
const poses=grid.map((driver,i)=>({...driver,state:{x:i*2.5,y:0,z:0,yaw:0,speed:0,steer:0,brake:0}}));
assert.deepEqual(view.diagnostics().map(v=>v.source),['distance','distance','distance']);
assert.ok(await view.setRaceCourse('ginestre','930',{fidelity:false}));
view.setVisible(true);view.update(poses,0,new T.Vector3(0,2,-3));
assert.deepEqual(view.diagnostics().map(v=>v.source),expected);
assert.ok(view.diagnostics().every(v=>!v.fidelity));
assert.ok(await view.setRaceCourse('ginestre','930',{fidelity:true}));
view.update(poses,0,new T.Vector3(0,2,-3));
assert.deepEqual(view.diagnostics().map(v=>v.source),expected);
assert.ok(view.diagnostics().every(v=>v.fidelity));
view.update(poses,1/60,new T.Vector3(0,2,-81));
assert.ok(view.diagnostics().every(v=>v.source==='distance'&&!v.fidelity));
view.update(poses,1/60,new T.Vector3(0,2,-68));
assert.ok(view.diagnostics().every(v=>v.source==='distance'));
view.update(poses,1/60,new T.Vector3(0,2,-58));
assert.deepEqual(view.diagnostics().map(v=>v.source),expected);
view.cancelPending();
assert.ok(view.diagnostics().every(v=>v.source==='distance'));

assert.equal(rosterFor('ginestre','f40').includes('f40'),false);
const modes=[false,true];
// Indexed face counts of the pre-refinement roster, including the contact draw.
const limits={f40:11015,gtr:15031,gt3:10636,'930':13232,chiron:8795,r8:10894,amggt:18188,svj:17786};
for(const [id,limit] of Object.entries(limits)){
 const cached=await loadRival(T,id);
 for(const fidelity of modes){
  const kit=mountRival(T,cached,{finish:fidelity?finish:null,night:true});
  assert.equal(kit.wheels.length,4);
  kit.origin.updateMatrixWorld(true);
  let n=0,p=0;
  kit.origin.traverse(mesh=>{
   if(mesh.isMesh){n++;p+=mesh.geometry.index.count/3;}
  });
  assert.equal(n,8,id+' retains its geometry draw budget excluding the common shadow');
  assert.ok(p+2<=limit,id+' retains its previous triangle budget');
  kit.update(0,0,.49,.23,0);
  assert.ok(kit.wheels.filter(w=>w.front).every(w=>w.pivot.rotation.y===.23));
  const running=kit.brake.emissiveIntensity;
  kit.update(0,0,.58,.21,1);
  assert.equal(kit.brake.emissiveIntensity,2.28);
  assert.ok(running<kit.brake.emissiveIntensity);
  if(id==='f40'){
   const ray=new T.Raycaster(undefined,new T.Vector3(0,0,1),.0,.53);
   for(const [x,y] of [[-.57,.201],[-.45,.208],[.57,.219],[.74,.235]]){
    ray.ray.origin.set(x,y,-2.22);
    assert.ok(ray.intersectObject(kit.body)[0],id+' valance does not reveal road lettering');
   }
  }
  kit.dispose();
 }
}
console.log('PASS all eight road opponent models preserve LOD budgets and axle behavior, clean F40 valance, high/low rendering and distance hysteresis.');
