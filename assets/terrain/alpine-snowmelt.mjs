import {installFirnCuts} from './alpine-cirques/firn-cuts.mjs';
import {alpineBedProjection} from './alpine-schist/projection.mjs';
import {buildExposure} from './exposures98.mjs';
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {buildAlpineRetaining} from './alpine-retaining.mjs';

export {surface as alpineSurface,batchBoxes as alpineFrames};

const mix=(a,b,t)=>a+(b-a)*t;
const meltStation=92;
const meltPath=t=>meltStation+16*t+1.6*Math.sin(t*9)+.70*Math.sin(t*23);
const pastureSides=[13.6,53];
export function alpinePastureRunoff(t,extend=false){
 const outlet=extend?7990:1878;
 return [outlet+14*t+2*Math.sin(t*8)+.62*Math.sin(t*29),mix(...pastureSides,t)];
}
const snowBridges=[{start:1019,setback:51,bays:5}, {start:1054,setback:71,bays:4}];
const retaining={start:1640,end:1702};
const stoneWalls=[
 {name:'Northern rise / dry-stacked headwall',start:806,end:841,side:1,setback:12.5,height:1.18},
 {name:'Southern bend / keyed limestone retaining bench',...retaining,side:-1,setback:11.65,height:1.04},
 {name:'Return pasture / lime and schist shoulder wall',start:1890,end:1928,side:1,setback:11.8,height:.93},
];
const classicBanks=[
 {start:18,length:138,side:1,toe:13,width:59,height:12.0,skew:11,seed:3.2,unit:'flysch'},
 {start:45,length:158,side:-1,toe:18,width:76,height:18.7,skew:-9,seed:6.7,unit:'limestone',runoff:true},
 {start:450,length:74,side:1,toe:17,width:24,height:4.9,skew:13,seed:2.5,unit:'limestone',
  spine:[-231,232,-192,198]},
 {start:843,length:117,side:-1,toe:24,width:71,height:18.6,skew:-14,seed:8.2,unit:'flysch'},
 {start:1433,length:102,side:1,toe:17,width:63,height:11.4,skew:9,seed:7.7,unit:'limestone'},
 {start:1689,length:86,side:-1,toe:13,width:42,height:10.8,skew:5,seed:1.9,unit:'flysch'},
 {start:1725,length:73,side:1,toe:18,width:38,height:8.3,skew:-6,seed:8.4,unit:'limestone'},
];
// Shallow late-season snow follows distinct folds below each cold ridge.
// A fan of small neighboring banks reads as separate drift remnants.
const traverseDrifts=[
 [1487,-26,-38,5.5,2.5], [1533,23,40,3.8,3.9], [1587,-30,-24,3.5,5.1],
 [1939,17,47,7.0,1.1], [1976,23,31,6.2,3.6], [2041,-33,-49,7.0,5.2],
 [2377,26,35,4.1,3.2], [2422,-27,-39,5.2,7.0], [2490,-46,-52,6.5,1.5],
 [5226,-21,-30,5.1,2.9], [5314,-40,-28,5.2,1.3],
 [5672,23,49,7.8,3.9], [5734,-21,-47,5.2,1.8],
 [6083,22,37,5.4,2.1], [6144,49,33,4.7,7.5],
 [6508,-48,-18,4.6,7.1],
];
const lateFirn=[
 // Centre of the downhill edge, setback, run uphill, width and deposition phase.
 [6375,32,13.5,2.1,6.4],[6389,44,17.8,2.8,1.3],
 [6405,50,8.9,1.5,7.1],[6411,47,11.2,2.2,4.3],
];
const grandBanks=[
 {start:1916,length:156,side:1,toe:24,width:66,height:6.2,skew:15,seed:5.1,unit:'moraine'},
 {start:1950,length:89,side:-1,toe:18,width:46,height:5.2,skew:-10,seed:2.6,unit:'quartzite'},
 {start:2368,length:171,side:-1,toe:23,width:75,height:18.5,skew:29,seed:9.4,unit:'quartzite',jointed:true},
 {start:2417,length:92,side:1,toe:18,width:51,height:8.3,skew:-9,seed:7.5,unit:'flysch'},
 {start:2768,length:111,side:1,toe:18,width:55,height:9.6,skew:-12,seed:5.3,unit:'limestone'},
 {start:3320,length:118,side:1,toe:22,width:59,height:9.2,skew:12,seed:3.1,unit:'flysch',jointed:true},
 {start:3784,length:116,side:1,toe:23,width:62,height:7.2,skew:-18,seed:8.2,unit:'moraine'},
 {start:4437,length:167,side:-1,toe:17,width:71,height:13.4,skew:11,seed:9.3,unit:'flysch'},
 {start:4562,length:103,side:1,toe:19,width:51,height:10.5,skew:-15,seed:5.8,unit:'limestone'},
 {start:4697,length:138,side:1,toe:23,width:58,height:15,skew:13,seed:2.7,unit:'limestone'},
 {start:5141,length:149,side:-1,toe:18,width:62,height:15.4,skew:-12,seed:6.8,unit:'quartzite',jointed:true},
 {start:5200,length:137,side:1,toe:24,width:67,height:9.5,skew:26,seed:4.5,unit:'flysch',jointed:true},
 {start:5521,length:129,side:-1,toe:22,width:49,height:10.8,skew:8,seed:2.2,unit:'flysch'},
 {start:5629,length:156,side:-1,toe:24,width:50,height:8.7,skew:-14,seed:3.6,unit:'quartzite',jointed:true},
 {start:5653,length:122,side:1,toe:21,width:70,height:11.8,skew:19,seed:5.6,unit:'quartzite',jointed:true},
 {start:6089,length:111,side:1,toe:26,width:59,height:9.1,skew:15,seed:3.7,unit:'flysch'},
 {start:6094,length:132,side:-1,toe:19,width:72,height:14.1,skew:-18,seed:6.9,unit:'quartzite',jointed:true},
 {start:6450,length:152,side:-1,toe:17,width:61,height:14.4,skew:-8,seed:2.9,unit:'limestone',jointed:true},
 {start:6527,length:115,side:1,toe:24,width:63,height:7.8,skew:17,seed:6.3,unit:'moraine'},
 {start:7005,length:152,side:-1,toe:21,width:58,height:10.3,skew:-24,seed:2.9,unit:'flysch',jointed:true},
 {start:7108,length:106,side:-1,toe:19,width:51,height:8.6,skew:-6,seed:1.7,unit:'flysch'},
 {start:7435,length:167,side:1,toe:19,width:77,height:5.4,skew:21,seed:3.9,unit:'moraine'},
 {start:7644,length:121,side:-1,toe:20,width:72,height:5.8,skew:-16,seed:4.9,unit:'moraine'},
 {start:8160,length:112,side:1,toe:19,width:52,height:5.2,skew:-19,seed:9.1,unit:'moraine'},
];
// Fraction across, height above grade. Profile stations cluster at the bedding
// contacts so the bench and next riser occupy different parts of the hillside.
const beds={
 limestone:[[0,0],[.08,.04],[.15,.10],[.174,.37],[.25,.42],[.29,.41],[.319,.68],
   [.46,.72],[.485,.87],[.57,.87],[.616,1],[.69,.94],[.80,.63],[.91,.29],[1,0]],
 flysch:[[0,0],[.09,.06],[.152,.11],[.181,.24],[.255,.31],[.291,.47],[.354,.48],
   [.42,.56],[.46,.70],[.53,.74],[.574,.94],[.638,.99],[.737,.76],[.906,.24],[1,0]],
 quartzite:[[0,0],[.08,.03],[.16,.08],[.204,.18],[.245,.55],[.29,.61],[.34,.54],
   [.41,.71],[.446,.91],[.52,1],[.604,.87],[.697,.70],[.75,.69],[.89,.26],[1,0]],
 moraine:[[0,0],[.09,.08],[.156,.24],[.201,.38],[.258,.61],[.328,.69],[.407,.9],
   [.46,1],[.55,.93],[.61,.78],[.695,.53],[.75,.48],[.803,.34],[.919,.13],[1,0]],
};
// Exposed banks still need scree at the toe and vegetation between beds.
// Keep these as vertex data on the same mesh, independent of its LOD.
const bedsTint={limestone:[.81,.76,.68],flysch:[.58,.65,.66],quartzite:[.70,.74,.72],moraine:[.64,.60,.50]};
const weatheredTint=[.66,.57,.43];
function clamp01(x){return Math.max(0,Math.min(1,x));}
function blendRamp(a,b,x){const t=clamp01((x-a)/(b-a));return t*t*(3-2*t);}

