import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';

const fixtureTable=[
  {station:89,offset:-24,part:'dust'},
  {station:93,offset:-18.5,part:'bandsaw'},
  {station:1211,offset:-19,part:'deck'}
];

export function alderYardSites(track,surface,datum){
  return fixtureTable.flatMap(({station,offset,part})=>{
    const q=track.sample(station),c=Math.cos(q.yaw),s=Math.sin(q.yaw);
    const x=q.x+c*offset,z=q.z-s*offset;
    const foot=[];
    for(const u of [-1.7,1.7])for(const v of [-3.6,3.6]){
      const px=x+c*u+s*v,pz=z-s*u+c*v;
      const clearance=datum?.near?.(px,pz)?.d??Math.abs(track.project(px,pz).lateral);
      if(clearance<track.width+4.3)return [];
      foot.push(surface(px,pz));
    }
    if(Math.max(...foot)-Math.min(...foot)>.96)return [];
    return [{x,z,y:Math.max(...foot)+.045,yaw:q.yaw,part,station}];
  });
}

export function mountAlderYard(T,parent,track,surface,datum,low){
  const entries=alderYardSites(track,surface,datum);
  const material=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const galvanized=material(0x787f79,.71,.47),rust=material(0x8a6850,.86,.10);
  const finish=material(0xb98d4a,.75,.20);
  const aggregate=material(0x8c897e,.95),fir=material(0x8b7563,.93);
  const black=material(0x353934,.87);
  const box=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(.5,.5,1,low?8:13);
  const cone=new T.CylinderGeometry(.5,.10,1,low?8:13);
  const shapes=[box,cylinder,cone],locs=[];
  const obj=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,1,0);
  for(const row of entries){
    const group=new T.Group(),records=new Map();
    group.name='Alder yard / '+row.part;
    group.position.set(row.x,row.y,row.z);group.rotation.y=row.yaw;
    function add(kind,mat,p,d,turn,light=1){
      if(!records.has(mat))records.set(mat,[[],[],[]]);
      obj.position.fromArray(p);obj.scale.fromArray(d);
      obj.quaternion.copy(turn);
      obj.updateMatrix();
      records.get(mat)[kind].push({pose:obj.matrix.clone(),light});
    }
    const flat=new T.Quaternion();
    function solid(mat,p,d,light=1){add(0,mat,p,d,flat,light);}
    function member(mat,p,q,w,kind=0,depth=w,light=1){
      const a=new T.Vector3(...p),b=new T.Vector3(...q),dir=b.clone().sub(a);
      const h=dir.length(),rotation=new T.Quaternion().setFromUnitVectors(up,dir.multiplyScalar(1/h));
      add(kind,mat,a.lerp(b,.5).toArray(),[w,h,depth],rotation,light);
    }
    function footing(x,z,w,d){
      const c=Math.cos(row.yaw),s=Math.sin(row.yaw);
      const bottom=Math.min(-.15,surface(row.x+c*x+s*z,row.z-s*x+c*z)-row.y-.12);
      solid(aggregate,[x,bottom*.5,z],[w,-bottom,d],.86);
    }
    if(row.part==='dust'){
      // Two-stage cyclone beside a covered shavings receiver. The short
      // vertical cone feeds the enclosure and the top duct vents above it.
      for(const x of [-1.15,1.15])for(const z of [-1.60,1.60]){
        footing(x,z,.60,.62);
        member(galvanized,[x,-.19,z],[.88*x,4.16,.54*z],.132);
        member(galvanized,[x,2.58,z],[-.80*x,3.78,z],.076);
      }
      for(const side of [-1,1]){
        solid(galvanized,[0,2.38,side*1.61],[2.65,.13,.15]);
        solid(rust,[0,.88,side*1.2],[2.12,1.93,.082],side<0?.81:.93);
        solid(rust,[side*1.04,.88,0],[.085,1.93,2.42],side>0?.89:1);
      }
      solid(rust,[0,1.86,0],[2.24,.165,2.51]);
      add(2,galvanized,[0,2.83,0],[1.31,1.68,1.31],flat,.93);
      add(1,galvanized,[0,4.17,0],[1.312,1.08,1.312],flat,1.06);
      add(1,galvanized,[0,5.10,0],[.35,1.03,.35],flat,.88);
      add(1,rust,[0,5.63,0],[.55,.065,.55],flat);
      const infeed=[[0,4.31,.635],[0,4.31,1.83],[0,4.01,2.39],[0,2.45,3.22]];
      for(let j=1;j<infeed.length;j++)member(galvanized,infeed[j-1],infeed[j],.348,1,.348,1.04);
      for(let y=.37;y<3.79;y+=.29)member(galvanized,[-1.29,y,-1.56],[-.83,y,-1.56],.031,1);
      for(const x of [-1.31,-.80])member(galvanized,[x,.23,-1.56],[x,4.04,-1.56],.052,1);
    }else{
      const saw=row.part==='bandsaw',len=saw?6.30:5.64;
      for(const x of [-.62,.62])for(const z of [-2.67,0,2.67]){
        footing(x,z,.37,.31);
        solid(galvanized,[x,.295,z],[.12,.76,.107]);
      }
      for(const x of [-.59,.59])solid(saw?finish:galvanized,[x,.73,0],[.143,.235,len],.96);
      for(let j=0;j<12;j++){
        const z=-2.9+j*.52;
        if(saw&&j%2)continue;
        member(galvanized,[-.58,.845,z],[.58,.845,z],saw?.092:.15,saw?0:1);
      }
      if(saw){
        // Portal carriage on two bed rails, closed belt guard and blade
        // housing, with electric control pedestal on the operator side.
        for(const x of [-.79,.79]){
          solid(galvanized,[x,1.39,1.44],[.138,1.31,.19]);
          solid(finish,[x,1.86,1.43],[.38,.64,.411],.95);
          member(black,[x,.90,1.19],[x,.90,1.62],.215,1);
        }
        solid(finish,[0,1.84,1.44],[1.48,.46,.438]);
        add(1,black,[-.71,2.21,1.45],[.315,.33,.31],flat);
        solid(galvanized,[-1.20,1.19,1.65],[.091,1.18,.083]);
        solid(black,[-1.19,1.55,1.65],[.22,.281,.295]);
        add(1,finish,[-1.31,1.64,1.72],[.061,.03,.062],flat);
        // Coarse-barked log sits on the front bunk and nesting clamp.
        member(fir,[.02,1.185,-2.82],[.026,1.195,.67],.70,1,.64);
        solid(galvanized,[.47,1.15,-1.83],[.077,.64,.31]);
        solid(galvanized,[-.40,1.12,-1.83],[.093,.60,.31]);
      }else{
        for(const x of [-.76,.76])solid(rust,[x,.97,-2.63],[.14,.28,.23]);
        solid(galvanized,[0,.85,3.04],[1.40,.23,.47]);
      }
    }
    for(const [mat,rows] of records)rows.forEach((items,index)=>{
      if(!items.length)return;
      const mesh=new T.InstancedMesh(shapes[index],mat,items.length);
      for(const [i,item] of items.entries()){
        mesh.setMatrixAt(i,item.pose);mesh.setColorAt(i,color.setScalar(item.light));
      }
      mesh.computeBoundingSphere();mesh.receiveShadow=true;group.add(mesh);
    });
    locs.push({row,group});parent.add(group);
  }
  const ready=canLoadCoastal()?Promise.all([
    coastalTexture(T,'pine-bark.webp',true,true),
    coastalTexture(T,'regions/bedrock-albedo.webp',true,true),
    coastalTexture(T,'regions/bedrock-normal.webp',false,true)
  ]).then(([bark,rock,normal])=>{
    fir.map=bark;fir.needsUpdate=true;
    aggregate.map=rock;aggregate.normalMap=normal;aggregate.normalScale.setScalar(.60);
    aggregate.needsUpdate=true;
  }).catch(error=>console.warn('Alder yard finishes unavailable',error)):Promise.resolve();
  return {ready,rockFinish:aggregate,update(camera){
    for(const {group,row:{x,z}} of locs){
      group.visible=Math.hypot(camera.position.x-x,camera.position.z-z)<(low?128:166);
    }
  },dispose(){
    for(const {group} of locs){
      for(const mesh of group.children)mesh.dispose();
      parent.remove(group);
    }
    for(const shape of shapes)shape.dispose();
    for(const mat of [galvanized,rust,finish,aggregate,fir,black])mat.dispose();
  }};
}
