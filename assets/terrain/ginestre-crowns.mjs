import {lightFoliage} from '../../src/render/foliage-light.mjs';
// Forked woody coastal trees with dimensional needle and olive leaf packets.
import {coastForms} from './ginestre-biome-models.mjs';
import {canLoadCoastal,coastalTexture,terrainTile} from './coastal-scans.mjs';

const turn = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const gold = 2.39996323;

function random(seed) {
 return () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
 };
}

function geometry(T, data) {
 const g = new T.BufferGeometry();
 g.setAttribute('position', new T.Float32BufferAttribute(data.points, 3));
 g.setAttribute('color', new T.Float32BufferAttribute(data.colors, 3));
 g.setAttribute('uv', new T.Float32BufferAttribute(data.uvs, 2));
 g.setAttribute('sprigCover',new T.Float32BufferAttribute(data.sprigs,3));
 g.setIndex(data.faces);
 g.computeVertexNormals();
 g.computeBoundingBox();
 g.computeBoundingSphere();
 return g;
}

export function growGinestreCrown(T, {kind, variant, low = false, fullCanopy = false, skyline = false}) {
 const pine = kind === 'pine', cypress = kind === 'cypress';
 const chestnut=kind==='chestnut',scrub=kind==='lentisk',evergreen=kind==='oak'||chestnut||scrub;
 const mature = variant % 2 === 0;
 const rand = random(77713 + variant * 12359 + (pine ? 4 : evergreen ? chestnut?86:49 : 111));
 const between = (a, b) => mix(a, b, rand());
 const vector = (x, y, z) => new T.Vector3(x, y, z);
 const extend = (from, angle, horizontal, vertical) => from.clone().add(
  vector(Math.cos(angle) * horizontal, vertical, Math.sin(angle) * horizontal));
 const data = () => ({points:[], colors:[], uvs:[], faces:[], sprigs:[]});
 const bark = data(), leaves = data();
 // The two detail levels share branch and foliage attachment points.
 const coarseBark = data(), coarseLeaves = data();

 function tube(target, points, widths, sides, phase) {
  const start = target.points.length / 3;
  let length = 0, previous = vector(.19, 0, 1);
  points.forEach((point, j) => {
   const axis = points[Math.min(j + 1, points.length - 1)].clone()
    .sub(points[Math.max(0, j - 1)]).normalize();
   previous.addScaledVector(axis, -axis.dot(previous)).normalize();
   const side = new T.Vector3().crossVectors(axis, previous);
   if (j > 0) length += point.distanceTo(points[j - 1]);
   for (let k = 0; k <= sides; k++) {
    const phi = k / sides * turn;
    const r = widths[j] * (1 + .14 * Math.cos(phi * 3 + .61 * j + phase));
    const p = point.clone().addScaledVector(previous, Math.cos(phi) * r)
     .addScaledVector(side, Math.sin(phi) * r);
    const tone = (.81 + .17 * Math.cos(phi + phase) + .06 * j / points.length) *
     (j === 0 ? .84 : 1);
    target.points.push(p.x, p.y, p.z);
    target.colors.push(tone * 1.01, tone, tone * (pine ? .90 : .94));
    target.uvs.push(k / sides, length * 4.3 + phase * .05);
    target.sprigs.push(0,0,0);
    if (j < points.length - 1 && k < sides) {
     const a = start + j * (sides + 1) + k, b = a + sides + 1;
     target.faces.push(a,a+1,b,a+1,b+1,b);
    }
   }
  });
 }

 function packet(target, model, root, angle, spread, height, shade) {
  const first = target.points.length / 3;
  const c = Math.cos(angle), s = Math.sin(angle);
  const {p, i, c: colours, s: sprigs} = model;
  const frame=Math.abs(Math.floor(angle*8.41+spread*32))%4;
  for (let j = 0; j < p.length; j += 3) {
   const x = p[j], y = p[j+1], z = p[j+2];
   target.points.push(root.x + spread * (c*x - s*z), root.y + height*y,
                      root.z + spread * (s*x + c*z));
   // Fold the lighting around each secondary fork as well as the whole
   // tree, so that higher and windward clusters have distinct lobes.
   const illumination = shade*(.70+.52*Math.max(0,Math.min(1,y*.83+.27)));
   target.colors.push(colours[j]*illumination, colours[j+1]*illumination,
                      colours[j+2]*illumination);
   target.uvs.push(x,z);
   const v=kind==='olive'?(.506+.236*sprigs[j+1]):sprigs[j+1];
   const tile=(frame+sprigs[j+2]-1)&3;
   target.sprigs.push((tile+sprigs[j])*.25,v,1);
  }
  for (const index of i) target.faces.push(first+index);
  if(scrub||skyline||target!==leaves)return;
  // Each nine-point Blender fan is curved around a midrib. The first
  // four forks start below the terminal bud, the outer ones can start
  // a full half-spread away. Span that gap with a solid, tapered twig.
  // Append to the trunk batch so coverage mips never erase the support.
  const wood=bark;
  for(let row=0;row<p.length/3;row+=9){
   const tip=vector().fromArray(target.points,(first+row+4)*3);
   const axis=tip.clone().sub(root);
   if(axis.lengthSq()<1e-7)continue;
   axis.normalize();
   const side=vector(-axis.z,0,axis.x);
   if(side.lengthSq()<1e-7)side.set(1,0,0);
   side.setLength(.035*spread);
   const above=vector().crossVectors(axis,side),base=wood.points.length/3;
   for(let k=0;k<4;k++){
    const a=2.09439510239*k;
    const point=k===3?tip:root.clone().addScaledVector(side,Math.cos(a)).addScaledVector(above,Math.sin(a));
    wood.points.push(point.x,point.y,point.z);
    wood.uvs.push(k*.31,angle+(k===3?.68:0));
    wood.sprigs.push(0,0,0);
    wood.colors.push(.68,.58,.43);
    if(k<3)wood.faces.push(base+k,base+(k+1)%3,base+3);
   }
  }
 }

 const [detailed, distant] = coastForms[cypress?'pine':evergreen?'evergreen':kind];
 function foliageAt(tip, angle, spread, height, tint, far, outer=true) {
  const yaw=angle+between(-1,.76),grade=between(.90,1.14);
  const r=spread*(fullCanopy?1.08:1);
  if (!low) packet(leaves,outer?detailed:distant,tip,yaw,r,height,grade*tint);
  if (far) packet(coarseLeaves,distant,tip,yaw,r*1.10,height*1.05,grade*tint);
 }

 if(scrub){
  // Many stems emerge at the root and arc out from beneath each other.
  // Bark and shoots use one mesh. A zero sprig weight leaves the wood
  // opaque in both the visible and shadow passes.
  function twig(target,points,radii,sides,a){
   const start=target.colors.length;
   tube(target,points,radii,sides,a);
   for(let i=start;i<target.colors.length;i+=3){
    const tone=target.colors[i];
    target.colors[i]=tone*.086;target.colors[i+1]=tone*.061;target.colors[i+2]=tone*.031;
   }
  }
  const exposure=variant===2?.68:variant===0?.89:1;
  const drift=between(.06,.15);
  for(let i=0;i<9;i++){
   const a=i*gold+between(-.13,.13),out=between(.232,.454)*(i===8?.24:1);
   const h=(.45+.064*Math.sin(a*2.79)-.46*out)*exposure;
   const foot=vector(.044*Math.cos(a),-.035,.044*Math.sin(a));
   const knee=extend(foot,a-.12,out*.39,h*.55);
   const tip=extend(knee,a,out*.61,h*.45);tip.x+=drift;
   const bud=extend(knee,a+1.21,.075,h*.33);
   if(!low){
    twig(leaves,[foot,knee,tip],[.014,.009,.002],5,a);
    twig(leaves,[knee,bud],[.006,.001],3,a);
   }
   twig(coarseLeaves,[foot,knee,tip],[.015,.010,.002],3,a);
   twig(coarseLeaves,[knee,bud],[.006,.001],3,a);
   const grade=.76+.33*(h+.33);
   foliageAt(tip,a,between(.148,.204),.192*exposure,grade,true);
   foliageAt(bud,a+.63,between(.141,.184),.181*exposure,grade*.93,true);
  }
  const mid=geometry(T,coarseLeaves);
  return {near:low?mid:geometry(T,leaves),far:mid};
 }

 if (cypress) {
  // The cypress is a narrow upright crown with foliage ascending along the
  // trunk, unlike the separate radiating pads of the umbrella pine.
  const axis=between(0,turn), drift=between(.035,.088);
  const atHeight=y=>vector(drift*y*y*Math.cos(axis),y,drift*y*y*Math.sin(axis));
  const levels=[-.064,.056,.23,.43,.63,.86,.997];
  const sizes=[.025,.024,.020,.015,.010,.006,.0012];
  tube(bark,levels.map(atHeight),sizes,7,axis);
  tube(coarseBark,levels.map(atHeight),sizes,4,axis);
  // Boughs bend upward around the axis in a spiral. Each bough is a
  // curved foliage mesh with width, lift and several differently tilted
  // cross-sections. Five directions hold the silhouette through a turn.
  function spray(target,root,angle,reach,width,rise,tone,frame) {
   const first=target.points.length/3,c=Math.cos(angle),s=Math.sin(angle);
   const outline=[.068,.84,1.0,.69,.035];
   for(let j=0;j<5;j++){
    const t=j/4;
    for(let i=-1;i<=1;i++){
     const cross=width*i*outline[j],radial=reach*(.19*t+.82*t*t)
      +width*outline[j]*(i===0?.44:-.18);
     const y=rise*t+width*.18*i*Math.sin(t*Math.PI);
     target.points.push(root.x+c*radial-s*cross,root.y+y,root.z+s*radial+c*cross);
     const lit=tone*(.74+.32*t+.10*(i===0));
     target.colors.push(.054*lit,.096*lit,.051*lit);
     target.uvs.push(i*.5+.5,t);
     target.sprigs.push((frame+.5+i*.466)*.25,.023+.95*t,2);
    }
    if(j<4)for(let i=0;i<2;i++){
     const a=first+j*3+i,b=a+3;
     target.faces.push(a,b,a+1,b,b+1,a+1);
    }
   }
  }
  const spread=mature?.157:.124;
  for(let j=0;j<16;j++){
   const t=j/15,y=.104+.82*t+between(-.019,.019);
   const field=.87+.13*Math.cos(j*1.41+axis)+.04*Math.sin(j*3.17);
   const radius=spread*field*(.45+.49*Math.sin(t*Math.PI))*(1-.66*t);
   for(let i=0;i<5;i++){
    const az=axis+j*.59+i*turn/5+between(-.22,.23);
    const reach=radius*between(.77,1.22);
    const height=between(.117,.231)*(1-.52*t),width=reach*between(.55,.90)+.014;
    const root=extend(atHeight(y),az,reach*.21,between(-.02,.019));
    const tint=between(.80,1.21),frame=(i+j)%4;
    if(!low)spray(leaves,root,az,reach,width,height,tint,frame);
    if(i%2===0||j%3===0)spray(coarseLeaves,root,az,reach*1.08,width*1.22,height,tint,frame);
    if(!low&&j%3===1&&i%2===0){
     const twig=extend(root,az,reach*.58,height*.58);
     tube(bark,[root,twig],[.0033,.0010],3,az);
    }
   }
  }
  const reduced=[geometry(T,coarseBark),geometry(T,coarseLeaves)];
  return {near:low?reduced:[geometry(T,bark),geometry(T,leaves)],far:reduced};
 }

 // A dominant leader, secondary scaffold limbs and independently forked
 // tips. The first scaffold sets the crown profile, unlike evenly spaced
 // spokes ending on one circle. Distances are fractions of tree height.
 const wind=between(0,turn),lean=between(.038,pine?.149:.116);
 const xLean=lean*Math.cos(wind),zLean=lean*Math.sin(wind);
 function at(y) {
  const curve=y*(.36+y*.89);
  return vector(xLean*curve+.017*Math.sin(y*11.8),y,zLean*curve+.013*Math.sin(y*9.2));
 }
 const olive=kind==='olive';
 const size=olive?.052:pine?.032:.038;
 const heights=olive?[-.075,.014,.13,.24,.31,.45,.57,.68]:
  [-.063,.015,.136,.29,.463,.654,.78,.87];
 const widths=[1.33,1,.79,.70,.594,.46,.27,.07].map(r=>r*size);
 const limb=(points,thickness,sides=7,coarse=4,phase=wind)=>{
  if(!low)tube(bark,points,thickness,sides,phase);
  if(coarse){
   if(skyline&&points.length<=4){
    if(points.length>3)tube(coarseBark,[points[0],points.at(-1)],[thickness[0],thickness.at(-1)],3,phase);
   }else tube(coarseBark,points,thickness,coarse,phase);
  }
 };
 limb(heights.map(at),widths,10,5);
 for(let j=0;j<5;j++){
  const a=j*turn/5+wind+between(-.37,.37);
  const start=at(.093);
  limb([start, extend(at(.027),a,size*1.22,0),extend(at(-.033),a,between(.071,.113),-.015)],
    [size*.58,size*.50,.002],5,0,a);
 }
 const count=pine?(mature?7:6):olive?5:7;
 const breadth=pine?(mature?.448:.279):olive?.395:chestnut?.304:.358;
 const phase=between(0,turn);
 for(let j=0;j<count;j++){
  const a=phase+gold*j+between(-.22,.22);
  const level=(j+between(-.31,.31))/count;
  const attach=olive?.12+.24*level:pine?(mature?.44:.292)+.24*level:.214+.39*level;
  const reach=breadth*between(.77,1.14)*(1+.15*Math.cos(a-wind))*(1-.31*level);
  const terrace=.043*Math.cos(a-wind)+.025*Math.sin(a*3.9+phase);
  const height=(pine?(mature?.665:.466):olive?.42:.385)+
    (pine&&mature?.158:olive?.286:.38)*level+terrace+between(-.044,.048);
  const root=at(attach);
  const knee=extend(root,a+between(-.42,.42),reach*.26,(height-attach)*.26);
  const joint=extend(knee,a,reach*.38,(height-attach)*.47);
  const tip=extend(joint,a+between(-.25,.25),reach*.36,height-joint.y);
  const girth=between(.80,1.16)*(olive?.025:.016)*(1-.48*level);
  limb([root,knee,joint,tip],[girth,girth*.88,girth*.54,.0036],7,4,a);
  const span=(olive?.197:evergreen?.203:mature?.19:.148)*between(.78,1.15);
  const rise=(olive?.198:evergreen?.213:pine&&mature?.143:.160)*between(.76,1.18);
  // Outward spread and a second strip of shoots sloping back up to
  // the leader. Both tiers share the axes at the fork and the crown rim.
  for(let toe=0;toe<5;toe++){
   const theta=a+[.07,-1.35,1.17,2.74,-.4][toe]+between(-.36,.36);
   const anchor=toe===0?tip:toe===4?knee:joint.clone().lerp(tip,between(.13,.73));
   const length=span*between(.35,.82);
   const lift=rise*between(-.18,.42)+(toe===3?.106:toe===4?.012:.016);
   const newTip=extend(anchor,theta,length,lift);
   const last=extend(anchor,theta-.24,length*.48,lift*.61);
   const retained=skyline?toe===0||toe===1&&j%3===0:toe<3||toe===3&&j%2===0;
   limb([anchor,last,newTip],[girth*.43,girth*.27,.001],4,retained?3:0,theta);
   const t=toe===4?.83:toe===3?1.11:1.0;
   foliageAt(newTip,theta,span*(skyline?1.39:toe===4?.81:1),rise*(skyline?1.17:1),t*between(.89,1.16),retained,toe<3||j%2===0);
  }
 }
 const crown=at(olive?.68:.87);
 foliageAt(crown,wind,olive?.15:.205,olive?.195:.139,1.10,true);
 for(let j=0;j<(pine?6:7);j++){
  const a=wind+gold*j,root=at(olive?.48:.694);
  const tip=extend(root,a,between(.075,.198),between(.065,.224));
  limb([root,tip],[.009,.002],5,j%2===0?3:0,a);
  foliageAt(tip,a,between(.128,.215),between(.131,.181),between(.92,1.19),j%(skyline?3:2)===0);
 }

 const near = low ? [geometry(T,coarseBark), geometry(T,coarseLeaves)] :
  [geometry(T,bark), geometry(T,leaves)];
 const far = low ? near : [geometry(T,coarseBark), geometry(T,coarseLeaves)];
 return {near,far};
}

