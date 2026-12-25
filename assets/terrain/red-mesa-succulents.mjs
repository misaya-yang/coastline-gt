const TAU=2*Math.PI;
const sat=x=>Math.min(1,Math.max(0,x));
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
function generator(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const morphologies=[
 {lean:[-.066,.036],ribs:13,age:.07,diameter:.042,arms:[]},
 {lean:[.069,-.023],ribs:16,age:.18,diameter:.064,arms:[
  [.39,.53,.85,.214,.038,-.021],[4.08,.37,.65,.216,.035,.014]]},
 {lean:[-.044,-.048],ribs:15,age:.19,diameter:.064,arms:[
  [2.87,.38,.69,.258,.039,-.037],[.25,.57,.91,.197,.032,-.024],[4.38,.46,.77,.173,.029,.030]]},
 {lean:[.037,.043],ribs:17,age:.24,diameter:.065,arms:[
  [.29,.41,.86,.272,.042,-.055],[2.45,.48,.75,.224,.034,.014],
  [4.56,.64,.925,.154,.029,.018]]}
];

export function saguaroGeometry(T,variant,detailed){
 const profile=morphologies[variant],r=generator(716437+133*variant);
 const positions=[],colors=[],coords=[],indices=[],seams=[];
 const p=new T.Vector3(),fore=new T.Vector3(),aft=new T.Vector3(),tangent=new T.Vector3();
 const side=new T.Vector3(),other=new T.Vector3(),ref=new T.Vector3(0,0,1);
 const drift=profile.lean;
 const amberBark=[.65,.61,.49],green=[.79,.89,.68],silver=[.91,.922,.79];

 function tube(rows,ribs,primary){
  const physicalRibs=ribs;
  if(!detailed)ribs=Math.max(7,Math.round(ribs*.58));
  const resolution=detailed?3:2,sides=1+ribs*resolution;
  const strips=(rows.length-1)*(detailed?2:1),start=positions.length/3;
  const P=rows.map(([x,y,z])=>new T.Vector3(x,y,z)),axis=new T.CatmullRomCurve3(P);
  const skew=r()*2.0,variation=Array.from({length:ribs+1},(_,k)=>.94+.11*Math.sin(k/ribs*TAU*3+skew)+.035*r());
  variation[ribs]=variation[0];
  const baseHeight=rows[0][1],tipHeight=rows.at(-1)[1];
  let arc=0,last=null;
  for(let i=0;i<=strips;i++){
   const t=i/strips,index=Math.min(rows.length-2,Math.floor(t*(rows.length-1)));
   const f=t*(rows.length-1)-index;
   const radius=rows[index][3]*(1-f)+rows[index+1][3]*f;
   axis.getPoint(t,p);axis.getPoint(Math.min(1,t+.003),fore);axis.getPoint(Math.max(0,t-.003),aft);
   tangent.subVectors(fore,aft).normalize();
   side.crossVectors(tangent,ref).normalize();other.crossVectors(tangent,side).normalize();
   if(last)arc+=last.distanceTo(p);else last=new T.Vector3();
   last.copy(p);
   const cork=primary?(1-smooth(profile.age-.075,profile.age+.09,p.y)):0;
   const crown=smooth(tipHeight-.14,tipHeight-.025,p.y);
   for(let j=0;j<sides;j++){
    const station=j/(sides-1),phase=TAU*station;
    const ribJ=j/resolution,radial=(Math.cos(TAU*ribJ)+1)*.5;
    const rib=.72+.28*(radial**.78);
    const v0=variation[Math.floor(ribJ)],v1=variation[Math.min(ribs,Math.ceil(ribJ))];
    const swell=v0+(v1-v0)*(ribJ%1);
    const twist=.011*Math.sin(p.y*6.19+skew)+.012*Math.sin(p.y*19+phase*3+skew);
    const taper=radius*rib*swell;
    const a=Math.cos(phase+twist)*taper,b=Math.sin(phase+twist)*taper;
    positions.push(p.x+a*side.x+b*other.x,p.y+a*side.y+b*other.y,p.z+a*side.z+b*other.z);
    const sunDry=.57+.32*Math.sin(phase+skew)+.11*Math.sin(phase*3-13*p.y);
    const wood=sat(cork*(.73+.27*Math.sin(5*phase+13*p.y)));
    const pigment=.82+.17*radial+.06*Math.sin(6.7*p.y+4*phase+skew);
    for(let k=0;k<3;k++){
     const skin=green[k]+crown*(silver[k]-green[k])*.58;
     colors.push(pigment*(skin+(amberBark[k]-skin)*wood)*(.93+.11*sunDry));
    }
    coords.push(station*physicalRibs,arc+.031*skew+baseHeight*.17,wood);
    if(i<strips&&j<sides-1){
     const u=start+i*sides+j;
     indices.push(u,u+1,u+sides,u+1,u+sides+1,u+sides);
    }
   }
   seams.push([start+i*sides,start+(i+1)*sides-1]);
  }
  for(const i of [0,strips]){
   const [x,y,z]=rows[i===0?0:rows.length-1],centre=positions.length/3;
   positions.push(x,y,z);colors.push(.82,.84,.71);coords.push(0,arc,0);
   for(let j=0;j<sides-1;j++){
    const u=start+i*sides+j;
    if(i===0)indices.push(centre,u+1,u);else indices.push(centre,u,u+1);
   }
  }
 }
 const trunk=profile.diameter;
 tube([
  [-.015,-.075,.018,trunk*.70],[-.006,.022,.005,trunk*.89],[.001,.16,0,trunk*.97],
  [drift[0]*.14,.34,drift[1]*.20,trunk],
  [drift[0]*.58-.015,.64,drift[1]*.71,trunk*.91],
  [drift[0],.86,drift[1],trunk*.85],
  [drift[0]*.94,.957,drift[1]*1.15,trunk*.73],
  [drift[0]*.93,.983,drift[1]*1.14,trunk*.40],
  [drift[0]*.92,1,drift[1]*1.13,trunk*.045]
 ],profile.ribs,true);
 for(const [angle,base,height,length,w,sag] of profile.arms){
  const x=length*Math.cos(angle),z=length*Math.sin(angle);
  const sx=drift[0]*base*.63,sz=drift[1]*base*.60;
  const reachA=height-(height-base)*.29,reachB=height-.056;
  tube([
   [sx,base,sz,w*1.07],
   [sx+x*.29,base+sag*.42,sz+z*.33,w*1.13],
   [sx+x*.64,base+sag,sz+z*.69,w*1.02],
   [sx+x*.93,base+(height-base)*.18+sag*.17,sz+z*.93,w*.94],
   [sx+x,reachA,sz+z*.96,w*.84],
   [sx+x*.94,reachB,sz+z*1.041,w*.78],
   [sx+x*.91,height-.015,sz+z*1.056,w*.39],
   [sx+x*.90,height,sz+z*1.059,w*.045]
  ],profile.ribs-2,false);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setAttribute('cactusSurface',new T.Float32BufferAttribute(coords,3));
 g.setIndex(indices);g.computeVertexNormals();
 const normals=g.attributes.normal;
 for(const [a,b] of seams){
  p.fromBufferAttribute(normals,a).add(fore.fromBufferAttribute(normals,b)).normalize();
  normals.setXYZ(a,p.x,p.y,p.z);normals.setXYZ(b,p.x,p.y,p.z);
 }
 g.computeBoundingBox();g.computeBoundingSphere();
 g.userData.saguaro={ribs:profile.ribs,arms:profile.arms.length,detailed};
 return g;
}

export function mesaCactusMaterial(T,low,weather){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:weather==='rain'?.84:.92,envMapIntensity:.27,metalness:0});
 m.name='Saguaro / waxed ribs, old cork and grey areoles';
 m.customProgramCacheKey=()=> 'red-mesa-saguaro-skin-'+Number(low);
 if(low)return m;
 m.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>',
   '#include <common>\nattribute vec3 cactusSurface;varying vec3 cactusDetail;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    float scale=1.;
    #ifdef USE_INSTANCING
     scale=length(instanceMatrix[1].xyz);
    #endif
    cactusDetail=vec3(cactusSurface.x,cactusSurface.y*scale,cactusSurface.z);
   `);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 cactusDetail;
    float cactusHash(vec2 uv){return fract(sin(dot(uv,vec2(91.166,23.531)))*37921.471);}
   `).replace('#include <color_fragment>',`#include <color_fragment>
    // Clusters of spines grow on the ridge crests every few centimeters.
    // Fade a mark as its areole falls below the screen's sampling rate.
    vec2 q=vec2(cactusDetail.x,cactusDetail.y*27.5+.169*floor(cactusDetail.x+.5));
    vec2 footprint=fwidth(q);
    vec2 local=abs(fract(q+.5)-.5);
    float random=cactusHash(floor(q+.5));
    float spot=(1.-smoothstep(.045,.245,local.y))*(1.-smoothstep(.035,.22,local.x));
    float resolve=(1.-smoothstep(.18,1.08,max(footprint.x,footprint.y)));
    float hair=spot*resolve*(1.-.53*cactusDetail.z);
    float weathered=cactusHash(floor(vec2(cactusDetail.x*2.5,cactusDetail.y*18.)));
    float cork=smoothstep(.55,.95,cactusDetail.z)*(.65+.35*weathered);
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.09,.938,.829),cork);
    diffuseColor.rgb=diffuseColor.rgb*(1.-.23*hair)+hair*(.062+.047*random)*vec3(1.,.95,.80);
   `);
 };
 return m;
}

