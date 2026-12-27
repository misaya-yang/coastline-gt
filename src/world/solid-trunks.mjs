// Register the woody mesh only, once per family, before the renderer starts
// packing the current view. Keep the original planting transforms by reference.
// A WeakMap keeps them out of userData clones, saved builds and mirror passes.
const stands=new WeakMap(),cutHeights=[.015,.034,.069,.108];
// Metres. The forest planting plan splits low river scrub from established
// alder at 3.8 m. Understory saplings need a substantial woody stem too.
const solids={
 tree:{height:1.55,radius:.041},
 sapling:{height:2.6,radius:.085},
 forked:{height:1.95,radius:.041,multiple:true},
 coppice:{height:3.8,radius:.041,multiple:true}
};
export function registerTrunks(mesh,placements=null,geometry=null,form='tree'){
 stands.set(mesh,{placements,geometry,form});
}

// A tree may contain several roots, forks or dead branches in the same bark
// draw. Intersect the actual triangles at bumper height and join the cut edges
// into separate rings. Never bound the whole tree or the whole draw.
function cut(geometry,y,height){
 const {position:p}=geometry.attributes,index=geometry.index?.array;
 const rings=new Set(),ends=new Map(),unit=1e5/height;
 // UV seams often repeat the same endpoint under different vertex indices.
 function endpoint(a,b){
  const t=(y-p.getY(a))/(p.getY(b)-p.getY(a));
  const x=p.getX(a)+(p.getX(b)-p.getX(a))*t,z=p.getZ(a)+(p.getZ(b)-p.getZ(a))*t;
  const key=Math.round(x*unit)*1048576+Math.round(z*unit);
  if(!ends.has(key))ends.set(key,{x,z});
  return ends.get(key);
 }
 const spans=geometry.userData.trunkSpans??[[0,index?.length??p.count]];
 for(const [start,end] of spans)for(let i=start;i<end;i+=3){
  let a=index?index[i]:i,b=index?index[i+1]:i+1,c=index?index[i+2]:i+2;
  const u=p.getY(a)<y,v=p.getY(b)<y,w=p.getY(c)<y;
  if(u===v&&v===w)continue;
  // Put the vertex isolated by the section plane in slot a.
  if(u===v){const tmp=a;a=c;c=tmp;}
  else if(u===w){const tmp=a;a=b;b=tmp;}
  const s=endpoint(a,b),e=endpoint(a,c);
  let ring=s.ring||e.ring;
  if(!ring){ring=[];rings.add(ring);}
  if(!s.ring){s.ring=ring;ring.push(s);}
  if(!e.ring){e.ring=ring;ring.push(e);}
  if(e.ring!==ring){
   rings.delete(e.ring);
   for(const point of e.ring){point.ring=ring;ring.push(point);}
  }
 }
 const stems=[];
 for(const ring of rings){
  if(ring.length<3)continue;
  let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity;
  for(const {x,z} of ring){
   left=Math.min(left,x);right=Math.max(right,x);
   front=Math.min(front,z);back=Math.max(back,z);
  }
  const w=right-left,d=back-front;
  if(Math.max(w,d)>2.5*Math.min(w,d))continue;
  const x=(left+right)/2,z=(front+back)/2,r=Math.sqrt(w*d)/2;
  if(r>0)stems.push({x,y,z,r,ring,score:r*r/(r+Math.hypot(x,z))});
 }
 // Favor a full axial section over any thin lateral roots or low twigs.
 return stems.sort((a,b)=>b.score-a.score);
}

// The photographed river coppice has several leaders and an offset root.
// Trace them from their basal cluster to bumper height. A single local
// "centre" can be over a metre away, in empty air between two branches.
function coppice(geo,levels,height){
 const {sections,top}=levels;
 const millesimal=Math.round(450/height);
 if(!sections[millesimal]){
  const roots=levels.roots??=cut(geo,top*.018,top);
  const y=top*millesimal*.001;
  sections[millesimal]=cut(geo,y,top).filter(stem=>roots.some(root=>
   Math.hypot(root.x-stem.x,root.z-stem.z)<y*1.5+root.r));
 }
 return sections[millesimal];
}

// Ordinary trees sharing an asset use at most four cuts. Tall trunks get
// sampled just above the flared root, small ones below the first crown fork.
export function collectTrunks(T,track,terrain,api){
 const cuts=new Map(),local=new T.Matrix4(),world=new T.Matrix4(),point=new T.Vector3();
 function extract(mesh){
  if(!mesh.isMesh||!mesh.layers.isEnabled(0))return;
  const stand=stands.get(mesh);
  // The old chapel and cactus generators bake the stem and top into one
  // geometry. Their first branch starts above our highest section.
  if(!stand&&!mesh.geometry.userData.saguaro&&mesh.name!=='San Rocco / slender cypresses')return;
  const geo=stand?.geometry??mesh.geometry,rows=stand?.placements;
  const form=stand?.form??'tree';
  const minimum=solids[form];
  const key=geo.attributes.position;
  let levels=cuts.get(key);
  if(!levels){
   if(!geo.boundingBox)geo.computeBoundingBox();
   levels={min:geo.boundingBox.min.y,top:geo.boundingBox.max.y,sections:[]};
   cuts.set(key,levels);
  }
  const {min,top,sections}=levels;
  if(!(top>0))return;
  mesh.updateWorldMatrix(true,false);
  const n=rows?.length??(mesh.isInstancedMesh?mesh.count:1);
  for(let i=0;i<n;i++){
   if(rows)world.multiplyMatrices(mesh.matrixWorld,rows[i].matrix??rows[i]);
   else if(mesh.isInstancedMesh){
    mesh.getMatrixAt(i,local);
    world.multiplyMatrices(mesh.matrixWorld,local);
   }else world.copy(mesh.matrixWorld);
   const e=world.elements;
   if(api.near&&!api.near(e[12],e[14],2))continue;
   const height=e[5]*top;
   if(!(height>=minimum.height))continue;
   const layer=height>20?0:height>10?1:height>5?2:3;
   const stems=form==='coppice'?coppice(geo,levels,height):(sections[layer]??=cut(geo,top*cutHeights[layer],top));
   const scale=Math.sqrt(Math.abs(e[0]*e[10]-e[2]*e[8]));
   for(let j=0;j<stems.length;j++){
    const stem=stems[j];
    if(j&&!minimum.multiple)break;
    const radius=stem.r*scale;
    // Flexible shoots remain passable. Keep each heavy fork of a low
    // juniper separate, even when its woody mesh shares a single pivot.
    if(!(radius>=minimum.radius))continue;
    point.set(stem.x,stem.y,stem.z).applyMatrix4(world);
    // On a mature oval buttress the difference between the two radii
    // can exceed 10 cm. Preserve that silhouette at the actual yaw.
    if(radius>.38){
     const points=[];
     for(const p of stem.ring)points.push(
      e[0]*p.x+e[4]*stem.y+e[8]*p.z+e[12],
      e[2]*p.x+e[6]*stem.y+e[10]*p.z+e[14]);
     api.hull('trunk',points,e[13]+min*e[5],e[13]+height,mesh.name);
    }else api.circle('trunk',point.x,point.z,radius,e[13]+min*e[5],e[13]+height,mesh.name);
   }
  }
 }
 terrain.group?.traverse(extract);
 if(track?.root&&track.root!==terrain.group)track.root.traverse(extract);
}
