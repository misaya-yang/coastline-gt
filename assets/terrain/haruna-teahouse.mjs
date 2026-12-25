import {canLoadCoastal, coastalTexture} from './coastal-scans.mjs';

// A small roadside soba shop. The deep eaves, sill beams and lattice
// doors are based on mountain inns around Haruna, with an original floor plan.
export function installHarunaTeahouse(T,parent,site,ground,{low=false,day=false}={}){
  const group=new T.Group();
  const cy=Math.cos(site.yaw),sy=Math.sin(site.yaw);
  const base=(x,z)=>ground(site.x+x*cy+z*sy,site.z-x*sy+z*cy)-site.y;
  const deck=Math.max(base(-3.6,-3.65),base(-3.6,3.65),base(3.6,-3.65),base(3.6,3.65),0)+.16;
  group.name='Haruna / timber soba shop and paved entrance';
  group.position.set(site.x,site.y,site.z);
  group.rotation.y=site.yaw;
  const hard=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const timber=hard(0x887c6e,.94),trim=hard(0x68564b,.78);
  const plaster=hard(0xb6a78e,.94),stone=hard(0x696961,.98),metal=hard(0x555d61,.63,.35);
  const ceramic=hard(0x495053,.79,.11),copper=hard(0x817967,.67,.48);
  const window=new T.MeshStandardMaterial({
    color:0xbfae91,roughness:.89,emissive:0xffbd6d,emissiveIntensity:day?0:.37,
  });
  const deepShade=new T.MeshStandardMaterial({color:0x242725,roughness:.9});
  const shape=new T.BoxGeometry(1,1,1),rod=new T.CylinderGeometry(.5,.5,1,low?7:10);
  const bins=new Map(),o=new T.Object3D(),tone=new T.Color();
  function part(mat,x,y,z,w,h,length,rotation=0,geometry=shape,brightness=1){
    o.position.set(x,y+deck,z);o.rotation.set(0,0,rotation);
    o.scale.set(w,h,length);o.updateMatrix();
    if(!bins.has(mat))bins.set(mat,new Map());
    const tile=bins.get(mat);if(!tile.has(geometry))tile.set(geometry,[]);
    tile.get(geometry).push({matrix:o.matrix.clone(),brightness});
  }
  // The shop is raised over the sloping shoulder on rubble and short
  // posts. Upper wall panels sit behind their actual timber frame.
  for(const x of [-2.85,-.95,.95,2.85])for(const z of [-3.4,0,3.4]){
    const y=base(x,z)-deck-.07;
    part(stone,x,(y-.11)*.5,z,.82,-y+.04,.72);
  }
  part(stone,0,-.117,0,7.2,.23,7.64);
  part(timber,-.94,.075,0,6.2,.151,7.3);
  const wall=3.12,halfX=3.12,halfZ=3.57;
  for(const z of [-halfZ,halfZ]){
    part(timber,.04,.92,z,6.15,1.69,.094);
    part(plaster,.02,2.30,z,6.20,1.07,.106);
    for(const x of [-2.92,-1.46,0,1.46,2.92])part(trim,x,1.57,z,.137,3.14,.158);
    part(trim,0,1.72,z,6.32,.102,.147);
  }
  part(timber,halfX,.87,0,.115,1.59,7.02);
  part(plaster,halfX,2.29,0,.11,1.23,7.07);
  part(deepShade,-2.16,1.69,0,.22,2.93,7.02);
  for(let j=0;j<5;j++){
    const z=-2.90+j*1.45;
    part(trim,-halfX,1.65,z,.163,3.22,.126);
    if(j===3)continue;
    // Paper and glass sit a hand's width behind the front lattice,
    // including an open central serving slot.
    const panel=j===2?1.14:1.31;
    part(j===2?deepShade:window,-halfX+.20,1.77,z+.72,.063,1.03,panel,0,shape,.83+.06*j);
    part(timber,-halfX+.055,.50,z+.72,.093,.91,panel);
    for(let k=1;k<8;k++)part(trim,-halfX+.055,1.77,z+.14+k*panel/8,
      .051,.99,.027,0,shape,.85+.039*(k%3));
    for(const y of [1.31,1.65,1.95,2.28])part(trim,-halfX+.047,y,z+.72,.074,.036,panel);
    part(plaster,-halfX+.041,2.64,z+.72,.127,.43,panel);
    part(trim,-halfX-.049,1.24,z+.72,.283,.065,panel+.075);
  }
  part(trim,-halfX,3.08,0,.222,.233,7.46);
  for(const z of [-3.95,-2.01,.01,2.00,3.92]){
    part(trim,-3.94,1.54,z,.142,2.93,.141);
    part(stone,-3.94,.05,z,.246,.18,.24);
    part(trim,-3.58,2.87,z,.819,.116,.118);
  }
  const deckX=-3.77;
  for(let k=0;k<25;k++){
    part(timber,deckX,.101,-3.93+(k+.5)*.31,1.48,.099,.30,0,shape,.79+.19*Math.sin(k*1.09)**2);
  }
  // The entrance stair works along the side of the hill. A fixed ladder
  // pointed straight down the slope would leave its last step in the air.
  const stairX=-3.91,doorEdge=3.94;
  const direction=base(stairX,doorEdge+2.2)>base(stairX,-doorEdge-2.2)?1:-1;
  let steps=1;
  for(;steps<19;steps++){
    const z=direction*(doorEdge+.31*(steps+.5)),y=.151-steps*.158;
    if(y<=base(stairX,z)-deck+.095)break;
  }
  const size=.32*steps;
  for(let j=0;j<=steps;j++){
    const z=direction*(doorEdge+.31*j),top=.151-j*.158;
    const floor=base(stairX,z)-deck-.066;
    const support=Math.max(.13,top-floor);
    part(stone,stairX,top-support*.5,z,1.27,support,.327,0,shape,.73+.21*Math.sin(j*.91)**2);
    part(timber,stairX,top-.043,z,1.35,.086,.342,0,shape,.81+.18*Math.cos(j*.69)**2);
    if(!(j%3))part(trim,stairX-.63,top+.41,z,.08,.86,.088);
  }
  // Use separate straight lengths for the leaning balustrade.
  const stairRail=new T.BoxGeometry(.083,.082,Math.hypot(size,steps*.158))
    .rotateX(Math.atan2(direction*.158,size));
  part(trim,stairX-.63,1.015-steps*.079,direction*(doorEdge+size*.5),
    1,1,1,0,stairRail);
  for(let i=0;i<39;i++){
    const z=(i-19)*.219,x=-4.42;
    const y=Math.max(base(x,z)-deck+.03,-.001);
    part(stone,x,y,z,.18,.10,.213,0,shape,.83+.19*Math.sin(i*.77)**2);
  }
  // Staggered overlapping fired-clay courses, wrapped at the gable ends.
  // Cross sections of each barrel run downhill in metre-sized roof pieces.
  const rise=x=>wall+1.63-.37*x-.038*Math.min(1.21,x)*Math.max(0,x-2.73);
  const roofCross=(colWidth,axis)=>new T.CylinderGeometry(colWidth,colWidth,axis,low?5:7,1,false,
    0,Math.PI);
  const barrel=roofCross(.107,1);
  for(const side of [-1,1]){
    const eave=4.07;
    part(ceramic,side*eave*.5,rise(eave*.5)-.029,0,eave*1.066,.137,8.57,-side*.36);
    for(let run=0;run<36;run++){
      const z=(run-17.5)*.237;
      for(let level=0;level<(low?4:8);level++){
        const n=low?4:8,span=eave/n,u=(level+.5)*span;
        // The same barrel pieces tile the correct direction down each roof face.
        const r=side>0?Math.atan2(1,.37):Math.PI-Math.atan2(1,.37);
        part(ceramic,side*u,rise(u)+.052,z,1,span*1.13,1,r,barrel,
          .70+.24*Math.sin(run*1.8+level*.87)**2);
      }
    }
    for(const z of [-4.21,4.21])
      part(trim,side*2.04,rise(2.04)-.174,z,4.35,.14,.142,-side*.357);
  }
  part(ceramic,0,rise(0)+.132,0,.223,.223,8.63,0,rod.clone().rotateX(Math.PI*.5));
  part(copper,-4.13,3.047,0,.124,.086,8.56,-.028);
  part(copper,-4.10,1.60,-4.1,.089,2.95,.089,.015,rod);
  for(const z of [-2.65,2.61]){
    part(metal,-4.04,2.60,z,.17,.23,.153);
    part(window,-4.075,2.47,z,.187,.241,.166);
    part(trim,-4.08,2.34,z,.211,.067,.194);
  }
  for(const [mat,kinds] of bins)for(const [geometry,parts] of kinds){
    const batch=new T.InstancedMesh(geometry,mat,parts.length);
    batch.name='Haruna soba shop / '+mat.color.getHexString();
    for(const [i,p] of parts.entries()){
      batch.setMatrixAt(i,p.matrix);batch.setColorAt(i,tone.setScalar(p.brightness));
    }
    batch.computeBoundingSphere();batch.receiveShadow=true;group.add(batch);
  }
  if(canLoadCoastal()){
    const canvas=document.createElement('canvas');
    canvas.width=256;canvas.height=96;
    const g=canvas.getContext('2d');
    g.fillStyle='#65584b';g.fillRect(0,0,256,96);
    g.strokeStyle='#baaa83';g.lineWidth=3;g.strokeRect(7,7,242,82);
    g.font='54px serif';g.fillStyle='#dfd4b2';g.textAlign='center';g.textBaseline='middle';
    g.fillText('峠の茶屋',128,52);
    const printed=new T.CanvasTexture(canvas);
    printed.colorSpace=T.SRGBColorSpace;
    const board=new T.Mesh(new T.PlaneGeometry(1.49,.56),
      new T.MeshStandardMaterial({map:printed,emissiveMap:printed,
        emissive:0xffcfaa,emissiveIntensity:day?0:.16,roughness:.93}));
    board.position.set(-3.38,deck+2.66,.46);
    board.rotation.y=-Math.PI*.5;group.add(board);
  }
  group.userData.sobaDeck=deck;
  group.userData.harunaPracticals=[
    ...[-2.18,-.73,3.62].map(z=>({position:[-halfX+.20,deck+1.77,z],
      power:7.8,color:0xffbd6d,normal:[-1,0,0]})),
    ...[-2.65,2.61].map(z=>({position:[-4.075,deck+2.47,z],
      power:11.5,color:0xffc389,normal:[-.56,-.83,0]}))
  ];
  parent.add(group);
  const ready=canLoadCoastal()?Promise.all([
    coastalTexture(T,'pine-bark.webp',true,true),
    coastalTexture(T,'regions/bedrock-albedo.webp',true,true),
    coastalTexture(T,'regions/bedrock-normal.webp',false,true)
  ]).then(([cedar,albedo,normal])=>{
    timber.map=cedar;timber.color.setHex(0xc2b6a3);timber.needsUpdate=true;
    stone.map=albedo;stone.normalMap=normal;stone.normalScale.setScalar(.61);
    stone.color.setHex(0xb2aa9a);stone.needsUpdate=true;
  }).catch(error=>console.warn('Haruna soba shop finishes unavailable',error)):Promise.resolve();
  return {group,ready};
}
