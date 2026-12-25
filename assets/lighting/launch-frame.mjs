// Off-axis scans can be visible on the first camera switch, long before the
// start grid's forward view would upload them. Only register those specific
// maps. Keep references per course so context restoration replays the upload.
const entryTextures=new WeakMap(),entryMaterials=new WeakMap();
function remember(registry,track,resource){
 let wanted=registry.get(track);
 if(!wanted){wanted=new Set();registry.set(track,wanted);}
 if(wanted.has(resource))return;
 wanted.add(resource);
 const release=()=>{wanted.delete(resource);resource.removeEventListener('dispose',release);};
 resource.addEventListener('dispose',release);
}
export function registerEntryTextures(track,textures){
 for(const texture of textures)if(texture?.isTexture)remember(entryTextures,track,texture);
}
export function registerEntryMaterials(track,materials){
 for(const material of materials)if(material?.isMaterial)remember(entryMaterials,track,material);
}

// In the bundled Three renderer compileAsync waits for linking. Uniform and
// attribute introspection still waits until the first visible draw. Resolve
// only the off-axis programs reported on the starting straight. Double-sided
// transparent paint uses two programs. An unsupported renderer can draw lazily.
export function prepareEntryPrograms(renderer,track){
 const materials=entryMaterials.get(track);
 if(!materials||!renderer.properties?.get)return;
 const seen=new Set();
 for(const material of materials){
  const programs=renderer.properties.get(material)?.programs;
  if(!(programs instanceof Map))continue;
  for(const program of programs.values()){
   if(seen.has(program)||program?.isReady?.()===false)continue;
   seen.add(program);
   program?.getUniforms?.();
  }
 }
}
export function uploadEntryTextures(renderer,track){
 const wanted=entryTextures.get(track);
 if(!wanted||!renderer.initTexture)return;
 for(const texture of wanted)renderer.initTexture(texture);
}

// Hold the poster until the final material set has actually drawn. Rendering a
// series of interim material permutations synchronously can monopolise the GL
// thread and starve the very idle tasks that finish the scene.
export function createLaunchFrame({assets,prepare,compile,paint,nextPaint,commit,onError}){
 let generation=0,lost=false;
 async function warm(){
  const own=++generation,live=()=>!lost&&own===generation;
  try{
   await assets;if(!live())return;
   prepare();if(!live())return;
   await compile();if(!live())return;
   await nextPaint();if(!live())return;
   paint();if(!live())return;
   // A requestAnimationFrame scheduled by a frame runs on the next refresh;
   // the driver can present the already drawn scene before enabling controls.
   await nextPaint();if(!live())return;commit();
  }catch(e){if(live())onError(e);}
 }
 return {warm,lose(){lost=true;generation++;},restore(){lost=false;return warm();}};
}

// After the actual ready state has committed, park menus at 4 Hz and pause/finish at 3 Hz. The active race
// still runs every RAF. Charge the accumulated real delta at the next tick.
export function wantsSceneTick(mode,now,previous,force=false){
 if(force||!previous||mode==='drive')return true;
 return now-previous>=(mode==='menu'?240:320);
}
