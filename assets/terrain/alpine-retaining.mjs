import {seeded95} from './natural-cuts.mjs';

const mix=(a,b,t)=>a+(b-a)*t;

// Dry-stacked local stone on the uphill side of the ridge and the downhill
// edge of the south return. Set the foundations to the rendered triangle
// surface so the courses stay buried in the shoulder as the road bends.
export function buildAlpineRetaining(T,parent,material,sections,{at,clearance,low,minimumClearance=4.2}){
 for(const {name,start,end,side,setback,height} of sections){
  const positions=[],colors=[],uv=[],indices=[],wallFaces=[];
  const random=seeded95(Math.round(start*91));
  function face(points,luma){
   if(points.some(([x,,z])=>clearance(x,z)<minimumClearance))return;
   const index=positions.length/3;
   for(const [x,y,z] of points){
    positions.push(x,y,z);uv.push((x-z)*.33,y*.45);colors.push(luma*.87,luma*.86,luma*.80);
   }
   indices.push(index,index+1,index+2,index,index+2,index+3);
  }
  function masonry(s,u,depth){
   const t=Math.max(0,Math.min(1,(s-start)/(end-start))),foot=side*(setback+.34*Math.sin(t*7.4));
   const exposure=Math.sin(Math.PI*t)**.54;
   const cap=.17+height*exposure,base=-.43-.66*exposure;
   const y=mix(base,cap,u)+.061*Math.sin(s*.33)*exposure;
   const point=at(s,foot,0);
   const offset=at(s,foot+side*(depth+u*.31),0);
   return [offset[0],point[1]+y,offset[2]];
  }
  // A dark setback behind the dressed faces prevents sunny slits through
  // joints. The crest overlaps the taper into soil at each end.
  const pitch=low?4.0:2.4;
  for(let s=start;s<end;s+=pitch){
   const e=Math.min(s+pitch,end);
   const j=positions.length/3;
   face([masonry(s,0,.15),masonry(e,0,.15),masonry(e,1,.15),masonry(s,1,.15)],.43);
   if(positions.length>j*3)wallFaces.push(j,j+1,j+3,j+2);
   face([masonry(s,1,-.09),masonry(e,1,-.09),masonry(e,.95,.63),masonry(s,.95,.63)],.86);
   face([masonry(s,.95,.63),masonry(e,.95,.63),masonry(e,0,.63),masonry(s,0,.63)],.51);
  }
  const courses=low?3:5;
  for(let row=0;row<courses;row++){
   const lower=row/courses+.011,upper=(row+1)/courses-.012;
   let s=start;
   while(s<end){
    const step=mix(low?1.2:.67,low?2.05:1.35,random());
    const e=Math.min(end,s+step),breakage=.025+.046*random();
    const a=s+breakage,b=e-breakage;
    if(b<=a)break;
    const reach=-.08-.09*random(), tilt=(random()-.5)*.065;
    const shade=.73+.23*random(),split=Math.min(.03+.06*random(),(b-a)*.27);
    const loA=masonry(a,lower,.14),loB=masonry(b,lower+tilt,.14);
    const hiA=masonry(a,upper,.14),hiB=masonry(b,upper+tilt,.14);
    const p=masonry(a+split,lower+.016,reach),q=masonry(b-split,lower+.011+tilt,reach+.015);
    const r=masonry(b-split,upper-.012+tilt,reach),v=masonry(a+split,upper-.017,reach+.012);
    face([p,q,r,v],shade);
    if(!low)face([loA,p,v,hiA],shade*.81);
    face([q,loB,hiB,r],shade*.72);
    face([v,r,hiB,hiA],shade*1.12);
    s=e;
   }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  geometry.userData.alpineRetaining={start,end,side,courses};
  geometry.userData.wallFaces=new Uint32Array(wallFaces);
  const wall=new T.Mesh(geometry,material);
  wall.name=name;wall.receiveShadow=true;
  parent.add(wall);
 }
}
