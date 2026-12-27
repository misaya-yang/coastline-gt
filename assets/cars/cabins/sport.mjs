// Axle-centred metres, measured from the licensed R8 Type 42 and AMG C190 shells.
// Coastline GT fitted the gauge backing and extended the CC BY 4.0 Audi
// inner roof contour from lotus_overlord's donor. See SPORT-CREDITS.md.
export const specs = {
  r8: {
    eye: [.322, .983, .132], fov: 61, pitch: -.063, ratio: 12.8, glass: 'r8 / body / glass',
    pane: {
      base: .866, rise: .260, length: .725, half: .625, taper: .110,
      x: .109, inner: .076, outer: .514, pair: true,
      z: [1.209, 1.165, 1.119, 1.071, 1.023, .974, .924, .871, .816, .758, .696],
      bow: [0, .008, .030, .067, .118, .192, .280], relief: 0,
    },
  },
  amggt: {
    eye: [.346, 1.014, -.456], fov: 62, pitch: -.071, ratio: 13.3, glass: 'amggt / body / glass',
    parked: {
      mesh: 'amggt / body / black',
      match({min:[x,y,z],max:[u,v,w],triangles}) {
        const count=triangles.length/3;
        const driver=count===54 && x>-.124 && x<-.114 && u>.378 && u<.389 &&
          y>.833 && v<.890 && z>.420 && w<.495;
        const passenger=[13,19,36].includes(count) && x>-.751 && x<-.734 &&
          u>-.321 && u<-.302 && y>.829 && v<.892 && z>.174 && w<.474;
        return driver||passenger;
      },
    },
    pane: {
      base: .889, rise: .231, length: .682, half: .700, taper: .114,
      x: .121, inner: .090, outer: .500, pair: true,
      z: [.416, .382, .347, .313, .277, .240, .201, .164, .125, .086, .046],
      bow: [0, .008, .028, .061, .109, .178, .253], relief: 0,
    },
  },
};

import {cabinIslands, cabinMeshKit, cabinSubset} from '../cabin-mesh-kit.mjs';
import {cabinSurface} from '../optical-materials.mjs';
import {addDial, digit, rectangularVent, rounded, skinSurface, turbine, wheelRig} from './sport-shapes.mjs';

const fits = {
  r8: { centre: [.322, .716, .568], radius: .163, tilt: .267,
    gauge: [.322, .870, .736], dash: .798, upper: .823, mirror: [.012, 1.103, .655] },
  amggt: { centre: [.345, .746, -.100], radius: .162, tilt: .243,
    gauge: [.345, .895, .040], dash: .118, upper: .844, mirror: [.024, 1.103, .035] },
};

