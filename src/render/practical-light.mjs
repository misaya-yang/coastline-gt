// A luminaire has a position, emitting face and finite reach. The small set
// near the camera is shared by opaque receivers, including the moving car.
// No added Three lights or camera-dependent shader recompiles.
const slots=9;
export function harunaMasts(T,track,terrain){
 const base=terrain.renderedGroundY||terrain.groundY;
 const nodes=[];
 // Light the shop entrance, the exposed side of each signed hairpin and
 // the re-entry after the overlook. Leave the woodland between them unlit.
 const traverse=track.layout==='grand';
 const stops=traverse?[[14,-1],[47,1],[105,1],[149,-1],[4026,1],[4090,-1],[4205,1],
   [4264,1],[4355,-1],[4820,1],[8115,-1],[8508,1]]:[[13,-1],[43,1],[87,1],[track.length*.936,-1]];
 for(const turn of track.gutterRanges||[]){
  stops.push([turn.start-7,-turn.side],[turn.apex+2,-turn.side],[turn.end+5,-turn.side]);
 }
 // The return climbs out of the gulley after U5. Follow the tight turns
 // on that climb as well. No continuous grid of lamps in the forest.
 if(traverse){
  for(const lane of track.branches)for(const mouth of lane.mouths)
   stops.push([mouth.lo-18,-mouth.side],[mouth.hi+12,-mouth.side]);
 }else for(const [s,side] of [[2116,1],[2154,1],[2190,1],[2759,1],[2885,-1],
   [3016,1],[3187,-1],[3227,-1],[3264,1],[3304,1],[3345,1],[3384,1],
   [4035,1],[4073,1],[4108,1]])stops.push([s,side]);
 for(const [s,side] of stops){
  if(traverse&&track.inJunction(s,side))continue;
  const a=track.sample(s),x=Math.cos(a.yaw)*side,z=-Math.sin(a.yaw)*side;
  for(const offset of traverse?[2.84,3.12,3.36]:[1.32,1.95,2.53]){
   const width=track.width+offset;
   const px=a.x+x*width,pz=a.z+z*width;
   const y=base(px,pz),rise=a.y+6.67-y;
   if(rise<4.9||rise>9.7||Math.abs(track.project(px,pz).lateral)<track.width+.86)continue;
   nodes.push({s,x:px,y,z:pz,rise,inward:new T.Vector3(-x,0,-z)});
   break;
  }
 }
 return nodes;
}
// The glass subtends a smaller angle than the scatter in damp air. Keep
// the core attached to each real luminaire and depth-test against trees.
function mastGlare(T,group,positions,weather){
 const haze=weather==='fog'?1:weather==='rain'?.68:.24;
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,
  uniforms:{mist:{value:haze},screenScale:{value:650}},
  vertexShader:`
   uniform float mist,screenScale;
   varying float strength;
   void main(){
    vec4 q=modelViewMatrix*vec4(position,1.);
    float d=max(.01,-q.z);
    strength=(.44+.56*mist)*smoothstep(1.8,5.,d)*(1.-smoothstep(66.,157.-45.*mist,d));
    gl_PointSize=clamp(screenScale*(1.17+mist*1.24)/d,5.,94.);
    // Test from the outside of the lens, not the centre of the opaque bulb.
    q.xyz*=1.-min(.05,.37/d);
    gl_Position=projectionMatrix*q;
   }`,
  fragmentShader:`
   varying float strength;
   void main(){
    vec2 v=gl_PointCoord*2.-1.;
    float d=length(v);
    float energy=(.85*exp(-21.*d)+.22*exp(-5.6*d)+.045*exp(-3.*d*d))*(1.-smoothstep(.76,1.,d));
    gl_FragColor=vec4(1.,.66,.32,energy*strength);
    #include <colorspace_fragment>
   }`
 });
 const flare=new T.Points(geo,material);
 flare.name='Haruna / lantern glass scatter';
 flare.renderOrder=3;
 group.add(flare);
 return material.uniforms.screenScale;
}

