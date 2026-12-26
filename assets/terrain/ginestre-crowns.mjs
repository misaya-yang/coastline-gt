import {lightFoliage} from '../../src/render/foliage-light.mjs';
// Forked woody coastal trees with dimensional needle and olive leaf packets.
import {coastForms} from './ginestre-biome-models.mjs';
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';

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

export function growGinestreCrown(T, {kind, variant, low = false, fullCanopy = false}) {
 const pine = kind === 'pine', cypress = kind === 'cypress';
 const mature = variant % 2 === 0;
 const rand = random(77713 + variant * 12359 + (pine ? 4 : 111));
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
   const illumination = shade*(.64+.51*Math.max(0,Math.min(1,y*.83+.21)));
   target.colors.push(colours[j]*illumination, colours[j+1]*illumination,
                      colours[j+2]*illumination);
   target.uvs.push(x,z);
   const v=kind==='olive'?(.749-.248*sprigs[j+1]):sprigs[j+1];
   target.sprigs.push((frame+sprigs[j])*.25,v,sprigs[j+2]);
  }
  for (const index of i) target.faces.push(first+index);
 }

 const [detailed, distant] = coastForms[cypress?'pine':kind];
 function foliageAt(tip, angle, spread, height, tint, far, outer=true) {
  const yaw = angle + between(-1,.76), grade = between(.87,1.19);
  // Older branch pads overlap along a fork. The silver olive sprays
  // spread and hang lower than the upward needle tufts.
  const depth=spread*(pine?1.69:1.86)*(fullCanopy?1.10:1);
  height*=pine?1.66:1.93;
  if (!low) packet(leaves,outer?detailed:distant,tip,yaw,depth,height,grade*tint);
  if (far) packet(coarseLeaves,distant,tip,yaw,depth*1.07,height,grade*tint*1.04);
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

 const wind = between(0, turn), lean = between(.07, pine ? .16 : .20);
 function at(y, shift = 0) {
  const curve = y * (pine ? y * 1.35 : .55 + y * .84);
  return vector(lean * Math.cos(wind) * curve + shift, y,
   lean * Math.sin(wind) * curve + .014 * Math.sin(y * 9.2));
 }
 const heights = pine ? [-.050,.015,.138,.332,.514,.664,.786,.865] : [-.060,.022,.161,.254,.362,.477,.595];
 const widths = pine ? [.036,.031,.024,.021,.018,.012,.008,.001] : [.054,.046,.038,.035,.028,.020,.008];
 tube(bark, heights.map(y => at(y)), widths, 11, wind);
 tube(coarseBark, heights.map(y => at(y)), widths, 6, wind);
 if(fullCanopy&&!pine){
  const whole=[at(-.019),extend(at(.18),wind+1.3,.045,.014),extend(at(.35),wind+1.0,.106,.045),
   extend(at(.50),wind+.8,.183,.048)];
  tube(bark,whole,[.052,.046,.032,.012],8,wind);
  tube(coarseBark,whole,[.052,.046,.032,.012],5,wind);
 }
 for (let j = 0; j < 4; j++) {
  const a = j * turn / 4 + wind + between(-.37,.37);
  const root = [at(.095), extend(at(.027),a,.038,0), extend(at(-.043),a,between(.065,.112),-.020)];
  tube(bark, root, [.023,.016,.0035], 6, a);
 }
 const count = pine ? (mature ? 9 : 8) : (mature ? 8 : 9);
 for (let j = 0; j < count; j++) {
  // Scaffolds bifurcate at different heights. A gap between adjacent limbs
  // stays open through both LODs, while the sky-facing needle pads overlap.
  const a = (j + .04 * Math.cos(5 * j)) * turn / count + between(-.32,.32) + wind;
  const root = at((pine ? .49 : .31) + j / count * .21 + between(-.06,.036));
  const windward = Math.cos(a - wind);
  const l = (pine ? (mature ? .44 : .32) : .35) * between(.74,1.12) * (1 + .14 * windward);
  // Older stone pines have a spreading, wind-parallel table of boughs.
  // The pruned olives open around their older centre and dip at the tips.
  const plane = pine ? (mature ? .84 : .78) : .73;
  const retreat = mature ? l * .19 : j/count * .21;
  const downwind=.042*Math.sin(a+wind*.82)+.045*Math.cos(2.7*a);
  const height = plane - retreat + between(-.081,.073) + .051 * windward + downwind;
  const mid = extend(root, a, l * .39, (height - root.y) * .56);
  const tip = extend(mid, a + between(-.37,.43), l * .53, height - mid.y);
  const limb = pine ? between(.011,.023) : between(.017,.031);
  tube(bark, [root,mid,tip], [limb,limb * .63,.002], 7, a);
  tube(coarseBark, [root,mid,tip], [limb,limb * .63,.002], 4, a);
  for (const fork of [-1,0,1]) {
   const theta = a + fork * between(.50,1.04);
   const split = mid.clone().lerp(tip, fork ? .28 : .70);
   const end = extend(split, theta, l * between(.25,.43), between(.035,.079));
   tube(bark, [split,end], [limb * .36,.0010], 4, theta);
   // A lower side shoot interrupts the silhouette along exposed branches.
   if (fork && j%2===0 && !low) {
    const bud=split.clone().lerp(end,.66);
    const down=extend(bud,theta-.61*fork,l*.26,-.101);
    tube(bark,[bud,down],[limb*.16,.001],3,theta);
    foliageAt(down,theta,.115,.107,.90,false,false);
   }
   const spread=pine ? between(.116,.163) : between(.111,.154);
   const depth=pine ? between(.097,.139) : between(.112,.155);
   foliageAt(end,theta,spread,depth,between(.94,1.22),
             fork===0 || (j+fork)%3!==0, fork===0 || (j+fork)%2===0);
  }
 }
 for(let j=0;j<6;j++){
  const angle=wind+j*gold;
  const y=pine?.75+.024*(j%3):.66+.036*(j%4);
  const base=extend(at(y),angle,.09+.033*j,.036);
  foliageAt(base,angle,between(.097,.128),between(.103,.137),.94,j%2===0,false);
 }
 if(fullCanopy)for(let j=0;j<4;j++){
  const angle=wind+j*gold, y=(pine?.66:.56)+j*.035;
  const bud=extend(at(y),angle,.13+j*.018,.067);
  tube(bark,[at(y-.09),bud],[.009,.002],5,angle);
  foliageAt(bud,angle,.157,.123,.93+j*.018,true,false);
 }
 const crown = at(pine ? .883 : .78);
 foliageAt(crown,wind,mature ? .172 : .153,pine ? .126 : .147,1.12,true);
 for (let j=0;j<(pine ? 6 : 4);j++) {
  const angle=wind+j*gold;
  const fork=extend(at(pine ? .788 : .723),angle,between(.095,.247),between(.045,.121));
  foliageAt(fork,angle,between(.094,.124),between(.081,.114),between(.94,1.16),j%2===0);
 }

 const near = low ? [geometry(T,coarseBark), geometry(T,coarseLeaves)] :
  [geometry(T,bark), geometry(T,leaves)];
 const far = low ? near : [geometry(T,coarseBark), geometry(T,coarseLeaves)];
 return {near,far};
}

