// Original shotcrete lattices and hillside drainage. Reference photographs
// and measured construction sections are recorded in haruna-slope-frame-CREDITS.md.
const gridAreas = [
  // Reinforce only the crumbling bands that flank the open drainage.
  {start:1939.2, end:1955.5, side:1, toe:[20.3,19.2], rows:6, drains:[.16,.76]},
  {start:1956.7, end:1964.4, side:1, toe:[19.7,20.3], rows:4, drains:[.26]},
  {start:2046.2, end:2068.8, side:1, toe:[19.4,21.5], rows:6, drains:[.17,.81]},
  {start:3208, end:3223.6, side:-1, toe:[20.5,21.1], rows:4, drains:[.34]},
  {start:3227.8, end:3247.2, side:-1, toe:[21.7,20.7], rows:4, drains:[.71]},
  {start:3254.8, end:3272.3, side:-1, toe:[19.7,19.1], rows:3, drains:[.71]},
  {start:3277.2, end:3297.5, side:-1, toe:[20.2,19.2], rows:3, drains:[.28]},
  {start:1150.8, end:1164.7, side:-1, toe:[20.3,20.8], rows:5, drains:[.18,.76]},
  // Separate cuts flank the upper andesite exposure; leave the rock tongue open.
  {start:3369.6, end:3376.8, side:1, toe:[17.2,16.9], rows:3, drains:[.51]},
  {start:3393.2, end:3405.8, side:1, toe:[17.3,16.9], rows:4, drains:[.46]},
];

function seedNoise(x, y) {
  const value = Math.sin(x * 23.1407 + y * 41.1971) * 15381.104;
  return value - Math.floor(value);
}

function patchNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (1 - v) * ((1 - u) * seedNoise(ix, iy) + u * seedNoise(ix + 1, iy))
       + v * ((1 - u) * seedNoise(ix, iy + 1) + u * seedNoise(ix + 1, iy + 1));
}

export function harunaFramePlan(track, surface, datum) {
  const rails = [], anchors = [], banks = [], drains = [];
  const clear = (x, z) => datum.near(x, z).d >= track.width + 6.4;
  for (const {start,end,side,toe,rows,drains:outlets} of gridAreas) {
    const depthAt = s => {
      const f = (s - start) / (end - start);
      return toe[0] * (1-f) + toe[1] * f + .18 * Math.sin(s * .37);
    };
    const onBank = (s, d) => {
      const p = track.sample(s);
      const x = p.x + Math.cos(p.yaw) * d * side, z = p.z - Math.sin(p.yaw) * d * side;
      return [x, surface(x,z), z];
    };

    // Station spacing expands on the outside of the switchback. Resample by
    // arc length on the finished ground to keep the openings near two metres.
    const samples = [{s:start, length:0}];
    const count = Math.ceil((end-start) / .42);
    let previous = onBank(start, depthAt(start)), length = 0;
    for (let i = 1; i <= count; i++) {
      const s = start + (end-start) * i / count, p = onBank(s,depthAt(s));
      length += Math.hypot(p[0]-previous[0], p[1]-previous[1], p[2]-previous[2]);
      previous = p;
      samples.push({s,length});
    }
    const columns = Math.ceil(length / 2.15);
    let cursor = 1;
    const stations = Array.from({length:columns+1}, (_,i) => {
      const target = length * i / columns;
      while (samples[cursor].length < target && cursor < count) cursor++;
      const a = samples[cursor-1], b = samples[cursor];
      return a.s + (b.s-a.s) * (target-a.length) / (b.length-a.length);
    });

    const nodes = stations.map(s => {
      let d = depthAt(s), last = onBank(s,d);
      const stack = [last];
      for (let j = 1; j < rows; j++) {
        let climb = 0;
        while (climb < 1.98) {
          d += .095;
          const next = onBank(s,d);
          climb += Math.hypot(.095,next[1]-last[1]);
          last = next;
        }
        stack.push(last);
      }
      return stack;
    });
    const active = Array.from({length:columns}, (_,i) => Array.from({length:rows-1},(_,j) => {
      const endBay = i < columns * .13 || i >= columns * .85;
      if (endBay && rows > 3 && j === rows-2) return false;
      const a = nodes[i][j], b = nodes[i+1][j], c = nodes[i][j+1], d = nodes[i+1][j+1];
      return (c[1]-a[1]+d[1]-b[1]) > 1.05 && [a,b,c,d].every(([x,,z]) => clear(x,z));
    }));
    const canUse = (i,j) => !!active[i]?.[j];

    const cells = [];
    for (let i = 0; i <= columns; i++) for (let j = 0; j < rows; j++) {
      const a = nodes[i][j];
      const upper = canUse(i,j), lower = canUse(i,j-1);
      const left = canUse(i-1,j), right = canUse(i,j);
      if (upper) cells.push([a,nodes[i+1][j],nodes[i][j+1],nodes[i+1][j+1]]);
      if (upper || lower) rails.push({a,b:nodes[i+1][j],width:j===0 ? .36 : .29});
      if (left || right) rails.push({a,b:nodes[i][j+1],width:.30});
      if (upper && lower && left && canUse(i-1,j-1) && (i+j*2)%3!==0) anchors.push(a);
      if (!upper && lower && canUse(i-1,j-1) && i%4===2) anchors.push(a);
    }
    banks.push(cells);

    // Each central chute feeds a shallow open channel that follows the
    // bank at 15.35 m from the alignment. Only the outlet tapers away.
    if(start>1900&&end<2100){
      for(let i=0;i<columns;i++){
        const a=onBank(stations[i],15.35),b=onBank(stations[i+1],15.35);
        if(clear(a[0],a[2])&&clear(b[0],b[2]))drains.push({a,b,width:.54,drain:true,through:i!==columns-1});
      }
    }
    for (const fraction of outlets) {
      const column = Math.round(fraction*columns);
      const s = stations[column], d = depthAt(s);
      const central=start>1900&&end<2100;
      const drainToe=central?15.35:d-3.7;
      const a = onBank(s,d+.05), b = onBank(s,drainToe);
      if ((canUse(column,0)||canUse(column-1,0)) && a[1]-b[1] > .69 && clear(b[0],b[2])) {
        drains.push({a,b,width:.46,drain:true,through:central});
      }
    }
  }
  return {rails,anchors,banks,drains};
}

