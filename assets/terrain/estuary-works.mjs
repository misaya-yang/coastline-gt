import {EAST_CANAL,EAST_TANKS,SOUTH_PONDS,estuaryMeadow} from './estuary-landform.mjs';

const frame=0x777b73,pipe=0x7b867b,concrete=0x92928b;
const wetIron=0x53605b,glass=0x597373;
const TAU=2*Math.PI;

function tank(k,{r,h,paint,high,index,roof}){
  const nozzle=.30+r*.041;
  k.round('concrete',0xa6a294,[0,-.44,0],[0,.32,0],r+.83);
  k.round('vessel',paint,[0,.31,0],[0,h-.74,0],r);
  for(const elev of [.60,h*.28,h*.54,h*.76,h-.77]){
    k.round('vessel',elev<h*.45?0x8c897a:paint,[0,elev-.032,0],[0,elev+.034,0],r+.069);
  }
  k.round('vessel',paint,[0,h-.80,0],[0,h-.47,0],r+.192);
  k.add(roof,'iron',0x8a9087,[0,h-.10,0],[r+.04,1.15,r+.04],null,r);
  k.round('iron',0x8a9087,[0,h-.50,0],[0,h+.99,0],1.45);
  for(const a of [-1,1]){
    const x=a*r*.21,z=1.3*a;
    k.round('iron',pipe,[x,h-.65,z],[x,h+1.55,z],nozzle*.75);
    k.round('enamel',paint,[x,h+1.55,z],[x,h+1.69,z],nozzle);
  }
  const angle=.4+(index%3)*.44,bottom=r+.38,x=bottom*Math.sin(angle),z=bottom*Math.cos(angle);
  k.round('iron',pipe,[x,.68,z],[x,h*.58,z],nozzle);
  k.round('iron',pipe,[x,h*.58,z],[x*.70,h*.58,z*.70],nozzle);
  k.round('enamel',0x939482,[x,1.02,z],[x,1.22,z],nozzle*1.29);
  if(!high)return;
  const at=(a,y,radius)=>[radius*Math.sin(a),y,radius*Math.cos(a)];
  const hand=r+.34;
  for(let i=0;i<36;i++){
    const a=i*TAU/36,b=(i+1)*TAU/36;
    k.beam('iron',frame,at(a,h-.58,hand),at(a,h+.53,hand),.058);
    for(const e of [h-.035,h+.52])k.round('iron',frame,at(a,e,hand),at(b,e,hand),.036);
  }
  const climb=2.04;
  const rise=h*.86,steps=Math.ceil(rise/.32);
  for(let i=0;i<steps;i++){
    const a=angle+i/steps*climb,y=.44+rise*i/steps;
    k.slab('iron',0x64716d,at(a,y,r+.92),[1.27,.13,.49],[0,a,0]);
    if(i%3===0){
      k.beam('iron',frame,at(a,y,r+1.55),at(a,y+1.02,r+1.55),.051);
      k.beam('iron',0x727b6f,at(a,y+1.02,r+1.55),at(a+3*climb/steps,y+1.02+3*rise/steps,r+1.55),.048);
    }
  }
  k.slab('iron',frame,at(angle+climb,rise+.62,r+.93),[1.77,.22,2.15],[0,angle+climb,0]);
}


function pipeRack(k,{length,high}){
  const levels=[3.72,4.69,5.43],radiuses=[.30,.36,.25];
  const w=3.38,step=12.0,dist=length/2;
  for(let z=-dist;z<=dist;z+=step){
    for(const d of [-1,1]){
      k.slab('concrete',concrete,[d*w/2,-.06,z],[1.23,.56,1.10]);
      k.beam('iron',frame,[d*w/2,.06,z],[d*w/2,5.69,z],.21,.29);
    }
    k.beam('iron',frame,[-w/2,4.16,z],[w/2,4.16,z],.32,.26);
    k.beam('iron',frame,[-w/2,5.11,z],[w/2,5.11,z],.28,.20);
    k.beam('iron',frame,[-w/2,2.3,z],[w/2,4.7,z],.128,.13);
    if(high)for(let i=0;i<3;i++)k.round('iron',frame,[(i-1)*1.02,levels[i],z-.087],[(i-1)*1.02,levels[i],z+.085],radiuses[i]*1.28);
  }
  for(let i=0;i<3;i++){
    const x=(i-1)*1.02,r=radiuses[i],y=levels[i];
    k.round('iron',i===1?0x9da195:pipe,[x,y,-dist],[x,y,dist],r);
    k.round('iron',pipe,[x,y,dist],[x,y-1.02,dist+.88],r);
    k.round('iron',pipe,[x,y-1.02,dist+.88],[x,.28,dist+.88],r);
    k.round('concrete',concrete,[x,0,dist+.88],[x,.38,dist+.88],r+.28);
  }
}

