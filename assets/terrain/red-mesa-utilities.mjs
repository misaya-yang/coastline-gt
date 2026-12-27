import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';

const canReadScans=()=>canLoadCoastal()&&typeof Image.prototype?.addEventListener==='function';
const turn=2*Math.PI;
const mix=(a,b,t)=>a+(b-a)*t;

function shellMaterial(T,weather){
 const wet=weather==='rain';
 const m=new T.MeshStandardMaterial({color:0xb4aaa0,roughness:wet?.75:.87,metalness:.24,envMapIntensity:.48});
 m.name='Red Mesa water tank / weathered riveted steel';
 const photograph={value:null};
 m.customProgramCacheKey=()=>'mesa-water-tank-steel'+(photograph.value?'|scan':'|paint');
 m.onBeforeCompile=s=>{
  const scan=!!photograph.value;
  if(scan)s.uniforms.tankWear=photograph;
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 tankP;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\ntankP=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   varying vec3 tankP;
   ${scan?'uniform sampler2D tankWear;':''}
   float tankGrain(vec2 uv){return fract(sin(dot(uv,vec2(143.123,53.318)))*17647.276);}
   float tankPatches(vec2 p){
    vec2 i=floor(p),d=fract(p);d=d*d*(3.-2.*d);
    return mix(mix(tankGrain(i),tankGrain(i+vec2(1.,0.)),d.x),
      mix(tankGrain(i+vec2(0.,1.)),tankGrain(i+vec2(1.,1.)),d.x),d.y);
   }
   `).replace('#include <color_fragment>',`#include <color_fragment>
    float angle=atan(tankP.x,tankP.z)*.1591549431+.5;
    float h=tankP.y;
    float runoff=tankPatches(vec2(angle*147.9,.81*h));
    float oxide=tankPatches(vec2(angle*33.9,1.7*h));
    float broad=tankPatches(vec2(angle*21.4,1.26*h));
    float seam=exp(-22.*min(abs(h-13.02),abs(h-14.46)));
    float skirt=1.-smoothstep(11.6,13.10,h);
    float roof=smoothstep(15.98,16.35,h);
    float rust=clamp(.45*seam*(.34+.66*runoff)+.24*skirt+.49*smoothstep(.48,.83,.69*runoff+.31*oxide),0.,.84);
    float face=.88+.13*tankGrain(vec2(floor(angle*10.0)+1.,floor(h*.695)));
    vec3 worn=mix(vec3(1.03,1.0,.95),vec3(.54,.285,.171),rust);
    ${scan?`vec4 patina=texture2D(tankWear,vec2(angle*9.7,h*.53));
      float residue=dot(patina.rgb,vec3(.213,.715,.072));
      worn*=clamp(.81+.91*residue,.72,1.18); `:''}
    diffuseColor.rgb*=worn*face*(.89+.18*broad)*mix(vec3(1.),vec3(.79,.78,.76),roof);
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(max(roughnessFactor*.81,.63)+.17*rust${scan?'+(patina.a-.71)*.18':''},.59,.96);
   `);
 };
 const ready=canReadScans()?coastalTexture(T,'../road/galvanized-wear.webp',true,true)
  .then(t=>{photograph.value=t;m.needsUpdate=true;})
  .catch(e=>console.warn('Optional Red Mesa tower patina unavailable',e)):Promise.resolve();
 return {material:m,ready};
}

function stenciledDistrict(T){
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');
 canvas.width=640;canvas.height=144;
 const ctx=canvas.getContext('2d');
 if(!ctx)return null;
 ctx.fillStyle='#343e3c';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='900 99px Arial, sans-serif';
 ctx.fillText('RED MESA',326,78,580);
 // Break the paint with thin scrapes and chips, concentrated below seams.
 ctx.globalCompositeOperation='destination-out';
 let seed=411;
 const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<480;i++){
  ctx.globalAlpha=.29+.67*r();
  ctx.fillRect(10+620*r(),18+98*r(),.45+3.9*r()**3,.46+4.1*r()**3);
 }
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}

export function buildMesaWaterTower(T,{group,inst,pole,block,local,ground},origin,{low,weather}){
 const shell=shellMaterial(T,weather);
 const end=18.02,R=3.05,H=16.00,grade=(x,z)=>{
  const p=local(origin,x,0,z);
  return ground(p[0],p[2])-origin[1];
 };
 const utilitySteel=new T.MeshStandardMaterial({roughness:.78,metalness:.44,envMapIntensity:.55});
 const poured=new T.MeshStandardMaterial({roughness:.92,metalness:0});
 const metal='round';
 // Circular bottom shell carries the load to the four steel legs. Courses
 // are subtly lapped, with a low conical roof, boss and breather.
 const courses=[
  [.11,10.79],[.57,10.83],[1.08,10.98],[1.64,11.21],[2.05,11.56],[2.44,11.98],
  [2.74,12.39],[2.96,12.60],[R,12.72],[R,12.98],[R+.026,13.02],[R+.026,13.09],
  [R,13.14],[R,14.39],[R+.025,14.43],[R+.025,14.49],[R,14.53],[R,15.86],
  [R+.074,15.92],[R+.084,H],[R+.073,H+.06],[2.96,H+.12],[1.53,17.03],
  [.40,17.72],[.14,17.82],[.06,17.84]
 ];
 const surface=new T.LatheGeometry(courses.map(p=>new T.Vector2(...p)),low?38:64);
 const tank=new T.Mesh(surface,shell.material);
 tank.name='Red Mesa tank / curved riveted shell and conical cap';
 tank.position.set(...origin.slice(0,3));tank.rotation.y=origin[3];
 tank.castShadow=tank.receiveShadow=true;
 group.add(tank);
 const ring=new T.TorusGeometry(R+.019,.027,low?4:7,low?40:60);
 for(const h of [12.65,13.04,14.46,15.93]){
  const radius=h<12.7?2.984/(R+.019):1;
  inst('Water tower / continuous lap rings',ring,utilitySteel,...local(origin,0,h,0),radius,radius,1,origin[3],0x8e8174,Math.PI/2);
 }
 const rivet=new T.SphereGeometry(.027,6,4);
 const rivetColor=0xa6988a;
 const angular=low?26:48;
 for(const h of [12.88,13.11,14.51,15.81])for(let i=0;i<angular;i++){
  const a=(i+.5)*turn/angular;
  inst('Water tower / riveted laps',rivet,utilitySteel,...local(origin,R*Math.cos(a),h,R*Math.sin(a)),1,1,1,origin[3],rivetColor);
 }
 for(let face=0;face<10;face++){
  const a=face*turn/10+.12;
  const p=[Math.cos(a),Math.sin(a)];
  pole('Water tower / vertical plate laps',utilitySteel,origin,[R*p[0],12.95,R*p[1]],[R*p[0],15.91,R*p[1]],.032,0x998a7c);
  if(!low)for(let k=0;k<11;k++){
   const h=13.17+k*.231;
   inst('Water tower / riveted laps',rivet,utilitySteel,...local(origin,R*p[0],h,R*p[1]),1,1,1,origin[3],rivetColor);
  }
 }
 const vertices=[[1,1],[1,-1],[-1,-1],[-1,1]];
 const channels='Water tower / rolled steel and plates',pipes='Water tower / cylindrical steelwork';
 const steel=(a,b,width,color,depth=width,shape='box')=>
  pole(shape===metal?pipes:channels,utilitySteel,origin,a,b,width,color,depth,shape);
 for(const [a,b] of vertices){
  const x=a*2.78,z=b*2.78,foot=grade(x,z),leg=[a*2.182,12.92,b*2.182];
  inst('Water tower / embedded piers',metal,poured,...local(origin,x,foot-.12,z),.94,.67,.94,origin[3],0xa39681);
  block(channels,utilitySteel,origin,x,foot+.246,z,.51,.087,.50,0x79726a);
  steel([x-a*.08,foot+.245,z], [leg[0]-a*.08,leg[1],leg[2]],.095,0x6c6259,.255);
  steel([x+a*.08,foot+.245,z], [leg[0]+a*.08,leg[1],leg[2]],.095,0x6c6259,.255);
  steel([x,foot+.244,z],leg,.183,0x857567,.061);
  for(const y of [1.08,5.95,10.92]){
   const p=y/12.92,px=mix(x,leg[0],p),pz=mix(z,leg[2],p);
   block(channels,utilitySteel,origin,px,y,pz,.255,.34,.172,0x796b5b);
  }
 }
 for(let i=0;i<4;i++){
  const [a,b]=vertices[i],[c,d]=vertices[(i+1)%4];
  const v=(j,k,h,shift=0)=>{
   const r=mix(2.78,2.182,h/12.92);
   return [j*r+shift,h,k*r];
  };
  for(const [lo,hi] of [[1.08,5.95],[5.95,10.92]]){
   steel(v(a,b,lo),v(c,d,hi),.041,0x61574c,.041,metal);
   steel(v(c,d,lo,-.026),v(a,b,hi,-.026),.041,0x685f57,.041,metal);
   steel(v(a,b,hi),v(c,d,hi),.115,0x6f645b,.143);
  }
 }
 // Bottom service riser, flange collars and a separate lower overflow downpipe.
 const riserY=grade(.31,0);
 steel([.31,riserY-.22,0],[.31,10.95,0],.32,0x8e8274,.32,metal);
 for(const y of [riserY+.55,4.34,8.12,10.59]){
  inst(pipes,metal,utilitySteel,...local(origin,.31,y,0),.44,.105,.44,origin[3],0x756859);
 }
 const pipeX=-2.87,pipeZ=.92,exit=grade(pipeX,pipeZ);
 const cascade=[[pipeX,15.11,pipeZ],[-3.25,15.11,pipeZ],[-3.47,14.89,pipeZ],[-3.47,exit+.93,pipeZ],[-3.68,exit+.65,pipeZ],[-3.92,exit+.63,pipeZ]];
 for(let i=1;i<cascade.length;i++)steel(cascade[i-1],cascade[i],.14,0x746858,.14,metal);
 // A walkable maintenance ring and its handrail are reached by the enclosed ladder.
 const walkwayY=12.68,walkway=new T.LatheGeometry(
   [[2.91,-.045],[3.65,-.045],[3.65,.045],[2.91,.045],[2.91,-.045]].map(p=>new T.Vector2(...p)),low?30:54
 );
 inst('Water tower / raised inspection gallery',walkway,utilitySteel,...local(origin,0,walkwayY,0),1,1,1,origin[3],0x79746a);
 const rail=new T.TorusGeometry(3.629,.026,low?4:6,low?32:60);
 for(const y of [walkwayY+.44,walkwayY+.89]){
  inst('Water tower / gallery handrails',rail,utilitySteel,...local(origin,0,y,0),1,1,1,origin[3],0x787369,Math.PI/2);
 }
 for(let i=0;i<18;i++){
  const a=i*turn/18,x=Math.cos(a)*3.61,z=Math.sin(a)*3.61;
  steel([x,walkwayY,z],[x,walkwayY+.91,z],.038,0x756c60,.038,metal);
 }
 const ladderX=1.10,ladderZ=-3.48,bottom=grade(ladderX,ladderZ)+.11;
 for(const side of [-1,1]){
  const x=ladderX+side*.255;
  steel([x,bottom,ladderZ],[x,13.76,ladderZ],.039,0x797568,.05);
 }
 for(let y=bottom+.23;y<13.59;y+=.305)
  steel([ladderX-.248,y,ladderZ],[ladderX+.248,y,ladderZ],.025,0x77716a,.025,metal);
 for(let y=4.22;y<12.5;y+=1.21){
  const points=Array.from({length:8},(_,i)=>{
   const a=i*Math.PI/7;
   return [ladderX+Math.cos(a)*.475,y,ladderZ-.60*Math.sin(a)];
  });
  for(let i=1;i<points.length;i++)steel(points[i-1],points[i],.028,0x80766a);
 }
 for(const a of [.50,1.57,2.64]){
  const x=ladderX+Math.cos(a)*.475,z=ladderZ-.60*Math.sin(a);
  steel([x,4.22,z],[x,12.43,z],.027,0x72665b);
 }
 steel([0,17.795,0],[0,end+.28,0],.104,0x887a70,.104,metal);
 inst(pipes,metal,utilitySteel,...local(origin,0,end+.30,0),.30,.083,.30,origin[3],0x877d6f);
 const decal=stenciledDistrict(T);
 if(decal){
  const p=[],uv=[],indices=[],segments=18;
  for(let i=0;i<=segments;i++){
   const t=i/segments,a=2.83+(t-.5)*1.57;
   for(const y of [13.42,14.28]){
    p.push(Math.sin(a)*(R+.007),y,Math.cos(a)*(R+.007));
    uv.push(t,y>14?1:0);
   }
   if(i<segments){const q=i*2;indices.push(q,q+1,q+2,q+2,q+1,q+3);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const ink=new T.MeshStandardMaterial({map:decal,alphaTest:.48,roughness:.89,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
  const stencil=new T.Mesh(g,ink);
  stencil.name='Water tower / original district paint stencil';
  stencil.position.copy(tank.position);stencil.rotation.copy(tank.rotation);
  stencil.receiveShadow=true;
  group.add(stencil);
 }
 return shell.ready;
}

// A route-aligned distribution feeder. Both ends of every catenary attach
// to the groove of a rendered pin insulator or to terminal hardware.
function mesaServicePoles(atS,track,ground,local){
 const poles=[];
 const terminal=track.length-34;
 for(let s=10,i=0;s<=terminal;s+=55+9*Math.sin(++i*1.78)){
  const o=atS(s,13.8+1.5*Math.sin(.011*s+.77));
  o[1]=ground(o[0],o[2]);
  const h=8.13+.48*Math.sin(i*1.80)+.29*Math.sin(3+i*.42);
  const arm=[-.925,0,.925],groove=h-.39;
  poles.push({s,o,h,groove,arm,ends:arm.map(x=>local(o,x,groove,0)),neutral:local(o,-.14,h-1.78,0)});
 }
 return poles;
}

export function mesaConductor(a,b,amount,count=15){
 const dx=b[0]-a[0],dz=b[2]-a[2],span=Math.hypot(dx,dz);
 if(span<.01)return Array.from({length:count+1},(_,i)=>a.map((x,j)=>mix(x,b[j],i/count)));
 const tension=span*span/(8*Math.max(.18,amount));
 const swing=Math.min(.19,.032*amount);
 return Array.from({length:count+1},(_,i)=>{
  if(i===0)return a;
  if(i===count)return b;
  const t=i/count,u=t-.5;
  const slope=tension*(Math.cosh(u*span/tension)-Math.cosh(.5*span/tension));
  const wind=Math.sin(Math.PI*t)*swing;
  return [mix(a[0],b[0],t)+dz/span*wind,mix(a[1],b[1],t)+slope,mix(a[2],b[2],t)-dx/span*wind];
 });
}

function poleTimber(T,weather){
 const material=new T.MeshStandardMaterial({color:0xc2ad96,roughness:weather==='rain'?.81:.91,metalness:0,envMapIntensity:.36});
 material.name='Desert distribution / weathered treated wood';
 material.customProgramCacheKey=()=>'mesa-pole-grain';
 material.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   #ifdef USE_MAP
    vec3 fibre=texture2D(map,vec2(vMapUv.y*4.9, vMapUv.x*.83)).rgb;
    float grain=dot(fibre,vec3(.2126,.7152,.0722));
    diffuseColor.rgb*=.67+.71*grain;
   #endif
  `);
 };
 const ready=canReadScans()?coastalTexture(T,'bayin/shelter-timber.webp',true,true)
  .then(map=>{material.map=map;material.needsUpdate=true;})
  .catch(e=>console.warn('Optional Red Mesa timber grain unavailable',e)):Promise.resolve();
 return {material,ready};
}

