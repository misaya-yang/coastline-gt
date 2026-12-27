import {registerTrunks} from '../../src/world/solid-trunks.mjs';
// Mixed cedar stands, broadleaf regeneration, and bamboo-grass colonies on
// the fictional Akina route. Related photographs and CC0 atlas credits live
// in haruna-CREDITS.md.
import { canLoadCoastal, coastalTexture } from './coastal-scans.mjs';
import { forestStemIndex } from './forest-habitat.mjs';
import { lightFoliage } from '../../src/render/foliage-light.mjs';
import { shadeHarunaCanopy } from './haruna-cedar.mjs';
import { planHarunaBiomes } from './haruna-flora/biomes.mjs';
import { clearHarunaPlanting } from './haruna-flora/reserves.mjs';
import { harunaDrainageClear } from './haruna-drainage.mjs';
import { clearStrataPlanting,growHarunaRavineStands } from './haruna-flora/ravine-stands.mjs';
import { installHarunaRidgeWoods, planHarunaRidgeWoods } from './haruna-ridge-woods.mjs';

const TAU = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;
const rangeRandom = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const pointAt = ({ x, z, yaw }, offset) => [x + Math.cos(yaw) * offset, z - Math.sin(yaw) * offset];

// Plantations around the lower approach open into the mixed oak woodland
// and flight-height shrubs of the upper exposed stands. Relative proportions
// are designed forest compartments for the fictional circuit.
const canopyCompartments = [
  // station start, end, left and right share of cedar.
  [0, 300, .61, .63], [300, 630, .42, .76], [630, 940, .71, .42],
  [940, 1280, .50, .69], [1280, 1630, .30, .69], [1630, 1950, .43, .37],
  [1950, 2340, .82, .61], [2340, 2680, .65, .81], [2680, 3060, .43, .58],
  [3060, 3510, .34, .53], [3510, 3820, .53, .39], [3820, Infinity, .37, .50],
];

function canopyOrigin(surface, x, z, sample, random) {
  const measured = surface(x, z);
  const gradeX = (surface(x + 3, z) - surface(x - 3, z)) / 6;
  const gradeZ = (surface(x, z + 3) - surface(x, z - 3)) / 6;
  const grade = Math.hypot(gradeX, gradeZ);
  const { s, lateral } = sample;
  const compartment = canopyCompartments.find(([a, b]) => a <= s && b > s);
  const cedar = compartment?.[lateral > 0 ? 3 : 2] ?? .48;
  // Spatial planting cohorts share the same disturbance and moisture.
  const cohort = .55 * Math.sin(.026 * x + .015 * z + Math.sin(.045 * z)) +
    .45 * Math.cos(.016 * x - .030 * z + Math.cos(.024 * x));
  const deciduous = random() > cedar + .26 * cohort - .26 * Math.max(0, grade - .27);
  const form = deciduous ? (grade > .68 || measured > 143 ? 2 : cohort < -.24 || random() < .27 ? 1 : 0)
    : grade < .42 && cohort > .17 ? 0 : random() < (grade > .37 ? .64 : .37) ? 6 : 5;
  return { grade, measured, deciduous, form, cohort };
}

function forestZones(track) {
  const bends = track.gutterRanges.flatMap(({ apex, side }, i) => [
    // Young growth follows the inside bank. Short alternating glades retain
    // views across the previous and following legs of the switchback.
    { s: apex + 23, side, span: 77, near: 14, depth: 31, cedar: .30, gap: .29 + .10 * (i % 3), height: .78 },
    { s: apex - 26, side: -side, span: 108, near: 19, depth: 48, cedar: .90, gap: .64 - .09 * (i % 3), height: 1.10 },
  ]);
  return [
    { s: 67, side: -1, span: 104, near: 12, depth: 25, cedar: .73, gap: .63, height: .98 },
    { s: 117, side: 1, span: 97, near: 13, depth: 37, cedar: .85, gap: .51, height: 1.10 },
    { s: 255, side: -1, span: 116, near: 15, depth: 42, cedar: .87, gap: .62, height: 1.08 },
    ...bends,
    // Taller planted groves break open into the alder and oak gathering at
    // the valley floor. Damp hollows retain a low bamboo grass edge.
    { s: 2033, side: 1, span: 146, near: 19, depth: 44, cedar: .79, gap: .66, height: 1.13 },
    { s: 2250, side: -1, span: 153, near: 17, depth: 40, cedar: .41, gap: .32, height: .81, regeneration: true },
    { s: 2443, side: -1, span: 185, near: 15, depth: 56, cedar: .89, gap: .26, height: 1.12 },
    { s: 2540, side: 1, span: 162, near: 12.8, depth: 40, cedar: .73, gap: .41, height: .94, regeneration: true },
    { s: 2667, side: -1, span: 136, near: 20, depth: 43, cedar: .85, gap: .71, height: 1.13 },
    { s: 2872, side: 1, span: 155, near: 15, depth: 36, cedar: .56, gap: .35, height: .87, regeneration: true },
    { s: 3171, side: 1, span: 105, near: 13.5, depth: 49, cedar: .76, gap: .19, height: 1.08 },
    { s: 3240, side: -1, span: 105, near: 11.2, depth: 23, cedar: .26, gap: .39, height: .73 },
    { s: 3336, side: 1, span: 112, near: 13.8, depth: 55, cedar: .88, gap: .56, height: 1.20 },
    { s: 3430, side: -1, span: 97, near: 21, depth: 42, cedar: .54, gap: .31, height: .91 },
    { s: 3596, side: 1, span: 147, near: 15, depth: 46, cedar: .88, gap: .74, height: 1.21 },
    { s: 3747, side: -1, span: 146, near: 14, depth: 44, cedar: .79, gap: .27, height: 1.05 },
    { s: 3949, side: 1, span: 125, near: 13, depth: 34, cedar: .48, gap: .54, height: .83, regeneration: true },
    // Older stands on the newly exposed shelves, separated by the main
    // drainage openings. Young growth sits below the timber at the last bend.
    { s: 2084, side: -1, span: 135, near: 21, depth: 26, cedar: .78, gap: .59, height: 1.04 },
    { s: 2344, side: 1, span: 152, near: 15, depth: 34, cedar: .22, gap: .18, height: .76, regeneration: true },
    { s: 3018, side: 1, span: 121, near: 19, depth: 44, cedar: .89, gap: .68, height: 1.09 },
    { s: 3500, side: 1, span: 139, near: 18, depth: 38, cedar: .65, gap: .52, height: .85 },
    { s: 3692, side: -1, span: 116, near: 17, depth: 43, cedar: .81, gap: .19, height: 1.12 },
    { s: 3815, side: 1, span: 127, near: 15, depth: 32, cedar: .65, gap: .69, height: 1.08 },
    { s: 3975, side: -1, span: 104, near: 14, depth: 42, cedar: .74, gap: .27, height: .91 },
    { s: 4052, side: 1, span: 96, near: 17, depth: 36, cedar: .54, gap: .16, height: .95, regeneration: true },
  ];
}

