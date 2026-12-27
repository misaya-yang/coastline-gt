import {exteriorSurface} from '../vehicles/exterior.mjs';
// Water bends the outer reflection. The car's pigment, geometry and lighting
// circuits still belong to its original materials.
const droplets=`
 varying vec3 beadP,beadAxis;
 uniform float beadAirflow,beadTime,beadTravel,beadAmount;
 vec3 beadHash(vec2 p){
  vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.xxy+h.yzz)*h.zyx);
 }
 vec2 beadCap(vec2 offset,vec2 radius,float height,float footprint){
  vec2 p=offset/radius;
  float core=max(0.,1.-dot(p,p));
  // The cap has a continuous slope at its rim. Fade on projected size, so
  // an unresolved highlight never lives for a single pixel of camera motion.
  float detail=1.-smoothstep(.47,1.45,footprint/min(radius.x,radius.y));
  return -4.*height*core*p/radius*detail;
 }
 vec2 beadGradient(vec2 cells,float shear,float runoff,float catchment){
  vec2 id=floor(cells),local=fract(cells);
  vec3 seed=beadHash(id),pair=beadHash(id+vec2(41.,27.));
  float footprint=max(length(dFdx(cells)),length(dFdy(cells)));
  float cluster=.5+.30*sin(dot(id,vec2(.143,.183)))*sin(dot(id,vec2(.21,-.093)))
                  +.15*sin(dot(id,vec2(.305,-.212))+1.4);
  float occupied=smoothstep(.55,.89,seed.x+cluster*.31+catchment*.09);
  float merged=smoothstep(.77,.99,pair.z);
  float mobile=smoothstep(.81,.98,pair.x)*merged*runoff;
  float age=fract(pair.y+beadTime*(.103+.15*seed.x)+beadTravel*(.15+.23*pair.x));
  float life=smoothstep(.03,.19,age)*(1.-smoothstep(.76,.98,age));
  vec2 center=vec2(.30+.39*seed.y,.40+.27*pair.y);
  center.y-=mobile*age*.16;
  vec2 q=local-center;
  q.x+=q.y*shear;
  float r=.032+.086*pow(seed.z,2.3)+.073*merged;
  float aspect=1.+.19*(seed.y-.5)+mobile*(.65+.62*beadAirflow);
  float height=(.00016+r*.0038)*occupied*mix(1.,life,mobile);
  vec2 slope=beadCap(q,vec2(r,r*aspect),height,footprint);
  // A smaller drop beside a coalesced bead lets catchment areas form
  // clumps, rather than covering the paint with evenly spaced pinholes.
  vec2 smallCenter=center+vec2(mix(-1.,1.,step(.5,pair.x))*.135,-.095);
  float small=r*(.29+.21*seed.x);
  slope+=beadCap(local-smallCenter,vec2(small),height*.42*(.26+.74*cluster)*merged,footprint);
  vec2 rivulet=vec2(q.x+.022*sin(q.y*15.+seed.y*8.),q.y-.090);
  slope+=beadCap(rivulet,vec2(.24*r,.18+.085*age),height*.23*mobile,footprint);
  return vec2(slope.x,slope.y+slope.x*shear);
 }
 vec3 beadNormal(vec3 n,float strength){
  vec3 axis=normalize(beadAxis);
  float crown=smoothstep(.30,.84,abs(axis.y));
  // Z follows the airflow across the hood. Y follows gravity on the doors.
  vec2 top=beadP.xz*vec2(27.,24.);
  float angle=atan(beadP.z*.46,beadP.x)*.15915494+.5;
  vec2 side=vec2(angle*150.,beadP.y*28.);
  vec2 gs=beadGradient(side,.26*axis.x*beadAirflow,.91,.35);
  vec2 gt=beadGradient(top,.06+.08*axis.x,clamp(.17+beadAirflow,0.,1.),.83);
  vec2 ds=vec2(dot(gs,dFdx(side)),dot(gs,dFdy(side)));
  vec2 dt=vec2(dot(gt,dFdx(top)),dot(gt,dFdy(top)));
  vec2 dh=mix(ds,dt,crown);
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 u=cross(dy,n),v=cross(n,dx);
  float area=dot(dx,u);
  vec3 bend=sign(area)*(dh.x*u+dh.y*v)/max(abs(area),1.e-10);
  return normalize(n-strength*bend/max(1.,length(bend)*3.8));
 }
`;

