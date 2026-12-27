// Geometry and suspension sample the same open spline and cross-section.
// Reuse the main road's scan, aggregate and weather materials, with local
// metre coordinates on the branch (never stretch it to the longer route).
import {offsetPoint} from './road-network.mjs';
import {forkCourses,wearingCourse} from './fork-pavement.mjs';

const clamp01=v=>Math.max(0,Math.min(1,v));

// Clip each longitudinal strip to the main road lip. A single clipping
// plane across the branch would cut diagonally through a curved merge.
function edgeCut(track,edge,mouth,d){
 let inside=0,outside=mouth.d;
 for(let n=0;n<14;n++){
  const k=(inside+outside)*.5;
  const v=offsetPoint(edge.sample(mouth.atEnd?edge.length-k:k),d);
  if(track.projectMain(v.x,v.z).lateral*mouth.side<track.width-.12)inside=k;
  else outside=k;
 }
 return inside;
}
function crossSection(w,toe){
 return [-w-toe,-w-2.40,-w-1.95,-w-1.12,-w-.27,-w,-w*.78,-w*.55,-w*.28,0,
         w*.28,w*.55,w*.78,w,w+.27,w+1.12,w+1.95,w+2.40,w+toe];
}
export function buildBranchRoads(T,group,track,materials,grit){
 const regional=forkCourses[track.circuitId];
 const banks=(regional||track.layout==='grand'&&track.circuitId==='akina')?[]:null;
 const tileLength=track.length/Math.round(track.length/2.1);
 const shoulderTiles=Math.round(track.length/2);
 if(regional)materials.asphalt.userData.forkRegion=track.circuitId;
 for(const edge of track.branches){
  const material=materials[edge.surface];
  if(!material)throw new RangeError('No driving surface '+edge.surface);
  const rows=Math.ceil(edge.length/1.35),loose=/gravel/i.test(edge.surface);
  if(regional){
   material.userData.forkRegion=track.circuitId;
   material.userData.forkPitch=tileLength;
   material.userData.forkHalfWidth=edge.halfWidth;
  }
  const cuts=edge.mouths.map(m=>crossSection(edge.halfWidth,4.3).map(d=>{
   // At a nearly tangential split the outside toe already lies beyond the
   // main road at station zero. Return this bank square to the cut at the
   // deck edge, instead of stretching the last two columns back to zero.
   const offset=regional&&d*m.side>edge.halfWidth?edge.halfWidth*m.side:d;
   return edgeCut(track,edge,m,offset);
  }));
  const [entry,exit]=edge.mouths;
  // One vertex stream. A paved lane and the two gravel batters use
  // separate indices so the existing tyre-film code only sees pavement.
  const pos=[],uv=[],uv1=[],bed=[],color=[],scree=[],finish=[],band=[],contact=[],lane=[],shoulder=[];
  for(let i=0;i<=rows;i++){
   const station=edge.length*i/rows,w=edge.halfWidthAt(station);
   // Lateral undulation on an obliquely clipped triangle can run backwards
   // along the splay. Restore the irregular toe only on the open alignment.
   const free=regional?clamp01(Math.min(station-entry.d,exit?edge.length-exit.d-station:Infinity)/6):1;
   const toe=4.3+free*(.17*Math.sin(.18*station)+.34*Math.sin(.51*station));
   const section=crossSection(w,toe);
   for(let j=0;j<section.length;j++){
    let s=station;
    if(s<entry.d)s+=cuts[0][j]*(1-s/entry.d);
    if(exit&&edge.length-s<exit.d)s-=cuts[1][j]*(1-(edge.length-s)/exit.d);
    const d=section[j],pt=offsetPoint(edge.sample(s),d),excess=Math.max(0,Math.abs(d)-w);
    const atLip=i===0||exit&&i===rows;
    const main=edge.atMouth(s)?track.projectMain(pt.x,pt.z):null;
    const reach=main?Math.max(0,Math.abs(main.lateral)-track.width):Infinity;
    bed.push(Math.round(16*w),Math.round(255*Math.max(0,1-reach/2.25)));
    let y=edge.surfaceY(s,d)-Math.max(0,excess-1.95)*.40-(atLip?.014:0);
    // Two shoulder slopes meet inside the Y. Let the nearer road carry its
    // own shoulder, tucking the other under it. A flat end-cut here leaves
    // a raised, triangular tongue of gravel in the original asphalt apron.
    const lap=regional&&excess>0?clamp01((2.16-reach)/1.22):0;
    if(lap){
     const tie=clamp01((excess-reach)/.48)*lap;
     y+=Math.min(0,track.surfaceY(main.s,main.lateral)-.024-y)*tie;
    }
    const wear=Math.sin(s*.17+d*.26)*.055+Math.cos(s*.079-d*.51)*.062;
    const rut=Math.abs(d)-1.03-.18*Math.sin(.12*s);
    const wheel=Math.exp(-rut*rut*3.9);
    const margin=Math.min(1,Math.max(0,1+(Math.abs(d)-w)/1.15));
    const edgeTone=.84+.11*Math.sin(.42*s+d*1.57)+.12*Math.sin(.71*s-d*.25);
    const level=(.91+wear-(loose?.22:.08)*wheel)*(1+margin*(edgeTone-1));
    const rail=regional?edge.rails[d<0?0:1]:null;
    const cover=rail?clamp01(Math.min(s-rail.start,rail.end-s)/4.6):1;
    const shade=1-.22*cover*Math.exp(-((excess-1.83)**2)*3.2);
    pos.push(pt.x,y,pt.z);
    uv.push(d/2.1,s/tileLength);uv1.push(.5+d/(2*track.width),s/track.length);
    // Stone roads shed onto their batters. Continue the same scanned
    // aggregate across the shoulder and vary the amount of swept fines.
    const bank=loose?shade*(1-.25*Math.min(1,excess/2)):1;
    if(loose&&regional){
     const tint=regional.gravel;
     color.push(level*bank*tint[0],level*bank*tint[1],level*bank*tint[2]);
    }else color.push(level*bank,level*.993*bank,level*.97*bank);
    // Separate vertex colour at the common edge. A white lane multiplier
    // on the gravel material produces a false solid white line on dirt.
    const soil=(.21+wear*.51)*shade;
    if(regional){
     const tint=regional.shoulder;
     scree.push(soil*tint[0],soil*tint[1],soil*tint[2]);
    }else scree.push(soil,soil*.83,soil*.62);
    finish.push(Math.round(255*(.55+wear)));band.push(excess,Math.min(1,excess*.29));
    const blend=lap*clamp01((excess+.78-reach)/1.27);
    contact.push(excess>3?255:Math.round(210*blend));
    if(i&&j){
     const a=pos.length/3-section.length-2,b=a+section.length;
     const lip=loose?2:4;
     const onBank=(!loose||banks)&&(j<=lip||j>=section.length-lip);
     const idx=onBank?shoulder:lane;
     idx.push(a,b,a+1,a+1,b,b+1);
    }
   }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2));
  g.setAttribute('forkBed',new T.Uint8BufferAttribute(bed,2,true));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setAttribute('roadFinish',new T.Uint8BufferAttribute(finish,1,true));
  g.setAttribute('vergeBand',new T.Float32BufferAttribute(band,2));
  g.setAttribute('vergeContact',new T.Uint8BufferAttribute(contact,1,true));
  g.setIndex([...lane,...shoulder]);g.computeVertexNormals();g.computeBoundingSphere();
  const wearing=new T.Mesh(g,material);
  wearing.userData.drivingSurface=edge.surface;
  wearing.userData.branchId=edge.id;
  if(regional)wearing.userData.weatherCoat=loose?'gravel':'road';
  wearing.name='Branch deck / '+edge.name;
  wearing.receiveShadow=true;group.add(wearing);
  if(shoulder.length){
   const siding=new T.BufferGeometry();
   for(const [name,a] of Object.entries(g.attributes))siding.setAttribute(name,a);
   if(regional){
    // The shared shoulder shader measures distance from the main lip,
    // in 2 m tiles rather than the deck's 2.1 m. Move the UV origin to
    // the local lip and keep the same metre scale. A full turn of tiles
    // preserves the texture phase but puts this independent alignment
    // beyond the main loop's [0,L) post-shadow survey.
    const local=g.attributes.uv.clone();
    for(let i=0;i<local.count;i++){
     const d=uv[2*i]*2.1,s=uv[2*i+1]*tileLength;
     local.setXY(i,(d+Math.sign(d)*(track.width-edge.halfWidth))*.5,shoulderTiles*(1+s/track.length));
    }
    siding.setAttribute('uv',local);
   }
   siding.setAttribute('color',new T.Float32BufferAttribute(scree,3));
   if(banks)banks.push({rows,siding,index:g.index});
   g.setIndex(lane);siding.setIndex(shoulder);
   const ballast=new T.Mesh(siding,grit);
   ballast.userData.branchId=edge.id;
   ballast.name='Branch embankment / '+edge.name;
   // Blend the siding over the already drawn main shoulder, before its
   // alpha-only wet film pass. Depth testing and writing stay enabled.
   ballast.renderOrder=regional?1.5:1;ballast.receiveShadow=true;group.add(ballast);
  }
 }
 if(!banks)return;
 // Descend from the back of the physical shoulder to the actual high or
 // low terrain. Never raise the shared deck at the split or merge.
 return (ground,terrain)=>{
  const site={};
  for(const {rows,siding,index} of banks){
   const {position:p,color:c,vergeContact:contact}=siding.attributes;
   const span=p.count/(rows+1);
   for(let row=0;row<=rows;row++)for(const side of [-1,1]){
    const toe=row*span+(side<0?0:span-1);
    const top=p.getY(toe-side*2);
    for(let j=0;j<2;j++){
     const k=toe-side*j,x=p.getX(k),z=p.getZ(k);
     const hit=terrain?.groundVertexAt?.(x,z,site);
     const floor=hit?.y??ground(x,z);
     if(!Number.isFinite(floor))continue;
     const factor=j?.28:1;
     p.setY(k,Math.min(top-.025,top+(floor-top-.048)*factor));
     if(hit&&!j)c.setXYZ(k,hit.r,hit.g,hit.b);
     if(j)contact.setX(k,Math.max(contact.getX(k),clamp01(1-(p.getY(k)-floor)*4)*.58));
    }
   }
   p.needsUpdate=c.needsUpdate=contact.needsUpdate=true;
   // Bank and lane share their vertex normals at the road edge.
   const skirt=siding.index;
   siding.setIndex(index);
   siding.computeVertexNormals();
   siding.setIndex(skirt);
   siding.computeBoundingSphere();
  }
 };
}

