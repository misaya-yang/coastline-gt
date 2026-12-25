// Curved, forked coastal tree forms. The leaf quads use the existing needle
// photographs and painted olive atlas, with different branch structures for
// mature and younger trees. Lengths below are fractions of plant height.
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
 g.setIndex(data.faces);
 g.computeVertexNormals();
 g.computeBoundingBox();
 g.computeBoundingSphere();
 return g;
}

export function growGinestreCrown(T, {kind, variant, needleV = [0, 1], low = false}) {
 const pine = kind === 'pine';
 const mature = variant % 2 === 0;
 const rand = random(77713 + variant * 12359 + (pine ? 4 : 111));
 const between = (a, b) => mix(a, b, rand());
 const vector = (x, y, z) => new T.Vector3(x, y, z);
 const extend = (from, angle, horizontal, vertical) => from.clone().add(
  vector(Math.cos(angle) * horizontal, vertical, Math.sin(angle) * horizontal));
 const data = () => ({points:[], colors:[], uvs:[], faces:[]});
 const bark = data(), leaves = data();
 // Separate branchlet drift from scaffold randomness. Both tiers still
 // share fork positions, and smaller tips disappear into the large pads.
 const gust = random(348771 + 817*variant + (pine ? 14 : 0));
 // Assemble both detail levels from the same skeleton and random stream.
 // Simplified limbs and a subset of larger sprouts use the same anchor points.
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
    if (j < points.length - 1 && k < sides) {
     const a = start + j * (sides + 1) + k, b = a + sides + 1;
     target.faces.push(a,a+1,b,a+1,b+1,b);
    }
   }
  });
 }

 function twig(target, base, angle, lift, roll, length, width, tile, shade) {
  const dir = vector(Math.cos(angle), lift, Math.sin(angle)).normalize();
  const span = vector(-dir.z, 0, dir.x).normalize().applyAxisAngle(dir, roll);
  const a = base.clone().addScaledVector(dir, -.07 * length);
  const b = base.clone().addScaledVector(dir, .93 * length);
  const start = target.points.length / 3;
  const [v0, v1] = pine ? needleV : [.5029, .7471];
  for (let i = 0; i < 4; i++) {
   const point = i < 2 ? a : b;
   const offset = (i % 2 ? .5 : -.5) * width * (i < 2 ? 1 : .83);
   const p = point.clone().addScaledVector(span, offset);
   target.points.push(p.x, p.y, p.z);
   target.uvs.push((tile + (i % 2 ? .986 : .014)) * .25, i < 2 ? v0 : v1);
   const v = shade * (i < 2 ? .76 : 1.02);
   target.colors.push(v * (pine ? .91 : .95), v, v * (pine ? .83 : 1.0));
  }
  target.faces.push(start,start + 1,start + 2,start + 1,start + 3,start + 2);
 }

 function foliageAt(tip, angle, spread, length, illum, layer) {
  const phase = between(-.31, .31);
  const shoots = layer ? 26 : 16;
  for (let j = 0; j < shoots; j++) {
   const a = angle + j * gold + phase;
   const r = Math.sqrt((j + .4) / shoots) * spread;
   const dome = (1 - (r/spread)**2) * (pine ? .056 : .067);
   const root = extend(tip, a, r, between(-.047, .060) + dome);
   const lift = between(-.29, pine ? .91 : .69);
   const roll = between(-1.34, 1.18);
   const l = length * between(.71, 1.15);
   const w = l * between(.67, .97);
   const tile = (rand() * 4) | 0;
   const tint = between(.82, 1.12) * illum;
   // Shade the back of a clump and vary the orientation of needles
   // emerging above its envelope. Single broad quads read as paddle leaves.
   const skirt = Math.min(1,Math.max(0,(root.y-tip.y+.043)*6.4));
   const outer = r/spread;
   const shade = tint*(.60+.28*skirt+.24*outer);
   const shootLength = l*(pine?.84:.98);
   twig(leaves, root, a, lift, roll, shootLength, w*(pine?.64:.82), tile, shade);
   if(!low && (pine || j%2===0)){
    const hand = j%2===0?1:-1;
    const offset = extend(root,a,shootLength*.32,lift*shootLength*.32);
    const turn = a+hand*(.28+gust()*.70);
    const height = .86*lift+.62*(gust()-.27);
    twig(leaves,offset,turn,height,roll+hand*(.59+gust()*.74),
         shootLength*(.43+gust()*.41),w*(.33+.21*gust()),(tile+2)%4,shade*1.03);
   }
   if (j % 3 === 1) twig(coarseLeaves,root,a,lift,roll,l*1.06,w*(pine?.98:1.18),tile,shade);
  }
 }

 const wind = between(0, turn), lean = between(.07, .15);
 function at(y, shift = 0) {
  const curve = y * (pine ? y * 1.35 : .55 + y * .84);
  return vector(lean * Math.cos(wind) * curve + shift, y,
   lean * Math.sin(wind) * curve + .014 * Math.sin(y * 9.2));
 }
 const heights = pine ? [-.050,.015,.138,.332,.514,.664,.786,.865] : [-.060,.022,.161,.254,.362,.477,.595];
 const widths = pine ? [.039,.036,.030,.024,.022,.016,.009,.001] : [.068,.063,.048,.049,.039,.025,.010];
 tube(bark, heights.map(y => at(y)), widths, 11, wind);
 tube(coarseBark, heights.map(y => at(y)), widths, 6, wind);
 for (let j = 0; j < 4; j++) {
  const a = j * turn / 4 + wind + between(-.37,.37);
  const root = [at(.095), extend(at(.027),a,.038,0), extend(at(-.043),a,between(.065,.112),-.020)];
  tube(bark, root, [.023,.016,.0035], 6, a);
 }
 const count = pine ? (mature ? 9 : 8) : (mature ? 6 : 8);
 for (let j = 0; j < count; j++) {
  // Scaffolds bifurcate at different heights. A gap between adjacent limbs
  // stays open through both LODs, while the sky-facing needle pads overlap.
  const a = (j + .04 * Math.cos(5 * j)) * turn / count + between(-.32,.32) + wind;
  const root = at((pine ? .49 : .31) + j / count * .21 + between(-.06,.036));
  const windward = Math.cos(a - wind);
  const l = (pine ? (mature ? .405 : .32) : .33) * between(.74,1.12) * (1 + .14 * windward);
  const plane = pine ? (mature ? .90 : .84) : .83;
  const retreat = mature ? l * .20 : j/count * .18;
  const downwind=.063*Math.sin(a+wind*.82);
  const height = plane - retreat + between(-.119,.072) + .036 * windward + downwind;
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
   // New shoots below a fork connect the twig flush to the lower canopy.
   if(!low&&fork!==0){
    const bud=split.clone().lerp(end,.62);
    const depth=extend(bud,theta-.51*fork,l*.29,-.041);
    tube(bark,[bud,depth],[limb*.15,.001],3,theta+.34);
    for(let n=0;n<13;n++){
     const tipAngle=theta+n*gold;
     const base=extend(depth,tipAngle,.061*gust(),.094*(gust()-.49));
     twig(leaves,base,tipAngle,1.21*(gust()-.34),gust()*2.5-1.25,.054+gust()*.043,
          .045+gust()*.023,Math.floor(gust()*4),.56+gust()*.26);
    }
   }
   foliageAt(end, theta, between(.068,.121), between(.082,.114), between(.93,1.15), true);
  }
 }
 const crown = at(pine ? .927 : .83);
 foliageAt(crown, wind, mature ? .137 : .151, pine ? .102 : .095, 1.07, true);
 for(let j=0;j<(pine ? 6 : 3);j++){
  const angle=wind+j*gold;
  const fork=extend(at(pine ? .787 : .729),angle,between(.085,.246),between(.054,.136));
  foliageAt(fork,angle,between(.055,.095),between(.071,.104),between(.88,1.10),false);
 }
 const near = low ? [geometry(T,coarseBark), geometry(T,coarseLeaves)] :
  [geometry(T,bark), geometry(T,leaves)];
 const far = low ? near : [geometry(T,coarseBark), geometry(T,coarseLeaves)];
 return {near,far};
}