function materials(T, model) {
  const amg = model === 'amggt';
  function surface(name, color, roughness, metalness = 0, extra = {}) {
    const m = new T.MeshStandardMaterial({ name, color, roughness, metalness,
      side: T.DoubleSide, envMapIntensity: metalness ? .56 : .34, ...extra });
    return m;
  }
  return {
    lid: cabinSurface(surface('Stitched Nappa dashboard', amg ? 0x443832 : 0x282a2d, .72),
      model + '-dashboard-nappa', {nap:.13,scale:182}),
    headliner: cabinSurface(surface('Graphite textile pillar and header liner', 0x302f2b, .92),
      model+'-pillar-liner',{nap:.16,scale:184}),
    fascia: cabinSurface(surface(amg ? 'Dark coffee leather shoulder' : 'Perforated charcoal driver arch',
      amg ? 0x49372d : 0x2b2c2c, .67), model + '-fascia', {nap:.12,scale:197}),
    binnacle: surface('Padded instrument surrounds', amg ? 0x332d2a : 0x222427, .81),
    grip: cabinSurface(surface('Perforated leather rim', amg ? 0x2a2724 : 0x262728, .77),
      model + '-fitted-grip', {nap:.22,scale:223}),
    well: surface('Recessed instrument and vent barrels', 0x18191b, .88),
    louver: surface('Satin shutter and switch polymer', 0x353738, .68),
    dial: surface('Dark printed gauge faces', 0x202326, .83),
    glass: surface('Smoked instrument lens', 0x51626c, .22, 0, {
      transparent:true,opacity:.09,depthWrite:false,forceSinglePass:true}),
    alloy: surface('Bead-blasted and diamond-cut aluminum', amg ? 0x9d9e9d : 0xa6a6a1, .37, .73),
    thread: surface('Contrast seam and lock stitches', amg ? 0x826a59 : 0x676561, .83),
    ink: surface('Silk-screened instrument numerals', 0xc6c4b6, .71, 0, {
      emissive:0x8a8476,emissiveIntensity:.28 }),
    accent: surface('Instrument redline and marker', amg ? 0xb72d23 : 0xa63427, .53, 0, {
      emissive:0xa02e22,emissiveIntensity:.23 }),
    needle: surface('Light-pipe readout needle', 0xe85437, .54, 0, {
      emissive:0xe34c30,emissiveIntensity:.36 }),
    monitor: surface('Tinted inactive display glass', amg ? 0x252d37 : 0x222a31, .31),
    ui: surface('Dim backlit status readout', 0x718fad, .74, 0, {
      emissive:0x5d83a8,emissiveIntensity:.42 }),
    mirror: surface('Cabin rear-view reflective glass', 0x899198, .105, .84),
  };
}

function trimExisting(T, skin, model) {
  const amg = model === 'amggt';
  const callback = [];
  const wheelZ = amg ? -.13 : .58;
  const dialZ = amg ? -.052 : .648;
  const oldDashZ = amg ? .103 : .807;
  const inRange = (a, b, mid, span) => a > mid - span && b < mid + span;
  function filter(name, reject, aperture) {
    const mesh = skin.getObjectByName(model + ' / ' + name);
    if (!mesh) return;
    const original = mesh.geometry;
    const islands = cabinIslands(original).islands;
    const kept = islands.filter(island => !reject(island));
    const retained=kept.flatMap(i => i.triangles);
    let indices=retained;
    if(aperture){
      const p=original.attributes.position;
      indices=[];
      for(let i=0;i<retained.length;i+=3){
        const a=retained[i],b=retained[i+1],c=retained[i+2];
        const x=(p.getX(a)+p.getX(b)+p.getX(c))/3;
        const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
        const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
        if(!aperture(x,y,z))indices.push(a,b,c);
      }
    }
    if(indices.length===original.index.count)return;
    const replacement = cabinSubset(T, original, indices);
    callback.push({mesh,original,replacement});
  }
  filter('Nappa bolsters and dash', ({min:[x,y,z],max:[u,v,w]}) =>
    (x < -.66 && u > .66 && z > wheelZ - .11 && w < wheelZ + .50 && v < .92) ||
    (x > .125 && u < .54 && v - y > .27 && inRange(z,w,wheelZ,.095)));
  filter('Console and intake covers', ({min:[x,y,z],max:[u,v,w]}) =>
    (x > .125 && u < .54 && y > .61 && (
      inRange(z,w,wheelZ+.064,.143) || (z > oldDashZ-.182 && w < oldDashZ+.083)
    )) ||
    (x > -.040 && u < .040 && v-y > .091 && (amg ? inRange(z,w,-.35,.09) : inRange(z,w,.089,.08))));
  filter('Turned brightwork', ({min:[x,y,z],max:[u,v,w]}) => y > .62 && (
    (x > .16 && u < .51 && inRange(z,w,wheelZ+.041,.085)) ||
    (amg && x > -.20 && u < .20 && inRange(z,w,-.101,.028)) ||
    (x > -.082 && u < .082 && (amg ? inRange(z,w,-.35,.14) : inRange(z,w,.081,.14)))
  ));
  filter('Cabin shadow floor', ({min:[x,y,z],max:[u,v,w]}) => y > .8 && (
    (x > .15 && u < .51 && inRange(z,w,dialZ,.036)) ||
    (amg && x > -.20 && u < .19 && inRange(z,w,-.101,.016))
  ));
  // The AMG has an original small, flat mirror island inside its window batch.
  if (amg) {
    filter('body / glass', ({min:[x,y,z],max:[u,v,w]}) =>
      x > -.09 && u < .137 && y > 1.032 && v < 1.11 && z > -.115 && w < .02);
    filter('body / under', ({min:[x,y,z],max:[u,v,w]}) =>
      (x > .238 && u < .637 && y > .56 && v < .935 && z > -.224 && w < -.013) ||
      (x > -.109 && u < .143 && y > 1.016 && v < 1.121 && z > -.103 && w < .049),
      (x,y,z)=>x>-.205&&x<.150&&y>1.021&&y<1.137&&z>-.130&&z<.126);
  }
  return callback;
}

