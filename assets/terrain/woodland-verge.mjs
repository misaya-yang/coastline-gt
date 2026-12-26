// Route-local shoulder plants from the bundled Poly Haven grass scan.
// Generate in short sectors and keep only nearby grass in the draw list.
import {coastalTexture,canLoadCoastal,decodeCoastalGeometry} from './coastal-scans.mjs';
import {forestHabitat} from './forest-habitat.mjs';
import {alderNeedles} from './alder-conifers.mjs';
import {clearHarunaPlanting} from './haruna-flora/reserves.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';

const CELL = 24;
const smooth = (a,b,x) => {const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const leafTints = [0x839373,0xa5a284,0x6d8465,0x909c72,0xa19c79,0x768c69];
const regeneration=[
  // Distances and heights vary by stand age. Leaving gaps preserves the mill
  // clearing, creek, logged meadows and the sightline into each corner.
  [336,1,19,21,31,1.5],[411,-1,27,20,34,2.1],[529,1,32,35,27,2.8],
  [816,1,24,28,33,2.6],[1016,-1,30,28,35,1.8],[1257,1,31,34,28,2.2],
  [1510,-1,34,24,33,2.5],[1668,1,23,32,36,1.5],
  [1801,-1,26,24,41,2.8],[1844,-1,29,37,45,3.0],[1886,-1,22,28,32,2.4],
  [1923,-1,42,41,31,3.3],[1966,-1,24,26,33,1.7],[2018,-1,35,33,34,3.5],
  [1869,1,19,22,21,1.4],[1950,1,27,23,25,2.2]
];

export function woodlandUnderstoryRows({id,track,datum,surface,landmarks},sector){
  const saplings=[],ferns=[];
  if(id!=='forest')return {saplings,ferns};
  let state=734291+sector*253329;
  const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const trees=[];
  for(const [station,side,depth,across,along,age] of regeneration){
    if(Math.floor(station/96)!==sector)continue;
    // Two or three recruits and short clusters per canopy gap, irregularly
    // fanning across the slope from the roadside belt into the mature stand.
    const sides=[-1,.18,.84];
    for(let colony=0;colony<sides.length;colony++){
      const s=station+sides[colony]*along*.47+(rnd()-.5)*9;
      const d0=depth+across*(.36*colony-.28)+(rnd()-.5)*5;
      for(let k=0;k<14;k++){
        const a=k*2.39996+colony+.65*rnd(),r=(k<4?1.1+2.2*rnd():2.4+5.7*rnd());
        const p=track.sample(s+r*Math.cos(a)),dev=side*(d0+r*Math.sin(a));
        const x=p.x+Math.cos(p.yaw)*dev,z=p.z-Math.sin(p.yaw)*dev;
        const crease=24*Math.sin(x*.0107)-27*Math.sin(x*.0041)+28;
        if(datum.near(x,z).d<track.width+3.9||Math.abs(z-crease)<7.8)continue;
        const mill=landmarks?.sawmill;
        if(mill&&Math.hypot(x-mill.x,z-mill.z)<21)continue;
        const sx=(surface(x+.7,z)-surface(x-.7,z))/1.4,sz=(surface(x,z+.7)-surface(x,z-.7))/1.4;
        const slope=Math.hypot(sx,sz),baseY=surface(x,z);
        if(slope>.99||baseY>145)continue;
        if(k<4){
          const returnBank=station>=1886&&side<0;
          const juvenileAge=.69+1.20*rnd();
          const spread=returnBank?.75+.38*Math.sin(k*4.192+colony*1.25+station):1;
          const h=age*juvenileAge*(colony===2?1.13:.83)*spread;
          if(trees.some(t=>Math.hypot(x-t.x,z-t.z)<Math.max(2.2,h*.38)))continue;
          const y=Math.min(baseY,surface(x+.21,z),surface(x-.21,z),surface(x,z+.21),surface(x,z-.21))-.078;
          const palette=returnBank?[0x819071,0x929980,0x75866c,0x697f65]:[0xa4b79a,0xd2d2b6,0xa6b497,0x829887];
          const row={x,y,z,h,width:(colony===0?1.18:.80)+.44*rnd(),
            tint:palette[Math.floor(rnd()*4)],angle:rnd()*2*Math.PI,slopeX:0,slopeZ:0};
          if(returnBank&&k===3&&colony!==1)continue;
          saplings.push(row);trees.push(row);
        }else if(k%3!==1){
          // A few oversized fronds in moist hollows and small juvenile ferns
          // near the higher, sunny margins. Existing local scan supplies leaves.
          ferns.push({x,y:baseY-.032,z,size:(1.20-.2*colony)*(.43+.70*rnd()),
            tint:leafTints[Math.floor(rnd()*leafTints.length)],angle:rnd()*2*Math.PI,slopeX:sx,slopeZ:sz});
        }
      }
    }
  }
  return {saplings,ferns};
}

export function saplingGeometry(T){
  const p=[],uv=[],colors=[],part=[],idx=[],tau=2*Math.PI;
  function point(x,y,z,type,u,v,shade){
    const k=p.length/3;p.push(x+.035*y*y,y,z+.022*y*y);uv.push(u,v);part.push(type);
    colors.push(shade*(type===0?.38:.74),shade*(type===0?.31:1),shade*(type===0?.23:.64));
    return k;
  }
  function tier(lower,upper){
    for(let i=0;i<lower.length;i++){
      const j=(i+1)%lower.length;idx.push(lower[i],upper[i],lower[j],lower[j],upper[i],upper[j]);
    }
  }
  let trunk=null;
  for(const [y,r] of [[-.066,.034],[.18,.021],[.49,.011],[.80,.003]]){
    const ring=Array.from({length:4},(_,i)=>{
      const a=i*tau/4;return point(r*Math.cos(a),y,r*Math.sin(a),0,0,0,.44+.11*Math.cos(a));
    });
    if(trunk)tier(trunk,ring);
    trunk=ring;
  }
  // A single irregular core through the juvenile tree. Its lee face
  // fills out across several years of growth. The tips grow through it,
  // breaking up the outline without forming a stack of solid cones.
  const bands=[[.132,.119],[.221,.244],[.344,.233],[.455,.214],
    [.574,.189],[.706,.137],[.809,.111],[.927,.042]];
  const foot=point(0,.101,0,1,.26,.15,.46);
  let previous;
  for(const [i,[y,radius]] of bands.entries()){
    const band=[];
    for(let j=0;j<5;j++){
      const a=tau*j/5+.09*i+.13*Math.sin(i*2.1+j);
      const wind=.86+.14*Math.cos(a-.83);
      const r=radius*(1+.23*Math.sin(i*2.4-j*3.8))*wind;
      const lift=.023*Math.sin(4*a+i*.79);
      band.push(point(r*Math.cos(a),y+lift,r*Math.sin(a),1,(a/tau+.14)%1,y,.49+.32*y+.11*Math.cos(2*a)));
    }
    if(previous)tier(previous,band);
    else for(let j=0;j<5;j++)idx.push(foot,band[j],band[(j+1)%5]);
    previous=band;
  }
  const tip=point(.007,.998,.012,1,.69,.93,.97);
  for(let j=0;j<5;j++)idx.push(tip,previous[(j+1)%5],previous[j]);
  // Both outer vanes are bent around the shoot's central rib. Their
  // slopes and bearing vary up the stem and at each branch crotch.
  for(let k=0;k<18;k++){
    const t=k/17,a=k*2.39996+.37*Math.sin(4.2*k),cs=Math.cos(a),sn=Math.sin(a);
    const y=.224+.682*t+.056*Math.sin(k*3.7);
    const reach=(.42-.30*t**1.4)*(.93+.13*Math.cos(1.44*k));
    const pitch=-.15+.57*t+.29*Math.sin(k*2.7);
    const turn=.44*Math.cos(k*2.04),tile=k%2,first=p.length/3;
    for(const u of [0,1])for(const v of [-1,0,1]){
      const r=reach*(.08+.98*u);
      const w=v*reach*(.48+.11*u);
      const h=y+pitch*r+w*turn-Math.abs(w)*(.34+.27*u);
      point(cs*r-sn*w,h,sn*r+cs*w,2,(tile+.5+.465*v)*.5,.033+.923*u,.78+.25*u);
    }
    idx.push(first,first+3,first+4,first,first+4,first+1,first+1,first+4,first+5,first+1,first+5,first+2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('saplingPart',new T.Float32BufferAttribute(part,1));
  g.setIndex(idx);g.computeVertexNormals();return g;
}

export function saplingMaterial(T,map){
  const m=new T.MeshLambertMaterial({map,vertexColors:true,alphaTest:.23,side:T.DoubleSide});
  m.customProgramCacheKey=()=> 'alder-juvenile-sprays';
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float saplingPart;varying float youngPart;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      youngPart=saplingPart;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float youngPart;')
      .replace('#include <map_fragment>',`
      vec4 spruce=texture2D(map,vMapUv);
      if(youngPart>.5){
        // The photo is already decoded to scene-linear diffuse colour.
        // Only the youngest shoots transmit enough light to read brighter.
        vec3 core=mix(vec3(.144,.187,.106),spruce.rgb*1.45,.57*spruce.a);
        diffuseColor.rgb*=youngPart>1.5?spruce.rgb*1.78:core;
        if(youngPart>1.5)diffuseColor.a*=spruce.a;
      }else diffuseColor.rgb*=vec3(.24,.18,.13);`);
  };
  lightFoliage(T,m,{center:.21,spread:1.37,transmission:.28});
  return m;
}

export function woodlandVergeRows({id,track,datum,surface,landmarks}, sector) {
  let seed = (sector+1)*64591+(id==='akina'?9831:15947);
  const random = () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const rows = [];
  const start = CELL*sector, stop = Math.min(start+CELL,track.length);
  for (let along=start;along<stop;along+=.88) {
    for (const side of [-1,1]) for(let band=0;band<2;band++){
      const s = Math.min(stop-.03,along+random()*.84), p=track.sample(s);
      const breathing=.63+.34*Math.sin(s*.119+side*3.14)+.22*Math.sin(s*.372+side*1.91);
      if(random()>(band===0?.32+.49*breathing:.14+.48*breathing))continue;
      const d = side*(track.width+(band===0?1.72+random()*2.44:3.95+random()**1.35*6.4));
      if(id==='akina'&&!clearHarunaPlanting(s,d,.34))continue;
      const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
      if(datum.near(x,z).d<track.width+1.58)continue;
      const mill=landmarks?.sawmill;
      if(mill&&Math.hypot(x-mill.x,z-mill.z)<16)continue;
      const slopeX=(surface(x+.5,z)-surface(x-.5,z));
      const slopeZ=(surface(x,z+.5)-surface(x,z-.5));
      const slope=Math.hypot(slopeX,slopeZ);
      if(slope>1.20 || (id==='forest'&&Math.abs(z-(24*Math.sin(x*.0107)-27*Math.sin(x*.0041)+28))<5.6))continue;
      const h=(band===0?.23:.31)+random()**1.7*(band===0?.23:.27);
      const width=(band===0?.52:.81)+.66*random();
      const y=surface(x,z)-.025;
      const tint=leafTints[Math.floor(random()*leafTints.length)];
      rows.push({x,y,z,h,width,tint,angle:random()*Math.PI*2,slopeX,slopeZ});
    }
  }
  return rows;
}

export function woodlandFloorRows({id,track,datum,surface,landmarks}, sector){
  let seed=81469+(sector+1)*2719;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const rows={ferns:[],stones:[]};
  const stop=Math.min((sector+1)*CELL,track.length);
  for(const side of [-1,1]){
    const station=Math.min(stop-.03,sector*CELL+6+14*rnd());
    const p=track.sample(station),lat=side*(track.width+5.8+5.5*rnd());
    const x0=p.x+Math.cos(p.yaw)*lat,z0=p.z-Math.sin(p.yaw)*lat;
    const wood=id==='forest'?forestHabitat(station,track.length,side,x0,z0).density:.46+.29*Math.sin(station*.074+side);
    if(wood<.24||rnd()>.46+wood*.58)continue;
    const count=wood>.54?5:3;
    for(let i=0;i<count;i++){
      const a=2.399*i+rnd()*.9,rad=i===0?.15:.55+1.2*rnd();
      const x=x0+rad*Math.cos(a),z=z0+rad*Math.sin(a);
      if(datum.near(x,z).d<track.width+3.7)continue;
      if(id==='akina'&&!clearHarunaPlanting(station,lat,rad+.75))continue;
      if(landmarks?.sawmill&&Math.hypot(x-landmarks.sawmill.x,z-landmarks.sawmill.z)<16)continue;
      const creek=24*Math.sin(x*.0107)-27*Math.sin(x*.0041)+28;
      if(id==='forest'&&Math.abs(z-creek)<5.6)continue;
      const slopeX=surface(x+.45,z)-surface(x-.45,z),slopeZ=surface(x,z+.45)-surface(x,z-.45);
      const rock=i===0||i===3&&wood<.59;
      if(Math.hypot(slopeX,slopeZ)>(rock?1.37:1.01))continue;
      const size=rock?.48+.64*rnd():.22+.27*rnd();
      const y=surface(x,z)-(rock?.13:.018);
      const tint=rock?(i===0?0xc2c2a9:0xb4b9a8):leafTints[Math.floor(rnd()*leafTints.length)];
      rows[rock?'stones':'ferns'].push({x,y,z,size,tint,slopeX,slopeZ,angle:rnd()*2*Math.PI});
    }
  }
  return rows;
}

export function installWoodlandVerge(T,parent,{id,track,datum,groundY,landmarks}){
  const group=new T.Group();
  group.name=id+' / graduated scanned grass';
  parent.add(group);
  const tiles=[], last=new T.Vector2(Infinity,Infinity);
  let recent=null;
  function update(camera){
    recent=camera?.position;
    if(!recent||last.distanceToSquared({x:recent.x,y:recent.z})<4)return;
    last.set(recent.x,recent.z);
    for(const {mesh,range} of tiles){
      const b=mesh.boundingSphere;
      mesh.visible=(b.center.x-last.x)**2+(b.center.z-last.y)**2<(range+b.radius)**2;
    }
  }
  const ready=canLoadCoastal()?(async()=>{
    const fetchGeo=path=>fetch(new URL(path,import.meta.url),{signal:AbortSignal.timeout(18000)})
      .then(r=>r.ok?r.arrayBuffer():Promise.reject(Error('Woodland scan HTTP '+r.status)));
    const [raw,map,fRaw,fMap,sRaw,sMap,sNormal]=await Promise.all([
      fetchGeo('./grass-tall.geo'),coastalTexture(T,'verge-grass.webp'),
      fetchGeo('./regions/akina-fern.geo'),coastalTexture(T,'regions/akina-fern-color.webp'),
      fetchGeo('./regions/akina-moss-a.geo'),coastalTexture(T,'regions/akina-moss-color.webp'),
      coastalTexture(T,'regions/akina-moss-normal.webp',false)
    ]);
    const g=decodeCoastalGeometry(T,raw), mid=g.boundingBox.getCenter(new T.Vector3()), size=g.boundingBox.getSize(new T.Vector3());
    g.translate(-mid.x,-g.boundingBox.min.y,-mid.z);
    // The source is tall relative to its footprint. An axis-by-axis fit to a
    // cube turned its fine blades into broad, flat triangles beside the camera.
    g.scale(1/size.y,1/size.y,1/size.y);
    const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.32,alphaToCoverage:true,emissive:id==='akina'?0x293d2c:0x263321,emissiveIntensity:id==='akina'?.19:.09});
    // Fade by each rooted clump's position before dropping its whole sector.
    mat.customProgramCacheKey=()=> 'woodland-grass-distance';
    mat.onBeforeCompile=s=>{
      s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 grassRoot=(modelMatrix*instanceMatrix[3]).xyz;
        transformed *= 1.-smoothstep(16.,24.,length(grassRoot.xz-cameraPosition.xz));
      `);
    };
    const fern=decodeCoastalGeometry(T,fRaw),stone=decodeCoastalGeometry(T,sRaw);
    for(const [mesh,baseByHeight] of [[fern,true],[stone,false]]){
      const box=mesh.boundingBox,midpoint=box.getCenter(new T.Vector3()),span=box.getSize(new T.Vector3());
      const unit=baseByHeight?span.y:Math.max(span.x,span.z);
      mesh.translate(-midpoint.x,-box.min.y,-midpoint.z);
      mesh.scale(1/unit,1/unit,1/unit);
    }
    const fMat = new T.MeshLambertMaterial({map:fMap,side:T.DoubleSide,alphaTest:.29,alphaToCoverage:true,emissive:0x25372c,emissiveIntensity:id==='akina'?.137:.05});
    const sMat = new T.MeshStandardMaterial({map:sMap,normalMap:sNormal,roughness:.94,normalScale:new T.Vector2(.63,.63),envMapIntensity:.37});
    const surface=groundY.rendered||groundY,pose=new T.Object3D(),normal=new T.Vector3(),up=new T.Vector3(0,1,0),twist=new T.Quaternion(),c=new T.Color();
    const addTile=(geometry,material,rows,tag,sector,range,kind='uniform')=>{
      if(!rows.length)return;
      const mesh=new T.InstancedMesh(geometry,material,rows.length);
      mesh.name=group.name+' / '+tag+' '+sector;
      mesh.receiveShadow=true;
      rows.forEach(({x,y,z,h,width,size,tint,angle,slopeX,slopeZ},i)=>{
        pose.position.set(x,y,z);
        normal.set(-.52*slopeX,1,-.52*slopeZ).normalize();
        pose.quaternion.setFromUnitVectors(up,normal).multiply(twist.setFromAxisAngle(up,angle));
        if(kind==='sapling')pose.scale.set(h*width,h,h*(1.19-.24*width));
        else if(kind==='grass')pose.scale.set(h*(.92+.37*width),h,h*(.91+.18*smooth(0,.8,Math.abs(slopeZ))));
        else pose.scale.set(size,size,size);
        pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);
        mesh.setColorAt(i,c.setHex(tint));
      });
      mesh.computeBoundingSphere();
      mesh.visible=false;
      tiles.push({mesh,range});
      group.add(mesh);
    };
    for(let sector=0;sector*CELL<track.length;sector++){
      if(sector%9===0&&typeof window!=='undefined')await new Promise(resolve=>setTimeout(resolve,0));
      const context={id,track,datum,surface,landmarks},floor=woodlandFloorRows(context,sector);
      addTile(g,mat,woodlandVergeRows(context,sector),'grass',sector,24,'grass');
      addTile(fern,fMat,floor.ferns,'fern',sector,51);
      addTile(stone,sMat,floor.stones,'moss stone',sector,60);
    }
    if(id==='forest'){
      const needles=alderNeedles(T),leaf=saplingGeometry(T);
      const m=saplingMaterial(T,needles.preview);
      const context={id,track,datum,surface,landmarks},occupied=new Set(regeneration.map(([s])=>Math.floor(s/96)));
      const counts={ferns:0,saplings:0,draws:0};
      for(const sector of occupied){
        const rows=woodlandUnderstoryRows(context,sector);
        addTile(leaf,m,rows.saplings,'young hillside cedar',sector,143,'sapling');
        addTile(fern,fMat,rows.ferns,'woodland fern colony',sector,78);
        counts.ferns+=rows.ferns.length;counts.saplings+=rows.saplings.length;
        counts.draws+=Number(rows.saplings.length>0)+Number(rows.ferns.length>0);
      }
      group.userData.understory=counts;
      if(needles.photo)await needles.photo.then(photo=>{if(photo){m.map=photo;m.needsUpdate=true;}});
    }
    const cam=recent;
    last.set(Infinity,Infinity);
    if(cam)update({position:cam});
  })().catch(e=>console.warn('Optional woodland grass unavailable',e)):Promise.resolve();
  return {update,ready,group};
}