function switchHouse(k,{w,d,h,high,isPump=false}){
  const f=d/2;
  k.slab('concrete',0x777d72,[0,.03,0],[w+2.5,.93,d+2.25]);
  k.slab('concrete',0x969891,[0,.5+h*.5,0],[w,h,d]);
  k.slab('sheet',0x727e7d,[0,h+.57,0],[w+1.34,.26,d+1.24]);
  k.slab('concrete',0x777f7a,[0,h+.39,0],[w+1.51,.13,d+1.39]);
  for(const side of [-1,1]){
    const x=side*w*.50;
    k.slab('concrete',0x737f78,[x,h*.45,0],[.24,h*.83,.38]);
    for(const z of [-f*.57,f*.22])k.slab('glass',glass,[x+side*.087,h*.71,z],[.16,1.1,2.88]);
  }
  for(let x=-w*.36;x<w*.49;x+=4.8){
    k.slab('iron',wetIron,[x,1.71,f+.06],[2.55,2.86,.21]);
    k.slab('enamel',0x72877e,[x,1.71,f+.17],[2.32,2.62,.062]);
    k.slab('iron',frame,[x,3.18,f+.26],[2.84,.15,.55]);
    k.slab('glass',0x6a8b84,[x,h-.72,f+.083],[1.49,.66,.091]);
    if(high)for(let i=0;i<8;i++)k.slab('iron',0x5d6862,[x,2.53-i*.13,f+.204],[1.78,.042,.049],[.26,0,0]);
  }
  k.slab('enamel',0x8f9385,[-w*.28,h+.93,-f*.13],[2.41,.64,1.74]);
  k.slab('iron',0x63756f,[-w*.28,h+1.3,-f*.13],[2.62,.14,1.93]);
  // The intake face borders the quay. Model the covered motor bay on
  // the other side with full-depth piers, its own truss and window returns.
  const head=h+4.61,lower=h+.74;
  const nr=Math.max(3,Math.floor(w/4.53)),span=(w-1.88)/nr;
  for(let i=0;i<=nr;i++){
    const x=(i-nr*.5)*span;
    k.slab('concrete',i%2===0?0x9e9079:0x8e816d,[x,head*.50,-f-.32],[.56,head,.82]);
    k.slab('concrete',frame,[x,.77,-f-.37],[1.08,1.55,1.1]);
    if(i===nr)continue;
    const u=x+span*.5;
    k.slab('glass',glass,[u,h*.64,-f-.09],[span-.52,2.89,.163]);
    k.slab('iron',wetIron,[u,h*.64-1.55,-f-.19],[span-.35,.27,.42]);
    if(high)for(const e of [-1,1])k.slab('iron',frame,[u+e*span*.172,h*.64,-f-.28],[.11,2.97,.15]);
  }
  const rise=isPump?1.83:1.31,peak=head+rise;
  for(const sign of [-1,1]){
   const x=sign*(w*.5-.91);
   k.slab('sheet',0x687979,[x,(lower+head)*.5,-.18],[.32,head-lower,d-.6]);
   k.slab('glass',glass,[x+sign*.21,head-1.57,-.16],[.19,1.94,d*.63]);
   const z=sign*(f-.24);
   k.slab('sheet',0x77837c,[0,lower+.56,z],[w-1.69,1.16,.36]);
   k.slab('glass',glass,[0,head-1.38,z],[w-1.79,2.76,.27]);
   for(let i=0;i<=nr;i++)
    k.slab('iron',wetIron,[(i-.5*nr)*span,head-1.32,z+sign*.19],[.217,2.85,.28]);
   k.slab('sheet',0x5e726f,[0,(head+peak)*.5,sign*f*.5],[w+.13,.273,Math.hypot(f,rise)+.95],
    [sign*Math.atan2(rise,f),0,0]);
   const gable=[[x,head,-f],[x,peak,0],[x,head,f]];
   k.face('sheet',frame,sign>0?gable:gable.reverse());
   k.slab('iron',0x874531,[0,head+.05,sign*f],[w,.33,.69]);
  }
  if(!isPump)return;
  for(const x of [-w*.31,w*.12,w*.37]){
    const R=x>0?.41:.56;
    k.round('iron',pipe,[x,1.06,f+.1],[x,1.06,f+3.18],R);
    k.round('iron',pipe,[x,1.06,f+3.18],[x,.37,f+4.8],R);
    k.round('iron',wetIron,[x,1.06,f+1.03],[x,1.06,f+1.30],R*1.20);
    k.slab('concrete',0x8f9487,[x,.43,f+2.07],[1.47,.80,.94]);
  }
}

