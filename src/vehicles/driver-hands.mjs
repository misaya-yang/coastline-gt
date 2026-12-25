// Original nominal-metre glove and suit pattern. The grip frame is XY across
// the wheel, +Z toward the steering column. Left has positive X.
const FINGERS = [
  { y: .025, width: .0104, curl: 1.09 },
  { y: .007, width: .0108, curl: 1.17 },
  { y: -.012, width: .0100, curl: 1.05 },
  { y: -.029, width: .0082, curl: .87 },
];

const DORSAL = [
  [.105, -.044, -.140, .026, .021], [.099, -.041, -.129, .025, .021],
  [.089, -.030, -.104, .022, .019], [.076, -.019, -.081, .019, .013],
  [.061, -.009, -.057, .025, .014], [.045, -.004, -.041, .030, .015],
  [.026, -.002, -.027, .033, .013], [.014, -.002, -.022, .031, .006],
  [.008, -.003, -.019, .027, .002],
];

function makePattern(T, profile, sides, up, fold = 0) {
  const geometry = new T.BufferGeometry();
  const count = profile.length * sides;
  const vertices = new Float32Array((count + 2) * 3);
  const indices = [];
  for (let ring = 1; ring < profile.length; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = (ring - 1) * sides + side;
      const b = (ring - 1) * sides + (side + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  for (let side = 0; side < sides; side++) {
    const next = (side + 1) % sides;
    indices.push(count, next, side, count + 1, count - sides + side, count - sides + next);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.BufferAttribute(vertices, 3));
  const tangent = new T.Vector3();
  const lateral = new T.Vector3();
  const vertical = new T.Vector3();
  const point = new T.Vector3();
  function fit() {
    for (let ring = 0; ring < profile.length; ring++) {
      const { center, width, depth } = profile[ring];
      tangent.subVectors(profile[Math.min(ring + 1, profile.length - 1)].center,
        profile[Math.max(0, ring - 1)].center).normalize();
      lateral.crossVectors(up, tangent).normalize();
      vertical.crossVectors(tangent, lateral);
      for (let side = 0; side < sides; side++) {
        const theta = side * Math.PI * 2 / sides;
        const drape = 1 + fold * Math.sin(5 * theta + .68 * ring) + fold * .4 * Math.cos(8 * theta - ring);
        point.copy(center).addScaledVector(vertical, width * Math.sin(theta) * drape)
          .addScaledVector(lateral, depth * Math.cos(theta) * drape).toArray(vertices, (ring * sides + side) * 3);
      }
    }
    profile[0].center.toArray(vertices, count * 3);
    profile.at(-1).center.toArray(vertices, (count + 1) * 3);
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  fit();
  return { geometry, fit };
}

function sampleContour(path) {
  const contour = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[Math.max(0, i - 1)];
    const b = path[i];
    const c = path[i + 1];
    const d = path[Math.min(path.length - 1, i + 2)];
    contour.push(b, b.map((p, j) => (9 * (p + c[j]) - a[j] - d[j]) / 16));
  }
  contour.push(path.at(-1));
  return contour;
}

function foldedWrist(x, y, z) {
  const bend = Math.max(0, Math.min(1, (-z - .035) / .090));
  return [x - .057 * bend, y - .056 * bend, z];
}

function castContour(T, sign, contour) {
  return sampleContour(contour).map(([x, y, z, width, thickness]) => {
    const [out, rise, fore] = foldedWrist(x, y, z);
    return { center: new T.Vector3(sign * out, rise, fore),
      width: Math.max(.0003, width), depth: Math.max(.0003, thickness) };
  });
}

function panels(T, geometries) {
  const positions = [];
  const normals = [];
  const indices = [];
  let offset = 0;
  for (const geometry of geometries) {
    for (const value of geometry.attributes.position.array) positions.push(value);
    for (const value of geometry.attributes.normal.array) normals.push(value);
    for (const index of geometry.index.array) indices.push(index + offset);
    offset += geometry.attributes.position.count;
    geometry.dispose();
  }
  return new T.BufferGeometry()
    .setIndex(indices)
    .setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    .setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
}

function makeGlove(T, sign, material, rim) {
  const parts = {};
  const up = new T.Vector3(0, 1, 0);
  const depth = new T.Vector3(0, 0, -1);
  const add = (colour, contour, sides = 10, axis = up, fold = 0) => {
    const profile = castContour(T, sign, contour);
    const { geometry } = makePattern(T, profile, sides, axis, fold);
    (parts[colour] ??= []).push(geometry);
    return geometry;
  };
  const seam = (colour, path, radius = .00048, axis = up) =>
    add(colour, path.map(([x, y, z]) => [x, y, z, radius, radius]), 6, axis);

  // Dorsal surface faces the driver. Knuckles sit outboard of the rim and
  // the four fingers curl around its outer half to the face ahead of the rim.
  const dorsalSides = 24;
  const dorsal = makePattern(T, castContour(T, sign, DORSAL), dorsalSides, up).geometry;
  add('palm', [
    [.034, -.003, -.025, .022, .0052],
    [.023, -.003, -.018, .027, .0054],
    [.013, -.003, rim.rear - .002, .029, .0039],
    [.002, -.003, rim.rear - .001, .023, .0022],
  ], 18);

  // Construct the backhand reinforcement directly over the fitted glove
  // surface so its edges keep their small, constant separation in any pose.
  const dorsalVertices = dorsal.attributes.position;
  const dorsalNormals = dorsal.attributes.normal;
  const normal = new T.Vector3();
  const vertex = new T.Vector3();
  const next = new T.Vector3();
  const faceSide = sign > 0 ? dorsalSides / 2 : 0;
  const edgePoints = 10;
  const patchVertices = [];
  const patchIndices = [];
  const firstRing = 8;
  const lastRing = 15;
  const points = [];
  for (let ring = firstRing; ring <= lastRing; ring++) {
    const reach = Math.min(5, 3 + Math.min(ring - firstRing, lastRing - ring));
    const edge = [];
    for (let side = 0; side <= edgePoints; side++) {
      const angle = (side / edgePoints * 2 - 1) * reach;
      const sector = Math.floor(angle);
      const phase = angle - sector;
      const ringStart = ring * dorsalSides;
      const tick = (faceSide + sector + dorsalSides) % dorsalSides;
      const i = ringStart + tick;
      const j = ringStart + (tick + 1) % dorsalSides;
      vertex.fromBufferAttribute(dorsalVertices, i)
        .lerp(next.fromBufferAttribute(dorsalVertices, j), phase);
      normal.fromBufferAttribute(dorsalNormals, i)
        .lerp(next.fromBufferAttribute(dorsalNormals, j), phase).normalize();
      vertex.addScaledVector(normal, .00085);
      patchVertices.push(...vertex.toArray());
      if (side === 0 || side === edgePoints) edge.push([sign * vertex.x, vertex.y, vertex.z]);
    }
    points.push(edge);
    if (ring === firstRing) continue;
    const current = (ring - firstRing) * (edgePoints + 1);
    const before = current - edgePoints - 1;
    for (let side = 0; side < edgePoints; side++) {
      const a = before + side;
      const b = current + side;
      patchIndices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const reinforcement = new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(patchVertices, 3)).setIndex(patchIndices);
  reinforcement.computeVertexNormals();
  (parts.panel ??= []).push(reinforcement);
  for (const side of [0, 1]) {
    const edge = points.map((ends) => ends[side]);
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1];
      const b = edge[i];
      const q = a.map((value, axis) => .35 * value + .65 * b[axis]);
      const r = a.map((value, axis) => .67 * value + .33 * b[axis]);
      const axis = Math.abs(a[1] - b[1]) > .005 ? depth : up;
      const alreadyFitted = [q, r].map(([x, y, z]) => ({
        center: new T.Vector3(sign * x, y, z), width: .00038, depth: .00038,
      }));
      (parts.hem ??= []).push(makePattern(T, alreadyFitted, 6, axis).geometry);
    }
  }
  for (const { y, width, curl } of FINGERS) {
    const finish = .017 + (curl - .87) * .019;
    const reach = .006 + (curl - .87) * .04;
    const outer = rim.outer - .0025 * (y / .03) ** 2;
    add('fingers', [
      [.032, y * .91, -.027, width * .85, .006],
      [.022, y, -.021, width * .97, .0068],
      [outer + .0065, y, rim.rear, width * .92, .0059],
      [outer + .0046, y - .001, -.006, width * .84, .0055],
      [outer + .0037, y - .002, .006, width * .76, .0052],
      [outer - .002, y - .003, .014, width * .71, .0048],
      [.003, y - .004, finish, width * .67, .0048],
      [-reach * .76, y - .006, finish + .0005, width * .51, .0040],
      [-reach, y - .007, finish - .0025, .0014, .0013],
    ], 14);
    add('palm', [
      [.015, y - .003, .018, width * .52, .0011],
      [.007, y - .004, finish + .004, width * .58, .0018],
      [-reach * .5, y - .005, finish + .004, width * .47, .0016],
    ], 10);
  }

  // The thumb opposes the fingers from the rear of the wheel. It crosses
  // the bore on a diagonal, with the tip lying along the spoke shoulder.
  add('thumb', [
    [.042, .008, -.039, .0085, .007], [.032, .019, -.037, .012, .0086],
    [.021, .025, -.035, .0104, .0082], [.008, .028, -.030, .0088, .0073],
    [-.004, .025, -.025, .0078, .0064], [-.015, .019, -.022, .0070, .0058],
    [-.025, .012, -.019, .0059, .005], [-.031, .009, rim.spoke - .003, .0047, .0043],
    [-.0365, .007, rim.spoke - .001, .0016, .0016],
  ], 16, up, .012);
  seam('seam', [[.035, .016, -.046], [.026, .023, -.043], [.017, .027, -.042],
    [.007, .026, -.037], [-.005, .023, -.032]], .00046, depth);
  seam('hem', [[.028, .023, -.043], [.019, .029, -.041], [.010, .030, -.038]], .00043, depth);
  seam('hem', [[-.009, .025, -.029], [-.015, .024, -.027], [-.021, .018, -.025]], .00042, depth);

  // An inset welt marks the extended glove along a continuous sleeve surface.
  seam('seam', [[.089, -.024, -.097], [.099, -.032, -.114],
    [.104, -.038, -.128], [.106, -.045, -.136]], .00048);
  seam('hem', [[.088, -.024, -.098], [.098, -.032, -.115],
    [.103, -.039, -.129], [.105, -.045, -.137]], .00038);

  dorsal.dispose();
  const hand = new T.Group();
  hand.name = sign > 0 ? 'driver-glove-left' : 'driver-glove-right';
  for (const [colour, geometry] of Object.entries(parts)) {
    const mesh = new T.Mesh(panels(T, geometry), material[colour] ?? material.hide);
    mesh.name = `${hand.name} / ${colour}`;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    hand.add(mesh);
  }
  return hand;
}

function makeSleeve(T, root, grip, sign, material) {
  // Loft one surface from knuckles to elbow. The cuff can flex without
  // exposing two independently capped meshes as the wrist bends.
  const outerSleeve = sampleContour([
    [.048, -.100, -.140, .026, .021],
    [.047, -.117, -.163, .027, .021],
    [.048, -.138, -.191, .030, .025],
    [.049, -.159, -.217, .033, .027],
    [.050, -.197, -.263, .039, .032],
    [.043, -.235, -.321, .045, .039],
    [.022, -.293, -.381, .050, .045],
  ]).slice(1);
  const fromHand = castContour(T, sign, DORSAL).reverse();
  const toElbow = outerSleeve.map(([x, y, z, width, depth]) => ({
    center: new T.Vector3(sign * x, y, z), width, depth,
  }));
  const { geometry } = makePattern(T, fromHand.concat(toElbow), 24, new T.Vector3(0, 1, 0));
  const position = geometry.attributes.position;
  const rest = position.array.slice();
  position.setUsage(T.DynamicDrawUsage);
  geometry.attributes.normal.setUsage(T.DynamicDrawUsage);
  const sleeve = new T.Mesh(geometry, material);
  sleeve.position.copy(grip.position);
  sleeve.name = sign > 0 ? 'driver-sleeve-left' : 'driver-sleeve-right';
  sleeve.receiveShadow = true;
  root.add(sleeve);

  const beta = new Float32Array(position.count);
  const pinned = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const z = rest[i * 3 + 2];
    pinned[i] = T.MathUtils.smoothstep(-z, .124, .381);
    beta[i] = T.MathUtils.smoothstep(-z, .047, .113) * (1 - pinned[i]);
  }
  return (angle) => {
    const anchorCos = Math.cos(angle);
    const anchorSin = Math.sin(angle);
    const gripX = grip.position.x;
    for (let i = 0; i < position.count; i++) {
      const offset = i * 3;
      const x = rest[offset], y = rest[offset + 1], z = rest[offset + 2];
      const a = angle * .57 * beta[i];
      const c = Math.cos(a);
      const s = Math.sin(a);
      const anchorX = (x + gripX) * anchorCos + y * anchorSin - gripX;
      const anchorY = -(x + gripX) * anchorSin + y * anchorCos;
      position.setXYZ(i, T.MathUtils.lerp(x * c + y * s, anchorX, pinned[i]),
        T.MathUtils.lerp(-x * s + y * c, anchorY, pinned[i]), z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };
}

export async function attachDriver(T, wheel) {
  const left = wheel.getObjectByName('steering-grip-left');
  const right = wheel.getObjectByName('steering-grip-right');
  if (!left || !right) throw new Error('Driver gloves require the left and right steering grip mounts');

  const wristRoll = { value: 0 };
  const cloth = (name, color, roughness, thread = 0, sleeve = false) => {
    const surface = new T.MeshStandardMaterial({ name, color, roughness, metalness: 0, envMapIntensity: .23 });
    surface.onBeforeCompile = (shader) => {
      if (!sleeve) {
        shader.uniforms.uDrivingWrist = wristRoll;
        shader.vertexShader = `uniform float uDrivingWrist;
          mat2 drivingWristRotation(float z){
            float blend=smoothstep(.047,.113,-z);
            float a=-uDrivingWrist*.57*blend,c=cos(a),s=sin(a);
            return mat2(c,s,-s,c);
          }
          ` + shader.vertexShader
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.xy=drivingWristRotation(position.z)*objectNormal.xy;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xy=drivingWristRotation(position.z)*transformed.xy;');
      }
      if (thread) {
        shader.vertexShader = 'varying vec3 vDrivingTextile;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nvDrivingTextile=position;');
        shader.fragmentShader = 'varying vec3 vDrivingTextile;\n' + shader.fragmentShader.replace(
          '#include <color_fragment>', `#include <color_fragment>
          vec3 textilePhase=vDrivingTextile*2860.;
          float nap=sin(dot(textilePhase,vec3(.83,.51,-.24)))*sin(dot(textilePhase,vec3(-.4,1.,.37)));
          float weave=sin(dot(textilePhase,vec3(.24,.17,1.17))+nap*.58);
          float knitCoverage=1.-smoothstep(.28,1.8,length(fwidth(textilePhase)));
          diffuseColor.rgb*=1.+(${thread.toFixed(3)}*knitCoverage)*(nap*.62+weave*.38);`);
      }
    };
    surface.customProgramCacheKey = () => `driver-textile-${thread}-${sleeve}`;
    return surface;
  };
  const material = {
    hide: cloth('Graphite suede race glove', 0x272c31, .94, .24),
    panel: cloth('Oxblood woven backhand reinforcement', 0x332729, .98, .23),
    palm: cloth('Carbon silicone palm', 0x2b2523, .87),
    seam: cloth('Shadowed glove gusset', 0x1b1617, .96),
    hem: cloth('Rust glove welt thread', 0x9e7a6a, .91),
    sleeve: cloth('Graphite protective twill', 0x272c31, .96, .24, true),
  };
  // Section measurements from the mounted F40 and Chiron rims at the
  // 9/3 grips. The Chiron tube is wider on the outward radial side.
  const rim = wheel.userData.gripRadius > .16
    ? { outer: .009, rear: -.015, spoke: -.014 }
    : { outer: .013, rear: -.012, spoke: -.013 };
  const root = new T.Group();
  root.name = 'driver-gloves';
  for (const [grip, sign] of [[left, 1], [right, -1]]) {
    const hand = makeGlove(T, sign, material, rim);
    hand.position.copy(grip.position);
    root.add(hand);
  }
  const leftSleeve = makeSleeve(T, root, left, 1, material.sleeve);
  const rightSleeve = makeSleeve(T, root, right, -1, material.sleeve);
  wheel.add(root);
  let lastAngle = NaN;
  const update = (angle) => {
    const rotation = Number.isFinite(angle) ? angle : wheel.rotation.z;
    if (Math.abs(rotation - lastAngle) < .0004) return;
    lastAngle = rotation;
    wristRoll.value = rotation;
    leftSleeve(rotation);
    rightSleeve(rotation);
  };
  update(wheel.rotation.z);
  return {
    update,
    dispose() {
      root.removeFromParent();
      root.traverse((object) => object.geometry?.dispose());
      for (const surface of Object.values(material)) surface.dispose();
    },
  };
}