function dash(T, kit, model, fit) {
  const amg = model === 'amggt';
  const {dash:z, upper:y} = fit;
  const sections = amg
    ? [[-.229,.500,-.177],[-.217,.665,-.087],[-.192,.725,-.043],[-.103,.737,-.001],
       [.004,.728,.013],[.107,.697,.012],[.222,.645,.005],[.287,.570,-.015]]
    : [[-.248,.536,-.224],[-.220,.660,-.163],[-.192,.717,-.110],[-.093,.735,-.043],
       [.027,.739,.004],[.165,.694,.018],[.289,.637,.020],[.397,.574,.022]];
  skinSurface(T, kit, sections, 'lid', ([d,width,rise],u) => {
    const back = Math.abs(u);
    const lift = amg ? -.032*back**3 : -.020*back**2;
    return [u*width,y+rise+lift,z+d-.046*u*u];
  });
  const belt = amg ? 'thread' : 'alloy';
  kit.cord(belt,[[-.680,y-.065,z-.161],[-.480,y-.046,z-.166],[-.239,y-.038,z-.180],
    [0,y-.054,z-.188],[.204,y-.041,z-.186],[.440,y-.046,z-.174],[.684,y-.066,z-.161]], amg?.0013:.0017);
  const [gx,gy,gz] = fit.gauge;
  const brow = [[-.178,-.062,.016],[-.165,.004,-.011],[-.130,.044,-.027],
    [-.076,.067,-.037],[0,.071,-.043],[.077,.067,-.037],[.129,.048,-.024],
    [.164,.008,-.010],[.176,-.064,.020]];
  const span=amg?.153:.174, taper=amg?.015:.027;
  function surround([x,top,depth],v) {
    return [gx+x*(1-taper*v),gy+top+.014*Math.sin(v*Math.PI)-v*v*.035,
      gz+depth-.027+v*span];
  }
  skinSurface(T,kit,brow,'binnacle',(row,t)=>surround(row,(t+1)/2));
  // Close the well behind the two gauge barrels. Without the backing the
  // lower windshield, cowl and hood show through the instrument recess.
  const back=[],faces=[];
  for(const [i,row] of brow.entries()){
    const [x,y,z]=surround(row,(.042-row[2])/span);
    back.push(x,y,z,x,gy-.075,z);
    if(i){const n=i*2;faces.push(n-2,n-1,n,n,n-1,n+1);}
  }
  kit.append('well',back,faces);
  kit.cord('thread',brow.map(([x,top,depth])=>[gx+x,gy+top-.001,gz+depth-.030]),.00135);
  if (!amg) {
    // The Type 42's monoposto crescent comes down into the console.
    kit.cord('fascia',[[.640,.695,.623],[.611,.812,.638],[.558,.888,.668],
      [.478,gy+.038,.698],[.330,gy+.065,.719],[.193,gy+.035,.698],[.133,.826,.661],
      [.075,.741,.613],[.044,.674,.544]],.0132);
    kit.cord('alloy',[[.643,.693,.614],[.615,.81,.626],[.561,.883,.655],
      [.477,gy+.036,.683],[.332,gy+.059,.705],[.198,gy+.032,.682],[.140,.824,.647],
      [.080,.741,.602]],.0018);
  }
}