export function ginestreSprigMaterial(T,olive,low) {
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide,envMapIntensity:.36,
                                           alphaTest:low?.17:.28,alphaToCoverage:!low});
 const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide,alphaTest:.23});
 if(!canLoadCoastal())return {material,shadow,ready:Promise.resolve()};
 const source={value:null},ready={value:0};
 const loading=coastalTexture(T,olive?'tree-v95/flora-atlas.webp':'tree-v95/dense-needles.webp').then(texture=>{
  if(olive){texture.flipY=false;texture.needsUpdate=true;}
  source.value=texture;
  ready.value=1;
 }).catch(()=>{});
 for(const [target,lit] of [[material,true],[shadow,false]]){
  target.customProgramCacheKey=()=>`ginestre-sprig-${olive?'olive':'needle'}-${lit?'surface':'shadow'}`;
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
       float side=1.-smoothstep(.16,.43,abs(fract(vSprigCover.x*4.)-.5));
       float stem=${olive?'1.-fract(vSprigCover.y*4.)':'vSprigCover.y'};
       float inner=side*smoothstep(.09,.32,stem)*(1.-smoothstep(.65,.92,stem));
       // A mip contains several leaves per pixel. Restore projected area
       // through the central vein while retaining the scalloped outer gaps.
       float retained=vSprigCover.z>1.5?.12+.26*inner:.035+.33*inner;
       sprig.a=min(1.,sprig.a*1.24);
       diffuseColor.a*=max(sprig.a,retained);
       ${lit?'diffuseColor.rgb*=.23+min(1.11,6.3*dot(sprig.rgb,vec3(.21,.72,.07)));':''}
      }
      #include <alphatest_fragment>`);
  };
 }
 lightFoliage(T,material,{center:olive?.55:.63,spread:olive?1.37:1.10,transmission:.21});
 return {material,shadow,ready:loading};
}

/** Preserve the instancing and culling of the existing foliage batches. */
export function dressGinestreCrowns(T, root, {low = false} = {}) {
 const trees = new Map([['stone pine','pine'], ['olive','olive'], ['cypress','cypress']]);
 const needles=ginestreSprigMaterial(T,false,low), olive=ginestreSprigMaterial(T,true,low);
 let batches = 0;
 for (const [label, kind] of trees) {
  const near = root.children.filter(o => o.name === 'Detailed ' + label + ' branches & canopy sprays');
  const nearBark = root.children.filter(o => o.name === 'Detailed ' + label + ' bark and root forks');
  const far = root.children.filter(o => o.name === 'Far ' + label + ' branches & canopy sprays');
  const farBark = root.children.filter(o => o.name === 'Far ' + label + ' bark and root forks');
  for (let variant = 0; variant < near.length; variant++) {
   const leaf = near[variant];
   if (leaf.userData.ginestreForkedCrown) continue;
   const form = growGinestreCrown(T,{kind,variant,low});
   for (const [mesh, replacement] of [[nearBark[variant],form.near[0]], [leaf,form.near[1]],
    [farBark[variant],form.far[0]], [far[variant],form.far[1]]]) {
    mesh.geometry.dispose();
    mesh.geometry = replacement;
    if (mesh === leaf || mesh === far[variant]) {
     const style=kind==='olive'?olive:needles;
     mesh.material=style.material;
     mesh.customDepthMaterial=style.shadow;
    }
    mesh.userData.ginestreForkedCrown = true;
    batches++;
   }
  }
 }
 return batches;
}
