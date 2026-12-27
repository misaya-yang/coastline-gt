// Small original static assembly kit. Meshes are merged by finish and retain metre UVs.
export function assembly(T,materials,{segments=16}={}){
  const root=new T.Group(),batches=new Map();
  const box=new T.BoxGeometry(1,1,1);
  const cylinder=new T.CylinderGeometry(1,1,1,segments);
  const node=new T.Object3D(),nmat=new T.Matrix3(),v=new T.Vector3(),n=new T.Vector3(),col=new T.Color();
  const up=new T.Vector3(0,1,0),dir=new T.Vector3();

  function batchFor(kind){
    if(!batches.has(kind))batches.set(kind,{xyz:[],normal:[],uv:[],color:[]});
    return batches.get(kind);
  }
  function add(source,kind,color,point=[0,0,0],size=[1,1,1],rotation=null,metres=1){
    const batch=batchFor(kind);
    node.position.fromArray(point);node.scale.fromArray(size);
    if(rotation?.isQuaternion)node.quaternion.copy(rotation);
    else node.rotation.set(...(rotation||[0,0,0]));
    node.updateMatrix();nmat.getNormalMatrix(node.matrix);col.setHex(color);
    // Retain individual uprights before merging by finish. A single batch
    // can include both sides of a warehouse and the truss over a live road.
    // Store local centre, vertical interval, and two horizontal half axes.
    // A zero second axis marks a round section, with radius in the first.
    const e=node.matrix.elements;
    if(Math.abs(e[5])>.37 && Math.abs(e[5])>=.98*Math.abs(size[1])){
      const h=.5*Math.abs(e[5]);
      if(source===box && Math.min(size[0],size[2])>=.06 && Math.max(size[0],size[2])>=.13){
        (batch.uprights??=[]).push(e[12],e[14],e[13]-h,e[13]+h,e[0]*.5,e[2]*.5,e[8]*.5,e[10]*.5);
      }else if(source===cylinder && size[0]>=.07){
        (batch.uprights??=[]).push(e[12],e[14],e[13]-h,e[13]+h,size[0],0,0,0);
      }
    }
    const p=source.attributes.position,uv=source.attributes.uv,normal=source.attributes.normal,index=source.index;
    const count=index?.count??p.count;
    for(let j=0;j<count;j++){
      const i=index?index.getX(j):j;
      v.fromBufferAttribute(p,i).applyMatrix4(node.matrix);batch.xyz.push(v.x,v.y,v.z);
      n.fromBufferAttribute(normal,i).applyNormalMatrix(nmat);batch.normal.push(n.x,n.y,n.z);
      batch.uv.push(uv.getX(i)*metres+point[2]*.137,uv.getY(i)*metres+point[0]*.183);
      batch.color.push(col.r,col.g,col.b);
    }
  }

  function slab(kind,color,point,size,orientation){add(box,kind,color,point,size,orientation,Math.max(...size)/2);}
  function round(kind,color,a,b,r){
    dir.fromArray(b).sub(v.fromArray(a));const length=dir.length();
    if(length<=0.002)return;
    const axis=new T.Quaternion().setFromUnitVectors(up,dir.divideScalar(length));
    add(cylinder,kind,color,a.map((q,i)=>(q+b[i])*.5),[r,length,r],axis,length/2);
  }
  function beam(kind,color,a,b,aWidth,bWidth=aWidth){
    dir.fromArray(b).sub(v.fromArray(a));const length=dir.length();
    if(length<=0.002)return;
    const axis=new T.Quaternion().setFromUnitVectors(up,dir.divideScalar(length));
    slab(kind,color,a.map((q,i)=>(q+b[i])*.5),[aWidth,length,bWidth],axis);
  }
  // The apron and ramp walls have thousands of individual panels.
  // Write their flat triangles straight into the same finish batch. Keep
  // the Float32 rounding of the former geometry, normal and normal-matrix
  // steps so the existing port survey has identical lighting and bounds.
  const f32=Math.fround,identity=new T.Matrix3();
  function roundedNormal(){return n.set(f32(n.x),f32(n.y),f32(n.z));}
  // The local road and yard skins are cast in the same finish as the
  // sheds. Retain just their triangle offsets for tyre support, never
  // a horizontal ceiling, beam or the top of a shipping container.
  function paving(color,points){face('concrete',color,points,.5,true);}
  function face(kind,color,points,uvScale=.5,support=false){
    const b=batchFor(kind);
    col.setHex(color);
    if(kind==='concrete'&&points.length===4){
      const [a,c,d,e]=points;
      // Cast retaining panels on the weigh lane have no separate slab.
      // A panel can face either direction. Keep the paired low and high
      // edges in station order, excluding road decks and short kerbs.
      if(Math.abs(a[1]-e[1])>.4 && Math.abs(c[1]-d[1])>.4 &&
        Math.hypot(a[0]-e[0],a[2]-e[2])<.43 && Math.hypot(c[0]-d[0],c[2]-d[2])<.43){
        const j=b.xyz.length/3;
        (b.wallFaces??=[]).push(j,j+1,j+5,j+2);
      }
    }
    // Adding zero reproduces the signed-zero result of an identity transform.
    for(let i=1;i<points.length-1;i++){
      const j=b.xyz.length;
      for(const point of [points[0],points[i],points[i+1]]){
        b.xyz.push(f32(point[0])+0,f32(point[1])+0,f32(point[2])+0);
        b.uv.push((point[0]+point[2])*uvScale,(point[1]+point[2]*.087)*uvScale);
        b.color.push(col.r,col.g,col.b);
      }
      v.fromArray(b.xyz,j+3);
      n.fromArray(b.xyz,j+6).sub(v).cross(dir.fromArray(b.xyz,j).sub(v));
      roundedNormal().normalize();
      if(support&&Math.abs(n.y)>.86)(b.paving??=[]).push(j/3);
      roundedNormal().applyNormalMatrix(identity);
      for(let k=0;k<3;k++)b.normal.push(n.x,n.y,n.z);
    }
  }
  function profile(kind,color,zy,width,{x=0,bevel=.04}={}){
    const outline=new T.Shape();
    zy.forEach(([z,y],i)=>i?outline.lineTo(-z,y):outline.moveTo(-z,y));outline.closePath();
    const g=new T.ExtrudeGeometry(outline,{depth:width-2*bevel,bevelEnabled:bevel>0,bevelThickness:bevel,
      bevelSize:bevel,bevelSegments:1,curveSegments:1});
    g.rotateY(Math.PI/2);g.translate(x-(width-2*bevel)/2,0,0);add(g,kind,color,[0,0,0],[1,1,1],null,.5);g.dispose();
  }
  function finish(name){
    root.name=name;
    for(const [kind,b] of batches){
      const g=new T.BufferGeometry();
      for(const [key,stream,n] of [['position',b.xyz,3],['normal',b.normal,3],['color',b.color,3],['uv',b.uv,2]])g.setAttribute(key,new T.Float32BufferAttribute(stream,n));
      if(b.paving)g.userData.paving=new Uint32Array(b.paving);
      if(b.uprights)g.userData.uprights=new Float32Array(b.uprights);
      if(b.wallFaces)g.userData.wallFaces=new Uint32Array(b.wallFaces);
      g.computeBoundingBox();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,materials[kind]);mesh.name=`${name} / ${kind}`;mesh.receiveShadow=true;root.add(mesh);
    }
    box.dispose();cylinder.dispose();
    return root;
  }
  return {add,slab,round,beam,face,paving,profile,finish};
}