const movingPaintWater=`
 // Drops live in the car's coordinates. Gravity draws them down the door;
 // airflow carries the larger drops toward the back once they overcome
 // adhesion. The growth and release fade out at the cell edges.
 vec3 paintWaterCell(vec2 cells,vec2 direction,float catchment){
  vec2 id=floor(cells),at=fract(cells)-.5;
  vec3 seed=beadHash(id),shape=beadHash(id+vec2(17.1,56.8));
  float footprint=max(length(dFdx(cells)),length(dFdy(cells)));
  float cluster=.52+.31*sin(dot(id,vec2(.241,.326)))*sin(dot(id,vec2(.131,-.234))+1.7);
  float occupied=smoothstep(.41,.85,seed.x+.26*cluster+.13*catchment);
  float merged=smoothstep(.63,.92,shape.z);
  float drifting=merged*smoothstep(.34,.84,shape.y+.34*length(direction));
  float age=fract(shape.x+beadTime*(.27+.36*seed.x)+beadTravel*(.49+.61*seed.y));
  float lifetime=smoothstep(.035,.19,age)*(1.-smoothstep(.72,.95,age));
  float dropRadius=.027+.088*pow(seed.z,2.6)+.064*merged;
  vec2 trail=normalize(direction+vec2(.0001,-.0001));
  vec2 tangent=vec2(-trail.y,trail.x);
  float width=dropRadius*mix(1.,.81,drifting);
  float lengthDrop=dropRadius*(1.+drifting*(.46+.48*beadAirflow));
  float wakeLength=.11+.11*drifting;
  float margin=.491-max(lengthDrop,.099+wakeLength);
  vec2 centre=(vec2(seed.y,shape.x)*2.-1.)*margin*.56;
  centre+=direction*drifting*(age-.43)*margin*.60;
  vec2 relative=at-centre;
  vec2 q=vec2(dot(relative,tangent),dot(relative,trail));
  float occupancy=occupied*mix(1.,lifetime,drifting);
  float height=occupancy*(.00029+.0080*dropRadius);
  vec2 cap=beadCap(q,vec2(width,lengthDrop),height,footprint);
  // The thin, partly detached trail is much shallower than its moving head.
  vec2 wake=vec2(q.x+.006*sin(19.*q.y+seed.y*13.),q.y+.099);
  cap+=beadCap(wake,vec2(.47*width,wakeLength),height*.39*drifting,footprint);
  vec2 capPosition=q/vec2(width,lengthDrop);
  float water=1.-smoothstep(.47,1.28,dot(capPosition,capPosition));
  // Keep the optical coverage when a distant drop is too small to resolve.
  // Use its average footprint there so tiny heads do not strobe.
  float resolved=1.-smoothstep(.53,1.42,footprint/width);
  water=mix(width*lengthDrop*2.8,water,resolved)*occupancy;
  return vec3(tangent*cap.x+trail*cap.y,water);
 }

 vec3 paintRunoff(vec2 cells,float density){
  vec2 id=floor(cells),q=fract(cells)-.5;
  vec3 shape=beadHash(id+vec2(29.4,18.8));
  float running=smoothstep(.66,.94,shape.y+.15*density);
  float age=fract(shape.x+beadTime*.19+beadTravel*.49);
  float life=smoothstep(.08,.24,age)*(1.-smoothstep(.65,.90,age));
  q-=vec2((shape.z-.5)*.37,(shape.x-.5)*.11-.20*age);
  q.x+=.025*sin(q.y*16.5+shape.x*7.);
  vec2 size=vec2(.081+.050*shape.y,.14+.13*shape.z);
  float footprint=max(length(dFdx(cells)),length(dFdy(cells)));
  float strength=running*life;
  vec2 gradient=beadCap(q,size,.00078*strength,footprint);
  float water=1.-smoothstep(.35,1.06,dot(q/size,q/size));
  return vec3(gradient,strength*water);
 }

 vec4 movingPaintLayer(vec3 n){
  vec3 axis=normalize(beadAxis);
  float crown=smoothstep(.28,.87,axis.y);
  vec2 lid=beadP.xz*vec2(26.,25.);
  vec2 door=vec2(beadP.z,beadP.y)*vec2(23.,27.);
  // Local +Z is the nose on all cars. On the doors the trail also runs
  // downward, and its angle changes smoothly with the measured airflow.
  vec2 lidFlow=vec2(-axis.x*.20,-.12-.74*beadAirflow-axis.z*.26);
  vec2 doorFlow=vec2(-.44*beadAirflow,-.67+.16*beadAirflow);
  vec3 top=paintWaterCell(lid,lidFlow,.88);
  vec3 side=paintWaterCell(door,doorFlow,.42);
  vec2 topSlope=vec2(dot(top.xy,dFdx(lid)),dot(top.xy,dFdy(lid)));
  vec2 sideSlope=vec2(dot(side.xy,dFdx(door)),dot(side.xy,dFdy(door)));
  vec2 dh=mix(sideSlope,topSlope,crown);
  // Longer flows are occasional coalesced drops, chiefly on the upper
  // shoulder and hood. Their widths are set in metres like the small beads.
  vec2 doorPaths=vec2((beadP.z-beadP.y*.42*beadAirflow)*14.,beadP.y*6.8);
  vec2 lidPaths=vec2((beadP.x+.065*beadP.z)*13.,beadP.z*5.8);
  vec2 paths=mix(doorPaths,lidPaths,crown);
  vec3 runoff=paintRunoff(paths,.54+.46*crown);
  dh+=vec2(dot(runoff.xy,dFdx(paths)),dot(runoff.xy,dFdy(paths)));
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 u=cross(dy,n),v=cross(n,dx);
  float area=dot(dx,u);
  vec3 bend=sign(area)*(dh.x*u+dh.y*v)/max(abs(area),1.e-10);
  // Water in runoff paths and low areas changes the existing specular
  // response. The layer does not emit light or change the paint colour.
  float drainage=.53+.29*sin(dot(beadP,vec3(15.5,10.7,5.9)))
                       *sin(dot(beadP,vec3(-8.3,7.7,10.2))+1.7);
  float retained=(.38+.40*crown*(1.-.42*beadAirflow))*
                 smoothstep(.29,.82,drainage);
  float film=clamp(retained+.63*mix(side.z,top.z,crown)+runoff.z*.56,0.,1.);
  return vec4(normalize(n-bend/max(1.,length(bend)*3.7)),film);
 }
`;

