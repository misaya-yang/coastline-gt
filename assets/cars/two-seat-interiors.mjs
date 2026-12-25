// Cabin surfaces fitted to the compressed donor models' greenhouse openings.
import {cabinSurface} from './optical-materials.mjs';
import {mountDetailedCabin,refitDetailedCabin} from './detailed-cabins.mjs';
export {refitDetailedCabin};

const shape = {
  r8: {
    seat:[.318,.506,.025],dash:[.807,.781],tunnel:[.166,.61,.104],
    window:[.63,.531],headrest:[.117,.137,.063],cockpit:[0x272421,0x595049,0x363633,0x737771],
    seatRows:[[0,.201,.074,0],[.106,.219,.089,-.006],[.251,.190,.058,-.058],
              [.383,.216,.064,-.100],[.439,.192,.035,-.120],[.468,.133,.028,-.138]]
  },
  amggt: {
    seat:[.342,.548,-.498],dash:[.103,.861],tunnel:[.169,.56,-.329],
    window:[.77,.526],headrest:[.116,.161,.057],cockpit:[0x2b2b29,0x756557,0x454241,0x8b8781],
    seatRows:[[0,.190,.079,0],[.092,.214,.092,-.022],[.260,.196,.060,-.078],
              [.393,.223,.068,-.133],[.473,.157,.035,-.146],[.502,.122,.025,-.163]]
  },
  svj: {
    seat:[.314,.425,.132],dash:[1.011,.701],tunnel:[.147,.497,.486],
    window:[.68,.509],headrest:[.105,.121,.059],cockpit:[0x282a29,0x55524c,0x3b3b36,0x797a70],
    seatRows:[[0,.178,.068,0],[.082,.198,.074,-.005],[.223,.163,.050,-.058],
              [.342,.194,.063,-.099],[.405,.151,.047,-.127],[.441,.103,.032,-.141]]
  }
};
const cache=new WeakMap();