export function buildEstuaryWorks({T,place,ground}){
  const cone={low:new T.ConeGeometry(1,1,24),high:new T.ConeGeometry(1,1,64)};
  try {
    for(const [index,[x,z,r,h,paint]] of EAST_TANKS.entries()){
      place(`East refinery / storage vessel ${index+1}`,[x,z],index*.71,
        (k,detail)=>tank(k,{r,h,paint,index,high:detail,roof:detail?cone.high:cone.low}),{near:130});
    }
    // Oilseed storage, segregated from the grain gallery on the north bank.
    // These are always beyond the near range. Batch pipework and vessels.
    for(const [x,z,rows] of [
      [448,1166,[[-43,1,18,21],[-3,-6,13,22],[30,4,15,17],[9,26,12,17]]],
      [82,1182,[[-9,0,16,19],[24,-12,13,15],[-17,40,19,22]]]
    ]){
      place('North channel / oilseed tanks and manifold',[x,z],0,(k,detail,h)=>{
        for(const [index,[u,v,r,height]] of rows.entries()){
          const base=ground(x+u,z+v)-h;
          const move=pt=>[pt[0]+u,pt[1]+base,pt[2]+v];
          const offset={
            round:(kind,c,a,b,r)=>k.round(kind,c,move(a),move(b),r),
            add:(g,kind,c,p,...args)=>k.add(g,kind,c,move(p),...args)
          };
          tank(offset,{r,h:height,paint:index%2?0xaaa999:0x8e9893,index,high:false,roof:cone.low});
        }
        const tube=Array.from({length:11},(_,j)=>[j*11-55,4.65,-31]);
        tube.forEach(([u,y,v],j)=>{
          k.beam('iron',frame,[u,-1,v],[u,y,v],.38);
          if(j>0)k.round('iron',pipe,tube[j-1],tube[j],.37);
        });
      },{range:1230,silhouette:true,shadows:false});
    }
  }finally {cone.low.dispose();cone.high.dispose();}
  for(const [x,z,length,yaw] of [[773,-239,62,0],[775,-354,76,-.08],[673,-285,108,Math.PI*.50],[834,-350,113,.03],[687,-423,61,Math.PI*.51]]){
    place('East refinery / product headers',[x,z],yaw,(k,detail)=>pipeRack(k,{length,high:detail}),{near:147});
  }
  place('East refinery / vapour recovery and flare tower',[730,-497],.28,(k,detail)=>{
    k.slab('concrete',0x93948a,[0,-.05,0],[25.6,.50,20.4]);
    k.slab('sheet',0x949d96,[0,2.16,-2.0],[13.0,4.35,11.0]);
    for(const x of [-4.4,1.7,7.0]){
      const h=17.6+(x+4.4)*.69;
      k.round('vessel',0x9b9e92,[x,.27,3.7],[x,h,3.7],1.45);
      k.round('iron',wetIron,[x,h-.32,3.7],[x,h+.015,3.7],1.49);
      k.round('concrete',concrete,[x,-.37,3.7],[x,.39,3.7],1.96);
      k.round('iron',frame,[x,h-6.35,3.7],[x,h-6.09,3.7],2.54);
      k.round('iron',frame,[x,h-1.46,3.7],[x,h-1.21,3.7],2.29);
      if(detail)for(const a of [h-6.00,h-1.12])for(let j=0;j<12;j++){
        const u=j*TAU/12,v=(j+1)*TAU/12;
        const q=(u,y)=>[x+2.23*Math.cos(u),y,3.7+2.23*Math.sin(u)];
        k.beam('iron',0x94998a,q(u,a),q(u,a+.71),.044);
        k.beam('iron',0x94998a,q(u,a+.71),q(v,a+.71),.045);
      }
    }
    k.round('iron',0x889087,[-8.1,.20,-4.1],[-8.1,27.3,-4.1],.56);
    k.round('enamel',0x9e7765,[-8.1,23.0,-4.1],[-8.1,26.46,-4.1],.57);
    k.round('iron',wetIron,[-8.1,26.62,-4.1],[-8.1,27.77,-4.1],.65);
    for(const e of [-1,1]){
      k.beam('iron',frame,[-8.1+e*3,0,-4.1],[-8.1+e*.22,24.8,-4.1],.15);
      k.beam('iron',frame,[-8.1,0,-4.1+e*3],[-8.1,24.8,-4.1+e*.22],.15);
    }
  },{near:142});
  for(const [x,z,w,d,h,yaw,pump] of [
    [688,-493,29,18,7.3,-Math.PI*.64,false],
    [693,113,21,18,6.5,0,true],
    [355,-868,29,15,6.3,3.09,true],
    [108,-868,23,18,7.3,.22,true],
    [-160,-799,23,13,5.6,-1.83,true],
    [-107,-683,23,13,5.6,1.64,false]
  ]){
    place(pump?'Estuary / drainage pumping station':'East refinery / utility switchhouse',[x,z],yaw,
      (k,detail)=>switchHouse(k,{w,d,h,high:detail,isPump:pump}),{near:130});
  }
}

