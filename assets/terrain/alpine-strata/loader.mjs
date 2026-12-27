import {alpineBedProjection} from '../alpine-schist/projection.mjs';
import {seeded95} from '../natural-cuts.mjs';
import {loadOutcrops} from '../mesa-outcrops/loader.mjs';
import {outcropCatalog} from '../alpine-outcrops/catalog.mjs';

// Station, signed slope offset, length, depth, exposed height, yaw, scan window.
// Higher beds sit behind broad debris aprons. The smallest faces are nearly
// buried at the ends of the fans, where their fractured top remains visible.
const ledges=[
  // The broken lip above the return basin develops into low cleared shelves.
  [7339,-47,31,18,5.6,.41,1],[7397,-58,35,21,6.9,.28,3],[7447,47,26,17,4.1,.77,4],
  [7494,-92,32,18,5.6,-.49,2],[7532,-112,41,24,8.1,-.37,0],[7561,-103,33,23,5.7,-.53,4],
  [7599,-95,44,26,8.4,-.39,3],
  [7624,-110,52,26,9.3,-.22,1],[7663,-92,41,22,6.3,-.37,2],
  [7708,52,30,19,5.8,.25,5],[7759,46,24,13,4.6,.55,2],[7788,56,34,19,6.4,.47,0],
  [7816,63,34,22,6.7,.72,3],[7842,44,24,19,4.7,.44,4],[7859,49,21,16,4.1,.24,1],
  // The two sides of the lower moraine are oriented along the same dip.
  // Wide windows form ribs above the fans; smaller windows reveal the toe.
  [662,28,11,8,2.9,.42,4],[693,47,23,16,4.4,.28,1],[722,58,32,18,5.7,.67,2],
  [749,39,23,14,4.3,.23,0],[763,55,32,14,6.1,.17,2],[784,41,18,12,3.6,.94,3],
  [815,70,34,22,7.6,.38,4],[842,42,20,15,3.9,.44,1],[861,55,29,18,5.6,.19,3],
  [892,50,27,17,4.1,.66,2],[926,46,27,14,5.3,.35,0],
  [832,-48,26,13,5.1,-.42,4],[855,-64,28,20,6.1,-.58,2],[879,-42,21,14,4.3,-.69,0],
  [902,-57,33,19,5.4,-.18,3],[935,-43,22,14,4.4,.17,5],[955,-57,27,20,5.7,-.24,2],
  [1053,-50,28,17,4.8,.41,3],[1071,-71,35,22,6.4,.17,0],
  [1151,47,32,15,5.4,-.58,2],[1172,38,19,14,4.1,-.25,4],
  [1312,46,24,13,4.9,.21,2],[1348,46,40,28,8.7,-.14,1],
  [1373,67,50,29,9.8,.49,4],[1393,47,23,13,4.8,.33,2],
  [4496,29,10,8,2.0,.81,4],[4534,25,13,9,2.8,.34,0],[4560,38,16,12,3.7,.48,3],
  [4607,47,21,18,4.4,.32,2],[4640,46,22,13,4.9,-.41,3],[4667,65,31,20,8.3,.22,1],
  [4701,37,14,11,3.6,.78,5],[4729,56,27,17,5.8,.13,2],[4760,31,16,11,3.8,.74,0],
  [4781,60,31,22,6.1,-.38,1],[4813,42,24,13,4.9,.03,3],[4848,29,11,8,2.0,-.44,5],
  [4892,-46,20,16,4.8,.55,2],[4910,-37,19,13,3.6,-.63,5],[4918,-63,29,28,5.2,-.21,0],
  [4935,-50,27,14,4.4,.23,3],[4942,29,18,10,3.0,-.55,4],
  [4973,-52,27,18,5.8,-.34,3],[4998,-37,16,10,3.4,.69,5],[5036,41,23,13,4.7,.18,1],
  [5071,-46,26,19,5.7,.74,0],[5100,36,20,12,3.4,-.54,4],[5114,-46,21,13,5.3,.28,3],
  [5188,-46,22,17,4.7,-.54,1],[5214,-54,28,22,7.7,-.53,2],[5242,28,13,11,3.0,.41,5],
  [5283,51,24,19,6.8,-.28,1],[5304,30,14,11,3.0,.68,4],[5333,-38,19,14,4.3,.37,3],
  [5376,-39,21,16,4.3,-.17,0],[5406,-55,29,22,4.2,.48,2],[5433,30,15,10,2.7,-.78,5],
  [5469,-47,25,18,3.8,.15,1],[5495,42,17,13,3.8,.39,4],[5531,-49,32,21,5.2,.51,0],
  [5568,-45,24,15,5.4,-.03,3],[5596,32,14,9,2.4,-.34,5],
  // Downhill cut, wooded shelf, ravines on the open valley rim.
  [2835,31,17,10,3.4,-.29,5],[2877,45,28,17,4.8,.41,1],[2913,31,16,11,3.3,.12,4],
  [2954,42,27,13,5.1,-.61,3],[3009,47,27,20,4.7,.24,0],[3038,29,15,10,2.4,.71,5],
  [3071,60,35,24,7.2,-.15,2],[3104,30,16,12,3.1,.48,4],[3148,41,23,13,4.8,-.81,3],
  [3183,30,15,10,2.7,.16,1],[3215,51,31,22,6.8,.49,0],[3244,27,17,11,3.5,-.20,4],
  [3280,32,21,13,5.1,.31,2],[3308,52,35,18,8.3,-.17,1],[3330,29,15,12,3.5,.65,5],
  [3367,34,23,16,4.8,-.57,0],[3395,54,32,22,6.5,-.21,3],[3416,30,17,12,3.4,.18,4],
  [3455,48,33,19,7.4,.32,2],[3489,30,19,12,3.5,-.67,5],[3514,30,16,10,3.3,.22,0],
  [3557,54,34,25,6.8,.46,1],[3587,35,18,14,4.3,-.28,3],[3626,43,24,14,4.8,.29,4],
  [3654,27,14,9,2.5,-.57,5],[3682,58,34,21,6.9,-.09,0],[3715,30,19,12,3.9,.59,2],
  [3747,42,26,18,5.0,-.23,1],[3785,32,19,12,3.6,.53,3],[3819,40,24,16,4.3,-.37,4],
  [3860,34,22,14,3.8,-.24,0],[3914,38,24,12,3.6,.49,2],[3973,39,25,16,3.6,.13,5],
  [4040,-30,16,11,3.5,-.52,4],[4077,-49,28,21,5.3,.29,1],[4121,-36,20,14,4.0,.67,3],
  [4172,-53,34,21,5.0,-.17,2],[4210,-30,16,12,3.1,.44,5],[4258,-37,19,15,3.4,.29,0],
  [4302,35,24,13,3.6,-.32,3],[4330,-48,31,18,5.8,.28,1],[4366,-32,20,13,4.1,-.57,2],
  [4405,-36,20,14,3.4,.62,4],
  // Boulder heads in the open snow basin and the wooded descent.
  [5703,46,24,17,4.9,.27,2],[5758,-34,18,12,3.4,-.28,4],[5803,-55,32,19,7.4,.49,0],
  [5844,-48,26,17,5.5,-.17,5],[5887,-65,31,26,7.5,.14,2],[5916,-34,16,13,3.0,-.38,4],
  [5942,-57,32,20,4.7,-.60,1],[5974,-54,30,17,4.1,.29,3],[6006,-34,19,13,3.4,.20,0],
  [6038,-53,26,17,4.7,-.37,5],[6107,47,24,15,4.0,.48,1],[6145,33,18,12,3.6,-.27,0],
  [6174,61,34,18,6.1,.22,2],[6221,35,19,13,3.5,.29,3],[6271,48,25,19,4.6,-.23,1],
  [6321,51,24,17,3.7,-.63,4],[6374,67,31,19,5.2,.28,5],[6435,35,20,14,3.7,.55,4],
  [6470,-49,23,16,4.5,-.49,0],[6521,-35,19,13,3.6,.15,3],[6564,-58,33,24,6.5,.20,1],
  [6602,-39,22,13,4.5,-.27,2],[6635,-60,30,22,6.1,.41,5],[6664,-36,20,12,3.6,-.33,4],
  [6693,-44,24,17,4.6,.60,3],[6728,-47,32,21,5.6,-.15,0],[6762,-43,23,17,3.9,.39,1],
  [7612,-86,44,24,7.2,-.76,1],[7630,-88,30,15,4.1,-.38,3],
  // Ice-plucked bed exposed above the terraces at the last curve.
  [8274,92,28,17,5.4,.27,0],[8290,81,34,22,6.1,.45,3],[8309,84,44,27,8.9,.32,1],
  [8322,89,36,24,6.7,-.14,2],[8336,72,29,21,5.2,.47,4],[8354,83,39,22,7.2,.11,0],
  [8381,-101,31,19,4.9,-.27,2],[8407,-103,26,20,4.9,-.51,5],[8430,-125,38,22,6.8,.26,3],
  [8452,-143,42,25,7.7,.33,1],
  [8310,68,31,17,4.4,.51,5],[8342,68,24,15,3.6,-.19,3],
  [8458,-96,40,22,5.8,.17,3],[8470,-99,37,19,4.1,-.24,2],

];

