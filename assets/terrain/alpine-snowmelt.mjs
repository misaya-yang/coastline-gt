import {buildExposure} from './exposures98.mjs';
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';

const mix=(a,b,t)=>a+(b-a)*t;
const meltStation=92;
const meltPath=t=>meltStation+16*t+1.6*Math.sin(t*9)+.70*Math.sin(t*23);
const snowBridges=[{start:1019,setback:51,bays:5}, {start:1054,setback:71,bays:4}];
const retaining={start:1640,end:1702};
const limestoneBanks=[
 {start:29,length:134,side:1,toe:16,width:69,height:14.5,skew:11,seed:3.2},
 {start:52,length:151,side:-1,toe:20,width:79,height:18.7,skew:-9,seed:6.7,runoff:true},
 {start:1689,length:86,side:-1,toe:13,width:42,height:10.8,skew:5,seed:1.9},
 {start:1725,length:73,side:1,toe:18,width:38,height:8.3,skew:-6,seed:8.4},
];

function surface(T,parent,name,material,rows){
 const positions=[],colors=[],uv=[],indices=[],width=rows[0].length;
 for(const row of rows)for(const {point,tint,tex} of row){
  positions.push(...point);colors.push(...tint);uv.push(...tex);
 }
 // Keep the upward face of draped ground strips visible from the driving cameras.
 const [a,b]=rows[0].map(p=>p.point),c=rows[1][0].point;
 const facing=(b[2]-a[2])*(c[0]-a[0])>(b[0]-a[0])*(c[2]-a[2]);
 for(let i=0;i<rows.length-1;i++)for(let j=0;j<width-1;j++){
  const q=i*width+j, n=q+width;
  if(rows[i][j].active===false||rows[i][j+1].active===false||rows[i+1][j].active===false||rows[i+1][j+1].active===false)continue;
  if(facing)indices.push(q,q+1,n,q+1,n+1,n);
  else indices.push(q,n,q+1,q+1,n,n+1);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,material);mesh.name=name;mesh.receiveShadow=true;parent.add(mesh);
 return mesh;
}

// Stepped limestone follows the hillside with cut gullies between its ribs.
// Increasing cross-section distances stay monotone, including at zero relief.
function erodedBank(T,group,stone,at,clearance,spec,low,survey){
 const {start,length,side,toe,width,height,skew,seed,runoff}=spec;
 const profile=[[0,0],[.09,.05],[.16,.12],[.182,.37],[.26,.43],[.293,.44],[.325,.64],
  [.43,.69],[.462,.83],[.53,.89],[.59,1],[.67,.96],[.80,.66],[.91,.32],[1,0]];
 const cross=low?profile.filter((_,i)=>i%2===0):profile;
 const rows=[],n=Math.ceil(length/(low?3.25:1.95));
 for(let i=0;i<=n;i++){
  const t=i/n,envelope=Math.sin(Math.PI*t)**.80;
  rows.push(cross.map(([u,step],j)=>{
   const s=start+length*t+skew*u+2.45*Math.sin(4.5*u+seed)*Math.sin(t*Math.PI);
   const fold=Math.sin(t*44-u*10+seed),joint=Math.sin(t*109+u*14+seed);
   const rift=Math.max(0,Math.sin(t*22+u*3.4+seed))**5;
   const sway=(2.3*Math.sin(t*15.8+seed)+1.05*Math.sin(t*31.7+seed))*Math.sin(Math.PI*u);
   const d=side*(toe+width*u+sway),meltProgress=(Math.abs(d)-12.3)/50.7;
   const bed=meltPath(Math.min(meltProgress,1))+Math.max(0,meltProgress-1)*7.5;
   const feeder=runoff?Math.exp(-(((s-bed)/7.7)**2)):0;
   const shape=(.78+.22*fold+.11*joint)*(1-.66*rift)*(1-.97*feeder);
   const lift=height*envelope*shape*step-.67;
   const point=at(s,d,lift),active=clearance(point[0],point[2])>3.9;
   const [x,,z]=point;
   if(survey){
    const a=survey(x-5,z-3),b=survey(x+5,z+3),c=survey(x+3,z-5),d=survey(x-3,z+5);
    const erosion=survey(x,z)-.25*(a+b+c+d);
    const weight=Math.sin(Math.PI*u)**.84*envelope;
    point[1]+=weight*Math.min(1.82,Math.max(-2.4,erosion*1.86));
   }
   const recent=.75+.11*Math.sin(t*11.2+u*18.0+seed)+.04*joint;
   const warm=.39+.22*Math.sin(t*5.8+seed);
   const fracture=([3,6,8].includes(j)?.78:1)*(1-.29*rift)*(1-.10*feeder);
   const l=recent*fracture;
   return {point,tint:[l*(.84+.13*warm),l*.893,l*(.92-.16*warm)],tex:[s*.147,lift*.141+u*width*.091],active};
  }));
 }
 const mesh=surface(T,group,'Alpine limestone / folded strata and melt gullies',stone,rows);
 mesh.geometry.userData.alpineErodedBank={start,side,rim:rows.flatMap((row,i)=>
  row.flatMap((_,j)=>i===0||i===rows.length-1||j===0||j===row.length-1?[i*row.length+j]:[]))};
 return mesh;
}

