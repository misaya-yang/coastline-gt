/** Ambient occlusion beneath the car. Sample the same road and verge as the
 * hubs, and keep the shadow on that surface when the car leaves a crest. */
export function makeContactShadow(T,car,{lowValance=false}={}){
 const {width,length}=car.footprint;
 // 35 height samples fit the crown and the transition onto the shoulders.
 // One transparent draw and no render target, texture download or shadow light.
 const geometry=new T.PlaneGeometry(width+.90,length+.94,4,6);
 geometry.rotateX(-Math.PI/2);
 const position=geometry.attributes.position;
 position.setUsage(T.DynamicDrawUsage);
 const tyreCenters=Array.from({length:4},()=>new T.Vector4());
 const tyreWidths=new T.Vector4();
 const uniforms={
  carSize:{value:new T.Vector2(width,length)},
  tyreCenters:{value:tyreCenters},
  tyreWidths:{value:tyreWidths},
  clearance:{value:0}
 };
 const material=new T.ShaderMaterial({
  name:'Grounded car ambient occlusion',uniforms,defines:lowValance?{LOW_VALANCE:1}:{},transparent:true,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3,toneMapped:false,
  vertexShader:`
   varying vec2 ground;
   void main(){
    ground=position.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec2 ground;
   uniform vec2 carSize;
   uniform vec4 tyreCenters[4];
   uniform vec4 tyreWidths;
   uniform float clearance;
   void main(){
    vec2 q=abs(ground)/(.51*carSize);
    float across=q.x*q.x, along=q.y*q.y;
    // The floor and rear valance occlude over a wider area than a tyre.
    float diffuse=.42*exp(-1.43*(across*across+along*along*along))+.11*exp(-1.65*(across+along));
    float alpha=diffuse*exp(-3.9*clearance);
    float contact=1.-smoothstep(.012,.18,clearance);
    #ifdef LOW_VALANCE
     // Low diffuser and outboard skirts keep the roadside skylight from
     // reaching the pavement, even outside the hard-edged sun shadow.
     vec2 reach=abs(ground)-carSize*.482;
     float occlusion=(1.-smoothstep(-.14,.31,reach.x))*(1.-smoothstep(-.17,.39,reach.y));
     alpha=1.-(1.-alpha)*(1.-.63*contact*occlusion);
    #else
     // Diffuse view factor of each edge of a low floor above the road.
     // Integrate a cosine-weighted half plane, then intersect the two
     // footprints with the bumper corners cut back towards the axles.
     float h=.145+clearance;
     float rearward=1.-smoothstep(-.49,-.30,ground.y/carSize.y);
     vec2 radius=carSize*vec2(.452,.468);
     radius.x-=.095*smoothstep(.35,.48,abs(ground.y)/carSize.y);
     vec2 edge=radius-abs(ground);
     vec2 soft=vec2(h)+vec2(.055,.118)*rearward;
     vec2 cover=.5+.5*edge*inversesqrt(edge*edge+soft*soft);
     float floorShade=cover.x*cover.y*exp(-3.2*clearance);
     alpha=1.-(1.-alpha)*(1.-.83*floorShade);
    #endif
    for(int i=0;i<4;i++){
     vec4 w=tyreCenters[i];
     vec2 delta=ground-w.xy;
     vec2 p=vec2(w.z*delta.x-w.w*delta.y,w.w*delta.x+w.z*delta.y);
     p/=vec2(tyreWidths[i],.245);
     float footprint=exp(-dot(p,p));
     alpha=1.-(1.-alpha)*(1.-contact*(.54*footprint+.17*footprint*footprint));
    }
    alpha*=1.-smoothstep(.82,.98,q.y/(1.+.94/carSize.y));
    alpha*=1.-smoothstep(.82,.98,q.x/(1.+.9/carSize.x));
    if(alpha<.001)discard;
    gl_FragColor=vec4(.0,.0,.0,alpha);
   }`
 });
 const shadow=new T.Mesh(geometry,material);
 // The dynamic height buffer can be far below the car at a crest. A single
 // car-sized draw does not need a per-frame frustum sphere recompute.
 shadow.name='Terrain-conforming wheel contact shadow';
 shadow.frustumCulled=false;
 shadow.renderOrder=1;
 let initialized=false;
 const wheels=car.bindContactShadow((groundAt,state,moved)=>{
  const gap=Math.max(0,state.groundClearance??0);
  uniforms.clearance.value=gap;
  shadow.visible=gap<1.5;
  if(!shadow.visible){initialized=false;return;}
  for(let i=0;i<4;i++){
   const {c,steer}=wheels[i];
   tyreCenters[i].set(c.xyz[0],c.xyz[2],Math.cos(steer),Math.sin(steer));
  }
  if(!moved&&initialized)return;
  initialized=true;
  const {x,y,z}=car.root.position,yaw=car.root.rotation.y;
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  for(let i=0;i<position.count;i++){
   const dx=position.getX(i),dz=position.getZ(i);
   const fallback=y-gap+Math.tan(state.roadPitch??0)*dz+Math.tan(state.roadBank??0)*dx;
   const ground=groundAt(x+dx*cos+dz*sin,z+dz*cos-dx*sin,fallback);
   position.setY(i,ground-y+(lowValance?.030:.012));
  }
  position.needsUpdate=true;
 });
 wheels.forEach(({tyreWidth},i)=>tyreWidths.setComponent(i,tyreWidth*.79));
 car.root.add(shadow);
 return shadow;
}