function installMasts(T,terrain,track,emit,weather,day){
 const map=harunaMasts(T,track,terrain),parts=new T.Group();
 parts.name='Haruna / approach and outer bend lanterns';
 const steel=new T.MeshStandardMaterial({color:0x747c83,roughness:.68,metalness:.41});
 const enamel=new T.MeshStandardMaterial({color:0x404750,roughness:.61,metalness:.32});
 const emitter=day?new T.MeshStandardMaterial({color:0xb5b3a7,roughness:.33})
  :new T.MeshBasicMaterial({color:new T.Color(3.5,2.62,1.48)});
 let profiles;
 terrain.group.traverse(object=>{profiles??=object.userData.harunaLuminaires;});
 if(profiles&&!day)profiles=profiles.map(p=>p.slot===6?{...p,material:emitter.clone()}:p);
 const standardArm=new T.Vector3(0,0,1);
 const y=new T.Vector3(0,1,0),x=new T.Vector3(1,0,0);
 const pole=new T.CylinderGeometry(.049,.086,1,10);
 const tube=new T.CylinderGeometry(.035,.035,1,8);
 const pad=new T.CylinderGeometry(.166,.196,1,12);
 const shell=new T.BoxGeometry(1,1,1);
 const bulb=new T.SphereGeometry(1,16,8);
 const rows=new Map(),q=new T.Object3D(),lenses=[];
 function piece(g,m,p,axis,along,w,h,d){
  q.position.copy(p);q.scale.set(w,h,d);q.quaternion.setFromUnitVectors(axis,along);q.updateMatrix();
  if(!rows.has(g))rows.set(g,{m,poses:[]});
  rows.get(g).poses.push(q.matrix.clone());
 }
 for(const site of map){
  const at=new T.Vector3(site.x,site.y,site.z),u=site.inward;
  const pos=(a,b)=>at.clone().addScaledVector(y,a).addScaledVector(u,b);
  const arm=(h1,h2,b1,b2)=>{
   const v=pos(h2,b2).sub(pos(h1,b1)),span=v.length();
   piece(tube,steel,pos((h1+h2)/2,(b1+b2)/2),y,v.normalize(),1,span,1);
  };
  const h=site.rise;
  piece(pad,steel,pos(-.13,0),y,y,1,.48,1);
  piece(pole,steel,pos(.5*h,0),y,y,1,h,1);
  arm(h-.17,h+.096,0,1.79);arm(h-.93,h+.045,0,1.37);
  if(profiles){
   for(const {geometry,material} of profiles)
    piece(geometry,material,pos(h,0),standardArm,u,1,1,1);
  }else{
   piece(shell,enamel,pos(h+.10,2.08),x,u,.60,.126,.32);
   piece(bulb,emitter,pos(h+.038,2.14),x,u,.259,.046,.117);
  }
  if(!day){
   const lamp=pos(h+.01,2.14);
   lenses.push(lamp.x,lamp.y,lamp.z);
   emit(lamp,new T.Vector3(0,-1,0).addScaledVector(u,.48),
    site.s>2050?0xffc68a:0xffd6a0,site.s>2050?225:156,25);
  }
 }
 for(const [g,{m,poses}] of rows){
  const im=new T.InstancedMesh(g,m,poses.length);
  im.name=parts.name+(g===bulb?' / lens':' / fixture');
  poses.forEach((matrix,i)=>im.setMatrixAt(i,matrix));im.receiveShadow=true;
  parts.add(im);
 }
 terrain.group.add(parts);
 return day?null:mastGlare(T,parts,lenses,weather);
}

