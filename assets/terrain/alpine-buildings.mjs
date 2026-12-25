// Original Valais-inspired buildings. The visible stone base bridges the
// surveyed ground and the level timber sill on steep village parcels.
function alpineFinish(T,timber) {
  const material=new T.MeshStandardMaterial({roughness:timber?.89:.97,metalness:0,envMapIntensity:.52});
  material.customProgramCacheKey=()=>timber?'alpine-larch':'alpine-fieldstone';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec2 vAlpineWall;
varying vec2 vAlpineBase;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 span=vec3(1.), center=vec3(0.);
#ifdef USE_INSTANCING
span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
center=instanceMatrix[3].xyz;
#endif
float edge=abs(normal.x);
vAlpineWall=vec2(mix(position.x*span.x,position.z*span.z,edge),position.y*span.y)+.5*vec2(mix(span.x,span.z,edge),span.y);
vAlpineBase=center.xz*.13;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vAlpineWall,vAlpineBase;
float alpineHash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float alpineNoise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(alpineHash(i),alpineHash(i+vec2(1.,0.)),f.x),
             mix(alpineHash(i+vec2(0.,1.)),alpineHash(i+vec2(1.)),f.x),f.y);
}`)
      .replace('#include <color_fragment>', timber ? `#include <color_fragment>