export function detailAlpineRock(material) {
 if(!material.map||!material.normalMap)return;
 const rockColor=material.map,rockNormal=material.normalMap;
 material.customProgramCacheKey=()=> 'alpine-ruptured-limestone';
 material.onBeforeCompile=shader=>{
  shader.uniforms.schistColor={value:rockColor};
  shader.uniforms.schistNormal={value:rockNormal};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 schistP,schistN;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
     schistP=(modelMatrix*vec4(position,1.)).xyz;
     schistN=normalize(mat3(modelMatrix)*normal);
   `);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    varying vec3 schistP,schistN;
    uniform sampler2D schistColor,schistNormal;
    float schistHash(vec2 p){
     vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
    }
    float schistNoise(vec2 p){
     vec2 k=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     return mix(mix(schistHash(k),schistHash(k+vec2(1.,0.)),f.x),
         mix(schistHash(k+vec2(0.,1.)),schistHash(k+1.),f.x),f.y);
    }
    vec3 schistBump(vec3 base,vec2 uv,vec2 sampled,float strength){
     vec3 ax=dFdx(-vViewPosition),ay=dFdy(-vViewPosition);
     vec2 u=dFdx(uv),v=dFdy(uv);
     vec3 a=cross(ay,base),b=cross(base,ax);
     vec3 m=a*u.x+b*v.x,n=a*u.y+b*v.y;
     float k=inversesqrt(max(1.e-7,max(dot(m,m),dot(n,n))));
     return k*mat3(m,n,vec3(0.))*vec3(sampled*2.-1.,0.)*strength;
    }
   `)
   .replace('#include <map_fragment>',`
    vec3 axis=normalize(schistN);
    vec3 tri=pow(abs(axis),vec3(5.));tri/=max(.001,tri.x+tri.y+tri.z);
    vec3 point=schistP;
    float warp=schistNoise(point.xz*.047);
    point.y+=1.1*(warp-.5)+.25*schistNoise(point.xz*.16);
    vec2 sx=vec2(point.z,point.y)*.247;
    vec2 sy=mat2(.967,.255,-.255,.967)*point.xz*.247+vec2(.28,.63);
    vec2 sz=vec2(point.x,point.y)*.247+vec2(.57,.16);
    vec3 lith=tri.x*texture2D(schistColor,sx).rgb+tri.y*texture2D(schistColor,sy).rgb+
      tri.z*texture2D(schistColor,sz).rgb;
    vec3 mineral=tri.x*texture2D(schistColor,sx*.221+.51).rgb+
      tri.y*texture2D(schistColor,sy*.221+.51).rgb+
      tri.z*texture2D(schistColor,sz*.221+.51).rgb;
    float dry=schistNoise(vec2(.083*point.x+.072*point.z,.16*point.y)+warp);
    float matrix=dot(mineral,vec3(.213,.715,.072));
    vec3 slate=mix(vec3(.68,.76,.80),vec3(1.03,.94,.78),smoothstep(.27,.72,dry));
    diffuseColor.rgb*=mix(lith,vec3(.229),.19)*slate*(.54+.99*smoothstep(.061,.326,matrix))*.81;
   `)
   .replace('#include <normal_fragment_maps>',`
    vec3 base=normal;
    float amplitude=.92*(1.-smoothstep(29.,112.,length(vViewPosition)));
    vec3 dx=schistBump(base,sx,texture2D(schistNormal,sx).xy,amplitude);
    vec3 dy=schistBump(base,sy,texture2D(schistNormal,sy).xy,amplitude);
    vec3 dz=schistBump(base,sz,texture2D(schistNormal,sz).xy,amplitude);
    normal=normalize(base+tri.x*dx+tri.y*dy+tri.z*dz);
   `);
 };
 material.needsUpdate=true;
}