function surface(T,parent,name,material,rows,stripRows=0){
 const positions=[],colors=[],uv=[],indices=[],width=rows[0].length;
 const tintSize=rows[0][0].tint.length;
 for(const row of rows)for(const {point,tint,tex} of row){
  positions.push(...point);colors.push(...tint);uv.push(...tex);
 }
 // Keep the upward face of draped ground strips visible from the driving cameras.
 const [a,b]=rows[0].map(p=>p.point),c=rows[1][0].point;
 const facing=(b[2]-a[2])*(c[0]-a[0])>(b[0]-a[0])*(c[2]-a[2]);
 for(let i=0;i<rows.length-1;i++)for(let j=0;j<width-1;j++){
  if(stripRows&&(i+1)%stripRows===0)continue;
  const q=i*width+j, n=q+width;
  if(rows[i][j].active===false||rows[i][j+1].active===false||rows[i+1][j].active===false||rows[i+1][j+1].active===false)continue;
  if(facing)indices.push(q,q+1,n,q+1,n+1,n);
  else indices.push(q,n,q+1,q+1,n,n+1);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,tintSize));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,material);mesh.name=name;mesh.receiveShadow=true;parent.add(mesh);
 return mesh;
}

function firnPockets(T,group,material,at,ground,clearance,low){
 for(const [station,offset,run,width,seed] of lateFirn){
  const rows=[],n=Math.ceil(run/(low?.83:.51)),across=low?10:17;
  for(let i=0;i<=n;i++){
   const t=i/n,creep=Math.sin(Math.PI*t)**.53;
   const s=station+5.1*t+1.22*Math.sin(t*5.3+seed);
   const d=offset+t*run;
   const flutes=.69+.17*Math.sin(8.8*t+seed)+.10*Math.sin(19.2*t-seed);
   const lip=creep*flutes;
   const gutter=1-.39*Math.exp(-(((t-.23)/.075)**2));
   const row=[];
   for(let j=0;j<=across;j++){
    const u=2.38*(j/across-.5),x=u*width;
    const base=at(s+x,d);
    const slope=Math.hypot(ground(base[0]+.51,base[2])-ground(base[0]-.51,base[2]),
     ground(base[0],base[2]+.51)-ground(base[0],base[2]-.51))/1.02;
    const dirt=.68*Math.sin(23*t-4.1*u+seed)*Math.cos(7.7*u-4.8*t)+.32*Math.cos(37*t+8.9*u);
    const meltLine=(lip*gutter-Math.abs(u-.064*Math.sin(13*t+seed)))+.127*dirt*creep;
    const exposure=1-blendRamp(.86,1.22,slope);
    const fill=blendRamp(-.071,.152,meltLine)*Math.min(1,creep*1.85)*exposure;
    const cover=clamp01(fill*(1-.54*blendRamp(.24,.93,dirt)*(1-.59*fill)));
    // Drape the thin granular edge over the existing floor, including the
    // narrow dirt islands. No rigid ramp or steepness-cut triangle boundary.
    const pebble=blendRamp(.09,.79,cover);
    base[1]+=.019+.061*pebble+.008*dirt;
    const snowTone=.20+.34*pebble+.057*dirt;
    const a=clamp01(cover*.98);
    row.push({point:base,tint:[snowTone*(1.02-.045*pebble),snowTone*(.94+.045*pebble),
     snowTone*(.83+.19*pebble),a],tex:[t,u],active:clearance(base[0],base[2])>6.4});
   }
   rows.push(row);
  }
  const mesh=surface(T,group,'High traverse / thin firn and scree transition',material,rows);
  mesh.geometry.userData.meltPocket={station,offset,run,width,seed};
 }
}

