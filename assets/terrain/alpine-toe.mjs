// Alpine long-line fluvial deposits, scree and stone-lined drainage.
const zones=[
  {from:5090,to:5335,side:1,ditch:4.42,drains:[[5136,5182],[5204,5248],[5270,5320]],
   lobes:[[5164,24,27,27,1.35],[5208,38,31,46,2.22],[5250,25,28,34,1.55],[5300,37,29,53,1.94]],rock:[.52,.50,.443]},
  {from:5105,to:5310,side:-1,ditch:4.22,drains:[[5121,5192],[5216,5260]],
   lobes:[[5185,31,30,49,2.51],[5220,42,32,57,3.18],[5290,24,28,33,1.26]],rock:[.64,.615,.549]},
  {from:7854,to:8038,side:1,ditch:4.56,drains:[[7868,7913],[7926,7980],[8011,8038]],
   lobes:[[7919,20,27,24,.82],[7962,34,32,35,1.30],[7997,20,19,21,.65]],rock:[.53,.48,.394],pasture:true},
  {from:7879,to:8050,side:-1,ditch:4.41,drains:[[7894,7950],[7985,8018]],
   lobes:[[7912,30,27,34,.97],[7962,21,27,22,.72],[8021,31,31,27,1.09]],rock:[.55,.51,.427],pasture:true},
  {from:3490,to:3650,side:1,ditch:4.39,drains:[[3522,3575],[3591,3623]],
   lobes:[[3549,24,24,29,1.48],[3590,32,36,44,2.48],[3627,23,36,41,2.07]],rock:[.50,.49,.41],pasture:true},
  {from:4510,to:4720,side:1,ditch:4.29,drains:[[4540,4603],[4610,4636],[4665,4706]],
   lobes:[[4615,42,28,44,2.03],[4655,30,34,58,2.52],[4692,46,39,55,2.82]],rock:[.61,.595,.535]},
  {from:6290,to:6460,side:1,ditch:4.34,drains:[[6334,6407],[6421,6451]],
   lobes:[[6362,32,37,39,1.30],[6407,52,32,57,2.00],[6448,33,37,55,1.93]],rock:[.60,.576,.515],small:true},
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wave=(s,d)=>.58*Math.sin(.73*s+.39*d)+.29*Math.sin(1.57*s-.83*d)+.13*Math.cos(2.36*s+1.27*d);

function ascendingStrip(T,group,name,material,rows,side,range){
  const positions=[],colors=[],uv=[],indices=[],width=rows[0].length;
  const feathered=material.transparent;
  for(const row of rows){
    for(const {p,color,opacity} of row){
      positions.push(...p);
      colors.push(...color);
      if(feathered)colors.push(opacity);
      const grain=wave(p[0]*.087,p[2]*.12);
      uv.push(p[0]*.37+p[2]*.12+grain*.13,p[2]*.42-p[0]*.15-grain*.07);
    }
  }
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<width-1;j++){
    if(!(rows[i][j].valid&&rows[i][j+1].valid&&rows[i+1][j].valid&&rows[i+1][j+1].valid))continue;
    const a=i*width+j,b=a+width;
    if(side>0)indices.push(a,b,a+1,a+1,b,b+1);
    else indices.push(a,a+1,b,a+1,b+1,b);
  }
  if(!indices.length)return null;
  const meshGeom=new T.BufferGeometry();
  meshGeom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  meshGeom.setAttribute('color',new T.Float32BufferAttribute(colors,feathered?4:3));
  meshGeom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  meshGeom.setIndex(indices);
  meshGeom.computeVertexNormals();
  meshGeom.computeBoundingSphere();
  const mesh=new T.Mesh(meshGeom,material);
  mesh.name=name;
  mesh.receiveShadow=true;
  group.add(mesh);
  return {mesh,range};
}