function r8Liner(kit,skin) {
  // Copy just the interior-facing jamb and windshield surround, including
  // the curved lower flange. Offset its inner skin from the painted donor.
  const source=skin.children.filter(mesh=>mesh.name==='r8 / body / coat'||mesh.name==='r8 / body / blade');
  const vertices=[];
  for(const mesh of source){
    const p=mesh.geometry.attributes.position;
    const indices=mesh.geometry.index.array;
    for(let k=0;k<indices.length;k+=3){
      const a=indices[k],b=indices[k+1],c=indices[k+2];
      const x=(p.getX(a)+p.getX(b)+p.getX(c))/3;
      const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
      const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
      const header=y>1.128 && y<1.224 && z>.202 && z<.713 && Math.abs(x)<.66;
      const withinJamb=Math.max(Math.abs(p.getX(a)),Math.abs(p.getX(b)),Math.abs(p.getX(c)))<.802;
      const pillar=withinJamb && y>.845 && y<1.178 && z>.363 && z<1.064 &&
        Math.abs(x)>.51+(1.14-y)*.34;
      const sill=withinJamb && y>.805 && y<.893 && z>-.33 && z<.775 && Math.abs(x)>.655;
      if(!header&&!pillar&&!sill)continue;
      for(const i of [a,b,c]){
        const px=p.getX(i);
        vertices.push(px-Math.sign(px)*(header?.001:.006),p.getY(i)-.003,p.getZ(i)-.006);
      }
    }
  }
  kit.append('headliner',vertices,Array.from({length:vertices.length/3},(_,i)=>i));
}

function screen(T,kit,{x,y,z,width,height,top=false,tilt=0}) {
  const cos=Math.cos(tilt),sin=Math.sin(tilt);
  function place(tag, geometry, dx, dy, dz){
    kit.solid(tag,geometry,x+dx,y+dy*cos-dz*sin,z+dy*sin+dz*cos,tilt);
  }
  place('binnacle',rounded(T,width,height,.031,.016),0,0,0);
  place('alloy',rounded(T,width-.005,height-.006,.018,.012),0,0,-.010);
  place('monitor',rounded(T,width-.013,height-.014,.011,.009),0,0,-.017);
  // The C190 top screen receives its live speed, gear and shift-light mesh
  // at the driver mount. Leave the glass clear of the static radio graphic.
  if(!top){
    place('ui',new T.BoxGeometry(width*.63,.0018,.0008),0,height*.27,-.0275);
    for (const [i,xx] of [-.057,-.034,-.010,.016,.039,.069].entries()) {
      place('ui',new T.BoxGeometry(.013,i%2?.0021:.0032,.0008),
        xx,-height*.26+(i%3)*.011,-.0275);
    }
  }
}