export function decodeAlpineStrata(raw){
  const view=new DataView(raw),end=view.byteLength;
  if(end<6||view.getUint32(0)!==0x41534331)throw Error('Invalid Alpine strata header');
  const count=view.getUint16(4,true);
  if(count!==6)throw Error('Invalid Alpine strata family');
  let cursor=6;
  const patches=[];
  for(let form=0;form<count;form++){
    if(cursor+4>end)throw Error('Truncated Alpine strata form');
    const vertices=view.getUint16(cursor,true),size=view.getUint16(cursor+2,true);
    cursor+=4;
    if(!vertices||!size||size%3||cursor+vertices*11+size*2>end)throw Error('Invalid Alpine strata vertices');
    const points=new Float32Array(3*vertices),uv=new Uint16Array(2*vertices),edge=new Uint8Array(vertices);
    for(let i=0;i<vertices;i++,cursor+=11){
      for(let axis=0;axis<3;axis++)points[3*i+axis]=view.getInt16(cursor+2*axis,true)/8192;
      uv[i*2]=view.getUint16(cursor+6,true);uv[i*2+1]=view.getUint16(cursor+8,true);
      edge[i]=view.getUint8(cursor+10);
    }
    const indices=new Uint16Array(size);
    for(let i=0;i<size;i++,cursor+=2){
      indices[i]=view.getUint16(cursor,true);
      if(indices[i]>=vertices)throw Error('Invalid Alpine strata index');
    }
    patches.push({points,indices,uv,edge});
  }
  if(cursor!==end)throw Error('Unexpected trailing Alpine strata data');
  return patches;
}