// Traffic carries fines across both faces of a fork. Encode swept extent
// and local half-width once in the road vertices, including through the
// flared end of a spur. No extra image, alpha overlay, or draw per mouth.
export function surveyMouths(T,geometry,track){
 const {position,uv1}=geometry.attributes,field=new Uint8Array(position.count*2);
 for(let i=0;i<position.count;i++){
  const s=uv1.getY(i)*track.length,d=(uv1.getX(i)*2-1)*track.width;
  field[2*i]=Math.round(16*track.width);
  if(Math.abs(d)<track.width-2.3||!track.inJunction(s,Math.sign(d)))continue;
  let reach=0;
  for(const b of track.branches){
   if(!b.mouths.some(m=>s>=m.lo&&s<=m.hi))continue;
   const p=b.project(position.getX(i),position.getZ(i));
   const edge=Math.max(0,p.distance-b.halfWidth+.3);
   reach=Math.max(reach,1-Math.max(edge/1.55,(track.width-Math.abs(d))/1.8));
  }
  field[2*i+1]=Math.round(255*reach);
 }
 geometry.setAttribute('forkBed',new T.Uint8BufferAttribute(field,2,true));
}
export function finishFork(material,loose=false){
 const build=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  build.call(this,shader,renderer);
  const {forkRegion,forkPitch}=material.userData;
  const course=forkCourses[forkRegion];
  if(forkPitch)shader.uniforms.forkPitch={value:forkPitch};
  shader.vertexShader=shader.vertexShader.replace('#include <common>',
    '#include <common>\nattribute vec2 forkBed;varying vec4 forkDeposit;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nforkDeposit=vec4(position.xz,forkBed);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec4 forkDeposit;
   ${forkPitch?'uniform float forkPitch;':''}
   float forkGrain(vec2 p){
    vec3 a=fract(p.xyx*vec3(.163,.135,.149));
    a+=dot(a,a.yzx+33.73);
    return fract((a.x+a.y)*a.z);
   }
   float forkBank(vec2 p){
    vec2 u=fract(p),i=floor(p);
    u=u*u*(3.-2.*u);
    return mix(mix(forkGrain(i),forkGrain(i+vec2(1,0)),u.x),
               mix(forkGrain(i+vec2(0,1)),forkGrain(i+1.),u.x),u.y);
   }`).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
   ${forkPitch?wearingCourse(forkRegion,loose):''}
   if(forkDeposit.w>.002){
    vec2 gritPos=forkDeposit.xy;
    float bank=forkBank(gritPos*2.17);
    float fineDetail=1.-smoothstep(6.,24.,length(vViewPosition));
    float fines=mix(.5,forkBank(mat2(.84,.54,-.54,.84)*gritPos*91.),fineDetail);
    float mixedBed=smoothstep(.11,.92,forkDeposit.w+(1.-forkDeposit.w)*
      (.76*(bank-.5)+.53*(fines-.5)));
    float seal=1.-smoothstep(.37,.84,roughnessFactor);
    vec3 stone=vec3(${course?.mouth??'.105,.082,.057'})*(.53+.72*fines+.22*bank)*(1.-.30*seal);
    diffuseColor.rgb=mix(diffuseColor.rgb,stone,mixedBed);
    roughnessFactor=mix(roughnessFactor,.81-.35*seal,mixedBed);
   }`);
  if(loose){
   shader.fragmentShader=shader.fragmentShader.replace('uniform float looseHalfWidth;',
    '#define looseHalfWidth (forkDeposit.z*15.9375)');
  }
 };
 material.customProgramCacheKey=function(){
  const {forkRegion,forkPitch}=material.userData;
  return key.call(this)+'|junction-scree'+(forkRegion?'/'+forkRegion+'/'+(forkPitch?loose?'gravel':'paved':'throat'):'');
 };
}
