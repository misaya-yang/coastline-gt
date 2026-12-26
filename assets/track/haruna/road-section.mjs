// The paint line follows the apron on the five existing inside drains.
// Keeping the shoulder outside the line leaves a narrower visible carriageway.
const smooth = x => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};

export const harunaEdgeBase = 4.82;
export const harunaEdgeBend = 5.54;
export const harunaEdgeTransition = 13;

export function harunaEdgeOffset(track, station, side) {
  let weight = 0;
  for (const run of track.gutterRanges) {
    if (side !== run.side) continue;
    const begin = run.start - harunaEdgeTransition;
    const end = run.end + harunaEdgeTransition;
    const ramp = Math.min(station - begin, end - station) / harunaEdgeTransition;
    weight = Math.max(weight, smooth(ramp));
  }
  return side * (harunaEdgeBase + weight * (harunaEdgeBend - harunaEdgeBase));
}

export function paintHarunaSpeedLimit(T, track, target, station, side) {
  // Upright rounded numerals with the road-standard elongated footprint.
  // Driving in either direction, the numerals face the adjacent lane.
  const three = new T.Shape();
  three.moveTo(.04,.93); three.quadraticCurveTo(.26,1.,.60,.992);
  three.quadraticCurveTo(.98,.982,.98,.748);
  three.quadraticCurveTo(.98,.559,.69,.511);
  three.quadraticCurveTo(1.,.467,1.,.260);
  three.quadraticCurveTo(1.,.005,.58,.004);
  three.quadraticCurveTo(.26,.002,.03,.068);
  three.lineTo(.071,.222); three.quadraticCurveTo(.27,.165,.54,.166);
  three.quadraticCurveTo(.75,.168,.75,.29);
  three.quadraticCurveTo(.75,.416,.51,.416);
  three.lineTo(.27,.416); three.lineTo(.27,.57); three.lineTo(.51,.57);
  three.quadraticCurveTo(.74,.577,.74,.712); three.quadraticCurveTo(.74,.834,.54,.837);
  three.quadraticCurveTo(.28,.84,.084,.784); three.closePath();
  function rounded(s, x0, y0, x1, y1, r) {
    const v = r * .79;
    s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0);
    s.quadraticCurveTo(x1, y0, x1, y0 + v); s.lineTo(x1, y1 - v);
    s.quadraticCurveTo(x1, y1, x1 - r, y1); s.lineTo(x0 + r, y1);
    s.quadraticCurveTo(x0, y1, x0, y1 - v); s.lineTo(x0, y0 + v);
    s.quadraticCurveTo(x0, y0, x0 + r, y0); s.closePath();
  }
  const zero = new T.Shape();
  const hole = new T.Path();
  rounded(zero, .009, .01, .988, .991, .29);
  rounded(hole, .25, .174, .748, .829, .129);
  zero.holes.push(hole);
  const width = .59;
  for (const [i, shape] of [three, zero].entries()) {
    const mesh = new T.ShapeGeometry(shape, 10);
    const p = mesh.attributes.position;
    const offset = target.pos.length / 3;
    target.paintEdge ??= [];
    for (let j = 0; j < p.count; j++) {
      const s = station + side * (p.getY(j) - .5) * 1.88;
      const d = side * (2.57 + .69 * (.5 - i) - (p.getX(j) - .5) * width);
      const t = track.sample(s);
      target.pos.push(t.x + Math.cos(t.yaw) * d, track.surfaceY(s,d) + .012, t.z - Math.sin(t.yaw) * d);
      target.uv.push(d * 1.5, s * 1.5);
      target.col.push(.88,.88,.88);
      target.paintEdge.push(.048,.096);
    }
    for (const j of mesh.index.array) target.idx.push(offset + j);
    mesh.dispose();
  }
}

