import {coastForms} from './ginestre-biome-models.mjs';

// Each station band follows the geography of the designed route. Open
// belvederes, working land, outcrops and the bridge approaches remain clear.
const habitats = [
 {name:'Molo garden walls',s:166,side:1,length:106,inner:15,outer:40,count:25,plant:'mastic',rock:'talus'},
 {name:'First bay / salt-pruned scrub',s:602,side:1,length:135,inner:12,outer:82,count:49,plant:'saltScrub',rock:'flysch'},
 {name:'Faro / pasture rock brakes',s:606,side:-1,length:106,inner:12,outer:59,count:38,plant:'saltScrub',rock:'flysch',apron:'coast'},
 {name:'Northern cape / behind the strand',s:1082,side:-1,length:119,inner:14,outer:87,count:46,plant:'saltScrub',rock:'flysch'},
 {name:'Northern cape / sheltered wood edge',s:1068,side:1,length:138,inner:12,outer:90,count:58,plant:'mastic',rock:'talus'},
 {name:'Balze inland / fallow field',s:1947,side:1,length:104,inner:12,outer:68,count:49,plant:'saltScrub',rock:'talus'},
 {name:'Arches / bank-side thickets',s:3733,side:1,length:88,inner:16,outer:60,count:34,plant:'mastic',rock:'talus'},
 {name:'Fasce east / shale and mastic',s:4853,side:-1,length:176,inner:17,outer:160,count:81,plant:'mastic',rock:'flysch'},
 {name:'Fasce east / fallow orchard apron',s:4750,side:1,length:131,inner:12,outer:99,count:52,plant:'mastic',rock:'talus'},
 {name:'Costa lunga / broken bench',s:5663,side:-1,length:126,inner:13,outer:79,count:51,plant:'mastic',rock:'flysch',apron:'orchard'},
 {name:'Costa lunga / ravine shoulder',s:5703,side:1,length:137,inner:13,outer:101,count:48,plant:'mastic',rock:'talus'},
 {name:'Final descent / dry-slope scrub islands',s:6472,side:-1,length:119,inner:12,outer:74,count:47,plant:'saltScrub',rock:'flysch'},
 {name:'Final descent / stone-fruit apron',s:6481,side:1,length:91,inner:15,outer:67,count:34,plant:'mastic',rock:'talus'},
];
const lerp = (a,b,t) => a+(b-a)*t;

function seeded(seed) {
 return () => {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 };
}

function geometry(T,{p,c,i}) {
 const g = new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));
 g.setIndex(i);
 g.computeVertexNormals();
 g.computeBoundingSphere();
 return g;
}

// Short stretches of pioneer scrub on the soil apron below each cut.
// Leave at least one open wash between patches and use the same reduced
// foliage on low, at the same positions as the larger detail level.
const aprons={
 coast:[[581,19,8,1.1],[605,25,13,.8],[623,31,9,.73]],
 orchard:[[5629,17,10,.78],[5657,25,13,.96],[5682,30,8,.68]],
};

function apronCover(track,bed,accept,config,rand,low,shrubs,stone){
 for(const [s,d,count,shelter] of aprons[config.apron]){
  for(let i=0;i<count;i++){
   const step=track.sample(s+(i-count*.49)*2.10+rand()*2.3);
   const depth=d+(rand()-.5)*6.2+1.2*Math.sin(i*.95);
   const x=step.x+config.side*depth*Math.cos(step.yaw);
   const z=step.z-config.side*depth*Math.sin(step.yaw);
   const width=.54+rand()*1.09, height=(.19+rand()*.40)*shelter;
   const turn=step.yaw+(rand()-.48)*2.84, shade=rand();
   if(low&&i%3===2||Math.abs(track.project(x,z).lateral)<track.width+6.5||!accept(x,z,1.9))continue;
   if(shrubs.some(p=>(p.x-x)**2+(p.z-z)**2<(p.sx+width)**2*.44)||
      stone.some(p=>(p.x-x)**2+(p.z-z)**2<(p.sx+width)**2*.62))continue;
   const y=bed(x,z);
   if(!Number.isFinite(y)||y< -12)continue;
   shrubs.push({x,y:y-.065,z,sx:width,sy:height,sz:width*(.71+.33*shade),turn,tint:.12+.68*shade});
  }
 }
}

