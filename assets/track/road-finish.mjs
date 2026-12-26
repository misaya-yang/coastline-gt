import {wearSample} from './asphalt/aggregate.mjs';
// Surface dressing only: all position, yaw, camber and collision truth belongs to track.mjs.
// Palettes are original art direction; road widths, rail position and contact are never modified.
const regions={
 yunling:['Yunling watershed road','gorge',0xe8b345,0xe0ded1,3.84,10.34,.079,.074,0x958674,0x88824e],
 ginestre:['Ligurian salt-bleached SP24','coast',0xded6c7,0xdfd8c9,3.28,8.50,.064,.072,0x888373,0x73805e],
 alpine:['French mountain pass','alpine',0xddded3,0xdce0d7,3.0,9.5,.063,.074,0x879087,0x888b76],
 desert:['US red-mesa passing zones','mesa',0xc69f58,0xddcfba,4.45,15.8,.059,.072,0xb28466,0xa76f4c],
 city:['Port Meridian loading lanes','port',0xd9dbd2,0xe0d1ac,3.10,7.15,.078,.089,0x797c77,0x7b817d],
 forest:['Forest service two-lane','forest',0xc2a141,0xdadccb,2.38,10.75,.078,.055,0x787867,0x677954],
 akina:['Gunma mountain amber','touge',0xe2a33c,0xe8ebdf,3.2,8.4,.083,.067,0x78786b,0x566450],
 bayin:['High steppe highway and survey','steppe',0xeac05e,0xe8e5d5,4.15,10.9,.078,.076,0xa49678,0xaaa35c]
};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);},arc=a=>Math.atan2(Math.sin(a),Math.cos(a));
const loose=s=>s==='gravel'||s==='packedGravel';
function hash(seed,i){let n=Math.imul(seed^i,0x27d4eb2d);n=Math.imul(n^(n>>>15),0x85ebca6b);return ((n^(n>>>13))>>>0)/4294967296;}
export function dressingProfile(id){const p=regions[id]??regions.ginestre;
 return {locale:p[0],style:p[1],ink:p[2],edgeInk:p[3],dash:p[4],cycle:p[5],cw:p[6],ew:p[7],stone:p[8],soil:p[9]};}
