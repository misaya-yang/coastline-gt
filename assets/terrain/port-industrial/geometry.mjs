// Small original static assembly kit. Meshes are merged by finish and retain metre UVs.
export function assembly(T,materials,{segments=16}={}){
  const root=new T.Group(),batches=new Map();
  const box=new T.BoxGeometry(1,1,1);
  const cylinder=new T.CylinderGeometry(1,1,1,segments);
  const node=new T.Object3D(),nmat=new T.Matrix3(),v=new T.Vector3(),n=new T.Vector3(),col=new T.Color();
  const up=new T.Vector3(0,1,0),dir=new T.Vector3();

  function add(source,kind,color,point=[0,0,0],size=[1,1,1],rotation=null,metres=1){
    let batch=batches.get(kind);
    if(!batch){batch={xyz:[],normal:[],uv:[],color:[]};batches.set(kind,batch);}
    node.position.fromArray(point);node.scale.fromArray(size);
    if(rotation?.isQuaternion)node.quaternion.copy(rotation);
    else node.rotation.set(...(rotation||[0,0,0]));
    node.updateMatrix();nmat.getNormalMatrix(node.matrix);col.setHex(color);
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
  function face(kind,color,points,uvScale=.5){
    const position=[],uv=[];
    for(let i=1;i<points.length-1;i++){
      for(const point of [points[0],points[i],points[i+1]]){
        position.push(...point);
        uv.push((point[0]+point[2])*uvScale,(point[1]+point[2]*.087)*uvScale);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();add(g,kind,color);g.dispose();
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
      g.computeBoundingBox();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,materials[kind]);mesh.name=`${name} / ${kind}`;mesh.receiveShadow=true;root.add(mesh);
    }
    box.dispose();cylinder.dispose();
    return root;
  }
  return {add,slab,round,beam,face,profile,finish};
}
