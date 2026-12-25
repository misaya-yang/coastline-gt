import {cabinMeshKit} from '../cabin-mesh-kit.mjs';

const tau = Math.PI * 2;
const segments = ['abcfed', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgecd', 'abc', 'abcdefg', 'abfgcd'];
const strokes = {
  a: [0, 1, 1, 1], b: [1, 1, 1, .5], c: [1, .5, 1, 0],
  d: [0, 0, 1, 0], e: [0, .5, 0, 0], f: [0, 1, 0, .5], g: [0, .5, 1, .5],
};

export function rounded(T, width, height, depth, radius = .006) {
  const x = width / 2, y = height / 2, r = Math.min(x, y, radius);
  const s = new T.Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return mould(T, s, depth, Math.min(.003, depth * .27, r * .33));
}

function mould(T, shape, depth, bevel) {
  const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel,
    bevelThickness: bevel, bevelSegments: 2, curveSegments: 5, steps: 1 });
  g.translate(0, 0, -depth / 2);
  g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return g;
}

export function skinSurface(T, kit, rows, tag, shape) {
  const lanes = [-1, -.95, -.82, -.62, -.39, -.16, 0, .16, .39, .62, .82, .95, 1];
  const curves = lanes.map(u => new T.CatmullRomCurve3(rows.map(row => new T.Vector3(...shape(row, u)))));
  const positions = [], indices = [];
  const rings = rows.length * 5;
  const width = curves.length;
  for (let row = 0; row <= rings; row++) {
    for (const curve of curves) positions.push(...curve.getPoint(row / rings).toArray());
    if (!row) continue;
    for (let i = 0; i + 1 < width; i++) {
      const a = (row - 1) * width + i, b = a + width;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  kit.append(tag, positions, indices);
}

function line(kit, tag, a, b, width, z) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[1] - a[1]) * width / length;
  const dy = (a[0] - b[0]) * width / length;
  kit.append(tag, [
    a[0] - dx, a[1] - dy, z, a[0] + dx, a[1] + dy, z,
    b[0] - dx, b[1] - dy, z, b[0] + dx, b[1] + dy, z,
  ], [0, 1, 2, 1, 3, 2]);
}

export function digit(kit, value, x, y, z, size, tag = 'ink') {
  const w = size * .48, label = String(value);
  for (const [j, symbol] of [...label].entries()) {
    const xp = x + ((label.length - 1) * .5 - j) * w * 1.36 + w / 2;
    for (const mark of segments[Number(symbol)] ?? '') {
      const [a, b, c, d] = strokes[mark];
      line(kit, tag, [xp - a * w, y + b * size], [xp - c * w, y + d * size], size * .055, z);
    }
  }
}

export function addDial(T, kit, material, parent, { x, y, z, r, range, labels, kind, red }) {
  const start = -.68, sweep = 4.55;
  kit.solid('well', new T.CylinderGeometry(r, r * 1.04, .020, 44, 1, true), x, y, z, Math.PI / 2);
  kit.solid('alloy', new T.TorusGeometry(r, .0026, 8, 44), x, y, z - .010);
  kit.solid('louver', new T.TorusGeometry(r * .88, .0018, 6, 40), x, y, z - .008);
  kit.solid('dial', new T.CircleGeometry(r * .85, 44), x, y, z - .007);
  const tickCount = (labels.length - 1) * 5;
  for (let i = 0; i <= tickCount; i++) {
    const t = i / tickCount, a = start + sweep * t, c = Math.cos(a), s = Math.sin(a), major = i % 5 === 0;
    line(kit, red && t > .82 ? 'accent' : 'ink',
      [x + r * c * (major ? .678 : .751), y + r * s * (major ? .678 : .751)],
      [x + r * c * .814, y + r * s * .814], major ? .00105 : .00046, z - .009);
    if (!major) continue;
    digit(kit, labels[i / 5] ?? 0, x + r * c * .566, y + r * s * .566 - .003,
      z - .010, .0068);
  }
  for (const [i, t] of [0, .46, 1].entries()) {
    const a = start + sweep * t;
    kit.solid('louver', new T.BoxGeometry(.0027, .0027, .001), x + r * .904 * Math.cos(a),
      y + r * .904 * Math.sin(a), z - .0101 - i * .0001);
  }

  const rotor = new T.Group();
  rotor.name = 'driver-' + kind + '-needle';
  rotor.position.set(x, y, z - .0125);
  rotor.userData = { range, sweep };
  const shape = new T.Shape();
  shape.moveTo(-r * .21, -.00125);
  shape.lineTo(r * .69, -.00042); shape.lineTo(r * .773, 0);
  shape.lineTo(r * .69, .00042); shape.lineTo(-r * .21, .00125);
  const pointer = new T.Mesh(mould(T, shape, .0008, 0), material.needle);
  pointer.rotation.z = start;
  rotor.add(pointer);
  const pivot = new T.Mesh(new T.SphereGeometry(.006, 18, 10).scale(1, 1, .52), material.alloy);
  pivot.position.z = -.0016;
  rotor.add(pivot);
  parent.add(rotor);
}

export function rectangularVent(T, kit, x, y, z, w, h) {
  kit.solid('alloy', rounded(T, w, h, .011, .010), x, y, z);
  kit.solid('well', rounded(T, w - .008, h - .008, .014, .009), x, y, z - .002);
  for (let i = 0; i < 5; i++) {
    kit.solid('louver', new T.BoxGeometry(w - .018, .0025, .008), x,
      y + (i - 2) * (h - .013) / 5, z - .008, -.19);
  }
  kit.solid('alloy', rounded(T, .015, .010, .005, .002), x + .008, y, z - .013);
}