export function buildEastCanal({T,attach,track,ground}){
  const canal=EAST_CANAL;
  const middle=track.project(842,canal.centre(842)).s,p=track.sample(middle);
  attach('East causeway / prestressed beams and reinforced piers',[p.x,p.z],0,(k,detail,y)=>{
    for(let s=middle-43;s<middle+43;s+=2.9){
      const A=track.sample(s),B=track.sample(s+2.9);
      const at=(q,d,h)=>[q.x-p.x+Math.cos(q.yaw)*d,q.y-y+h,q.z-p.z-Math.sin(q.yaw)*d];
      // Align each cross-section with the local road normal. A shortest-arc
      // beam rotation can roll a wide deck above the asphalt on a curved span.
      const strip=(left,right,top,depth,color)=>{
        const q=(d,h)=>[at(A,d,h),at(B,d,h)],a=q(left,top),b=q(right,top),
          c=q(left,top-depth),d=q(right,top-depth);
        k.face('concrete',color,[a[0],a[1],b[1],b[0]]);
        k.face('concrete',color,[d[0],d[1],c[1],c[0]]);
        k.face('concrete',color,[c[0],c[1],a[1],a[0]]);
        k.face('concrete',color,[b[0],b[1],d[1],d[0]]);
      };
      strip(-8.30,8.30,-.17,.58,0x8b8e88);
      for(const edge of [-8.57,8.05])strip(edge,edge+.52,-.13,1.23,0x89918a);
      for(const d of [-5.0,-2.43,0,2.43,5.0])strip(d-.46,d+.46,-.59,1.10,0x797f7b);
    }
    for(const off of [-25,17]){
      const q=track.sample(middle+off);
      const bx=q.x-p.x,bz=q.z-p.z,a=[0,q.y-y-1.94,0];
      const X=d=>bx+Math.cos(q.yaw)*d,Z=d=>bz-Math.sin(q.yaw)*d;
      k.beam('concrete',concrete,[X(-7.4),a[1],Z(-7.4)],[X(7.4),a[1],Z(7.4)],1.28,1.79);
      for(const side of [-1,1]){
        const x=X(side*4.7),z=Z(side*4.7),bottom=canal.bottom-y+.21;
        k.round('concrete',0x838980,[x,bottom,z],[x,a[1],z],1.07);
        k.round('concrete',0x8a8d82,[x,bottom-.41,z],[x,bottom+.55,z],1.73);
        k.slab('rubber',0x444d48,[x,a[1]+.62,z],[1.35,.26,1.85],[0,q.yaw,0]);
      }
    }
  },{near:165,bridge:true});
  for(const side of [-1,1])for(const start of [704,801,898,995]){
    const z=canal.centre(start)+side*(canal.halfWidth+2.95);
    attach('East canal / segmented cap and sheet pile wall',[start,z],0,(k,detail,y)=>{
      for(let d=0;d<93;d+=9.3){
        const h=ground(start+d,z+d*.065);
        const top=Math.max(.78,h+.16),bottom=canal.bottom+.16;
        k.slab('iron',0x5f6b61,[d+4.65,(top+bottom)*.5-y,d*.065+.30],[9.33,top-bottom,.63],[0,-.065,0]);
        k.slab('concrete',0x909087,[d+4.65,top+.095-y,d*.065+.30],[9.29,.22,.87],[0,-.065,0]);
        if(detail)for(let e=.5;e<9.3;e+=.72)k.slab('iron',0x6e7b70,[d+e,(top+bottom)*.5-y,(d+e)*.065-side*.35],[.15,top-bottom,.24]);
      }
    },{near:135,bridge:true});
  }
  for(const [x,z] of [[709,canal.centre(709)-19.6],[709,canal.centre(709)+20.1]]){
    attach('East canal / sluice towers and steel lifting gear',[x,z],0,(k,detail,y)=>{
      const base=canal.bottom-y;
      k.slab('concrete',concrete,[0,base+5.35,0],[3.55,11.10,4.40]);
      k.slab('iron',wetIron,[0,base+9.65,0],[4.48,.28,5.38]);
      k.slab('enamel',0x878f82,[0,base+10.69,0],[2.90,1.80,2.45]);
      k.slab('glass',glass,[0,base+10.94,1.23],[2.12,.79,.088]);
      for(const e of [-1,1]){
        k.beam('iron',wetIron,[e*1.48,base+.95,-2.22],[e*1.48,base+10.5,-2.22],.31);
        k.slab('enamel',0x79897c,[e*1.61,base+8.56,0],[.14,.74,3.74]);
      }
    },{near:115,bridge:true});
  }
  const permit=-Math.atan(.065),de=canal.x1-canal.x0,w=2*(canal.halfWidth+8);
  const water=new T.Mesh(new T.PlaneGeometry(de,w),attach.waterMaterial);
  water.name='East canal / surface at tidal datum';
  water.rotation.set(-Math.PI/2,0,permit);
  water.position.set((canal.x0+canal.x1)/2,canal.level,canal.centre((canal.x0+canal.x1)/2));
  water.receiveShadow=true;
  attach.group.add(water);
}