// Survey actual track curvature. In an isolated sweep the group is centered on
// the strongest turn. On adjacent switchbacks signs are separate. No %L decals.
export function surveyBraking(track) {
 const L=track.length,st=4.8,n=Math.ceil(L/st),pitch=L/n,raw=[];
 for(let i=0;i<n;i++){
  const s=i*pitch,k=arc(track.sample(s+12).yaw-track.sample(s-12).yaw)/24;
  raw.push({s,k,mag:Math.abs(k)});
 }
 const peaks=[];
 for(let i=0;i<n;i++){
  const p=raw[i];if(p.mag<.0105)continue;
  const near=j=>raw[(i+j+n)%n];if(p.mag<near(-1).mag||p.mag<=near(1).mag)continue;
  peaks.push(p);
 }
 const shortest=(a,b)=>Math.min(Math.abs(a-b),L-Math.abs(a-b)),chosen=[];
 for(const p of peaks.sort((a,b)=>b.mag-a.mag)){if(!chosen.some(o=>shortest(p.s,o.s)<57))chosen.push(p);if(chosen.length>=26)break;}
 const tier=track.circuitId==='desert'?1.15:track.circuitId==='akina'?.88:1;
 return chosen.sort((a,b)=>a.s-b.s).map((p,i)=>{
  const approach=clamp((24+1210*p.mag)*tier,27,82),end=9+185*Math.min(.068,p.mag);
  return {...p,side:Math.sign(p.k),approach,end,index:i};
 });
}
const stationDelta=(x,s,L)=>x-s>L/2?x-s-L:x-s<-L/2?x-s+L:x-s;
export function markingRun(track,survey,s){
 let best=null,err=Infinity;
 for(const q of survey){const d=stationDelta(s,q.s,track.length),isBlind=d>=-(q.approach+14)&&d<=q.end+9;
  if(isBlind&&Math.abs(d)<err){best=q;err=Math.abs(d);}}
 return best;
}
// Tire deposit geometry is sparse; one fully batched transparent draw. Each set
// contains paired tyre tracks (never a painted green racing line). Loose gravel
// has displaced light stone instead of black asphalt rubber. Empty straights stay clean.
export function makeRacingDeposits(T,group,track,survey) {
 const col=[],pos=[],ix=[],runs=[],roadType=s=>track.surfaceType?.(s)??'asphalt',L=track.length;
 const style=dressingProfile(track.circuitId),seed=[...style.style].reduce((n,c)=>n*31+c.charCodeAt(0),23)|0;
 const rubber=new T.Color(0x29282a),grit=new T.Color(0xdbbd93);
 for(const q of survey){
  const r=k=>hash(seed,q.index*47+k),tracks=q.mag>.021?2:1;
  for(let pass=0;pass<tracks;pass++){
   if(pass===1&&r(1)<.37)continue;
   const lin=-q.approach*(.72+.24*r(2+pass)),exit=q.end*(.71+.19*r(4+pass)),ns=Math.ceil((exit-lin)/1.34);
   const span=(3.22+r(6)*.38),laneShift=(r(11+pass)-.5)*.55+(pass?-.69:0),start=pos.length/3;
   const yawSide=q.side,laneWidth=.71+r(20)*.12,width=(.085+.025*r(17)+.017*(q.mag>.035))*(pass?.89:1);
   let solidN=0,looseN=0;
   for(let j=0;j<=ns;j++){
    const rel=lerp(lin,exit,j/ns),s=q.s+rel,p=track.sample(s),sp=track.segmentAt?.(s);
    const t=(rel-lin)/(exit-lin),turn=smooth((rel-lin+.14*lin)/(-lin-2)),open=smooth((rel-2)/(exit+4));
    const center=yawSide*(-span+1.88*span*turn-1.55*open)+laneShift+.12*Math.sin(t*5.6+r(7)*6.3);
    const isLoose=loose(sp?.type),tone=isLoose?grit:rubber;if(isLoose)looseN++;else solidN++;
    const edgeDist=sp?Math.min(Math.abs(s-sp.start),Math.abs(sp.end-s)):Infinity;
    const rnd=hash(seed+pass,q.index*713+j),heat=(.39+.47*smooth((q.mag-.012)/.040))*(pass?.56:1);
    const fade=smooth(t/.13)*smooth((1-t)/.26)*smooth(edgeDist/3.2)*(.64+.36*Math.sin(t*4+.31));
    for(const axle of [-1,1])for(const [k,alpha] of [[-1,0],[-.48,.60],[.28,.93],[1,0]]){
     const d=center+axle*laneWidth+(k+.043*Math.sin(j*3+axle))*width;
     // Analytic crown plus offset prioritizes tyre rubber below the paint.
     const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
     pos.push(x,track.surfaceY(s,d)+.011,z);
     col.push(tone.r,tone.g,tone.b,alpha*(isLoose?.18:.36)*heat*fade*(.71+.29*rnd));
    }
    if(j===ns)break;
    for(let a=0;a<2;a++)for(let k=0;k<3;k++){const b=start+j*8+a*4+k;ix.push(b,b+8,b+1,b+1,b+8,b+9);}
   }
   runs.push({station:q.s,entry:q.s+lin,exit:q.s+exit,side:q.side,curvature:q.k,solidRows:solidN,looseRows:looseN});
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,4));g.setIndex(ix);g.computeBoundingSphere();
 const m=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const obj=new T.Mesh(g,m);obj.name='Wheel rubber / paired braking deposits and displaced apex grit';obj.userData.deposits=runs;obj.renderOrder=1;group.add(obj);return obj;
}
// Traffic paint ages from the edges first. The coarse paint texture remains
// the offline and far-field layer. Millimetre losses and fine exposed films
// overlay it in world coordinates, including when the lane curves.
export function installMarkingFinish(material,id){
 const courseWear=({ginestre:.54,alpine:.39,desert:.61,city:.33,forest:.68,akina:.64,bayin:.72})[id]??.48;
 const regional=id!=='desert';
 const renewal=({ginestre:.46,alpine:.59,city:.76,forest:.31,akina:.57,bayin:.37})[id]??.54;
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.uniforms.markingAge={value:courseWear};
  if(regional)shader.uniforms.markingRenewal={value:renewal};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec2 paintEdge;\nvarying vec4 markingPoint;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
     markingPoint=vec4((modelMatrix*vec4(position,1.)).xz,paintEdge);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec4 markingPoint;
   uniform float markingAge;
   ${regional?'uniform float markingRenewal;':''}
   float markingHash(vec2 p){
    vec3 h=fract(vec3(p.xyx)*.1031);
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
   }
   float markingNoise(vec2 p){
    vec2 cell=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
    return mix(mix(markingHash(cell),markingHash(cell+vec2(1.,0.)),f.x),
     mix(markingHash(cell+vec2(0.,1.)),markingHash(cell+1.),f.x),f.y);
   }`).replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
    vec2 markingGround=markingPoint.xy;
    vec2 markingFootprint=fwidth(markingGround);
    float upper=max(markingFootprint.x,markingFootprint.y);
    float closeInk=1.-smoothstep(.011,.085,upper);
    float roadAge=markingNoise(markingGround*.27+vec2(34.6,-11.9));
    float lineWear=markingNoise(markingGround*7.1);
    float flakes=markingNoise(markingGround*93.0+vec2(7.5,12.9));
    float edgeDistance=min(markingPoint.z,markingPoint.w-markingPoint.z);
   ${regional?`
   float newPaint=smoothstep(.31,.74,markingNoise(markingGround*.064+vec2(25.7,14.6))+.37*markingRenewal);
   float wornPigment=markingAge*(1.-.66*newPaint);
   float edgeDamage=(.0013+.025*lineWear*lineWear*lineWear)*wornPigment*(.54+.46*roadAge);
   float primer=.71+.29*diffuseColor.a;
   float chipMask=smoothstep(.68,.91,flakes)*(1.-smoothstep(.006,.025,upper))*wornPigment;
   // Most of the old binder is still visible through a thin paint film.
   // Only large edge losses remove coverage from the stripe.
   diffuseColor.a=primer*(1.-.22*chipMask)*
    mix(1.,smoothstep(edgeDamage-.003,edgeDamage+.004+.29*upper,edgeDistance),closeInk);
   vec3 pigment=mix(vec3(.87,.84,.75),vec3(1.),newPaint);
   float residue=wornPigment*(.085+.26*(1.-smoothstep(.003,.020,edgeDistance)))*(.35+.65*lineWear);
   diffuseColor.rgb*=pigment*(1.-residue-.24*chipMask);
   ${id==='ginestre'?`
   // Salt splits the porous chalk at the wheel-side edge first.
   float pitField=mix(lineWear,markingNoise(markingGround*14.3),.36);
   float pinholes=smoothstep(.39,.78,pitField+.34*(flakes-.5))*(1.-smoothstep(.009,.073,upper));
   float chalkWear=(1.-.64*newPaint)*(.28*pinholes+(.28+.52*pinholes)*(1.-smoothstep(.006,.061,edgeDistance)));
   diffuseColor.rgb*=1.-min(.72,1.19*chalkWear)*closeInk;
   // Keep sub-pixel losses in colour. A second coverage cut after
   // the filtered base edge punches square holes into the line.
   diffuseColor.a*=1.-.12*chalkWear*closeInk;`:''}
   ${id==='akina'?`vec2 splitUV=vec2(.87*markingGround.x+.49*markingGround.y,-.49*markingGround.x+.87*markingGround.y);
   float coarseAge=markingNoise(splitUV*.49+vec2(19.2,3.92));
   float exposed=smoothstep(.37,.74,.55*coarseAge+.45*lineWear)*wornPigment;
   float brokenEdge=(1.-smoothstep(.008,.031,edgeDistance))*closeInk*exposed;
   float thinJoint=abs(fract(splitUV.y*.74+.077*markingNoise(splitUV*vec2(13.7,3.1)))-.5);
   float pigmentFracture=(1.-smoothstep(.0014,.0069+.30*upper,thinJoint))*exposed*closeInk;
   diffuseColor.rgb*=1.-.17*exposed-.41*brokenEdge-.31*pigmentFracture;
   diffuseColor.a*=1.-.38*pigmentFracture-.25*brokenEdge;`:''}
   `:`
    float fray=(.002+.017*pow(lineWear,3.))*(.6+.68*roadAge)*markingAge;
    // Edge widths and filter width are metres. Avoid punched black islands
    // when the individual worn chips are smaller than the screen footprint.
    float softened=clamp(diffuseColor.a+.28+(1.-closeInk)*.21,0.,1.);
    float scuf=1.-smoothstep(.007,.025,edgeDistance);
    float chipLoss=smoothstep(.66,.89,flakes)*(.35+.65*lineWear);
    diffuseColor.a=softened*(1.-closeInk*chipLoss*markingAge*.75)*
     mix(1.,smoothstep(fray-.001,fray+.002,edgeDistance),closeInk);
    vec3 paintColour=mix(vec3(.89,.90,.86),vec3(1.),roadAge);
    float dirt=(.09+.28*scuf)*markingAge*(.30+.70*lineWear);
    diffuseColor.rgb*=paintColour*(1.-dirt)*(1.-closeInk*.30*chipLoss*markingAge);
   `}
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.10*markingAge*lineWear+.04*closeInk*flakes,${regional?'.49':'.04'},1.);
   `);
 };
 material.customProgramCacheKey=function(){return key.call(this)+(regional?'|metered-paint-2':'|metered-paint-1')+(id==='akina'?'/haruna':'');};
}