export function turbine(T, kit, x, y, z, radius) {
  kit.solid('well', new T.CylinderGeometry(radius, radius * 1.025, .021, 32, 1, true), x, y, z, Math.PI / 2);
  kit.solid('well', new T.CircleGeometry(radius * .99, 32), x, y, z+.004);
  kit.solid('alloy', new T.TorusGeometry(radius, .0031, 7, 36), x, y, z - .0105);
  kit.solid('louver', new T.TorusGeometry(radius * .835, .0018, 6, 32), x, y, z - .011);
  for (let i = 0; i < 5; i++) {
    const dy = (i - 2) * radius * .283;
    kit.solid('louver', new T.BoxGeometry(1.54 * Math.sqrt(radius * radius - dy * dy), .0026, .008),
      x, y + dy, z - .009, -.19);
  }
  kit.solid('alloy', rounded(T, .022, .009, .006, .003), x, y, z - .015);
}

export function wheelRig(T, parent, model, fit, material) {
  const { centre, tilt, radius } = fit;
  const amg = model === 'amggt';
  const column = new T.Group(), wheel = new T.Group();
  column.position.set(...centre);
  column.rotation.x = tilt;
  wheel.name = 'driver-steering-wheel';
  // The shared glove closes around a radial shoulder measured from its
  // grip anchor, a few millimetres outside the rim's tube centre.
  const gripRadius = radius + (amg ? .0078 : .0064);
  wheel.userData.gripRadius = gripRadius;
  parent.add(column);
  column.add(wheel);
  const kit = cabinMeshKit(T);
  const profile = [0, .37, .73, 1.08, 1.57, 2.05, 2.40, 2.77, 3.14, 3.59, 4.10, 4.42,
    4.72, 5.00, 5.32, 5.76, 6.00].map(a => {
    const x = radius * Math.cos(a), y = Math.max(Math.sin(a) * radius, -radius * (amg ? .856 : .885));
    return [x, y, -.003 * Math.cos(a * 2)];
  });
  const rim = new T.CatmullRomCurve3(profile.map(p => new T.Vector3(...p)), true, 'centripetal');
  kit.solid('grip', new T.TubeGeometry(rim, 72, amg ? .0175 : .016, 12, true), 0, 0, 0);
  for (let i = 0; i < 50; i++) {
    const t = i / 50;
    const p = rim.getPoint(t), q = rim.getPoint(t + .008);
    kit.cord('thread', [[p.x * .962, p.y * .962, p.z - .0148],
      [q.x * .962, q.y * .962, q.z - .0148]], .00045);
  }
  if (amg) kit.cord('accent',[[-.002,radius*.904,-.013],[-.002,radius*.964,-.020],
    [-.002,radius*1.036,-.018],[-.002,radius*1.081,-.008]],.0022);
  for (const sign of [-1, 1]) {
    const out = sign * .099;
    kit.solid('binnacle', rounded(T, .128, .043, .017, .009), out, .005, .010, 0, -sign * .65, sign * .120);
    kit.solid('alloy', rounded(T, .100, .016, .010, .003), sign * .088, -.010, -.009, 0, -sign * .26, sign * .137);
    kit.solid('louver', rounded(T, .046, .025, .009, .004), sign * .092, .019, -.012, 0, 0, sign * .09);
    for (const dx of [-.012, 0, .012]) {
      kit.solid('dial', rounded(T, .008, .009, .003, .002), out + dx, .022, -.017);
      kit.solid('ink', new T.BoxGeometry(.0026, .00055, .0007), out + dx, .022, -.0194);
    }
    kit.solid('alloy', rounded(T, .024, amg ? .095 : .071, .009, .007), sign * .110, .030, .030, 0, -sign * .24, -sign * .16);
    const grip = new T.Group();
    grip.name = 'steering-grip-' + (sign > 0 ? 'left' : 'right');
    grip.position.x = sign * gripRadius;
    wheel.add(grip);
  }
  const bottom = amg ? .118 : .101;
  for (const sign of [-1, 1]) {
    const shape = new T.Shape();
    shape.moveTo(0, -.055); shape.lineTo(sign * .026, -.047);
    shape.lineTo(sign * .034, -bottom - .017); shape.lineTo(sign * .022, -bottom - .025);
    shape.lineTo(sign * .003, -bottom - .011); shape.lineTo(0, -.055);
    kit.solid('alloy', mould(T, shape, .009, .0015), 0, 0, -.001);
  }
  const hub = new T.SphereGeometry(1, 30, 16).scale(amg ? .068 : .072, amg ? .057 : .061, .026);
  kit.solid('binnacle', hub, 0, -.001, .002);
  if (amg) {
    kit.solid('alloy', new T.TorusGeometry(.019, .00165, 7, 28), 0, 0, -.0245);
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + i * tau / 3;
      kit.cord('alloy', [[0, 0, -.026], [.018 * Math.cos(a), .018 * Math.sin(a), -.026]], .00175);
    }
  } else {
    for (const x of [-.0204, -.0068, .0068, .0204]) {
      kit.solid('alloy', new T.TorusGeometry(.0083, .0010, 6, 22), x, .001, -.025);
    }
  }
  wheel.add(...kit.build(material, model + ' driver rim'));
}
