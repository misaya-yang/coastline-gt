import {registerTrunks} from '../../src/world/solid-trunks.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {seeded95} from './natural-cuts.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {planAlpineForestBelts} from './alpine-reach.mjs';
import {noteCanopy} from '../../src/render/ground-cover.mjs';
import {alpineRegenerationSites} from './alpine-regeneration.mjs';

const TAU=Math.PI*2;
const profiles={
  spruce:{crown:.267,radius:.218,levels:14,branches:6,drop:.188,lean:.054,tint:0xd6d1d3,snap:true},
  fir:{crown:.218,radius:.241,levels:15,branches:6,drop:.138,lean:.030,tint:0xe4d8b4},
  larch:{crown:.226,radius:.226,levels:13,branches:5,drop:.078,lean:.034,tint:0xf6e8bf},
  juvenile:{crown:.092,radius:.328,levels:10,branches:5,drop:.055,lean:.036,tint:0xe4dda9},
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
  const flagged=seed===coniferSeeds[kind][2],openGrown=seed===coniferSeeds[kind][0];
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
    const girth=y=>trunkRadius*Math.max(aged?.17:.025,1.14-.96*Math.max(0,y/end))**1.35*(y<0?1.34:1);
    limb(spine(a),spine(b),girth(a),girth(b),i===trunkLevels.length-1&&aged?.78:.60);
  }
  for(let i=0;i<4;i++){
    const az=phase+1.6*i;
    // Root buttresses taper *into* the floor even on the downhill side.
    // The lowest four spokes used to emerge through steep moraine faces.
    const reach=trunkRadius*(1.95+.88*random());
    limb(spine(.26),[reach*Math.cos(az),-.41,reach*Math.sin(az)],trunkRadius*.69,.018,.52);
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
      const w=v*radius*(.82+.18*Math.sin(t*Math.PI)),dip=Math.sin(t*Math.PI)*bow;
      // Fork the blade across the midrib and roll it toward its tip.
      // A horizontal view through the tree sees the hanging laterals.
      const roll=tilt*(1.02-.47*t)+.14*(side?1:-1);
      let y=a[1]+ey*t+w*roll+dip-(aged?.66:fir?.38:.28)*Math.abs(w);
      const cushion=height*(young?.046+.023*t:.087+.017*t),gap=y-cushion;
      y=cushion+.5*(gap+Math.hypot(gap,height*(young?.065:.030)));
      const bend=Math.abs(w)*(.11+.17*t);
      needles.positions.push(a[0]+ex*(t-bend/run)+nx*w,y,a[2]+ez*(t-bend/run)+nz*w);
      needles.colors.push(light*(.78+.44*t),light*(.82+.41*t),light*(.74+.43*t));
      // Each fork occupies one of two atlas columns. Trim the unoccupied
      // lateral gutters on the fir atlas, preserving the stem endpoints.
      const margin=kind==='larch'?.023:.091;
      needles.uv.push((side+.5+(.5-margin)*v)*.5,.013+.972*t);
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
    const t=j/profile.levels;
    const n=profile.branches-(t>.68?1:0)-(fir&&j%5===2?2:0);
    const start=phase+j*2.31+.17*Math.sin(j*3);
    const crownStart=profile.crown+(openGrown?(young?0:-.034):flagged?(aged?-.039:.044):young?.023:.067);
    const level=(crownStart+(1-crownStart-.037)*(t+.017*Math.sin(phase+2.7*j)))*end;
    for(let i=0;i<n;i++){
      const angle=start+(i+(random()-.5)*.61)*TAU/n,root=level+(random()-.5)*height*(.071-.029*t);
      const leeward=Math.cos(angle-phase);
      const distortion=flagged?(.97-.34*leeward+.17*Math.sin(8*t+phase)):1+.10*leeward-.078*Math.cos(3*angle+phase);
      const tier=.095*Math.sin(phase+2.23*j)+.115*Math.sin(phase+8.4*t);
      const broad=fir?(.94+tier)*(1+.12*Math.cos(leeward*6.4)):
        (openGrown?1.06:flagged?1:.92)+tier+(kind==='larch'?.14*Math.sin(3.87*t):0);
      const radius=height*profile.radius*reach*distortion*broad*(1-t)**(young?.61:kind==='larch'?.72:fir?.53:.64)*(.78+.41*random());
      const growth=(random()-.5)*radius*.53,shade=(.65+.26*random())*(.98+.21*t);
      const tilt=(i%2===0?1:-1)*(.58+random()*.96);
      const sector=Math.cos(angle-phase-.9);
      const flagGap=flagged&&t<.83&&(leeward>.64 || (aged&&j%4===2&&i%3!==1));
      const gap=(aged&&t<.77&&sector>.56&&random()<.48)||(kind==='larch'&&random()<.13)||
        (fir&&t<.72&&(Math.sin(angle*2.4+j*.77+phase)>.78||t<.44&&sector>.76))||flagGap;
      // Keep random consumption identical between tiers. Dropping a tier
      // before sampling its branches used to re-grow the entire crown at LOD.
      if(distant&&j%3===1)continue;
      const co=Math.cos(angle),s=Math.sin(angle),p=spine(root);
      const load=profile.drop*height*(1-t)*(.74+.30*Math.sin(phase+i+2.5*j));
      const endpoint=(u,sway=0,extra=0)=>[p[0]+co*radius*u-s*(growth*u*u+sway),
        root-load*u*(1-.68*u)+radius*(.13*t-.055)*u+extra,
        p[2]+s*radius*u+co*(growth*u*u+sway)];
      const fork=endpoint(gap?.34:.68,0,.01);
      limb(p,fork,trunkRadius*(.31-.19*t),trunkRadius*.053,gap?.62:.56);
      if(gap){broken++;continue;}
      live++;
      const terminal=endpoint(1.02,flagged?.16*radius:0,radius*((flagged?-.075:aged?.018:fir?.11:.16)+.079*Math.sin(phase+j*3.4+i)));
      if(!far||t<.68||flagged&&aged)limb(fork,terminal,trunkRadius*.052,trunkRadius*.02);
      // A short tuft only at the tip left the central two thirds of
      // every limb empty when its twiglets filtered into distant mips.
      // Start the fan back at the collar, curl it across the next whorl.
      const collar=endpoint(.068+.12*(i%3),.04*growth,-.026*radius);
      const spread=young?.52:aged?.47:fir?.43:.478;
      const fan=radius*spread*(.96+.16*Math.cos(6.7*t+i+phase));
      const leading=endpoint(.56,.09*growth,.062*radius);
      const jointed=!far||flagged&&young&&!distant;
      spray(jointed?leading:collar,terminal,fan*(jointed?.69:1),tilt*.81,i%2,shade,radius*.071);
      if(!far){
        // Shorter overlapping forks taper beyond the knuckle. A single
        // photograph across the entire bough made a 4 m flat bright rib.
        const upper=endpoint(.77,.12*radius,(.16+.13*t)*radius);
        spray(collar,upper,fan*.73,-tilt*.58,(i+1)%2,shade*.87,-radius*.049);
      }
      if(!distant&&t>.24&&t<.92&&((i+j)%2===0||kind==='larch')){
        // Live shoots rise against the light above the old branch.
        // Their projection fills the hollow below the next whorl
        // without widening the sheltered footprint at ground level.
        const bud=endpoint(.81,-.10*radius,Math.min(.062*height,.39*radius));
        spray(endpoint(.18),bud,fan*.78,-.52*tilt,(i+1)%2,shade*1.14,-radius*.08);
      }
      if((aged||young||fir&&t<.81||kind==='larch'&&(j+i)%3!==2)&&t<.91){
        // Turn a second needle plane down into the branch shadow so a crown
        // viewed horizontally still shows its hanging growth below the twig.
        const hanging=endpoint(.89,.12*radius,-(aged?.51:young?.28:fir?.36:.23)*radius);
        spray(endpoint(.044),hanging,(young?.49:.433)*radius,-.73*tilt,(i+1)%2,shade*.98,-.069*radius);
      }
      const branches=kind==='larch'?3:4;
      // Distant whorls retain the tips. Remove the *inner* secondary
      // sprays, which are hidden, to avoid changing the crown's extent.
      for(let q=distant?branches:far?branches-2:0;q<branches;q++){
        const sign=q%2?-1:1;
        const section=.20+q*.136;
        const root=endpoint(section);
        const weight=aged?.36:kind==='larch'?.077:fir?.17:.12;
        const rise=radius*(.097*Math.sin(1.77*(j+i)+q)-weight+q*.045);
        const tip=endpoint(Math.min(1.02,section+.41),sign*radius*(.29+.07*Math.sin(j+q)),rise);
        if(!far&&q<2){
          const spur=endpoint(section+.26,sign*radius*.16,Math.max(rise*.55,-root[1]*.46));
          limb(root,spur,trunkRadius*.071,trunkRadius*.019);
        }
        spray(root,tip,radius*(aged?.288:kind==='larch'?.271:.293),tilt*sign*.81,q%2,shade*(1.04+.095*q),-radius*.058);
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

function populateForestBelts(T,parent,sites,far,near,wood,leaves,shadeDepth,low){
  const group=new T.Group();group.name='Alpine / layered slope groves';parent.add(group);
  group.userData.alpineForestBelts=sites;
  // Each tree retains the same model and orientation across tiers. Indexing
  // by species and age (rather than by 79 m cells) keeps dense, irregular
  // groves from switching to full branch detail in one frame.
  const rows=new Map(),pose=new T.Object3D(),trees=[];
  for(const site of sites){
    const {x,y,z,height,kind,variation,vigor,color}=site,tag=kind+':'+variation;
    if(!rows.has(tag))rows.set(tag,[]);
    const breadth=kind==='juvenile'?1.0+.19*color:.90+.23*vigor;
    const scale=height/8;
    pose.position.set(x,y,z);
    pose.rotation.y=site.yaw;
    pose.scale.set(scale*breadth,scale,scale*breadth*(.81+.16*vigor));
    pose.updateMatrix();
    const shade=new T.Color().setRGB(vigor*(1+.07*color),vigor*(.96+.037*color),vigor*(.91+.085*color));
    rows.get(tag).push({x,y:y+.49*height,z,kind,variation,matrix:pose.matrix.clone(),shade,tier:-1,
      r:height*.86+3,close:clamp(14+2.6*height,24,48),mid:clamp(9.3*height+37,62,175),
      reach:(site.outwash?(low?480:670):(low?194:278))*(.74+.26*clamp(height/9,0,1))});
  }
  for(const cells of rows.values()){
    const {kind,variation}=cells[0],compact=far[kind][variation].geometry;
    const silhouette=buildAlpineConifer(T,kind,8,coniferSeeds[kind][variation],true,true).geometry[1];
    const stem=compact[0].clone();
    // The six trunk spans, four toe flares and juvenile leader precede
    // the minor branches. Only these still resolve across the valley.
    stem.setDrawRange(0,(kind==='juvenile'?112:80)*3);
    const sky=cells.map(cell=>cell.matrix);
    const tiers=[low?null:near[kind][variation].geometry,compact,[stem,silhouette]].map((parts,tier)=>{
      if(!parts)return null;
      const trunk=new T.InstancedMesh(parts[0],wood,cells.length);
      const crown=new T.InstancedMesh(parts[1],leaves[kind],cells.length);
      trunk.name='Slope groves / grounded trunks';
      if(tier===(low?1:0))registerTrunks(trunk,sky);
      crown.name='Slope groves / spaced needle clusters';
      crown.customDepthMaterial=shadeDepth[kind];
      crown.instanceMatrix=trunk.instanceMatrix.setUsage(T.DynamicDrawUsage);
      crown.instanceColor=trunk.instanceColor=new T.InstancedBufferAttribute(
        new Float32Array(cells.length*3),3).setUsage(T.DynamicDrawUsage);
      for(const mesh of [trunk,crown]){
        mesh.count=0;mesh.visible=mesh.frustumCulled=false;
        mesh.receiveShadow=true;
        mesh.castShadow=tier===0;
        // One complete off-camera set for the static sky bake. Road
        // reflections instead sample the actual live tiers, including
        // the nearby trees kept behind the driver's view.
        mesh.userData.skyOccluders=tier===2?sky:[];
        mesh.userData.skyOccluder=tier===2;
        group.add(mesh);
      }
      return {trunk,crown,count:0};
    });
    trees.push({cells,tiers});
  }
  const bounds=new T.Sphere(),view=new T.Frustum(),clip=new T.Matrix4();
  function upload(attr,n){
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,attr.itemSize*n);
    attr.needsUpdate=true;
  }
  return camera=>{
    const p=camera.position;
    if(camera.isCamera){
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for(const {cells,tiers} of trees){
      let changed=false;
      for(const cell of cells){
        const d=(p.x-cell.x)**2+(p.z-cell.z)**2;
        let tier=-1;
        if(d<(cell.reach+cell.r)**2){
          bounds.center.set(cell.x,cell.y,cell.z);
          bounds.radius=cell.r;
          if(d<52*52||!camera.isCamera||view.intersectsSphere(bounds)){
            const close=cell.close+(cell.tier===0?4:0),mid=cell.mid+(cell.tier===1?9:0);
            tier=!low&&d<close*close?0:d<mid*mid?1:2;
          }
        }
        changed ||= cell.tier!==tier;
        cell.tier=tier;
      }
      if(!changed)continue;
      for(const tier of tiers)if(tier)tier.count=0;
      for(const cell of cells){
        if(cell.tier<0)continue;
        const batch=tiers[cell.tier],slot=batch.count++;
        batch.trunk.setMatrixAt(slot,cell.matrix);
        batch.trunk.setColorAt(slot,cell.shade);
      }
      for(const batch of tiers){
        if(!batch)continue;
        const {trunk,crown,count}=batch;
        crown.count=trunk.count=count;
        trunk.visible=crown.visible=count>0;
        if(!count)continue;
        upload(trunk.instanceMatrix,count);
        upload(trunk.instanceColor,count);
      }
    }
  };
}

export function installAlpineValleyStand(T,parent,{track,ground,datum,landmarks,low}){
  const sites=alpineValleySites(track,ground,datum,landmarks,low);
  const beltSites=planAlpineForestBelts(track,ground,datum,landmarks,low);
  beltSites.push(...alpineRegenerationSites(track,ground,datum,landmarks,low,[...sites,...beltSites]));
  const group=new T.Group();group.name='Alpine / opened valley edge';
  group.visible=false;
  parent.add(group);
  const wood=new T.MeshStandardMaterial({color:0xd0c9bd,vertexColors:true,roughness:.91});
  const leaves=Object.fromEntries(Object.entries(profiles).map(([key,profile])=>{
    const mat=new T.MeshStandardMaterial({color:profile.tint,vertexColors:true,roughness:.92,
      side:T.DoubleSide,forceSinglePass:true,alphaTest:low?.165:.214,alphaToCoverage:!low,envMapIntensity:.48});
    lightFoliage(T,mat,{center:key==='juvenile'?1.79:2.34,spread:2.62,transmission:key==='larch'?.55:.44});
    return [key,mat];
  }));
  const needleDepth=Object.fromEntries(Object.keys(profiles).map(kind=>[kind,
    new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,alphaTest:.17,side:T.DoubleSide})]));
  let kits=null,belts=null;
  const forest=sites.map(site=>{
    const tree=new T.Group();
    tree.name='Valley edge / '+site.kind;
    tree.userData.valleyTree=site;
    tree.position.set(site.x,site.y,site.z);
    tree.rotation.y=site.seed*.381;
    tree.scale.setScalar(site.height/8);
    group.add(tree);
    const variant=coniferSeeds[site.kind].indexOf(site.seed);
    return {tree,meshes:[],kind:site.kind,variation:variant<0?site.seed%3:variant};
  });
  const localModel=far=>Object.fromEntries(Object.entries(coniferSeeds).map(([kind,seeds])=>[kind,seeds.map(seed=>{
    const model=buildAlpineConifer(T,kind,8,seed,far);
    const uv=model.geometry[0].getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setY(i,Math.max(0,uv.getY(i))/5);
    return model;
  })]));
  const maps=async()=>{
    const tile=(name,color=true,repeat=false)=>coastalTexture(T,`alpine-biome/${name}.webp`,color,repeat).catch(()=>null);
    const [bark,bump,needles,normal,forks,relief]=await Promise.all([tile('limb-color',true,true),
      low?null:tile('limb-normal',false,true),tile(low?'needle-far':'needle-branch'),low?null:tile('needle-normal',false),
      low?null:coastalTexture(T,'woodland-v98/fir-laterals.webp').catch(()=>null),
      low?null:coastalTexture(T,'woodland-v98/fir-sprays-normal.webp',false).catch(()=>null)]);
    if(bark)bark.repeat.y=5;
    if(bump)bump.repeat.y=5;
    Object.assign(wood,{map:bark,normalMap:bump,needsUpdate:true});
    for(const [kind,mat] of Object.entries(leaves)){
      const lateral=forks&&(kind!=='larch'||!needles);
      Object.assign(mat,{map:lateral?forks:needles,normalMap:lateral?relief:normal,needsUpdate:true});
      mat.normalScale.set(.57,.57);
      Object.assign(needleDepth[kind],{map:mat.map,needsUpdate:true});
    }
    return !!(needles||forks);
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
      registerTrunks(trunk,null,kits.near[kind][variation].geometry[0]);
      crown.name='Alpine conifer / needle whorls';
      crown.customDepthMaterial=needleDepth[kind];
      trunk.receiveShadow=crown.receiveShadow=true;
      meshes.push(trunk,crown);
      tree.add(trunk,crown);
    }
    if(beltSites.length)belts=populateForestBelts(T,parent,beltSites,far,near??far,wood,leaves,needleDepth,low);
    // Ground cover reads the regional terrain root, not the camera culled
    // buffer. Register actual crown widths, excluding the buried root mesh.
    let terrain=parent;
    while(terrain.parent&&!terrain.parent.isScene&&!terrain.userData.v9Poi)terrain=terrain.parent;
    for(const {kind,x,z,height} of [...sites,...beltSites])
      noteCanopy(terrain,x,z,'pine',2.2*profiles[kind].radius*height,height);
    group.visible=true;
    group.userData.coniferLod=low?'far':'near and far';
  };
  const ready=load();
  return {group,ready,update(camera){
    if(!group.visible)return;
    belts?.(camera);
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