// Road paint and topography use the same cross section. The 2.1 m grain comes
// from the base map, and the 30 m scan controls the mix of aged binder, mineral
// exposure and roughness. The two orientations run across the lap join in XZ.
const pavementProfiles={
 yunling:[.71,.53,.58,1.06],
 ginestre:[.92,.48,.72,1.04],
 alpine:[.69,.20,.50,1.00],
 desert:[.84,1.0,.79,1.13],
 city:[1.04,.19,.84,1.03],
 forest:[.60,.25,.38,1.05],
 akina:[.67,.19,.42,1.00],
 bayin:[.77,.64,.62,1.09],
};
export function installFinish(material,id){
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey?.call(material)??'';
 material.onBeforeCompile=function(shader,renderer){compile?.call(this,shader,renderer);
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float roadFinish;varying float roadFP;').replace('#include <begin_vertex>','#include <begin_vertex>\nroadFP=roadFinish;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float roadFP;').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*mix(.962,1.048,roadFP),.04,1.);');
  const wear=material.userData.pavementWear;
  if(!wear)return;
  shader.uniforms.pavementWearMap={value:wear};
  shader.uniforms.courseLarge={value:0};
  shader.uniforms.pavementProfile={value:new Float32Array(pavementProfiles[id]??pavementProfiles.ginestre)};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 pavementPt;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\npavementPt=vec3(position.xz,uv.x*2.1);');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 pavementPt;uniform sampler2D pavementWearMap;uniform vec4 pavementProfile;\n'+wearSample)
   .replace('#include <map_fragment>',`#include <map_fragment>
#define CGT_PAVING_SCAN
vec2 pavementTile=pavementPt.xy/30.;
vec4 pavementA=readRoadSurvey(mat2(.936,.352,-.352,.936),pavementTile,vec2(0.));
vec4 pavementB=readRoadSurvey(mat2(.561,-.827,.827,.561),pavementTile*1.17,vec2(3.18,9.67));
float pavementBlend=smoothstep(.22,.72,roadFP);
vec4 pavementScan=mix(pavementA,pavementB,.20+.60*pavementBlend);
float pavingVariation=clamp((pavementScan.r-.50)*1.48,-.52,.50);
float gritBand=smoothstep(4.68,6.24,abs(pavementPt.z)+1.42*(pavementA.r-.5));
vec3 mineral=vec3(.75,.49,.24)*pavementProfile.y*gritBand;
float jointPosition=.21+.18*(pavementB.r-.5);
float jointDist=abs(pavementPt.z-jointPosition);
float jointWidth=mix(.008,.024,pavementScan.r);
float pixelWidth=max(.004,fwidth(pavementPt.z));
float joint=(1.-smoothstep(jointWidth,jointWidth+pixelWidth,jointDist))*min(1.,jointWidth/pixelWidth);
float brokenJoint=smoothstep(.49,.65,pavementA.r)*(1.-smoothstep(.30,.59,pavementB.r));
float agedJoint=joint*pavementProfile.z*brokenJoint*(1.-smoothstep(.44,.76,roadFP));
diffuseColor.rgb*=pavementProfile.w*(1.+pavingVariation*pavementProfile.x-.36*agedJoint)*(1.+mineral);`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor*=clamp(pavementScan.a/.78,.79,1.08);
roughnessFactor=mix(roughnessFactor,.985,gritBand*.50*pavementProfile.y);`);
 };
 material.customProgramCacheKey=()=>key+'|dry-road-macro-grain-3'+(material.userData.pavementWear?'|aerial-scan':'');
}
// A second coordinate on the shoulder stores the distance past the pavement edge
// and local plant coverage. Same material/draw; reads the broad shoulder scan that
// the road already fetches. No third-party plant texture or transparent grass cards.
export function shoulderFinish(material,id){
 // In WebGL a secondary sampler must always be complete, even when its weight is
 // zero. Reuse the existing local micro-normal texture until regional albedo arrives.
 const fallback=material.normalMap;
 const amount=({ginestre:.67,alpine:.36,desert:.17,city:.035,forest:.98,akina:.88,bayin:.82})[id]??.5;
 const alluvial=id==='desert'||id==='forest';
 const coast=id==='ginestre',sediment=id==='desert'||id==='bayin';material.customProgramCacheKey=()=>'verge-local-soil-10/'+id;
 material.onBeforeCompile=s=>{
  const ref=material.userData.vergeScan,u=material.userData.vergeUniforms={vgScan:{value:ref?.map??fallback},vgSource:{value:ref?1:0},vgScale:{value:ref?.scale??.24},vgNeutral:{value:ref?.neutral??.20}};
  if(id==='desert')Object.assign(u,{
   vgScree:{value:ref?.scree??fallback},vgWash:{value:ref?.wash??fallback},
   vgMeasured:{value:ref?.wash&&ref.scree?1:0}
  });
  Object.assign(s.uniforms,u);
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 vergeBand;attribute float vergeContact;varying float vgSeat;varying vec2 vergeMix;varying vec3 vergePt;'+(coast?'attribute float vergeHabitat;varying float vgHab;':'')).replace('#include <begin_vertex>','#include <begin_vertex>\nvergeMix=vergeBand;vgSeat=vergeContact;vergePt=position;'+(coast?'vgHab=vergeHabitat;':''));
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${id==='desert'?'uniform sampler2D vgWash,vgScree; uniform float vgMeasured;':''}
varying vec2 vergeMix;varying vec3 vergePt;varying float vgSeat;${coast?'varying float vgHab;':''}uniform sampler2D vgScan;uniform float vgSource,vgScale,vgNeutral;
float vergeHash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float vergeNoise(vec2 u){vec2 i=floor(u),f=fract(u);f=f*f*(3.-2.*f);return mix(mix(vergeHash(i),vergeHash(i+vec2(1,0)),f.x),mix(vergeHash(i+vec2(0,1)),vergeHash(i+vec2(1)),f.x),f.y);}`)
  .replace('#include <map_fragment>',`#include <map_fragment>
vec2 trg=vergePt.xz*mat2(.88,.46,-.46,.88);
float vg=vergeNoise(trg*vec2(3.7,4.9)),strand=vergeHash(floor(trg*vec2(56.,12.)));
float gfade=1.-smoothstep(.20,1.1,max(fwidth(trg.x),fwidth(trg.y))*45.);
float cover=(.38+.62*vg)*vergeMix.y*(1.+gfade*.28*(strand-.5));
diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.89,.66),clamp(cover*${amount.toFixed(3)},0.,.9));
float rock=vergeHash(floor(trg*12.));diffuseColor.rgb*=1.+(rock-.5)*.15*(1.-vergeMix.y)*gfade;
// The worn stone and sand at the road joint are shared with the adjacent
// course. Avoid painting a second, evenly dark seal on the gravel.
float vgRunout=vergeNoise(trg*vec2(.52,.32)+vec2(-2.8,7.2));
float vgBreak=.60*(vgRunout-.5)+.29*(vg-.5);
float vgCoverage=1.-smoothstep(.025,.82,vgSeat+vgBreak*4.*vgSeat*(1.-vgSeat));
${sediment?`// A broad fan of spilled sediment has a finer, irregular leading edge.
float fan=vergeNoise(trg*vec2(.51,.24)+vec2(9.2,1.3));
float rake=vergeNoise(trg*vec2(2.4,1.2));
float mixedEdge=smoothstep(.06,.88,vergeMix.y+.44*(fan-.5)*sin(vergeMix.y*3.14159));
float fanCoverage=smoothstep(.37,.66,fan+rake*.16)*smoothstep(.11,1.12,vergeMix.x)*(1.-mixedEdge);
vec3 washedRubble=${id==='desert'?'vec3(.72,.57,.43)':'vec3(.66,.69,.50)'};
diffuseColor.rgb*=mix(vec3(1.),washedRubble,fanCoverage*(.61+.16*rock));`:''}
if(vgSource>.5&&vergeMix.y>.04){
 vec2 pu=${coast?'vec2(vergePt.x*.237+vergePt.z*.033,vergePt.z*.236-vergePt.x*.033)+vec2(2.1+(vgHab-.5)*1.8,(vgHab-.5)*1.45)':`vec2(vergePt.x*.92+vergePt.z*.21,vergePt.z*.92-vergePt.x*.21${id==='akina'||id==='alpine'?'':'+vergePt.y*.31'})*vgScale`};
 vec3 aa=texture2D(vgScan,pu).rgb;float broad=vergeNoise(vergePt.xz*.017+vec2(23.32,-7.13));
 ${coast?'vec3 soilTexture=mix(vec3(.80),aa*1.36,.9)*mix(.83,1.12,broad);':`vec2 twin=vec2(pu.y*.739-pu.x*.656,pu.y*.656+pu.x*.739)*.742+vec2(13.47,3.59);
 aa=mix(aa,texture2D(vgScan,twin).rgb,.67*smoothstep(.24,.80,broad));float lum=dot(aa,vec3(.23,.68,.09));
 vec3 soilTexture=mix(aa/max(.045,lum),vec3(1.),${id==='bayin'?'.85':'.49'})*clamp(.42+.58*lum/vgNeutral,.28,1.86)*(.92+.17*broad);`}
 // Old port endpoint was normalized to unit white; the two flat ribbons either
 // side of the driving surface were brighter than the slab they belonged to.
 ${id==='city'?`float portMineral=clamp(.41+1.87*dot(aa,vec3(.23,.68,.09)),.35,1.45);
 soilTexture=mix(vec3(.111,.122,.124),vec3(.135,.132,.119),broad*.62)*portMineral;`:''}
 ${alluvial?`// The coarse soil scan is a reflectance ratio relative to the terrain
 // vertex tint. It must not replace low-albedo aggregate with unit white
 // halfway along the apron. Keep the actual graded coarse stone exposed.
 float apron=vergeMix.x,runoff=vergeNoise(trg*vec2(.14,.26)+vec2(-5.4,3.7));
 float slump=vergeNoise(trg*vec2(1.23,.67));
 float intrusion=1.32*(runoff-.5)+.71*(slump-.5)+.32*(vg-.5);
 float transition=smoothstep(1.33,3.82,apron+intrusion)*smoothstep(.03,.48,vergeMix.y);
 float stoneY=dot(diffuseColor.rgb,vec3(.213,.715,.072));
 float mineral=clamp((stoneY-.46)*1.82,-.49,.56);
 vec3 washed=soilTexture*mix(.77,1.,smoothstep(2.75,4.02,apron))*
    (1.+mineral*(1.-smoothstep(2.3,3.90,apron))*.84);
 diffuseColor.rgb=mix(diffuseColor.rgb,washed,transition);
 ${id==='desert'?`if(vgMeasured>.5){
  // Match the map footprint and talus cross-section of the adjacent draw.
  // Resolve the fine scree while the soil pigment follows the full catchment.
  vec4 catchment=texture2D(vgWash,vergePt.xz/2640.+.5);
  vec2 bedding=mat2(.71,.704,-.704,.71)*vergePt.xz+vec2(broad-.5,.34*vergePt.y);
  vec3 deposits=texture2D(vgScree,(bedding+vec2(7.91,2.81))/8.4).rgb*2.-1.;
  vec3 localWash=mix(catchment.rgb,vec3(.404,.199,.079),.31);
  localWash=mix(localWash,vec3(.088,.081,.04),.58*catchment.a);
  float grading=smoothstep(.18,.82,.44+.48*deposits.g+.36*(slump-.5));
  vec3 fanSoil=mix(vec3(.179,.094,.055),vec3(.34,.191,.105),grading);
  fanSoil=mix(fanSoil,localWash,.63*smoothstep(5.,32.,length(vViewPosition)));
  fanSoil*=clamp(.89+.50*deposits.r+.25*deposits.b+.27*mineral,.51,1.32);
  // The scan is absolute. Divide out the raw survey tint which Three will
  // reapply at color_fragment. Keep the shadow under the rail posts.
  float washEdge=smoothstep(.51,2.93,apron+intrusion+.44*deposits.g);
  float edgeY=dot(vColor.rgb,vec3(.213,.715,.072));
  diffuseColor.rgb=mix(diffuseColor.rgb,fanSoil/max(vec3(.04),vColor.rgb)*
     clamp(.86+.65*edgeY,.81,1.08),washEdge);
 }` : ''}
 `:`float transition=${sediment?'mixedEdge':'smoothstep(.12,.99,vergeMix.y)'};diffuseColor.rgb=mix(diffuseColor.rgb,soilTexture,transition*(1.-(1.-transition)*.16*(1.-vg)));`}
}`).replace('#include <dithering_fragment>',`#include <dithering_fragment>
// RGB coverage only. The destination retains the wet-film tag, so this
// sediment transition cannot turn into a strip of screen-space reflection.
gl_FragColor.a=vgCoverage;`);
 };
}
// Native camera frustum culling of both road edges. Keep one full indexed
// mesh for terrain/geometry consumers; renderer.layer=0 only sees its local sectors.
// No repeated vertex/normal arrays, shadows use identical culling, no update loop.
export function chunkShoulders(T,group,full,rows,bands){
 const n=rows-1,stride=bands*rows,src=full.geometry,attr=src.attributes.position;
 full.visible=false;full.userData.auditMeshOnly=true;
 for(let side=0;side<2;side++)for(let i=0;i<n;i+=48){
  const end=Math.min(n,i+48),g=new T.BufferGeometry();
  for(const name in src.attributes)g.setAttribute(name,src.attributes[name]);
  const indices=src.index.array,from=(side*n+i)*(bands-1)*6,to=(side*n+end)*(bands-1)*6;
  g.setIndex(new T.BufferAttribute(indices.subarray(from,to),1));
  const box=new T.Box3(),p=new T.Vector3();for(let a=side*stride+i*bands;a<side*stride+(end+1)*bands;a++)box.expandByPoint(p.fromBufferAttribute(attr,a));
  // Optional toe sinks to terrain after menu draw; allow any normal fill beside
  // the course and the actual Bayin bridge's open span without recalc per tile.
  box.min.y-=10;box.max.y+=5;g.boundingBox=box;g.boundingSphere=box.getBoundingSphere(new T.Sphere());
  const m=new T.Mesh(g,full.material);m.name='Sealed road shoulder tile / '+side+':'+i;m.receiveShadow=true;
  m.renderOrder=1; // ground and opaque fixtures must already be in the depth buffer
  m.userData.vergeSector={side,start:i,end};group.add(m);
 }
}