vec2 w=vAlpineWall;
float line=abs(fract(w.y/.235+.5)-.5);
float joint=1.-smoothstep(.018,.045+fwidth(w.y/.235),line);
float board=alpineHash(vec2(floor(w.y/.235+.5),vAlpineBase.x+vAlpineBase.y));
float weathering=alpineNoise(w*vec2(.44,7.)+vAlpineBase);
diffuseColor.rgb*=.76+.33*board+.13*weathering-.36*joint;
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.34,1.27,1.16),smoothstep(.28,.69,weathering)*.28);
` : `#include <color_fragment>
vec2 w=vAlpineWall;
float chips=alpineNoise(w*9.+vAlpineBase);
float row=(w.y+.021*sin(w.x*9.4))/.283;
float col=(w.x+.27*mod(floor(row),2.)+.031*sin(w.y*8.2))/.54;
vec2 joint=abs(fract(vec2(col,row)+.5)-.5);
vec2 px=fwidth(vec2(col,row));
float mortar=1.-min(smoothstep(.014,.047+px.x,joint.x),smoothstep(.025,.052+px.y,joint.y));
float stone=alpineHash(floor(vec2(col,row)+.5)+vAlpineBase);
diffuseColor.rgb*=mix(.77+.32*stone+.12*chips,.68,mortar);
`);
  };
  return material;
}

export function alpineBuildingMaterials(T) {
  return {
    timber:alpineFinish(T,true),
    stone:alpineFinish(T,false),
    metal:new T.MeshStandardMaterial({roughness:.68,metalness:.19,envMapIntensity:.54}),
    glass:new T.MeshStandardMaterial({roughness:.28,metalness:0,envMapIntensity:.72}),
    trim:new T.MeshStandardMaterial({roughness:.88,metalness:0,envMapIntensity:.51})
  };
}

export function buildAlpineLodge({block,inst,local,ground},materials,site){
  const {origin,w,d,h,bodyColor,roofColor,kind,downslopeAccess=false}=site;
  const {timber,stone,metal,glass,trim}=materials;
  const field=0x928d7e,cut=0xb4ac95,woodwork=0x615343;
  function groundAt(a,b){
    const [x,,z]=local(origin,a,0,b);
    return ground(x,z);
  }
  // Embed the lowest corner below the least elevation of the footprint. The
  // timber sill sits at a single level above the highest actual ground sample.
  const grade=[];
  for(const a of [-w*.51,0,w*.51])for(const b of [-d*.51,0,d*.51])grade.push(groundAt(a,b));
  const downhill=groundAt(-w*.56,0)<groundAt(w*.56,0)?-1:1;
  const entrance=downslopeAccess?downhill:-downhill;
  const doorB=kind==='refuge'?d*.06:0, doorW=kind==='byre'?1.23:.94, doorH=2.03;
  const a=entrance*(w*.5+.80), width=1.48, run=.31, riseStep=.173;
  const landingGrade=[];
  for(const x of [a-width/2,a,a+width/2])for(const z of [doorB-.755,doorB,doorB+.755])landingGrade.push(groundAt(x,z));
  const sill=Math.max(...grade,...landingGrade)+.11;
  const base=Math.min(...grade)-.30;
  const o=[origin[0],sill,origin[2],origin[3]];
  const put=(name,mat,a,y,b,ww,hh,dd,color)=>block('Alpine lodges / '+name,mat,o,a,y,b,ww,hh,dd,color);
  put('slope-set stone foundations',stone,0,(base-sill)/2,0,w+.08,sill-base,d+.08,field);
  const stoneHouse=kind==='byre';
  put(stoneHouse?'quarry stone byres':'weathered larch walls',stoneHouse?stone:timber,0,h/2,0,w,h,d,bodyColor);
  put('stone and larch sill',trim,0,.056,0,w+.21,.18,d+.19,stoneHouse?cut:woodwork);
  const rise=Math.min(w*.34,2.67), rafterAngle=Math.atan2(rise,w/2),span=w/2+.54;
  inst('Alpine lodges / gable', 'gable',stoneHouse?stone:timber,...local(o,0,h+rise/2,0),w,rise,d,o[3],bodyColor);
  for(const sign of [-1,1]){
    const q=local(o,sign*span/2,h+rise-span/2*Math.tan(rafterAngle),0);
    inst('Alpine lodges / deep pitched roof', 'box',metal,...q,span/Math.cos(rafterAngle),.15,d+.87,o[3],roofColor,0,-sign*rafterAngle);
    for(let z=-d*.5+.20;z<d*.5+.26;z+=.58){
      const seam=local(o,sign*span/2,h+rise-span/2*Math.tan(rafterAngle)+.087,z);
      inst('Alpine lodges / standing-seam roof folds','box',metal,...seam,
        (span-.13)/Math.cos(rafterAngle),.028,.032,o[3],0x606865,0,-sign*rafterAngle);
    }
    const y=h+rise-span*Math.tan(rafterAngle);
    put('dark eaves and gutters',trim,sign*span,y-.045,0,.115,.16,d+.87,0x5f645e);
    for(const z of [-d*.38,-d*.13,d*.14,d*.38]){
      put('rafter tails',trim,sign*(w/2+.15),y-.11,z,.70,.13,.115,0x61574a);
    }
  }
  put('sealed roof ridge',metal,0,h+rise+.071,0,.21,.11,d+.95,0x656b65);
  if(kind==='refuge'||kind==='chalet'){
    put('masonry chimney',stone,w*.20,h+rise-.32,-d*.16,.50,1.58,.55,0x817d70);
    put('chimney slab',metal,w*.20,h+rise+.50,-d*.16,.65,.11,.71,0x656761);
  }
  put('entrance reveals',trim,entrance*w*.502,doorH/2+.03,doorB,.12,doorH+.16,doorW+.22,0x3e3730);
  put('board entrance doors',timber,entrance*(w*.5+.093),doorH/2+.011,doorB,.065,doorH,doorW,0x726047);
  put('covered entrance lintel',trim,entrance*(w*.5+.18),doorH+.1,doorB,.39,.135,doorW+.40,woodwork);
  if(kind==='refuge'){
    const canopyPitch=.165, reach=1.36;
    const canopy=local(o,entrance*(w*.5+reach*.42),doorH+.49,doorB);
    inst('Alpine lodges / folded doorway canopy','box',metal,...canopy,reach,.105,doorW+1.33,o[3],
      roofColor,0,-entrance*canopyPitch);
    for(const side of [-1,1]){
      const brace=local(o,entrance*(w*.5+.32),doorH+.16,doorB+side*(doorW*.5+.21));
      inst('Alpine lodges / canopy knee braces','box',trim,...brace,.83,.095,.11,o[3],
        woodwork,0,entrance*.77);
    }
  }
  const windowB=kind==='refuge'?[-d*.25,d*.29]:[-d*.24,d*.24];
  for(const side of [-1,1])for(const b of windowB){
    const W=kind==='refuge'?1.18:.85,Y=kind==='refuge'?2.37:1.97, H=kind==='byre'?.59:1.13;
    put('stone reveals and lintels',trim,side*(w*.505+.01),Y,b,.18,H+.19,W+.24,stoneHouse?cut:woodwork);
    put('recessed glazing',glass,side*(w*.5+.112),Y,b,.066,H,W,side===downhill?0x393f3e:0x48514d);
    put('dripped window sill',trim,side*(w*.5+.17),Y-H*.54,b,.27,.095,W+.26,cut);
    put('glazing division',trim,side*(w*.5+.162),Y,b,.04,H,.041,woodwork);
    if(!stoneHouse)for(const j of [-1,1]){
      put('aged pine shutters',timber,side*(w*.5+.13),Y,b+j*(W*.51+.24),.075,H+.03,.36,kind==='refuge'?0x63716b:0x6d6050);
    }
  }
  // From the road the previous stair ran perpendicular to the facade, while its
  // first riser was almost flush with the masonry. Run the stair along the wall
  // with a projecting landing, a visible outer rail and stone piers at grade.
  // Outbuildings on sharper slopes use an entrance from the uphill lane.
  const direction=groundAt(a,-d*.67)<groundAt(a,d*.67)?-1:1;
  const start=doorB+direction*.69, stair=[];
  put('entry steps and landings',trim,a,.008,doorB,width,.113,1.51,0x80715b);
  let end, lastTop=.064;
  for(let i=1;i<=24;i++){
    const b=start+direction*(i-.5)*run;
    const grade=Math.max(groundAt(a-width*.42,b),groundAt(a+width*.42,b))-sill;
    const y=Math.max(grade+.095,.064-riseStep*i);
    put('entry steps and landings',trim,a,y-.043,b,width,.086,run+.041,0x877963);
    stair.push([b,y]);end=b;lastTop=y;
    if(y<=grade+.101)break;
  }
  const outer=a+entrance*.665, drop=.064-lastTop, length=Math.abs(end-start), middle=(start+end)*.5;
  const pitch=direction*Math.atan2(drop,length);
  for(const x of [a+width*.38,a-width*.38]){
    const p=local(o,x,(.064+lastTop)/2-.18,middle);
    inst('Alpine lodges / stair stringers','box',trim,...p,.15,.24,Math.hypot(length,drop),o[3],woodwork,pitch);
  }
  const rail=local(o,outer,(.064+lastTop)/2+.91,middle);
  inst('Alpine lodges / stair handrail','box',trim,...rail,.095,.074,Math.hypot(length,drop)+.12,o[3],0x625649,pitch);
  for(const [b,y] of [[doorB-direction*.68,.064],[start,.064],...stair.filter((_,i)=>i%4===3),[end,lastTop]]){
    put('stair handrail posts',trim,outer,y+.45,b,.098,.99,.098,0x766551);
  }
  put('landing handrail',trim,outer,.972,doorB,width*.084,.077,1.48,0x625649);
  for(const [b,y] of [[doorB,.064],stair[Math.floor(stair.length/2)],[end,lastTop]]){
    const below=groundAt(a,b)-sill-.12;
    if(y-below>.26)put('landing stone piers',stone,a,(y+below)/2-.05,b,.52,y-below-.10,.58,field);
  }
  const footY=Math.min(groundAt(a,end),groundAt(a+width*.47,end),groundAt(a-width*.47,end))-sill-.095;
  if(footY<lastTop-.17)put('stair footings',stone,a,(footY+lastTop)/2-.048,end,width,lastTop-footY-.096,run+.08,field);
  const stairs=stair.length;
  return {foot:sill,base,gradeMin:Math.min(...grade),gradeMax:Math.max(...grade),stairs};
}
