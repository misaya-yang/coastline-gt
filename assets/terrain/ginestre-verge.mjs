const smooth = (a,b,x) => {
 const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return u*u*(3-2*u);
};

// The woody scaffold and its attached needle sprays share one deformation.
// Below the first scaffold the buttress, bark and ground contact are untouched.
function shapeGinestreStonePine(geometry,leaf) {
 if(geometry.userData.ginestreStonePine)return;
 const {position,color}=geometry.attributes;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
  if(y<=.052)continue;
  const r=Math.hypot(x,z),a=Math.atan2(z,x),woody=smooth(.075,.48,y);
  const exposed=smooth(.105,.40,r);
  const lobes=.069*Math.sin(3*a+.64)+.047*Math.cos(5*a+1.70);
  const crown=smooth(.385,.76,y);
  const bareStem=.157*woody*(1-.51*smooth(.65,1.03,y));
  const dome=.104*smooth(.57,1.045,y)*(1-.82*exposed);
  const drape=crown*exposed*(lobes-.088);
  const spread=1+woody*exposed*(1.15*lobes+.058);
  position.setXYZ(i,x*spread+.025*crown*crown,y-bareStem+dome+drape,z*spread-.034*crown*crown);
  if(leaf&&color){
   const core=.82+.18*smooth(.43,.98,y);
   const tone=core+.07*exposed*Math.cos(3*a+.64);
   color.setXYZ(i,color.getX(i)*tone,color.getY(i)*tone,color.getZ(i)*tone);
  }
 }
 position.needsUpdate=true;
 if(leaf&&color)color.needsUpdate=true;
 geometry.computeVertexNormals();
 geometry.computeBoundingBox();
 geometry.computeBoundingSphere();
 geometry.userData.ginestreStonePine=true;
}

/** Split the coastal mid-distance crowns into interleaved, individually
 * smaller sprays. Reuse their authored branch anchors and local leaf atlas. */
