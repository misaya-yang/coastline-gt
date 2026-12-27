import {canLoadCoastal, coastalTexture, decodeCoastalGeometry} from './coastal-scans.mjs';
import {seeded95} from './natural-cuts.mjs';
import {alpinePastureRunoff} from './alpine-snowmelt.mjs';
import {installAlpineRoadFoot} from './alpine-toe.mjs';
import {installAlpineValleyStand} from './alpine-valley-stand.mjs';
import {installAlpineReach} from './alpine-reach.mjs';
import {installAlpineCirques,shadeAlpineFirn} from './alpine-cirques/loader.mjs';

const TAU = Math.PI * 2;
const mix = (a,b,t) => a + (b - a) * t;

// Each entry is a source gully and its downhill fan. Distance is measured from
// the road to the head of the gully. Most clasts are hand-sized at the toe.
const fans = [
  [45, -1, 56, 31], [89, 1, 68, 44], [122, -1, 62, 39], [170, 1, 68, 33],
  [341, 1, 67, 52], [505, -1, 54, 38], [689, 1, 46, 26], [863, -1, 63, 33],
  [1008, -1, 78, 43], [1058, -1, 91, 38], [1131, 1, 61, 49], [1237, 1, 61, 33],
  [1340, -1, 75, 34], [1498, 1, 65, 44], [1720, -1, 61, 34], [1824, 1, 68, 41],
  [1940, -1, 49, 35], [2132, 1, 51, 51], [2290, -1, 72, 40],
];
const highTraverseFans=[
  [1049,1,59,39],[1147,-1,64,46],[1501,-1,57,38],[1605,1,54,32],
  [1956,-1,61,44],[2053,1,48,36],[2364,-1,74,52],[2468,1,66,46],[2861,1,66,37],
  [3349,1,56,36],[3532,1,61,34],[3798,1,47,43],[4210,-1,49,31],
  [4440,-1,68,55],[4519,-1,54,45],[4565,1,54,36],[4630,1,62,41],[4722,1,71,52],
  [4905,1,63,43],[5185,-1,66,49],[5253,1,61,48],[5543,-1,64,45],[5654,1,59,37],
  [5989,-1,78,54],[6120,1,51,44],[6484,-1,63,47],[6543,1,77,43],[7202,-1,57,55],
  [7481,1,51,57],[7650,-1,44,43],[7976,1,49,36],[8315,1,49,42],
];
const cushionColonies=[
  // Center station, slope side, axial span, setback, damp soil.
  [1039,1,52,20,false],[1118,-1,39,23,false],[1498,1,49,25,false],[1934,1,33,17,false],
  [2088,1,50,23,false],[2415,1,62,21,false],[2874,1,54,27,false],[3332,1,62,22,false],
  [3792,1,62,21,true],[4186,-1,61,19,true],[5168,-1,64,19,false],[5242,1,55,17,false],
  [5648,1,63,21,false],[6099,1,48,23,false],[6485,-1,69,19,false],[6549,1,55,21,false],
  [7021,1,49,22,true],[7457,1,67,18,true],[7511,-1,61,20,true],[7750,1,64,22,true],
  [7991,1,35,31,true],[8279,1,71,20,true],
];

// The mapped slope heads are followed downhill to talus toes. In the open
// valleys the existing moraine drops off more gently into grass and colluvium.
const slopeFans = [
  [-274,51,-249,25,17], [-165,343,-141,304,16], [-134,385,-111,362,21],
  [-264,291,-241,263,18], [-196,286,-201,266,17], [-63,323,-94,317,24],
  [28,201,55,178,19], [60,178,94,169,24],
  [219,-52,222,-91,20], [122,-457,84,-413,22], [-235,-393,-200,-338,28],
];

