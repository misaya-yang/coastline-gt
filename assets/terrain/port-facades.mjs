// Original brick warehouse openings; the atlas coordinates remain continuous across each pier.
export const warehouseWindows=Object.freeze([
  Object.freeze([{u:-4.03,y:4.79,w:1.56,h:1.56,bars:2},{u:3.71,y:4.77,w:1.86,h:1.62,bars:3}]),
  Object.freeze([{u:-3.42,y:4.91,w:1.76,h:1.46,bars:2},{u:3.81,y:4.74,w:1.36,h:1.43,bars:1}]),
  Object.freeze([{u:-3.74,y:4.84,w:2.32,h:1.62,bars:3},{u:4.19,y:4.67,w:1.15,h:1.38,bars:1}]),
]);

export function brickWarehouseMasonry(T,front){
  const p=[],uv=[],index=[],paint=[],ox=front*5.10,back=front*4.68,base=.175,top=6.725,sz=10.7;
  function plate(points,tex,outside,tint=1){
    const n=p.length/3;
    for(let i=0;i<4;i++){p.push(...points[i]);uv.push(...tex[i]);paint.push(tint,tint,tint);}
    const [a,b,c]=points;const ab=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
    const ac=new T.Vector3().fromArray(c).sub(new T.Vector3().fromArray(a));
    if(ab.cross(ac).dot(new T.Vector3().fromArray(outside))>0)index.push(n,n+1,n+2,n,n+2,n+3);
    else index.push(n,n+2,n+1,n,n+3,n+2);
  }
  const at=(u,y)=>[.0005+.499*(u/sz+.5),.0005+.499*(y-base)/(top-base)];
  const plain=[[.28,.17],[.326,.17],[.326,.359],[.28,.359]];
  function outside(k,u0,u1,y0,y1){
    const z=k*sz;
    plate([[ox,y0,z+u0],[ox,y0,z+u1],[ox,y1,z+u1],[ox,y1,z+u0]],
      [at(u0,y0),at(u1,y0),at(u1,y1),at(u0,y1)],[front,0,0],k===1?.96:1);
  }
  for(let k=-1;k<=1;k++){
    const bays=[{u:0,y:1.87,w:4.58,h:3.38},...warehouseWindows[k+1]];
    const holes=bays.map(({u,y,w,h})=>[u-w/2,u+w/2,y-h/2,y+h/2]);
    const yCuts=[base,top,...holes.flatMap(a=>a.slice(2))].filter(y=>y>=base&&y<=top).sort((a,b)=>a-b);
    for(let i=1;i<yCuts.length;i++){
      const y0=yCuts[i-1],y1=yCuts[i],y=(y0+y1)*.5;if(y1-y0<.0001)continue;
      const slots=holes.filter(h=>h[2]<y&&y<h[3]).sort((a,b)=>a[0]-b[0]);
      let u=-sz/2;
      for(const h of slots){outside(k,u,h[0],y0,y1);u=h[1];}
      outside(k,u,sz/2,y0,y1);
    }
    const z=k*sz;
    for(const [lo,hi,y0,y1] of holes){
      plate([[ox,y0,z+lo],[back,y0,z+lo],[back,y1,z+lo],[ox,y1,z+lo]],plain,[0,0,1],.72);
      plate([[ox,y0,z+hi],[back,y0,z+hi],[back,y1,z+hi],[ox,y1,z+hi]],plain,[0,0,-1],.72);
      plate([[ox,y0,z+lo],[ox,y0,z+hi],[back,y0,z+hi],[back,y0,z+lo]],plain,[0,1,0],.84);
      plate([[ox,y1,z+lo],[ox,y1,z+hi],[back,y1,z+hi],[back,y1,z+lo]],plain,[0,-1,0],.66);
    }
    plate([[-ox,base,z-sz/2],[-ox,base,z+sz/2],[-ox,top,z+sz/2],[-ox,top,z-sz/2]],
      [at(-sz/2,base),at(sz/2,base),at(sz/2,top),at(-sz/2,top)],[-front,0,0],.91);
  }
  for(const side of [-1,1]){
    const z=side*sz*1.5;
    plate([[-5.10,base,z],[5.10,base,z],[5.10,top,z],[-5.10,top,z]],
      [at(-5.10,base),at(5.10,base),at(5.10,top),at(-5.10,top)],[0,0,side]);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(paint,3));
  geometry.setIndex(index);geometry.computeVertexNormals();geometry.computeBoundingSphere();geometry.computeBoundingBox();
  geometry.userData.warehouseOpenings=9;geometry.userData.revealDepth=.42;
  return geometry;
}

/** Partition an upper shell around true openings, separating floors and blind utility bays. */
export function emitRecessedOffice(body,materials,{x=0,y,w,d,stories,floor,facade,wall,style=0}){
  const {stone,iron,glass,warmGlazing}=materials;
  const trim=style%2?0x7e8276:0x898575;
  for(const axis of ['x','z'])for(const side of [-1,1]){
    const span=axis==='x'?d:w,depth=axis==='x'?w:d,divisions=Math.max(2,Math.round(span/(style%2?3.7:2.78)));
    const bay=span/divisions,edge=depth*.5;
    const piece=(name,mat,u,v,setback,width,height,thickness,color)=>axis==='x'
      ?body(name,mat,x+side*(edge-setback),v,u,thickness,height,width,color)
      :body(name,mat,x+u,v,side*(edge-setback),width,height,thickness,color);
    for(let j=0;j<stories;j++){
      const y0=y+j*floor;
      piece('apertured office spandrels',facade,0,y0+.40,.194,span,.80,.41,wall);
      piece('office continuous head',facade,0,y0+floor-.35,.194,span,.70,.41,wall);
      const height=floor-1.5,cy=y0+.80+height/2;
      for(let i=0;i<divisions;i++){
        const u=(i+.5)*bay-span/2,blind=(style+i*3+j+side)%11===0;
        const win=blind?0:bay*(style%2?.62:.73),pier=(bay-win)/2;
        if(blind){piece('solid services and stair bays',facade,u,cy,.194,bay,height,.41,wall);continue;}
        for(const sign of [-1,1])piece('punched office piers',facade,u+sign*(win*.5+pier*.5),cy,.194,pier,height,.41,wall);
        piece('recessed office liner',iron,u,cy,.542,win+.018,height+.013,.079,0x4c5751);
        piece('glazing within opening',j===1&&i%4===2?warmGlazing:glass,u,cy,.453,win-.127,height-.151,.072,
          [0x687779,0x737b74,0x586760,0x7b7f73][(i+j+j+style+4)%4]);
        piece('steel sash upright',iron,u+(style%2?.17:-.07),cy,.388,.048,height-.045,.055,0x636e66);
        if(style%2===0)piece('steel sash transom',iron,u,cy+height*.21,.384,win-.05,.051,.058,0x768278);
        piece('projecting concrete office sills',stone,u,y0+.796,-.075,win+.119,.115,.22,trim);
      }
    }
  }
  for(const edge of [-1,1])body('enclosed service cores',facade,x+edge*(w/2-.26),y+stories*floor*.5,edge*(d/2-.26),.41,stories*floor,.41,wall);
}
