// Sideblade return and grille inserts are fitted in the donor's metre space.
const bladeEdge=[
 [.316,-.209,.912],[.32,-.212,.912],[.36,-.233,.914],[.40,-.250,.916],
 [.44,-.270,.918],[.48,-.290,.920],[.52,-.310,.922],[.56,-.330,.923],
 [.60,-.350,.924],[.64,-.370,.920],[.68,-.390,.913],[.704,-.402,.908]
];
const grilleEdge=[
 [.248,.273],[.253,.288],[.265,.293],[.295,.302],[.325,.310],[.355,.321],
 [.385,.333],[.415,.342],[.445,.351],[.475,.355],[.505,.357],
 [.529,.356],[.541,.347],[.549,.327],[.553,.295]
];

export const inletMaterials={
 'inlet-duct':[0x14181b,.05,.59,0],
 'inlet-screen':[0x3d4141,.37,.43,0],
 'grille-ribs':[0x23282a,.22,.36,0],
 'grille-lip':[0x747c7f,.83,.29,0],
 'cap-alloy':[0xadadab,.79,.27,0],
 'cap-seat':[0x3d3f40,.24,.45,0]
};

const lerp=(a,b,t)=>a+(b-a)*t;
function profile(rows,y){
 const i=rows.findIndex(row=>row[0]>=y);
 if(i===0)return rows[0].slice(1);
 if(i<0)return rows.at(-1).slice(1);
 const a=rows[i-1],b=rows[i],t=(y-a[0])/(b[0]-a[0]);
 return b.slice(1).map((v,j)=>lerp(a[j+1],v,t));
}

function surfaces(T){
 const xyz=[],indices=[];
 function loft(rings,closed=false){
  const first=xyz.length/3,count=rings[0].length;
  for(const row of rings)for(const point of row)xyz.push(...point);
  const sides=closed?count:count-1;
  for(let v=0;v<rings.length-1;v++)for(let u=0;u<sides;u++){
   const a=first+v*count+u,b=first+v*count+(u+1)%count;
   indices.push(a,b,a+count,b,b+count,a+count);
  }
 }
 return {loft,mesh(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
 }};
}

function sideInlets(rolls,ducts,screens){
 const count=32,low=bladeEdge[0][0],high=bladeEdge.at(-1)[0];
 for(const sign of [1,-1]){
  function point(v,d,dz=0){
   const y=lerp(low,high,v),[z,x]=profile(bladeEdge,y);
   // The mouth pinches out at each end of the folding composite lip.
   const taper=.115+.885*Math.sin(Math.PI*v)**.45;
   return [sign*(x-d*taper),y,z+dz];
  }
  const rows=Array.from({length:count+1},(_,i)=>i/count);
  // Return to the donor face inboard of the exposed edge. The thin first
  // face stands clear of the carbon so it stays stable at grazing angles.
  rolls.loft(rows.map(v=>[[-.001,-.011],[-.002,-.004],[0,.001],[.003,.004],
   [.007,.004],[.013,.002]].map(([d,z])=>point(v,d,z))));
  ducts.loft(rows.map(v=>[[.012,.004],[.025,.002],[.045,-.005],[.062,-.016],
   [.066,-.024]].map(([d,z])=>point(v,d,z))));
  // Short ribs behind the edge follow the inner end of the throat.
  for(let i=1;i<25;i++){
   const v=i/25;
   screens.loft([v-.0016,v+.0016].map(t=>[.021,.058].map(d=>point(t,d,lerp(.005,-.01,(d-.021)/.037)))));
  }
  for(let i=1;i<5;i++){
   const d=.023+i*.0065;
   screens.loft(rows.map(v=>[d-.0007,d+.0007].map(n=>point(v,n,lerp(.005,-.01,(n-.021)/.037)))));
  }
 }
}

function fuelCap(T,parts,silver,shadow){
 const blade=parts.find(([,name])=>name==='blade');
 const target=new T.Mesh(blade[0],new T.MeshBasicMaterial({side:T.DoubleSide}));
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(1,0,0),0,.85);
 const y0=.966,z0=-.699;
 function skin(y,z){
  ray.ray.origin.set(-1.30,y,z);
  const hit=ray.intersectObject(target,false)[0];
  if(!hit)throw Error('R8 fuel cap lies outside the right sideblade');
  return hit.point.x;
 }
 const alongY=(skin(y0+.021,z0)-skin(y0-.021,z0))/.042;
 const alongZ=(skin(y0,z0+.021)-skin(y0,z0-.021))/.042;
 const yRatio=1/Math.hypot(1,alongY);
 const centerX=skin(y0,z0);
 function point(u,v,depth,flat=false){
  const y=y0+u*yRatio,z=z0+v;
  const x=flat?centerX+alongY*(y-y0)+alongZ*v:skin(y,z);
  return [x-depth,y,z];
 }
 function rings(surface,center,radii,segments,flat=false){
  surface.loft(radii.map(([r,d])=>Array.from({length:segments},(_,i)=>{
   const a=i*2*Math.PI/segments;
   return point(center[0]+r*Math.sin(a),center[1]+r*Math.cos(a),d,flat);
  })),true);
 }
 rings(shadow,[0,0],[[.056,.00045],[.054,.0012],[.049,.0013],[.047,.0013]],64);
 rings(silver,[0,0],[[.054,.0012],[.052,.0048],[.0492,.006],[.0477,.0033]],64);
 // The turned plate uses one tangent plane behind the narrow seat. Smooth
 // metal does not inherit the donor composite's low-frequency normals.
 rings(silver,[0,0],[[.046,.0051],[.0438,.006],[.040,.006],[.00001,.006]],64,true);
 shadow.loft([-.007,-.0046].map(u=>[-.036,-.033,.033,.036].map(v=>point(u,v,.00635,true))));
 for(let i=0;i<6;i++){
  const a=(i+.5)*Math.PI/3;
  const center=[.0505*Math.sin(a),.0505*Math.cos(a)];
  rings(shadow,center,[[.00206,.00625],[.00127,.00665],[.00055,.00665]],10);
 }
 target.material.dispose();
}

