// Use the selected car's actual immutable geometry; no duplicate vertex/index
// buffers, second download, or per-driving-frame geometry traversal.
export function buildGhostCar(T,root){
 root.updateWorldMatrix(true,true);
 const toLocal=new T.Matrix4().copy(root.matrixWorld).invert();
 const copy=new T.Group(),material=new T.MeshBasicMaterial({color:0x80bcf5,opacity:.24,transparent:true,depthWrite:false});
 copy.name='Selected car replay silhouette';
 root.traverseVisible(o=>{
   if(!o.isMesh||!o.visible||!o.geometry?.attributes?.position||Array.isArray(o.material)||o.material?.transparent||o.material?.uniforms||
      /shadow|plume|flame|glass|driver|steering wheel|suspension links|wheel tubs|headlight|tail light|brake light|interior|caliper|cabin|stitch|bolt|seat|pedal/i.test(o.name))return;
   // Cull minute body-detail parts: the translucent silhouette is read from
   // chase distance and this keeps the number of replay draw calls bounded.
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
   const size=o.geometry.boundingBox.getSize(new T.Vector3());
   if(Math.max(size.x,size.y,size.z)<.11)return;
   const m=new T.Mesh(o.geometry,material);m.name=o.name;m.matrixAutoUpdate=false;
   m.matrix.multiplyMatrices(toLocal,o.matrixWorld);copy.add(m);
 });
 if(!copy.children.length){material.dispose();return null;}
 return copy;
}