function stoneGeometry(T, variant) {
  const random = seeded95(1901 + variant * 271);
  const sides = 7, rings = [], radius = [...Array(sides)].map(() => .52 + .26 * random());
  const skew = [...Array(sides)].map(() => .32 * random() - .16);
  for (const [level, width, cx, cz] of [
    [-.56, .56, .09, -.06], [-.31, 1, 0, 0], [.21, .94, -.04, .04], [.45, .49, -.07, .13],
  ]) {
    rings.push(radius.map((r,i) => {
      const a = TAU * i / sides + skew[i] + level * .13;
      const x = cx + width * r * Math.cos(a), z = cz + width * r * Math.sin(a);
      const y = level + .17 * x - .12 * z + .14 * (random() - .5);
      return [x,y,z];
    }));
  }
  const positions = [], uv = [], colors = [];
  const triangle = (a,b,c) => {
    const age = .75 + .21 * random();
    const lateral = Math.abs(b[1] - a[1]) + Math.abs(c[1] - a[1]) > .28;
    for (const [x,y,z] of [a,b,c]) {
      positions.push(x,y,z);
      uv.push(.32 * x + .27 * z + variant * .14, lateral ? .65 * y - .11 * z : .61 * z + .14 * x);
      const c = age * (.89 + .20 * (y + .48));
      colors.push(c,c*.994,c*.968);
    }
  };
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      triangle(rings[j][i], rings[j + 1][i], rings[j][next]);
      triangle(rings[j][next], rings[j + 1][i], rings[j + 1][next]);
    }
  }
  const top = rings[rings.length - 1];
  for (let i = 0; i < sides; i++) triangle(top[(i + 1) % sides], top[i], [-.065,.49,.108]);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.userData.footing=rings[0];
  return geometry;
}

export function seatAlpineClast(T,ground,footing,x,z,size,angle,dx,dz){
  const up=new T.Vector3(0,1,0),normal=new T.Vector3(-dx,1,-dz).normalize();
  const orientation=new T.Quaternion().setFromUnitVectors(up,normal)
    .multiply(new T.Quaternion().setFromAxisAngle(up,angle));
  const probe=new T.Vector3();
  const embed=Math.min(.21,.08+.066*size[1]);
  let foot=ground(x,z)-.07*size[1];
  for(const [a,b,c] of footing){
    probe.set(a*size[0],b*size[1],c*size[2]).applyQuaternion(orientation);
    foot=Math.min(foot,ground(x+probe.x,z+probe.z)-probe.y-embed);
  }
  const rotation=new T.Euler().setFromQuaternion(orientation,'YXZ').toArray();
  return {p:[x,foot,z],size,rotation};
}

