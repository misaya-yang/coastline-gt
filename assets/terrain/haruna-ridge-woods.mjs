// Forest beyond the detailed corridor. The atlas contains four fixed views
// of authored Blender models, sampled without scene lighting.
import { canLoadCoastal, coastalTexture } from './coastal-scans.mjs';

const mix = (a, b, t) => a + (b - a) * t;
const saturate = n => Math.max(0, Math.min(1, n));
const smooth = (a, b, n) => {
  const t = saturate((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function hash(x, z, seed) {
  let n = Math.imul(x + 4127, 374761393) ^ Math.imul(z + 1729, 668265263) ^ Math.imul(seed, 1597334677);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function habitat(x, z, scale, seed) {
  const u = x / scale, v = z / scale, i = Math.floor(u), j = Math.floor(v);
  const a = smooth(0, 1, u - i), b = smooth(0, 1, v - j);
  return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), a),
    mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), a), b);
}

function roadDistance(track) {
  const n = Math.ceil(track.length / 26);
  const samples = Array.from({ length: n + 1 }, (_, i) => track.sample(i * track.length / n));
  const segments = samples.slice(0, -1).map(({ x, z }, i) => {
    const b = samples[i + 1], dx = b.x - x, dz = b.z - z;
    return [x, z, dx, dz, 1 / (dx * dx + dz * dz)];
  });
  return (x, z) => {
    let reach = Infinity;
    for (const [a, b, dx, dz, inv] of segments) {
      const u = x - a, v = z - b, t = saturate((u * dx + v * dz) * inv);
      reach = Math.min(reach, (u - t * dx) ** 2 + (v - t * dz) ** 2);
    }
    return Math.sqrt(reach);
  };
}

export function planHarunaRidgeWoods(track, ground, low = false) {
  const distance = roadDistance(track), sites = [];
  // Plant below the ridgeline where weathered material supports roots.
  // The nearest crown rows use a tighter spacing and fade into the corridor.
  const stride = low ? 14.4 : 11.6;
  const west = -930, east = 1000, south = -820, north = 1070;
  for (let j = Math.floor(south / stride); j < north / stride; j++) {
    for (let i = Math.floor(west / stride); i < east / stride; i++) {
      const x = (i + .09 + hash(i, j, 17) * .82) * stride;
      const z = (j + .09 + hash(i, j, 29) * .82) * stride;
      const d = distance(x, z);
      if (d < 116 || d > 650) continue;
      const y = ground(x, z);
      const y0 = ground(x - 3, z), y1 = ground(x + 3, z), y2 = ground(x, z - 3), y3 = ground(x, z + 3);
      const slope = Math.hypot(y1 - y0, y3 - y2) / 6;
      if (slope > 1.24 || y > 285 || y < 1.5) continue;
      const shallow = (y0 + y1 + y2 + y3) * .25 - y;
      const shelter = smooth(-.52, .67, shallow);
      const wide = habitat(x, z, 105, 87), tuft = habitat(x, z, 37, 22);
      const cove = (1-smooth(.62,1.,Math.hypot((x+290)/147,(z+103)/144)))*
        smooth(117,139,d)*(1-smooth(.61,1.17,slope));
      const parkRidges=Math.max(1-smooth(.28,1,Math.hypot((x-455)/158,(z+357)/123)),
        1-smooth(.30,1,Math.hypot((x-492)/122,(z+198)/132)))*smooth(117,135,d)*(1-smooth(.58,1.06,slope));
      const cover = Math.max(.89*cove,.79*parkRidges, smooth(.23, .65, .77 * wide + .23 * tuft)
        * (1 - smooth(.77, 1.24, slope)) * (.87 + .13 * shelter)
        * smooth(116, 153, d) * (1 - smooth(504, 650, d)));
      if (hash(i, j, 43) > cover) continue;

      const age = hash(i, j, 76);
      const stand = .62 * habitat(x, z, 169, 36) + .25 * habitat(x, z, 67, 92) + .13 * shelter;
      const upperMixed = smooth(115, 205, y);
      // Cypress/cedar cohorts and more oak on the rocky upper slopes. The
      // second leafy silhouette is a younger, forked tree on the forest edge.
      const kind = stand < .50 - .24 * upperMixed ? (stand < .31 ? 3 : 2) : (age < .51 || slope > .83 ? 1 : 0);
      const h = mix(7.9, kind >= 2 ? 23.3 : 16.7, age ** .72) *
        mix(.78, 1, cover) * (1 - .23 * smooth(.52, 1.24, slope));
      const width = h * (kind >= 2 ? mix(.67, .89, tuft) : mix(.89, 1.04, tuft));
      const foot = Math.min(y, ground(x - .42, z), ground(x + .42, z),
        ground(x, z - .42), ground(x, z + .42));
      sites.push({
        x, y: foot - .102, z, h, width, kind,
        yaw: hash(i, j, 64) * Math.PI * 2,
        tint: hash(i, j, 97), density: cover,
      });
    }
  }
  return sites;
}