// Select a real break of slope rather than repeating one setback along
// every bend. Test on both sides of each crest in elevation space. Retain
// the original overhang and texture coordinates of each scanned window.
function cliffLenses(track,surface){
  const banks=track.layout==='grand'?[
    [635,935,1],[912,1338,-1],[1312,1513,1],[2574,3250,1],[3330,3790,1],
    [4484,4870,1],[4894,5396,-1],[5710,6030,-1],[6120,6440,1],[6570,6850,-1],
    [7315,7710,-1],[7970,8330,1],
  ]:[
    [24,314,1],[175,378,-1],[522,735,-1],[693,1070,1],[890,1244,-1],
    [1060,1550,1],[1257,1574,-1],[1640,2048,1],[1940,2265,-1],[2125,2295,1],
  ];
  const sites=[];
  for(const [start,end,side] of banks){
    const r=seeded95(start*163+end);
    for(let s=start+r()*16;s<end;s+=16+37*r()){
      const p=track.sample(s),ca=Math.cos(p.yaw),sa=Math.sin(p.yaw);
      let best=.39,offset=0,incline=0;
      for(let d=22+6*r();d<64;d+=6.8){
        const x=p.x+side*ca*d,z=p.z-side*sa*d;
        const steep=(surface(x+side*ca*3,z-side*sa*3)-surface(x-side*ca*3,z+side*sa*3))/6;
        const rank=Math.min(1.28,steep)-.16*Math.abs(1.18-steep)+.18*r()-.003*d;
        if(rank>best){offset=d*side;best=rank;incline=steep;}
      }
      if(!offset)continue;
      const span=15+14*r(),depth=span*(.35+.17*r())/Math.hypot(1,incline);
      const exposed=span*(.131+.082*r())*Math.min(1.35,.61+.39*incline);
      const roll=(r()-.5)*.74+side*.24;
      const which=Math.floor(r()*6);
      // The road tangent is not the strike of a rock bed. A narrow scan
      // draped lengthwise over a steep fold can turn into a long vertical
      // ribbon. Test the actual long axis and both ends against the same
      // surface used by the mesh. Keep the measured bed where a scan will
      // not fit. Rejecting a candidate must not reshuffle downstream LODs.
      const x=p.x+ca*offset,z=p.z-sa*offset,heading=p.yaw+Math.PI/2+roll;
      const sample=t=>surface(x+Math.cos(heading)*t,z-Math.sin(heading)*t);
      const half=span*.46,mid=sample(0),slope=(sample(2)-sample(-2))*.25;
      const residual=Math.max(Math.abs(sample(half)-mid-half*slope),
        Math.abs(sample(-half)-mid+half*slope));
      // A local exposure can also wrap around a break when its two
      // endpoints clear the fold. Check both diagonals on the bank in
      // world metres, including the width of the narrow scan window.
      let distorted=Math.abs(slope)>1||residual>span*.32;
      for(const [u,v] of [[.5,.5],[.5,-.5],[0,.86]]){
        const along=u*half,across=v*depth*.5;
        const dx=Math.cos(heading)*along+Math.sin(heading)*across;
        const dz=-Math.sin(heading)*along+Math.cos(heading)*across;
        const reach=Math.hypot(dx,dz);
        const left=surface(x-dx,z-dz)-mid,right=surface(x+dx,z+dz)-mid;
        if(Math.max(Math.abs(left),Math.abs(right))>1.21*reach||
           Math.abs(left+right)>1.22*reach)distorted=true;
      }
      sites.push([s,offset,span,depth,exposed,roll,which,distorted]);
    }
  }
  return sites;
}

