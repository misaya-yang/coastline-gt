// Compile against the actual world lights and colour target. Cars and
// cabin inserts both have double-sided glass,
// leather and late-loaded hands. Three's currentProgram is just one of the
// glass variants, so wait for *both* sides before touching the uniform lists.
export async function linkVehicle(renderer,camera,scene,skin,optics,closed,yieldFrame){
 if(!renderer?.compile||!renderer.properties?.get||closed())return;
 const gather=()=>renderer.compile(skin,camera,scene);
 const materials=optics?.withWorldTarget?optics.withWorldTarget(gather):gather();
 if(!materials?.size||closed())return;
 const work=new Set();
 for(const material of materials){
  const programs=renderer.properties.get(material)?.programs;
  if(programs)for(const program of programs.values())work.add(program);
 }
 // Never poll a disposed renderer, including after browser back/forward.
 // Browsers without parallel linking cannot guarantee a non-blocking query.
 if(!renderer.extensions?.has('KHR_parallel_shader_compile'))return;
 const giveWay=yieldFrame||(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
 const started=performance.now();
 while(work.size&&!closed()&&performance.now()-started<8000){
  await giveWay();
  if(closed())return;
  const mark=performance.now();
  for(const p of work){
   if(p.isReady?.()===false)continue;
   work.delete(p);
   p.getUniforms?.();
   p.getAttributes?.();
   if(performance.now()-mark>1.5)break;
  }
 }
}
export {linkVehicle as linkCabin};