function scatter(track, bed, accept, config, seed, low) {
 const rand = seeded(seed), shrubs = [], stone = [];
 // Large-scale density varies along contour, then smaller colonies spread
 // around individual established shrubs. Density does not follow a grid.
 const colonies = Array.from({length:6},(_,i)=>({
  along:(i/6-.42)*config.length+rand()*13,
  depth:lerp(config.inner,config.outer,.08+.76*rand()),
  width:11+rand()*16,
  span:11+rand()*29,
 }));
 for (let i=0;i<config.count;i++) {
  const colony = colonies[i%colonies.length];
  const along = colony.along+(rand()-.5)*colony.span;
  const depth = colony.depth+(rand()-.5)*colony.width+3.6*Math.sin(along*.09);
  const p = track.sample(config.s+along);
  const offset = config.side*depth;
  const x = p.x+Math.cos(p.yaw)*offset, z = p.z-Math.sin(p.yaw)*offset;
  const scale = (i%5===0 ? 1.76 : .85) + rand()*1.09;
  const turn = p.yaw+rand()*1.9;
  const spread = scale*(1.62+rand()*.93);
  const tint = rand();
  if (low && i%3===2) continue;
  if (Math.abs(track.project(x,z).lateral) < track.width+6.2 || !accept(x,z,Math.min(6,spread))) continue;
  const y = bed(x,z);
  if (y< -13 || !Number.isFinite(y)) continue;
  const riseX = (bed(x+2,z)-bed(x-2,z))/4, riseZ=(bed(x,z+2)-bed(x,z-2))/4;
  const slope = Math.hypot(riseX,riseZ);
  const near = depth<39;
  const bare=(i%5===2 || (config.rock==='flysch'&&slope>.40&&i%4===0));
  // Keep the final descent's small drainage pocket open between shrub roots.
  const descentHollow=x> -53&&x< -40&&z> -434&&z< -421;
  if ((!bare || descentHollow) && slope<.82 && (i%8!==2 || near) &&
      shrubs.every(a=>(a.x-x)**2+(a.z-z)**2>(spread+a.sx)**2*.34)){
   shrubs.push({x,y:y-.12,z,sx:spread,sy:scale,sz:spread*(.76+.23*tint),turn,tint});
  }
  // The rock packet's buried base follows the existing mesh slope. Adjacent
  // broken ledges share their strike rather than looking like scattered props.
  if (slope<1.22 && bare && !descentHollow) {
   const floorBreak=config.apron&&depth<38;
   const breadth = Math.min(floorBreak?2.25:4.2,scale*(1.76+1.46*tint));
   const strike = Math.atan2(riseZ,-riseX)+.26*(tint-.5);
   const rockSide = projectedRockWidth(breadth,strike,p.yaw);
   if (depth < track.width + 5 + rockSide || !accept(x,z,rockSide)) continue;
   if(stone.some(a=>(a.x-x)**2+(a.z-z)**2<(a.sx+breadth)**2*.48))continue;
   const thickness=scale*(1.03+.68*tint)*(floorBreak?.72:1), span=breadth*(.41+.14*tint);
   const east=Math.cos(strike),north=-Math.sin(strike);
   let recess=0;
   for(const along of [-.76,.76])for(const across of [-.56,.56]){
    const dx=breadth*along*east-span*across*north;
    const dz=breadth*along*north+span*across*east;
    recess=Math.max(recess,y+riseX*dx+riseZ*dz-bed(x+dx,z+dz));
   }
   if(recess>thickness*.39)continue;
   stone.push({x,y:y-.19-recess-(floorBreak?.12:0),z,sx:breadth,sy:thickness,sz:span,riseX,riseZ,turn:strike,tint});
  }
 }
 if(config.apron)apronCover(track,bed,accept,config,rand,low,shrubs,stone);
 // Keep each large exposed stone out of a living shrub's root flare.
 // Deliberate adjacency reads as a plant beside a ledge with a soil seam.
 const separated=stone.filter(p=>shrubs.every(s=>(s.x-p.x)**2+(s.z-p.z)**2>(.61*(s.sx+p.sx))**2));
 return {shrubs,stone:separated};
}

function projectedRockWidth(breadth, angle, yaw) {
 return breadth*(.53+.47*Math.abs(Math.cos(angle-yaw)));
}