const canyonDroplets=`
 varying vec3 beadP,beadAxis;
 uniform float beadAirflow,beadTime,beadTravel,beadAmount;
 vec3 canyonBeadSeed(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1131,.1379));
  q+=dot(q,q.yzx+19.19);
  return fract((q.xxy+q.yzz)*q.zyx);
 }
 vec2 waterDome(vec2 offset,vec2 radius,float height,float footprint){
  vec2 p=offset/radius;
  float cap=max(0.,1.-dot(p,p));
  float resolvable=1.-smoothstep(.46,1.36,footprint/min(radius.x,radius.y));
  return -4.*height*cap*p/radius*resolvable;
 }
 vec2 canyonBeadField(vec2 p,float layer,float angle,float downhill){
  vec2 here=floor(p),local=fract(p);
  vec3 hash=canyonBeadSeed(here+vec2(layer*13.11,layer*7.0));
  vec3 companion=canyonBeadSeed(here+vec2(-11.9,43.8));
  float cellWidth=max(length(dFdx(p)),length(dFdy(p)));
  float cover=.55+.35*sin(dot(here,vec2(.131,.239)))*
               sin(dot(here,vec2(.317,-.157))+.71);
  float crowded=smoothstep(.58,.91,hash.x+.57*cover);
  float large=smoothstep(.76,.98,companion.z)*layer;
  float radius=.026+.139*pow(hash.z,2.9)+.074*large;
  float age=fract(companion.y+beadTime*(.09+.145*hash.x)+
                  beadTravel*(.09+.35*hash.y));
  float lifetime=smoothstep(.025,.19,age)*(1.-smoothstep(.77,.98,age));
  float flow=large*smoothstep(.57,.98,companion.x)*
             clamp(.20+.61*downhill+.41*beadAirflow,0.,1.);
  float margin=radius*(1.08+.30*flow)+.023;
  vec2 center=mix(vec2(margin),vec2(1.-margin),vec2(hash.y,companion.x));
  center.y=clamp(center.y+flow*age*downhill*.18,margin,1.-margin);
  vec2 at=local-center;
  float slant=angle*(.4+1.1*companion.y);
  at.x+=at.y*slant;
  float stretched=1.+flow*(.49+.75*beadAirflow)+.16*hash.y;
  float cap=(.00023+.0029*radius)*crowded*mix(1.,lifetime,flow);
  vec2 gradient=waterDome(at,vec2(radius,radius*stretched),cap,cellWidth);
  // Small adjoining beads and the meniscus of the run-off render only
  // inside their own footprint. Most of the panel stays glossy and clean.
  vec2 side=at-vec2((companion.y-.5)*.31,.095);
  float small=radius*(.24+.22*hash.x);
  gradient+=waterDome(side,vec2(small,.81*small),cap*.54*large,cellWidth);
  vec2 smear=vec2(at.x+.012*sin(at.y*10.+hash.y*5.),at.y+.12);
  gradient+=waterDome(smear,vec2(radius*.23,.10+.14*age),cap*flow*.33,cellWidth);
  return vec2(gradient.x,gradient.y+gradient.x*slant);
 }
 vec2 canyonPanel(vec2 uv,float slope){
  vec2 coarse=uv+vec2(.31,-.28);
  mat2 rotate=mat2(.83,.557,-.557,.83);
  vec2 fine=1.91*rotate*uv+vec2(7.1,25.2);
  vec2 thick=canyonBeadField(coarse,1.,.17*beadAirflow,slope);
  vec2 small=canyonBeadField(fine,.0,.065*beadAirflow,slope);
  vec2 gradientA=vec2(dot(thick,dFdx(coarse)),dot(thick,dFdy(coarse)));
  vec2 gradientB=vec2(dot(small,dFdx(fine)),dot(small,dFdy(fine)));
  return gradientA+.40*gradientB;
 }
 vec3 beadNormal(vec3 n,float strength){
  float top=smoothstep(.27,.88,abs(normalize(beadAxis).y));
  vec2 hood=beadP.xz*vec2(21.,18.);
  float arc=(atan(beadP.z*.49,beadP.x)*.15915494+.5)*133.;
  vec2 side=vec2(arc,beadP.y*21.);
  vec2 dh=mix(canyonPanel(side,-.80),canyonPanel(hood,.13+.69*beadAirflow),top);
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 u=cross(dy,n),v=cross(n,dx);
  float area=dot(dx,u);
  vec3 bend=sign(area)*(dh.x*u+dh.y*v)/max(abs(area),1.e-10);
  return normalize(n-strength*.77*bend/max(1.,length(bend)*5.25));
 }
`;

