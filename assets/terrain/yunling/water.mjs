import {installBayinRiverSurface} from '../bayin-pools.mjs';

// One downhill channel, an inside floodplain and the perched lake above its
// east bank. The survey also supplies depth, exposed bars and bank shelter.
export function waterways(T,group,basin,weather,low){
 const {river,groundY}=basin;
 const points=[],uv=[],indices=[];
 function grid(rows,cols,at){
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const u=i/cols*2-1,v=j/rows;
   const [x,y,z]=at(u,v);
   const id=points.length/3;
   points.push(x,y,z);uv.push(v,u);
   if(i&&j){
    const a=id-cols-2,b=id-1;
    indices.push(a,b,a+1,a+1,b,id);
   }
  }
 }
 const last=river.length/4-1;
 grid(low?228:424,low?5:9,(u,v)=>{
  const i=Math.round(last*v)*4;
  const z=river[i+1],end=Math.max(0,Math.abs(z)-938);
  return [river[i]+river[i+2]*1.53*u,river[i+3]-.001*end*end,z];
 });
 grid(low?28:44,low?37:61,(u,v)=>[116+u*349,47.8,-325+v*536]);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);
 g.computeVertexNormals();
 const mesh=new T.Mesh(g);
 mesh.name='Yunling / glacial lake and flood channels';
 mesh.receiveShadow=true;
 mesh.userData.skyOccluder=false;
 group.add(mesh);
 const sheet=installBayinRiverSurface(T,mesh,groundY,weather);
 mesh.material.name='Yunling / meltwater and wet shingle';
 function flooded(x,y,z){
  if(x>-235&&x<467&&z>-326&&z<212&&y<48.2)return true;
  const i=4*Math.max(0,Math.min(last,Math.round((z-river[1])/3)));
  return Math.abs(x-river[i])<river[i+2]*1.6&&y<river[i+3]+.55;
 }
 return {update:sheet.update,flooded};
}
