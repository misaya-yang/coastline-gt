import assert from 'node:assert/strict';
import {renderProfile} from '../../../src/render/targets.mjs';
import {releaseWorld,onWorldExit} from '../../../src/render/lifetime.mjs';
import {readSelection,selectionHref} from '../../../src/app/selection.mjs';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import {createShowroomCache} from '../../../assets/lighting/garage-cache.mjs';

const params='?car=f40&circuit=alpine&layout=grand&quality=high&lighting=ultra&resolution=2160p';
const req=readSelection(GAME_CATALOG,params);
assert.equal(selectionHref(GAME_CATALOG,req,'garage'),'./garage.html'+params);
const cap=(limit,msaa)=>({capabilities:{maxTextureSize:8192,maxCubemapSize:2048},getContext:()=>({
 MAX_RENDERBUFFER_SIZE:1,MAX_VIEWPORT_DIMS:2,getParameter:k=>k===1?limit:[limit,limit],
 getExtension:id=>id==='EXT_color_buffer_float',getInternalformatParameter:()=>msaa
})});
const full=cap(8192,[4,2,1]);
for(const coarse of [true,false]){
 const p=renderProfile(full,req,coarse);
 assert.equal(p.ultra,true);assert.deepEqual(p.fixed,[3840,2160]);
 for(const quality of ['eco','low']){
  const q=renderProfile(full,{...req,quality},coarse);
  assert.equal(q.ultra,false);assert.equal(q.fixed,null);assert.ok(q.limited);
 }
}
assert.equal(renderProfile(cap(2048,[4]),req).fixed,null);
assert.equal(renderProfile(cap(4096,[2]),req).ultra,false);
assert.equal(renderProfile(cap(4096,[2]),req).limited,true);
assert.equal(renderProfile(full,{...req,quality:undefined},true).compact,true);
const nativeRequest={...req,resolution:'native',lighting:undefined};
const constrained=cap(2560,[4,2]);
const phoneNative=renderProfile(constrained,nativeRequest,true,()=>[1688,780]);
assert.equal(phoneNative.native,true,'a smaller physical viewport can use native on a GPU below UHD');
assert.deepEqual(phoneNative.maxRaster,[2560,2560]);
assert.equal(phoneNative.limited,false);
const desktopBeyondLimit=renderProfile(constrained,nativeRequest,false,()=>[3024,1964]);
assert.equal(desktopBeyondLimit.native,false);
assert.equal(desktopBeyondLimit.limited,true,'a native-only fallback still appears in the current display status');
const autoNativeTouch=renderProfile(full,{...nativeRequest,quality:undefined},true,()=>[1688,780]);
assert.equal(autoNativeTouch.native,false);
assert.equal(autoNativeTouch.limited,true,'mobile automatic quality preserves the pending native preference');
const events={},counter={world:0,reload:0};
const host={location:{reload:()=>++counter.reload},addEventListener:(k,fn)=>events[k]=fn};
let inRace=true;
onWorldExit(host,()=>inRace,()=>++counter.world);
events.pagehide({persisted:true});events.pageshow({persisted:true});
assert.deepEqual(counter,{world:0,reload:0});
inRace=false;
events.pagehide({persisted:true});events.pagehide({persisted:false});events.pageshow({persisted:true});
assert.deepEqual(counter,{world:1,reload:1});

let n=0;
const texture={isTexture:true,dispose(){n++;}},geometry={dispose(){n++;}},mat={map:texture,uniforms:{water:{value:texture}},dispose(){n++;}};
const scene={background:texture,traverse(fn){for(let i=0;i<3;i++)fn({material:[mat,mat],geometry});},clear(){n++;}};
releaseWorld(scene,{dispose(){n++;}});assert.equal(n,5);
const cache=createShowroomCache();
let release,late=0;
const load=cache.get('f40',()=>new Promise(resolve=>{release=resolve;}),()=>late++,()=>true);
await Promise.resolve();cache.dispose();release({});
await assert.rejects(load,/closed/);assert.equal(late,1);assert.equal(cache.retained,0);
console.log('Capability-based render profiles, GPU disposal, back-forward restoration and late showroom arrivals PASS');
