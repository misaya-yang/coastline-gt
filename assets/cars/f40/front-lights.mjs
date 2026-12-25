// Original metric fittings behind the loaded F40's fixed front glazing.
export const F40_AUX_ENTRIES=Object.freeze([
  Object.freeze({name:'clear',x:.607,y:.473,z:2.068,width:.091,height:.068,depth:.053,curve:-.28}),
  Object.freeze({name:'amber',x:.726,y:.460,z:2.023,width:.101,height:.058,depth:.048,curve:-.43})
]);

function meshKit(T){
  const parts=new Map();
  function polygon(kind,points){
    if(points.length<3)return;
    const positions=parts.get(kind)??[];
    if(!parts.has(kind))parts.set(kind,positions);
    for(let i=1;i+1<points.length;i++)positions.push(...points[0],...points[i],...points[i+1]);
  }
  function loft(kind,rings){
    for(let j=1;j<rings.length;j++)for(let i=0;i<rings[j].length;i++){
      const next=(i+1)%rings[j].length;
      polygon(kind,[rings[j-1][i],rings[j-1][next],rings[j][next],rings[j][i]]);
    }
  }
  function geometry(a){
    const result=new T.BufferGeometry();
    result.setAttribute('position',new T.Float32BufferAttribute(a,3));
    result.computeVertexNormals();
    result.computeBoundingSphere();
    result.computeBoundingBox();
    return result;
  }
  return {polygon,loft,parts,geometry};
}

function lensOutline(w,h,r){
  const points=[];
  for(const [sx,sy,angle] of [[1,1,0],[-1,1,Math.PI/2],[-1,-1,Math.PI],[1,-1,3*Math.PI/2]]){
    for(let i=0;i<3;i++){
      const a=angle+Math.PI*i/4;
      points.push([sx*(w*.5-r)+r*Math.cos(a),sy*(h*.5-r)+r*Math.sin(a)]);
    }
  }
  return points;
}

function reflectedLamp(k,side,data){
  const {name,x,y,z,width,height,depth,curve}=data;
  const frame=([u,v],offset)=>[side*(x+u),y+v,z+offset+curve*u-.36*v];
  const outline=lensOutline(width,height,name==='clear'?.009:.007);
  const ring=(scale,offset)=>outline.map(([u,v])=>frame([u*scale,v*scale],offset));
  const back=ring(.44,-depth),neck=ring(.71,-depth*.69),mouth=ring(.94,-.008);
  k.loft('black epoxy / lamp housings',[ring(.95,-depth-.012),ring(1.07,-.010),ring(1.02,.001),ring(.928,.003)]);
  k.loft(name==='clear'?'spun aluminium / clear reflector bowl':'amber lamp / warm reflector',[back,neck,mouth,ring(.96,-.004)]);
  // The lamp insert closes on a recessed bulb cup. Polished facets catch at
  // different view angles under the fixed cover.
  k.polygon(name==='clear'?'spun aluminium / clear reflector bowl':'amber lamp / warm reflector',[...back].reverse());
  let bulb=ring(.194,-depth+.014);
  k.loft('nickel / bulb and retaining clips',[ring(.16,-depth-.001),bulb,ring(.111,-depth+.025)]);
  k.polygon('nickel / bulb and retaining clips',bulb);
  const filtered=ring(.93,.002);
  k.loft(name==='clear'?'moulded clear auxiliary glass':'amber fluted indicator glass',[ring(.918,-.005),filtered]);
  k.polygon(name==='clear'?'moulded clear auxiliary glass':'amber fluted indicator glass',filtered);
  const slots=name==='clear'?12:17;
  for(let j=1;j<slots;j++){
    const u=(j/slots-.5)*width*.935;
    const chop=Math.max(0,(Math.abs(u)/width-.395))*.065;
    const y1=height*.445-chop;
    const rib=(a,b,f)=>frame([u+a,b],f);
    k.polygon(name==='clear'?'moulded clear auxiliary glass':'amber fluted indicator glass',
      [rib(-.00115,-y1,.0022),rib(-.00115,y1,.0022),rib(0,y1,.0052),rib(0,-y1,.0052)]);
    k.polygon(name==='clear'?'moulded clear auxiliary glass':'amber fluted indicator glass',
      [rib(.00115,-y1,.0022),rib(.00115,y1,.0022),rib(0,y1,.0052),rib(0,-y1,.0052)]);
  }
  for(const t of [-1,1]){
    const u=t*width*.417,v=height*.427;
    k.polygon('nickel / bulb and retaining clips',[
      frame([u-.003,v-.004],.004),frame([u-.003,v+.004],.004),
      frame([u+.003,v+.004],.004),frame([u+.003,v-.004],.004)
    ]);
  }
}

const seal=[
  [.550,.413,2.226],[.568,.407,2.226],[.654,.409,2.194],[.720,.408,2.161],
  [.756,.413,2.142],[.781,.423,2.120],[.796,.438,2.092],[.807,.463,2.055],
  [.815,.492,2.006],[.825,.540,1.925],[.733,.552,1.942],[.642,.562,1.958],
  [.552,.567,1.969],[.548,.535,2.035],[.547,.475,2.133]
];

function surround(k,side){
  const center=[.679,.480,2.074];
  const ring=(scale,up,ahead)=>seal.map(([x,y,z])=>[
    side*(center[0]+(x-center[0])*scale),center[1]+(y-center[1])*scale+up,
    center[2]+(z-center[2])*scale+ahead
  ]);
  k.loft('EPDM / fixed cover perimeter seal',[ring(.986,-.003,.001),ring(.968,.001,.001),
    ring(.891,-.003,-.002),ring(.889,-.009,-.003)]);
  k.loft('black epoxy / lamp housings',[ring(.907,-.013,-.018),ring(.775,-.026,-.062),
    ring(.739,-.028,-.082)]);
  k.polygon('black epoxy / lamp housings',ring(.74,-.048,-.102));
}

