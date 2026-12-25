import {vehicleStream} from '../../assets/cars/geometry-stream.mjs';
import {finishWheelMetal} from '../../assets/cars/tyre-hardware.mjs';

const rimOptions=new Set(['street','track','drift','rally']);
const brakeOptions=new Set(['sport','race']);
const centerLockVehicles=new Set(['gt3','f40']);
const trackSectors={930:5,f40:5,gt3:5,chiron:5,amggt:5,r8:5,gtr:6,svj:7};
const steel=/\b(?:rotor|disc|discs)\b/i;
const rubber=/(?:tyre|tire|tread|scene_-_root\.002)/i;
const wheelAssets=[
  new URL('../../assets/workshop/wheels/wheelset.bin.gz',import.meta.url),
  new URL('../../assets/workshop/wheels/wheelset-low.bin.gz',import.meta.url),
];
const archives=new WeakMap();
const rimFinish={
  street:[0x9b9da1,.82,.27],
  track:[0x889093,.76,.28],
  drift:[0x43474c,.63,.28],
  rally:[0xbdb8aa,.47,.35],
};

function assembleTrackFace(T,archive,model){
  // Fit each spoke design into one shared barrel with a single material draw.
  const barrel=archive.get('track:rim:face');
  const family=Object.hasOwn(trackSectors,model)?model:'gtr';
  const spokes=archive.get('track-'+family+':sector:face');
  if(!spokes)return barrel.clone();
  const repetitions=trackSectors[family];
  const geometry=new T.BufferGeometry();
  const a=barrel.attributes.position,b=spokes.attributes.position;
  const an=barrel.attributes.normal,bn=spokes.attributes.normal;
  const positions=new Float32Array(3*(a.count+b.count*repetitions));
  const normals=new Int16Array(positions.length);
  const indices=new Uint16Array(barrel.index.count+spokes.index.count*repetitions);
  positions.set(a.array);
  normals.set(an.array);
  indices.set(barrel.index.array);
  const q=v=>Math.round(Math.min(32767,Math.max(-32767,v)));
  for(let n=0;n<repetitions;n++){
    const angle=n*2*Math.PI/repetitions,c=Math.cos(angle),s=Math.sin(angle);
    const start=a.count+n*b.count;
    for(let i=0;i<b.count;i++){
      const src=i*3,dst=(start+i)*3;
      positions[dst]=b.array[src];
      positions[dst+1]=b.array[src+1]*c-b.array[src+2]*s;
      positions[dst+2]=b.array[src+1]*s+b.array[src+2]*c;
      normals[dst]=bn.array[src];
      normals[dst+1]=q(bn.array[src+1]*c-bn.array[src+2]*s);
      normals[dst+2]=q(bn.array[src+1]*s+bn.array[src+2]*c);
    }
    const offset=barrel.index.count+n*spokes.index.count;
    for(let i=0;i<spokes.index.count;i++)indices[offset+i]=spokes.index.getX(i)+start;
  }
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3,true));
  geometry.setIndex(new T.BufferAttribute(indices,1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function readArchive(T, source) {
  const decoder=new TextDecoder(),view=new DataView(source.buffer,source.byteOffset,source.byteLength);
  if(view.getUint32(0)!==0x43475731)throw new Error('Invalid workshop wheel archive');
  const count=view.getUint16(4,true),meshes=new Map();
  let offset=6;
  for(let i=0;i<count;i++){
    const letters=view.getUint8(offset),vertices=view.getUint32(offset+1,true),indices=view.getUint32(offset+5,true);
    offset+=9;
    const name=decoder.decode(source.subarray(offset,offset+letters));
    offset+=letters;
    if(!vertices||vertices>65535||indices%3||offset+12*vertices+2*indices>source.length||meshes.has(name)){
      throw new Error('Invalid workshop wheel primitive '+name);
    }
    const positions=new Float32Array(vertices*3),normals=new Int16Array(vertices*3),triangles=new Uint16Array(indices);
    for(let v=0;v<vertices;v++,offset+=12){
      for(let axis=0;axis<3;axis++){
        positions[3*v+axis]=view.getInt16(offset+2*axis,true)/16384;
        normals[3*v+axis]=view.getInt16(offset+2*axis+6,true);
      }
    }
    for(let j=0;j<indices;j++,offset+=2){
      const vertex=view.getUint16(offset,true);
      if(vertex>=vertices)throw new Error('Invalid workshop wheel index');
      triangles[j]=vertex;
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));
    geometry.setAttribute('normal',new T.BufferAttribute(normals,3,true));
    geometry.setIndex(new T.BufferAttribute(triangles,1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    meshes.set(name,geometry);
  }
  if(offset!==source.length)throw new Error('Unexpected bytes in workshop wheel archive');
  return meshes;
}

function loadArchive(T,low){
  if(!archives.has(T))archives.set(T,[]);
  const renderer=archives.get(T),tier=low?1:0;
  return renderer[tier]??=(async()=>{
    const data=await vehicleStream(wheelAssets[tier],4*1024*1024);
    return readArchive(T,data);
  })().catch(error=>{
    renderer[tier]=null;
    throw error;
  });
}

function measure(meshes,T) {
  let radius=0;
  const bounds=new T.Box3(),at=new T.Vector3();
  for(const mesh of meshes){
    mesh.updateMatrix();
    const points=mesh.geometry.attributes.position;
    for(let i=0;i<points.count;i++){
      at.fromBufferAttribute(points,i).applyMatrix4(mesh.matrix);
      radius=Math.max(radius,Math.hypot(at.y,at.z));
      bounds.expandByPoint(at);
    }
  }
  return {radius,bounds};
}

function originalWheel(T,pivot) {
  const spin=pivot.getObjectByName(pivot.name.split(' | ')[0]+' | spin');
  const fixed=pivot.getObjectByName(pivot.name.split(' | ')[0]+' | stationary caliper');
  if(!spin||!fixed)throw new Error('Workshop wheel carrier is incomplete');
  const moving=spin.children.filter(o=>o.isMesh);
  const tyre=moving.find(o=>rubber.test(o.name));
  const rotors=moving.filter(o=>steel.test(o.name));
  const rims=moving.filter(o=>o!==tyre&&!rotors.includes(o));
  const calipers=fixed.children.filter(o=>o.isMesh);
  if(!tyre||!rims.length)throw new Error('The original wheel has no separate rim and tyre');
  const {radius,bounds}=measure([tyre],T);
  const {radius:bead}=measure([rims[0]],T);
  const centerX=(bounds.min.x+bounds.max.x)*.5;
  const breadth=bounds.max.x-bounds.min.x;
  const front=pivot.position.z>0;
  const side=Math.sign(pivot.position.x)*Math.sign(Math.cos(spin.parent.rotation.y));
  const fixedCenter=calipers.length?measure(calipers,T).bounds.getCenter(new T.Vector3()):new T.Vector3();
  const caliperAngle=Math.hypot(fixedCenter.y,fixedCenter.z)>.046?
    Math.atan2(fixedCenter.z,fixedCenter.y):(front?-1.02:1.13);
  // A few donor wheel meshes include a small flange beyond the tyre bead.
  const beadRadius=Math.min(bead,radius*.859);
  if(!(radius>.20&&breadth>.17&&beadRadius>radius*.56))throw new Error('Workshop wheel dimensions are unavailable');
  return {pivot,spin,fixed,tyre,rotors,rims,calipers,radius,beadRadius,centerX,breadth,side,front,caliperAngle,
    stock:new Map([...moving,...calipers].map(mesh=>[mesh,{
      visible:mesh.visible,paint:mesh.userData.workshopPaint,
    }]))};
}

function wrap930Rubber(T,fitted,source,handedness) {
  const {position:profile}=source.attributes;
  const {position,normal}=fitted.attributes;
  const mapped=new Map(),positions=[],normals=[],uv=[],triangles=[];
  const indices=fitted.index.array;
  for(let i=0;i<indices.length;i+=3){
    const face=[indices[i],indices[i+1],indices[i+2]];
    const across=face.map(index=>profile.getX(index));
    const radii=face.map(index=>Math.hypot(profile.getY(index),profile.getZ(index)));
    const tread=Math.max(...across.map(Math.abs))<.456&&Math.min(...radii)>.86;
    const flank=Math.sign(across[0]+across[1]+across[2])*handedness||handedness;
    let angle=[];
    let chart=flank>0?'positive flank':'negative flank';
    if(tread){
      angle=face.map(index=>Math.atan2(profile.getZ(index),profile.getY(index))/Math.PI);
      // Two repeats of the interior tread strip. Unwrap the triangle at
      // the angular seam so it cannot sample through the surrounding atlas.
      if(Math.max(...angle)-Math.min(...angle)>1)angle=angle.map(value=>value<0?value+2:value);
      chart=Math.floor((Math.max(...angle)+Math.min(...angle))*.5);
    }
    for(const [j,index] of face.entries()){
      const key=chart+':'+index;
      if(!mapped.has(key)){
        mapped.set(key,positions.length/3);
        positions.push(position.getX(index),position.getY(index),position.getZ(index));
        normals.push(normal.getX(index),normal.getY(index),normal.getZ(index));
        if(tread){
          uv.push(.228+.556*T.MathUtils.clamp((across[j]+.453)/.906,0,1),.282+.440*(angle[j]-chart));
        }else{
          const radius=radii[j],ring=.385+.108*T.MathUtils.clamp((radius-.72)/.23,0,1);
          uv.push(.5+ring*profile.getY(index)/radius,.5+flank*ring*profile.getZ(index)/radius);
        }
      }
      triangles.push(mapped.get(key));
    }
  }
  fitted.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  fitted.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  fitted.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  fitted.setIndex(triangles);
}

function mountedTyre(T,source,wheel,bead,wrapAtlas) {
  const {position,normal}=source.attributes;
  const fitted=new T.BufferGeometry();
  const vertices=new Float32Array(position.count*3);
  const normals=new Float32Array(position.count*3);
  const section=(wheel.radius-bead)/.28;
  for(let i=0;i<position.count;i++){
    const offset=i*3,sy=position.getY(i),sz=position.getZ(i),r=Math.hypot(sy,sz);
    const u=sy/r,v=sz/r,newRadius=bead+(r-.72)*section;
    vertices[offset]=wheel.centerX+wheel.side*wheel.breadth*position.getX(i);
    vertices[offset+1]=u*newRadius;
    vertices[offset+2]=v*newRadius;
    // Transform the normal in the axial, radial and tangential directions to
    // preserve sidewall curvature after fitting a different section height.
    const ny=normal.getY(i),nz=normal.getZ(i),a=(ny*u+nz*v)/section,b=(-ny*v+nz*u)*r/newRadius;
    const x=normal.getX(i)*wheel.side/wheel.breadth,y=u*a-v*b,z=v*a+u*b;
    const k=1/Math.hypot(x,y,z);
    normals[offset]=x*k;
    normals[offset+1]=y*k;
    normals[offset+2]=z*k;
  }
  fitted.setAttribute('position',new T.BufferAttribute(vertices,3));
  fitted.setAttribute('normal',new T.BufferAttribute(normals,3));
  if(wheel.side>0){
    fitted.setIndex(source.index);
  }else{
    const indices=source.index.array.slice();
    for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
    fitted.setIndex(new T.BufferAttribute(indices,1));
  }
  if(wrapAtlas)wrap930Rubber(T,fitted,source,wheel.side);
  const stockFlex=wheel.tyre.geometry.attributes.coastWheelIndex;
  if(stockFlex)fitted.setAttribute('coastWheelIndex',
    new T.BufferAttribute(new Uint8Array(fitted.attributes.position.count).fill(stockFlex.getX(0)),1));
  fitted.computeBoundingBox();
  fitted.computeBoundingSphere();
  fitted.boundingSphere.radius+=.012;
  return fitted;
}

function metal(T,name,color,metalness,roughness){
  return new T.MeshStandardMaterial({name,color,metalness,roughness,envMapIntensity:.69});
}

function workshopMaterials(T,{alloyColor,caliperColor}){
  const materials=new Map();
  function use(key,color,metalness,roughness,finish){
    if(!materials.has(key)){
      const surface=metal(T,key,color,metalness,roughness);
      materials.set(key,finish?finishWheelMetal(surface,finish,'1.0',finish==='steel'||finish==='ceramic'?'0.72':'0.48'):surface);
    }
    return materials.get(key);
  }
  function discFinish(style){
    const key={period:'Plain cast-iron disc',sport:'Ground vented steel disc',race:'Machined carbon-ceramic disc'}[style];
    return style==='race'?use(key,0x797a73,.29,.63,'ceramic'):use(key,0x8d8c87,.78,.39,'steel');
  }
  return {
    rim:(style,part,lock)=>{
      if(part==='face'){
        const [color,metalness,roughness]=rimFinish[style];
        return use(style+' cast alloy',style==='track'?alloyColor??color:color,metalness,roughness,'face');
      }
      if(part==='lip'){
        const color=style==='drift'?0xc4c2be:style==='rally'?0xb5ae9b:0xa2a6a8;
        return use(style+' machined rim lip',color,.86,.274,'lip');
      }
      if(part==='hub')return use(lock?'Centre-lock drive collar':'Recessed centre cap',0x34373b,.75,.38,'hat');
      if(lock==='gt3')return use('Milled graphite centre-lock nut',0x41464d,.87,.31,'hat');
      if(lock==='f40')return use('Machined centre-lock nut',0xa4a7aa,.86,.29);
      return use('Heat-treated lug steel',0xbcbcb6,.83,.25);
    },
    brake:(style,part,trackRim)=>{
      if(part==='disc')return discFinish(style);
      if(part==='hat')return use('Anodised floating hat',0x2a2c2c,.65,.49,'hat');
      if(part==='caliper'&&style==='period')return use('Natural cast-metal caliper',0x828485,.49,.45);
      if(part==='caliper'&&trackRim&&caliperColor!==undefined)return use(
        'Performance caliper in factory finish',caliperColor,.34,.34);
      if(part==='caliper')return style==='race'?use('Yellow six-piston caliper',0xe2ad2e,.32,.32):
        use('Coral four-piston caliper',0xc23d26,.38,.31);
      return use('Brake retaining pins',0xa7a9a5,.78,.36);
    },
    dispose:()=>{for(const material of materials.values())material.dispose();},
  };
}

/**
 * Attach replacement rims and brakes to the existing steering knuckles. The
 * tyre keeps the stock material/flex slot; only its fitted cage is replaced.
 */
export async function createWheels(T,car,carId,{low=false}={}){
  const root=car?.root??car;
  if(!root?.isObject3D)throw new Error('Workshop wheel installation needs the live car');
  const pivots=[];
  root.traverse(o=>{if(o.name.endsWith(' steering pivot'))pivots.push(o);});
  if(pivots.length!==4)throw new Error('Workshop wheel installation needs four live pivots for '+carId);
  const corners=pivots.map(pivot=>originalWheel(T,pivot));
  const archive=await loadArchive(T,low);
  const factory=corners[0];
  const stockRim=factory.rims.find(o=>/forged|alloy|fuchs|rim/i.test(o.name))??factory.rims[0];
  const material=workshopMaterials(T,{
    alloyColor:stockRim?.material.color?.getHex(),
    caliperColor:factory.calipers[0]?.material.color?.getHex(),
  });
  let trackFace=null;
  let mounted=[], current='', closed=false;
  for(const wheel of corners)for(const rim of wheel.rims)rim.userData.workshopPaint='wheels';

  function mesh(name,key,surface,group,wheelPart,custom=null,disposeGeometry=!!custom){
    const geometry=custom??archive.get(key);
    if(!geometry)throw new Error('Missing workshop wheel part '+key);
    const object=new T.Mesh(geometry,surface);
    object.name=name;
    object.userData.workshopPart=wheelPart;
    object.receiveShadow=true;
    object.castShadow=wheelPart==='rim'||wheelPart==='tyre';
    group.add(object);
    mounted.push([object,disposeGeometry?custom:null]);
    return object;
  }

  function clear(){
    for(const [mesh,ownedGeometry] of mounted){
      mesh.removeFromParent();
      ownedGeometry?.dispose();
    }
    mounted=[];
    for(const wheel of corners)for(const [part,state] of wheel.stock)part.visible=state.visible;
  }

  function update(build={}){
    if(closed)return;
    const {rims,tires,brakes}=build??{};
    const rim=rimOptions.has(rims)?rims:'stock',tyre=rimOptions.has(tires)?tires:'stock';
    const brake=brakeOptions.has(brakes)?brakes:'stock';
    const key=rim+'/'+tyre+'/'+brake;
    if(key===current)return;
    clear();
    const trackRim=rim==='track';
    const lock=trackRim&&centerLockVehicles.has(carId)&&archive.has(carId+'-lock:rim:hub')?carId:null;
    if(trackRim)trackFace??=assembleTrackFace(T,archive,carId);
    for(const wheel of corners){
      const {spin,fixed,side,centerX,breadth}=wheel;
      const bead=rim==='rally'&&tyre==='rally'?wheel.beadRadius*.965:wheel.beadRadius;
      if(rim!=='stock'){
        for(const part of wheel.rims)part.visible=false;
        for(const part of ['face','lip','hub','bolts']){
          const hardware=lock&&(part==='hub'||part==='bolts');
          const label=hardware&&part==='bolts'?'centre-lock nut':part;
          const object=mesh(rim+' / '+label,(hardware?lock+'-lock':rim)+':rim:'+part,
            material.rim(rim,part,lock),spin,'rim',trackRim&&part==='face'?trackFace:null,false);
          object.position.x=centerX;
          object.scale.set(side*breadth,bead,bead);
          object.castShadow=part==='face'||part==='lip';
          if(part==='face')object.userData.workshopPaint='wheels';
        }
      }
      if(tyre!=='stock'){
        wheel.tyre.visible=false;
        const source=archive.get(tyre+':tyre:rubber');
        const geometry=mountedTyre(T,source,wheel,bead,carId==='930');
        const object=mesh(tyre+' / casing and tread',null,wheel.tyre.material,spin,'tyre',geometry);
        object.customDepthMaterial=wheel.tyre.customDepthMaterial;
      }
      // The period donor encloses a simplified brake assembly in the
      // original Fuchs wheel mesh. Provide the missing hardware only when
      // an open rim replaces it and the selected brake grade remains stock.
      const periodBrake=carId==='930'&&rim!=='stock'&&brake==='stock'&&!wheel.rotors.length&&!wheel.calipers.length;
      const brakeStyle=periodBrake?'period':brake;
      if(brakeStyle!=='stock'){
        for(const part of [...wheel.rotors,...wheel.calipers])part.visible=false;
        const diameterRatio=brakeStyle==='race'?.824:brakeStyle==='sport'?.777:.749;
        const rotorSize=Math.min(wheel.radius*.70,bead*diameterRatio)*(wheel.front?1:.94);
        const axleX=centerX+side*breadth*(wheel.front?.060:.052);
        const discWidth=Math.max(.049,Math.min(.073,breadth*.253));
        for(const part of ['disc','hat','caliper','fittings']){
          const turning=part==='disc'||part==='hat';
          const object=mesh(brakeStyle+' / '+part,brakeStyle+':brake:'+part,material.brake(brakeStyle,part,trackRim),
            turning?spin:fixed,turning?'rotor':'caliper');
          object.position.x=axleX;
          object.scale.set(side*discWidth,rotorSize,rotorSize);
          if(!turning)object.rotation.x=wheel.caliperAngle;
          if(part==='caliper')object.userData.workshopPaint='calipers';
        }
      }
    }
    current=key;
  }

  function dispose(){
    if(closed)return;
    closed=true;
    clear();
    trackFace?.dispose();
    material.dispose();
    for(const wheel of corners)for(const [part,state] of wheel.stock){
      if(state.paint===undefined)delete part.userData.workshopPaint;
      else part.userData.workshopPaint=state.paint;
    }
  }
  return {update,dispose};
}