export function buildAlpineStrata(T,patches,track,ground,datum,landmarks,low,{reduceDistant=false}={}){
  const occupied=Object.values(landmarks);
  const sites=track.layout==='grand'?ledges.concat(cliffLenses(track,ground)):cliffLenses(track,ground);
  return sites.flatMap(([s,offset,length,depth,height,dip,which,overstretched],index)=>{
    if(overstretched||(low&&index%5===1)||(reduceDistant&&s>=4435&&s<5650))return [];
    const span=Math.hypot(length,depth)*.52;
    const road=track.sample(s),x=road.x+Math.cos(road.yaw)*offset,z=road.z-Math.sin(road.yaw)*offset;
    if(datum.near(x,z).d<track.width+4+span||occupied.some(q=>Math.hypot(x-q.x,z-q.z)<(q.radius||5)+span+4))return [];
    const angle=road.yaw+Math.PI/2+dip,c=Math.cos(angle),a=Math.sin(angle);
    const {points,indices,uv,edge}=patches[which],world=new Float32Array(points.length);
    const lip=track.layout!=='grand'||index>=ledges.length;
    const taper=new Uint8Array(edge.length);
    const phase=(s*1.513)%6.283;
    for(let i=0;i<edge.length;i++){
      const u=points[i*3]*length*.5,v=points[i*3+2]*depth*.5;
      const px=x+c*u+a*v,pz=z-a*u+c*v;
      // The source was cut from a circular scan window. Its border must
      // recede into the hillside *before* that oval silhouette is visible.
      // Erosion exposes a dipping seam, broken where two gullies cross it.
      const across=points[i*3],down=points[i*3+2],bed=points[i*3+1];
      const shift=.25*Math.sin(phase+4*across)+.12*Math.sin(phase+across*7.1);
      const fissure=Math.abs(down+shift-.18*across-.21*bed);
      const hollow=Math.max(0,1-Math.abs(across-.43*down-.4*Math.cos(phase))/.31);
      const erosion=Math.min(1,Math.max(0,1.41-fissure*1.62-.74*hollow));
      taper[i]=Math.round(edge[i]*(lip?erosion:.49+.51*erosion));
      const reveal=taper[i]/255;
      world[i*3]=px;
      world[i*3+1]=ground(px,pz)+height*(.43+.58*bed)*reveal-.27*(1-reveal);
      world[i*3+2]=pz;
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(world,3));
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2,true));
    geometry.setAttribute('limestoneEdge',new T.BufferAttribute(taper,1,true));
    geometry.setIndex(new T.BufferAttribute(indices,1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return [{geometry,s,x,z,index,which,lens:lip}];
  });
}