const code=`
uniform vec4 fixturePosition[${slots}],fixtureAim[${slots}];
uniform vec3 fixtureColour[${slots}];
uniform int fixtureCount;
`;
const light=`
 #include <aomap_fragment>
 #if defined( RE_Direct )
 if(fixtureCount>0 && vViewPosition.z<105.){
  vec3 fixtureWorld=cameraPosition+geometryPosition*mat3(viewMatrix);
  // The number of nearby sources is uniform for the entire draw. Keep
  // the loop dynamic instead of expanding a full PBR light per fixture.
  vec3 fixtureDiffuse=vec3(0.),fixtureSpecular=vec3(0.);
  vec3 fixtureN=geometryNormal*mat3(viewMatrix);
  vec3 fixtureV=geometryViewDir*mat3(viewMatrix);
  #ifndef HARUNA_LAMBERT_CANOPY
  float a2=pow2(max(.076,pow2(material.roughness)));
  float NV=max(.09,dot(fixtureN,fixtureV));
  #endif
  for(int k=0;k<fixtureCount;k++){
   vec3 delta=fixturePosition[k].xyz-fixtureWorld;
   float d2=dot(delta,delta),range2=fixturePosition[k].w;
   if(d2>=range2)continue;
   vec3 ray=delta*inversesqrt(max(d2,.0001));
   float facing=max(0.,dot(-ray,fixtureAim[k].xyz));
   float envF=facing*sqrt(facing)*pow2(max(0.,1.-pow2(d2/range2)))/(d2+.48);
   float incidentCosine=dot(fixtureN,ray);
   float NL=max(0.,incidentCosine);
   vec3 incident=fixtureColour[k]*(envF*fixtureAim[k].w);
   #ifdef HARUNA_CANOPY_FIXTURE
    // Keep the newly lit branches in the exposed lantern cone above the
    // retaining wall. The ground and understory keep their own shading.
    incident*=smoothstep(.42,.68,facing)*(1.-smoothstep(3.5,5.2,delta.y));
   #endif
   vec3 flux=incident*NL;
   fixtureDiffuse+=flux;
   #ifdef HARUNA_CANOPY_FIXTURE
    // A device can backlight the wet outer sprays; a dense bole remains opaque.
    float throughLeaf=.08+.19*pow2(max(0.,-dot(ray,fixtureV)));
    fixtureDiffuse+=incident*vec3(.84,1.,.63)*(max(0.,-incidentCosine)*throughLeaf*foliageVolume.w);
   #endif
   #ifndef HARUNA_LAMBERT_CANOPY
   // Finite opal fixtures broaden the GGX lobe. The projected solid
   // angle of the source keeps an overhead lamp from aliasing to a dot.
   vec3 H=normalize(ray+fixtureV);
   float D=pow2(max(.0,dot(fixtureN,H)))*(a2-1.)+1.;
   #ifdef HARUNA_FIXTURES
    // At grazing angles the reflecting film approaches the colour of the
    // luminaire. Correlated visibility keeps the far return energy bounded.
    float f=pow(1.-clamp(dot(ray,H),0.,1.),5.);
    vec3 fresnel=mix(material.specularColor,vec3(1.),f);
    float visibility=.5/max(.001,NL*sqrt(a2+(1.-a2)*NV*NV)+NV*sqrt(a2+(1.-a2)*NL*NL));
    fixtureSpecular+=flux*fresnel*(a2*RECIPROCAL_PI)*visibility/max(.00001,D*D);
   #else
    fixtureSpecular+=flux*(a2*RECIPROCAL_PI)/max(.0001,4.*D*D*max(.11,NL)*NV);
   #endif
   #endif
  }
  reflectedLight.directDiffuse+=fixtureDiffuse*RECIPROCAL_PI*material.diffuseColor;
  #if defined(HARUNA_FIXTURES) && !defined(HARUNA_LAMBERT_CANOPY)
   reflectedLight.directSpecular+=fixtureSpecular;
  #elif !defined(HARUNA_LAMBERT_CANOPY)
   reflectedLight.directSpecular+=fixtureSpecular*material.specularColor;
  #endif
 }
 #endif`;

