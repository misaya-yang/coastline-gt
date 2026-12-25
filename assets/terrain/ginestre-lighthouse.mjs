// A fictional Genoese coastal light with masonry shaft, gallery and a
// dodecagonal lantern around the Fresnel lens. All geometry is local.
export function buildGinestreLighthouse(T,{x,z,y,bed,low=false,weather='clear',shoreMaterial}) {
 const root=new T.Group();
 root.position.set(x,y,z);
 root.name='Ginestre / Faro delle Vele';
 const standard=(name,color,roughness,metalness=0)=>new T.MeshStandardMaterial({name,color,roughness,metalness});
 const plaster=standard('Limewashed Genovese masonry',0xe4d4b2,.94);
 plaster.vertexColors=true;
 const stone=standard('Weathered Ligurian ashlar',0x887e6f,.96);
 const iron=standard('Graphite-coated cast iron',0x343e3c,.44,.51);
 const copper=standard('Seamed copper hood',0x576661,.55,.61);
 const bronze=standard('Optical assembly / brass',0x88734a,.42,.62);
 const glass=new T.MeshPhysicalMaterial({
  name:'Twelve true planar panes', color:0x81aea5, roughness:.19, metalness:.13,
  transparent:true, opacity:.52, side:T.DoubleSide, depthWrite:false,
  reflectivity:.56, envMapIntensity:.80,
 });
 const round=low?18:32;
 function at(name,geo,mat,Y,shadow=true){
  const mesh=new T.Mesh(geo,mat);
  mesh.receiveShadow=true;
  mesh.castShadow=shadow;
  mesh.name=name;
  mesh.position.y=Y;
  root.add(mesh);
  return mesh;
 }
 function lathe(name,profile,material,n=round){
  return at(name,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n),material,0);
 }
 function cylinder(name,top,base,h,Y,material,n=round,open=false){
  return at(name,new T.CylinderGeometry(top,base,h,n,1,open),material,Y,!material.transparent);
 }
 const angles=Array.from({length:16},(_,i)=>i*Math.PI/8);
 const foundation=Math.min(...angles.map(a=>bed(x+3.72*Math.cos(a),z+3.72*Math.sin(a))))-y-.38;
 const footing=cylinder('Ashlar retaining plinth',3.5,3.85,1.22-foundation,(1.22+foundation)*.5,stone);
 footing.geometry.attributes.uv.array.forEach((v,i,a)=>{a[i]=v*(i%2?2.1:4.8);});
 const tower=lathe('Continuous taper and moulded cornice',[
  [0,.55],[2.74,.55],[2.72,1.30],[2.24,1.38],[2.18,2.15],
  [1.81,7.15],[1.80,7.34],[1.66,9.82],[1.635,11.26],[1.63,11.43],[1.67,11.43],[1.67,11.60],
  [1.78,11.65],[1.84,11.85],[2.23,12.05],[2.28,12.29],[1.51,12.29],[0,12.29],
 ],plaster,low?14:24);
 const {position}=tower.geometry.attributes,tone=[];
 const cream=new T.Color(0xffffff),moist=new T.Color(0xaa9881),red=new T.Color(0x9d5b48),c=new T.Color();
 for(let i=0;i<position.count;i++){
  const Y=position.getY(i),a=Math.atan2(position.getZ(i),position.getX(i));
  const band=T.MathUtils.smoothstep(Y,7.15,7.34)*(1-T.MathUtils.smoothstep(Y,11.26,11.43));
  c.copy(cream).lerp(moist,Math.exp(-Y*.58)*.75).lerp(red,band*.86);
  c.multiplyScalar(.95+.043*Math.sin(a*6.+Y*.21)-.022*Math.cos(a*12.+Y*1.97));
  tone.push(c.r,c.g,c.b);
 }
 tower.geometry.setAttribute('color',new T.Float32BufferAttribute(tone,3));
 cylinder('Lantern steel base ring',1.47,1.59,.33,12.43,iron,12);
 const panes=cylinder('Dodecagonal lantern glazing',1.43,1.43,1.87,13.51,glass,12,true);
 panes.renderOrder=2;
 cylinder('Dodecagonal crown gutter',1.61,1.48,.138,14.51,iron,12);
 lathe('Standing-seam verdigris dome',[
  [1.62,14.57],[1.53,14.68],[1.43,14.97],[1.16,15.32],
  [.81,15.58],[.38,15.73],[.17,15.78],[.13,15.89],[0,15.94],
 ],copper,12);
 cylinder('Vent and copper finial',.041,.092,.47,16.04,copper,10);
 cylinder('Fresnel pedestal',.41,.58,.70,12.89,bronze,16);
 const optic=standard('Fresnel rings in optical glass',0xb7baa3,.29,.31);
 if(weather!=='clear'){
  optic.emissive=new T.Color(0xffda93);
  optic.emissiveIntensity=.42;
 }
 lathe('Apparatus / catadioptric Fresnel lens',[
  [.10,13.12],[.55,13.19],[.61,13.40],[.67,13.57],
  [.66,13.73],[.57,13.90],[.44,13.99],[.075,14.05],
 ],optic,low?12:24);
 function torus(name,r,section,Y,material,taps=32){
  const rim=at(name,new T.TorusGeometry(r,section,low?4:5,taps),material,Y);
  rim.rotation.x=Math.PI/2;
 }
 torus('Gallery upper handrail',2.19,.038,13.30,iron);
 torus('Gallery lower rail',2.17,.027,12.79,iron);
 torus('Lantern moulded transom',1.44,.026,13.82,iron,24);
 torus('Lantern moulded transom',1.44,.025,13.20,iron,24);
 const posts=new T.InstancedMesh(new T.BoxGeometry(1,1,1),iron,low?24:36);
 const fixture=new T.Object3D();
 function post(i,a,rad,h,width,Y){
  fixture.position.set(rad*Math.cos(a),Y,rad*Math.sin(a));
  fixture.rotation.y=-a;
  fixture.scale.set(width,h,width);
  fixture.updateMatrix();
  posts.setMatrixAt(i,fixture.matrix);
 }
 for(let i=0;i<posts.count;i++){
  const mullion=i<12;
  const count=posts.count-12;
  const a=mullion?i*Math.PI/6:(i-12)*Math.PI*2/count;
  post(i,a,mullion?1.443:2.19,mullion?2.07:1.02,mullion?.065:.046,mullion?13.52:12.79);
 }
 posts.name='Lantern mullions and iron gallery balusters';
 posts.castShadow=true;
 posts.computeBoundingSphere();
 root.add(posts);
 const slotGeometry=new T.BoxGeometry(.15,.97,.43);
 const slate=standard('Recessed stair vents',0x363e3c,.94);
 const vents=[[.29,3.45,2.095],[2.15,6.08,1.90],[4.73,8.86,1.73]];
 for(const [a,Y,r] of vents){
  const vent=at('Stair-flight recess',slotGeometry,slate,Y,false);
  vent.position.x=Math.cos(a)*r;
  vent.position.z=Math.sin(a)*r;
  vent.rotation.y=-a;
 }
 shoreMaterial?.then(source=>{
  if(!source?.userData.shoreTile)return;
  stone.map=source.userData.shoreTile;
  stone.color.setScalar(1.19);
  stone.needsUpdate=true;
 }).catch(()=>{});
 return root;
}
