// Four Japanese cedar growth forms. Dead branches and replacement leaders
// describe competition and exposure. Both LODs share the same branch layout.
export const HARUNA_CEDAR_AGES = ['old cedar', 'young cedar', 'crowded bole', 'broken leader'];
const tau = 2 * Math.PI;
const cache = new WeakMap();
const profiles = [
  { base: .218, spread: .226, rings: 17, limbs: 5, lean: .029, cleft: .33, wood: .026 },
  { base: .112, spread: .222, rings: 19, limbs: 5, lean: .021, cleft: .14, wood: .022 },
  { base: .443, spread: .206, rings: 15, limbs: 4, lean: .052, cleft: .45, wood: .023 },
  { base: .324, spread: .244, rings: 16, limbs: 5, lean: .081, cleft: .70, wood: .026 },
];

export function shadeHarunaCanopy(T,material,bark=false,day=false) {
  // Adjacent needled twigs occlude a directional moon across the entire
  // crown. Keep steering headlights and the local lamps as direct light.
  // The pigment ratios keep exposed trunk rims below the sky brightness.
  const old=material.onBeforeCompile,key=material.customProgramCacheKey;
  if(!bark)material.userData.harunaCanopy=true;
  const daylight='getDirectionalLightInfo( directionalLight, directLight );';
  const attenuation=day?(bark?'vec3(.65,.67,.59)':'vec3(.73,.69,.68)'):
    (bark?'vec3(.36,.37,.39)':'vec3(.53,.58,.63)');
  const crownAO='reflectedLight.indirectDiffuse *= mix(.24,1.,foliageVolume.w);';
  const hardwoodRelief=()=>!bark&&material.alphaToCoverage&&material.map?.harunaRelief;
  material.onBeforeCompile=function(shader,renderer){
    old.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin)
      .replace(daylight,daylight+'\ndirectLight.color*='+attenuation+';');
    if(!bark)shader.fragmentShader=shader.fragmentShader
      // Keep the opposite side of a hanging spray in the same volume, but
      // expose the fold to skylight instead of shading the whole whorl alike.
      .replace('normal = normalize(canopyNormal + .10 * normal);',`
        vec3 harunaSpray = normal * (dot(normal, canopyNormal) < 0. ? -1. : 1.);
        normal = normalize(canopyNormal + .86 * harunaSpray);`)
      .replace(crownAO,crownAO+`
      #if NUM_HEMI_LIGHTS > 0
        // Sky can reach the back of an exposed twig without reaching the
        // woody interior. Derive it from the current hemispherical lighting
        // and the shaped canopy rather than light from the leaf card's back.
        float harunaPerimeter=smoothstep(.71,.995,foliageVolume.w);
        vec3 harunaSky=vec3(0.);
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
          float harunaBranchTilt=dot(canopyNormal,hemisphereLights[ i ].direction);
          float harunaOpening=smoothstep(-.61,.71,harunaBranchTilt);
          harunaSky+=hemisphereLights[ i ].skyColor*mix(.17,1.,harunaOpening);
        }
        #pragma unroll_loop_end
        float harunaGrazing=1.-abs(dot(canopyNormal,geometryViewDir));
        float harunaTransmission=${day?'.34':'.52'}*harunaPerimeter*mix(.42,1.,harunaGrazing);
        reflectedLight.indirectDiffuse+=harunaSky*material.diffuseColor*vec3(.90,.98,.86)
          *(RECIPROCAL_PI*harunaTransmission);
      #endif`);
    // Read the orientation of the individual leaf forks from the same
    // projection as the albedo. Keep both sides in the same crown lobe.
    // Only close hardwoods need this pass. Fir uses its own standard map.
    if(hardwoodRelief()){
      shader.uniforms.harunaLeafNormal={value:hardwoodRelief()};
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <normalmap_pars_fragment>',`
          uniform highp sampler2D harunaLeafNormal;
          #define USE_NORMALMAP_TANGENTSPACE
          #include <normalmap_pars_fragment>
          #undef USE_NORMALMAP_TANGENTSPACE`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          mat3 forkFrame=getTangentFrame(-vViewPosition,normal,vMapUv);
          vec3 shootNormal=texture2D(harunaLeafNormal,vMapUv).rgb*2.-1.;
          shootNormal.xy*=.78*faceDirection;
          shootNormal.z=max(.37,shootNormal.z);
          normal=normalize(forkFrame*shootNormal);
        `);
    }
  };
  material.customProgramCacheKey=function(){return key.call(this)+'|haruna-crown-light-'+bark+'-'+day+'-'+!!hardwoodRelief();};
  material.needsUpdate=true;
}

export function harunaCedarAge(x, z, height) {
  const noise = .5 + .5 * Math.sin(11.281 * Math.sin(.071 * x - .043 * z) + .31 * x + .229 * z);
  if (height < 10 || height < 14.3 && noise < .71) return 1;
  if (noise > .91 && height > 16) return 3;
  return height >= 23 || noise < .44 ? 0 : 2;
}

export function harunaCedar(T, variant = 0, far = false) {
  let bank = cache.get(T);
  if (!bank) cache.set(T, bank = new Map());
  const key = 2 * variant + +far;
  if (bank.has(key)) return bank.get(key);
  const form = profiles[variant];
  let seed = 9862787 + 25187 * variant;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const wood = { p: [], n: [], c: [], u: [], i: [] }, needles = { p: [], n: [], c: [], u: [], i: [] };
  const point = (x, y, z) => new T.Vector3(x, y, z);
  const heading = random() * tau;
  const broken = variant === 3, young = variant === 1;
  const az = heading + .88 + .67 * variant;
  const top = broken ? .87 : 1;
  const spine = y => point(form.lean * (Math.cos(heading) * y ** 2 + .19 * Math.sin(8.4 * y)), y,
    form.lean * (Math.sin(heading) * y ** 2 + .23 * Math.sin(6.9 * y + .61)));

  function branch(path, radii, segments, light, split = false) {
    const head = wood.p.length / 3;
    let arc = 0;
    for (const [j, p] of path.entries()) {
      const a = path[Math.max(0, j - 1)], b = path[Math.min(path.length - 1, j + 1)];
      if (j) arc += p.distanceTo(a);
      const aim = b.clone().sub(a).normalize();
      const cross = point(.28, 0, 1).cross(aim).normalize();
      const tangent = aim.clone().cross(cross).normalize();
      for (let k = 0; k <= segments; k++) {
        const u = k / segments, angle = tau * u;
        const n = cross.clone().multiplyScalar(Math.cos(angle)).addScaledVector(tangent, Math.sin(angle));
        const r = radii[j] * (1 + .08 * Math.cos(angle * 3.0 + j * .4));
        const q = p.clone().addScaledVector(n, r);
        if (split && j === path.length - 1) q.y += r * (.8 + .86 * Math.sin(3 * angle + heading));
        wood.p.push(q.x, q.y, q.z);
        wood.n.push(n.x, n.y, n.z);
        wood.u.push(u * (r > .012 ? 2 : .45), .17 + arc * 3.8);
        const v = light * (.77 + .23 * Math.cos(angle + heading));
        wood.c.push(v * .79, v * .59, v * .45);
        if (j && k) {
          const i = head + j * (segments + 1) + k;
          wood.i.push(i - segments - 2, i - 1, i, i - segments - 2, i, i - segments - 1);
        }
      }
    }
  }
  // A triangular taper keeps every living limb at distance. Cutting just
  // its stem at the LOD transition used to leave unsupported shelves.
  function leaderTwig(a, b, radius) {
    const root = wood.p.length / 3;
    const aim = b.clone().sub(a).normalize();
    const axis = point(0, 1, 0).cross(aim).normalize();
    for (let i = 0; i < 3; i++) {
      const n = axis.clone().applyAxisAngle(aim, tau * i / 3);
      const v = a.clone().addScaledVector(n, radius);
      wood.p.push(v.x, v.y, v.z);
      wood.n.push(n.x, n.y, n.z);
      wood.u.push(i / 3, .14);
      wood.c.push(.58,.46,.34);
      wood.i.push(root+i, root+(i+1)%3, root+3);
    }
    wood.p.push(b.x, b.y, b.z);
    wood.n.push(aim.x, aim.y, aim.z);
    wood.u.push(.5,.65);
    wood.c.push(.58,.46,.34);
  }
  function spray(base, tip, width, pitch, tile, tint, brow) {
    const d = tip.clone().sub(base);
    const side = point(d.z, 0, -d.x).normalize().applyAxisAngle(d.clone().normalize(), -pitch);
    const start = needles.p.length / 3;
    const rows = far ? [0, 1] : [0, .49, 1];
    for (const [row, t] of rows.entries()) {
      const arch = Math.sin(Math.PI * t);
      const silhouette = .68 + .12 * (1 - t) + .34 * arch;
      for (let n = -1; n <= 1; n++) {
        const uneven = 1 + n * (.18 * pitch + (tile ? -.12 : .13));
        const across = n * width * silhouette * uneven;
        const q = base.clone().addScaledVector(d, t).addScaledVector(side, across);
        q.y += brow * arch - Math.abs(across) * (.21 + .32 * t);
        if (young && q.y < .077) q.y = .077 + (q.y - .077) * .32;
        needles.p.push(q.x, q.y, q.z);
        const vn = point(q.x, .12 + .19 * t, q.z).addScaledVector(side,.32*n).normalize();
        needles.n.push(vn.x, vn.y, vn.z);
        needles.u.push((tile + .50 + .468 * n) / 2, .018 + .96 * t);
        // New needles toward lit tips are yellow-green. Interior needles and
        // trailing tips retain the older blue-green pigment of shaded growth.
        const rim = Math.abs(n);
        const light = (.58 + .40 * t - .076 * rim) * tint;
        const growth = t * Math.max(0, tint - .64) * (tile ? .70 : 1.12);
        needles.c.push(light * (.69 + .28 * growth), light * (.74 + .16 * growth), light * (.78 - .19 * growth));
      }
      if (row) {
        const k = start + row * 3;
        needles.i.push(k - 3, k, k - 2, k - 2, k, k + 1, k - 2, k + 1, k - 1, k - 1, k + 1, k + 2);
      }
    }
  }

  const spineBands = [-.062, .009, .112, .285, .47, .685, top * .92, top];
  branch(spineBands.map(spine), [1, .85, .66, .50, .39, .28, .15, broken ? .105 : .026].map(v => v * form.wood), far ? 5 : 8, .86, broken);
  for (let i = 0; i < 4; i++) {
    const direction = az + i * 1.571 + (random() - .5) * .48;
    const root = point(Math.cos(direction) * .077, -.048 - .021 * random(), Math.sin(direction) * .077);
    branch([spine(.042), root], [.015, .0032], far ? 3 : 5, .62);
  }
  const deadPositions = [];
  for (let i = 0; i < (young ? 4 : 8); i++) {
    const y = .086 + (form.base - .083) * (i + random() * .61) / (young ? 4 : 8);
    const angle = heading + i * 2.39996 + (random() - .5) * 1.96;
    const l = (.022 + .070 * random()) * (young ? .79 : 1.17);
    const a = spine(y), b = a.clone().add(point(Math.cos(angle) * l * .65, -.016, Math.sin(angle) * l * .65));
    const c = b.clone().add(point(Math.cos(angle + .29) * l * .29, -.032 + .043 * random(), Math.sin(angle + .29) * l * .29));
    branch(far ? [a, c] : [a, b, c], far ? [.006, .0018] : [.006, .0036, .0018], far ? 3 : 5, .68, true);
    deadPositions.push(y);
  }
  for (let i = 0; i < form.rings; i++) {
    const f = (i + .18 * random()) / form.rings;
    const layer = f + .031 * Math.sin(21.6 * f + az) * Math.sin(Math.PI * f);
    const yh = form.base + (top - form.base - .024) * layer;
    const convexity = young ? (1 - f) ** .82 : Math.sin(Math.PI * (.12 + .87 * f)) ** .66 * (1 - .25 * f);
    // Competing boughs fill different sides of the crown. A common flare
    // on each whorl made long rows of cedar look like stacked umbrellas.
    const flare = .88 + .12 * Math.cos(13.4 * f + az);
    const n = form.limbs - (f > .81 ? 2 : f > .62 ? 1 : 0);
    for (let j = 0; j < n; j++) {
      const a = i * 2.39996 + tau / n * (j + .36 * (random() - .5)) + heading;
      const base = spine(yh + .035 * (random() - .5));
      const windSide = (.5 + .5 * Math.cos(a - az));
      const bare = random(), incline = random(), grace = random(), width = random(), tint = random();
      const gap = windSide ** 3 * (.26 + .65 * Math.sin(i * 1.2 + heading) ** 2) * form.cleft;
      const upper = Math.max(0, (f-.59)/.41);
      const lobe=1+.19*Math.sin(2*a+11.1*f)+.14*Math.cos(3*a-8.1*f);
      const r = form.spread * convexity * flare * (.81 + .46 * width) * lobe * (1 - gap) *
        (1 + (young ? .19 : .58) * upper);
      // Older shaded leaders droop before the outer, sun-seeking tip.
      // Lateral sub-branches attach to that bend and project down one
      // side of it. Both detail levels preserve the same attachment.
      const sag = (.011 + .037 * incline) * (1 - .79 * f);
      const dir = point(Math.cos(a), 0, Math.sin(a));
      const cross = point(-dir.z, 0, dir.x);
      const elbow = base.clone().addScaledVector(dir, .47 * r).addScaledVector(cross, (grace - .5) * r * .29);
      const tip = base.clone().addScaledVector(dir, r).addScaledVector(cross, (grace - .53) * r * .52);
      elbow.y -= sag;
      tip.y += sag * (.15 + .28 * incline) - .011 * (1 - f) + r*(.39*grace-.25+.25*f);
      if (bare < .065 + gap * .56 && f < .89) {
        const snapped = elbow.clone().lerp(base, .21);
        branch([base, snapped], [.0052, .0017], far ? 3 : 4, .62, true);
        continue;
      }
      const l = .80 - .53 * f;
      if (far) leaderTwig(base, elbow, .0072 * l);
      else branch([base, elbow], [.0066 * l, .0016], 4, .82);
      const anchor = base.clone().lerp(elbow, .32);
      const tile = ((i + j) % 3) & 1, green = .80 + .40 * tint;
      spray(anchor, tip, r * (.52 + .11 * upper), (incline - .50) * 2.72, tile, green, .018);
      if (!far || (i + j) % 3 === 0 || young && f < .22 || !young && !broken && f > .72) {
        const sign=j % 2 ? -1 : 1;
        const other = elbow.clone().addScaledVector(dir, (.32 + .12 * grace) * r)
          .addScaledVector(cross, .53 * r * sign);
        other.y += (.055 + .063 * incline) * (1 - .42 * f);
        spray(base.clone().lerp(elbow, .58), other, .46 * r, (1.2-.32*grace) * sign, 1 - tile, green * .94, .012);
      }
      // Older twigs hang below the primary. Each one retains a rotated plane
      // through the needle mass, so the crown reads from a low roadside view.
      if (f > .15 && f < .89 && (!far && (i + 2 * j) % 7 !== 0 || far && (young && (i + j) % 4 === 0 || broken && f < .36))) {
        const joint = elbow.clone().lerp(tip, .38 + .17 * grace);
        const wing = Math.sin(i * 31.8 + j * 27.1) > 0 ? 1 : -1;
        const hanging = joint.clone().addScaledVector(dir, r * .38)
          .addScaledVector(cross, r * .22 * wing);
        hanging.y -= (.042 + .048 * incline) * (1 - f * .52);
        spray(elbow.clone().lerp(base, .07), hanging, r * .42, wing * (.98 + .61 * grace),
          1 - tile, green * .902, .007);
      }
    }
  }
  const leader = spine(broken ? .74 : .92);
  if (broken) {
    const elbow = leader.clone().addScaledVector(point(Math.cos(az), -.10, Math.sin(az)), .079);
    const crown = elbow.clone().add(point(.095 * Math.cos(az), .217, .095 * Math.sin(az)));
    branch([leader, elbow, crown], [.013, .009, .003], far ? 4 : 6, .80);
    for (let i = 0; i < 6; i++) {
      const angle = az + 2.399 * i, pointAlong = elbow.clone().lerp(crown, .23 + .12 * i);
      const tip = pointAlong.clone().add(point(.100 * Math.cos(angle), .037, .103 * Math.sin(angle)));
      spray(pointAlong, tip, .041, .39, i % 2, .93, .020);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const a = heading + i * tau / 4;
      spray(leader, leader.clone().add(point(.059 * Math.cos(a), .092, .059 * Math.sin(a))), .036, .27, i % 2, .91, .007);
    }
  }
  const make = b => {
    const g = new T.BufferGeometry();
    for (const [name, data, size] of [['position', b.p, 3], ['normal', b.n, 3], ['color', b.c, 3], ['uv', b.u, 2]]) {
      g.setAttribute(name, new T.Float32BufferAttribute(data, size));
    }
    g.setIndex(b.i);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.userData.sugiGrowth = HARUNA_CEDAR_AGES[variant];
    return g;
  };
  const geometry = [make(wood), make(needles)];
  geometry[0].userData.deadBranchHeights = deadPositions;
  bank.set(key, geometry);
  return geometry;
}
