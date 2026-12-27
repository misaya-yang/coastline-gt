import {registerTrunks} from '../../src/world/solid-trunks.mjs';
import {shoreTree,streetAtlas} from './port-industrial/shore-tree.mjs';
import {assembly} from './port-industrial/geometry.mjs';
import {coastalTexture,decodeCoastalGeometry,canLoadCoastal} from './coastal-scans.mjs';
import {portConcreteFinish} from './port-quay.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';

// The route traverses the industrial city in sequence. Keep unplanted ground
// where cargo moves. Planting only accompanies the inhabited office blocks
// and the one fenced staff entrance on the South Exchange.
const streets = [
  {name:'Customs offices', s:[807,862], side:1, offset:13.7, pits:[820.5,841.4,854.7]},
  {name:'Mercantile court', s:[868,939], side:-1, offset:15.4, pits:[882.5,909.4,925.3]},
  {name:'Exchange arcade', s:[954,1037], side:1, offset:15.1, pits:[967.6,988.5,1014.7]},
  {name:'Transit plaza', s:[1031,1091], side:-1, offset:14.5, pits:[1050.4,1062.1,1076.3]},
  {name:'Street side court', s:[1124,1176], side:-1, offset:16.2, pits:[1133.5,1154.7,1168.2]},
  {name:'Postal exchange', s:[1161,1229], side:1, offset:14.2, pits:[1171.7,1190.2,1213.6]},
  {name:'Brokerage row', s:[1231,1306], side:-1, offset:13.9, pits:[1240.3,1262.4,1287.5]},
  {name:'Freight offices', s:[1327,1376], side:1, offset:14.5, pits:[1339.5,1362.7]},
  {name:'South dispatch staff entrance', s:[1542,1593], side:-1, offset:20.0, pits:[1550.3,1574.8,1587.5]}
];

const streetPalette = [0x807e72,0x8d887b,0x928c7d,0x827c73,0x9b9383];