// Stepped limestone follows the hillside with cut gullies between its ribs.
// Increasing cross-section distances stay monotone, including at zero relief.
function erodedBank(T,group,stone,at,clearance,spec,low,survey,ground){
 const {start,length,side,toe,width,height,skew,seed,runoff,unit,jointed,spine}=spec;
 const profile=beds[unit];
 const cross=low?profile.filter((_,i)=>i%2===0||i===3||i===9):profile;
 const rows=[],n=Math.ceil(length/(low?5.7:3.15));
 const mineralColor=bedsTint[unit];
 for(let i=0;i<=n;i++){
  const t=i/n,envelope=Math.sin(Math.PI*t)**.80;
  rows.push(cross.map(([u,step])=>{
   const s=start+length*t+skew*u+3.5*Math.sin(4.5*u+seed)*Math.sin(t*Math.PI);
   const fold=Math.sin(t*16-u*8+seed),joint=Math.sin(t*112+u*14+seed);
   const fault=t+.18*u+.019*Math.sin(7*u+seed);
   const first=1-blendRamp(.008,.043,Math.abs(fault-.34)),second=1-blendRamp(.009,.051,Math.abs(fault-.74));
   const rift=Math.max(first,.85*second);
   const slip=blendRamp(.34,.37,fault)-.73*blendRamp(.74,.77,fault);
   const edge=Math.sin(Math.PI*u);
   const sway=(2.3*Math.sin(t*15.8+seed)+1.05*Math.sin(t*31.7+seed)+4.2*slip)*edge;
   const d=side*(toe+width*u+sway),meltProgress=(Math.abs(d)-12.3)/50.7;
   const bed=meltPath(Math.min(meltProgress,1))+Math.max(0,meltProgress-1)*7.5;
   const feeder=runoff?Math.exp(-(((s-bed)/7.7)**2)):0;
   const shape=(.87+.16*fold+.083*joint)*(1-.58*rift)*(1-.97*feeder);
   const clipped=Math.max(0,Math.sin(t*39+seed*3.7-u*3.4))**2;
   const pluck=jointed?Math.sin(t*27+3*u+seed)*Math.cos(t*29-u*10+seed*3)*edge*envelope:0.;
   const angular=jointed?(Math.abs(pluck)**.53*Math.sign(pluck))*Math.min(height*.33,3.1):0.;
   const lift=height*envelope*shape*step-.67-(1.9+2.6*clipped)*rift*edge*envelope+angular;
   let point;
   if(spine){
    // Inside the first hairpin the road normals meet before the crest.
    // Extrude along the rib between the two arms instead, with a separate
    // taper across it. Rows never pass the bend centre or fold underneath.
    const [ax,az,bx,bz]=spine,dx=bx-ax,dz=bz-az;
    const along=(width*(u-.5)*(.60+.40*envelope)+sway*.20-1.4*t)/Math.hypot(dx,dz);
    const x=ax+dx*t-dz*along,z=az+dz*t+dx*along;
    point=[x,ground(x,z)+lift,z];
   }else point=at(s,d,lift);
   const active=clearance(point[0],point[2])>(jointed?4.6:3.9);
   if(start===1916){
    // The adjacent high arm is visible from below. Seat its old upturned
    // lip in the regraded hillside before it meets the retaining gallery.
    const [x,,z]=point;
    point[1]-=7.8*blendRamp(-42,4,x)*(1-blendRamp(567,600,z));
   }
   const [x,,z]=point;
   if(survey){
    const a=survey(x-5,z-3),b=survey(x+5,z+3),c=survey(x+3,z-5),d=survey(x-3,z+5);
    const erosion=survey(x,z)-.25*(a+b+c+d);
    const weight=edge**.84*envelope*(1-.57*rift);
    point[1]+=weight*Math.min(2.1,Math.max(-2.6,erosion*1.74));
   }
   const recent=.96+.15*Math.sin(t*11.2+u*18.0+seed)+.07*joint;
   const fracture=(1-.46*rift)*(1-.12*feeder);
   const talus=1-blendRamp(.085,.33,u);
   return {point,tint:mineralColor.map((c,k)=>recent*fracture*mix(c,weatheredTint[k],talus)),
    tex:[s*.147,lift*.141+u*width*.091],active};
  }));
 }
 const mesh=surface(T,group,'Alpine '+unit+' / folded strata and melt gullies',stone,rows);
 mesh.geometry.userData.alpineErodedBank={start,side,unit,rim:rows.flatMap((row,i)=>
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
    ${alpineBedProjection}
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
    point.y+=1.6*(warp-.5)+.51*schistNoise(point.xz*.16);
    vec2 bedX,bedY,bedZ;
    vec3 crust=alpineBed(schistP,bedX,bedY,bedZ);
    vec2 sx=mat2(.76,.65,-.65,.76)*point.zy*.226;
    vec2 sy=mat2(.967,.255,-.255,.967)*point.xz*.217+vec2(.28,.63);
    vec2 sz=mat2(.62,-.78,.78,.62)*point.xy*.229+vec2(.57,.16);
    vec3 lith=tri.x*texture2D(schistColor,sx).rgb+tri.y*texture2D(schistColor,sy).rgb+
      tri.z*texture2D(schistColor,sz).rgb;
    vec3 mineral=tri.x*texture2D(schistColor,bedX).rgb+
      tri.y*texture2D(schistColor,bedY).rgb+
      tri.z*texture2D(schistColor,bedZ).rgb;
    float strike=.111*point.x+.068*point.z;
    float dip=.58*point.y+.091*point.x-.14*point.z;
    float dry=schistNoise(vec2(strike*.57,dip*.27)+warp);
    float cleavage=schistNoise(vec2(strike*.91,dip*1.7)+vec2(warp*.73,dry*.32));
    float joints=schistNoise(vec2(strike*3.85,dip*.49)+vec2(warp,dry));
    float cement=schistNoise(vec2(strike*.64,dip*.49)+vec2(6.,21.));
    float fractured=smoothstep(.32,.61,cleavage)*smoothstep(.41,.74,joints)*smoothstep(.39,.67,cement);
    float matrix=dot(mineral,vec3(.213,.715,.072));
    vec3 slate=mix(vec3(.68,.76,.80),vec3(1.03,.94,.78),smoothstep(.27,.72,dry));
    vec3 bedColor=mix(lith,vec3(.197),.13)*slate*(.60+.91*smoothstep(.061,.326,matrix));
    vec3 weatheredVein=mix(vec3(.72,.79,.81),vec3(1.15,1.04,.90),smoothstep(.28,.69,dry));
    vec3 cleavageHue=mix(vec3(.92,.93,.94),vec3(1.09,1.,.88),crust.z);
    diffuseColor.rgb*=mix(bedColor*weatheredVein,mineral*cleavageHue,.38)*(.97-.37*fractured);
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

async function detailSnow(T,materials) {
 if(!canLoadCoastal())return;
 const [map,relief]=await Promise.all([
  coastalTexture(T,'regions/alpine2-albedo.webp',true,true),
  coastalTexture(T,'regions/alpine2-relief.webp',false,true)
 ]);
 const shadeSnow=(shader,crumbled)=>{
  shader.uniforms.snowRelief={value:relief};
  const firnCoords=crumbled?'varying vec2 firnEdge;':'';
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>\nvarying vec3 thawPoint;${firnCoords}`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>\nthawPoint=(modelMatrix*vec4(position,1.)).xyz;
    ${crumbled?'firnEdge=uv;':''}`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>\nvarying vec3 thawPoint;uniform sampler2D snowRelief;${firnCoords}`)
   .replace('#include <map_fragment>',`
    vec2 thawUV=(mat2(.855,.519,-.519,.855)*thawPoint.xz+vec2(.34,-.57)*thawPoint.y)*.57;
    vec3 snowGrains=texture2D(map,thawUV).rgb;
    float grit=dot(snowGrains,vec3(.2126,.7152,.0722));
    diffuseColor.rgb*=.57+.57*smoothstep(.18,.83,grit);
    ${crumbled?`
     vec3 edgeGrains=texture2D(map,thawUV*1.85+vec2(.23,.61)).rgb;
     float lag=dot(edgeGrains,vec3(.30,.57,.13));
     float windLip=smoothstep(-.19,.31,firnEdge.y+.24*sin(14.*firnEdge.x)+.42*(lag-.46));
     windLip*=smoothstep(.02,.11,firnEdge.x)*(1.-smoothstep(.78,.99,firnEdge.x));
     float porosity=clamp(.43+.31*grit+.83*lag,.50,1.32);
     diffuseColor.a=smoothstep(mix(.06,.29,windLip),mix(.74,.48,windLip),diffuseColor.a*porosity);
     diffuseColor.rgb*=mix(.69,1.07,smoothstep(.24,.73,lag));
    `:''}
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
 for(const material of materials){
  material.map=map;
  const crumbled=material.transparent;
  material.customProgramCacheKey=()=>crumbled?'galibier-firn-edge':'galibier-dirty-snow';
  material.onBeforeCompile=shader=>shadeSnow(shader,crumbled);
  material.needsUpdate=true;
 }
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
 installFirnCuts(T,group,track,ground,snow,low);
 const firn=snow.clone();
 firn.transparent=true;
 firn.depthWrite=false;
 firn.alphaTest=.017;
 const ready=detailSnow(T,[snow,firn]).catch(e=>console.warn('Optional snow surface detail unavailable',e));
 const concrete=new T.MeshStandardMaterial({roughness:.91,envMapIntensity:.42});
 const steel=new T.MeshStandardMaterial({roughness:.68,metalness:.35,envMapIntensity:.63});
 const oldPass=track.branchById?.has('alpine-kept-road');
 // The two working roads use this pass's actual stone, snow and wet bed.
 // The regional install waits for these material maps before dressing them.
 if(oldPass)groundY.passMaterials={stone,snow,melt,concrete,steel};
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
 const extend=track.layout==='grand';
 const sites=extend?[...classicBanks.filter(spec=>spec.start<945),...grandBanks]:classicBanks;
 const banks=sites.map(spec=>erodedBank(T,group,stone,at,clearance,spec,low,groundY.alpineSample,ground));
 function channel(name,path,from,to){
  const lining=[],stream=[],steps=low?19:40;
  for(let i=0;i<=steps;i++){
   const t=i/steps,d=mix(from,to,t),s=path(t);
   const taper=Math.sin(Math.PI*(.10+.90*t)),width=(.69+.31*Math.sin(t*11)**2)*(.61+1.08*taper);
   const spread=i===0?1.05:width,edge=.05+.10*taper;
   lining.push([-1,-.63,-.29,.33,.60,1].map((u,j)=>{
    const grit=Math.sin(t*53+u*2.4)*Math.cos(t*27-u*4.1);
    const lip=[-.074,edge,.025,.022,edge*.75,-.071][j]+.029*grit;
    const shade=[.40,.56,.24,.25,.48,.42][j]*(.85+.15*grit);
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
  surface(T,group,name+' / fractured stone apron',stone,lining);
  surface(T,group,name+' / narrow water film',melt,stream);
 }
 channel('Snowmelt runnel',meltPath,-12.3,-63);
 const [swaleStation,swaleSide]=alpinePastureRunoff(0,extend);
 channel('South pasture runoff',t=>alpinePastureRunoff(t,extend)[0],...pastureSides);
 if(extend)channel('Lower moraine / meltwater outlet',t=>7474+15*t+3.3*Math.sin(t*6.8),13.7,76);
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
 const outlet=at(swaleStation,swaleSide,.16),outYaw=track.sample(swaleStation).yaw;
 foundation.put(outlet,[.79,.67,2.02],0x858379,outYaw);
 foundation.put(at(swaleStation,swaleSide+.45,.17),[.13,.47,1.44],0x3e423a,outYaw);
 foundation.put(at(swaleStation,swaleSide+.11,.52),[1.06,.18,2.15],0x9a9787,outYaw);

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
  [97,107,-27,5.6,1.7],[113,121,-29,7.0,3.1],[162,-120,31,6.1,4.4],[185,-113,27,4.1,2.4],
  ...(extend?traverseDrifts:[])];
 for(const [station,offset,length,half,seed] of drifts){
  const remote=extend&&station>1400;
  const rows=[],n=remote?(low?12:24):(low?14:32);
  for(let i=0;i<=n;i++){
   const u=i/n,body=Math.sin(Math.PI*u);
   const windScour=remote?.70+.21*Math.sin(u*17+seed)**2+.09*Math.sin(u*41-seed)**2:1.;
   const w=.09+half*windScour*body**.70*(.76+.24*Math.sin(u*16+seed)**2)*(.94+.06*Math.sin(u*43+seed));
   const d=offset+u*length,s=station+u*(remote?7.3:2.5)+1.8*Math.sin(u*6+seed);
   rows.push((low?[-1,-.68,-.33,.28,.67,1]:[-1,-.86,-.64,-.31,.10,.39,.65,.86,1]).map((side,j)=>{
    const edge=1-Math.abs(side);
    const round=Math.max(0,1-side*side)*body;
    const taper=Math.min(1,edge*4)*Math.min(1,body*3);
    const gravel=.054*Math.sin(i*1.47+j*1.62+seed);
    const grit=remote?.071+.072*Math.sin(u*22+side*6+seed)**2:0;
    const l=.145+.42*taper+.115*round+gravel-grit*(1-.69*taper);
    const ice=.11+.16*(1-taper);
    const point=at(s+side*w,d,mix(-.046,.192,round));
    const candidate=vertex(point,[l*(1+.14*(1-taper)),l*(.93+.09*taper),l*(.99-ice+.11*taper)],[u,side]);
    if(remote){
     const [x,,z]=point;
     const slope=Math.hypot(ground(x+.85,z)-ground(x-.85,z),ground(x,z+.85)-ground(x,z-.85))/1.7;
     candidate.active=slope<1.06&&clearance(x,z)>4.8;
    }
    return candidate;
   }));
  }
  const drift=surface(T,group,'Upper pass / melting snow tongue',snow,rows);
  if(remote)drift.geometry.userData.traverseDrift={station,offset,length};
 }
 if(extend){
  firnPockets(T,group,firn,at,ground,clearance,low);
  // Old plow piles melt into short asymmetrical tails behind the rail.
  // The pale shoulder remains outside the lane even where the road folds.
  for(const [start,length,side,seed] of [[1944,34,-1,2.8],[1986,19,-1,6.3],[5641,43,-1,4.9],[6128,24,-1,7.4]]){
   const rows=[],n=Math.ceil(length/(low?2.75:1.45));
   for(let i=0;i<=n;i++){
    const t=i/n,s=start+length*t;
    const body=Math.sin(Math.PI*t)**.61*(.55+.45*Math.sin(t*8+seed)**2);
    const lip=12.5+1.1*Math.sin(t*4.8+seed)+.34*Math.sin(t*18.);
    const span=1.9+1.4*Math.sin(Math.PI*t)+.48*Math.cos(t*10+seed);
    const profile=[[0,-.08],[.18,.36],[.32,.47],[.58,.38],[.81,.19],[1,-.07]];
    rows.push(profile.map(([u,h])=>{
     const point=at(s,side*(lip+span*u),h*body-.047);
     const v=.34+.44*Math.sin(Math.PI*u)*body+.053*Math.sin(t*46+u*23+seed);
     return {...vertex(point,[v*.97,v*.99,v],[s*.31,u]),active:clearance(point[0],point[2])>4.9};
    }));
   }
   surface(T,group,'Snowline / receding plow bank',snow,rows);
  }
 }

 const walls=extend?[stoneWalls[0],
  {name:'North col / gneiss road-cut revetment',start:1037,end:1068,side:1,setback:12.8,height:1.01},
  {name:'East wall / stepped limestone revetment',start:4518,end:4559,side:-1,setback:11.65,height:1.13},
  {name:'High saddle / retaining toe',start:6508,end:6544,side:-1,setback:12.4,height:.92},
  {name:'Lower moraine / grazing boundary stone wall',start:7497,end:7559,side:1,setback:12.3,height:.67},
  {name:'Moraine return / pasture shoulder wall',start:8010,end:8048,side:1,setback:11.8,height:.93},
 ]:oldPass?[{...stoneWalls[0],start:757,end:793},...stoneWalls.slice(1)]:stoneWalls;
 buildAlpineRetaining(T,group,stone,walls,{at,clearance,low});
 foundation.finish();supports.finish();parent.add(group);
 return {group,ready,banks,stations:{meltwater:meltStation,snowBridges:snowBridges.map(row=>row.start),retaining:{...retaining}},
  low:!!low};
}