function cushionGeometry(T,low) {
  const random=seeded95(135417),positions=[],colors=[];
  function fold(a,b,c,shade){
    positions.push(...a,...b,...c);
    for(let i=0;i<3;i++)colors.push(shade,shade*1.03,shade*.925);
  }
  for(let i=0;i<(low?10:24);i++){
    const a=random()*TAU,x=Math.cos(a),z=Math.sin(a),r=.1+.78*random();
    const h=.25+.64*(1-r)*random()**.42;
    const mid=[x*(r*.64+.21),h*.88,z*(r*.64+.21)];
    const tip=[x*(r*.80+.27),h,z*(r*.80+.27)];
    const root=[x*r*.36,.018,z*r*.36];
    const width=.045+.112*random();
    const left=[mid[0]-z*width,mid[1]-.023,mid[2]+x*width];
    const right=[mid[0]+z*width,mid[1]-.033,mid[2]-x*width];
    const light=.71+.22*random();
    fold(root,left,mid,light*.71);fold(root,mid,right,light*.82);
    fold(left,tip,mid,light);fold(mid,tip,right,light*.84);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

// Downhill runout corridors along the saddle, the east moraine and the
// retreating snowfield. Their sparse larger blocks lead into smaller debris.
const cirqueRunouts=[
  [1500,-1,45,19,15],[1580,-1,61,24,24],[1695,1,62,21,21],[1743,1,75,27,24],
  [1815,-1,59,21,33],[1851,-1,66,28,24],[1884,1,65,24,27],[1956,1,57,25,17],
  [2637,-1,68,29,27],[2743,1,73,22,34],[2890,-1,70,26,35],[2994,1,59,21,18],
  [5345,-1,77,23,34],[5541,1,67,25,25],[5676,1,73,31,27],[5806,-1,68,23,34],
  [6033,-1,85,27,36],[6177,1,69,25,37],[6564,1,74,23,25],
  [6793,-1,88,32,29],[6876,1,70,26,23],[6997,1,75,26,25],[7111,-1,76,30,31],
  [4513,1,39,19,25],[4621,1,65,20,24],[4687,1,61,19,27],[4770,1,57,18,28],
  [4905,-1,79,23,36],[4980,-1,62,24,22],[5072,-1,70,26,29],[5216,-1,63,22,21],
  [5305,1,65,19,31],[5375,-1,65,22,28],[5450,-1,69,23,37],[5531,-1,73,29,26],
  [2864,1,67,17,26],[2957,1,64,18,32],[3074,1,69,16,31],[3226,1,67,18,20],
  [3320,1,72,20,31],[3412,1,69,18,35],[3503,1,73,20,25],[3577,1,64,17,36],
  [3674,1,65,20,31],[3768,1,66,18,31],[3893,1,61,16,31],[4008,1,63,18,34],
  [4091,-1,67,22,30],[4226,-1,71,21,34],[4335,-1,69,19,29],[4415,-1,55,16,18],
  [5752,-1,70,19,30],[5827,-1,68,24,36],[5891,-1,68,24,33],[5959,-1,74,27,29],
  [6031,-1,65,18,30],[6097,1,66,18,27],[6175,1,75,18,25],[6253,1,64,19,31],
  [6416,1,66,29,28],[6524,-1,62,21,23],[6584,-1,71,20,35],[6653,-1,70,22,29],[6712,-1,65,23,25],
  // The upper stream undercuts the banks on the *inside* of these bends.
  // The 4 m terrain used to bury the entire fan under its raised deposit.
  [963,-1,47,14,37],[1022,-1,43,15,26],[1073,-1,43,12,22],[1108,-1,48,14,35],
  [1135,-1,43,13,24],[1154,-1,31,14,24],[1198,-1,46,13,31],[1250,-1,31,15,26],
  [1646,1,51,16,30],[1681,-1,47,15,35],[1727,-1,34,13,26],[1754,-1,39,14,28],
  [1797,-1,55,13,35],[1849,-1,47,14,27],[1922,-1,43,13,38],
  [7351,-1,72,17,29],[7432,-1,69,17,33],[7510,-1,64,18,47],[7541,-1,59,17,31],
  [7586,-1,59,16,28],[7609,1,43,14,27],[7638,-1,64,15,38],[7669,1,46,12,35],[7697,-1,34,16,33],
];

const refugePockets=[
  [4507,1,25,24],[4541,-1,29,30],[4635,-1,29,24],[4692,1,33,33],[4763,-1,32,44],
  [4894,1,31,23],[4963,1,24,27],[5014,-1,34,30],[5054,1,24,27],[5226,1,25,36],
  [5320,-1,28,22],[5378,1,26,42],[5412,-1,23,26],[5486,1,43,37],
  [2834,1,26,23],[2904,1,32,28],[2967,1,26,31],[3060,1,40,24],[3129,1,33,28],
  [3212,1,32,25],[3293,1,29,33],[3362,1,29,28],[3430,1,36,30],[3490,1,31,27],
  [3559,1,37,24],[3628,1,35,29],[3716,1,38,26],[3795,1,35,30],[3863,1,32,32],
  [3954,1,29,28],[4023,1,33,23],[4117,-1,34,25],[4198,-1,40,35],[4277,-1,39,27],[4362,-1,37,29],
  [6036,1,34,29],[6124,1,37,31],[6212,1,40,30],[6275,1,39,23],[6326,1,30,27],
  [6394,1,36,23],[6462,-1,33,28],[6519,-1,32,36],[6581,-1,34,29],[6647,-1,32,31],[6731,-1,35,27],
  [1024,-1,35,16],[1083,-1,39,19],[1127,-1,31,16],[1166,-1,35,21],[1209,-1,29,23],
  [7463,-1,42,25],[7534,-1,39,19],[7589,-1,44,18],[7631,-1,44,21],[7666,1,31,22],
];

function mountBatches(T, parent, geometry, material, plants, name, range, shadowRange=0) {
  const bins = new Map(), obj = new T.Object3D(), color = new T.Color(), meshes = [];
  for (const item of plants) {
    const key = Math.floor(item.p[0] / 86) + ':' + Math.floor(item.p[2] / 86);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(item);
  }
  for (const bin of bins.values()) {
    const mesh = new T.InstancedMesh(geometry, material, bin.length);
    for (let i = 0; i < bin.length; i++) {
      const {p, size, rotation, tint, luma} = bin[i];
      obj.position.fromArray(p);
      obj.scale.fromArray(size);
      obj.rotation.fromArray(rotation);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, color.setHex(tint).multiplyScalar(luma));
    }
    mesh.name = name;
    mesh.receiveShadow = true;
    if(geometry.userData.footing)mesh.userData.contactClasts=bin.map(item=>!!item.reseated);
    mesh.computeBoundingSphere();
    parent.add(mesh);
    meshes.push(mesh);
  }
  return camera => {
    for (const mesh of meshes) {
      const {center, radius} = mesh.boundingSphere;
      const distance = Math.hypot(camera.position.x - center.x, camera.position.z - center.z);
      mesh.visible = distance < range + radius;
      if(shadowRange)mesh.castShadow=distance<shadowRange+radius;
    }
  };
}

export function installAlpineTalus(T, parent, {track, groundY, datum, low, landmarks, rockPhotos}) {
  const ground = groundY.rendered || groundY;
  const group = new T.Group();
  group.name = 'Galibier / schist fans and fescue islands';
  parent.add(group);
  const random = seeded95(69103), tiers = low ? 3 : 5;
  const stones = Array.from({length: tiers}, () => []);
  const stoneShapes=Array.from({length:tiers},(_,i)=>stoneGeometry(T,i));
  const sod = [[],[]],cushions=[];
  const buildings = Object.values(landmarks);
  const stoneColors = [0xb7b7ae, 0x9da09b, 0xb3aa97, 0x8c9089, 0xaaa59c];
  const erodedColors = [0xa1a59e, 0x777d7c, 0xb0a58d, 0x8d9594, 0xc1b5a3];
  const exposedSchist=[0xa5a195,0xbfb7a5,0xb2aa9a,0x949e9c,0xc6bdab];
  const grassColors = [0xb0aa6c, 0x7c8659, 0xa3aa78, 0x899265, 0xb5ab80];
  const wetColors = [0x878f63, 0x768454, 0x889765, 0x969b69, 0x798c64];
  const updaters = [], wind = {value:0};
  let lastCamera;

  function allowed(x, z, radius, setback=4.9) {
    if (datum.near(x, z).d < track.width + setback + radius) return false;
    return buildings.every(o => Math.hypot(x - o.x, z - o.z) > (o.radius || 5) + radius);
  }
  function at(station, offset) {
    const p = track.sample(station);
    return [p.x + Math.cos(p.yaw) * offset, p.z - Math.sin(p.yaw) * offset];
  }
  function rock(x, z, scale, shape, angle, newFace=false, shoulder=false) {
    if (!allowed(x,z,.71 * scale,shoulder?3.5:4.9)) return;
    const foot = ground(x,z), s = .48 * scale;
    const dx = (ground(x + s,z) - ground(x - s,z)) / (2 * s);
    const dz = (ground(x,z + s) - ground(x,z - s)) / (2 * s);
    const grade = Math.hypot(dx,dz);
    if (grade > 1.65) return;
    const size=[scale*mix(.74,1.35,random()),scale*mix(.52,.95,random()),scale*mix(.64,1.3,random())];
    const tintSlot=Math.floor(random()*stoneColors.length);
    const luma=newFace?mix(.79,1.41,random()):mix(.65,1.1,random());
    const reseated=extend&&((x>280&&x<395&&z>219&&z<292)||
      (x>631&&x<725&&z>68&&z<128)||(x>679&&x<770&&z>-526&&z<-394));
    if(reseated){
      size[1]*=.84;
      const pose=seatAlpineClast(T,ground,stoneShapes[shape].userData.footing,x,z,size,angle,dx,dz);
      stones[shape].push({...pose,reseated,tint:exposedSchist[tintSlot],luma:mix(.83,1.16,luma/1.41)});
    }else{
      const palette=newFace?erodedColors:stoneColors;
      stones[shape].push({p:[x,foot-scale*(.034+grade*.08),z],size,
        rotation:[Math.min(.41,Math.max(-.41,dz*.36)),angle,Math.min(.41,Math.max(-.41,-dx*.36)),'YXZ'],
        tint:palette[tintSlot],luma});
    }
  }
  function mountCirqueDebris(field){
    const surface=field.surface,random=seeded95(21097);
    const debris=Array.from({length:3},()=>[]);
    for(const [axis,side,head,toe,width] of cirqueRunouts){
      const plucked=axis<1350||(axis>1600&&axis<1950&&side<0)||axis>7300;
      const heading=track.sample(axis).yaw+side*.51;
      for(let i=0;i<(plucked?68:42);i++){
        const travel=random()**(plucked?.69:1.22),span=width*(.27+travel*.73);
        const u=axis+(random()+random()-1)*span+(travel-.48)*width*.37;
        const [x,z]=at(u,side*(head+(toe-head)*travel+5*(random()-.5)));
        // A few large detached ribs break the face. Angular fragments
        // taper below them and disappear into the fine stream deposits.
        const scale=.12+random()**2.2*(plucked?2.87-1.69*travel:3.15-1.54*travel);
        const sx=scale*(.85+.41*random()),sy=scale*(.39+.34*random()),sz=scale*(.65+.47*random());
        const angle=heading+(random()-.5)*1.56,luma=.80+random()*.35;
        if(low&&scale<1.05||!allowed(x,z,scale*.92,7.5))continue;
        const dx=surface(x+.65,z)-surface(x-.65,z),dz=surface(x,z+.65)-surface(x,z-.65);
        if(Math.hypot(dx,dz)>(plucked?.85:1.67))continue;
        const shape=i%debris.length;
        debris[shape].push({...seatAlpineClast(T,surface,stoneShapes[shape].userData.footing,
          x,z,[sx,sy,sz],angle,dx/1.3,dz/1.3),reseated:true,tint:exposedSchist[(axis+i)%5],luma:plucked?luma*1.37:luma});
      }
    }
    // Rubble is shed at a change of grade, not in a line parallel to
    // the rail. Find the slope break at each chute below the larch bench,
    // then spread fine chips towards the foot and larger blocks near it.
    const scatter=seeded95(71648);
    for(let s=6117;s<6450;s+=13+scatter()*20){
      let toe=0,best=.17;
      for(let d=18;d<=31;d+=1.5){
        const up=surface(...at(s,d+5)),base=surface(...at(s,d)),out=surface(...at(s,d-5));
        const turn=(up-base)*.2-Math.abs(base-out)*.13;
        if(turn>best&&up>base+1.25){toe=d;best=turn;}
      }
      if(!toe)continue;
      const direction=track.sample(s).yaw,spread=6.3+5.4*scatter();
      for(let n=0;n<48;n++){
        const run=scatter()**1.5;
        const d=toe+(14-toe)*run+4*(scatter()-.47);
        const [x,z]=at(s+spread*(scatter()+scatter()-1)+run*3.4,d);
        const r=.16+(.61+Math.min(.46,best*.30))*(1-run*.65)*scatter()**2.53;
        const size=[r*(.70+.58*scatter()),r*(.37+.35*scatter()),r*(.73+.62*scatter())];
        const angle=direction+(scatter()-.5)*2.4,luma=.78+scatter()*.31;
        if(low&&r<.61||!allowed(x,z,.97*r,4.2))continue;
        const dx=surface(x+.5,z)-surface(x-.5,z),dz=surface(x,z+.5)-surface(x,z-.5);
        if(Math.hypot(dx,dz)>.98)continue;
        const shape=n%debris.length;
        const pose=seatAlpineClast(T,surface,stoneShapes[shape].userData.footing,x,z,size,angle,dx,dz);
        debris[shape].push({...pose,reseated:true,tint:exposedSchist[n%5],luma});
      }
    }
    const first=group.children.length;
    for(const [i,items] of debris.entries())updaters.push(mountBatches(T,group,stoneShapes[i],schist,
      items,'Moraine runout / graded and embedded debris',low?74:174,low?0:36));
    shadeAlpineFirn(T,field.geometries,group.children.slice(first));
  }
  function mountRefugeScrub(surface){
    const colony=seeded95(674191),sites=[];
    const palette=[0x66714b,0x525f42,0x5c6f53,0x819066,0x74704f];
    for(const [station,side,span,setback] of refugePockets){
      for(let pocket=0;pocket<(low?2:4);pocket++){
        const axis=station+span*(colony()+colony()-1),radius=setback+6*(colony()+colony()-1);
        for(let i=0;i<(low?5:11);i++){
          const [x,z]=at(axis+(colony()+colony()-1)*9,side*(radius+(colony()+colony()-1)*6));
          const size=.3+colony()**1.81*.80;
          if(!allowed(x,z,size,7.1))continue;
          const y=surface(x,z),dx=surface(x+.6,z)-surface(x-.6,z),dz=surface(x,z+.6)-surface(x,z-.6);
          if(y>127||Math.hypot(dx,dz)>.78)continue;
          sites.push({p:[x,y-.035,z],size:[size*1.21,size*.63,size],rotation:[dz*.28,TAU*colony(),-dx*.28],
            tint:palette[Math.floor(colony()*palette.length)],luma:.82+.23*colony()});
        }
      }
    }
    const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94,forceSinglePass:true,
      envMapIntensity:.45});
    updaters.push(mountBatches(T,group,cushionGeometry(T,low),material,sites,'Refuge / sheltered juniper and dry sedges',low?72:124));
  }
  function meadow(x, z, size, wet=false) {
    if (!allowed(x,z,size)) return;
    const a = ground(x,z), b = ground(x + .8,z), c = ground(x,z + .8);
    if (Math.hypot(b-a,c-a) > .69 || a > 147) return;
    const pale = a > 86 && random() > .43, palette=wet?wetColors:grassColors;
    sod[+pale].push({
      p: [x,a - .015,z], size: [size * .91, size * mix(.65,1.05,random()), size * .81],
      rotation: [.11 * (c-a), random() * TAU, -.13 * (b-a)], tint: palette[Math.floor(random() * palette.length)],
      luma: mix(.87,1.18,random()),
    });
  }

  const extend=track.layout==='grand';
  const sources=extend?[...fans.filter(([s])=>s<900),...highTraverseFans]:fans;
  for (const [start,side,head,width] of sources) {
    const bias = random() * 6 - 3, angle = track.sample(start).yaw + side * (.62 + random() * .5);
    const specimens=extend?(low?29:56):(low?37:74);
    for (let i = 0; i < specimens; i++) {
      const t = random() ** 1.45;
      const along = (random() + random() - 1) * width * (.94 - t * .62) +
        bias * t + Math.sin(t * 3.0) * side * 4.6;
      const d = mix(track.width + 6.6, head, t) + 3.4 * (random() - .5);
      const [x,z] = at(start + along, side * d);
      rock(x,z,.13 + random() ** 2.1 * (1.3 + 1.73 * t),i % tiers,angle + (random() - .5) * 1.35);
    }
    for (let i = 0; i < (low ? 12 : 30); i++) {
      const d = track.width + mix(5.7,19,random() ** 1.7);
      const [x,z] = at(start + mix(-1,1,random()) * width, side * d);
      const count = (low ? 3 : 6) + Math.floor(random() * 4);
      for (let k = 0; k < count; k++) {
        const a = random() * TAU, r = Math.sqrt(random()) * (1.5 + 2.5 * random());
        meadow(x+Math.cos(a)*r,z+Math.sin(a)*r,.37+random()**1.5*.56);
      }
    }
  }

  const clastsPerFan=Math.floor((low?184:376)/slopeFans.length);
  for (const [headX,headZ,toeX,toeZ,span] of slopeFans){
    const dx=toeX-headX,dz=toeZ-headZ,run=Math.hypot(dx,dz);
    for(let i=0;i<clastsPerFan;i++){
      const t=.15+.88*random(),left=(random()+random()-1)*span;
      const width=(.20+.8*t**1.58)*(1-.45*Math.abs(2*t-1));
      const cross=left*width+2.0*Math.sin(t*5+headX*.07);
      const x=headX+t*dx-cross*dz/run,z=headZ+t*dz+cross*dx/run;
      const size=.086+random()**3.0*(.57+1.35*t);
      rock(x,z,size,i%tiers,Math.atan2(dx,dz)+.79*(random()-.5),true);
      if(t>.52&&size<.19&&i%4===0)meadow(x+dx/run,z+dz/run,.22+.28*random());
    }
  }

  // Grasses establish on the flanks of the pasture outlet. Leave the center
  // of the meltwater chute open and break the edges into tussocks.
  for(let i=0;i<(low?28:65);i++){
    const [station,d]=alpinePastureRunoff(.15+.84*random(),extend);
    const bank=(i%2===0?-1:1)*mix(1.3,3.1,random());
    const [x,z]=at(station+bank,d);
    meadow(x,z,.34+random()**1.8*.57,true);
  }

  if(extend){
    // The settled lower aprons retain short fescue across both margins.
    // Keep roots in the original verge, inside the first displaced bed.
    const stable=seeded95(671143);
    for(const [start,end,side] of [[917,1226,-1],[1011,1308,1],[7390,7705,-1],[7556,7748,1]]){
      for(let s=start;s<end;s+=4+13*stable()){
        const crest=11+2.2*stable(),run=3+9*stable();
        for(let i=0;i<(low?6:17);i++){
          const [x,z]=at(s+(stable()+stable()-1)*run,side*(crest+3.4*(stable()+stable()-1)));
          meadow(x,z,.49+.69*stable(),start>7000);
        }
      }
    }
    const colony=seeded95(81392);
    const dry=[0x7e865d,0x857c55,0x8a8e60,0x939166],damp=[0x506850,0x648253,0x7e8a58,0x748363];
    for(const [station,side,span,setback,wet] of cushionColonies){
      const palette=wet?damp:dry;
      for(let pocket=0;pocket<(low?4:7);pocket++){
        const s=station+(2*colony()-1)*span,d=setback+(colony()+colony()-1)*7;
        for(let plant=0;plant<(low?5:10);plant++){
          const [x,z]=at(s+(colony()+colony()-1)*6.5,side*(d+(colony()+colony()-1)*3.8));
          const size=.27+.61*colony()**1.92;
          if(!allowed(x,z,size))continue;
          const y=ground(x,z),dx=ground(x+.5,z)-ground(x-.5,z),dz=ground(x,z+.5)-ground(x,z-.5);
          if(y>144||Math.hypot(dx,dz)>.89)continue;
          cushions.push({p:[x,y-.013,z],size:[size*1.19,size*(wet?.57:.35),size],
            rotation:[dz*.36,TAU*colony(),-dx*.36],tint:palette[Math.floor(colony()*palette.length)],
            luma:.79+.29*colony()});
        }
      }
    }
    const shrub=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.95,forceSinglePass:true,
      envMapIntensity:.46});
    updaters.push(mountBatches(T,group,cushionGeometry(T,low),shrub,cushions,
      'Grand traverse / ridge cushions and wet sedges',low?70:116));
  }

  const roadFoot=extend?installAlpineRoadFoot(T,group,{
    track,ground,datum,low,random:seeded95(67139),
    rock:(x,z,scale,shape,angle,newFace,shoulder)=>rock(x,z,scale,shape%tiers,angle,newFace,shoulder),meadow,
  }):null;
  if(roadFoot)updaters.push(roadFoot.update);
  if(extend){
    const turf=seeded95(269357);
    const tussocks=[[3542,22,6.5,3.8],[3558,29,9.2,5.1],[3573,21,7.4,4.2],
      [4636,18,7.1,3.0],[4657,23,6.5,4.1],[7926,17,5.3,2.6],[7942,20,8.5,3.9],[7961,21,9.1,5.9]];
    for(const [s,d,along,cross] of tussocks)for(let i=0;i<(low?5:11);i++){
      const [x,z]=at(s+(turf()+turf()-1)*along,d+(turf()+turf()-1)*cross);
      meadow(x,z,.31+.61*turf()**1.18,s>7800);
    }
  }
  const reach=extend?installAlpineReach(T,group,{track,ground,datum,low,legacyGround:!canLoadCoastal()}):null;
  if(reach)updaters.push(reach.update);
  const cirques=canLoadCoastal()?installAlpineCirques(T,group,{track,ground,low,rockPhotos,schist:groundY.alpineSchist}).then(field=>{
    if(!field)return null;
    updaters.push(field.update);
    if(extend){
      mountCirqueDebris(field);
      mountRefugeScrub(field.surface);
    }
    if(lastCamera)update(lastCamera);
    return field;
  }).catch(error=>{
    reach?.addLegacyGround();
    console.warn('Optional Alpine cirques unavailable',error);
    return null;
  }):null;
  const valley=extend||cirques?Promise.resolve(cirques).then(field=>{
    const stand=installAlpineValleyStand(T,group,{track,ground:field?.surface??ground,datum,landmarks,low});
    updaters.push(stand.update);
    return stand.ready;
  }):null;
  const broadleaf=cirques?.then(async field=>{
    if(!field||!extend)return;
    const {installAlpineMixedStand}=await import('./alpine-mixed-stand.mjs');
    const bushes=await installAlpineMixedStand(T,group,{track,surface:field.surface,datum,landmarks,low});
    if(bushes){updaters.push(bushes.update);if(lastCamera)update(lastCamera);}
  }).catch(error=>console.warn('Optional Alpine broadleaf stands unavailable',error));
  const strata=cirques?.then(async field=>{
    if(!field)return;
    const {installAlpineStrata}=await import('./alpine-strata/loader.mjs');
    const sites=await installAlpineStrata(T,group,{track,surface:field.surface,datum,landmarks,low,schist:groundY.alpineSchist,groundY});
    updaters.push(sites.update);
    if(lastCamera)update(lastCamera);
  }).catch(error=>console.warn('Optional Alpine strata unavailable',error));
  const schist = new T.MeshStandardMaterial({
    color: 0xffffff, roughness: .94, vertexColors: true, envMapIntensity: .41,
  });
  for (let i = 0; i < tiers; i++) {
    updaters.push(mountBatches(T, group, stoneShapes[i], schist, stones[i],
      'Broken slabs / sampled fan grade', low ? 170 : 310, low?0:38));
  }
  async function addDetails() {
    if (!canLoadCoastal()) return;
    const sheets = Promise.allSettled([rockPhotos, Promise.all([
      coastalTexture(T, 'verge-grass.webp'),
      ...['grass-small.geo','grass-tall.geo'].map(async file => {
        const response = await fetch(new URL(file,import.meta.url), {signal: AbortSignal.timeout(12000)});
        if(!response.ok)throw new Error('Alpine grass HTTP ' + response.status);
        return decodeCoastalGeometry(T,await response.arrayBuffer());
      }),
    ])]);
    const [rockState, turfState] = await sheets;
    if (rockState.status === 'fulfilled' && rockState.value) {
      schist.map = rockState.value.map;
      schist.normalMap = rockState.value.normalMap;
      schist.normalScale.set(.67,.67);
      schist.needsUpdate = true;
      for(const material of roadFoot?.materials??[]){
        material.map=schist.map;
        material.normalMap=schist.normalMap;
        material.normalScale.setScalar(.65);
        material.needsUpdate=true;
      }
      if(reach){
        reach.material.map=schist.map;
        reach.material.normalMap=schist.normalMap;
        reach.material.normalScale.setScalar(.57);
        reach.material.needsUpdate=true;
      }
    }
    if (turfState.status === 'fulfilled') {
      const [map,...geometries] = turfState.value;
      const turf = new T.MeshStandardMaterial({
        roughness: .96, alphaTest: .36, map, alphaToCoverage: true, side: T.DoubleSide,
        envMapIntensity: .38, forceSinglePass: true,
      });
      turf.customProgramCacheKey=()=> 'alpine-fescue-wind';
      turf.onBeforeCompile=shader=>{
        shader.uniforms.fescueTime=wind;
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nuniform float fescueTime;')
          .replace('#include <begin_vertex>',`#include <begin_vertex>
           #ifdef USE_INSTANCING
           float blade=clamp(position.y*3.1,0.,1.);
           vec2 root=instanceMatrix[3].xz;
           float gust=.028+.024*sin(.11*root.x+.16*root.y-1.94*fescueTime)
                +.011*sin(.29*root.x-.12*root.y-4.13*fescueTime);
           vec2 alongRidge=normalize(vec2(.87,.49));
           vec2 localWind=vec2(dot(alongRidge,normalize(instanceMatrix[0].xz)),
              dot(alongRidge,normalize(instanceMatrix[2].xz)));
           transformed.xz+=blade*blade*gust*localWind;
           #endif
          `);
      };
      for (let i = 0; i < 2; i++) {
        updaters.push(mountBatches(T,group,geometries[i],turf,sod[i],'Fescue patches / rooted in colluvium',low?35:64));
      }
    } else console.warn('Optional alpine turf unavailable',turfState.reason);
    if (lastCamera) update(lastCamera);
  }
  function update(camera,time=wind.value) {
    wind.value=time;
    lastCamera = camera;
    for (const fn of updaters) fn(camera);
  }
  return {group, update, ready:valley?Promise.all([addDetails(),valley,broadleaf,strata]):addDetails()};
}