/** Retain the transforms, selected atlas, per-species shading and dynamic
 * culling of the existing foliage batches when installing the new trees. */
export function dressGinestreCrowns(T, root, {low = false} = {}) {
 const trees = new Map([['stone pine','pine'], ['olive','olive']]);
 const filtered=new Set();
 let batches = 0;
 for (const [label, kind] of trees) {
  const near = root.children.filter(o => o.name === 'Detailed ' + label + ' branches & canopy sprays');
  const nearBark = root.children.filter(o => o.name === 'Detailed ' + label + ' bark and root forks');
  const far = root.children.filter(o => o.name === 'Far ' + label + ' branches & canopy sprays');
  const farBark = root.children.filter(o => o.name === 'Far ' + label + ' bark and root forks');
  for (let variant = 0; variant < near.length; variant++) {
   const leaf = near[variant];
   if (leaf.userData.ginestreForkedCrown) continue;
   if(!low&&kind==='pine')for(const {material} of [leaf,far[variant]]){
    if(filtered.has(material))continue;
    filtered.add(material);
    const old=material.onBeforeCompile,cache=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>cache+'|needle-silhouette';
    material.onBeforeCompile=function(s,renderer){
     old.call(this,s,renderer);
     s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',`
       vec2 sprig=vec2(fract(vMapUv.x*4.),vMapUv.y);
       float angle=sprig.y*12.4+sprig.x*3.61;
       float edge=abs(sprig.x-.5)*2.;
       float blade=smoothstep(.0,.26,sprig.y)*(1.-smoothstep(.61,1.,sprig.y));
       // Thin the outer needle silhouette, retaining a solid woody centre.
       float outline=.16+.68*blade+.101*sin(angle)*sin(angle*2.04);
       float openAir=smoothstep(outline-.17,outline+.17,edge);
       float detail=1.-smoothstep(22.,84.,length(vViewPosition));
       diffuseColor.a*=1.-detail*.80*openAir;
       diffuseColor.rgb*=.81+.19*blade+.22*edge+.13*sprig.y;
       #include <alphatest_fragment>`);
    };
   }
   const uv = leaf.geometry.attributes.uv;
   const needleV = [uv.getY(0),uv.getY(2)];
   const form = growGinestreCrown(T,{kind,variant,needleV,low});
   for (const [mesh, replacement] of [[nearBark[variant],form.near[0]], [leaf,form.near[1]],
    [farBark[variant],form.far[0]], [far[variant],form.far[1]]]) {
    mesh.geometry.dispose();
    mesh.geometry = replacement;
    mesh.userData.ginestreForkedCrown = true;
    batches++;
   }
  }
 }
 return batches;
}
