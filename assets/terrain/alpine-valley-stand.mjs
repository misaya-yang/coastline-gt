import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {seeded95} from './natural-cuts.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {planAlpineForestBelts} from './alpine-reach.mjs';

const TAU=Math.PI*2;
const profiles={
  spruce:{crown:.32,radius:.235,levels:14,branches:6,drop:.104,lean:.054,tint:0xbbccae,snap:true},
  fir:{crown:.205,radius:.276,levels:15,branches:6,drop:.112,lean:.030,tint:0xbfcd98},
  larch:{crown:.24,radius:.198,levels:13,branches:5,drop:.116,lean:.020,tint:0xd6dfad},
  juvenile:{crown:.079,radius:.352,levels:10,branches:5,drop:.062,lean:.022,tint:0xbbd098},
};
export const coniferSeeds={spruce:[87,288,503],larch:[28,119,409],juvenile:[19,173,307],fir:[159,251,794]};
export const alpineOpenings=[
  [305,507,37],[3520,3625,46],[4590,4720,45],[6350,6425,48],[7900,8020,59],
];
// Keep the meadow-facing opening beneath the camera's snow-valley sightline.
// Mature crowns start off to the side and beyond the first bend guardrail.
const openings=[
  [328,26,11.2,'spruce',87,true],[356,35,12.9,'spruce',288,false],
  [389,43,8.4,'larch',119,false],[431,-21,4.1,'juvenile',19,true],
  [455,-30,9.7,'larch',28,true],[492,-38,13,'spruce',288,false],
  [3537,-20,4.7,'larch',119,true],[3562,-33,7.7,'spruce',87,false],
  [3572,-39,9.4,'spruce',288,true],[3580,-24,3.9,'juvenile',19,false],
  [3601,-49,10.1,'larch',28,false],[3608,-26,6.5,'larch',119,true],
  [3538,23,4.1,'larch',119,true],[3555,28,7.2,'spruce',288,true],
  [3551,36,1.9,'juvenile',19,true],[3559,33,2.6,'juvenile',173,false],
  [3557,23,1.4,'juvenile',19,false],
  [3596,36,5.2,'larch',119,false],
  [4601,-26,1.8,'juvenile',173,true],[4612,-32,3.0,'juvenile',19,false],
  [4642,23,3.3,'juvenile',19,true],[4653,29,2.5,'juvenile',173,false],
  [4678,45,6.8,'larch',119,false],[4703,46,9.2,'spruce',288,true],
  [6362,-39,2.5,'juvenile',19,true],[6374,-44,3.6,'juvenile',173,false],
  [6419,-49,4.8,'larch',119,true],
  [7957,39,9.3,'spruce',87,true],[7980,36,7.4,'larch',28,true],[7990,48,8.9,'larch',58,false],
  [7937,26,2.8,'juvenile',19,true],[7963,31,6.9,'larch',28,true],[7969,32,3.4,'juvenile',90,false],
  [7967,34,4.2,'juvenile',173,false],[8012,54,8.3,'spruce',921,false],
  [7948,-23,6.4,'spruce',288,true],[7964,-26,3.2,'juvenile',23,false],[7994,-36,6.7,'larch',119,false],
];
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

export function alpineValleySites(track,ground,datum,landmarks,low=false){
  if(track.circuitId!=='alpine'||track.layout!=='grand')return [];
  const occupied=Object.values(landmarks);
  return openings.flatMap(([station,offset,height,kind,seed,essential])=>{
    if(low&&!essential)return [];
    const p=track.sample(station);
    const x=p.x+offset*Math.cos(p.yaw),z=p.z-offset*Math.sin(p.yaw),y=ground(x,z);
    const dx=(ground(x+.65,z)-ground(x-.65,z))/1.3;
    const dz=(ground(x,z+.65)-ground(x,z-.65))/1.3;
    const grade=Math.hypot(dx,dz);
    if(!Number.isFinite(y)||grade>1.16||datum.near(x,z).d<track.width+10.6)return [];
    if(occupied.some(o=>Math.hypot(x-o.x,z-o.z)<(o.radius||5)+4))return [];
    return [{station,offset,x,y:y-.07-.13*grade,z,grade,height,kind,seed}];
  });
}

