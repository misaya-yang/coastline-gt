// A few drops on the outside of the camera housing. Only the pixels that
// land inside a drop re-sample the scene, and the driving corridor stays clear.
const optics=`
 uniform vec4 mesaLensDrops[5];
 uniform vec4 mesaLensShape[5];
 uniform vec2 mesaLensAir;
 vec3 mesaLensRain(vec3 source,vec2 uv){
   if(uv.x>.24&&uv.x<.76&&uv.y<.80)return source;
   vec2 metric=vec2(texel.y/max(texel.x,1.e-6),1.);
   vec3 result=source;
   for(int i=0;i<5;i++){
    vec4 drop=mesaLensDrops[i];
    if(drop.w<.005)continue;
    vec2 offset=(uv-drop.xy)*metric;
    if(max(abs(offset.x),abs(offset.y))>drop.z*2.2)continue;
    vec4 shape=mesaLensShape[i];
    vec2 d=offset/drop.z;
    d.x+=d.y*(shape.x+mesaLensAir.x+.18*shape.z*sign(drop.x-.5));
    d.x*=1.+.22*shape.y;
    d.y/=.98+.18*shape.y+.62*shape.z;
    #ifdef MESA_LENS
    // A pinned contact line keeps lobes asymmetric. Airflow elongates a
    // moving bead and gravity forms a thin lower tip, not a drawn oval.
    float lobe=1.+.071*sin(5.8*d.x+3.1*d.y+shape.w*12.)-.12*shape.z*d.y;
    d.x*=lobe;
    d.y+=.082*sin(5.*d.x+shape.y*5.)*(1.-.61*shape.z);
    #endif
    float r2=dot(d,d);
    if(r2>1.21)continue;
    float convex=sqrt(max(0.,1.05-r2));
    float refractGain=.48+.41*(1.-convex)+.15*shape.y;
    vec2 through=uv-offset*refractGain/metric;
    vec2 blur=max(vec2(1.5)*texel,vec2(drop.z*(.17+.18*r2))/metric);
    #ifdef MESA_LENS
    // The curved meniscus sends rays across the optical centre. The soft
    // second sample represents defocus at the plane of the housing.
    float power=.57+.66*convex+.34*shape.y;
    through=drop.xy+(offset*vec2(-.93,1.)*power+vec2(.034,-.086)*drop.z)/metric;
    blur=max(texel*1.3,vec2(drop.z*(.133+.27*r2))/metric);
    #endif
    vec3 refracted=.42*texture2D(radiance,through).rgb
      +.29*(texture2D(radiance,through+vec2(blur.x,-.65*blur.y)).rgb
           +texture2D(radiance,through-vec2(blur.x,-.65*blur.y)).rgb);
    float feather=clamp(2.2*texel.y/drop.z,.10,.43);
    float footprint=drop.w*(1.-smoothstep(.77-feather,1.17,r2));
    float rim=smoothstep(.43,.89,r2)*(1.-smoothstep(.88,1.17,r2));
    refracted*=1.-(.045+.06*shape.w)*rim*max(0.,-d.y);
    #ifdef MESA_LENS
    float glare=pow(max(0.,.59-.87*d.y-.28*d.x),9.)*(1.-smoothstep(.48,.77,r2));
    refracted*=1.-(.12+.054*shape.y)*rim;
    refracted+=vec3(.05,.064,.076)*glare;
    result=mix(result,refracted,footprint*(.68-.18*shape.z));
    #else
    result=mix(result,refracted,footprint*.72);
    #endif
   }
   return result;
 }
`;

const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(lo,hi,x)=>{const t=sat((x-lo)/(hi-lo));return t*t*(3-2*t);};
const places=[[.065,.70],[.865,.83],[.232,.935],[.956,.44],[.095,.37]];