export function installHarunaRidgeWoods(T, root, sites, low = false) {
  const material = new T.MeshStandardMaterial({
    color: 0xe6e5d9, vertexColors: true, alphaTest: low ? .21 : .205, alphaToCoverage: !low,
    roughness: .96, envMapIntensity: .26, side: T.DoubleSide, forceSinglePass: true,
  });
  material.name = 'Haruna uplands / diffuse map of fixed crowns';
  const reach = low ? 643 : 884;
  material.customProgramCacheKey = () => 'haruna-ridge-' + reach;
  material.onBeforeCompile = shader => {
    // One 106 m sector can span several fingers of forest. Retire each
    // crown at its own depth, retaining the whole sector until fully clear.
    shader.vertexShader = 'varying float crestDepth;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      crestDepth=distance((modelMatrix*vec4(position,1.)).xz,cameraPosition.xz);
    `);
    shader.fragmentShader = 'varying float crestDepth;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
      // A bay seen edge-on should disappear inside the volume of the other
      // bays. This keeps silhouette coverage as the car passes across a stand.
      float facing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
      diffuseColor.a *= smoothstep(.075,.31,facing)*(1.-smoothstep(${.86*reach},${reach}.,crestDepth));
      #include <alphatest_fragment>
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      normal=normalize(mat3(viewMatrix)*vec3(.035,.996,.065)+normal*.18);
    `);
  };
  material.visible = false;
  const ready = canLoadCoastal() ? coastalTexture(T, 'haruna-flora/ridge-atlas.webp')
    .then(map => { material.map = map; material.visible = true; material.needsUpdate = true; })
    .catch(e => console.warn('Haruna ridge atlas unavailable', e)) : Promise.resolve();

  const sectors = new Map(), color = new T.Color();
  const pigments = [0xe6e9c8, 0xcbdcaa, 0xaabaa6, 0xadc6af].map(c => new T.Color(c));
  for (const site of sites) {
    const { x, y, z, h, width, kind, yaw, tint, density } = site;
    const sector = Math.floor(x / 106) + 4096 * Math.floor(z / 106);
    if (!sectors.has(sector)) sectors.set(sector, { positions: [], normals: [], uv: [], colors: [], faces: [] });
    const { positions, normals, uv, colors, faces } = sectors.get(sector);
    color.copy(pigments[kind]).multiplyScalar(mix(.67, 1.12, tint) * mix(1.04, .87, density));
    for (let slot = 0; slot < 4; slot += low ? 2 : 1) {
      const angle = yaw + slot * Math.PI / 4;
      const u = Math.cos(angle), v = -Math.sin(angle), d = width * .662;
      const k = positions.length / 3;
      for (const [level, j] of [[-.189, 0], [1.139, 1]]) {
        const shade = j ? 1 : .72;
        for (const side of [-1, 1]) {
          positions.push(x + side * u * d, y + h * level, z + side * v * d);
          normals.push(-v, 0, u);
          uv.push((slot + .50 + .492 * side) / 4, (3 - kind + .008 + .984 * j) / 4);
          colors.push(color.r * shade, color.g * shade, color.b * shade);
        }
      }
      faces.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  }

  const meshes = [], last = new T.Vector3(Infinity, 0, Infinity);
  for (const { positions, normals, uv, colors, faces } of sectors.values()) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(faces);
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.name = 'Haruna ridge / rooted oak, cypress and cedar stands';
    mesh.visible = false;
    root.add(mesh);
    meshes.push(mesh);
  }
  function update(camera) {
    const p = camera?.position;
    if (!p || last.distanceToSquared(p) < 25) return;
    last.copy(p);
    for (const mesh of meshes) {
      const { center, radius } = mesh.geometry.boundingSphere;
      mesh.visible = Math.hypot(center.x - p.x, center.z - p.z) < reach + radius + 5;
    }
  }
  return { update, ready, count: sites.length };
}