export function finishHarunaDrainage(material, track, size = 2.1) {
  const prior = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey;
  material.onBeforeCompile = function(shader, renderer) {
    prior.call(this, shader, renderer);
    shader.uniforms.harunaConcretePeriod = {value: track.length / Math.round(track.length / size)};
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>', '#include <common>\nvarying vec2 harunaConcrete;'
    ).replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nharunaConcrete=uv;'
    );
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 harunaConcrete;
      uniform float harunaConcretePeriod;
      float harunaHash(vec2 p) {
        vec3 v=fract(vec3(p.xyx)*.1031);
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float harunaNoise(vec2 p) {
        vec2 c=floor(p), f=smoothstep(0.,1.,fract(p));
        return mix(mix(harunaHash(c),harunaHash(c+vec2(1,0)),f.x),
                   mix(harunaHash(c+vec2(0,1)),harunaHash(c+1.),f.x),f.y);
      }
    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      // Individual precast bays and a silty bed. The open U-shaped cross section
      // is in the track mesh. These bands model the surface, not drainage depth.
      vec2 metre=harunaConcrete*vec2(${size.toFixed(1)},harunaConcretePeriod);
      float bank=abs(metre.x)-5.91;
      float across=abs(bank);
      float closeDetail=1.-smoothstep(.055,.21,max(fwidth(metre.x),fwidth(metre.y)));
      float roughBed=harunaNoise(metre*vec2(11.4,2.58));
      float pore=harunaNoise(metre*vec2(27.1,19.2));
      float nearbySoil=.67*harunaNoise(metre*vec2(7.1,.78)+vec2(1.,8.4))+
                       .33*harunaNoise(metre*vec2(15.4,3.91)+vec2(-2.,.5));
      float bed=1.-smoothstep(.077,.185,across+roughBed*.036);
      float jointStep=metre.y/1.82+harunaNoise(vec2(floor(abs(metre.x)),floor(metre.y/18.)))*.084;
      float bay=harunaHash(vec2(floor(jointStep),sign(metre.x)));
      float gap=abs(fract(jointStep+.5)-.5)*1.82;
      float mortar=closeDetail*(1.-smoothstep(.004,.021+min(.041,fwidth(gap)),gap));
      // The soil-side face collects darker bryophytes and runoff, leaving the
      // inner asphalt joint mineral and friable. Individual pits disappear
      // once the pixel footprint spans more than one aggregate grain.
      float bankGrowth=smoothstep(-.04,.19,bank+.083*(roughBed-.5));
      float bryophytes=smoothstep(.29,.65,nearbySoil*.69+.31*roughBed)*
                       (bed*.37 + .81*bankGrowth);
      float sediment=bed*smoothstep(.26,.75,.61*roughBed+.39*nearbySoil);
      float aggregate=(pore-.5)*closeDetail*(1.-.74*bryophytes);
      diffuseColor.rgb*=(mix(.80,1.08,bay)+.29*aggregate)*(1.-.46*mortar)*(1.-.39*bed);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.44,.62,.35),bryophytes);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.64,.55,.43),.47*sediment);
      roughnessFactor=clamp(roughnessFactor+.11*mortar+.08*bryophytes+.06*sediment-.07*bed,.58,.98);
    `);
  };
  material.customProgramCacheKey = function() {
    return priorKey.call(this) + '|haruna-precast-concrete';
  };
}

// The original five surveyed channels and the nine bends of Twin Ridges
// have different centre lines. Select the inside by actual travel direction.
export function harunaChannels(course,project,sample) {
  const classic = [
    [156,236,37,34,.108],[-160,171,42,36,.119],[136,105,34,33,.112],
    [-164,33,39,35,.127],[153,-35,36,37,.117]
  ];
  const locations = course.drainVertices?.map(i => {
    const [x,,z] = course.points[i];
    return [x,z];
  }) ?? classic;
  return locations.map(([x,z,before,after,depth],i) => {
    const apex = project(x,z).s;
    const delta = sample(apex+13).yaw-sample(apex-13).yaw;
    const turn = Math.atan2(Math.sin(delta),Math.cos(delta));
    const side = turn > 0 ? 1 : -1;
    // Cover the arc and the lead-in on the longer bends of the new road.
    const span = Math.min(54,Math.max(36,Math.round(1.08*26/Math.abs(turn))));
    return Object.freeze({
      id:'U'+(i+1),apex,start:apex-(before??span),end:apex+(after??span),
      side,center:side*5.91,width:.54,maxDepth:depth??.108
    });
  });
}

// The indicated grade is the elevation change per horizontal metre along
// the *curved* road ahead, not the chord, or a label chosen for effect.
export function approachGrades(track,stations) {
  return stations.map((s,i) => {
    const p=track.sample(s);
    let last=p,horizontal=0;
    for(let n=1;n<=50;n++){
      const next=track.sample(s+2*n);
      horizontal+=Math.hypot(next.x-last.x,next.z-last.z);
      last=next;
    }
    return {s,grade:Math.round(100*(last.y-p.y)/horizontal),kind:'slope'+i};
  });
}

export function paintGradePlate(g,grade) {
  const climb=grade>0;
  g.fillStyle='#393b32';g.fillRect(0,0,256,128);
  g.fillStyle='#edac33';g.fillRect(4,4,248,120);
  g.fillStyle='#292d2d';
  g.beginPath();
  g.moveTo(14,97);g.lineTo(14,climb?90:41);
  g.lineTo(111,climb?41:90);g.lineTo(111,97);
  g.closePath();g.fill();
  g.textAlign='center';g.textBaseline='middle';
  g.font='800 47px sans-serif';g.fillText(Math.abs(grade)+'%',179,49,116);
  g.font='700 23px sans-serif';g.fillText(climb?'上り勾配':'下り勾配',179,90,116);
}