export function buildMesaDistribution(T,{atS,track,inst,pole,block,bar,local,ground},{low,weather}){
 const wood=poleTimber(T,weather),timber=wood.material;
 const fast=new T.MeshStandardMaterial({roughness:.85,metalness:.42,envMapIntensity:.38});
 const porcelain=new T.MeshStandardMaterial({roughness:.24,metalness:0,envMapIntensity:.63});
 const wire=new T.MeshStandardMaterial({color:0x817a70,roughness:.83,metalness:.29,envMapIntensity:.32});
 // At 6–10 m above grade these 19 mm lines are thinner than the
 // projected solar disc. Rasterising them at 37 mm produces dashed shadows.
 wire.userData.subpixelShadow=true;
 const tapered=new T.CylinderGeometry(.318,.50,1,low?9:13,4);
 const pin=new T.LatheGeometry([[.025,-.105],[.058,-.098],[.071,-.064],[.054,-.034],[.091,-.024],
  [.094,.004],[.063,.013],[.066,.023],[.089,.030],[.082,.064],[.047,.084],[.005,.088]]
  .map(p=>new T.Vector2(...p)),low?8:15);
 const poles=mesaServicePoles(atS,track,ground,local);
 const shelf=track.branchById?.get('painted-shelf');
 // Grade is evaluated at intermediate anchors. It prevents sag burying a
 // span in the rocky outside of a folded curve.
 for(let i=1;i<poles.length;i++){
  const a=poles[i-1],b=poles[i];
  const paths=mesaConductor(a.ends[1],b.ends[1],1.42,8);
  let lift=0;
  for(const p of paths)lift=Math.max(lift,ground(p[0],p[2])+5.65-p[1]);
  // The neutral hangs below the phases. At both split-road crossings its
  // clearance is measured from the gravel crown, not the excavated subgrade.
  if(shelf&&a.s<=shelf.end&&b.s>=shelf.start){
   const span=Math.hypot(a.o[0]-b.o[0],a.o[2]-b.o[2]);
   for(const [x,y,z] of mesaConductor(a.neutral,b.neutral,1.18*(span/58)**2,32)){
    const hit=shelf.project(x,z);
    if(hit.distance<hit.width+2)lift=Math.max(lift,shelf.surfaceY(hit.s,hit.lateral)+5.77-y);
   }
  }
  const raise=Math.min(lift,2.45);
  if(raise>.015)for(const p of [a,b]){
   p.h+=raise;p.groove+=raise;
   p.ends=p.arm.map(x=>local(p.o,x,p.groove,0));p.neutral=local(p.o,-.14,p.h-1.78,0);
  }
 }
 for(let i=0;i<poles.length;i++){
  const p=poles[i],{o,h,groove,arm}=p;
  const diameter=.29+.033*Math.sin(2.21*i),woodTone=[0x88735f,0x927d68,0x7c6a57,0xa29482][i%4];
  inst('Distribution feeder / tapered treated wood',tapered,timber,...local(o,0,(h-.62)/2,0),diameter,h+.62,diameter,o[3],woodTone);
  block('Distribution feeder / bolted crossarms',timber,o,0,h-.57,0,2.37,.155,.139,woodTone);
  for(const side of [-1,1]){
   pole('Distribution feeder / galvanized diagonal stay',fast,o,[0,h-1.09,0],[side*.78,h-.614,0],.039,0x9e9583);
   pole('Distribution feeder / galvanized diagonal stay',fast,o,[0,h-1.06,-.034],[side*.76,h-.621,-.034],.033,0x83776d);
  }
  for(const x of arm){
   pole('Distribution feeder / pin bolts',fast,o,[x,h-.587,0],[x,groove-.052,0],.043,0x8a8376);
   inst('Distribution feeder / pin insulators',pin,porcelain,...local(o,x,groove,0),1,1,1,o[3],i%2?0x60504b:0x5a4b42);
  }
  inst('Distribution feeder / pin insulators',pin,porcelain,...p.neutral, .82,.76,.82,o[3],0x746354);
  pole('Distribution feeder / neutral support pin',fast,o,[0,h-1.83,0],[-.17,h-1.86,0],.043,0x746d61);
  // Attach a dead-end and guy to the whole pole at prominent direction changes.
  const bend=i>0&&i<poles.length-1?
   Math.cos(poles[i+1].o[3]-poles[i-1].o[3]):1;
  if(i===0||i===poles.length-1||bend<.67){
   const a=local(o,3.1,.15,(i===0?-1:1)*1.72),b=local(o,-.03,h-1.38,0);
   a[1]=ground(a[0],a[2])+.09;
   bar('Distribution feeder / anchored guy cables',wire,a,b,.023,0x817b70,.023,'round');
   const toe=local(o,3.1,0,(i===0?-1:1)*1.72);
   toe[1]=a[1]-.019;
   inst('Distribution feeder / buried guy anchors','slab',fast,...toe,.32,.22,.32,o[3],0x8b8074);
  }
  if(i===2||i===17||i===33){
   const top=h-1.05,side=i===17?-1:1;
   const pos=local(o,side*.43,top-.57,.068);
   inst('Distribution feeder / oil transformers','round',fast,...pos,.43,.83,.44,o[3],0x827d71);
   inst('Distribution feeder / clamped transformer lids','slab',fast,...local(o,side*.43,top-.12,.068),.474,.087,.484,o[3],0x969187);
   pole('Distribution feeder / service branch drops',wire,o,[side*.9,groove,-.055],[side*.43,top-.10,.061],.027,0x5d574e,.027,'round');
   pole('Distribution feeder / protective ground straps',fast,o,[side*.155,.13,0],[side*.155,top-.64,0],.028,0x8b7969);
  }
  if(i===0)continue;
  const prev=poles[i-1];
  for(let phase=0;phase<4;phase++){
   const a=phase===3?prev.neutral:prev.ends[phase],b=phase===3?p.neutral:p.ends[phase];
   const L=Math.hypot(a[0]-b[0],a[2]-b[2]),sag=(L/58)**2*(phase===3?1.18:1.44);
   const line=mesaConductor(a,b,sag,low?10:16);
   const d=phase===3?.019:.0185;
   for(let j=1;j<line.length;j++)
    bar('Distribution feeder / sagged conductors',wire,line[j-1],line[j],d,i%3?0x817a6e:0x776b61,d,'round');
  }
 }
 return wood.ready;
}
