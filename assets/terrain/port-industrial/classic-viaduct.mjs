import {meridianRoadsideArt} from './works.mjs';
import {portConcreteFinish} from '../port-quay.mjs';

const bayLength = 11.8;
const halfSpan = 16.1;
const heading = -.018;
const station = 1235;
const structures = [
  {key:'classic-transfer-wing',name:'Lower freight sorting rooms and canopy',x:20.7,z:-50.6,widthScale:.90},
  {key:'inner-worker-street',name:'Exchange Railway workers’ terrace',x:-26.2,z:-28.7,yaw:Math.PI/2},
  {key:'classic-iron-span', name:'Riveted rail crossing', x:0, reversed:false}];
for (const side of [-1,1]) {
  for (let bay=0; bay<4; bay++) {
    const workshop = bay===1 || (side>0 && bay===3);
    structures.push({key:workshop?'classic-fitted-vault':'classic-brick-vault',
      name:workshop?'Workshop inside the viaduct':'Open masonry viaduct',
      x:side*(halfSpan+(bay+.5)*bayLength), reversed:side<0});
  }
  structures.push({key:'classic-goods-head', name:'Covered exchange goods station',
    x:side*(halfSpan+4*bayLength+9.4), reversed:side<0});
}

const courtEdges = [
  [-81.0,15.9,24.8],[-70.7,14.7,24.8],[-59.9,14.37,24.5],[-47.5,13.4,24.0],
  [-38.7,13.5,23.9],[-30.8,14.1,22.7],[-21.5,13.6,23.6],[-9.1,14.7,23.1]
];

function courtApron(T, district, groundY, loadTextures) {
  const xyz = [], color = [], index = [];
  const point = new T.Vector3();
  const tint = new T.Color(0x7f7870);
  district.updateMatrixWorld(true);
  for (const [z,min,max] of courtEdges) {
    for (const x of [min,max]) {
      point.set(x,0,z).applyMatrix4(district.matrixWorld);
      const elevation = groundY(point.x,point.z);
      xyz.push(x,elevation-district.position.y+.096,z);
      const variation = .93 + Math.sin(z*.11)*.045 + (x===min?.028:0);
      color.push(tint.r*variation,tint.g*variation,tint.b*variation);
    }
  }
  for (let r=0;r<courtEdges.length-1;r++) {
    const corner=2*r;
    index.push(corner,corner+2,corner+1,corner+1,corner+2,corner+3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setIndex(index);
  g.computeVertexNormals();
  const surface = portConcreteFinish(T);
  if (loadTextures) surface.userData.loadScan().catch(()=>{});
  const court = new T.Mesh(g,surface);
  court.name = 'Grounded transfer apron linking the bridge and sorting rooms';
  court.receiveShadow = true;
  district.add(court);
}

/** The classic route passes below the elevated deck. All footings sit beyond the roadside rails. */
export function installClassicViaduct(T, parent, track, {low=false,wet=false,loadTextures=false,groundY=()=>0}={}) {
  if (track.layout==='grand') return null;
  const road = track.sample(station);
  const district = new T.Group();
  district.name = 'Meridian exchange / elevated goods railway';
  district.position.set(road.x, road.y-1, road.z);
  district.rotation.y = heading;
  district.visible = false;
  const placed = [];
  const art = meridianRoadsideArt(T, wet, {low,scan:loadTextures});
  const kinds = [...new Set(structures.map(site=>site.key))];
  const ready = Promise.all(kinds.map(async key=>{
    const [far, near] = await Promise.all([art.load(`${key}-far`),low?null:art.load(`${key}-near`)]);
    return [key,{far,near}];
  })).then(async assets=>{
    const models = new Map(assets);
    await art.ready;
    for (const site of structures) {
      const {far,near} = models.get(site.key);
      const structure = new T.Group();
      structure.name = site.name;
      structure.position.set(site.x,0,site.z??0);
      structure.rotation.y = site.yaw??(site.reversed?Math.PI:0);
      structure.scale.x = site.widthScale??1;
      const distant = far.clone();
      const detail = near?.clone();
      structure.add(distant);
      if (detail) {
        detail.visible = false;
        structure.add(detail);
      }
      district.add(structure);
      placed.push({structure,distant,detail});
    }
    parent.add(district);
    courtApron(T,district,groundY,loadTextures);
    district.updateMatrixWorld(true);
  }).catch(error=>console.warn('Optional Meridian viaduct unavailable',error));
  const position = new T.Vector3();
  function update(camera) {
    const p = camera.position;
    district.visible = p.distanceToSquared(district.position)<(low?260:413)**2;
    if (!district.visible) return;
    for (const {structure,distant,detail} of placed) {
      if (!detail) continue;
      position.setFromMatrixPosition(structure.matrixWorld);
      detail.visible = p.distanceToSquared(position)<(detail.visible?155:137)**2;
      distant.visible = !detail.visible;
    }
  }
  return {district,ready,update};
}