export function planHarunaWoods(track, surface, datum, existing = []) {
  if (track.circuitId !== 'akina') return { stems: existing, planted: [], undergrowth: [] };
  const random = rangeRandom(7310263);
  const zones = forestZones(track);
  // Prune only the planned opening, clearing a line of sight on the edge of
  // a grove. Other existing stems remain live and count toward minimum spacing.
  const openings = zones.map(({ s, span, side, near, depth, gap }) => ({
    s: s + (gap - .5) * span, side, width: span * .095, near: near - 5, far: near + depth * .67,
  }));
  const keep = ([x, , z]) => {
    const { s, lateral } = track.project(x, z);
    return !openings.some(open => Math.abs(s - open.s) < open.width &&
      lateral * open.side > open.near && lateral * open.side < open.far);
  };
  const retained = existing.filter(keep).flatMap(row => {
    const [x, y0, z, h0, s, , yaw, tint] = row;
    const at = track.project(x, z);
    if (!clearHarunaPlanting(at.s, at.lateral, 2)) return [];
    const { grade, measured, deciduous, form, cohort } = canopyOrigin(surface, x, z, at, random);
    // Existing rows came from the pre-survey relief. Remove uphill trees in
    // exposed rock scars and set their collars on the actual drawn height.
    if (grade > 1.05 || grade > .79 && cohort < -.14) return [];
    const radius = .49 + .008 * h0;
    const y = Math.min(measured, surface(x + radius, z), surface(x - radius, z),
      surface(x, z + radius), surface(x, z - radius)) - .085;
    if (!Number.isFinite(y0)) return [];
    const h = deciduous ? Math.min(form === 0 ? 17.5 : 13.7, h0 * .79) : h0 * (1 + .095 * cohort);
    return [[x, y, z, h, deciduous ? .89 : s, deciduous, yaw, tint, form]];
  });
  const index = forestStemIndex();
  const lowIndex = forestStemIndex();
  for (const [x, , z] of retained) {
    index.add(x, z, 4.9);
    lowIndex.add(x, z, 1.15);
  }
  const stems = [], undergrowth = [];
  for (const [zoneId, zone] of zones.entries()) {
    const { s, span, side, near, depth, cedar, height, regeneration } = zone;
    // Pocket centers are offset in two dimensions and each lies in habitat
    // shared by the overstory and understory, never on a sampling grid.
    for (let pocket = 0; pocket < 8; pocket++) {
      const anchor = s + span * (random() - .5);
      const offset = near + depth * random() ** 1.37;
      for (let attempt = 0; attempt < 10; attempt++) {
        const canopy = attempt < 4;
        const bamboo = attempt > 6;
        const station = anchor + (random() - .5) * (canopy ? 27 : 16);
        const lateral = offset + (random() - .5) * (canopy ? 23 : 13);
        const size = canopy ? mix(regeneration ? 5.8 : 11.7, 27, random() ** (regeneration ? 1.64 : .83)) * height :
          bamboo ? mix(.44, .98, random()) : mix(1.4, 4.3, random());
        const yaw = TAU * random();
        const aspect = mix(.64, .94, random());
        const broadleaf = random() > cedar;
        const variant = Math.floor(random() * 3);
        const [x, z] = pointAt(track.sample(station), side * Math.max(near, lateral));
        const open = openings[zoneId];
        const gap = Math.abs(station - open.s) < open.width && lateral < open.far;
        // Trees drop out of drainage fingers; openings retain low vegetation
        // where it does not obscure the terrain or the curve alignment.
        if (gap && !bamboo) continue;
        const d = datum.near(x, z).d;
        if (d < track.width + (canopy ? 8.7 : 4.6) || d > 84) continue;
        if (!clearHarunaPlanting(station, side * lateral)) continue;
        const y = surface(x, z);
        const r = canopy ? size * .058 : bamboo ? .34 : size * .20;
        const low = Math.min(y, surface(x - r, z), surface(x + r, z), surface(x, z - r), surface(x, z + r));
        if ((y - low) / r > (bamboo ? .92 : 1.12)) continue;
        if (canopy) {
          if (!index.add(x, z, mix(3.35, 7.6, size / 33))) continue;
          const color = broadleaf ? (variant === 0 ? 0xb8c098 : 0xc4ccb0) :
            size > 21 ? 0xc3c9b9 : variant === 0 ? 0xa6b29c : 0xc6ceb4;
          const form = broadleaf ? variant : variant === 0 ? 0 : variant + 4;
          stems.push([x, low - .075, z, broadleaf ? Math.min(size, 17.5) : size, broadleaf ? aspect + .17 : aspect, broadleaf, yaw, color, form]);
          lowIndex.add(x, z, 1.15);
        } else {
          if (!lowIndex.add(x, z, bamboo ? .88 : 1.67)) continue;
          undergrowth.push({ x, y: low - .034, z, height: size, yaw, aspect, variant, bamboo });
        }
      }
    }
  }
  // A second and third row on the protected slope close the gaps behind
  // roadside stems. These are discrete stands along the switchback, divided
  // by exposed cut rock and gullies. Keep the inside of each corner clear.
  for (let station = 115; station < track.length; station += 31) {
    const turn = track.sample(station + 18).yaw - track.sample(station - 18).yaw;
    const outer = Math.abs(Math.sin(turn)) > .16 ? -Math.sign(Math.sin(turn)) :
      Math.sign(Math.sin(station * .013 + 1.8));
    const radius = 18 + random() * 26;
    const [cx, cz] = pointAt(track.sample(station), outer * (42 + random() * 51));
    const height = surface(cx, cz);
    for (let j = 0; j < 8; j++) {
      const phi = j * 2.39996 + random() * .51;
      const distance = radius * Math.sqrt((j + .6) / 8);
      const x = cx + Math.cos(phi) * distance, z = cz + Math.sin(phi) * distance;
      const clearance = datum.near(x, z).d;
      if (clearance < track.width + 19 || clearance > 135) continue;
      const y = surface(x, z);
      const foot = Math.min(y, surface(x + .63,z), surface(x - .63,z),
        surface(x,z + .63), surface(x,z - .63));
      if ((y - foot) > .595 || Math.abs(y - height) > 28) continue;
      const age = random();
      const h = mix(8.9,23.6,age) * mix(.84,1.07,.5 + .5 * Math.sin(station * .0096));
      if (!index.add(x,z,4.8 + h * .089)) continue;
      const sample = track.project(x, z);
      if (!clearHarunaPlanting(sample.s, sample.lateral)) continue;
      const { deciduous, form } = canopyOrigin(surface, x, z, sample, random);
      stems.push([x, foot - .060, z, deciduous ? h * .81 : h, mix(.69,.96,random()), deciduous, random() * TAU, undefined, form]);
    }
  }
  // On the east return, the measured mid-slope shelf and wooded crown
  // enclose the far side of the curve. Leave the exposed headwall between
  // the two forest fingers clear so the fall line remains visible.
  const ledges = [
    [307,403,20,7,.12,18], [325,410,19,7,.20,17], [355,402,20,8,.34,21],
    [295,446,28,9,.53,22], [327,445,27,10,.49,31], [362,448,24,10,.73,25],
    [272,439,25,10,.26,24], [317,457,30,11,.45,34], [379,451,32,10,.70,27],
    [300,471,45,13,.36,28], [363,467,30,13,.56,27], [397,460,17,9,.71,15],
  ];
  const grove = rangeRandom(815330);
  for (const [cx,cz,along,wide,cedar,attempts] of ledges) {
    for(let i=0;i<attempts;i++) {
      const az = i * 2.39996 + (grove() - .5) * .26;
      const step = Math.sqrt((i + .5) / attempts);
      const x = cx + Math.cos(az) * along * step, z = cz + Math.sin(az) * wide * step;
      const grade = Math.hypot(surface(x+1.5,z)-surface(x-1.5,z),surface(x,z+1.5)-surface(x,z-1.5))/3;
      if (grade > .95 || datum.near(x,z).d <= track.width + 9.2) continue;
      const h = mix(9.7, 19.2, grove() ** .84);
      if (!index.add(x,z, 4.25 + h * .10)) continue;
      const foot = Math.min(surface(x,z),surface(x+.46,z),surface(x-.46,z),surface(x,z+.46),surface(x,z-.46));
      const deciduous = grove() > cedar;
      const variant = deciduous ? (grove() < .32 ? 1 : 0) : 5 + Math.floor(2 * grove());
      const tint = deciduous ? 0xc9d9b3 : 0xb5c3ac;
      stems.push([x,foot-.10,z,deciduous?h:h*1.17,mix(.78,.96,grove()),deciduous,TAU*grove(),tint,variant]);
    }
  }
  // Weather-cut gullies between the taller stands carry wind-pruned trees.
  // Follow the actual ledges around the ribs to avoid a single green stripe
  // at the ridge top and let the exposed andesite remain visible between them.
  const fingers = [
    [287,419,20,10], [309,426,16,12], [337,424,14,11], [367,420,17,10],
    [384,438,19,14], [375,428,17,9], [356,433,14,13],
  ];
  for(const [cx,cz,wide,deep] of fingers) {
    for(let j=0;j<34;j++) {
      const dz = (grove()+grove()-1)*deep;
      const x=cx+wide*(grove()+grove()-1)+.53*dz, z=cz+dz;
      const at = track.project(x,z);
      const grade = Math.hypot(surface(x+.70,z)-surface(x-.70,z),surface(x,z+.70)-surface(x,z-.70))/1.40;
      if (grade > 1.95 || !clearHarunaPlanting(at.s,at.lateral) || datum.near(x,z).d < 25) continue;
      const h = mix(4.2,11.9,grove()**.64), rad = .23+h*.015;
      if (!index.add(x,z,3.40+.11*h)) continue;
      const foot = Math.min(surface(x,z),surface(x+rad,z),surface(x-rad,z),surface(x,z+rad),surface(x,z-rad));
      const deciduous = grade > 1.31 || grove() < .82;
      stems.push([x,foot-.12,z,h,mix(.89,1.19,grove()),deciduous,TAU*grove(),0xc5ccb0,deciduous?2:6]);
    }
  }

  // Lower road cuts carry broadleaf arches with a lower tier of crowded
  // young cedars. Stand size and position come from measured ledges. The
  // viewpoint clears, switchback chord and visible drains stay open.
  const arcStands = [
    [14,73,-1,17,28], [28,94,1,31,39], [99,157,1,24,43], [136,181,-1,28,44],
    [410,510,1,17,43], [765,873,1,17,36], [1068,1198,-1,25,47],
    [1404,1483,1,17,31], [1778,1867,-1,18,35], [2210,2341,-1,18,42],
    [2552,2618,1,19,42], [2820,2899,1,23,47], [3159,3227,1,24,41],
    [3247,3320,1,20,43], [3274,3341,-1,21,44], [3680,3750,-1,20,39],
    // The saddle's exposed tuff takes roots above the first erosion
    // break. Leave room for the anchors and for the two drainage mouths.
    [1858,1947,1,34,57], [1936,1978,1,36,52], [1987,2004,1,14,19],
    [1986,2034,1,25,54], [2027,2091,1,38,61], [2102,2176,1,22,55],
    [1914,1970,-1,29,51], [2026,2078,-1,31,66], [2141,2200,-1,24,52],
  ];
  for(const [first,last,side,inner,outer] of arcStands) {
    for(let s=first;s<last;s+=7.7+4.2*grove()) {
      for(let row=0;row<3;row++) {
        const station = s + (grove() - .5) * 12;
        const lat = side * mix(inner,outer,(row+.73*grove())/3);
        if(!clearHarunaPlanting(station,lat,1.7))continue;
        const [x,z] = pointAt(track.sample(station),lat);
        const grade=Math.hypot(surface(x+1.0,z)-surface(x-1.0,z),surface(x,z+1.0)-surface(x,z-1.0))*.5;
        if (grade > 1.15 || datum.near(x,z).d <= track.width + 8.8) continue;
        const y = Math.min(surface(x,z),surface(x+.52,z),surface(x-.52,z),surface(x,z+.52),surface(x,z-.52));
        const deciduous = row < 2 ? grove() < .78 : grove() < .42;
        const h = deciduous ? mix(10.8,17.45,grove() ** .54) : mix(9.4,21.6,grove());
        if (!index.add(x,z,4.20+.115*h)) continue;
        const form = deciduous ? Math.floor(grove() * (row < 2 ? 2 : 3)) : 5+Math.floor(grove()*2);
        stems.push([x,y-.10,z,h,mix(.94,1.18,grove()),deciduous,TAU*grove(),undefined,form]);
        lowIndex.add(x,z,1.25);
      }
    }
  }

  // Hardwood regeneration below the west rim. Sites are clustered on
  // actual ledges rather than spread across the underlying bare scar.
  // Nearer than the four-view ridge layer these are full tree meshes.
  const rim=rangeRandom(199403);
  for(const [cx,cz,wide,deep,angle,n] of [
   [-232,-73,29,21,-.64,58],[-202,-94,16,27,.46,39],
   [-237,-153,24,39,-.53,65],[-244,-29,17,34,.14,51],
   [-138,-192,26,18,.72,42],[-267,-93,17,21,-.76,33],
  ]){
    for(let j=0;j<n;j++){
      const u=wide*(2*rim()-1),v=deep*(rim()+rim()-1);
      const x=cx+u*Math.cos(angle)+v*Math.sin(angle),z=cz-u*Math.sin(angle)+v*Math.cos(angle);
      const at=track.project(x,z),d=Math.abs(at.lateral);
      if(d<54||d>126)continue;
      const foot=surface(x,z),run=surface(x+.51,z)-surface(x-.51,z),fall=surface(x,z+.51)-surface(x,z-.51);
      const pitch=Math.hypot(run,fall);
      if(pitch>1.27||!index.add(x,z,4.8+rim()*1.6))continue;
      const deciduous=rim()<.78,form=deciduous?Math.floor(3*rim()):5+Math.floor(2*rim());
      const h=(8.8+10.3*rim())*(1-.17*pitch);
      const root=Math.min(foot,surface(x-.38,z),surface(x+.38,z),surface(x,z-.38),surface(x,z+.38));
      stems.push([x,root-.10,z,h,.89+rim()*.39,deciduous,TAU*rim(),deciduous?0xbecd9e:0xb4c5af,form]);
    }
  }
  // Low bamboo colonies and roadside saplings occupy shaded toe pockets
  // close enough to pick up the headlamps and still clear of the drain.
  const pockets = rangeRandom(73013106);
  for (let station = 14; station < track.length; station += 17 + pockets() * 31) {
    const side = pockets() < .5 ? -1 : 1;
    const bank = track.width + 5.2 + pockets() * 4.6;
    const span = 3 + pockets() * 16, strength = .3 + .7 * pockets();
    for (let plant = 0; plant < 12; plant++) {
      const s = station + span * (pockets() - .5), d = bank + pockets() * 2.2;
      if (!clearHarunaPlanting(s, side * d, 1.6)) continue;
      const [x,z] = pointAt(track.sample(s), side * d);
      const y = surface(x,z), near = datum.near(x,z);
      const slope = Math.hypot(surface(x+.8,z)-surface(x-.8,z),surface(x,z+.8)-surface(x,z-.8))/1.6;
      if (near.d < track.width + 4.7 || slope > 1.12 || y > near.y + 8.0) continue;
      const bamboo = plant > 1 || strength > .68;
      if (!lowIndex.add(x,z,bamboo ? .87 : 1.65)) continue;
      const variant = Math.floor(pockets() * 3);
      const height = bamboo ? mix(.45,.97, strength * pockets() ** .55) : mix(1.40, 2.37, strength * pockets());
      const foot = Math.min(y,surface(x+.21,z),surface(x-.21,z),surface(x,z+.21),surface(x,z-.21));
      undergrowth.push({x,y:foot-.032,z,height,yaw:TAU*pockets(),aspect:bamboo?mix(.97,1.65,pockets()):.86,
        variant,bamboo,toe:true});
    }
  }
  // On steep cuts the shrubs follow ribbons of rooted soil instead of
  // accumulating as an evenly spaced strip at the top of the wall.
  for (let station = 9; station < track.length; station += 17 + pockets() * 19) {
    for (const side of [-1, 1]) {
      const section =
        station < 275 || station > 3150 && station < 3410 ? .94 :
          (station > 1020 && station < 1190 ? .83 : .58);
      if (pockets() > section) continue;
      const ledge = track.width + 7.3 + 24 * pockets() ** 1.51;
      const along = 4.7 + pockets() * 10.2, across = 1.02 + pockets() * 4.9;
      for (let member = 0; member < 13; member++) {
        const s = station + (pockets() + pockets() - 1) * along;
        const lateral = side * (ledge + across * (pockets() + pockets() - 1));
        if (!clearHarunaPlanting(s,lateral,.7)) continue;
        const [x,z] = pointAt(track.sample(s),lateral), y = surface(x,z);
        const clearance = datum.near(x,z).d;
        if (clearance <= track.width + 4.72) continue;
        const rise = y - track.sample(s).y;
        const dx = (surface(x+.36,z)-surface(x-.36,z))/.72;
        const dz = (surface(x,z+.36)-surface(x,z-.36))/.72;
        const slope = Math.hypot(dx,dz);
        const shrub = member < 4 && slope < 1.64 && rise > -.53 && rise < 23;
        if (!shrub && (slope > 1.59 || rise > 18)) continue;
        const height = shrub ? mix(1.42,3.30,pockets() ** .59) : mix(.44,.99,pockets() ** .62);
        const radius = shrub ? .19 : .12;
        const root = Math.min(y,surface(x+radius,z),surface(x-radius,z),surface(x,z+radius),surface(x,z-radius));
        if (!lowIndex.add(x,z,shrub?1.52:.92)) continue;
        undergrowth.push({x,y:root-.058,z,height,yaw:TAU*pockets(),aspect:mix(1.13,1.73,pockets()),
          variant:Math.floor(pockets()*3),bamboo:!shrub,toe:true,dx,dz});
      }
    }
  }
  // Longer colonies transition from the forest edge up the wet slope and
  // wrap over convex soil pockets. They leave breaks where rooted granite
  // and reinforced cuts can be read from the road.
  const galleries = [
    [12,52,-1,14.6], [20,50,1,13.1], [81,191,-1,15.5], [107,166,1,21.1],
    [205,279,1,19.6], [1062,1115,-1,15.8], [1091,1160,1,20.2],
    [2005,2092,1,20.4], [2261,2344,-1,20],
    [3215,3275,1,17.7], [3264,3329,1,16.9], [3310,3358,-1,16.9], [3511,3579,1,20],
  ];
  const cover = rangeRandom(49384);
  for (const [first,last,side,bed] of galleries) {
    for (let s = first; s < last; s += 2.9 + cover() * 3.3) {
      for (let i = 0; i < 7; i++) {
        const station = s + (cover() - .5) * 13;
        const d = bed + cover() * 8.9 + 2.6 * Math.sin(.183 * s) ** 2;
        if (!clearHarunaPlanting(station,side*d,1.8)) continue;
        const [x,z] = pointAt(track.sample(station), side * d), y = surface(x,z);
        const dx = (surface(x+.28,z)-surface(x-.28,z))/.56;
        const dz = (surface(x,z+.28)-surface(x,z-.28))/.56;
        const grade = Math.hypot(dx,dz);
        if (datum.near(x,z).d <= track.width + 4.7 || grade > 2.23 || y - track.sample(station).y > 21) continue;
        const clinger = i % 5 !== 0 || grade > 1.1;
        if (!lowIndex.add(x,z,clinger?1.16:1.77)) continue;
        const height = clinger ? mix(.53,.99,cover() ** .61) : mix(1.56,3.08,cover() ** .61);
        undergrowth.push({x,y:y-.071,z,height,yaw:TAU*cover(),aspect:mix(1.28,1.74,cover()),
          variant:Math.floor(cover()*3),bamboo:clinger,toe:true,dx,dz});
      }
    }
  }
  // Woody regrowth at the foot of older cuts. A stool sends out
  // several stems at different heights. Sample their individual roots:
  // placing the whole group in one tangent plane detaches the lower side.
  const coppice=rangeRandom(644192);
  for (let s=4;s<track.length;s+=6+13*coppice()) {
    const side=coppice()<.5?-1:1;
    const mature=.5+.5*Math.sin(.046*s+.7*side)*Math.cos(.016*s);
    const metres=track.width+5.3+6.3*coppice();
    if(!clearHarunaPlanting(s,side*metres,2.1))continue;
    const span=4+mature*13;
    const bearing=coppice()*TAU;
    for(let j=0;j<6;j++){
      const station=s+span*(coppice()-.5);
      const d=side*(metres+1.92*coppice()+1.33*Math.cos(j*2.4));
      const [x,z]=pointAt(track.sample(station),d);
      const a=datum.near(x,z);
      if(a.d<track.width+4.7||!clearHarunaPlanting(station,d,1.63))continue;
      const y=surface(x,z);
      const dx=(surface(x+.39,z)-surface(x-.39,z))/.78;
      const dz=(surface(x,z+.39)-surface(x,z-.39))/.78;
      const slope=Math.hypot(dx,dz);
      if(slope>1.53||y-a.y>7.7||!lowIndex.add(x,z,1.08))continue;
      const h=(1.25+1.78*mature)*(.71+.47*coppice());
      const clump=j%2?2:3;
      for(let k=0;k<clump;k++){
        const yaw=bearing+2.39*k+.41*coppice();
        const px=x+.36*k*Math.cos(yaw),pz=z+.36*k*Math.sin(yaw);
        const root=surface(px,pz);
        if(datum.near(px,pz).d<track.width+4.55||Math.abs(root-y)>1.04)continue;
        undergrowth.push({x:px,z:pz,y:root-.075,height:1.40+.72*h*(1-.30*k),yaw,
          aspect:1.03+.41*coppice(),variant:Math.floor((s+track.length)/48)%3,bamboo:false,toe:true,
          young:k>0,dx,dz});
      }
    }
  }
  // Match the newly authored high-crown sugi to the lower planted stands.
  // There is no extra forest layer here: this selects the species at roots
  // that already passed the placement and road-clearance checks above.
  const overstory = [...retained, ...stems];
  for (const row of overstory) {
    const [x, , z, h, , broadleaf] = row;
    const at = track.project(x,z);
    const planted = at.s > 110 && at.s < 465 && at.lateral < 0 ||
      at.s > 1818 && at.s < 2200 && at.lateral < 0 ||
      at.s > 3190 && at.s < 3620 && at.lateral > 0;
    if (!broadleaf && planted && h > 9 && Math.sin(.156*x-.201*z) > -.66) row[8] = 5;
  }
  for (const tree of planHarunaBiomes(track,surface,datum,overstory,true)) {
    const {x,y,z,height,width,yaw,tint}=tree;
    stems.push([x,y,z,height,width/height,true,yaw,tint>.65?0xc8d4a8:0xaebfa2,1]);
    index.add(x,z,3.9+.08*height);
  }
  // The forest park glade opens onto several overlapping slopes. Retain
  // exposed brows and wet stream seams between the planting compartments.
  const flanks=[
    [261,-353,43,23,.58,11.7,19.6],[310,-360,53,31,.51,13.2,21.8],
    [346,-338,46,25,.77,13.1,23.5],[396,-315,44,24,.85,14.1,23.1],
    [424,-272,43,25,.73,11.7,22.1],[435,-218,38,29,.48,9.8,19.5],
    [443,-167,45,37,.65,11.5,22.1],
  ];
  const flank=rangeRandom(4019892);
  for(const [cx,cz,rx,rz,cedar,young,old] of flanks){
    for(let j=0;j<64;j++){
      const heading=j*2.39996+flank()*.45,r=Math.sqrt((j+.7)/64);
      const offZ=Math.sin(heading)*rz*r;
      const x=cx+Math.cos(heading)*rx*r+.34*offZ,z=cz+offZ;
      const p=track.project(x,z),d=datum.near(x,z).d;
      if(d<25||d>149||!clearHarunaPlanting(p.s,p.lateral,4.5))continue;
      const y=surface(x,z),a=surface(x-.95,z),b=surface(x+.95,z),c=surface(x,z-.95),e=surface(x,z+.95);
      const grade=Math.hypot(b-a,e-c)/1.9;
      const pocket=(a+b+c+e)*.25-y;
      if(grade>1.06||pocket<-.27||y-p.y<7.8||y-p.y>72)continue;
      if(Math.sin(.146*x+.071*z+.44*Math.sin(.21*z))>.75)continue;
      const h=mix(young,old,flank()**.72);
      if(!index.add(x,z,4.9+.091*h))continue;
      const broadleaf=flank()>cedar;
      const radius=.42+.011*h;
      const ground=Math.min(y,surface(x-radius,z),surface(x+radius,z),surface(x,z-radius),surface(x,z+radius));
      const color=broadleaf?0xc4ceab:grade>.76?0xb6c3a7:0xb1c0a3;
      stems.push([x,ground-.086,z,broadleaf?h*.79:h,mix(.84,1.11,flank()),broadleaf,TAU*flank(),color,broadleaf?(j%3):j%5===0?6:5]);
    }
  }
  // Woods follow the protected shelves and the toe of the lava spurs.
  // Their irregular crowns carry the skyline past the lookout and uphill.
  const westStands = [
    [-266,422,20,13,.48],[-286,442,23,13,.55],[-323,429,22,12,.72],
    [-348,411,23,16,.43],[-378,388,22,18,.62],[-408,374,22,16,.72],
    [-429,356,27,16,.62],[-392,341,19,12,.46],[-389,313,20,13,.81],
    [-371,294,18,14,.58],[-361,321,15,12,.62],[-331,401,15,11,.55],
    [-395,421,25,12,.65],[-412,405,25,14,.55],[-436,389,22,13,.63],
  ];
  const west = rangeRandom(572186);
  for (const [cx,cz,rx,rz,cedar] of westStands) {
    for (let i=0;i<26;i++) {
      const a=2.39996*i+.40*west(),r=Math.sqrt((i+.5)/26);
      const dz=Math.sin(a)*rz*r;
      const x=cx+Math.cos(a)*rx*r+.35*dz,z=cz+dz;
      const distance=datum.near(x,z).d;
      if (distance<track.width+14 || distance>130) continue;
      const p=track.project(x,z);
      if (!clearHarunaPlanting(p.s,p.lateral,5.4)) continue;
      const y=surface(x,z);
      const westY=surface(x-1.5,z),eastY=surface(x+1.5,z);
      const southY=surface(x,z-1.5),northY=surface(x,z+1.5);
      const grade=Math.hypot(eastY-westY,northY-southY)/3;
      if (grade>1.05 || y<p.y+2.5 || (westY+eastY+southY+northY)*.25<y-.43) continue;
      const oak=west()>cedar;
      const age=west()**.84;
      const h=oak?mix(6.3,14.2,age):mix(8.7,21.4,age);
      if (!index.add(x,z,4.05+.092*h)) continue;
      const foot=Math.min(y,surface(x-.51,z),surface(x+.51,z),surface(x,z-.51),surface(x,z+.51));
      const variant=oak?i%3:i%4===0?6:5;
      const tint=oak?(i%3===0?0xc6cfaf:0xb5c4a9):0xb6c2a9;
      stems.push([x,foot-.075,z,h,mix(.82,1.02,west()),oak,TAU*west(),tint,variant]);
    }
  }
  const ravines=growHarunaRavineStands(track,surface,datum,index,lowIndex);
  // The light gap above a forest road favours an asymmetric crown. Grow
  // mature oak forks out towards that opening, with smaller hornbeams
  // on the exposed shoulders. Preserve the two distribution line corridors.
  const margin=rangeRandom(30411);
  for(const side of [-1,1]){
    for(let s=18;s<track.length;s+=5.1+6.3*margin()){
      if(side===1&&s<458||side===-1&&s>3080&&s<3449)continue;
      const p=track.sample(s);
      const moisture=.51*Math.sin(p.x*.035+side*1.7)+.49*Math.cos(p.z*.063-.074*p.x);
      if(moisture<-.39||margin()<.16)continue;
      const d=side*(15.38+margin()*5.1);
      const [x,z]=pointAt(p,d);
      const at=track.project(x,z),distance=Math.abs(at.lateral);
      if(distance<track.width+8.9||!clearHarunaPlanting(at.s,at.lateral,6)||
        !harunaDrainageClear(at.s,at.lateral,2.5)||!clearStrataPlanting(x,z)||
        !keep([x,0,z]))continue;
      const bed=surface(x,z),rise=bed-at.y;
      const samples=[surface(x-.53,z),surface(x+.53,z),surface(x,z-.53),surface(x,z+.53)];
      const slope=Math.hypot(samples[0]-samples[1],samples[2]-samples[3])/1.06;
      if(rise< -1.7||rise>5.3||slope>1.13)continue;
      const oak=moisture>.18||slope<.71;
      const h=oak?15.6+margin()*3.25:10.9+margin()*2.77;
      // The swept lower 40% of a fork reaches at most .39 tree widths.
      // Leave clearance for the rails in the lowest third on both LODs.
      const width=Math.min((distance-track.width-1.1)/(rise<-.5?.61:.46),h*(.96+.20*margin()));
      if(!index.add(x,z,5.4+.17*h))continue;
      const turn=(oak?.65:2.86)+p.yaw+(side>0?Math.PI:0)+.88*(margin()-.5);
      stems.push([x,Math.min(bed,...samples)-.09,z,h,width/(h*1.10),true,turn,
        oak?0xc5cdb9:0xc4c69b,oak?0:2]);
    }
  }
  const onSoil=item=>clearStrataPlanting(item[0],item[2]);
  return {
    stems:[...retained.filter(onSoil),...stems.filter(onSoil),...ravines.stems],
    planted:[...stems.filter(onSoil),...ravines.stems],
    undergrowth:[...undergrowth.filter(p=>clearStrataPlanting(p.x,p.z)),...ravines.undergrowth],
    keep,
  };
}