export function installAlpineRoadFoot(T,parent,{track,ground,datum,low,random,rock,meadow}){
  const group=new T.Group();
  group.name='Alpine / road-cut rockfall and graded meltwater shoulders';
  parent.add(group);
  const material=new T.MeshStandardMaterial({roughness:.96,vertexColors:true,envMapIntensity:.42,side:T.DoubleSide});
  const fanMaterial=material.clone();
  fanMaterial.transparent=true;
  fanMaterial.depthWrite=false;
  fanMaterial.forceSinglePass=true;
  const updates=[];
  const W=track.width;
  const vertex=(s,d,rise,color)=>{
    const p=track.sample(s),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
    return {p:[x,ground(x,z)+rise,z],color,valid:datum.near(x,z).d>W+3.48};
  };
  const add=spec=>{if(spec)updates.push(spec);};
  for(const zone of zones){
    const {from,to,side,ditch,drains,lobes,rock:tone,pasture,small}=zone;
    for(const [begin,end] of drains){
      const rows=[],segments=Math.ceil((end-begin)/(low?2.9:1.35));
      for(let i=0;i<=segments;i++){
        const t=i/segments,s=begin+(end-begin)*t;
        const edges=Math.min(1,(end-begin)*Math.min(t,1-t)/5);
        const shift=.21*Math.sin(s*.094)+.11*Math.cos(s*.33);
        const spread=.93+.20*Math.sin(s*.23)+.14*Math.cos(s*.431);
        const profile=[[-.74,-.09,.61],[-.47,.065,.89],[-.29,.171,1.02],[-.14,.082,.61],
          [.13,.034,.57],[.36,.11,.98],[.60,.137,1.03],[.84,-.093,.65]];
        rows.push(profile.map(([x,rise,tint])=>{
          const d=W+ditch+shift+x*spread;
          const grain=wave(s,d),height=rise*edges-.15*(1-edges)+.032*grain;
          const color=tone.map(c=>c*tint*(.92+.13*grain));
          return vertex(s,side*d,height,color);
        }));
      }
      add(ascendingStrip(T,group,'Meltwater shoulder / angular stone lining',material,rows,side,low?85:162));
      for(let j=0;j<(low?9:26);j++){
        const s=begin+4+(end-begin-8)*random();
        const d=W+ditch+.21*Math.sin(s*.094)+.34*(j%2?1:-1)+.30*(random()-.5);
        const {p:[x,,z]}=vertex(s,side*d,0,tone);
        rock(x,z,.065+.23*random()**2.2,j,.58*random()+track.sample(s).yaw,true,true);
      }
    }
    for(const [s0,span,head,depth,relief] of lobes){
      const rows=[],segments=low?9:16,across=low?7:11;
      const approach=W+7.1;
      for(let i=0;i<=segments;i++){
        const t=i/segments,fan=Math.sin(Math.PI*t)**1.33;
        const along=s0+(2*t-1)*span*.56;
        const curl=1.90*Math.sin(t*7.2+s0*.37)+2.0*(t-.5);
        const row=[];
        for(let j=0;j<=across;j++){
          const v=j/across,coarse=wave(along,depth*v);
          const d=approach+depth*v*.58+curl+.74*Math.sin(along*.24+v*13);
          const split=t-.48-.10*Math.cos(v*9.2);
          const breaks=Math.max(Math.exp(-((split/.105)**2)),.47*Math.exp(-(((t-.71+v*.12)/.061)**2)));
          const face=Math.abs(Math.sin(v*21.2+along*.21))**.57;
          const shape=Math.sin(Math.PI*v)**1.02*(.54+.46*face);
          const high=relief*fan*shape*(1-.89*breaks)-.34+.36*coarse*fan*shape;
          const grains=.91+.24*coarse+.13*Math.sin(v*13+along*.16);
          const p=vertex(along+head*.29*v,side*d,high,tone.map(c=>c*grains));
          p.opacity=clamp((high+.08)*1.14,.10,.95)*(1-.69*breaks);
          row.push(p);
        }
        rows.push(row);
      }
      add(ascendingStrip(T,group,'Road cut / lobed rockfall toe',fanMaterial,rows,side,low?144:251));

      const specimens=low?11:22;
      for(let k=0;k<specimens;k++){
        const v=.15+.82*random()**1.26,t=random()+random()-1;
        const s=s0+span*t*(.76-.28*v)+head*.23*v;
        const d=W+5.65+depth*v*.69+2.11*Math.sin(t*2.2+s0*.44)+2.6*(random()-.5);
        const vertexOnFan=vertex(s,side*d,0,tone);
        const [x,,z]=vertexOnFan.p;
        const size=.20+random()**1.8*(small?.98+.75*v:pasture?1.15+1.02*v:2.3+1.92*v);
        rock(x,z,size,k,track.sample(s).yaw+.63*(random()-.5),true,false);
      }
    }
    // Each island grows in the fine sediment between the gutter spoil and
    // the scree. The high saddle stays open. Lower banks carry denser sedge.
    for(let i=0;i<(low?9:pasture?27:16);i++){
      const s=from+(to-from)*(.25+.75*random());
      const d=W+5.9+(pasture?17:8)*random()**1.52;
      const island=1.2+(pasture?3.6:2.1)*random();
      for(let j=0;j<(low?4:pasture?9:6);j++){
        const t=6.283*random(),r=Math.sqrt(random())*island;
        const point=vertex(s+Math.cos(t)*r*1.58,side*(d+Math.sin(t)*r),0,tone);
        meadow(point.p[0],point.p[2],.29+(pasture?1.17:.66)*random()**1.62,pasture);
      }
    }
  }
  return {materials:[material,fanMaterial],update(camera){
    for(const {mesh,range} of updates){
      const {center,radius}=mesh.geometry.boundingSphere;
      mesh.visible=Math.hypot(camera.position.x-center.x,camera.position.z-center.z)<range+radius;
    }
  }};
}
