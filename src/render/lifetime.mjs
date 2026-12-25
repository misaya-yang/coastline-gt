// Only invoked on navigation. A hidden tab may still contain a paused race.
export function releaseWorld(scene,renderer){
 const owned=new Set();
 function keep(resource){if(resource?.dispose)owned.add(resource);}
 function texture(t){if(t?.isTexture&&!t.isRenderTargetTexture)keep(t);}
 texture(scene.background);texture(scene.environment);
 scene.traverse(o=>{
  keep(o.geometry);
  if(o.isInstancedMesh||o.isBatchedMesh)keep(o);
  if(o.isLight)keep(o.shadow);
  for(const mat of [o.material,o.customDepthMaterial,o.customDistanceMaterial]){
   if(!mat)continue;
   for(const m of Array.isArray(mat)?mat:[mat]){
    if(!m||owned.has(m))continue;
    keep(m);
    for(const v of Object.values(m))texture(v);
    if(m.uniforms)for(const u of Object.values(m.uniforms)){
     if(Array.isArray(u?.value))u.value.forEach(texture);
     else texture(u?.value);
    }
   }
  }
 });
 for(const resource of owned)resource.dispose();
 scene.clear();
 scene.background=scene.environment=null;
 renderer.dispose();
}

// Navigation from the menu may persist a whole world in the browser's
// back/forward cache, including a stale build saved before visiting the garage.
// Reopen that URL with the newly installed build. Leave live runs and open
// editors intact if the browser is freezing them for a possible return.
export function onWorldExit(host,retain,retire){
 let retired=false;
 host.addEventListener('pagehide',event=>{
  if(retired||event.persisted&&retain())return;
  retired=true;
  retire();
 });
 host.addEventListener('pageshow',event=>{
  if(retired&&event.persisted)host.location.reload();
 });
}
