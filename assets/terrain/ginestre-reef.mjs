const REEFS = [
  {name:'Scoglio delle Reti', z:-110, length:32, reach:19, rise:1.32, strike:.22, hue:0x887e70},
  {name:'Punta dei Lecci', z:101, length:47, reach:29, rise:2.13, strike:-.32, hue:0x938778},
  {name:'Balza del Faro', z:325, length:29, reach:22, rise:1.60, strike:.17, hue:0x807b70},
];

const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
const lerp = (a, b, t) => a + (b - a) * t;
function smooth(a,b,x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function waterline(bed, coast, z, level) {
  const lip = coast(z);
  let lo = lip - 38;
  let hi = lip + 8;
  if (bed(lo,z) > level || bed(hi,z) < level) return null;
  for (let k = 0; k < 12; k++) {
    const mid = (lo + hi) / 2;
    if (bed(mid,z) < level) lo = mid;
    else hi = mid;
  }
  return (hi + lo) / 2;
}

// A wave-cut bed is long along strike, has a short exposed face, and is lost
// at a joint. The soft intervals weather down into the channel between beds.
function beds(u, v, profile) {
  const strike = u + profile.strike * (v - .5) * .17 + .025 * Math.sin(v * 12);
  const riftA = Math.abs(v - (.36 + .19 * u));
  const riftB = Math.abs(v - (.76 - .10 * u));
  const intact = smooth(.012,.084,riftA) * smooth(.014,.068,riftB);
  const first = smooth(.18,.236,strike) * (1 - smooth(.288,.36,strike));
  const second = smooth(.39,.438,strike) * (1 - smooth(.52,.62,strike));
  const third = smooth(.63,.674,strike) * (1 - smooth(.75,.83,strike));
  return (first * .47 * (1 - .58 * smooth(.67,.92,v)) +
    second * .91 + third * .79 * smooth(.10,.43,v)) * intact;
}

function finishMaterial(T, source) {
  const material = new T.MeshStandardMaterial({
    name:'Ginestre surf ledges / bedded stone',
    vertexColors:true, roughness:.88, envMapIntensity:.46,
  });
  if (source) source.then(ground => {
    const tile = ground?.userData?.shoreTile;
    if (!tile) return;
    material.customProgramCacheKey = () => 'ginestre-shore-beds-mineral';
    material.onBeforeCompile = shader => {
      shader.uniforms.shoreMineral = {value:tile};
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 reefUv;uniform sampler2D shoreMineral;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 grain=texture2D(shoreMineral,reefUv).rgb;
          float rock=dot(grain,vec3(.2126,.7152,.0722));
          diffuseColor.rgb*=mix(.66,1.19,smoothstep(.035,.31,rock));`);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 reefUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nreefUv=uv;');
    };
    material.needsUpdate = true;
  }).catch(() => {});
  return material;
}

/**
 * Builds selected intertidal platforms against the visible ground. Mesh
 * positions stay in world space so their water intersections can feed
 * capeShallows alongside the surveyed capes. The caller chooses when to add
 * the meshes; nothing is installed here and no asset loading is started.
 */
export function makeGinestreReefs(T, {bed, coast, track, level = -17, shoreMaterial, low = false}) {
  const material = finishMaterial(T,shoreMaterial);
  const wet = new T.Color(0x454942);
  const stone = new T.Color();
  const color = new T.Color();
  const meshes = [];
  const across = low ? 13 : 25;
  const along = low ? 15 : 29;
  for (const p of REEFS) {
    const position = [], uv = [], colors = [], index = [];
    const rowStart = new Int16Array(along).fill(-1);
    stone.setHex(p.hue);
    for (let row = 0; row < along; row++) {
      const v = row / (along - 1);
      const z = p.z + (v - .5) * p.length;
      const tide = waterline(bed,coast,z,level);
      if (tide === null) continue;
      const head = Math.sin(Math.PI * v) ** .55;
      const reach = p.reach * (.45 + .55 * head) + 1.5 * Math.sin(v * 17 + p.z);
      const xLand = tide + 6.8;
      if (track && Math.abs(track.project(xLand,z).lateral) < track.width + 8) continue;
      rowStart[row] = position.length / 3;
      for (let col = 0; col < across; col++) {
        const u = col / (across - 1);
        const x = lerp(tide - reach,xLand,u) + head * .36 * Math.sin(v * 23 + u * 17);
        const land = bed(x,z);
        const rock = beds(u,v,p);
        const edge = smooth(0,.17,v) * (1 - smooth(.83,1,v)) * (1 - smooth(.81,1,u));
        const platform = level + lerp(-2.1,1.30,smooth(.08,.72,u)) +
          p.rise * rock + .30 * Math.sin(v * 19 + u * 4) * Math.sin(Math.PI * u);
        const y = lerp(land - .24,Math.max(land - .12,platform),edge);
        const salt = smooth(level + .16,level + 1.76,y);
        color.copy(wet).lerp(stone,salt).multiplyScalar(.91 + .13 * rock + .04 * Math.sin(z * .84));
        position.push(x,y,z);
        uv.push((x + .28 * z) * .19,(z - .16 * x) * .16 + y * .037);
        colors.push(color.r,color.g,color.b);
      }
      if (row > 0 && rowStart[row - 1] >= 0) for (let col = 0; col < across - 1; col++) {
        const a = rowStart[row - 1] + col, b = a + 1, c = rowStart[row] + col;
        index.push(a,c,b,b,c,c + 1);
      }
    }
    if (!index.length) continue;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry,material);
    mesh.name = 'Ginestre / ' + p.name + ' / tilted tidal ledges';
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return meshes;
}