export function ginestreSprigMaterial(T,kind,low,sharedAtlas) {
 // Keep the original olive/needle flag for standalone art previews.
 if(typeof kind==='boolean')kind=kind?'olive':'pine';
 const olive=kind==='olive',scrub=kind==='lentisk',evergreen=kind==='oak'||scrub;
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide,envMapIntensity:.36,
                                           alphaTest:low?.25:.32,alphaToCoverage:!low});
 const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide,alphaTest:.23});
 if(!canLoadCoastal())return {material,shadow,ready:Promise.resolve()};
 const source={value:null},ready={value:0};
 const atlas=sharedAtlas??coastalTexture(T,olive?'tree-v95/flora-atlas.webp':evergreen?'woodland-v98/alder-boughs.webp':'tree-v95/dense-needles.webp');
 const loading=atlas.then(texture=>{
  if(olive){texture.flipY=false;texture.needsUpdate=true;}
  source.value=texture;
  ready.value=1;
 }).catch(()=>{});
 for(const [target,lit] of [[material,true],[shadow,false]]){
  target.customProgramCacheKey=()=>`ginestre-sprig-${kind}-${lit?'surface':'shadow'}`;
  target.onBeforeCompile=shader=>{
   shader.uniforms.ginestreLeafClips=source;
   shader.uniforms.ginestreSprigReady=ready;
   shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nattribute vec3 sprigCover;varying vec3 vSprigCover;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvSprigCover=sprigCover;');
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying vec3 vSprigCover;uniform sampler2D ginestreLeafClips;uniform float ginestreSprigReady;')
    .replace('#include <alphatest_fragment>',`
      if(ginestreSprigReady>.5&&vSprigCover.z>.5){
       vec4 sprig=texture2D(ginestreLeafClips,vSprigCover.xy,-.62);
       // Preserve the photographed inter-leaf gaps. Coverage is corrected
       // only as mip levels merge individual leaves into the branch.
       float grain=max(length(dFdx(vSprigCover.xy)),length(dFdy(vSprigCover.xy)));
       float minified=smoothstep(.005,.066,grain);
       float reach=${olive?'1.94':'1.24'}+minified*${olive?'1.41':'.76'};
       // A cropped shoot fan tapers into the last pair of leaves.
       // Keep the deliberately wider minified silhouette of distant trees.
       ${!scrub&&!low?`float along=${olive?'(vSprigCover.y-.506)/.236':'vSprigCover.y'};
       float across=abs(fract(vSprigCover.x*4.)-.5)*2.;
       float tip=along+.34*across*across;
       float contour=1.-smoothstep(.87,1.02,tip);
       contour*=1.-smoothstep(.75,1.,across);
       sprig.a*=mix(contour,1.,minified);`:''}
       diffuseColor.a*=min(1.,sprig.a*reach);
       ${lit?`float lightness=dot(sprig.rgb,vec3(.22,.70,.08));
       vec3 leafTone=clamp(sprig.rgb/max(lightness,.05),vec3(.46),vec3(1.55));
       diffuseColor.rgb*=mix(vec3(1.),leafTone,.33)*
        clamp(.32+lightness*${evergreen?'4.35':olive?'4.60':'6.24'},.34,1.63);`:''}
      }
      #include <alphatest_fragment>`);
  };
 }
 lightFoliage(T,material,{center:scrub?.18:olive?.55:.60,spread:scrub?.75:olive?1.37:1.10,transmission:scrub?.31:.24});
 return {material,shadow,ready:loading,atlas};
}