function intake(T,k,donor){
  const source=new T.Mesh(donor,new T.MeshBasicMaterial({side:T.DoubleSide}));
  const ray=new T.Raycaster();
  const pick=(x,y)=>{
    ray.ray.origin.set(x,y,3);
    ray.ray.direction.set(0,0,-1);
    return ray.intersectObject(source)[0]?.point.z;
  };
  for(const slope of [-1,1]){
    for(let s=-.835;s<=.835;s+=.0114){
      let prior;
      for(let y=.215;y<.337;y+=.009){
        const x=s+slope*(y-.275),depth=pick(x,y);
        if(depth!==undefined){
          const at=[x,y,depth+.0015+slope*.0009];
          if(prior){
            const q=.00104;
            k.polygon('expanded steel / open bumper grille',[
              [prior[0]-q,prior[1],prior[2]],[prior[0]+q,prior[1],prior[2]],
              [x+q,y,at[2]],[x-q,y,at[2]]]);
          }
          prior=at;
        }else prior=null;
      }
    }
  }
  source.material.dispose();
}

export function refitF40Front(T,body){
  const donor=body.find(([,slot])=>slot===12)?.[0];
  if(!donor)return {body,front:null,radiator:null};
  const k=meshKit(T);
  for(const side of [-1,1]){
    surround(k,side);
    for(const lamp of F40_AUX_ENTRIES)reflectedLamp(k,side,lamp);
  }
  intake(T,k,donor);
  const radiator=donor.clone();
  radiator.translate(0,0,-.062);
  function trim(g,slot){
    if(slot!==3&&slot!==30&&slot!==32)return g;
    const pos=g.attributes.position,indices=g.index.array;
    const out=[];
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      const z=(pos.getZ(a)+pos.getZ(b)+pos.getZ(c))/3;
      if(slot===3){
        const x=Math.abs((pos.getX(a)+pos.getX(b)+pos.getX(c))/3);
        const y=(pos.getY(a)+pos.getY(b)+pos.getY(c))/3;
        const lamp=x>.53&&x<.836&&y>.385&&y<.578&&z>1.91;
        const cooler=x>.52&&x<.839&&y>.208&&y<.343&&z>1.97;
        // The flat donor reflector cut across the room behind the cover.
        // Preserve the shaped tray and cooler walls with their own finish.
        if(lamp&&[a,b,c].every(v=>Math.abs(pos.getZ(v)-2.009)<.0012))continue;
        if(lamp||cooler){
          const triangle=[a,b,c].map(v=>[pos.getX(v),pos.getY(v),pos.getZ(v)]);
          k.polygon('pressed steel / lamp tray and cooler duct',triangle);
          continue;
        }
        out.push(a,b,c);
      }else if(z<(slot===30?1.92:1.89))out.push(a,b,c);
    }
    const copy=g.clone();
    copy.setIndex(out);
    return copy;
  }
  return {body:body.filter(([,slot])=>slot!==12).map(([g,s])=>[trim(g,s),s]),
    front:[...k.parts].map(([name,p])=>[name,k.geometry(p)]),radiator};
}

export function makeF40FrontFittings(T,{front,radiator}){
  const group=new T.Group();
  group.name='F40 / recessed bumper illumination and brake cooling';
  if(!front)return group;
  const standard=(color,roughness,metalness,ex={})=>new T.MeshStandardMaterial({
    color,roughness,metalness,side:T.DoubleSide,...ex
  });
  const reflective=(color,roughness,ex={})=>new T.MeshPhysicalMaterial({
    color,roughness,metalness:0,ior:1.48,clearcoat:.93,clearcoatRoughness:.095,
    envMapIntensity:1.03,side:T.DoubleSide,...ex
  });
  const materials={
    'black epoxy / lamp housings':standard(0x151b20,.81,.04,{envMapIntensity:.37}),
    'pressed steel / lamp tray and cooler duct':standard(0x181d21,.87,.08,{envMapIntensity:.39}),
    'EPDM / fixed cover perimeter seal':standard(0x141719,.71,.03),
    'spun aluminium / clear reflector bowl':standard(0xaeb9bd,.27,.78,{envMapIntensity:.96}),
    'amber lamp / warm reflector':standard(0xb26919,.39,.38,{emissive:0xbf5914,emissiveIntensity:.09}),
    'nickel / bulb and retaining clips':standard(0xbeb5a2,.31,.52,{envMapIntensity:.74}),
    'moulded clear auxiliary glass':reflective(0xbdcbd0,.217,{transparent:true,opacity:.27,depthWrite:false,forceSinglePass:true}),
    'amber fluted indicator glass':reflective(0xe9870f,.24,{transparent:true,opacity:.59,depthWrite:false,forceSinglePass:true}),
    'expanded steel / open bumper grille':standard(0x545957,.53,.31,{envMapIntensity:.64})
  };
  for(const [name,geometry] of front){
    const mesh=new T.Mesh(geometry,materials[name]);
    mesh.name='F40 / '+name;
    if(materials[name].transparent)mesh.renderOrder=1;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  const core=new T.Mesh(radiator,standard(0x1b1d1d,.85,.1));
  core.name='F40 / recessed intake exchanger';
  group.add(core);
  return group;
}
