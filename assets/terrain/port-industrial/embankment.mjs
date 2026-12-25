import {loadAlderPines} from '../woodland-v98/alder-pines.mjs';
import {coastalTexture,canLoadCoastal,decodeCoastalGeometry} from '../coastal-scans.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';

// The high curve sits on reclaimed dredge spoil. A planted service bench
// continues down the inland bank to the freight yard. All coordinates are
// resolved from the final terrain mesh, including the coarse mobile grid.
const reserves=[
    ['Town drain',[[393,520],[433,537],[466,566],[504,574],[534,591],[570,602],[593,614]],12,11.7],
    ['Market walk',[[364,601],[409,612],[447,633],[491,652]],11,9.4],
    ['Inbound yard',[[443,494],[475,499],[522,505],[558,499]],14,13.4],
    ['Freight exchange',[[607,594],[615,575],[628,560],[650,553],[664,553]],7,10.1],
    ['Coal quay',[[602,367],[605,434],[604,454]],10,9.3],
    ['Inspection gardens',[[386,625],[413,665],[447,678],[480,690]],16,13.0],
    ['South pump reserve',[[590,-380],[562,-385],[537,-414],[516,-444]],14,10.7],
    ['Southern return',[[591,-393],[613,-379],[665,-376],[707,-391],[721,-406]],9,10.5],
    ['Diesel reserve',[[619,-401],[592,-436],[552,-457],[518,-458]],18,11.7]
];

export function plantReserveBanks({place,ground}){
  for(const [name,knots,depth] of reserves){
    const origin=knots[Math.floor(knots.length*.5)];
    const tail=knots.at(-1),head=knots[0];
    const yaw=Math.atan2(tail[0]-head[0],tail[1]-head[1]),cos=Math.cos(yaw),sin=Math.sin(yaw);
    place('Reclaimed shore / '+name+' drainage bed',origin,yaw,(k,detail,y)=>{
      let previous=null;
      for(let i=1;i<knots.length;i++){
        const [a,b]=knots[i-1],[c,d]=knots[i],length=Math.hypot(c-a,d-b);
        const segments=Math.ceil(length/(detail?3.6:5.8));
        for(let j=i===1?0:1;j<=segments;j++){
          const t=j/segments,midX=a+(c-a)*t,midZ=b+(d-b)*t;
          // One shared crest at the joins. The cap drops into the older
          // pavement at each end of a planted drainage reserve.
          const end=(i===1&&j===0)||(i===knots.length-1&&j===segments);
          const row=[];
          for(const u of [-1,-.76,-.44,.08,.58,.83,1]){
            const drift=.61*Math.cos(.29*midX+.16*midZ+3.72*u);
            const lateral=u*(depth*.62+drift);
            const x=midX-(d-b)*lateral/length,z=midZ+(c-a)*lateral/length;
            const h=ground(x,z)-y;
            const dx=x-origin[0],dz=z-origin[1];
            row.push([dx*cos-dz*sin,end||Math.abs(u)===1?h-.21:h+.12+(.71+.17*drift)*(1.-u*u),dx*sin+dz*cos]);
          }
          if(previous){
            for(let v=1;v<row.length;v++){
              const curb=v===1||v===row.length-1;
              const tint=curb?0x7e7769:0x6a6e45;
              k.face(curb?'concrete':'reeds',tint,[previous[v-1],previous[v],row[v],row[v-1]]);
              if(detail&&!curb){
                for(let m=0;m<5;m++){
                  const q=.18+.66*((m*.763+v*.25)%1);
                  const r=(m*.711+j*.46)%1;
                  const p=previous[v].map((_,axis)=>(1-r)*((1-q)*previous[v][axis]+q*previous[v-1][axis])
                    +r*((1-q)*row[v][axis]+q*row[v-1][axis]));
                  const [x,h,z]=p,rise=.46+.34*Math.sin(m*2.88+x*.81);
                  const at=(a,b,c)=>[x+a,h+b-.11,z+c];
                  k.face('reeds',m%2?0x727941:0x837645,
                    [at(-.26,0,-.16),at(.23,0,.12),at(.18,rise,.18)]);
                }
              }
            }
          }
          previous=row;
        }
      }
    },{near:138,range:655,shadows:false});
  }
}

