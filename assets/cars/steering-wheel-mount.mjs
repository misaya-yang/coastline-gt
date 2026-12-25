import {cabinIslands,cabinSubset} from './cabin-mesh-kit.mjs';
import {cabinSurface} from './optical-materials.mjs';

// Metres measured against the donor rims. Local +Z points toward the nose
// along the steering column. The intermediate rig carries the fixed tilt.
const fittings={
 f40:{centre:[.33265,.7155,.4732],tilt:.482,gripRadius:.172,slots:[5,8,21]},
 chiron:{centre:[.3896,.7297,.6451],tilt:.097,gripRadius:.151,slots:[3,4,5,7]}
};

function rotates(model,slot,{min:[x0,y0,z0],max:[x1,y1,z1]}) {
 if(model==='f40'){
  if(slot===5)return x0>.25&&x1<.415&&y0>.58&&y1<.76&&z0>.399&&z1<.504;
  if(slot===8)return x0>.30&&x1<.370&&y0>.68&&y1<.75&&z0>.456&&z1<.490;
  return x0>.150&&x1<.515&&y0>.554&&y1<.877&&z0>.376&&z1<.573;
 }
 if(slot===3)return x0>.32&&x1<.46&&y0>.65&&y1<.78&&z0>.64&&z1<.70;
 if(slot===4)return x0>.239&&x1<.537&&y0>.64&&y1<.809&&z0>.614&&z0<.64&&z1<.667;
 if(slot===5)return x0>.22&&x1<.556&&y0>.57&&y1<.89&&z0>.604&&z1<.680;
 return x0>.25&&x1<.525&&y0>.59&&y1<.89&&z0>.608&&z1<.710;
}

export function separateDriverWheel(T,model,parts){
 const {centre,tilt,slots}=fittings[model],body=[],wheel=[];
 for(const part of parts){
  const [geometry,slot]=part;
  if(!slots.includes(slot)){body.push(part);continue;}
  const fixed=[],rotating=[];
  let parted=false;
  for(const island of cabinIslands(geometry).islands){
   const moving=rotates(model,slot,island);
   parted||=moving;
   if(moving&&model==='chiron'&&slot===5&&island.max[0]-island.min[0]>.13)continue;
   if(moving&&model==='chiron'&&slot===5&&(island.min[1]<.655||island.max[1]>.780))continue;
   const indices=moving?rotating:fixed;
   for(const index of island.triangles)indices.push(index);
  }
  if(!parted){body.push(part);continue;}
  if(fixed.length)body.push([cabinSubset(T,geometry,fixed),slot]);
  if(!rotating.length)continue;
  const local=cabinSubset(T,geometry,rotating);
  // Promote the packed normalized donor normals before the spatial transform.
  const normal=local.attributes.normal,normals=[];
  for(let i=0;i<normal.count;i++)normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
  local.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  local.translate(-centre[0],-centre[1],-centre[2]).rotateX(-tilt);
  wheel.push([local,slot]);
 }
 if(model==='chiron'){
  const points=[[0,.145],[.068,.133],[.118,.090],[.148,.030],[.148,-.025],
   [.119,-.091],[.081,-.124],[.034,-.137],[-.034,-.137],[-.081,-.124],
   [-.119,-.091],[-.148,-.025],[-.148,.030],[-.118,.090],[-.068,.133]];
  const path=new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(x,y,.001)),true,'centripetal');
  wheel.push([new T.TubeGeometry(path,60,.014,10,true),5]);
 }
 return {body,wheel};
}

export function mountDriverWheel(T,model,parent,parts,materials){
 const {centre,tilt,gripRadius}=fittings[model];
 const column=new T.Group(),wheel=new T.Group();
 column.name='driver-steering-column';column.position.set(...centre);column.rotation.x=tilt;
 wheel.name='driver-steering-wheel';wheel.userData.gripRadius=gripRadius;
 const gripSurface=cabinSurface(new T.MeshStandardMaterial({name:'Leather rim and horn skin',
  color:model==='f40'?0x221e1b:0x152330,roughness:.77,envMapIntensity:.36}),model+'-driver-grip',{nap:.064,scale:173});
 const satin=new T.MeshStandardMaterial({name:'Satin steering trim',color:0x747a7c,metalness:.69,
  roughness:.49,envMapIntensity:.50});
 for(const [geometry,slot] of parts){
  const isGrip=model==='f40'?slot===21:slot===5;
  const isTrim=model==='f40'?slot===8:slot===7;
  const surface=isGrip?gripSurface:isTrim?satin:materials[slot];
  const mesh=new T.Mesh(geometry,surface);
  mesh.name=`Steering wheel / ${mesh.material.name}`;mesh.receiveShadow=true;wheel.add(mesh);
 }
 for(const [side,sign] of [['left',1],['right',-1]]){
  const grip=new T.Group();grip.name='steering-grip-'+side;grip.position.x=sign*gripRadius;
  wheel.add(grip);
 }
 column.add(wheel);parent.add(column);
}