function makeStreet(T,track,groundY,plan,materials) {
  const {name,s:[start,end],offset,side,pits}=plan;
  const center=track.sample((start+end)/2);
  const origin=[center.x,groundY(center.x,center.z),center.z];
  const place=(s,d,above=0)=>{
    const q=track.sample(s);
    const x=q.x+Math.cos(q.yaw)*d*side,z=q.z-Math.sin(q.yaw)*d*side;
    return [x-origin[0],groundY(x,z)-origin[1]+above,z-origin[2]];
  };
  const distance=(x,z)=>{
    const nearest=track.project(origin[0]+x,origin[2]+z);
    const q=track.sample(nearest.s);
    return Math.hypot(q.x-x-origin[0],q.z-z-origin[2])-track.width;
  };
  const kit=assembly(T,materials,{segments:8});
  const plants=[];
  const pathWidth=3.84,totalWidth=4.63;
  const pavementInner=offset-pathWidth*.55;
  const pavementOuter=offset+pathWidth*.45;
  const minimum=Math.min(...[start,(start+end)/2,end].map(s=>{
    const [x,,z]=place(s,pavementInner-.31);
    return distance(x,z);
  }));
  if (minimum < 4.0) return null;

  function patch(s0,s1,d0,d1,y,color,material='concrete') {
    const ring=[place(s0,d0,y),place(s1,d0,y),place(s1,d1,y),place(s0,d1,y)];
    kit.face(material,color,side===1?ring:ring.reverse());
  }
  // Service lanes link the side streets behind the guardrails. The asphalt
  // darkens where trucks turn into the loading throat.
  const laneEdge=offset-5.22, laneRim=pavementInner-.51;
  for (let s=start; s<end; s+=2.25) {
    const b=Math.min(end,s+2.25);
    const ingress=s<start+7||s>end-7||Math.abs((start+end)/2+5.6-s)<3.1;
    const wear=ingress?0x4f504c:0x61635d;
    patch(s,b,laneEdge,laneRim,.029,wear,'service');
    if (!ingress) {
      patch(s,b,laneRim-.146,laneRim-.094,.037,0xa39879,'paint');
      if (Math.floor((s-start)/2.25)%3===2) {
        patch(s,b,laneEdge+.12,laneEdge+.18,.040,0x9c9a85,'paint');
      }
    }
  }
  for (let s=start; s<end; s+=1.91) {
    const b=Math.min(end,s+1.885);
    const c=streetPalette[Math.floor((s-start)/1.91)%streetPalette.length];
    const h=.112;
    // Gaps at side streets carry through the curb and the paving. Divide the
    // path into normal-width walking slabs and a narrower planting margin.
    const drop=(s-start<2.1 || end-s<2.1 || Math.abs((start+end)/2+5.6-s)<2.7);
    const surface=drop?.048:h;
    patch(s,b,pavementInner,pavementOuter,surface,c);
    patch(s,b,pavementInner-.23,pavementInner-.016,surface+.044,0x827c70);
    const kerb=[place(s,pavementInner-.23,-.017),place(b,pavementInner-.23,-.017),
      place(b,pavementInner-.23,surface+.044),place(s,pavementInner-.23,surface+.044)];
    kit.face('concrete',0x6b685f,side===1?kerb:kerb.reverse());
    patch(s,b,pavementOuter+.014,offset+totalWidth*.63,.035,0x635f53,'soil');
    if (Math.floor((s-start)/1.91)%8===0) {
      const rim=[place(s,pavementInner-.45,.023),place(b-.83,pavementInner-.45,.023),
        place(b-.83,pavementInner-.025,.023),place(s,pavementInner-.025,.023)];
      kit.face('iron',0x4a4b47,side===1?rim:rim.reverse());
    }
  }
  for (const [index,s] of pits.entries()) {
    const d=offset+1.51;
    const [x,y,z]=place(s,d,.221);
    const scale=1.16+((index*7+Math.floor(s))%12)*.043;
    const yaw=track.sample(s).yaw;
    if (distance(x,z)<4.8+scale*2.0) continue;
    const sx=.95,sz=1.37;
    const at=(u,dy,v)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*v,y+dy,z+Math.cos(yaw)*v-Math.sin(yaw)*u];
    kit.slab('soil',0x423d33,[x,y-.042,z],[sx*1.98,.21,sz*1.98],[0,yaw,0]);
    for (const p of [-1,1]) {
      kit.beam('concrete',0x8d8272,at(p*sx,-.017,-sz),at(p*sx,-.017,sz),.18,.27);
      kit.beam('concrete',0x827e71,at(-sx,-.017,p*sz),at(sx,-.017,p*sz),.18,.27);
    }
    // Sparse edging reveals the soil. Nearest-tree trunks have protective
    // low tree guards, a wide opening and a distinct rooted collar.
    for (const t of [-1,1]) {
      const px=t*sx*.81,pz=t*sz*.78;
      kit.round('iron',0x72796c,at(px,.056,pz),at(px,.888,pz),.034);
      if (index%3===0) kit.round('iron',0x626b61,at(px,.61,pz),at(-px,.61,pz),.024);
    }
    plants.push({x,y:y+.06,z,scale,yaw:yaw+index*2.39+(s%.67)});
  }
  const model=kit.finish('Meridian / '+name+' paving and planted rain pits');
  model.position.fromArray(origin);
  model.userData.portStreet={name,minimum,plants:plants.length,start,end};
  return {model,origin,plants,lod:null};
}

const FILES={
  far:new URL('./port-industrial/street-tree-far.geo',import.meta.url),
  near:new URL('./port-industrial/street-tree-near.geo',import.meta.url),
  wood:new URL('./port-industrial/street-tree-wood.geo',import.meta.url)
};
const crowns=['port-industrial/street-tree-leaves.webp','port-industrial/street-tree-bark.webp'];
async function readGeo(T,key) {
  const response=await fetch(FILES[key],{priority:'low',signal:AbortSignal.timeout(14000)});
  if (!response.ok) throw Error('Meridian trees '+key+': '+response.status);
  return decodeCoastalGeometry(T,await response.arrayBuffer());
}

