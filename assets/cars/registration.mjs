// Road plates fitted to the actual donor bumper, with independent period,
// size and pitch. A front-slot original can still be part of the donor.
const profiles = {
  '930':{width:.311,height:.099,y:.371,z:-2.194,tilt:-.018,curve:.26,historic:true,
    source:new URL('./registration/930.webp',import.meta.url)},
  r8:{width:.350,height:.091,y:.584,z:-2.027,tilt:.237,curve:.24,
    source:new URL('./registration/r8.webp',import.meta.url)},
  amggt:{width:.280,height:.098,y:.475,z:-2.310,tilt:-.20,curve:.16,
    source:new URL('./registration/amggt.webp',import.meta.url)},
  gt3:{width:.295,height:.105,y:.516,z:-2.231,tilt:.302,curve:.13,
    source:new URL('./registration/gt3.webp',import.meta.url)},
  chiron:{width:.313,height:.100,y:.561,z:-2.108,tilt:-.035,curve:.08,
    source:new URL('./registration/chiron.webp',import.meta.url)},
  svj:{width:.278,height:.090,y:.646,z:-2.248,tilt:-.083,curve:.18,
    source:new URL('./registration/svj.webp',import.meta.url)}
};
const models=new WeakMap();

function blank(T,plate,surround){
  const u=plate.width*.5+(surround?.0032:0),v=plate.height*.5+(surround?.0032:0),r=.008;
  const outline=new T.Shape();
  outline.moveTo(-u+r,-v);
  outline.lineTo(u-r,-v);outline.quadraticCurveTo(u,-v,u,-v+r);
  outline.lineTo(u,v-r);outline.quadraticCurveTo(u,v,u-r,v);
  outline.lineTo(-u+r,v);outline.quadraticCurveTo(-u,v,-u,v-r);
  outline.lineTo(-u,-v+r);outline.quadraticCurveTo(-u,-v,-u+r,-v);
  const geo=new T.ShapeGeometry(outline,5);
  const pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    const bumper=plate.historic?.54*Math.max(0.,-.003-y):0.;
    pos.setXYZ(i,x,plate.y+y,plate.z+plate.tilt*y+x*x*plate.curve+bumper+(surround?.0017:0));
    // The game has +Z forward. Viewer-right on the tail is therefore −X.
    uv.setXY(i,.5-x/(u*2),.5+y/(v*2));
  }
  geo.computeVertexNormals();
  return geo;
}

export function mountRegistration(T,model,parent){
  const spec=profiles[model];
  if(!spec)return;
  if(!models.has(T))models.set(T,new Map());
  const cache=models.get(T);
  if(!cache.has(model)){
    const finish=new T.MeshStandardMaterial({name:model+' / stamped road registration',
      color:spec.historic?0x383937:0xd7d7ca,roughness:.48,metalness:.095,side:T.DoubleSide});
    const surround=new T.MeshStandardMaterial({name:model+' / isolation gasket',
      color:0x252525,roughness:.71,metalness:.03,side:T.DoubleSide});
    if(typeof Image==='function'&&typeof document?.createElementNS==='function'){
      new T.TextureLoader().load(spec.source.href,texture=>{
        texture.name=finish.name;
        texture.colorSpace=T.SRGBColorSpace;
        texture.anisotropy=4;
        finish.map=texture;
        finish.color.setHex(0xffffff);
        finish.needsUpdate=true;
      },undefined,()=>{});
    }
    cache.set(model,[[blank(T,spec,true),surround],[blank(T,spec,false),finish]]);
  }
  for(const [geometry,material] of cache.get(model)){
    const mesh=new T.Mesh(geometry,material);
    mesh.name=material.name;
    mesh.receiveShadow=true;
    parent.add(mesh);
  }
}