function controls(T,kit,model,fit) {
  const amg=model==='amggt';
  const {dash:z,upper:y} = fit;
  const tunnel=amg
    ? [[-.611,.163,.687],[-.485,.186,.730],[-.353,.198,.755],[-.214,.205,.773],
       [-.154,.199,.754],[-.101,.193,.757],[-.046,.180,.768],[.011,.170,.781]]
    : [[.055,.123,.616],[.155,.142,.643],[.294,.147,.659],[.405,.150,.678],
       [.474,.146,.695],[.542,.143,.725],[.587,.139,.755]];
  skinSurface(T,kit,tunnel,'fascia',([z,w,y],u)=>[u*w,y-.038*Math.abs(u)**3,z]);
  const rail=tunnel.map(([z,w,y])=>[w*.89,y-.018,z]);
  kit.cord('thread',rail,.0014);
  kit.cord('thread',rail.map(([x,y,z])=>[-x,y,z]),.0014);

  if(amg){
    screen(T,kit,{x:.008,y:.918,z:-.051,width:.247,height:.119,top:true});
    kit.solid('well',rounded(T,.393,.100,.026,.019),.007,.804,-.078);
    for(const x of [-.137,-.042,.053,.148])turbine(T,kit,x,.809,-.109,.036);
    turbine(T,kit,.637,.813,-.069,.036);
    turbine(T,kit,-.627,.807,-.024,.036);
    for (const [i,xx] of [-.103,-.071,-.040,-.009,.022,.053,.084,.115].entries()) {
      kit.solid('alloy',rounded(T,.022,.010,.009,.003),xx,.761,-.161,Math.PI/2-.24);
      kit.solid(i===3?'accent':'well',new T.BoxGeometry(.004,.002,.003),xx,.766,-.163);
    }
    for (const sign of [-1,1]) {
      for (const [j,zz] of [-.218,-.290,-.362,-.434].entries()) {
        kit.solid('well',new T.CylinderGeometry(.021,.022,.006,24),sign*.114,.779-(j*.016),zz);
        kit.solid('alloy',new T.TorusGeometry(.017,.0019,8,24),sign*.114,.785-(j*.016),zz,Math.PI/2);
        kit.solid(j===0&&sign>0?'accent':'ink',new T.BoxGeometry(.011,.001,.005),
          sign*.114,.786-(j*.016),zz);
      }
    }
    kit.solid('well',rounded(T,.095,.115,.013,.016),0,.758,-.344,Math.PI/2);
    kit.solid('alloy',new T.CylinderGeometry(.027,.030,.023,30),0,.778,-.342);
    kit.solid('monitor',rounded(T,.075,.061,.022,.012),.002,.802,-.300,Math.PI/2-.22);
    kit.solid('grip',rounded(T,.057,.091,.043,.015),-.026,.735,-.492,Math.PI/2+.17);
  }else{
    rectangularVent(T,kit,.590,.783,.659,.081,.054);
    rectangularVent(T,kit,-.543,.791,.702,.085,.049);
    for(const x of [-.072,.057])rectangularVent(T,kit,x,.777,.613,.108,.042);
    screen(T,kit,{x:-.007,y:.746,z:.507,width:.243,height:.090,tilt:.58});
    for (const [i,x] of [-.076,.007,.090].entries()) {
      kit.solid('alloy',new T.CylinderGeometry(.022,.024,.019,28),x,.705,.423,-.27);
      kit.solid('dial',new T.CircleGeometry(.019,28),x,.715,.420,-Math.PI/2-.27);
      kit.solid(i===1?'accent':'ui',new T.BoxGeometry(.010,.0018,.002),
        x,.716,.411,-.27);
      for(const angle of [-1.03,0,1.03])kit.solid('ink',new T.BoxGeometry(.0013,.003,.005),
        x+.026*Math.sin(angle),.699,.423+.024*Math.cos(angle),-.27);
    }
    kit.solid('alloy',rounded(T,.088,.116,.010,.012),.018,.679,.351,Math.PI/2);
    kit.solid('binnacle',new T.SphereGeometry(1,24,12).scale(.037,.025,.051),.018,.696,.351);
    kit.cord('louver',[[.012,.704,.350],[.015,.747,.335],[.020,.768,.329]],.011);
    kit.solid('alloy',rounded(T,.038,.053,.023,.008),.020,.769,.328,Math.PI/2-.15);
    kit.solid('well',new T.CylinderGeometry(.028,.030,.011,32),.005,.684,.209);
    kit.solid('alloy',new T.TorusGeometry(.022,.002,7,28),.005,.690,.209,Math.PI/2);
  }

  for(const sign of [-1,1]){
    const seamX=sign*(amg?.710:.673), zz=amg?-.43:.20;
    kit.cord('fascia',[[seamX,.705,zz-.264],[seamX*.98,.739,zz-.096],
      [seamX*.92,.769,zz+.065],[seamX*.96,.789,zz+.244]],.022);
    kit.cord('thread',[[seamX,.720,zz-.263],[seamX*.972,.756,zz-.100],
      [seamX*.92,.790,zz+.066],[seamX*.95,.810,zz+.244]],.0011);
    kit.solid('well',rounded(T,.083,.039,.012,.009),sign*(amg?.688:.653),.785,zz+.206,0,Math.PI/2);
    kit.solid('alloy',rounded(T,.053,.009,.008,.003),sign*(amg?.682:.647),.787,zz+.198,0,Math.PI/2);
  }
}