const active=new WeakMap();
const porscheMaps=['map','aoMap','roughnessMap','normalMap','clearcoatRoughnessMap','clearcoatNormalMap'];

export function setCanyonPaintRain(car,enabled){
 active.get(car)?.setProfile(enabled?'canyon':'base');
}

export function setForestPaintRain(car){
 active.get(car)?.setProfile('forest');
}

export function wetBodywork(car,weather,selectSurface=exteriorSurface){
 if(!car?.root)return;
 const current=active.get(car);
 if(weather!=='rain'&&weather!=='dynamic'){
  current?.restore();
  return;
 }
 if(current)return current.update;
 const amount={value:weather==='dynamic'?0:1};
 const flow={value:0},time={value:0},travel={value:0},copies=new Map(),mounted=[];
 const lateMaps=car.model==='930'?new Map():null;
 let profile='base';
 function layer(original,mesh){
  if(!original?.isMeshStandardMaterial)return original;
  const kind=selectSurface(car.model,original,mesh);
  if(kind!=='paint'&&kind!=='glass')return original;
  if(copies.has(original))return copies.get(original);
  // Only this rain scene receives an optical layer. Lamp and instrument
  // references stay linked to their original materials.
  const material=original.clone(),previous=original.onBeforeCompile,key=original.customProgramCacheKey();
  copies.set(original,material);
  lateMaps?.set(original,original.version);
  material.customProgramCacheKey=()=>key+'|rain-film-'+kind+(profile==='base'?'':'|'+profile);
  material.onBeforeCompile=function(shader,renderer){
   previous.call(this,shader,renderer);
   shader.uniforms.beadAmount=amount;
   shader.uniforms.beadAirflow=flow;
   shader.uniforms.beadTime=time;
   shader.uniforms.beadTravel=travel;
   shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nvarying vec3 beadP,beadAxis;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nbeadP=position;beadAxis=normal;');
   const flowing=kind==='paint'&&profile==='forest';
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\n'+(profile==='canyon'?canyonDroplets:droplets)+(flowing?movingPaintWater:''));
   if(flowing){
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',`
     #ifdef USE_CLEARCOAT
      vec4 flowingPaint=movingPaintLayer(clearcoatNormal);
      clearcoatNormal=normalize(mix(clearcoatNormal,flowingPaint.xyz,beadAmount));
      flowingPaint.w*=beadAmount;
      material.clearcoatRoughness=mix(material.clearcoatRoughness,.091+geometryRoughness,flowingPaint.w*.73);
      material.clearcoatF0=mix(material.clearcoatF0,vec3(.026),flowingPaint.w*.68);
     #endif
     #include <lights_fragment_begin>`);
   }else{
    const shade=kind==='paint'?'#ifdef USE_CLEARCOAT\nclearcoatNormal=beadNormal(clearcoatNormal,beadAmount);\n#endif\n':
     'normal=beadNormal(normal,.58*beadAmount);\n';
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',
     shade+'#include <lights_physical_fragment>');
   }
  };
  return material;
 }
 car.root.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const material=mesh.material;
  let next;
  if(Array.isArray(material)){
   const layers=material.map(m=>layer(m,mesh));
   next=layers.some((m,i)=>m!==material[i])?layers:material;
  }else next=layer(material,mesh);
  if(next!==material){
   mounted.push({mesh,original:material,wet:next});
   mesh.material=next;
  }
 });
 if(!copies.size)return;
 let last=null;
 function update(speed,clock,water=1){
  amount.value=water;
  // The progressive 930 loader supplies its scanned atlases after mounting.
  // Forward new map references on that rare revision rather than pausing the
  // first playable frame or replacing the wet material's reflection settings.
  if(lateMaps)for(const [original,version] of lateMaps){
   if(original.version===version)continue;
   lateMaps.set(original,original.version);
   const wet=copies.get(original),baseChanged=wet.map!==original.map;
   let changed=false;
   for(const slot of porscheMaps){
    if(wet[slot]===original[slot])continue;
    wet[slot]=original[slot];changed=true;
   }
   if(baseChanged)wet.color.copy(original.color);
   if(changed)wet.needsUpdate=true;
  }
  const now=Number.isFinite(clock)?clock:(globalThis.performance?.now?.()??Date.now())*.001;
  const dt=last===null?0:Math.max(0,Math.min(.10,now-last));
  last=now;
  const target=Math.min(1,Math.abs(Number.isFinite(speed)?speed:0)/49);
  flow.value+=(target-flow.value)*(1-Math.exp(-7*dt));
  time.value+=dt;
  // Accumulate flow rather than re-scaling elapsed time: acceleration
  // advances the existing drops and cannot make them jump to a new phase.
  travel.value+=dt*flow.value;
 }
 function restore(){
  for(const {mesh,original,wet} of mounted)if(mesh.material===wet)mesh.material=original;
  for(const material of copies.values())material.dispose();
  active.delete(car);
 }
 function setProfile(next){
  if(next===profile)return;
  profile=next;
  for(const material of copies.values())material.needsUpdate=true;
 }
 update.dispose=restore;
 active.set(car,{update,restore,setProfile});
 return update;
}