async function detailSnow(T,material) {
 if(!canLoadCoastal())return;
 const [map,relief]=await Promise.all([
  coastalTexture(T,'regions/alpine2-albedo.webp',true,true),
  coastalTexture(T,'regions/alpine2-relief.webp',false,true)
 ]);
 material.map=map;
 material.customProgramCacheKey=()=> 'galibier-dirty-snow';
 material.onBeforeCompile=shader=>{
  shader.uniforms.snowRelief={value:relief};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 thawPoint;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nthawPoint=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 thawPoint;uniform sampler2D snowRelief;')
   .replace('#include <map_fragment>',`
    vec2 thawUV=(mat2(.855,.519,-.519,.855)*thawPoint.xz+vec2(.34,-.57)*thawPoint.y)*.57;
    vec3 snowGrains=texture2D(map,thawUV).rgb;
    float grit=dot(snowGrains,vec3(.2126,.7152,.0722));
    diffuseColor.rgb*=.57+.57*smoothstep(.18,.83,grit);
   `)
   .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    vec3 firn=texture2D(snowRelief,thawUV).rgb;
    roughnessFactor=mix(.61,.94,firn.b);
   `)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 tangentX=dFdx(-vViewPosition),tangentY=dFdy(-vViewPosition);
    vec2 du=dFdx(thawUV),dv=dFdy(thawUV);
    vec3 a=cross(tangentY,normal),b=cross(normal,tangentX);
    vec3 t=a*du.x+b*dv.x,v=a*du.y+b*dv.y;
    normal=normalize(normal+.34*((firn.r-.5)*t+(firn.g-.5)*v)*inversesqrt(max(1e-8,max(dot(t,t),dot(v,v)))));
   `);
 };
 material.needsUpdate=true;
}

function batchBoxes(T,group,material,name){
 const items=[],dummy=new T.Object3D(),yAxis=new T.Vector3(0,1,0),direction=new T.Vector3();
 function put(position,size,color,heading){
  dummy.position.fromArray(position);dummy.scale.fromArray(size);
  if(typeof heading==='number')dummy.rotation.set(0,heading,0);
  else dummy.quaternion.setFromUnitVectors(yAxis,heading);
  dummy.updateMatrix();items.push([dummy.matrix.clone(),new T.Color(color)]);
 }
 function beam(a,b,width,depth,color){
  direction.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const length=direction.length();
  put(a.map((x,i)=>(x+b[i])/2),[width,length,depth],color,direction.multiplyScalar(1/length));
 }
 function finish(){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,items.length);
  for(let i=0;i<items.length;i++){mesh.setMatrixAt(i,items[i][0]);mesh.setColorAt(i,items[i][1]);}
  mesh.computeBoundingSphere();mesh.name=name;mesh.receiveShadow=true;group.add(mesh);return mesh;
 }
 return {put,beam,finish};
}

