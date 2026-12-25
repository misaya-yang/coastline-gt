// The donor's bumper and arches stay fixed. Dimensions below are in car
// metres, measured against the original vent opening and round light mounts.
const grilleZ=(x,y)=>-2.1035+.071*x*x-.026*(y-.655);
const grilleHalfWidth=y=>.851-.033*(y-.546)/.230;
const rear={
 red:{x:.5607,y:.6713,r:.0755,z:-2.1414},
 amber:{x:.7406,y:.6737,r:.0758,z:-2.1226},
 reverse:{x:.7406,y:.6737,r:.0263,z:-2.1228}
};
const within=(x,y)=>y>.5456&&y<.7752-.0024*Math.pow(x/.85,4)&&Math.abs(x)<grilleHalfWidth(y);

function builder(T){
 const pos=[],color=[],index=[];
 function point(x,y,z,rgb){
  const index=pos.length/3;
  pos.push(x,y,z);
  color.push(...rgb);
  return index;
 }
 function quad(corners,rgb){
  const [a,b,c,d]=corners.map(([x,y,z])=>point(x,y,z,rgb));
  index.push(a,b,c,a,c,d);
 }
 function finish(){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.computeBoundingBox();geo.computeBoundingSphere();
  return geo;
 }
 return {point,quad,index,finish};
}

function expandedSteel(T){
 const shape=builder(T);
 const cellX=.0158,cellY=.0086;
 function ribbon(ax,ay,bx,by){
  if(!within(ax,ay)||!within(bx,by))return;
  const dx=bx-ax,dy=by-ay,norm=Math.hypot(dx,dy);
  const spread=.00104+.00018*Math.sin(ay*147+ax*206);
  const nx=dy*spread/norm,ny=-dx*spread/norm;
  const shine=.93+.07*Math.sin(3.94+ay*173+ax*79);
  const a=[ax-nx,ay-ny,grilleZ(ax-nx,ay-ny)+.00042];
  const b=[bx-nx,by-ny,grilleZ(bx-nx,by-ny)+.00042];
  const c=[bx+nx,by+ny,grilleZ(bx+nx,by+ny)+.00022];
  const d=[ax+nx,ay+ny,grilleZ(ax+nx,ay+ny)+.00022];
  const ridgeA=[ax,ay,grilleZ(ax,ay)-.00066],ridgeB=[bx,by,grilleZ(bx,by)-.00066];
  shape.quad([a,b,ridgeB,ridgeA],[shine*.87,shine*.87,shine*.84]);
  shape.quad([ridgeA,ridgeB,c,d],[shine*.63,shine*.63,shine*.61]);
 }
 for(let row=0;row<27;row++){
  const y=.548+row*cellY;
  for(let col=-55;col<=55;col++){
   const x=(col+.50*(row&1))*cellX;
   ribbon(x,y,x+cellX*.5,y+cellY);
   ribbon(x,y,x-cellX*.5,y+cellY);
  }
 }
 // Narrow folded edges under the body panel. Small sleeves sit against the
 // existing screw positions around the perimeter of the mesh.
 for(const f of [.5467,.770]){
  for(let j=0;j<52;j++){
   const edge=grilleHalfWidth(f)-.003;
   const a=edge*(2*j/52-1),b=edge*(2*(j+1)/52-1);
   const lo=f,hi=f+.0031;
   shape.quad([[a,lo,grilleZ(a,lo)-.002],[a,hi,grilleZ(a,hi)-.001],
               [b,hi,grilleZ(b,hi)-.001],[b,lo,grilleZ(b,lo)-.002]],[.43,.44,.45]);
  }
 }
 return shape.finish();
}