export function decodeAlpineConifers(T,data){
  const view=new DataView(data),kinds=Object.keys(coniferSeeds);
  if(view.getUint32(0,false)!==0x41434732||view.getUint32(4,true)!==Object.values(coniferSeeds).flat().length*2)throw Error('Alpine conifer pack');
  let offset=8;
  const geometry=(needles=false)=>{
    const bytes=view.getUint32(offset,true);
    offset+=4;
    const g=decodeCoastalGeometry(T,data.slice(offset,offset+bytes));
    const color=new Uint8Array(g.attributes.position.count*3);
    for(let i=0;i<color.length/3;i++){
      // The conifer pack assigns the coastal vertex padding byte to baked
      // branch shading. Keep a real color attribute for all runtime LODs.
      const shade=view.getUint8(offset+12+i*14+9);
      color[i*3]=shade;
      color[i*3+1]=Math.min(255,Math.round(shade*(needles?1.04:.92)));
      color[i*3+2]=Math.round(shade*(needles?.94:.83));
    }
    g.setAttribute('color',new T.BufferAttribute(color,3,true));
    offset+=bytes;
    return g;
  };
  const model=Object.fromEntries(kinds.map(kind=>[kind,coniferSeeds[kind].map(()=>({geometry:[geometry(),geometry(true)]}))]));
  if(offset!==data.byteLength)throw Error('Unexpected bytes in alpine conifer pack');
  return model;
}

