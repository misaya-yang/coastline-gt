// Recessed carbon diffuser with four visible outlets. The two further
// downward-facing outlets sit behind the diffuser and need no visible mesh.
const mounts = [-.166, -.058, .058, .166];
const octagon = [[-.80,-1],[.80,-1],[1,-.53],[1,.55],[.73,1],[-.73,1],[-1,.55],[-1,-.53]];

export function rearAssembly(T){
  // Each diffuser part is fitted in the gap formerly occupied by the donor's
  // one-piece chrome shell. A raked mouth follows the underbody line.
  const strips = [[],[],[]];
  function loop(center, y, xRadius, yRadius, depth){
    return octagon.map(([x, v]) => [
      center + x*xRadius, y + v*yRadius, depth + v*.008 + Math.abs(center + x*xRadius)*.064
    ]);
  }
  function sides(target, shapeA, shapeB){
    for(let i=0;i<octagon.length;i++){
      const j=(i+1)%octagon.length;
      target.push(...shapeA[i],...shapeA[j],...shapeB[i],...shapeB[i],...shapeA[j],...shapeB[j]);
    }
  }
  function cap(target, shape){
    for(let i=1;i<shape.length-1;i++) target.push(...shape[0],...shape[i],...shape[i+1]);
  }
  const collar=loop(0,.352,.239,.054,-2.139);
  const collarLip=loop(0,.352,.225,.046,-2.157);
  const backplate=loop(0,.354,.218,.042,-2.118);
  sides(strips[0],collar,collarLip);
  sides(strips[0],collarLip,backplate);
  cap(strips[2],loop(0,.354,.215,.040,-2.076));
  for(const x of mounts){
    const outer=loop(x,.354,.050,.032,-2.152);
    const lip=loop(x,.354,.0465,.0285,-2.160);
    const throat=loop(x,.355,.043,.026,-2.154);
    const liner=loop(x,.359,.038,.023,-2.089);
    sides(strips[0],loop(x,.356,.043,.029,-2.109),outer);
    sides(strips[1],outer,lip);
    sides(strips[1],lip,throat);
    sides(strips[2],throat,liner);
    cap(strips[2],liner);
  }
  const finishes = [
    {name:'Dark machined titanium housing',color:0x464342,metalness:.70,roughness:.41},
    {name:'Heat-tempered titanium lips',color:0x777175,metalness:.82,roughness:.33},
    {name:'Carbon deposits inside the exhausts',color:0x151210,metalness:.06,roughness:.85}
  ];
  return strips.map((position,i)=>{
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material=new T.MeshStandardMaterial({...finishes[i],side:T.DoubleSide});
    const object=new T.Mesh(geometry,material);
    object.name='Chiron / '+material.name;
    object.receiveShadow=true;
    return object;
  });
}

// Leave the polished C-line, the front trim and every wheel as they were.
// The old broad exhaust was packed into the same mesh as the C-line.
export function retainBrightwork(T, geometry){
  const p=geometry.attributes.position,index=geometry.index.array,kept=[];
  function isTailOutlet(i){
    return Math.abs(p.getX(i))<.246 && p.getY(i)<.436 && p.getZ(i)<-1.893;
  }
  for(let i=0;i<index.length;i+=3){
    if(!(isTailOutlet(index[i])&&isTailOutlet(index[i+1])&&isTailOutlet(index[i+2])))
      kept.push(index[i],index[i+1],index[i+2]);
  }
  // Attribute buffers are shared with the asset. Only the index is changed.
  const visible=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(geometry.attributes)) visible.setAttribute(name,attr);
  visible.setIndex(kept);
  visible.boundingSphere=geometry.boundingSphere;
  visible.boundingBox=geometry.boundingBox;
  return visible;
}

// Twelve mm recessed apertures in the cooling exits. Baked positions sample
// the donor's back-wall curvature. The cells sit behind the lamp bar, the
// surround and the center aerodynamic strut.
const coolingCache=new WeakMap();
export function rearCoolingGrilles(T){
  if(!coolingCache.has(T)){
    const position=[],index=[];
    const spacing=.0155;
    const edges=[[1,0],[.5,.866],[-.5,.866],[-1,0],[-.5,-.866],[.5,-.866]];
    function cell(x,y,sign,z){
      for(let i=0;i<3;i++){
        const a=edges[i],b=edges[i+1];
        const ax=x+a[0]*spacing,ay=y+a[1]*spacing;
        const bx=x+b[0]*spacing,by=y+b[1]*spacing;
        const dx=(ay-by)*.00114/spacing,dy=(bx-ax)*.00114/spacing;
        const k=position.length/3;
        for(const [u,v] of [[ax-dx,ay-dy],[ax+dx,ay+dy],[bx+dx,by+dy],[bx-dx,by-dy]]){
          position.push(sign*u,v,z(u,v));
        }
        index.push(k,k+1,k+2,k,k+2,k+3);
      }
    }
    for(const sign of [-1,1]){
      // Outboard cavities recede approximately 50 mm by the outer edges.
      for(let i=0;i<14;i++) for(let j=0;j<7;j++){
        const x=.455+i*spacing*1.5,y=.450+(j+.5*(i%2))*Math.sqrt(3)*spacing;
        if(x>.768+.09*(y-.5)||y>.634-.06*(x-.45)||x<.464-.08*(y-.48))continue;
        cell(x,y,sign,(u,v)=>-1.914+.118*(u-.455)+.013*(v-.55));
      }
      // Central heat-exchanger recess, separate from the outer exit duct.
      for(let i=0;i<12;i++)for(let j=0;j<4;j++){
        const x=.012+i*spacing*1.5,y=.515+(j+.5*(i%2))*Math.sqrt(3)*spacing;
        if(x+.22*(y-.55)>.268)continue;
        cell(x,y,sign,(u,v)=>-2.092+.047*u-.027*(v-.54));
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setIndex(index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m=new T.MeshStandardMaterial({name:'Chiron / expanded cooling-outlet mesh',color:0x323437,
      metalness:.44,roughness:.51,side:T.DoubleSide});
    coolingCache.set(T,[g,m]);
  }
  const [geometry,material]=coolingCache.get(T);
  const mesh=new T.Mesh(geometry,material);
  mesh.name=material.name;
  mesh.receiveShadow=true;
  return mesh;
}