// The cut-bank draw needs source alpha for contact coverage. The optics
// target also uses alpha for wetness. On resolved rain only, restore the
// water tag over the visible, metalled part using these very same triangles.
// The GL linker can drop the RGB shading and its samplers from this pass.
export function installShoulderFilm(T,group,foundation){
 const material=new T.MeshStandardMaterial({
  depthFunc:T.EqualDepth,depthWrite:false,blending:T.CustomBlending,
  blendSrc:T.ZeroFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.ZeroFactor
 });
 material.name='Shoulder / resolved wet-film coverage';
 material.customProgramCacheKey=()=>'shoulder-film/'+foundation;
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec2 vergeBand;varying float filmMargin;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nfilmMargin=vergeBand.x;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying float filmMargin;')
   .replace('#include <dithering_fragment>',`#include <dithering_fragment>
    if(filmMargin>${foundation.toFixed(2)})discard;
    gl_FragColor.rgb=vec3(0.);`);
 };
 const masks=[];
 for(const tile of group.children.filter(o=>o.userData.vergeSector)){
  const mask=new T.Mesh(tile.geometry,material);
  mask.name='Wet shoulder / '+tile.name;
  mask.renderOrder=tile.renderOrder+1;
  mask.userData.shoulderFilm=true;
  group.add(mask);masks.push(mask);
 }
 return {
  material,
  update(state){
   if(!Number.isFinite(state?.x)||!Number.isFinite(state?.z))return;
   for(const mask of masks){
    const {center,radius}=mask.geometry.boundingSphere;
    // The screen-space resolve ends at 98 m of view depth. Include the
    // chase offset and the diagonal of the wide mobile frustum.
    mask.visible=(state.x-center.x)**2+(state.z-center.z)**2<(radius+210)**2;
   }
  },
  dispose(){for(const mask of masks)group.remove(mask);material.dispose();}
 };
}