export function mount(T, skin, model) {
  const fit=fits[model];
  if(!fit)throw new RangeError('Unsupported cockpit: '+model);
  const root=new T.Group(), kit=cabinMeshKit(T);
  const material=materials(T,model);
  const replacements=trimExisting(T,skin,model);
  root.name=model+' | fitted driver cabin';
  const [x,y,z]=fit.gauge, amg=model==='amggt';
  const radius=amg?.052:.050, spread=amg?.077:.073;
  dash(T,kit,model,fit);
  if(!amg)r8Liner(kit,skin);
  controls(T,kit,model,fit);
  addDial(T,kit,material,root,{x:x+spread,y,z,r:radius,range:amg?8000:10000,
    labels:amg?[0,1,2,3,4,5,6,7,8]:[0,1,2,3,4,5,6,7,8,9,10],kind:'tachometer',red:true});
  addDial(T,kit,material,root,{x:x-spread,y,z,r:radius,range:360,
    labels:[0,60,120,180,240,300,360],kind:'speedometer'});
  kit.solid('monitor',rounded(T,.040,.060,.011,.004),x,y,z+.004);
  if(amg)kit.solid('ui',new T.BoxGeometry(.022,.002,.001),x,y-.011,z-.004);
  const gear=new T.Group();
  gear.name=model+' / live gear readout';
  for (let i=0;i<=7;i++) {
    const geom=cabinMeshKit(T);
    digit(geom,i,x,y-.004,z-.006,.015,'ui');
    const item=geom.build(material,model+' gear')[0];
    item.visible=false;
    gear.add(item);
  }
  root.add(gear);
  const [mx,my,mz]=fit.mirror;
  const mirrorTurn=-.074;
  kit.solid('binnacle',rounded(T,amg?.213:.187,.048,.024,.016),mx,my,mz,0,mirrorTurn);
  kit.cord('well',[[mx,my+.015,mz+.005],[mx,my+.040,mz+.029],[mx,my+.052,mz+.027]],.008);
  const mirror=new T.Mesh(rounded(T,amg?.203:.176,.040,.002,.014),material.mirror);
  mirror.name='driver-rear-mirror-glass';
  mirror.position.set(mx-.0174*Math.sin(mirrorTurn),my,mz-.0174*Math.cos(mirrorTurn));
  mirror.rotation.y=mirrorTurn;
  root.add(mirror);
  wheelRig(T,root,model,fit,material);
  root.add(...kit.build(material,model+' / driver trim'));
  skin.add(root);
  let shown=false,previousGear=-1;
  const set=(value)=>{
    if(shown===value)return;
    shown=value;
    root.visible=value;
    for(const {mesh,original,replacement}of replacements)mesh.geometry=value?replacement:original;
  };
  root.visible=false;
  return {
    gauge:fit.gauge,
    show(){set(true);},
    hide(){set(false);},
    dispose(){
      set(false);root.removeFromParent();
      for(const {replacement}of replacements)replacement.dispose();
      root.traverse(obj=>obj.geometry?.dispose());
      for(const item of Object.values(material))item.dispose();
    },
    update(state){
      const value=Number.isInteger(state.gear)?Math.min(7,Math.max(0,state.gear)):0;
      if(previousGear===value)return;
      if(previousGear>=0)gear.children[previousGear].visible=false;
      gear.children[value].visible=true;
      previousGear=value;
    },
  };
}