// Keep one high-detail canopy patch at a time. All tiers show the same
// trunk and street furniture. Remote patches disappear behind the next block.
export function installMeridianStreets(T,parent,track,groundY,{low=false,loadTextures=false}={}) {
  const materials={
    concrete:portConcreteFinish(T),
    service:new T.MeshStandardMaterial({name:'Exchange / older service asphalt',vertexColors:true,roughness:.92}),
    paint:new T.MeshStandardMaterial({name:'Exchange / service lane markings',vertexColors:true,roughness:.89}),
    soil:new T.MeshStandardMaterial({name:'Exchange / compacted planting soil and dark permeable strips',vertexColors:true,roughness:.97}),
    iron:new T.MeshStandardMaterial({name:'Exchange / oxidized drain and tree pit hardware',vertexColors:true,roughness:.68,metalness:.42})
  };
  const streetsBuilt=streets.map(plan=>makeStreet(T,track,groundY,plan,materials)).filter(Boolean);
  const group=new T.Group();
  group.name='Meridian / Exchange streets and flood drainage';
  for (const street of streetsBuilt) group.add(street.model);
  parent.add(group);
  const bake=()=>{
    if (!loadTextures || !canLoadCoastal() || !streetsBuilt.length) return Promise.resolve(false);
    if (!low) materials.concrete.userData.loadScan().catch(()=>{});
    return Promise.all([
      readGeo(T,'far'),readGeo(T,'wood'),low?null:readGeo(T,'near'),
      coastalTexture(T,crowns[0]),streetAtlas(T,crowns[1]),
      Promise.all([shoreTree(T),streetAtlas(T)]).catch(()=>null)
    ]).then(([far,wood,near,leafMap,barkMap,inner])=>{
      // Sprays follow the same branch-tip survey as the twig-level meshes.
      // Keep a dense inner crown through the near/far leaf transition.
      const crown=inner&&new T.MeshStandardMaterial({
        name:'Meridian / station inner broadleaf clusters',map:inner[1],vertexColors:true,
        alphaTest:.29,alphaToCoverage:!low,side:T.DoubleSide,forceSinglePass:true,
        roughness:.92,envMapIntensity:.34
      });
      if(crown)lightFoliage(T,crown,{center:2.54,spread:1.83,transmission:.19});
      const leaf=new T.MeshStandardMaterial({
        name:'Meridian / greenery from Poly Haven Tree Small 02',
        map:leafMap,alphaTest:.29,alphaToCoverage:true,side:T.DoubleSide,
        roughness:.87,envMapIntensity:.46,forceSinglePass:true
      });
      lightFoliage(T,leaf,{center:2.82,spread:1.30,transmission:.18});
      const barkMaterial=new T.MeshStandardMaterial({name:'Meridian / genuine branch and bark atlas',map:barkMap,roughness:.96,envMapIntensity:.49});
      const pivot=new T.Object3D(), color=new T.Color();
      function trees(label, geo, mat, street, leafPart) {
        const batch=new T.InstancedMesh(geo,mat,street.plants.length);
        batch.name='Meridian / '+label;
        if(!leafPart)registerTrunks(batch);
        for (const [i,{x,y,z,scale,yaw}] of street.plants.entries()) {
          pivot.position.set(x,y,z);pivot.rotation.y=yaw;pivot.scale.set(scale*.94,scale,scale*.94);pivot.updateMatrix();
          batch.setMatrixAt(i,pivot.matrix);
          if (leafPart) batch.setColorAt(i,color.setHex([0xf7f4e8,0xf4fde5,0xdbe7ce][i%3]));
        }
        batch.computeBoundingSphere();
        batch.castShadow=!leafPart||batch.name.endsWith('near broadleaf sprigs');
        batch.receiveShadow=true;
        street.model.add(batch);
        return batch;
      }
      for (const street of streetsBuilt) {
        if (!street.plants.length) continue;
        trees('subdivided woody branch structure',wood,barkMaterial,street,false);
        if(crown)trees('inner branch-tip sprays',inner[0][1],crown,street,true);
        const backup=trees('distant broadleaf sprigs',far,leaf,street,true);
        const close=near?trees('near broadleaf sprigs',near,leaf,street,true):null;
        if (close) close.visible=false;
        street.lod={far:backup,near:close};
      }
      return true;
    }).catch(e=>{console.warn('Optional Meridian street trees unavailable',e);return false;});
  };
  function update(camera) {
    let nearest=null,best=68**2;
    for (const street of streetsBuilt) {
      const [x,,z]=street.origin;
      const d=(camera.x-x)**2+(camera.z-z)**2;
      street.model.visible=d<192**2;
      if (street.lod?.near && d<best) {
        nearest=street;
        best=d;
      }
    }
    for (const street of streetsBuilt) {
      if (!street.lod?.near) continue;
      street.lod.near.visible=street===nearest;
      street.lod.far.visible=street!==nearest;
    }
  }
  return {group,update,ready:bake(),stats:streetsBuilt.map(s=>s.model.userData.portStreet)};
}