async function loadAlpineConifers(T,which){
  const response=await fetch(new URL(`./alpine-biome/${which}.geo.gz`,import.meta.url),{signal:AbortSignal.timeout(16000)});
  if(!response.ok||!response.body)throw Error(`Alpine ${which} conifer geometry (${response.status})`);
  return decodeAlpineConifers(T,await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

function sheet(T){
  const positions=[],indices=[],colors=[],uv=[];
  return {positions,indices,colors,uv,finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }};
}

export function buildAlpineConifer(T,kind,height,seed,far=false,distant=false){
  const profile=profiles[kind],random=seeded95(seed),bark=sheet(T),needles=sheet(T);
  const flagged=seed===coniferSeeds[kind][2];
  const phase=random()*TAU,windX=Math.cos(phase),windZ=Math.sin(phase);
  const crownRadius=height*profile.radius,aged=kind==='spruce',young=kind==='juvenile',fir=kind==='fir';
  const tip=profile.snap?((flagged?.76:.894)+.069*random()):young?.78:fir?.94:1;
  const reach=flagged?(young?.81:aged?1.13:fir?1.0:.88):1;
  const end=height*tip, leaning=height*profile.lean*(flagged?2.37:1);
  const spine=y=>{
    const t=clamp(y/height,0,1);
    const bend=leaning*(t*t+.12*Math.sin(8*t)*t);
    return [windX*bend,y,windZ*bend-.37*leaning*t*Math.sin(t*5.8)];
  };
  function limb(a,b,startR,endR,tone=.59){
    const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const ref=Math.abs(axis.y)>.91?new T.Vector3(1,0,0):new T.Vector3(0,1,0);
    const u=ref.cross(axis).normalize(),v=new T.Vector3().crossVectors(axis,u);
    const first=bark.positions.length/3,N=far?4:6;
    for(let ring=0;ring<2;ring++){
      const p=ring?b:a,r=ring?endR:startR;
      for(let i=0;i<=N;i++){
        const s=Math.sin(TAU*i/N),c=Math.cos(TAU*i/N);
        bark.positions.push(p[0]+r*(u.x*c+v.x*s),p[1]+r*(u.y*c+v.y*s),p[2]+r*(u.z*c+v.z*s));
        const light=tone*(.86+.16*c);
        bark.colors.push(light,light*.92,light*.83);
        bark.uv.push(i/N,p[1]*.62);
      }
    }
    for(let i=0;i<N;i++){
      const a=first+i,b=a+N+1;
      bark.indices.push(a,a+1,b,a+1,b+1,b);
    }
  }
  const trunkRadius=height*(aged?.013:young?.014:.010);
  const trunkLevels=[-.36,-.01,end*.21,end*.47,end*.74,end*.91,end];
  for(let i=1;i<trunkLevels.length;i++){
    const a=trunkLevels[i-1],b=trunkLevels[i];
    const girth=y=>trunkRadius*Math.max(aged?.17:.025,1.14-.96*Math.max(0,y/end))**1.35;
    limb(spine(a),spine(b),girth(a),girth(b),i===trunkLevels.length-1&&aged?.78:.60);
  }
  for(let i=0;i<4;i++){
    const az=phase+1.6*i;
    const reach=trunkRadius*(3.9+1.6*random());
    limb(spine(.17),[reach*Math.cos(az),-.26,reach*Math.sin(az)],trunkRadius*.57,.008);
  }
  if(young){
    for(let i=0;i<2;i++){
      const az=phase+2.5*i,reach=crownRadius*(.37-.052*i),y=end*(.72+.15*i);
      const lower=spine(.09*height),middle=spine(y*.63);
      middle[0]+=.68*reach*Math.cos(az);middle[2]+=.68*reach*Math.sin(az);
      const leader=[reach*Math.cos(az),y,reach*Math.sin(az)];
      limb(lower,middle,trunkRadius*.43,trunkRadius*.27,.56);
      limb(middle,leader,trunkRadius*.27,trunkRadius*.025,.68);
    }
  }

  function spray(a,b,radius,tilt,side,light,bow){
    const ex=b[0]-a[0],ey=b[1]-a[1],ez=b[2]-a[2],run=Math.hypot(ex,ez)||1;
    const nx=-ez/run,nz=ex/run,k=needles.positions.length/3,steps=far&&!(flagged&&young)?[0,1]:[0,.53,1];
    for(const t of steps)for(const v of [-1,0,1]){
      const w=v*radius*(.74+.26*Math.sin(t*Math.PI)),dip=Math.sin(t*Math.PI)*bow;
      // Fork the blade across the midrib and roll it toward its tip.
      // A horizontal view through the tree sees the hanging laterals.
      const roll=tilt*(1.16-.42*t)+.16*(side?1:-1);
      let y=a[1]+ey*t+w*roll+dip-(aged?.43:fir?.32:.22)*Math.abs(w);
      const cushion=height*(young?.046+.023*t:.087+.017*t),gap=y-cushion;
      y=cushion+.5*(gap+Math.hypot(gap,height*(young?.065:.030)));
      needles.positions.push(a[0]+ex*t+nx*w,y,a[2]+ez*t+nz*w);
      needles.colors.push(light*(.82+.36*t),light*(.88+.31*t),light*(.70+.29*t));
      needles.uv.push((side+.023+.953*(v+1)*.5)*.5,.025+.95*t);
    }
    for(let j=0;j<steps.length-1;j++)for(let i=0;i<2;i++){
      const a=k+j*3+i,b=a+3;
      needles.indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  if(aged&&flagged){
    const spare=spine(end*.88);
    limb(spare,[spare[0]+windX*height*.084,end*1.035,spare[2]+windZ*height*.084],trunkRadius*.23,.012,.70);
  }
  // The shoot leader and upper whorl share the same silhouette in both
  // LODs. Only the wind-broken spruce has an exposed tip.
  if(!(aged&&flagged)){
    for(let i=0;i<5;i++){
      const az=phase+i*2.41,r=height*(.017+i*.011);
      const p=spine(end-height*(.086+i*.015)),tip=spine(end);
      const y=end+height*(.036-.024*i);
      spray(p,[tip[0]+Math.cos(az)*r,y,tip[2]+Math.sin(az)*r],
        height*(.022+i*.003),.44*(i%2?1:-1),i%2,.94,-height*.005);
    }
  }
  let live=0,broken=0,bare=0;
  for(let j=0;j<profile.levels;j++){
    if(distant&&j%3===1)continue;
    const t=j/profile.levels;
    const n=profile.branches-(t>.68?1:0)-(fir&&j%5===2?2:0);
    const start=phase+j*2.31+.17*Math.sin(j*3);
    const crownStart=profile.crown+(aged?-.013:0)+(flagged?(aged?-.054:.056):0);
    const level=(crownStart+(1-crownStart-.037)*t)*end;
    for(let i=0;i<n;i++){
      const angle=start+(i+(random()-.5)*.61)*TAU/n,root=level+(random()-.5)*height*.053;
      const leeward=Math.cos(angle-phase);
      const distortion=flagged?(.87-.36*leeward+.22*Math.sin(8*t+phase)):1;
      const broad=fir?(.82+.21*Math.sin(3.62*j+.12*phase))*(1+.12*Math.cos(leeward*6.4)):1;
      const radius=height*profile.radius*reach*distortion*broad*(1-t)**(young?.7:kind==='larch'?.72:.69)*(.73+.49*random());
      const growth=(random()-.5)*radius*.52,shade=(.57+.32*random())*(.93+.26*t);
      const tilt=(i%2===0?1:-1)*(.58+random()*.96);
      const sector=Math.cos(angle-phase-.9);
      const flagGap=flagged&&t<.90&&(leeward>.41 || (aged&&j%4===2&&i%3!==1));
      const gap=(aged&&t<.77&&sector>.56&&random()<.56)||(kind==='larch'&&random()<.18)||
        (fir&&t<.42&&i%4===1&&j%3!==1)||flagGap;
      const co=Math.cos(angle),s=Math.sin(angle),p=spine(root);
      const endpoint=(t,sway=0,extra=0)=>[p[0]+co*radius*t-s*(growth*t+sway),
        root-profile.drop*height*(1-j/profile.levels)*t*(1-.75*t)+extra,
        p[2]+s*radius*t+co*(growth*t+sway)];
      const fork=endpoint(gap?.34:.68,0,.01);
      limb(p,fork,trunkRadius*(.31-.19*t),trunkRadius*.053,gap?.62:.56);
      if(gap){broken++;continue;}
      live++;
      const terminal=endpoint(1.02,flagged?.16*radius:0,radius*(flagged?-.14:kind==='larch'?.04:.12));
      if(!far||t<.68||flagged&&aged)limb(fork,terminal,trunkRadius*.052,trunkRadius*.02);
      // A short tuft only at the tip left the central two thirds of
      // every limb empty when its twiglets filtered into distant mips.
      // Start the fan back at the collar, curl it across the next whorl.
      const collar=endpoint(.068+.12*(i%3),.04*growth,-.026*radius);
      const spread=young?.55:aged?.47:fir?.49:.405;
      const fan=radius*spread*(.96+.16*Math.cos(6.7*t+i+phase));
      spray(collar,terminal,fan,tilt*.81,i%2,shade,radius*.071);
      if(!distant&&t>.43&&t<.92&&((i+j)%2===0||kind==='larch')){
        // Live shoots rise against the light above the old branch.
        // Their projection fills the hollow below the next whorl
        // without widening the sheltered footprint at ground level.
        const bud=endpoint(.81,-.10*radius,Math.min(.062*height,.39*radius));
        spray(endpoint(.18),bud,fan*.78,-.52*tilt,(i+1)%2,shade*1.14,-radius*.08);
      }
      if((aged||young||fir&&t<.81||kind==='larch'&&(j+i)%3!==2)&&t<.91){
        // Turn a second needle plane down into the branch shadow so a crown
        // viewed horizontally still shows its hanging growth below the twig.
        const hanging=endpoint(.89,.12*radius,-(aged?.43:young?.32:fir?.38:.27)*radius);
        spray(endpoint(.044),hanging,(young?.46:.397)*radius,-.73*tilt,(i+1)%2,shade*.97,-.069*radius);
      }
      const branches=kind==='larch'?3:4;
      // Distant whorls retain the tips. Remove the *inner* secondary
      // sprays, which are hidden, to avoid changing the crown's extent.
      for(let q=distant?branches:far?branches-2:0;q<branches;q++){
        const sign=q%2?-1:1;
        const section=.20+q*.136;
        const root=endpoint(section);
        const weight=aged?.27:kind==='larch'?.09:fir?.17:.12;
        const rise=radius*(.097*Math.sin(1.77*(j+i)+q)-weight+q*.045);
        const tip=endpoint(Math.min(1.02,section+.41),sign*radius*(.29+.07*Math.sin(j+q)),rise);
        if(!far&&q<2){
          const spur=endpoint(section+.26,sign*radius*.16,Math.max(rise*.55,-root[1]*.46));
          limb(root,spur,trunkRadius*.071,trunkRadius*.019);
        }
        spray(root,tip,radius*(aged?.26:kind==='larch'?.233:.273),tilt*sign*.81,q%2,shade*(1.04+.095*q),-radius*.058);
      }
    }
  }
  for(let i=0;i<(aged?6:young?2:4);i++){
    const y=height*(.075+i*.031),a=phase+i*2.61;
    const p=spine(y),r=crownRadius*(.17+.23*random());
    const q=[p[0]+r*Math.cos(a),p[1]-r*.23,p[2]+r*Math.sin(a)];
    limb(p,q,trunkRadius*.20,.008,.62);
    bare++;
  }
  return {geometry:[bark.finish(),needles.finish()],live,broken,bare,crownRadius};
}

function populateForestBelts(T,parent,sites,far,near,wood,leaves,shadeDepth){
  const group=new T.Group();group.name='Alpine / layered slope groves';parent.add(group);
  const bins=new Map();
  for(const site of sites){
    const binWidth=site.shadeEligible?79:148;
    const x=Math.floor(site.x/binWidth),z=Math.floor(site.z/binWidth);
    const key=site.outwash
      ? 'outwash:'+Math.floor((site.x-350)/320)+':'+site.kind+':'+(site.variation%2)
      : x+':'+z+':'+site.kind+':'+site.variation+':'+(+!!site.shadeEligible);
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(site);
  }
  const transform=new T.Object3D(),shade=new T.Color();
  const batches=[];
  const scaffolds=new Map(),distantCrowns=new Map();
  for(const cells of bins.values()){
    const {kind,variation,outwash}=cells[0];
    const key=kind+':'+variation,kit=far[kind][variation];
    if(outwash&&!distantCrowns.has(key)){
      const crown=buildAlpineConifer(T,kind,8,coniferSeeds[kind][variation],true,true).geometry[1];
      distantCrowns.set(key,crown);
    }
    if(!scaffolds.has(key)){
      // Six trunk spans and four roots lead the authored index stream. At
      // this viewing distance the needles supply the small end branches.
      const trunk=kit.geometry[0].clone();
      trunk.setDrawRange(0,(kind==='juvenile'?112:80)*3);
      scaffolds.set(key,trunk);
    }
    for(let part=0;part<2;part++){
      const crown=outwash?distantCrowns.get(key):kit.geometry[1];
      const mesh=new T.InstancedMesh(part?crown:scaffolds.get(key),part?leaves[kind]:wood,cells.length);
      for(let i=0;i<cells.length;i++){
        const site=cells[i],scale=site.height/8;
        transform.position.set(site.x,site.y,site.z);
        transform.rotation.y=site.yaw;
        const breadth=site.kind==='juvenile'?1.0+.19*site.color:.90+.23*site.vigor;
        transform.scale.set(scale*breadth,scale,scale*breadth*(.81+.16*site.vigor));
        transform.updateMatrix();
        mesh.setMatrixAt(i,transform.matrix);
        shade.setRGB(site.vigor*(1+.07*site.color),site.vigor*(.96+.037*site.color),site.vigor*(.91+.085*site.color));
        mesh.setColorAt(i,shade);
      }
      mesh.name=part?'Slope groves / spaced needle clusters':'Slope groves / grounded trunks';
      mesh.receiveShadow=true;
      mesh.userData.castPassShadow=!!cells[0].shadeEligible;
      mesh.userData.outwash=!!cells[0].outwash;
      if(part&&mesh.userData.castPassShadow)mesh.customDepthMaterial=shadeDepth;
      if(!outwash&&near!==far){
        // Clip the silhouette to the shared trunk only at real distance.
        // A closer belt needs the woody structure carrying those sprays.
        mesh.userData.compactFacade=mesh.geometry;
        mesh.userData.detailedFacade=part?near[kind][variation].geometry[1]:kit.geometry[0];
      }
      mesh.computeBoundingSphere();
      group.add(mesh);batches.push(mesh);
    }
  }
  group.userData.alpineForestBelts=sites;
  return batches;
}

export function installAlpineValleyStand(T,parent,{track,ground,datum,landmarks,low}){
  const sites=alpineValleySites(track,ground,datum,landmarks,low);
  const beltSites=planAlpineForestBelts(track,ground,datum,landmarks,low);
  const group=new T.Group();group.name='Alpine / opened valley edge';
  group.visible=false;
  parent.add(group);
  const wood=new T.MeshStandardMaterial({color:0xafaa9e,vertexColors:true,roughness:.91});
  const leaves=Object.fromEntries(Object.entries(profiles).map(([key,profile])=>{
    const mat=new T.MeshStandardMaterial({color:profile.tint,vertexColors:true,roughness:.92,
      side:T.DoubleSide,forceSinglePass:true,alphaTest:low?.149:.116,alphaToCoverage:!low,envMapIntensity:.48});
    lightFoliage(T,mat,{center:key==='juvenile'?1.89:2.45,spread:2.38,transmission:key==='larch'?.48:.39});
    return [key,mat];
  }));
  const needleDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,alphaTest:.17,side:T.DoubleSide});
  let kits=null,belts=[];
  const forest=sites.map(site=>{
    const tree=new T.Group();
    tree.name='Valley edge / '+site.kind;
    tree.userData.valleyTree=site;
    tree.position.set(site.x,site.y,site.z);
    tree.rotation.y=site.seed*.381;
    tree.scale.setScalar(site.height/8);
    group.add(tree);
    return {tree,meshes:[],kind:site.kind,variation:site.seed%2};
  });
  const localModel=far=>Object.fromEntries(Object.entries(coniferSeeds).map(([kind,seeds])=>[kind,seeds.map(seed=>{
    const model=buildAlpineConifer(T,kind,8,seed,far);
    const uv=model.geometry[0].getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setY(i,Math.max(0,uv.getY(i))/5);
    return model;
  })]));
  const maps=async()=>{
    const tile=(name,color=true,repeat=false)=>coastalTexture(T,`alpine-biome/${name}.webp`,color,repeat).catch(()=>null);
    const [bark,bump,needles,normal]=await Promise.all([tile('limb-color',true,true),
      low?null:tile('limb-normal',false,true),tile(low?'needle-far':'needle-branch'),low?null:tile('needle-normal',false)]);
    if(bark)bark.repeat.y=5;
    if(bump)bump.repeat.y=5;
    Object.assign(wood,{map:bark,normalMap:bump,needsUpdate:true});
    for(const mat of Object.values(leaves)){
      Object.assign(mat,{map:needles,normalMap:normal,needsUpdate:true});
      mat.normalScale.set(.57,.57);
    }
    needleDepth.map=needles;
    needleDepth.needsUpdate=true;
    return !!needles;
  };
  const load=async()=>{
    const browser=canLoadCoastal(),choose=far=>browser?
      loadAlpineConifers(T,far?'far':'near').catch(()=>localModel(far)):localModel(far);
    const [far,near,needles]=await Promise.all([choose(true),low?null:choose(false),browser?maps():false]);
    kits={far,near:near??far};
    if(browser&&!needles)return;
    for(const {tree,meshes,kind,variation} of forest){
      const [bark,needles]=far[kind][variation].geometry;
      const trunk=new T.Mesh(bark,wood),crown=new T.Mesh(needles,leaves[kind]);
      trunk.name='Alpine conifer / wood and roots';
      crown.name='Alpine conifer / needle whorls';
      crown.customDepthMaterial=needleDepth;
      trunk.receiveShadow=crown.receiveShadow=true;
      meshes.push(trunk,crown);
      tree.add(trunk,crown);
    }
    if(beltSites.length)belts=populateForestBelts(T,parent,beltSites,far,near??far,wood,leaves,needleDepth);
    group.visible=true;
    group.userData.coniferLod=low?'far':'near and far';
  };
  const ready=load();
  return {group,ready,update(camera){
    if(!group.visible)return;
    for(const batch of belts){
      const {center,radius}=batch.boundingSphere;
      const range=Math.hypot(camera.position.x-center.x,camera.position.z-center.z);
      const visibility=batch.userData.outwash?(low?480:670):(low?149:229);
      batch.visible=range<radius+visibility;
      batch.castShadow=!low&&batch.userData.castPassShadow&&range<radius+38;
      if(batch.visible&&batch.userData.detailedFacade){
        batch.geometry=range<radius+18?batch.userData.detailedFacade:batch.userData.compactFacade;
      }
    }
    for(const {tree,meshes,kind,variation} of forest){
      const distance=Math.hypot(camera.position.x-tree.position.x,camera.position.z-tree.position.z);
      tree.visible=distance<(low?126:186);
      if(!tree.visible)continue;
      const kit=(low||distance>66?kits.far:kits.near)[kind][variation];
      for(let i=0;i<meshes.length;i++){
        meshes[i].geometry=kit.geometry[i];
        meshes[i].castShadow=!low&&distance<42;
      }
    }
  }};
}