function lampFacets(T,type){
 // Molded lens crown, internal prism steps and the rolled outer seating lip.
 // Preserve the stock mounting diameter and the clear insert in the amber ring.
 const profile=type==='red'?
  [[0,-.0041],[.015,-.004],[.027,-.0036],[.035,-.0034],[.038,-.0045],[.040,-.0035],
   [.050,-.0029],[.053,-.0038],[.056,-.002],[.065,-.0015],[.068,-.001],[.0705,.0006],
   [.073,.004],[.0753,.009],[.0755,.015]]:
  type==='amber'?
  [[.027,.0008],[.029,-.0019],[.033,-.0038],[.035,-.0041],[.037,-.0031],[.045,-.0034],
   [.047,-.0043],[.051,-.0032],[.059,-.0028],[.061,-.0036],[.065,-.0014],[.070,-.0005],
   [.073,.0036],[.0752,.0098],[.0758,.017]]:
  [[0,-.0017],[.008,-.0015],[.015,-.0011],[.017,-.0014],[.020,-.0008],[.022,-.0009],
   [.025,.0006],[.0262,.0025],[.0263,.0065]];
 const lamp=builder(T),segments=48,d=rear[type];
 for(const side of [-1,1]){
  let first;
  for(let row=0;row<profile.length;row++){
   const [r,depth]=profile[row];
   for(let i=0;i<=segments;i++){
    const angle=2*Math.PI*i/segments,dx=Math.cos(angle)*r,dy=Math.sin(angle)*r;
    const isOptic=type==='reverse'?r>.006&&r<.026:r>.026&&r<.070;
    const facet=isOptic?.00052*Math.cos(angle*16+row*.21)*(r/d.r):0;
    const x=d.x+dx,y=d.y+dy;
    const lens=lamp.point(side*x,y,d.z+.156*dx-.039*dy+depth+facet,[1,1,1]);
    if(first===undefined)first=lens;
   }
  }
  for(let row=0;row<profile.length-1;row++)for(let p=0;p<segments;p++){
   const a=first+row*(segments+1)+p,b=a+segments+1;
   if(side>0)lamp.index.push(a,a+1,b,a+1,b+1,b);
   else lamp.index.push(a,b,a+1,a+1,b,b+1);
  }
 }
 return lamp.finish();
}

function retainFrontSignal(T,source,tail){
 const joined=builder(T),p=source.attributes.position,c=tail.attributes.position;
 for(let i=0;i<p.count;i++) joined.point(p.getX(i),p.getY(i),p.getZ(i),[1,1,1]);
 const ix=source.index.array;
 for(let k=0;k<ix.length;k+=3){
  const a=ix[k],b=ix[k+1],c=ix[k+2];
  if(p.getZ(a)<-1.92&&p.getZ(b)<-1.92&&p.getZ(c)<-1.92)continue;
  joined.index.push(a,b,c);
 }
 for(let i=0;i<c.count;i++)joined.point(c.getX(i),c.getY(i),c.getZ(i),[1,1,1]);
 for(const i of tail.index.array)joined.index.push(i+p.count);
 const g=joined.finish(),normal=g.attributes.normal,old=source.attributes.normal;
 for(let i=0;i<old.count;i++)normal.setXYZ(i,old.getX(i),old.getY(i),old.getZ(i));
 return g;
}

function removeDonorTailpipes(T,geometry){
 const points=geometry.attributes.position,indices=geometry.index.array;
 const inEnds=i=>Math.abs(points.getX(i))<.162&&points.getY(i)>.298&&
   points.getY(i)<.424&&points.getZ(i)<-2.013;
 const retained=new indices.constructor(indices.length);
 let count=0;
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  if(inEnds(a)&&inEnds(b)&&inEnds(c))continue;
  retained[count++]=a;retained[count++]=b;retained[count++]=c;
 }
 if(count===indices.length)return geometry;
 const mesh=new T.BufferGeometry();
 for(const [name,attr] of Object.entries(geometry.attributes))mesh.setAttribute(name,attr);
 mesh.setIndex(new T.BufferAttribute(retained.subarray(0,count),1));
 mesh.boundingBox=geometry.boundingBox;
 mesh.boundingSphere=geometry.boundingSphere;
 return mesh;
}