// Keep one local pair per growth form and terrain lifetime. Distant belts,
// cropped trees and whole groves share both geometry and image requests.
const libraries=new WeakMap();
export function ginestreTreeSet(T,root,low){
 if(libraries.has(root))return libraries.get(root);
 const needles=ginestreSprigMaterial(T,'pine',low);
 const broad=ginestreSprigMaterial(T,'olive',low);
 let evergreen,maquis;
 const trunk=new T.MeshStandardMaterial({vertexColors:true,roughness:.97,
  side:T.DoubleSide,envMapIntensity:.33,color:0xd9caba,name:'Ginestre / bark and supporting branches'});
 const barkReady=canLoadCoastal()?terrainTile(T,'pine-bark.webp')
  .then(map=>{trunk.map=map;trunk.needsUpdate=true;}).catch(()=>null):Promise.resolve();
 const forms=new Map();
 function lentisk(variant,reduced){
  const key='lentisk/'+variant;
  const style=maquis??=ginestreSprigMaterial(T,'lentisk',low,evergreen?.atlas);
  if(!forms.has(key))forms.set(key,growGinestreCrown(T,{kind:'lentisk',variant,low}));
  return {...style,geometry:forms.get(key)[reduced?'far':'near']};
 }
 function crown(kind,variant,fullCanopy=false,reduced=false,skyline=false){
  const coarse=low||reduced||skyline;
  const key=kind+'/'+variant+'/'+fullCanopy+'/'+coarse+'/'+skyline;
  if(!forms.has(key)){
   const foliage=kind==='pine'||kind==='cypress'?needles:kind==='olive'?broad:
    (evergreen??=ginestreSprigMaterial(T,'oak',low,maquis?.atlas));
   const geometry=growGinestreCrown(T,{kind,variant,low:coarse,fullCanopy,skyline});
   const parts=pair=>[{geometry:pair[0],material:trunk},
    {geometry:pair[1],material:foliage.material,depth:foliage.shadow}];
   forms.set(key,parts(coarse?geometry.far:geometry.near));
   if(!coarse)forms.set(kind+'/'+variant+'/'+fullCanopy+'/true/false',parts(geometry.far));
  }
  return forms.get(key);
 }
 const library={crown,lentisk,get ready(){return Promise.all([needles.ready,broad.ready,barkReady,evergreen?.ready,maquis?.ready]);}};
 libraries.set(root,library);
 return library;
}