export function buildGinestreBiomes(T,root,track,bed,accept,low) {
 const result = [];
 const geo = new Map();
 const leaf = new T.MeshStandardMaterial({vertexColors:true,roughness:.89,side:T.DoubleSide,envMapIntensity:.45});
 const rock = new T.MeshStandardMaterial({vertexColors:true,roughness:.96,envMapIntensity:.33});
 const normal = new T.Vector3(), worldUp = new T.Vector3(0,1,0), spin = new T.Quaternion();
 const form = new T.Object3D(), colour = new T.Color();

 function batch(sites,key,detail,material,centre){
  const cacheKey=key+'/'+detail;
  if(!geo.has(cacheKey))geo.set(cacheKey,geometry(T,coastForms[key][detail]));
  const mesh = new T.InstancedMesh(geo.get(cacheKey),material,sites.length);
  mesh.name='Ginestre / '+key+(detail===0?' / full mesh':' / reduced mesh');
  mesh.receiveShadow=true;
  mesh.castShadow=detail===0;
  for (const [i,p] of sites.entries()) {
   form.position.set(p.x-centre.x,p.y-centre.y,p.z-centre.z);
   const stone = p.riseX!==undefined;
   normal.set(stone?-p.riseX:0,1,stone?-p.riseZ:0).normalize();
   spin.setFromAxisAngle(worldUp,p.turn);
   form.quaternion.setFromUnitVectors(worldUp,normal).multiply(spin);
   form.scale.set(p.sx,p.sy,p.sz);
   form.updateMatrix();
   mesh.setMatrixAt(i,form.matrix);
   const tone = lerp(.80,1.24,p.tint);
   colour.setRGB(tone*(.96+.06*p.tint),tone,tone*(1.03-.12*p.tint));
   mesh.setColorAt(i,colour);
  }
  mesh.computeBoundingSphere();
  return mesh;
 }

 for(const [i,habitat] of habitats.entries()){
  const {shrubs,stone} = scatter(track,bed,accept,habitat,349801+719*i,low);
  if(!shrubs.length&&!stone.length)continue;
  const point=track.sample(habitat.s),side=habitat.side*(habitat.inner+habitat.outer)*.32;
  const centre=new T.Vector3(point.x+Math.cos(point.yaw)*side,point.y,point.z-Math.sin(point.yaw)*side);
  const stand=new T.LOD();
  stand.name='Ginestre / '+habitat.name;
  stand.position.copy(centre);
  for(const detail of low?[1]:[0,1]){
   const group=new T.Group();
   if(shrubs.length)group.add(batch(shrubs,habitat.plant,detail,leaf,centre));
   if(stone.length)group.add(batch(stone,habitat.rock,detail,rock,centre));
   stand.addLevel(group,detail===0||low?0:97,.10);
  }
  root.add(stand);
  result.push({name:habitat.name,station:habitat.s,shrubs:shrubs.length,stone:stone.length});
 }
 root.userData.ginestreBiomeSites=result;
 return result;
}

// Toe and head positions picked from the real browser terrain intersections.
// Each section drains obliquely down a slope and dies into the surrounding
// terrain. Vertical variation is keyed to distance from the drivable cut.
const bankSections = [
 // [toe x,z, head x,z, incision width, depth, bowed channel, green cover]
 [-185,396,-212,467,14,2.7,-6,.64],
 [-206,412,-226,474,12,3.1,9,.41],
 [-184,409,-208,511,12,4.0,-10,.35],
 [-190,447,-218,536,14,5.7,13,.58],
 [-101,413,-49,483,18,5.9,12,.69],
 [-53,442,24,590,14,7.2,-15,.58],
 [-151,823,-113,885,11,4.8,12,.59],
 [-122,857,-71,939,18,8.2,-15,.81],
 [-107,897,-76,1035,17,7.7,-9,.54],
 [285,729,235,824,15,6.4,10,.61],
 [316,718,333,820,14,5.7,-11,.45],
 [-67,-432,-57,-512,10,4.8,11,.53],
 [-110,-439,-113,-512,12,3.8,-11,.69],
];
const eastSections = [
 [490,-629,523,-714,13,3.1,-11,.63],
 [399,-752,374,-820,15,2.1,8,.69],
 [655,-270,748,-415,19,7.1,-9,.61],
 [709,-343,795,-515,22,10.4,15,.73],
 [749,-306,843,-487,19,9.1,-20,.67],
 [783,-253,908,-422,25,10.6,16,.45],
 [831,-321,922,-541,17,13.1,24,.66],
 [923,-340,1000,-470,21,8.9,-19,.62],
 [480,-665,546,-774,17,7.7,-14,.86],
 [517,-704,628,-798,19,7.1,9,.61],
 [329,-762,397,-884,14,6.9,-11,.69],
];