function channelGeometry(T, parts, surface) {
  const position = [], color = [], indices = [], uv = [];
  const concrete = new T.Color(0x898b89), damp = new T.Color(0x485244), tint = new T.Color();
  for (const [id,{a,b,width,drain,through}] of parts.entries()) {
    const dx = b[0]-a[0], dz = b[2]-a[2], length = Math.hypot(dx,dz);
    if (length < .10) continue;
    const vx = -dz/length, vz = dx/length, count = Math.ceil(length/.23);
    const start = position.length/3;
    const profile = drain
      ? [[-1,-.09],[-.88,.12],[-.59,.14],[-.36,.034],[.35,.034],[.58,.14],[.88,.12],[1,-.09]]
      : [[-1,-.176],[-.984,.117],[-.924,.206],[-.84,.228],[.84,.220],[.927,.204],[.98,.125],[1,-.176]];
    const stride = profile.length;
    for (let i = 0; i <= count; i++) {
      const t = i/count, x0 = a[0]+dx*t, z0 = a[2]+dz*t;
      const rise = surface(x0+vx*.21,z0+vz*.21)-surface(x0-vx*.21,z0-vz*.21);
      let half = width*.5 / Math.hypot(1,rise/.42);
      // The two sides can cross a triangle seam. Resolve the section on
      // its actual footprint, not on the wider survey stencil.
      for(let pass=0;pass<2;pass++){
        const h=surface(x0+vx*half,z0+vz*half)-surface(x0-vx*half,z0-vz*half);
        half*=width/Math.hypot(2*half,h);
      }
      for (const [k,height] of profile) {
        const chips = patchNoise(x0*7.1+k,z0*8.3);
        const offset = half * (k+(chips-.5)*.12) * (1+.07*Math.sin(3.1*x0+id*.83));
        const x = x0+vx*offset, z = z0+vz*offset, y = surface(x,z);
        const chute = drain&&!through ? Math.min(1,(1-t)*8) : 1;
        position.push(x,y+height*chute+(chips-.5)*.026,z);
        uv.push((x+.28*z)/2.2,(z*.31+y)/2.2);
        const colony = patchNoise(x*.68-z*.24,y*.59+z*.32);
        const growth = Math.max(0,(colony-.43)*1.18) + (drain ? .07 : 0);
        const side = height < .17 ? .56 : .87;
        tint.copy(concrete).lerp(damp,growth).multiplyScalar(side*(.82+.28*chips));
        color.push(tint.r,tint.g,tint.b);
      }
    }
    for (let i = 0; i < count; i++) for (let f = 0; f < stride-1; f++) {
      const j = start+stride*i+f;
      indices.push(j,j+1,j+stride,j+1,j+stride+1,j+stride);
    }
    for (let f = 1; f < stride-1; f++) {
      const end = start+stride*count;
      indices.push(start,start+f,start+f+1,end,end+f+1,end+f);
    }
  }
  return coloredGeometry(T,position,color,uv,indices);
}