function createCabinGeometry(T,model){
  const plan=shape[model],groups=Array.from({length:5},()=>({position:[],normal:[],index:[]}));
  const sphere=new T.SphereGeometry(1,16,12);
  const box=new T.BoxGeometry(1,1,1);
  const clock=new T.TorusGeometry(1,.13,8,30);
  const vent=new T.CylinderGeometry(1,1,1,16);
  const local=new T.Vector3();
  const turn=new T.Euler();
  function merge(type,geometry,position,scale,tilt=0){
    const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal');
    const target=groups[type],offset=target.position.length/3;
    turn.set(tilt,0,0);
    for(let i=0;i<p.count;++i){
      local.fromBufferAttribute(p,i);
      local.set(local.x*scale[0],local.y*scale[1],local.z*scale[2]).applyEuler(turn);
      target.position.push(local.x+position[0],local.y+position[1],local.z+position[2]);
      local.fromBufferAttribute(n,i);
      local.set(local.x/scale[0],local.y/scale[1],local.z/scale[2]).applyEuler(turn).normalize();
      target.normal.push(local.x,local.y,local.z);
    }
    for(const i of geometry.index.array)target.index.push(offset+i);
  }
  function seatBack(x,y,z){
    const mesh=groups[0],segments=24,offset=mesh.position.length/3;
    for(const [height,halfWidth,depth,sweep] of plan.seatRows){
      for(let i=0;i<segments;i++){
        const a=2*Math.PI*i/segments;
        const u=Math.cos(a),v=Math.sin(a);
        mesh.position.push(x+u*halfWidth,y+height,z+sweep+depth*v);
        local.set(u/halfWidth,.13,v/depth).normalize();
        mesh.normal.push(local.x,local.y,local.z);
      }
    }
    for(let row=0;row<plan.seatRows.length-1;row++)for(let i=0;i<segments;i++){
      const a=offset+row*segments+i,b=offset+row*segments+(i+1)%segments;
      const c=a+segments,d=b+segments;
      mesh.index.push(a,c,b,b,c,d);
    }
    // The stitched-in pad lies just proud of the front face, in the recess
    // between the side bolsters. Reuse seat cross sections to keep it seated.
    const pad=groups[1],cols=8,start=pad.position.length/3;
    for(const [height,halfWidth,depth,sweep] of plan.seatRows){
      for(let i=0;i<=cols;i++){
        const u=.61*(2*i/cols-1),v=Math.sqrt(1-u*u);
        pad.position.push(x+u*halfWidth,y+height,z+sweep+v*depth+.0025);
        local.set(u/halfWidth,.13,v/depth).normalize();
        pad.normal.push(local.x,local.y,local.z);
      }
    }
    for(let row=0;row<plan.seatRows.length-1;row++)for(let i=0;i<cols;i++){
      const a=start+row*(cols+1)+i,b=a+cols+1;
      pad.index.push(a,a+1,b,b,a+1,b+1);
    }
  }
  const [sx,sy,sz]=plan.seat;
  const [hz,hy]=plan.dash;
  const [tx,tz,tc]=plan.tunnel;
  merge(4,box,[0,.530,tc],[1.43,.43,.295]);
  // The skin follows the windscreen base, then folds down to the cabin.
  const dashboard=new T.BufferGeometry(),points=[],index=[],across=12;
  const dashRows=[[-.268,.572,-.151],[-.262,.675,-.058],[-.191,.71,.012],
    [-.103,.734,.031],[.06,.727,.014],[.178,.686,-.02],[.229,.611,-.066]];
  for(const [i,[offset,width,raise]] of dashRows.entries()){
    for(let j=0;j<=across;j++){
      const u=2*j/across-1;
      points.push(u*width,hy+raise-.039*Math.abs(u)**4,hz+offset-.043*u*u);
      const k=i*(across+1)+j;
      if(i&&j){const a=k-across-2;index.push(a,k-1,a+1,a+1,k-1,k);}
    }
  }
  dashboard.setAttribute('position',new T.Float32BufferAttribute(points,3));
  dashboard.setIndex(index);dashboard.computeVertexNormals();
  merge(0,dashboard,[0,0,0],[1,1,1]);dashboard.dispose();
  merge(0,sphere,[0,sy+.020,tc],[tx,.14,tz]);
  merge(2,sphere,[0,sy+.153,tc+.12],[tx*.95,.028,tz*.69]);
  merge(3,sphere,[0,sy+.169,tc-.020],[.065,.035,.091]);
  merge(2,sphere,[0,sy+.198,tc-.020],[.025,.051,.027]);
  for(const side of [-1,1]){
    const x=side*sx;
    seatBack(x,sy,sz);
    merge(1,sphere,[x,sy+.029,sz+.181],[.183,.054,.273],-.061);
    for(const hand of [-1,1]){
      merge(0,sphere,[x+hand*.163,sy+.047,sz+.184],[.054,.075,.251],-.064);
      merge(2,sphere,[x+hand*.168,sy+.245,sz-.004],[.038,.188,.054],-.27);
    }
    const [hx,hh,hd]=plan.headrest,top=plan.seatRows.at(-1);
    merge(0,sphere,[x,sy+top[0]+.001,sz+top[3]],[hx*.92,hh*.53,hd],-.22);
    merge(1,sphere,[x,sy+top[0]-.009,sz+top[3]+hd*.61],[hx*.64,hh*.36,hd*.46],-.22);
    const [rail,z]=plan.window;
    merge(4,sphere,[side*rail,sy+.118,tc],[.088,.195,z]);
    merge(2,sphere,[side*(rail-.019),sy+.238,tc+.034],[.074,.034,z*.86]);
  }
  const cowl=new T.BufferGeometry(),hood=[],hoodFaces=[];
  for(const [row,[depth,width,height]] of [[-.101,.147,.016],[-.075,.170,.063],[-.031,.171,.064],
    [.015,.161,.047],[.097,.127,-.005]].entries()){
    for(let i=0;i<=10;i++){
      const u=i*.2-1;
      hood.push(u*width,height-.047*Math.abs(u)**3,depth+.020*u*u);
      const k=row*11+i;
      if(row&&i)hoodFaces.push(k-12,k-1,k-11,k-11,k-1,k);
    }
  }
  cowl.setAttribute('position',new T.Float32BufferAttribute(hood,3));
  cowl.setIndex(hoodFaces);cowl.computeVertexNormals();
  merge(2,cowl,[sx,hy,hz-.055],[1,1,1]);cowl.dispose();
  for(const dx of [-.073,.073]){
    merge(3,clock,[sx+dx,hy+.107,hz-.160],[.058,.058,.025],-.12);
    merge(4,vent,[sx+dx,hy+.107,hz-.152],[.050,.009,.051],Math.PI/2-.12);
  }
  const wx=sx,wy=hy+.002,wz=hz-.23;
  merge(0,clock,[wx,wy,wz],[.154,.142,.147],-.24);
  merge(2,sphere,[wx,wy,wz+.014],[.061,.064,.032],-.24);
  for(const dx of [-.096,.096])merge(3,sphere,[wx+dx*.74,wy+.017,wz+.009],[.071,.023,.018],-.24);
  merge(2,box,[wx,wy-.094,wz+.033],[.031,.095,.029],-.24);
  if(model==='amggt'){
    // Four round vents set into the center of the long front dashboard.
    for(const x of [-.139,-.044,.051,.146]){
      merge(3,clock,[x,hy+.005,hz-.206],[.037,.037,.015],-.08);
      merge(4,vent,[x,hy+.005,hz-.203],[.033,.006,.033],Math.PI/2);
    }
    merge(3,sphere,[0,sy+.380,-1.009],[.535,.020,.033]);
  }else if(model==='r8'){
    // Intake runners and cam covers are under the R8's slanted service glass;
    // the deck itself has a louvered black surround and a front bulkhead.
    merge(4,box,[0,.764,-1.061],[.924,.100,.998]);
    merge(0,box,[0,.911,-.619],[.928,.289,.060]);
    merge(2,box,[0,1.041,-.611],[.913,.023,.030]);
    for(const side of [-1,1]){
      merge(4,box,[side*.367,.890,-1.022],[.112,.025,.750],-.29);
      merge(2,sphere,[side*.355,.852,-1.064],[.088,.053,.388],-.21);
    }
    merge(2,sphere,[0,.863,-1.162],[.248,.088,.287]);
    for(const side of [-1,1]){
      merge(0,sphere,[side*.213,.831,-1.094],[.183,.064,.402]);
      merge(3,sphere,[side*.102,.916,-1.054],[.084,.020,.329]);
      for(let i=0;i<5;i++)
        merge(2,sphere,[side*.221,.900-i*.010,-.818-i*.116],[.128,.031,.039]);
      merge(3,sphere,[side*.306,.864,-1.299],[.047,.024,.203],-.16);
    }
    // Near-surface guides cast clean catchlight along the tilted compartment.
    merge(3,box,[0,.929,-.620],[.765,.018,.023],-.23);
  }else{
    merge(2,box,[0,.735,-1.10],[.443,.14,.63]);
    for(const side of [-1,1]){
      merge(3,box,[side*.105,.813,-1.115],[.108,.038,.565]);
      for(let i=0;i<6;i++)merge(2,sphere,[side*.092,.845,-1.335+i*.087],[.061,.026,.029]);
    }
  }
  for(const primitive of [sphere,box,clock,vent])primitive.dispose();
  return groups.map(({position,normal,index})=>{
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    return geometry;
  });
}