function writeMesh(T, data) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(data.pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(data.uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(data.color, 3));
  g.setIndex(data.index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function understoryGeometry(T, variant, bamboo, distant) {
  const random = rangeRandom(73091 + 31813 * variant);
  const wood = { pos: [], uv: [], color: [], index: [] };
  const leaves = { pos: [], uv: [], color: [], index: [] };
  const up = new T.Vector3(0, 1, 0);
  const v = (x, y, z) => new T.Vector3(x, y, z);
  function tube(a, b, r, end) {
    const direction = b.clone().sub(a).normalize();
    const cross = v(1, 0, .19).cross(direction).normalize();
    const other = direction.clone().cross(cross).normalize();
    const count = distant ? 3 : 5, start = wood.pos.length / 3;
    for (let ring = 0; ring <= 1; ring++) {
      const p = ring ? b : a, radius = ring ? end : r;
      for (let k = 0; k < count; k++) {
        const angle = k / count * TAU;
        const vertex = p.clone().addScaledVector(cross, radius * Math.cos(angle)).addScaledVector(other, radius * Math.sin(angle));
        wood.pos.push(vertex.x, vertex.y, vertex.z);
        wood.uv.push(k / count, p.y * 3);
        const shade = (.78 + .22 * Math.cos(angle + .7)) * (ring ? 1 : .84);
        wood.color.push(shade, shade * .94, shade * .87);
        if (!ring) {
          const i = start + k, next = start + (k + 1) % count;
          wood.index.push(i, next, i + count, next, next + count, i + count);
        }
      }
    }
  }
  function spray(a, direction, length, width, frame, green) {
    const later = up.clone().cross(direction).normalize();
    const start = leaves.pos.length / 3;
    // Fold and taper the leaf on both axes. Photos are masked on these
    // rooted sprigs, with different rises and yaw for the sister shoots.
    const profile = [[0, 0], [.32, -1], [.40, 0], [.35, 1], [.81, -.65], [.84, .60], [1, 0]];
    for (const [t, u] of profile) {
      const p = a.clone().addScaledVector(direction, t * length).addScaledVector(later, u * width);
      p.y += length * (.16 * Math.sin(Math.PI * t) - .24 * t * t - .06 * Math.abs(u));
      leaves.pos.push(p.x, p.y, p.z);
      leaves.uv.push((frame + .50 + .47 * u) / 4, .016 + .968 * t);
      const shade = mix(.62, 1.04, t) * green * (u ? .94 : 1.05);
      leaves.color.push(shade * (bamboo ? .88 : .96), shade, shade * .83);
    }
    for (const k of [0, 1, 2, 1, 4, 2, 0, 2, 3, 2, 5, 3, 2, 4, 6, 2, 6, 5]) leaves.index.push(start + k);
  }
  const n = bamboo ? 9 + variant * 2 : 5 + variant;
  const lean = (variant - 1) * .09;
  const stem = y => v(lean * y * y, y, -.085 * y * (1 + y));
  if (!bamboo) {
    const base = stem(-.13), hip = stem(.27), far = stem(.93);
    tube(base, hip, .035, .025);
    tube(hip, far, .025, .006);
    tube(stem(.15), v(.15, -.07, .12), .020, .004);
    tube(stem(.09), v(-.12, -.08, -.14), .017, .004);
  }
  for (let i = 0; i < n; i++) {
    const angle = 2.39996 * i + (random() - .5) * .66 + variant * .84;
    const cy = Math.cos(angle), sy = Math.sin(angle), f = i / (n - 1);
    const root = bamboo ? v(cy * .12, -.10, sy * .12) : stem(.21 + .40 * f);
    const reach = bamboo ? mix(.28, .70, random()) : mix(.23, .56, random()) * (1 - .35 * f);
    const tip = root.clone().add(v(reach * cy, bamboo ? mix(.37, .86, random()) : mix(.16, .43, random()), reach * sy));
    const fork = root.clone().lerp(tip, .54);
    fork.y += bamboo ? .16 : .04;
    tube(root, fork, bamboo ? .009 : .013, bamboo ? .005 : .010);
    tube(fork, tip, bamboo ? .005 : .010, .002);
    const total = distant ? (bamboo ? 3 : 2) : (bamboo ? 7 : 5);
    for (let j = 0; j < total; j++) {
      const phi = angle + (j % 2 ? -.76 : .61) + (random() - .5) * .46;
      const base = fork.clone().lerp(tip, .2 + .7 * j / total);
      const dir = v(Math.cos(phi), mix(-.18, .66, random()), Math.sin(phi)).normalize();
      const length = bamboo ? mix(.17, .35, random()) : mix(.23, .46, random()) * (distant ? 1.22 : 1);
      spray(base, dir, length, length * (bamboo ? .123 : .49), (i + j + variant) % 4, mix(.63, 1.10, random()));
      if (!bamboo && !distant && j % 2 === 0) {
        const elbow = base.clone().addScaledVector(dir, length * .69);
        tube(base, elbow, .007, .002);
        spray(elbow, v(dir.z, .29, -dir.x).normalize(), length * .69, length * .34, (i + 1) % 4, .87);
      }
    }
  }
  if (bamboo) {
    // The culms and untextured leaves use one batch. Tint the narrow
    // stems by vertex so each patch has a single LOD and draw.
    const offset = leaves.pos.length / 3;
    leaves.pos.push(...wood.pos);
    leaves.uv.push(...wood.uv);
    leaves.index.push(...wood.index.map(i => i + offset));
    for (let i = 0; i < wood.color.length; i += 3) {
      leaves.color.push(.73*wood.color[i], .59*wood.color[i+1], .62*wood.color[i+2]);
    }
    return [writeMesh(T, leaves)];
  }
  return [writeMesh(T, wood), writeMesh(T, leaves)];
}

export function installHarunaWoods(T, parent, plantings, { low = false, ridgeTrack, ground } = {}) {
  const root = new T.Group();
  root.name = 'Haruna / broadleaf regeneration and bamboo grass';
  parent.add(root);
  const ridgeRoot = new T.Group();
  ridgeRoot.name = 'Haruna / crest and outer forest';
  if (ridgeTrack && ground) parent.add(ridgeRoot);
  const ridge = ridgeTrack && ground ? installHarunaRidgeWoods(T, ridgeRoot, planHarunaRidgeWoods(ridgeTrack, ground, low), low) : null;
  const bark = new T.MeshStandardMaterial({ vertexColors: true, color: 0x776b59, roughness: .93 });
  const broadleaf = new T.MeshStandardMaterial({ vertexColors: true, color: 0xfffcea, roughness: .89, side: T.DoubleSide, alphaTest: .27, alphaToCoverage: !low });
  const bamboo = new T.MeshStandardMaterial({ vertexColors: true, color: 0x8d9957, roughness: .89, side: T.DoubleSide, envMapIntensity: .21 });
  for (const material of [broadleaf, bamboo]) {
    lightFoliage(T, material, { center: .55, spread: 1.7, transmission: .46 });
    shadeHarunaCanopy(T, material, false, !!ridgeTrack?.day);
  }
  const contents = new Map(), forms = new Map();
  for (const plant of plantings) {
    if (low && (plant.young || plant.toe && plant.variant === 2)) continue;
    const key = [Math.floor(plant.x / 48), Math.floor(plant.z / 48), plant.variant, +plant.bamboo].join(':');
    if (!contents.has(key)) contents.set(key, []);
    contents.get(key).push(plant);
  }
  const batches = [], object = new T.Object3D(), color = new T.Color();
  const up=new T.Vector3(0,1,0), lean=new T.Vector3(), twist=new T.Quaternion();
  for (const plants of contents.values()) {
    const { variant, bamboo: grass } = plants[0];
    const shape = variant + 3 * grass;
    if (!forms.has(shape)) forms.set(shape, [false, true].map(far => understoryGeometry(T, variant, grass, far)));
    const geometries = forms.get(shape);
    const meshes = geometries[0].map((geometry, kind) => {
      const material = grass ? bamboo : kind ? broadleaf : bark;
      const mesh = new T.InstancedMesh(geometry, material, plants.length);
      mesh.name = grass ? 'Haruna bamboo-grass / culms and foliage' : 'Haruna broadleaf / ' + (kind ? 'sprigs' : 'rooted stems');
      if (!grass && !kind) registerTrunks(mesh, null, geometry, 'sapling');
      mesh.visible = false;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    });
    for (const [i, p] of plants.entries()) {
      object.position.set(p.x, p.y, p.z);
      lean.set(-.35*(p.dx??0),1,-.35*(p.dz??0)).normalize();
      object.quaternion.setFromUnitVectors(up,lean).multiply(twist.setFromAxisAngle(up,p.yaw));
      object.scale.set(p.height * p.aspect, p.height, p.height);
      object.updateMatrix();
      const tint = .56 + .44 * Math.sin(p.x * .136 + p.z * .093) ** 2;
      color.setRGB(.82 + .18 * tint, .65 + .35 * tint, .76 + .21 * tint);
      for (const m of meshes) {
        m.setMatrixAt(i, object.matrix);
        m.setColorAt(i, color);
      }
    }
    const bounds = new T.Sphere().makeEmpty();
    for (let tier = 0; tier < 2; tier++) for (const [i, mesh] of meshes.entries()) {
      mesh.geometry = geometries[tier][i];
      mesh.computeBoundingSphere();
      bounds.union(mesh.boundingSphere);
    }
    for (const mesh of meshes) mesh.boundingSphere.copy(bounds);
    batches.push({ bounds, meshes, geometries, far: true, range: grass ? 63 : 94 });
  }
  const last = new T.Vector3(Infinity, Infinity, Infinity);
  function update(camera) {
    const p = camera?.position;
    if (!p || last.distanceToSquared(p) < 9) return;
    last.copy(p);
    ridge?.update(camera);
    for (const tile of batches) {
      const { bounds: { center, radius }, meshes, geometries, range } = tile;
      const d = Math.hypot(center.x - p.x, center.z - p.z) - radius;
      const visible = d < range * (low ? .79 : 1);
      const far = low || d > (range === 63 ? 26 : 39) + (tile.far ? -3 : 3);
      if (visible && far !== tile.far) {
        for (const [i, mesh] of meshes.entries()) mesh.geometry = geometries[+far][i];
        tile.far = far;
      }
      for (const mesh of meshes) mesh.visible = visible;
    }
  }
  const ready = canLoadCoastal() ? coastalTexture(T, 'regions/akina-broadleaf.webp')
    .then(map => { broadleaf.map = map; broadleaf.needsUpdate = true; })
    .catch(error => console.warn('Haruna broadleaf photos unavailable', error)) : Promise.resolve();
  return { root, update, ready: Promise.all([ready,ridge?.ready]), ridgeCount: ridge?.count ?? 0 };
}