function coloredGeometry(T,position,color,uv,indices) {
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function shotcreteGrain(T) {
  const size = 64, bumps = new Uint8Array(size*size*4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sand = seedNoise(x,y), grit = seedNoise(Math.floor(x/2),Math.floor(y/2));
    const pit = sand < .038 ? 48 : 0;
    const i = (y*size+x)*4, value = 108+60*sand+54*grit-pit;
    bumps.set([value,value,value,255],i);
  }
  const texture = new T.DataTexture(bumps,size,size,T.RGBAFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function buildHarunaSlopeFrame(T,parent,{track,groundY,datum,weather}) {
  const surface = groundY.rendered || groundY, plan = harunaFramePlan(track,surface,datum);
  const concrete = new T.MeshStandardMaterial({
    color:weather==='rain'?0x727677:0x939697, vertexColors:true, side:T.DoubleSide, roughness:.97,
    envMapIntensity:.085, bumpMap:shotcreteGrain(T), bumpScale:.018,
  });
  // The terrain loader attaches the shoulder scan. Borrow a little of its
  // aggregate contrast without coloring the concrete like the planting soil.
  concrete.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec3 aggregate = texture2D(map,vMapUv).rgb;
  diffuseColor.rgb *= .90 + .18 * dot(aggregate,vec3(.299,.587,.114));
#endif`);
  };
  const frame = new T.Mesh(channelGeometry(T,plan.rails,surface),concrete);
  frame.name = 'Haruna east descent / terrain-seated concrete slope frames';
  frame.receiveShadow = true;
  parent.add(frame);

  const drainage = new T.Mesh(channelGeometry(T,plan.drains,surface),concrete);
  drainage.name = 'Haruna / ground-seated concrete toe drains';
  drainage.receiveShadow = true;
  frame.add(drainage);

  const soil = makeBankInfill(T,plan.banks,surface);
  const infill = new T.Mesh(soil,new T.MeshStandardMaterial({
    vertexColors:true, side:T.DoubleSide, roughness:1, envMapIntensity:.10,
  }));
  infill.name = 'Haruna / weathered soil and moss in frame openings';
  infill.receiveShadow = true;
  frame.add(infill);

  const plateShape = new T.LatheGeometry([
    new T.Vector2(0,-.061),new T.Vector2(.119,-.061),new T.Vector2(.124,-.04),
    new T.Vector2(.117,.009),new T.Vector2(.049,.009),new T.Vector2(.046,.041),
    new T.Vector2(.039,.064),new T.Vector2(0,.064),
  ],6);
  const plates = new T.InstancedMesh(plateShape,new T.MeshStandardMaterial({
    color:0x7d827b,metalness:.54,roughness:.83,envMapIntensity:.22,
  }),plan.anchors.length);
  const o = new T.Object3D(), up = new T.Vector3(0,1,0), n = new T.Vector3(), tint = new T.Color();
  for (const [i,[x,y,z]] of plan.anchors.entries()) {
    n.set(surface(x-.4,z)-surface(x+.4,z),.8,surface(x,z-.4)-surface(x,z+.4)).normalize();
    o.quaternion.setFromUnitVectors(up,n);
    o.position.set(x,y+.216,z).addScaledVector(n,.013);
    o.updateMatrix();
    plates.setMatrixAt(i,o.matrix);
    plates.setColorAt(i,tint.setHex(seedNoise(x,z)>.72 ? 0x847867 : 0x9e9f8d));
  }
  plates.computeBoundingSphere();
  plates.name = 'Haruna east descent / galvanized anchor plates';
  parent.add(plates);
  return {frame,plates};
}

function makeBankInfill(T,banks,surface) {
  const position = [], uv = [], color = [], indices = [];
  const leafMold = new T.Color(0x716754), moss = new T.Color(0x565f40), shade = new T.Color();
  const sides = 7;
  for (const cells of banks) for (const [a,b,c,d] of cells) {
    const kind = seedNoise(a[0],a[2]);
    const count = Math.floor(kind*3.25);
    for (let i = 0; i < count; i++) {
      const f = .22 + .55 * seedNoise(a[0]+i*4.7,a[2]);
      const h = .21 + .56 * seedNoise(a[0],a[2]-i*3.3);
      const radius = .10 + .13 * seedNoise(b[0],c[2]+i*4.12);
      const lift = .043 + .045 * seedNoise(d[0]-i,d[2]);
      const base = position.length / 3;
      function vertex(u,v,rise) {
        const mix = k => (1-v)*((1-u)*a[k]+u*b[k]) + v*((1-u)*c[k]+u*d[k]);
        const x = mix(0), z = mix(2), y = surface(x,z);
        position.push(x,y+rise,z);
        uv.push((x+.28*z)/2.2,(z*.31+y)/2.2);
        const variation = seedNoise(4.3*x,5.1*z);
        shade.copy(leafMold).lerp(moss,kind*.77).multiplyScalar(.82+.33*variation);
        color.push(shade.r,shade.g,shade.b);
      }
      vertex(f,h,lift);
      for (const [j,[scale,rise]] of [[.41,.78*lift],[.74,.44*lift],[1,-.036]].entries()) {
        for (let k = 0; k < sides; k++) {
          const angle = k*2*Math.PI/sides + kind*.71;
          const spread = scale*radius*(.71+.29*seedNoise(a[0]+k,d[2]+i));
          vertex(f+Math.cos(angle)*spread,h+Math.sin(angle)*spread*.75,rise);
          const q = base+1+j*sides, next = (k+1)%sides;
          if (j===0) indices.push(base,q+k,q+next);
          else indices.push(q+k-sides,q+k,q+next-sides,q+k,q+next,q+next-sides);
        }
      }
    }
  }
  return coloredGeometry(T,position,color,uv,indices);
}
