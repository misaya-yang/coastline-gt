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

// South of the exchange the older cargo houses and bonded trading rooms
// face the cart street. A masonry frame around actual openings replaces
// the single window-patterned upper block, including both return walls.
export function emitBondStreet({inst,local},body,materials,lot,variant){
 const {stone,masonryReturn,glass,iron,sheet,low}=materials;
 const {width:w,depth:d,origin}=lot;
 const old=(variant+Math.round(origin[0]/44))%3!==0;
 const short=w>19&&old;
 const floor=old?3.86:3.53,n=2+Math.abs(Math.floor(origin[2]*.21+origin[0]*.069))%4;
 const y0=4.29,roof=y0+floor*n;
 const wall=old?[0x8e5540,0xa77354,0xb27f5a,0x865749][variant%4]:0xafa486;
 const cornice=old?0xb09b7e:0x798781;
 body('bond street ashlar',stone,0,-.12,0,w+.13,.74,d+.13,0x797064);
 body('bond street stairwell',masonryReturn,0,roof*.5,0,w*.26,roof,d*.32,0x63483d);
 for(const axis of ['x','z'])for(const sign of [-1,1]){
  const span=axis==='x'?d:w,run=axis==='x'?w:d;
  const count=Math.max(3,Math.round(span/(old?4.08:4.87)));
  const pitch=span/count;
  const put=(name,material,u,v,recess,b,h,t,c)=>{
   const side=sign*(run*.5-recess);
   if(axis==='x')body('bond street '+name,material,side,v,u,t,h,b,c);
   else body('bond street '+name,material,u,v,side,b,h,t,c);
  };
  put('covered arcade',iron,0,y0-.20,-.28,span+.32,.24,1.46,0x616660);
  put('inset arcade glazing',glass,0,1.95,1.14,span-1.68,3.34,.15,0x475457);
  put('arcade lintels',stone,0,3.83,.11,span,.61,.67,cornice);
  for(let i=0;i<=count;i++){
   const u=pitch*(i-count/2);
   put('pier foot',stone,u,.62,.23,.68,.89,.78,0x887c6e);
   put('arcade columns',stone,u,2.14,.21,.45,3.10,.62,0xa79782);
   put('expressed masonry',masonryReturn,u,y0+n*floor/2,.28,
       old?.87:.46,n*floor,.84,wall);
   if(!low)put('pier capital',stone,u,3.48,.24,.65,.26,.82,cornice);
  }
  const hoist=old&&axis==='x'&&sign===1;
  const shutter=hoist?1:Math.abs(variant+sign)%count;
  put('rolling gate',sheet,pitch*(shutter+.5-count*.5),1.97,.75,pitch-.55,3.15,.26,0x65736a);
  for(let storey=0;storey<n;storey++){
   const base=y0+storey*floor;
   put('spandrel',masonryReturn,0,base+.40,.28,span,.8,.53,wall);
   put('architrave',masonryReturn,0,base+floor-.34,.28,span,.68,.53,wall);
   put('deep sash',glass,0,base+floor*.51,.62,span-.78,floor-1.32,.14,
       [0x344849,0x647677,0x53696b,0x425252][(storey+variant)%4]);
   if(!low)put('sill',stone,0,base+.78,-.06,span+.12,.11,.31,cornice);
   if(!low)for(let i=0;i<count;i++){
    const u=(i+.5)*pitch-span/2;
    put('stiles',iron,u,base+floor*.51,.46,.084,floor-1.36,.13,0x4d5049);
    if(old)put('transoms',iron,u,base+floor*.64,.47,pitch-.62,.078,.101,0x68685d);
   }
   if(hoist){
    const u=(shutter+.5)*pitch-span/2;
    put('loft door',sheet,u,base+floor*.50,-.028,pitch-.8,floor-.34,.19,0x626457);
    put('hoist balcony',iron,u,base+.18,-.39,pitch-.49,.20,.97,0x615746);
   }
  }
  if(hoist){
   const u=(shutter+.5)*pitch-span/2;
   put('hoist cap',sheet,u,roof-.23,-.51,pitch+.34,.36,1.81,0x545a57);
  }
 }
 body('bond street coping',stone,0,roof+.017,0,w+.76,.36,d+.76,cornice);
 if(old){
  const spans=short?2:1;
  for(let i=0;i<spans;i++){
   const width=w/spans,x=width*(i+.5)-w/2,rise=width*(short?.24:.16);
   for(const side of [-1,1]){
    inst('Meridian / bond street gable screens','gable',masonryReturn,
      ...local(origin,x,roof+.18+rise*.5,side*d*.5),width,rise,.43,0,wall);
    const a=Math.atan2(rise,width*.5);
    inst('Meridian / bond street pitched slate','box',sheet,
      ...local(origin,x+side*width/4,roof+.22+rise*.5,0),
      width*.5/Math.cos(a)+.27,.17,d+.82,0,0x59635e,0,-side*a);
   }
  }
 }else{
  const h=2.34+variant%3;
  body('bond street circulation tower',masonryReturn,-w*.28,roof+h*.5,d*.22,w*.36,h,d*.34,wall);
  body('bond street lantern',glass,-w*.28,roof+h*.72,d*.22,w*.38,.87,d*.36,0x426568);
  body('bond street stair cap',iron,-w*.28,roof+h,d*.22,w*.40,.28,d*.38,0x5a6663);
 }
 materials.blocks?.add(origin[0],origin[1]+roof,origin[2],w,d,wall);
}