export function installPracticals(T,scene,terrain,track,night,weather='clear',{day=!!track.day}={}){
 const sources=[],isPass=track.circuitId==='akina';
 let screenScale;
 function emit(position,aim,color,intensity,range){
  sources.push({position,aim:aim.normalize(),color:new T.Color(color).multiplyScalar(intensity),range});
 }
 if(isPass){
  screenScale=installMasts(T,terrain,track,emit,weather,day);
  if(day)return ()=>{};
  terrain.group.updateWorldMatrix(true,true);
  terrain.group.traverse(o=>{
   for(const p of o.userData.harunaPracticals??[]){
    const aim=new T.Vector3().fromArray(p.normal).transformDirection(o.matrixWorld);
    const lamp=new T.Vector3().fromArray(p.position).applyMatrix4(o.matrixWorld).addScaledVector(aim,.36);
    emit(lamp,aim,p.color,p.power,11);
   }
  });
 }else if(track.circuitId==='city'){
  terrain.group.traverse(o=>{
   if(!o.userData.loadingLights)return;
   o.updateWorldMatrix(true,false);
   for(const p of o.userData.loadingLights){
    const aim=new T.Vector3().fromArray(p.normal).transformDirection(o.matrixWorld);
    const lamp=new T.Vector3().fromArray(p.position).applyMatrix4(o.matrixWorld);
    emit(lamp,aim,p.color,p.power,8.5);
   }
  });
 }
 // The old road mesh carries a baked pool under these particular masts.
 // Illuminate the adjacent metal and the car with their real positions.
 for(const pos of night.stats().fixtures||[]){
  emit(new T.Vector3(...pos),new T.Vector3(0,-1,0),0xffb971,isPass?105:83,19);
 }
 const arr=()=>Array.from({length:slots},()=>new T.Vector4());
 const uniforms={fixturePosition:{value:arr()},fixtureAim:{value:arr()},
  fixtureColour:{value:Array.from({length:slots},()=>new T.Color())},fixtureCount:{value:0}};
 const seen=new Set(),near=[];
 function patch(m){
  const canopy=isPass&&m?.userData.harunaCanopy,lambert=canopy&&m.isMeshLambertMaterial;
  if((!m?.isMeshStandardMaterial&&!lambert)||seen.has(m))return;
  seen.add(m);
  const prev=m.onBeforeCompile,key=m.customProgramCacheKey();
  const defines=(isPass?'#define HARUNA_FIXTURES\n':'')+(canopy?'#define HARUNA_CANOPY_FIXTURE\n':'')+
   (lambert?'#define HARUNA_LAMBERT_CANOPY\n':'');
  m.onBeforeCompile=function(s,r){
   prev.call(this,s,r);
   Object.assign(s.uniforms,uniforms);
   s.fragmentShader=defines+code+s.fragmentShader.replace('#include <aomap_fragment>',light);
  };
  m.customProgramCacheKey=()=>key+'|near-luminaires'+(isPass?'|haruna':'')+(canopy?'|canopy':'');
  m.needsUpdate=true;
 }
 scene.traverse(o=>{
  if(!o.isMesh||!isPass&&o.geometry.hasAttribute('ntSodium'))return;
  if(Array.isArray(o.material))o.material.forEach(patch);else patch(o.material);
 });
 const update=camera=>{
  if(screenScale)screenScale.value=.5*camera.projectionMatrix.elements[5]*window.innerHeight*Math.min(1.6,window.devicePixelRatio||1);
  near.length=0;
  for(const s of sources){
   s.distance=s.position.distanceToSquared(camera.position);
   if(s.distance<96**2)near.push(s);
  }
  near.sort((a,b)=>a.distance-b.distance);
  const count=Math.min(slots,near.length);
  uniforms.fixtureCount.value=count;
  for(let i=0;i<count;i++){
   const s=near[i],p=s.position,d=s.aim;
   const cap=near[slots]?Math.min(96,Math.sqrt(near[slots].distance)):96;
   const fade=1-T.MathUtils.smoothstep(Math.sqrt(s.distance),Math.max(20,cap-24),Math.max(21,cap));
   uniforms.fixturePosition.value[i].set(p.x,p.y,p.z,s.range*s.range);
   uniforms.fixtureAim.value[i].set(d.x,d.y,d.z,fade);
   uniforms.fixtureColour.value[i].copy(s.color);
  }
 };
 if(isPass)update.sources=uniforms;
 return update;
}