export function refitF40Rear(T,body){
 const net=expandedSteel(T),red=lampFacets(T,'red'),amber=lampFacets(T,'amber');
 return [
  ...body.map(([g,m])=>{
   if(m===32)return [retainFrontSignal(T,g,amber),m];
   if(m===31)return [lampFacets(T,'reverse'),m];
   if(m===16)return [removeDonorTailpipes(T,g),m];
   return [g,m];
  }),
  [net,13],[red,28]
 ];
}

function pressedShield(parts,hand){
 const columns=36,rows=12,rings=[];
 for(let row=0;row<=rows;row++){
  const v=2*row/rows-1;
  const ring=[];
  for(let col=0;col<=columns;col++){
   const u=2*col/columns-1;
   const taper=.94+.06*Math.cos(v*Math.PI/2);
   const x=hand*(.288+.148*u*taper),y=.620+.073*v*(1-.09*Math.abs(u)**6);
   const edge=Math.max(Math.abs(u),Math.abs(v));
   const bead=.0044*Math.cos(23.5*u+.34*Math.cos(2.2*v))*Math.max(0,1-edge**8);
   const z=-1.934+.016*(u*u+v*v)-.023*u-.018*v+bead;
   const oxide=.023*Math.sin(u*13.5+v*7.)+.015*Math.cos(u*26.1-v*13.4);
   const foil=.42+oxide+.045*bead/.0044-.07*edge**4;
   ring.push(parts.point(x,y,z,[foil,foil*.89,foil*.77]));
  }
  rings.push(ring);
 }
 for(let row=0;row<rows;row++){
  for(let col=0;col<columns;col++){
   const a=rings[row][col],b=rings[row][col+1],c=rings[row+1][col+1],d=rings[row+1][col];
   if(hand>0)parts.index.push(a,c,b,a,d,c);
   else parts.index.push(a,b,c,a,c,d);
  }
 }
}

function lampCase(parts,mount,hand){
 const segments=36,rings=[];
 const profile=[[.0756,.015,.24],[.078,.019,.31],[.0793,.023,.26],
                [.0793,.029,.19],[.077,.037,.16],[.0754,.052,.14],[.074,.066,.12]];
 for(const [radius,depth,tone] of profile){
  const ring=[];
  for(let i=0;i<segments;i++){
   const angle=2*Math.PI*i/segments,x=radius*Math.cos(angle),y=radius*Math.sin(angle);
   ring.push(parts.point(hand*(mount.x+x),mount.y+y,mount.z+.156*x-.039*y+depth,
                         [tone,tone*.98,tone*.95]));
  }
  rings.push(ring);
 }
 for(let row=1;row<rings.length;row++){
  for(let i=0;i<segments;i++){
   const next=(i+1)%segments,a=rings[row-1][i],b=rings[row-1][next],c=rings[row][next],d=rings[row][i];
   if(hand>0)parts.index.push(a,b,c,a,c,d);
   else parts.index.push(a,c,b,a,d,c);
  }
 }
}

function bakeHardware(T){
 const parts=builder(T),p=new T.Vector3(),n=new T.Vector3();
 const box=new T.BoxGeometry(1,1,1),tube=new T.CylinderGeometry(1,1,1,16,1),rotation=new T.Matrix4();
 function piece(shape,center,scale,angles,rgb){
  const attr=shape.attributes.position;
  rotation.makeRotationFromEuler(new T.Euler(...angles));
  // Indices need individual normals at changes of material or surface angle.
  let offset;
  for(let i=0;i<attr.count;i++){
   p.fromBufferAttribute(attr,i);
   n.set(p.x*scale[0],p.y*scale[1],p.z*scale[2]).applyMatrix4(rotation);
   const id=parts.point(n.x+center[0],n.y+center[1],n.z+center[2],rgb);
   if(offset===undefined)offset=id;
  }
  for(const i of shape.index.array)parts.index.push(offset+i);
 }
 // Crossmembers, stamped heat shields and exhaust hardware sit behind the
 // open metal net, with a gap for rear cooling.
 piece(box,[0,.570,-2.004],[1.40,.029,.051],[0,0,0],[.16,.16,.15]);
 piece(box,[0,.744,-1.966],[1.26,.017,.039],[0,0,0],[.23,.22,.20]);
 for(const hand of [-1,1]){
  piece(box,[hand*.512,.637,-1.983],[.060,.172,.024],[.06,hand*.13,hand*.22],[.26,.23,.19]);
  pressedShield(parts,hand);
  piece(tube,[hand*.356,.594,-1.983],[.056,.257,.045],[0,0,Math.PI/2],[.35,.28,.22]);
  for(const key of ['red','amber']){
   const d=rear[key],x=hand*d.x;
   lampCase(parts,d,hand);
   for(const angle of [1.45,4.52]){
    const bx=x+Math.cos(angle)*.078,by=d.y+Math.sin(angle)*.078;
    if(by<.77)piece(tube,[bx,by,grilleZ(bx,by)-.002],[.0023,.0031,.0023],
                    [Math.PI/2,0,0],[.69,.69,.65]);
   }
  }
 }
 for(const shape of [box,tube])shape.dispose();
 return parts.finish();
}