// Stage beside the alpine route's existing exposure layer. Footings use the
// visible triangle sampler before scene warm-up. The module owns no road state.
export function installAlpineSnowmelt(T,parent,{track,groundY,rockMaterial,low=false}){
 if(track.circuitId!=='alpine')return null;
 const ground=groundY.rendered??groundY;
 const group=new T.Group();group.name='Col des Aiguilles / snowmelt and pass maintenance';
 const stone=rockMaterial??new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide});
 const melt=new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.58,envMapIntensity:.29});
 const snow=new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.91,envMapIntensity:.36});
 const ready=detailSnow(T,snow).catch(e=>console.warn('Optional snow surface detail unavailable',e));
 const concrete=new T.MeshStandardMaterial({roughness:.91,envMapIntensity:.42});
 const steel=new T.MeshStandardMaterial({roughness:.68,metalness:.35,envMapIntensity:.63});
 const foundation=batchBoxes(T,group,concrete,'Pass drains / headwalls and anchorage');
 const supports=batchBoxes(T,group,steel,'Snow bridges / galvanised beams and hangers');
 const clearance=(x,z)=>Math.abs(track.project(x,z).lateral)-track.width;
 const at=(s,d,lift=0)=>{
  const p=track.sample(s),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  return [x,ground(x,z)+lift,z];
 };
 const level=(s,d,y)=>{const p=at(s,d);p[1]=y;return p;};
 const vertex=(point,tint,tex)=>({point,tint,tex});
 const installRock=(s,d,len,deep,h,angle,seed)=>{
  const [x,,z]=at(s,d),az=track.sample(s).yaw+angle;
  const geometry=buildExposure(T,{x,z,az,len,deep,h,style:'glacial',seed},{ground,clearance});
  const {exposure98,...metadata}=geometry.userData;
  geometry.userData={...metadata,alpineMeltwaterExposure:{...exposure98,station:s,setback:d}};
  const mesh=new T.Mesh(geometry,stone);mesh.name='Snowmelt cut / plucked limestone '+seed;
  mesh.receiveShadow=true;group.add(mesh);
 };

 // Two opposing limestone ribs expose the bed without blocking the small
 // transverse runnel. The armoured apron widens where it meets the road drain.
 installRock(69,-28,31,20,3.8,.20,713);
 installRock(126,-31,38,22,4.9,-.22,866);
 const banks=limestoneBanks.map(spec=>erodedBank(T,group,stone,at,clearance,spec,low,groundY.alpineSample));
 const lining=[],stream=[];
 const steps=low?24:48;
 for(let i=0;i<=steps;i++){
  const t=i/steps,d=mix(-12.3,-63,t),s=meltPath(t);
  const taper=Math.sin(Math.PI*(.10+.90*t)),width=(.69+.31*Math.sin(t*11)**2)*(.61+1.08*taper);
  const spread=i===0?1.05:width,edge=.05+.10*taper;
  lining.push([-1,-.63,-.29,.33,.60,1].map((u,j)=>{
   const grit=Math.sin(t*53+u*2.4)*Math.cos(t*27-u*4.1);
   const lip=[-.074,edge,.025,.022,edge*.75,-.071][j]+.029*grit;
   const shade=[.32,.49,.21,.20,.42,.34][j]*(.85+.15*grit);
   return vertex(at(s+spread*u,d,lip),[shade,shade*.98,shade*.91],[t*8.4,.6+1.05*u]);
  }));
  const filmWidth=spread*(.08+.085*Math.sin(t*19)**2+.09*(1-t));
  const pool=.083+.063*Math.sin(t*26)**2;
  // Bedrock shelves interrupt the visible film while the runnel continues through the cut.
  const visible=!(t>.22&&t<.30||t>.52&&t<.60||t>.78&&t<.86);
  stream.push([-1,0,1].map((u,j)=>({
   ...vertex(at(s+filmWidth*u,d,.046+.012*(j===1?taper:0)),
    [pool*(j===1?1.25:1),pool*1.17,pool*1.23],[t,u]),active:visible,
  })));
 }
 surface(T,group,'Snowmelt runnel / fractured limestone apron',stone,lining);
 surface(T,group,'Snowmelt runnel / narrow water film',melt,stream);
 const sill=at(meltStation,-11.85,.035)[1];
 const mouth=-11.95,heading=track.sample(meltStation).yaw;
 foundation.put(level(meltStation,mouth,sill+.59),[.47,.19,2.38],0x807e72,heading);
 foundation.put(level(meltStation,mouth,sill-.055),[.67,.17,2.28],0x676c62,heading);
 for(const end of [-1,1]){
  foundation.put(level(meltStation+end*.97,mouth,sill+.22),[.52,.76,.45],0x737469,heading);
  foundation.beam(level(meltStation+end*1.06,mouth-.20,sill+.18),
   at(meltStation+end*1.66,mouth-2.30,.055),.37,.27,0x717368);
 }
 foundation.put(level(meltStation,mouth-.34,sill+.24),[.12,.52,1.67],0x383c37,heading);

 // These slatted supports face the slope at two staggered elevations. Uprights
 // lean into the snowfield and raking braces lead to separate downhill pads.
 for(const row of snowBridges){
  const uprights=[];
  for(let i=0;i<=row.bays;i++){
   const s=row.start+i*7.2,d=-row.setback+1.05*Math.sin(i*1.09+row.start),heading=track.sample(s).yaw;
   const foot=at(s,d,-.12),top=level(s,d-.70,foot[1]+3.64),down=at(s,d+3.8,-.06);
   uprights.push({foot,top});
   supports.beam(foot,top,.18,.21,0x7e8782);
   supports.beam(down,top,.12,.15,0x67706c);
   foundation.put(at(s,d,-.11),[.70,.57,.75],0x86867b,heading);
   foundation.put(at(s,d+3.8,-.10),[.66,.44,.58],0x86867b,heading);
  }
  const slats=low?[.25,.56,.91]:[.18,.36,.54,.72,.91];
  for(let i=1;i<uprights.length;i++){
   const a=uprights[i-1],b=uprights[i];
   for(const v of slats){
    supports.beam(a.foot.map((x,j)=>mix(x,a.top[j],v)),b.foot.map((x,j)=>mix(x,b.top[j],v)),
     .116,.146,v===.91?0x929991:0x747e79);
   }
  }
 }

 // Remnant snow occupies three narrow downhill hollows above the pass. The
 // grey, thinning margins sit within the triangulated terrain at the seam.
 const drifts=[[1024,-45,14,3.7,1.3],[1043,-57,19,4.2,2.1],[1078,-65,25,4.9,3.4],
  [97,107,-27,5.6,1.7],[113,121,-29,7.0,3.1],[162,-120,31,6.1,4.4],[185,-113,27,4.1,2.4]];
 for(const [station,offset,length,half,seed] of drifts){
  const rows=[],n=low?14:32;
  for(let i=0;i<=n;i++){
   const u=i/n,body=Math.sin(Math.PI*u);
   const w=.09+half*body**.70*(.76+.24*Math.sin(u*16+seed)**2)*(.94+.06*Math.sin(u*43+seed));
   const d=offset+u*length,s=station+u*2.5+1.8*Math.sin(u*6+seed);
   rows.push((low?[-1,-.68,-.33,.28,.67,1]:[-1,-.86,-.64,-.31,.10,.39,.65,.86,1]).map((side,j)=>{
    const edge=1-Math.abs(side);
    const round=Math.max(0,1-side*side)*body;
    const taper=Math.min(1,edge*4)*Math.min(1,body*3);
    const gravel=.054*Math.sin(i*1.47+j*1.62+seed);
    const l=.145+.42*taper+.115*round+gravel;
    const ice=.11+.16*(1-taper);
    const point=at(s+side*w,d,mix(-.046,.192,round));
    return vertex(point,[l*(1+.14*(1-taper)),l*(.93+.09*taper),l*(.99-ice+.11*taper)],[u,side]);
   }));
  }
  surface(T,group,'Upper pass / melting snow tongue',snow,rows);
 }

 // Cut stone bench under the south bend, within the drop away from the existing rail.
 const wall=[],step=low?4.4:2.2;
 for(let s=retaining.start;s<=retaining.end+step;s+=step){
  const station=Math.min(s,retaining.end),u=(station-retaining.start)/(retaining.end-retaining.start);
  const overlap=Math.sin(Math.PI*u)**.42,extent=.08+.88*overlap;
  const d=-11.4-.26*Math.sin(u*10),drop=1.70+.37*Math.cos(u*5.5);
  const points=[at(station,d+.34,-.14),at(station,d-.14,extent),
   at(station,d-.48,extent-.19),at(station,d-.88,-drop*overlap-.11)];
  wall.push(points.map((point,i)=>vertex(point,[.69-i*.058,.66-i*.053,.60-i*.046],
   [station*.21,i===3?-.70*extent:i*.023])));
  if(s>=retaining.end)break;
 }
 surface(T,group,'Southern bend / keyed limestone retaining bench',stone,wall);
 foundation.finish();supports.finish();parent.add(group);
 return {group,ready,banks,stations:{meltwater:meltStation,snowBridges:snowBridges.map(row=>row.start),retaining:{...retaining}},
  low:!!low};
}
