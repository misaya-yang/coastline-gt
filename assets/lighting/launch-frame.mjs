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

// compileAsync waits for link completion. Three defers uniform and attribute
// discovery until the first draw, at which point the driver's synchronous
// status query can drain an entire frame. Resolve already linked programs
// in one pass before any draws, including the next bend's currently hidden
// materials. No programs are created here, no shader diagnostics suppressed.
export function prepareEntryPrograms(renderer,track){
 const seen=new Set();
 function inspect(program){
  if(!program||seen.has(program)||program.isReady?.()===false)return;
  seen.add(program);
  program.getUniforms?.();
 }
 for(const program of renderer.info?.programs??[])inspect(program);
 // A renderer may expose per-material variants only. Preserve the explicit
 // entry registry for transparent paint and for restored WebGL contexts.
 const materials=entryMaterials.get(track);
 if(!materials||!renderer.properties?.get)return;
 for(const material of materials){
  const programs=renderer.properties.get(material)?.programs;
  if(programs instanceof Map)for(const program of programs.values())inspect(program);
 }
}
export function uploadEntryTextures(renderer,track){
 const wanted=entryTextures.get(track);
 if(!wanted||!renderer.initTexture)return;
 for(const texture of wanted)renderer.initTexture(texture);
}

// compileAsync links shaders, but a driver may defer the render pipeline
// until its first draw for a vertex layout, framebuffer and sample count.
// Entire districts, forest stands and the upper pass are hidden on the grid.
// Submit one degenerate triangle per format through the grid, reflection and shadow
// passes without touching the course buffers or rendering another scene.
export function paintEntryFrame(T,renderer,scene,track,paint){
 // High and low approaches share a course but expose different rock,
 // retaining-wall and pavement formats as the camera clears the ridge.
 const hiddenBatches=track.routeChoices||track.circuitId==='city'||track.circuitId==='forest'||
  (track.circuitId==='akina'&&track.layout==='grand');
 if(!hiddenBatches||!renderer.shadowMap?.enabled||!renderer.properties?.has)return paint();
 const stage=new T.Group(),formats=new Map(),pipelines=new Map();
 function collect(object){
  const {material:m,geometry:g}=object;
  if(!object.isMesh||!object.layers.isEnabled(0)||object.isSkinnedMesh||object.isBatchedMesh||
   !m?.isMeshStandardMaterial||m.transparent||m.isMeshPhysicalMaterial||!g?.attributes.position||
   g.isInstancedBufferGeometry||g.morphAttributes.position||!renderer.properties.has(m))return;
  const program=renderer.properties.get(m).currentProgram;
  if(!program)return;
  const attrs=Object.entries(g.attributes);
  if(attrs.some(([,a])=>a.isInterleavedBufferAttribute||!a.array))return;
  const format=attrs.map(([n,a])=>n+':'+a.array.constructor.name+'/'+a.itemSize+'/'+Number(a.normalized)+
   '/'+Number(!!a.isInstancedBufferAttribute)).join(',')+'|'+(g.index?.array.constructor.name??'');
  const key=program.id+'|'+format+'|'+(object.isInstancedMesh?(object.instanceColor?'tint':'instanced'):'solid');
  let proxy=pipelines.get(key);
  if(!proxy){
   let tiny=formats.get(format);
   if(!tiny){
    tiny=new T.BufferGeometry();
    for(const [n,a] of attrs){
     const A=a.isInstancedBufferAttribute?T.InstancedBufferAttribute:T.BufferAttribute;
     const attr=new A(new a.array.constructor(a.itemSize*3),a.itemSize,a.normalized);
     attr.gpuType=a.gpuType;
     tiny.setAttribute(n,attr);
    }
    if(g.index)tiny.setIndex(new T.BufferAttribute(new g.index.array.constructor([0,1,2]),1));
    formats.set(format,tiny);
   }
   proxy=object.isInstancedMesh?new T.InstancedMesh(tiny,m,1):new T.Mesh(tiny,m);
   if(object.instanceColor)proxy.setColorAt(0,new T.Color());
   proxy.frustumCulled=false;
   proxy.name='First use / '+object.name;
   pipelines.set(key,proxy);
   stage.add(proxy);
  }
  proxy.layers.mask|=object.layers.mask;
  if(object.castShadow){
   proxy.castShadow=true;
   proxy.customDepthMaterial=object.customDepthMaterial;
  }
 }
 scene.traverse(collect);
 if(!stage.children.length)return paint();
 scene.add(stage);
 try{return paint();}
 finally{
  scene.remove(stage);
  for(const object of stage.children)if(object.isInstancedMesh)object.dispose();
  for(const g of formats.values())g.dispose();
 }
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