function bakeExhaust(T){
 const shape=builder(T),segments=48;
 // A double-wall terminal has a thin rounded lip, exposed steel just inside
 // it, and a progressively darker bore. Positive depth points into the car.
 const section=[
  [.145,.90,.44],[.058,.983,.59],[.016,1.00,.79],[.0035,1.006,.84],
  [.0010,.991,.90],[0,.960,.92],[.0007,.935,.82],[.0032,.923,.58],
  [.012,.921,.25],[.032,.919,.113],[.077,.918,.041],[.153,.878,.017],
  [.185,.66,.010],[.206,0,.009]
 ];
 for(const [center,radiusX,radiusY,tipZ] of [
  [-.0839,.0478,.0306,-2.1624],[.0005,.0298,.0305,-2.1641],[.0848,.0478,.0306,-2.1624]
 ]){
  const rings=[];
  for(const [depth,thickness,tone] of section){
   const ring=[];
   for(let i=0;i<segments;i++){
    const angle=2*Math.PI*i/segments,cos=Math.cos(angle),sin=Math.sin(angle);
    const x=center+radiusX*thickness*cos,y=.332+.012*depth+radiusY*thickness*sin;
    const soot=(1-.14*Math.cos(angle*4+.45)-.06*Math.sin(angle*7+center))*tone;
    const tint=depth>.005&&depth<.07?.9+.08*Math.cos(angle*3):.963;
    ring.push(shape.point(x,y,tipZ+depth+.00055*sin,[soot*tint,soot*.925,soot*.86]));
   }
   rings.push(ring);
  }
  for(let row=1;row<rings.length;row++){
   for(let i=0;i<segments;i++){
    const next=(i+1)%segments,a=rings[row-1][i],b=rings[row-1][next],c=rings[row][next],d=rings[row][i];
    shape.index.push(a,c,b,a,d,c);
   }
  }
 }
 return shape.finish();
}

const cachedExhaust=new WeakMap();
function makeExhaust(T){
 if(!cachedExhaust.has(T))cachedExhaust.set(T,bakeExhaust(T));
 const material=new T.MeshStandardMaterial({
  name:'F40 / rolled stainless tailpipes with separate wastegate',
  color:0xa29b92,metalness:.66,roughness:.33,envMapIntensity:.90,vertexColors:true,side:T.DoubleSide
 });
 const mesh=new T.Mesh(cachedExhaust.get(T),material);
 mesh.name=material.name;
 mesh.receiveShadow=true;
 return mesh;
}

const cachedHardware=new WeakMap();
export function makeF40RearFittings(T){
 if(!cachedHardware.has(T))cachedHardware.set(T,bakeHardware(T));
 const material=new T.MeshStandardMaterial({
  name:'F40 / rear crossmember, exhaust heat shields and lamp gaskets',
  color:0x41413e,metalness:.27,roughness:.66,envMapIntensity:.82,vertexColors:true,
  side:T.DoubleSide
 });
 const mesh=new T.Mesh(cachedHardware.get(T),material);
 mesh.name=material.name;
 mesh.receiveShadow=true;
 mesh.add(makeExhaust(T));
 return mesh;
}