export function refineCoastalCrowns(T,root){
 const a=new T.Vector3(),b=new T.Vector3(),tip=new T.Vector3(),base=new T.Vector3();
 const axial=new T.Vector3(),axis=new T.Vector3(),width=new T.Vector3(),corner=new T.Vector3();
 for(const mesh of root.children){
  if(mesh.userData.ginestreForkedCrown)continue;
  if(/^(Far|Detailed) stone pine bark and root forks$/.test(mesh.name)){
   shapeGinestreStonePine(mesh.geometry,false);
   continue;
  }
  if(mesh.name==='Detailed stone pine branches & canopy sprays'){
   shapeGinestreStonePine(mesh.geometry,true);
   continue;
  }
  if(!/^Far (stone pine|olive|cypress) branches & canopy sprays$/.test(mesh.name)||mesh.geometry.userData.coastalSprayWidth)continue;
  const pine=mesh.name.startsWith('Far stone pine');
  const source=mesh.geometry,{position,uv,color}=source.attributes;
  if(!position?.count||position.count%4||!uv||!color||source.index.count!==position.count*1.5)continue;
  if(pine)shapeGinestreStonePine(source,true);
  const points=[],uvs=[],colors=[],indices=[];
  for(let i=0;i<position.count;i+=4){
   base.fromBufferAttribute(position,i).lerp(a.fromBufferAttribute(position,i+1),.5);
   tip.fromBufferAttribute(position,i+2).lerp(b.fromBufferAttribute(position,i+3),.5);
   axial.subVectors(tip,base);axis.copy(axial).normalize();
   const phase=(i*.357)%1-.5;
   for(let spray=0;spray<2;spray++){
    width.copy(a).sub(corner.fromBufferAttribute(position,i));
    width.addScaledVector(axis,-axis.dot(width)).multiplyScalar(pine?.38-.054*spray:.35-.035*spray);
    width.applyAxisAngle(axis,(spray?1.14:-.31)+phase*.38);
    const start=points.length/3;
    for(let j=0;j<4;j++){
     const along=(spray?.265:.018)+(j>1?(spray?.74:.68):0)+(pine?phase*.13*(spray?1:-1):0);
     corner.copy(base).addScaledVector(axial,along).addScaledVector(width,j%2?1:-1);
     points.push(corner.x,corner.y,corner.z);
     uvs.push(uv.getX(i+j),uv.getY(i+j));
     const light=spray?.88:1;
     colors.push(light*color.getX(i+j),light*color.getY(i+j),light*color.getZ(i+j));
    }
    indices.push(start,start+1,start+2,start+1,start+3,start+2);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
  geo.userData.coastalSprayWidth=.70;
  if(pine)geo.userData.ginestreStonePine=true;
  mesh.geometry=geo;
  source.dispose();
 }
}

// Low, contiguous coppice follows the abandoned banks at Tornanti. Higher
// woody growth stays back from the bend. Leave exposed soil between colonies
// and keep the gully axis open where the intermittent run-off reaches the road.
const TORNANTI_MAQUIS = [
 {s:923, d:15.4, length:24, width:5.7, n:12, scale:.82},
 {s:949, d:23.2, length:31, width:9.0, n:19, scale:1.21},
 {s:967, d:35.5, length:31, width:11.0, n:17, scale:1.42},
 {s:1008,d:27.0, length:26, width:10.0, n:18, scale:1.43},
 {s:1029,d:43.3, length:33, width:13.0, n:20, scale:1.52},
 {s:1046,d:21.2, length:24, width:8.0, n:13, scale:1.02},
];

const COAST_PINE_GROVES = [
 {s:188,d:58,extent:30,wide:12,phase:.42,young:3.4},
 {s:303,d:63,extent:34,wide:15,phase:1.19,young:4.1},
 {s:951,d:-45,extent:29,wide:13,phase:.81,young:3.6},
 {s:1009,d:-62,extent:33,wide:13,phase:2.40,young:4.2},
 {s:1061,d:-56,extent:24,wide:11,phase:3.32,young:3.7},
];

export function placeGinestrePineGroves(track,plant,{low=false}={}) {
 const accepted=[];
 for(const plot of COAST_PINE_GROVES)for(let i=0;i<(low?3:5);i++){
  const a=i*2.40+plot.phase,r=.39+.27*(i%3);
  const s=plot.s+r*Math.cos(a)*plot.extent;
  const d=plot.d+r*Math.sin(a)*plot.wide;
  const p=track.sample(s);
  const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  const projection=track.project(x,z);
  if(Math.abs(projection.lateral)<track.width+26||Math.abs(projection.s-s)>32)continue;
  if(accepted.some(q=>(q.x-x)**2+(q.z-z)**2<7.2**2))continue;
  const h=plot.young+.67*(i%3)+.13*Math.sin(i+plot.phase);
  const style={sx:1.10+.13*Math.cos(a),sz:1.04+.16*Math.sin(a),tint:i%2?0x718365:0x52674d};
  if(plant(x,z,'pine',h,a,style)!==false)accepted.push({x,z});
 }
 return accepted.length;
}

export function placeTornantiMaquis(track, plant, {low = false}={}) {
 let state = 890953;
 const rand = () => (state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 4294967296;
 const accepted = [];
 for (const plot of TORNANTI_MAQUIS) for (let j=0; j<plot.n; j++) {
  const theta = rand() * 2 * Math.PI, r = Math.sqrt(rand());
  const s = plot.s + r * Math.cos(theta) * plot.length * .5;
  const d = plot.d + r * Math.sin(theta) * plot.width * .5 + 1.1 * Math.sin((s-plot.s)*.14);
  const h = plot.scale * (.62 + rand() * .73);
  const style = {sx:1.30 + rand()*.42,sz:.92 + rand()*.31,tint:j%4===0 ? 0xa2a478 : 0x7a896a};
  if (low && j%3===2) continue;
  const p = track.sample(s);
  const x = p.x - Math.cos(p.yaw) * d, z = p.z + Math.sin(p.yaw) * d;
  if (Math.abs(track.project(x,z).lateral) < track.width + 5.2) continue;
  if (accepted.some(a => (a.x-x)**2+(a.z-z)**2 < (a.h+h)**2*.22)) continue;
  if (plant(x,z,'scrub',h,theta,style) !== false) accepted.push({x,z,h});
 }
 return accepted.length;
}