export async function installAlpineStrata(T,parent,{track,surface,datum,landmarks,low,schist,groundY}){
  const highSource=new URL('./limestone-high.bin.gz',import.meta.url);
  const lowSource=new URL('./limestone-low.bin.gz',import.meta.url);
  const load=url=>fetch(url,{signal:AbortSignal.timeout(13000)}).then(async response=>{
    if(!response.ok||!response.body)throw Error('Alpine cut scan HTTP '+response.status);
    return decodeAlpineStrata(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  });
  const surfaceMaps=loadOutcrops(T,{low,root:new URL('../alpine-outcrops/',import.meta.url),catalog:outcropCatalog});
  const [patches,[scan],distant]=await Promise.all([load(low?lowSource:highSource),surfaceMaps,low?null:load(lowSource).catch(()=>null)]);
  const source=scan.material;
  const material=source.clone();
  material.name='Refuge moraine / scanned calcschist and limestone';
  material.aoMapIntensity=.53;material.envMapIntensity=.39;
  material.normalScale.set(.67,.67);
  material.customProgramCacheKey=()=>`alpine-strata:${low?'low':'high'}:${!!schist?.map}`;
  material.onBeforeCompile=shader=>{
    if(schist?.map)shader.uniforms.scanBed={value:schist.map};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float limestoneEdge; varying float cutEdge; varying vec3 strataPosition,strataAxis;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      cutEdge=limestoneEdge;strataPosition=position;strataAxis=normal;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      ${schist?.map?alpineBedProjection+'uniform sampler2D scanBed;':''}
      varying float cutEdge; varying vec3 strataPosition,strataAxis;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      float scanValue=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      float pale=smoothstep(.04,.34,scanValue);
      bool returnFace=strataPosition.z< -632.&&strataPosition.z> -785.&&strataPosition.x> -136.&&strataPosition.x<254.;
      if(returnFace)pale*=.71;
      vec3 schist=mix(vec3(.104,.116,.116),vec3(.347,.306,.246),pale);
      vec3 fines=mix(vec3(.153,.147,.124),vec3(.282,.241,.177),pale);
      diffuseColor.rgb=mix(fines,schist,smoothstep(.06,.73,cutEdge))
        *mix(vec3(1.),clamp(diffuseColor.rgb/max(scanValue,.042),.7,1.29),.34);
      ${schist?.map?`
      vec3 triaxis=pow(abs(normalize(strataAxis)),vec3(4.));
      triaxis/=max(.001,dot(triaxis,vec3(1.)));
      vec2 faceX,faceY,faceZ;
      vec3 sedimentFold=alpineBed(strataPosition,faceX,faceY,faceZ);
      vec3 rockColor=texture2D(scanBed,faceX).rgb*triaxis.x+
         texture2D(scanBed,faceY).rgb*triaxis.y+texture2D(scanBed,faceZ).rgb*triaxis.z;
      float variation=clamp(dot(rockColor,vec3(.2126,.7152,.0722))/.164,.34,1.94);
      vec3 stone=mix(vec3(.116,.123,.128),vec3(.241,.20,.155),.5*sedimentFold.x+.5*sedimentFold.z);
      diffuseColor.rgb=mix(stone,diffuseColor.rgb,smoothstep(.25,1.,cutEdge)*.52)*(.22+.78*variation);
      `:''}`);
  };
  const group=new T.Group();group.name='Upper traverse / exposed scan lenses and weathered cut';
  if(groundY&&track.branchById?.has('alpine-kept-road'))groundY.passScans={patches,material};
  const pieces=buildAlpineStrata(T,patches,track,surface,datum,landmarks,low);
  const compact=new Map();
  if(distant)for(const item of buildAlpineStrata(T,distant,track,surface,datum,landmarks,false,{reduceDistant:true})){
    compact.set(item.index,item.geometry);
  }
  for(const site of pieces){
    const mesh=new T.Mesh(site.geometry,material);
    mesh.name='Refuge / buried limestone scan';
    mesh.userData.alpineStrata={station:site.s,form:site.which};
    mesh.receiveShadow=true;
    mesh.visible=false;
    group.add(mesh);
  }
  parent.add(group);
  let x=Infinity,z=Infinity;
  return {group,update(camera){
    const p=camera.position;
    if(Math.hypot(p.x-x,p.z-z)<6)return;
    x=p.x;z=p.z;
    for(let i=0;i<pieces.length;i++){
      const site=pieces[i],mesh=group.children[i];
      const distance=Math.hypot(x-site.x,z-site.z);
      mesh.visible=distance<(low?133:244);
      mesh.castShadow=!low&&distance<79;
      if(mesh.visible){
        const reduced=compact.get(site.index);
        if(reduced)mesh.geometry=distance>105?reduced:site.geometry;
      }
    }
  }};
}