export function bankPlanting(T,track,ground){
  if(track.layout!=='grand')return [];
  const result=[];
  function strip(name,plants,anchorIndex){
    const model=new T.LOD(),{x,y,z}=plants[anchorIndex];
    model.name=name;
    for(const plant of plants){plant.x-=x;plant.y-=y;plant.z-=z;}
    model.position.set(x,y,z);
    return {model,plants,origin:[x,y,z],windbreak:true};
  }
  for(const [name,start,trees] of [
    ['North sill',2940,[[3,23,1.37],[10,20,1.90],[19,23,1.13],[26,21,1.64],[37,24,.97]]],
    ['Upper return',3032,[[1,18,.89],[6,22,1.48],[13,23,1.16],[24,20,1.44]]],
    ['Retained bank',3080,[[0,25,1.51],[8,21,1.32],[22,24,1.57],[31,20,1.44],[44,24,.89]]],
    ['South bastion',3135,[[3,21,1.9],[10,21,1.16],[16,25,1.54],[35,21,1.03],[44,23,1.39]]],
    ['Marshalling entrance',3220,[[3,24,1.15],[9,20,1.49],[18,23,1.98],[25,21,1.46],[49,22,1.04]]],
  ]){
    const plants=[];
    for(const [offset,d,scale] of trees){
      const p=track.sample(start+offset);
      const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
      const y=ground(x,z)-.13;
      plants.push({x,y,z,scale,yaw:p.yaw+(start+offset)*2.113});
    }
    // Short colonising alder at the toe, between larger root crowns.
    for(const [offset,d,scale] of trees.slice(1)){
      const p=track.sample(start+offset-3),radius=d+2.8;
      const x=p.x+radius*Math.cos(p.yaw),z=p.z-radius*Math.sin(p.yaw);
      plants.push({x,y:ground(x,z)-.12,z,scale:.51*scale,yaw:offset*1.31});
    }
    result.push(strip('Inner dyke / '+name,plants,2));
  }
  for(const [name,positions] of [
    ['West workers street',[
      [-190.3,-691.2,1.38],[-157.9,-675.7,1.13],[-126.7,-672.9,1.29],
      [-101.4,-667.6,.95],[-83.6,-679.7,1.48]
    ]],
    ['Exchange courtyard',[
      [-9.6,-685.7,1.08],[4.1,-673.9,1.44],[27.8,-681.2,1.17],
      [47.1,-685.3,.82],[59.5,-669.4,1.37],[80.3,-672.7,1.19]
    ]]
  ]){
    const plants=positions.map(([x,z,scale],i)=>({x,y:ground(x,z)-.12,z,scale,yaw:2.17*i}));
    result.push(strip('Dock streets / '+name,plants,2));
  }
  for(const [name,knots,depth,height] of reserves){
    const plants=[];
    let seed=(knots[0][0]*2027+Math.abs(knots[0][1]))>>>0;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=1;i<knots.length;i++){
      const [a,b]=knots[i-1],[c,d]=knots[i],length=Math.hypot(c-a,d-b);
      for(let t=1.37;t<length;t+=7.9+random()*4.9){
        const side=(random()-.5)*depth*.83;
        const x=a+((c-a)*t-(d-b)*side)/length,z=b+((d-b)*t+(c-a)*side)/length;
        const h=ground(x,z),q=track.project(x,z);
        if(h<.7||Math.hypot(x-q.x,z-q.z)<track.width+13.9)continue;
        plants.push({x,y:h-.14,z,scale:height*(.60+.38*random())/4.36,yaw:6.28*random()});
        if(random()<.21){
          const xx=x+random()*2.4,zz=z+random()*2.2;
          plants.push({x:xx,y:ground(xx,zz)-.12,z:zz,scale:height*(.24+.21*random())/4.36,yaw:6.28*random()});
        }
      }
    }
    if(plants.length){
      const block=strip('Reclaimed shore / '+name,plants,Math.floor(plants.length*.5));
      block.reserve=true;
      result.push(block);
    }
  }
  return result;
}