// Folded leaves have curved cross-sections and different generations of curl.
// Outer leaves bend under their own weight.
export function agaveRosetteGeometry(T,seed,low=false){
 const r=generator(seed),P=[],C=[],I=[];
 const angles=[18,8,5],lengths=[1.00,.74,.47],count=low?24:31;
 for(let n=0;n<count;n++){
  const angle=n*2.399963+(r()-.5)*.45;
  const age=n<angles[0]?0:n<angles[0]+angles[1]?1:2;
  const reach=lengths[age]*(.34+.20*r());
  const rise=[.38,.65,.80][age]*(.79+.36*r());
  const droop=[.17,.036,.009][age]*r();
  const widest=(.048+.048*r())*(1.-age*.14),twist=(r()-.5)*.26;
  const hue=r(),rings=low?6:10,across=4,base=P.length/3;
  for(let i=0;i<=rings;i++){
   const t=i/rings,a=angle+twist*t*t,co=Math.cos(a),si=Math.sin(a);
   const dist=.008+reach*t**(1.37-.12*age);
   const y=-.045+rise*(1-(1-t)**(1.82+.39*age))-droop*t**4;
   const spread=Math.max(.001,widest*Math.sin(Math.PI*t)**.83*(1.16-.36*t));
   for(let j=0;j<across;j++){
    const side=[-1.,-.30,.33,1.][j];
    const trough=.032*Math.sin(Math.PI*t)*(1-side*side);
    const ridge=(j===0||j===3?.005:0)*Math.sin(i*2.8+n);
    P.push(dist*co-side*spread*si,y+trough+ridge,dist*si+side*spread*co);
    const wax=.56+.38*hue+.12*t;
    const ageRim=1-smooth(.018,.043,spread*(1-Math.abs(side)));
    const toast=smooth(.80,1,t)*(.18+.33*ageRim);
    C.push(wax*(.40+.31*toast-.096*ageRim),wax*(.58+.21*toast-.082*ageRim),wax*(.42-.067*toast+.034*ageRim));
   }
  }
  for(let j=0;j<rings;j++)for(let k=0;k<across-1;k++){
   const a=base+j*across+k,b=a+across;
   I.push(a,b,a+1,b,b+1,a+1);
  }
 }
 const geom=new T.BufferGeometry();
 geom.setAttribute('position',new T.Float32BufferAttribute(P,3));
 geom.setAttribute('color',new T.Float32BufferAttribute(C,3));geom.setIndex(I);
 geom.computeVertexNormals();geom.computeBoundingSphere();geom.computeBoundingBox();
 return geom;
}