/** Preserve the instancing and culling of the existing foliage batches. */
export function dressGinestreCrowns(T, root, {low = false} = {}) {
 const trees = new Map([['stone pine','pine'], ['olive','olive'], ['cypress','cypress']]);
 const treesForScene=ginestreTreeSet(T,root,low);
 let batches = 0;
 for (const [label, kind] of trees) {
  const near = root.children.filter(o => o.name === 'Detailed ' + label + ' branches & canopy sprays');
  const nearBark = root.children.filter(o => o.name === 'Detailed ' + label + ' bark and root forks');
  const far = root.children.filter(o => o.name === 'Far ' + label + ' branches & canopy sprays');
  const farBark = root.children.filter(o => o.name === 'Far ' + label + ' bark and root forks');
  for (let variant = 0; variant < near.length; variant++) {
   const leaf = near[variant];
   if (leaf.userData.ginestreForkedCrown) continue;
   const close=treesForScene.crown(kind,variant);
   const back=treesForScene.crown(kind,variant,false,true);
   const form={near:close.map(p=>p.geometry),far:back.map(p=>p.geometry)};
   for (const [mesh, replacement] of [[nearBark[variant],form.near[0]], [leaf,form.near[1]],
    [farBark[variant],form.far[0]], [far[variant],form.far[1]]]) {
    mesh.geometry.dispose();
    mesh.geometry = replacement;
    if (mesh === leaf || mesh === far[variant]) {
     const style=close[1];
     mesh.material=style.material;
     mesh.customDepthMaterial=style.depth;
    }
    mesh.userData.ginestreForkedCrown = true;
    batches++;
   }
  }
 }
 return batches;
}