async function shoreTree(T){
  const parts=await Promise.all([
    new URL('./shore-tree-wood.geo',import.meta.url),
    new URL('./shore-tree-sprigs.geo',import.meta.url)
  ].map(async file=>{
    const response=await fetch(file,{signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error('Meridian bank geometry '+response.status);
    return decodeCoastalGeometry(T,await response.arrayBuffer());
  }));
  for(const part of parts){
    const pos=part.attributes.position,color=new Uint8Array(3*pos.count);
    for(let i=0;i<pos.count;i++){
      const light=Math.max(.43,Math.min(1,.32+.14*pos.getY(i)));
      color.fill(Math.round(255*light),i*3,i*3+3);
    }
    part.setAttribute('color',new T.BufferAttribute(color,3,true));
  }
  return [parts];
}

export async function growBank(T,parent,track,ground,low){
  if(!canLoadCoastal())return;
  const [trees,map,shore]=await Promise.all([
    loadAlderPines(T,low),coastalTexture(T,'regions/akina-broadleaf.webp'),
    shoreTree(T).catch(error=>{console.warn('Meridian shore trees unavailable',error);return null;})
  ]);
  if(!trees)return;
  const bark=new T.MeshStandardMaterial({vertexColors:true,color:0x746b59,roughness:.94,side:T.DoubleSide});
  const leaf=new T.MeshStandardMaterial({vertexColors:true,map,roughness:.94,side:T.DoubleSide,
    alphaTest:.287,alphaToCoverage:!low,forceSinglePass:true,envMapIntensity:.31});
  lightFoliage(T,leaf,{center:.47,spread:1.82,transmission:.18});
  const shoreLeaf=new T.MeshStandardMaterial({vertexColors:true,map,alphaTest:.21,side:T.DoubleSide,forceSinglePass:true,roughness:.94,envMapIntensity:.30});
  lightFoliage(T,shoreLeaf,{center:2.61,spread:1.23,transmission:.20});
  const pose=new T.Object3D(),tint=new T.Color();
  for(const [i,strip] of bankPlanting(T,track,ground).entries()){
    const {model,plants}=strip;
    const reserve=strip.reserve&&shore;
    const pair=reserve?shore:trees[4+i%2];
    function setTier(shapes){
      const set=new T.Group();
      const body=new T.InstancedMesh(shapes[0],bark,plants.length);
      const crown=new T.InstancedMesh(shapes[1],reserve?shoreLeaf:leaf,plants.length);
      for(const [j,p] of plants.entries()){
        const h=4.36*p.scale/(reserve?5:1),spread=h*((reserve?1.14:.79)+.17*Math.cos(p.yaw*.71));
        pose.position.set(p.x,p.y,p.z);
        pose.rotation.set(.068*Math.sin(p.yaw),p.yaw,.072*Math.cos(i+j),'YXZ');
        pose.scale.set(spread,h,spread*1.15);
        pose.updateMatrix();
        body.setMatrixAt(j,pose.matrix);crown.setMatrixAt(j,pose.matrix);
        crown.setColorAt(j,tint.setHex([0xd5cc96,0xbec590,0xe3dba5,0xc2ce91,0xe1d6bb][(j+i)%5]));
      }
      body.castShadow=crown.castShadow=!low;
      for(const part of [body,crown]){
        part.receiveShadow=true;part.computeBoundingSphere();
        part.name=model.name+(part===body?' / branching':' / foliage');
      }
      set.add(body,crown);
      return set;
    }
    if(!low&&!reserve)model.addLevel(setTier(pair[0]),0);
    model.addLevel(setTier(pair.at(-1)),low||reserve?0:82,.13);
    model.addLevel(new T.Group(),strip.reserve?655:360,.14);
    parent.add(model);
  }
}

export function bankGeometry({track,place,ground}){
  // Each small envelope can pass the ordinary rail/road clearance test
  // without replacing the bend by its large rectangular bounding box.
  for(const [start,end,terrace] of [
    [2945,2981,0],[2981,3021,0],[3021,3058,1],[3058,3092,1],
    [3092,3127,1],[3127,3161,1],[3161,3197,0],[3197,3235,0],
    [3235,3267,1],[3267,3298,1]
  ]){
    const p=track.sample((start+end)*.5);
    const point=(s,d)=>{
      const q=track.sample(s);
      return [q.x+d*Math.cos(q.yaw),q.z-d*Math.sin(q.yaw)];
    };
    const [x,z]=point((start+end)*.5,16);
    const c=Math.cos(p.yaw),sin=Math.sin(p.yaw);
    place('Inner dyke / maintenance terrace',[x,z],p.yaw,(k,detail,y)=>{
      const at=(s,d)=>{
        const [X,Z]=point(s,d);
        return [(X-x)*c-(Z-z)*sin,ground(X,Z)-y,(X-x)*sin+(Z-z)*c];
      };
      const span=(a,b,level,shade,thickness,depth)=>{
        k.beam('concrete',shade,[a[0],a[1]+level,a[2]],[b[0],b[1]+level,b[2]],thickness,depth);
      };
      // Top of retaining concrete sits above the apron surface by one curb.
      const section=s=>{
        const outer=at(s,14.08),inner=at(s,17.43);
        const level=Math.max(track.sample(s).y-y-.46,outer[1]+.09,inner[1]+.08);
        return {x:[outer[0],level,outer[2]],wall:[inner[0],level,inner[2]],toe:[inner[0],inner[1]-1.12,inner[2]]};
      };
      const parts=Math.ceil((end-start)/3.95);
      for(let i=0;i<parts;i++){
        const s=start+(end-start)*i/parts,t=start+(end-start)*(i+1)/parts;
        const a=section(s),b=section(t);
        // Clockwise in plan, positive Y on all inspection paths.
        k.face('concrete',terrace?0x817e71:0x766e5c,[a.x,b.x,b.wall,a.wall]);
        k.face('concrete',0x827f71,[a.wall,b.wall,b.toe,a.toe]);
        k.face('concrete',0x6b6d62,[a.x,[a.x[0],a.x[1]-2,a.x[2]],[b.x[0],b.x[1]-2,b.x[2]],b.x]);
        span(a.wall,b.wall,.035,0x97968b,.34,.28);
        span(a.x,b.x,.024,0x686953,.25,.31);
        if(terrace){
          const u=a.wall,v=b.wall;
          k.beam('iron',0x66716f,u,[u[0],u[1]+1.04,u[2]],.089);
          for(const h of detail?[.52,1.02]:[1.02]){
            k.beam('iron',0x879183,[u[0],u[1]+h,u[2]],[v[0],v[1]+h,v[2]],.067);
          }
        }
        if(detail&&i%2===0){
          const u=a.wall;
          k.beam('concrete',0x6a7168,[u[0]+.05,u[1],u[2]],a.toe,.39,.33);
        }
      }
    },{range:305,near:108,shadows:false});
  }
}