function trimFrontGrid(T,parts){
 const part=parts.find(([,name])=>name==='black');
 const [original]=part,p=original.attributes.position;
 const indices=original.index.array,kept=[];
 for(let i=0;i<indices.length;i+=3){
  const face=[indices[i],indices[i+1],indices[i+2]];
  const central=face.every(j=>Math.abs(p.getX(j))<.365&&p.getY(j)>.245&&
   p.getY(j)<.56&&p.getZ(j)>2.17);
  if(!central)kept.push(...face);
 }
 const panel=new T.BufferGeometry();
 for(const [name,attribute] of Object.entries(original.attributes))panel.setAttribute(name,attribute);
 panel.setIndex(kept);panel.boundingBox=original.boundingBox;panel.boundingSphere=original.boundingSphere;
 part[0]=panel;
}

function frontGrille(T,parts,louvre,liner,lip,radiator){
 trimFrontGrid(T,parts);
 const edge=y=>profile(grilleEdge,y)[0];
 const front=(x,y,d)=>[x,y,2.304-.10*(y-.264)-.225*x*x-d];
 const levels=Array.from({length:29},(_,i)=>lerp(.248,.553,i/28));
 // Close the back with an inset radiator shroud. The front lattice remains
 // visibly open and the yellow bumper is no longer visible through its cells.
 liner.loft(levels.map(y=>[-edge(y)-.007,edge(y)+.007].map(x=>front(x,y,.085))));
 const outline=[...levels.map(y=>[edge(y),y]),...levels.slice().reverse().map(y=>[-edge(y),y])];
 const perimeter=(inset,d)=>outline.map(([x,y])=>front(x*(1-inset/.35),lerp(y,.404,inset/.17),d));
 lip.loft([[0,0],[.003,.0015],[.006,.0031],[.010,.010]].map(([inset,d])=>perimeter(inset,d)),true);
 // Follow the thickened return toward the exchanger and hide donor paint
 // that used to show through the outside cells at three-quarter angles.
 liner.loft([[.009,.008],[.020,.018],[.026,.034],[.030,.059],[.029,.084]].map(([inset,d])=>perimeter(inset,d)),true);
 for(let i=-15;i<=15;i++){
  const x=i*.017;
  radiator.loft([.275,.527].map(y=>[front(x-.0008,y,.081),front(x+.0008,y,.081)]));
 }
 const cross=[[.005,.019],[.0036,.007],[.0014,.004],[-.0025,.004],[-.0046,.008],[-.005,.028]];
 for(let i=0;i<8;i++){
  const y=.268+i*.037;
  louvre.loft(Array.from({length:12},(_,j)=>{
   const x=lerp(-edge(y)+.003,edge(y)-.003,j/11);
   return cross.map(([rise,d])=>front(x,y+rise,d));
  }));
 }
 for(const x of [-.283,-.217,-.150,-.080,0,.080,.150,.217,.283]){
  louvre.loft(levels.map(y=>[
   front(x-.0037,y,.035),front(x-.0034,y,.017),front(x-.0013,y,.012),
   front(x+.0013,y,.012),front(x+.0034,y,.017),front(x+.0037,y,.035)
  ]));
 }
 // Narrow mounting bridge follows the grille curvature and bridges only
 // the middle cells. The black insert does not interrupt the body lines.
 liner.loft([.403,.410,.461,.470].map((y,i)=>[-.178,-.171,.171,.178].map(x=>
  front(x,y,i===0||i===3?.007:.0))));
}

export function fitAirInlets(T,parts){
 const buckets=Object.fromEntries(['blade',...Object.keys(inletMaterials)].map(name=>[name,surfaces(T)]));
 const duct=buckets['inlet-duct'],screen=buckets['inlet-screen'];
 // Project the cap against the original blade before adding the mouth return.
 fuelCap(T,parts,buckets['cap-alloy'],buckets['cap-seat']);
 sideInlets(buckets.blade,duct,screen);
 frontGrille(T,parts,buckets['grille-ribs'],duct,buckets['grille-lip'],screen);
 for(const [name,bucket] of Object.entries(buckets))parts.push([bucket.mesh(),name]);
}