export function mountTwoSeatCabin(T,model,parent,parts){
  if(model==='f40'||model==='chiron'){mountDetailedCabin(T,model,parent,parts);return;}
  if(!cache.has(T))cache.set(T,new Map());
  const geometry=cache.get(T);
  if(!geometry.has(model))geometry.set(model,createCabinGeometry(T,model));
  const names=['Nappa bolsters and dash','Hand-trimmed seat faces','Console and intake covers','Turned brightwork','Cabin shadow floor'];
  const tints=[...shape[model].cockpit,0x161617];
  for(const [i,g] of geometry.get(model).entries()){
    const name=model+' / '+names[i],metal=i===3;
    const material=new T.MeshStandardMaterial({name,color:tints[i],metalness:metal?.67:.04,
      roughness:metal?.38:i===1?.59:.75,side:T.DoubleSide,envMapIntensity:metal?.56:.41});
    if(i===0||i===1)cabinSurface(material,model+(i===1?'-seat-insert':'-bolsters'),
      {nap:model==='svj'?.21:i===1?.17:.10,scale:i===1?147:117});
    const mesh=new T.Mesh(g,material);
    mesh.name=name;
    mesh.receiveShadow=true;
    parent.add(mesh);
  }
}

export function finishCabinGlass(material,model){
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'|cabin-glass-'+model;
  material.onBeforeCompile=function(shader,renderer){
    prior.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      `float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
       diffuseColor.a=mix(diffuseColor.a,.87,grazing);
       #include <opaque_fragment>`);
  };
}