export function buildEstuaryPonds({T,attach,ground,track,low}){
  const material=attach.waterMaterial;
  for(const pond of SOUTH_PONDS){
    const support=new T.CircleGeometry(1,low?26:52);
    support.rotateX(-Math.PI/2);
    const position=support.attributes.position;
    for(let i=0;i<position.count;i++){
      const z=position.getZ(i)*pond.rz*1.28,x=position.getX(i)*pond.rx*1.28-.29*z;
      position.setXYZ(i,x,0,z);
    }
    support.computeBoundingSphere();
    const water=new T.Mesh(support,material);
    water.position.set(pond.x,pond.level,pond.z);
    water.receiveShadow=true;
    water.name='South dyke / rainwater attenuation pond';
    attach.group.add(water);
  }
  const blade=new T.BufferGeometry();
  // The reed material multiplies its vertex colour by the individual plant
  // tint. A missing stream on the old strip turned the entire marsh black.
  // Curl both edges back from a raised midrib. Shade only the buried root.
  const xyz=[],rgb=[],uv=[],idx=[];
  for(const [i,[y,bend,width,ridge,t]] of [
    [-.084,0,.021,.009,.42],[.23,.012,.036,.014,.74],
    [.495,.064,.026,.011,1],[.71,.172,.006,.006,1.19]
  ].entries()){
    for(const edge of [-1,0,1]){
      xyz.push(edge*width+.04*y,y,bend+(edge===0?ridge:0));
      rgb.push(t*.98,t,t*.86);
      uv.push((edge+1)*.5,i/3);
    }
    if(i>0)for(const n of [i*3-3,i*3-2])idx.push(n,n+1,n+4,n,n+4,n+3);
  }
  blade.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  blade.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  blade.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  blade.setIndex(idx);
  blade.computeVertexNormals();
  function scrub(x0,z0,seed,north=false){
    let state=seed>>>0;
    const r=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const spread=42,attempts=low?124:218,patch=[];
    for(let n=0;n<attempts;n++){
      const x=(r()-.5)*spread,z=(r()-.5)*(spread*.81),wx=x0+x,wz=z0+z;
      const p=track.project(wx,wz),gap=Math.hypot(wx-p.x,wz-p.z),wet=ground(wx,wz);
      if(gap<12||wet<.22||north&&wx>347&&wx<371&&wz<937||r()>.43+estuaryMeadow(wx,wz,gap)*.5)continue;
      const color=wet<.9?0x8d8658:r()>.68?0x8b8561:r()>.55?0x6e7651:0x697453;
      const h=wet<1.30?.73+r()*.68:.21+r()*.67;
      for(let i=0;i<6;i++){
        const side=r()>.5?1:-1, angle=r()*TAU;
        const dx=(r()-.5)*.46,dz=(r()-.5)*.46;
        patch.push({x:x+dx,z:z+dz,w:.79+.22*r(),h:h*(.49+r()*.59),
          y:ground(wx+dx,wz+dz)-.023,side,angle,color,far:n<124&&i<3});
      }
    }
    const batch=blades=>{
      const mesh=new T.InstancedMesh(blade,attach.reedMaterial,blades.length);
      const pose=new T.Object3D(),tint=new T.Color();
      for(const [i,p] of blades.entries()){
        pose.position.set(p.x,p.y,p.z);
        pose.scale.set(p.w,p.h,1);
        pose.rotation.set(-p.side*.30,p.angle,p.side*.27,'YXZ');
        pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);mesh.setColorAt(i,tint.setHex(p.color));
      }
      mesh.computeBoundingSphere();
      mesh.receiveShadow=true;
      return mesh;
    };
    const lod=new T.LOD();
    lod.name=north?'North tideworks / creeping salt meadow':'South dyke / mixed salt grasses and reed fringe';
    lod.position.set(x0,0,z0);
    if(!low)lod.addLevel(batch(patch),0);
    lod.addLevel(batch(patch.filter(p=>p.far)),low?0:93,.10);
    lod.addLevel(new T.Group(),276,.13);
    attach.group.add(lod);
  }
  for(const [i,[x,z]] of [
    [538,-813],[500,-818],[461,-845],[413,-875],[352,-902],[305,-910],
    [258,-920],[211,-909],[175,-901],[122,-877],[82,-846],[41,-851],[-12,-858],
    [-51,-865],[-94,-849],[-145,-826],[-172,-788],[-189,-747],[-182,-708],
    [-142,-702],[-96,-692],[-55,-684],[3,-686],[36,-665],[68,-664],
    [89,-637],[153,-557],[178,-505],[332,-822],[268,-849],[201,-840],
    [170,-819],[139,-788],[167,-766],[224,-754],[271,-761],[305,-777],
    [-126,-791],[-81,-757],[-111,-704],[77,-923],[136,-917],[33,-932],[214,-977],[152,-985],[107,-857]
  ].entries())scrub(x,z,8382+i*38);
  for(const [i,[x,z]] of [[326,929],[382,955],[403,938],[297,920],[275,913],[212,889],[163,851],[62,859]].entries())scrub(x,z,2904+i*51,true);
}