function sectionAt(row,x,z) {
 const [tx,tz,hx,hz,width,,curve] = row;
 if(x<Math.min(tx,hx)-width*2.5||x>Math.max(tx,hx)+width*2.5||
    z<Math.min(tz,hz)-width*2.5||z>Math.max(tz,hz)+width*2.5)return null;
 const dx=hx-tx,dz=hz-tz,length=Math.hypot(dx,dz);
 const t=((x-tx)*dx+(z-tz)*dz)/(length*length);
 if(t<-.14||t>1.09)return null;
 const cross=((x-tx)*dz-(z-tz)*dx)/length-curve*Math.sin(Math.PI*t);
 const q=cross/(width*(1-.29*t));
 if(Math.abs(q)>2.4)return null;
 return {t,q,reach:smooth(-.14,.20,t)*(1-smooth(.76,1.09,t))};
}

function smooth(a,b,x) {
 const q=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return q*q*(3-2*q);
}

export function ginestreWatershedRelief(x,z,distance,width,east=false) {
 if(distance<width+10)return 0;
 let relief=0;
 for(const row of east?eastSections:bankSections){
  const hit=sectionAt(row,x,z);
  if(!hit)continue;
  const flank=Math.abs(hit.q);
  const channel=1-smooth(.20,.90,flank);
  const bed=smooth(.62,1.37,flank)*(1-smooth(1.35,2.06,flank));
  const breakUp=.74+.27*Math.cos(x*.099+z*.074);
  relief+=hit.reach*row[5]*(.34*bed*breakUp-channel);
 }
 return relief*smooth(width+10,width+28,distance);
}

export function paintGinestreWatershed(colour,x,z,east=false) {
 let drain=0,rock=0,scrub=0;
 for(const row of east?eastSections:bankSections){
  const hit=sectionAt(row,x,z);
  if(!hit)continue;
  const flank=Math.abs(hit.q);
  const mineral=.72+.24*Math.sin(.058*x-.154*z+.84*Math.sin(.21*x+z*.19));
  const extent=hit.reach*mineral;
  drain=Math.max(drain,extent*(1-smooth(.12,.89,flank)));
  rock=Math.max(rock,extent*smooth(.42,1.29,flank)*(1-smooth(1.33,2.22,flank)));
  scrub=Math.max(scrub,row[7]*extent*smooth(-1.17,-.23,hit.q)*(1-smooth(-.16,.89,hit.q)));
 }
 colour.r=lerp(colour.r,.048,.62*scrub);
 colour.g=lerp(colour.g,.075,.67*scrub);
 colour.b=lerp(colour.b,.034,.64*scrub);
 colour.r=lerp(colour.r,.126,.50*rock+.18*drain);
 colour.g=lerp(colour.g,.112,.46*rock+.29*drain);
 colour.b=lerp(colour.b,.086,.42*rock+.32*drain);
 return rock;
}


export function buildGinestreCapeBrush(T,parent,sites,low){
 if(!sites.length)return;
 const model=geometry(T,coastForms.saltScrub[1]);
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide,envMapIntensity:.37});
 const stand=new T.InstancedMesh(model,material,sites.length);
 stand.name='Ginestre / Levante wind-sheared maquis';
 stand.receiveShadow=false;
 const transform=new T.Object3D(),colour=new T.Color();
 for(const [i,p] of sites.entries()){
  transform.position.set(p.x,p.y-.39,p.z);
  transform.rotation.y=p.az;
  transform.scale.set(p.width,p.height,p.width*(low?.83:.90));
  transform.updateMatrix();
  stand.setMatrixAt(i,transform.matrix);
  stand.setColorAt(i,colour.setRGB(p.tone,p.tone,p.tone*.91));
 }
 stand.computeBoundingSphere();
 parent.add(stand);
}