export function installLensRain(T,surface,uniforms){
 const canyon=Boolean(surface.defines?.MESA_LENS);
 const drops=places.map(()=>new T.Vector4(-1,-1,0,0));
 const shapes=places.map(()=>new T.Vector4());
 const air=new T.Vector2();
 uniforms.mesaLensDrops={value:drops};
 uniforms.mesaLensShape={value:shapes};
 uniforms.mesaLensAir={value:air};
 surface.fragmentShader=surface.fragmentShader
  .replace(/void\s+main\s*\(\s*\)\s*\{/,match=>optics+'\n'+match)
  .replace('gl_FragColor=vec4(col,1.);','col=mesaLensRain(col,uv);\ngl_FragColor=vec4(col,1.);');
 surface.needsUpdate=true;

 let seed=0xbf186b17,lastView=-1,clock=0;
 function random(){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  return (seed>>>0)/4294967296;
 }
 const state=places.map((_,i)=>({born:0,next:i*.53+.12}));
 function spawn(i,slot,view){
  const [u,v]=places[i],side=u<.5?-1:1;
  const deltaX=(random()-.52)*.123;
  slot.x=u+deltaX+(view===1?side*.020:0);
  slot.y=v+(random()-.5)*.19;
  const size=random()**2.0;
  slot.radius=.0047+size*.015;
  slot.opacity=(.22+.47*random())*(view===2?.83:1);
  slot.speed=.66+.61*random();
  slot.pin=.12+.42*random()-.14*size;
  slot.life=1.18+(1-air.y)*(1.30+random()*1.57);
  shapes[i].set(.43*(random()-.5),.27+.58*random(),0,random());
  if(canyon){
   const strike=random();
   slot.x=Math.max(.034,Math.min(.966,slot.x+(random()-.5)*.071));
   slot.y=Math.max(.105,Math.min(.955,slot.y+(random()-.5)*.112));
   slot.radius=.0039+.0121*size+(strike>.79?.0062*random():0);
   slot.opacity=(.25+.51*random())*(view===2?.73:1);
   slot.speed=.50+1.02*random();
   slot.pin=.10+.59*random()-.15*size;
   slot.life=(1.25+(1-air.y)*(1.05+random()*1.4))*(.79+.59*strike);
  }
  slot.born=clock;
  slot.next=clock+slot.life+.34+random()*1.11;
  if(canyon)slot.next+=.42+.91*random();
 }
 return function update(dt,pose,camera,drive){
  const elapsed=Math.min(.075,Math.max(0,Number.isFinite(dt)?dt:0));
  clock+=elapsed;
  const airflow=smooth(5,53,Math.abs(pose?.speed||0));
  const lateral=Math.max(-.19,Math.min(.19,(pose?.lateralAccel||0)*.009));
  const response=1-Math.exp(-6*elapsed);
  air.x+=(lateral-air.x)*response;
  air.y+=(airflow-air.y)*response;
  const x=(camera?.position?.x??0)-(pose?.x??0),z=(camera?.position?.z??0)-(pose?.z??0);
  const yaw=pose?.yaw||0;
  const side=x*Math.cos(yaw)-z*Math.sin(yaw);
  const view=x*x+z*z<6?1:Math.abs(side)>1.8?2:0;
  if(view!==lastView||!drive){
   state.forEach((slot,i)=>{
    slot.next=clock+.16+i*.83;
    slot.life=0;
    drops[i].w=0;
   });
   lastView=view;
  }
  if(!drive)return;
  for(let i=0;i<state.length;i++){
   const slot=state[i],out=drops[i];
   const rain=pose?.precipitation??1;
   if(clock>=slot.next&&rain>.025){
    spawn(i,slot,view);
    slot.opacity*=Math.sqrt(rain);
    slot.next+=1.8*(1-rain);
   }
   const age=clock-slot.born;
   if(!(age<slot.life)){out.w=0;continue;}
   const spread=slot.x<.5?-1:1;
   const slip=smooth(slot.pin,slot.pin+.35,age/slot.life)*(.29+.71*air.y);
   const move=elapsed*slot.speed*slip;
   slot.x+=(spread*(.002+.033*air.y*air.y)-.044*air.x)*move;
   slot.y+=(-.033+.052*air.y*air.y)*move;
   shapes[i].z=slip;
   const opacity=slot.opacity*smooth(0,.24,age)*(1.-smooth(slot.life-.49,slot.life,age));
   // Keep drops away from the middle of the road even while the virtual lens rolls.
   const periphery=Math.max(smooth(canyon?.279:.253,.37,Math.abs(slot.x-.5)),smooth(.81,.91,slot.y));
   out.set(slot.x,slot.y,slot.radius,opacity*periphery);
  }
 };
}
