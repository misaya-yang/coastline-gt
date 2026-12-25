import {cabinIslands,cabinMeshKit,cabinSubset} from '../cabin-mesh-kit.mjs';
import {cabinSurface} from '../optical-materials.mjs';
import {prePregCarbon} from '../surface-finish.mjs';
import {buildGtrInstruments,buildSvjInstruments,cutCorners,plate} from './super-controls.mjs';

function parkedParts(mesh,parts){
 return {mesh,match({min,max,triangles}){
  // The trim batches also contain cowl and optical parts. Match only the
  // measured connected wiper pieces, including their small pivot covers.
  return parts.some(([faces,...bounds])=>faces*3===triangles.length&&
   [...min,...max].every((value,i)=>Math.abs(value-bounds[i])<.0024));
 }};
}

// Eye positions and windscreen sections in the sprung chassis coordinate system.
// Heights and front surfaces were measured by rays through the licensed donor glass.
export const specs={
 gtr:{
  eye:[.372,1.124,-.229],fov:59,ratio:12.8,glass:'R35 | green-grey bonded glazing',
  parked:parkedParts('R35 | exterior satin-black trim',[
   [6,-.261,.929,.844,.230,.957,.881],[11,.008,.924,.861,.437,.968,.955],
   [10,-.485,.908,.827,-.085,.943,1.010],
  ]),
  // The driver's pivot is +X, the passenger's is just past centre. Both
  // blades park towards negative X and sweep towards the driver's side.
  pane:{base:.922,rise:.335,length:.738,half:.698,taper:.195,x:.405,inner:.106,outer:.62,
   pair:true,parallel:true,parallelX:-.090,parallelOuter:.50,park:-1.50,sweepEnd:.22,
   z:[.906,.847,.784,.722,.660,.597,.534,.472,.409,.339,.263],
   bow:[0,.006,.018,.038,.068,.118,.203],relief:-.51},
 },
 svj:{
  eye:[.315,.951,.334],fov:58,ratio:12.1,glass:'SVJ / bonded graphite glazing',
  parked:parkedParts('SVJ / satin pre-preg carbon aero',[
   [26,-.200,.765,1.457,.427,.785,1.473],[21,.078,.724,1.570,.224,.752,1.597],
   [100,-.520,.733,1.406,.087,.794,1.596],[154,.100,.751,1.444,.558,.789,1.504],
  ]),
  pane:{base:.774,rise:.300,length:.896,half:.747,taper:.228,x:.119,inner:.150,outer:.605,pair:false,
   z:[1.464,1.382,1.299,1.216,1.133,1.048,.962,.876,.790,.704,.619],
   bow:[0,.005,.012,.028,.048,.078,.123],relief:-.49},
 },
};

function trims(T,model){
 const svj=model==='svj';
 const standard=(name,color,roughness=.62,metalness=.04)=>new T.MeshStandardMaterial({name,color,
  roughness,metalness,side:T.DoubleSide,envMapIntensity:metalness>.3?.51:.43});
 const lit=(name,color,emissiveIntensity)=>new T.MeshStandardMaterial({name,color,emissive:color,
  emissiveIntensity,roughness:.51,side:T.DoubleSide});
 const m={
  leather:standard(svj?'Microfibre retrim':'Stitched Nappa crash pad',svj?0x2f3031:0x3c3434,.80),
  matte:standard('Moulded switch bodies',0x24282c,.72),
  panel:standard('Soft-touch fascia',svj?0x343539:0x454648,.62),
  screen:standard('Display and instrument recess',0x071019,.36),
  satin:standard('Satin aluminium and switch surrounds',0x969894,.45,.71),
  black:standard('Vent louvers',0x171c20,.54),
  carbon:standard('Prepreg carbon tunnel rails',svj?0x30363a:0x36393a,.39,.32),
  seam:standard('Saddle stitching',svj?0x9a3423:0x87454a,.81),
  horn:standard('Matte steering horn pad',0x333438,.71),
  rim:standard('Leather rim and horn skin',svj?0x252729:0x302b2c,.79),
  mark:lit('Instrument graduations',0xd0e1e5,.51),
  needle:lit('Analogue parked needles',0xef441e,.71),
  ice:lit('Cool instrument indicators',0x8bd8ea,.61),
  redTick:lit('Tachometer red line',0xf15031,.72),
  amber:lit('Amber shift LEDs',0xfaae40,.6),
  tft:new T.MeshBasicMaterial({name:'TFT tachometer LEDs',color:0xffffff,side:T.DoubleSide}),
 };
 cabinSurface(m.leather,model+'-dashboard',{nap:svj?.16:.042,scale:153});
 cabinSurface(m.rim,model+'-grip',{nap:svj?.14:.041,scale:169});
 prePregCarbon(m.carbon,model+'-cabin-carbon',{pitch:.0048,satin:.28});
 return m;
}

// A sampled cross section gives the dash its thickness and wrap without
// putting a solid box across the windshield or duplicating the donor seats.
function sweepSurface(T,kit,tag,rows,point,n=24,cut){
 const lane=[-1,-.89,-.67,-.34,0,.34,.67,.89,1];
 const curves=lane.map(u=>new T.CatmullRomCurve3(rows.map(row=>new T.Vector3(...point(row,u)))));
 const positions=[],indices=[];
 for(let i=0;i<=n;i++){
  for(const curve of curves)positions.push(...curve.getPoint(i/n).toArray());
  if(!i)continue;
  for(let j=0;j<lane.length-1;j++){
   const a=(i-1)*lane.length+j,b=a+lane.length;
   if(cut){
    const x=(positions[3*a]+positions[3*b+3])*.5,z=(positions[3*a+2]+positions[3*b+5])*.5;
    if(cut(x,z))continue;
   }
   indices.push(a,a+1,b,b,a+1,b+1);
  }
 }
 kit.append(tag,positions,indices);
}

function vent(T,kit,x,y,z,w,h,svj=false){
 plate(kit,'satin',[x,y,z],cutCorners(w,h,svj?.009:.005),.008,.002);
 plate(kit,'black',[x,y,z-.005],cutCorners(w*.91,h*.82,.004),.008,.002);
 for(let row=-1;row<=1;row++){
  kit.solid('matte',new T.BoxGeometry(w*1.72,.003,.007),x,y+row*h*.42,z-.007,-.12);
 }
 kit.solid('satin',new T.BoxGeometry(.018,.0038,.006),x,y,z-.011);
}

function consoleDisplay(T,kit,[x,y,z],svj){
 const a=svj?.088:.097,b=svj?.047:.055;
 plate(kit,svj?'carbon':'satin',[x,y,z],cutCorners(a,b,svj?.014:.007),.021,.003);
 plate(kit,'screen',[x,y,z-.003],cutCorners(a*.91,b*.87,.006),.008,.002);
 for(const k of [-1,0,1]){
  const at=x+k*a*.46,mm=svj?.42:.53;
  kit.solid('black',new T.TorusGeometry(a*.122,.0011,4,24),at,y+.010,z-.005);
  const turn=(k+2)*mm;
  kit.solid(k===1?'amber':'ice',new T.BoxGeometry(.015,.0012,.001),at,y+.010,z-.006,0,0,turn);
 }
 kit.solid('panel',new T.BoxGeometry(a*1.54,.001,.001),x,y-b*.20,z-.005);
 for(const k of [-1,1]){
  kit.solid('ice',new T.BoxGeometry(a*.46,.001,.001),x+k*a*.36,y-b*.46,z-.005);
 }
}

function nissanDash(T,kit){
 const rows=[
  [.385,.679,.884,.019],[.480,.695,.901,.020],[.548,.699,.921,.016],[.635,.696,.940,.008],
  [.730,.682,.937,.003],[.815,.674,.919,-.010],[.943,.652,.887,-.021],
 ];
 sweepSurface(T,kit,'leather',rows,([z,span,y,shoulder],u)=>[
  span*u,y+.017*(1-u*u)-.061*Math.abs(u)**5+shoulder*Math.sin(u*Math.PI*.92),
  z-.048*u*u
 ],30,(x,z)=>x>.183&&x<.573&&z<.499);
 const brow=[
  [.208,.923,.386,.115],[.236,.966,.375,.132],[.302,.988,.363,.142],
  [.369,.991,.361,.146],[.436,.985,.368,.140],[.495,.961,.381,.129],[.524,.921,.394,.118]
 ];
 sweepSurface(T,kit,'panel',brow,([x,y,z,w],u)=>{
  const d=(u+1)*.5;
  return [x,y+Math.sin(d*Math.PI)*.009-d*.018,z+d*w];
 });
 kit.cord('leather',brow.map(([x,y,z])=>[x,y-.005,z]),.0054);
 for(const sign of [-1,1]){
  const path=Array.from({length:15},(_,i)=>{
   const t=i/14,x=sign*(.155+.535*t);
   return [x,.914-.060*t**3+sign*.010*t,.491-.061*t*t];
  });
  for(let i=0;i<path.length-1;i++){
   const a=path[i],b=path[i+1],d=.61;
   kit.cord('seam',[a,a.map((v,j)=>v+(b[j]-v)*d)],.00082);
  }
 }
 consoleDisplay(T,kit,[-.006,.912,.300],false);
 vent(T,kit,-.061,.815,.304,.045,.017);
 vent(T,kit,.050,.815,.304,.045,.017);
 vent(T,kit,-.577,.841,.438,.060,.027);
 vent(T,kit,.620,.841,.443,.045,.026);
 plate(kit,'satin',[0,.754,.309],cutCorners(.105,.038,.008),.018,.003);
 plate(kit,'panel',[0,.754,.305],cutCorners(.097,.033,.005),.009,.001);
 for(const s of [-1,1]){
  kit.solid('matte',new T.CylinderGeometry(.019,.020,.014,24),s*.064,.751,.298,Math.PI/2);
  kit.solid('satin',new T.TorusGeometry(.017,.0014,5,24),s*.064,.751,.288);
 }
 for(const x of [-.025,0,.025])kit.solid('black',new T.BoxGeometry(.017,.011,.008),x,.753,.294);
 const tunnel=[
  [-.344,.169,.522],[-.232,.174,.547],[-.101,.175,.557],
  [.040,.151,.580],[.160,.130,.610],[.245,.116,.638],[.293,.113,.714],
 ];
 sweepSurface(T,kit,'carbon',tunnel,([z,w,y],u)=>[u*w,y-.033*u**6,z]);
 const gate=[.016,.619,.182];
 plate(kit,'satin',[gate[0],gate[1],gate[2]],cutCorners(.038,.052,.007),.040,.004);
 kit.solid('black',new T.BoxGeometry(.035,.007,.063),.018,.609,.129);
 kit.solid('satin',new T.CylinderGeometry(.009,.012,.052,14),.020,.630,.130,-.18);
 kit.solid('leather',new T.SphereGeometry(1,20,14).scale(.025,.028,.032),.020,.661,.124,0,0,.09);
 kit.solid('needle',new T.CylinderGeometry(.015,.016,.005,20),-.072,.623,.202);
 kit.solid('satin',new T.CylinderGeometry(.025,.025,.011,24),-.067,.573,-.115);
 kit.solid('black',new T.CylinderGeometry(.021,.021,.010,24),-.067,.582,-.115);
}

function aventadorDash(T,kit){
 const rows=[[.870,.690,.660],[.893,.690,.728],[.960,.704,.781],
  [1.077,.704,.778],[1.195,.668,.746],[1.410,.637,.723]];
 sweepSurface(T,kit,'leather',rows,([z,w,y],u)=>[
  w*u,y+.018*(1-u*u)-.035*u**6,z-.084*u*u
 ],24,(x,z)=>x>.168&&x<.459&&z<.950);
 for(const side of [-1,1]){
  // The outer padded wing meets the donor sill and seals the deep
  // rake underneath the lower corner of the glass.
  const corner=[[.762,.629,.590,.738],[.878,.659,.758,.767],
   [1.005,.670,.800,.784],[1.136,.668,.778,.790],[1.230,.651,.737,.745]];
  sweepSurface(T,kit,'leather',corner,([z,x,y,end],u)=>[
   side*(x+(end-x)*u),y-.049*u**4,z-.043*u*u
  ],17);
 }
 const outline=[[-.158,-.047],[.158,-.047],[.173,-.018],[.161,.063],
  [.116,.079],[-.119,.079],[-.162,.062],[-.174,-.018]];
 plate(kit,'carbon',[.315,.807,.925],outline,.126,.010);
 // The lower crash pad closes the binnacle around the steering column.
 // Recess it behind the screen so the digital readout stays unobstructed.
 plate(kit,'matte',[.315,.680,.944],cutCorners(.177,.129,.035),.044,.008);
 const seam=[[.145,.781,.924],[.161,.862,.926],[.203,.883,.926],
  [.426,.883,.926],[.467,.862,.926],[.487,.781,.924]];
 for(let i=0;i<seam.length-1;i++){
  const a=seam[i],b=seam[i+1],count=Math.ceil(Math.hypot(...a.map((x,j)=>x-b[j]))/.011);
  for(let j=0;j<count;j++){
   const at=t=>a.map((v,k)=>v+(b[k]-v)*t);
   kit.cord('seam',[at(j/count),at((j+.57)/count)],.00088);
  }
 }
 vent(T,kit,.603,.742,.872,.057,.027,true);
 vent(T,kit,-.589,.737,.868,.061,.027,true);
 vent(T,kit,-.007,.804,.700,.094,.024,true);
 consoleDisplay(T,kit,[-.009,.747,.683],true);
 const tunnel=[[.248,.139,.527],[.385,.133,.576],[.484,.131,.616],
  [.573,.119,.646],[.657,.101,.690],[.716,.094,.731],[.809,.116,.747]];
 sweepSurface(T,kit,'carbon',tunnel,([z,w,y],u)=>[u*w,y+.015*(1-u*u)-.028*u**6,z]);
 for(const side of [-1,1]){
  kit.cord('satin',tunnel.map(([z,w,y])=>[side*w*.94,y-.012,z]),.004);
 }
 for(const off of [-.065,-.045,-.025,0,.025,.045,.065]){
  kit.solid('satin',new T.BoxGeometry(.012,.010,.019),off,.671,.584,-.37);
  kit.solid('matte',new T.BoxGeometry(.008,.009,.013),off,.675,.584,-.37);
 }
 kit.solid('needle',new T.BoxGeometry(.047,.014,.061),0,.629,.494,-.27);
 kit.cord('redTick',[
  [-.022,.635,.473],[-.022,.648,.506],[.022,.648,.506],[.022,.635,.473]
 ],.003);
 kit.solid('matte',new T.CylinderGeometry(.020,.022,.020,20),0,.603,.417,-.22);
 // Carbon door rib and release. The original seats and sill geometry remain.
 for(const s of [-1,1]){
  kit.cord('carbon',[[s*.671,.669,.313],[s*.669,.695,.535],[s*.687,.708,.691],[s*.713,.689,.766]],.012);
  kit.cord('seam',[[s*.664,.670,.314],[s*.662,.696,.531],[s*.681,.707,.677]],.0017);
  kit.cord('satin',[[s*.673,.697,.609],[s*.651,.696,.651],[s*.650,.691,.699]],.007);
 }
}

function makeWheel(T,model,skin,root,materials){
 const original=skin.getObjectByName('R35 | steering rim');
 const gtr=model==='gtr',centre=gtr?[.370,.842,.140]:[.315,.684,.801];
 const tilt=gtr?.27:.23,radius=gtr?.177:.163;
 const column=new T.Group(),wheel=new T.Group(),kit=cabinMeshKit(T);
 column.name='driver-steering-column';column.position.set(...centre);column.rotation.x=tilt;
 wheel.name='driver-steering-wheel';wheel.userData.gripRadius=radius;
 if(original&&gtr){
  const geometry=original.geometry.clone(),n=geometry.attributes.normal;
  const normals=new Float32Array(n.count*3);
  for(let i=0;i<n.count;i++)normals.set([n.getX(i),n.getY(i),n.getZ(i)],i*3);
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
  geometry.translate(...centre.map(x=>-x)).rotateX(-tilt);
  const mesh=new T.Mesh(geometry,materials.rim);mesh.name='GT-R / donor leather steering rim';
  mesh.receiveShadow=true;wheel.add(mesh);
  for(const sign of [-1,1]){
   plate(kit,'satin',[sign*.092,-.010,-.028],cutCorners(.038,.025,.007),.017,.003);
   plate(kit,'matte',[sign*.092,-.011,-.031],cutCorners(.033,.020,.008),.006,.002);
   for(const y of [-.023,.0])kit.solid('panel',new T.BoxGeometry(.020,.007,.005),sign*.091,y,-.034);
  }
  plate(kit,'horn',[0,-.005,-.032],cutCorners(.051,.049,.014),.020,.003);
  plate(kit,'satin',[0,.002,-.035],cutCorners(.019,.013,.004),.006,.001);
  kit.solid('redTick',new T.BoxGeometry(.029,.003,.002),0,-.003,-.037);
 }else{
  const rim=[[-.076,-.137],[-.115,-.112],[-.151,-.059],[-.163,0],[-.152,.061],
   [-.113,.110],[-.058,.147],[0,.159],[.058,.147],[.113,.110],[.152,.061],
   [.163,0],[.151,-.059],[.115,-.112],[.076,-.137],[0,-.143]].map(([x,y])=>[x,y,0]);
  kit.cord('rim',rim,.016,true);
  for(const s of [-1,1]){
   const outline=[[-.050,-.014],[.041,-.020],[.053,-.009],[.052,.024],[-.048,.014]];
   plate(kit,'carbon',[s*.104,.006,.005],outline.map(([x,y])=>[x*s,y]),.016,.004);
   plate(kit,'satin',[s*.100,.012,-.002],cutCorners(.033,.016,.006),.006,.002);
   plate(kit,'black',[s*.099,.013,-.005],cutCorners(.029,.013,.003),.006,.001);
   kit.solid('panel',new T.BoxGeometry(.011,.008,.006),s*.094,.012,-.008);
  }
  plate(kit,'carbon',[0,-.087,.002],[[-.032,.033],[.032,.033],[.021,-.061],[-.021,-.061]],.016,.004);
  const cover=[[-.062,-.008],[-.052,-.044],[0,-.060],[.052,-.044],[.062,-.008],[.053,.032],[-.053,.032]];
  plate(kit,'horn',[0,0,-.016],cover,.046,.007);
  const crest=[[-.016,.009],[.016,.009],[.014,-.004],[0,-.018],[-.014,-.004]];
  plate(kit,'satin',[0,0,-.019],crest,.004,.001);
  plate(kit,'black',[0,0,-.021],crest.map(([x,y])=>[x*.85,y*.84]),.004,.001);
  kit.cord('amber',[[-.010,.001,-.023],[-.003,.004,-.023],[.002,-.006,-.023],[.011,-.004,-.023]],.0012);
  for(const s of [-1,1]){
   const paddle=[[-.015,-.035],[.011,-.042],[.029,.066],[.016,.089],[-.009,.080]];
   plate(kit,'satin',[s*.137,.012,.031],paddle.map(([x,y])=>[s*x,y]),.009,.002);
  }
 }
 for(const mesh of kit.build(materials,model+' steering'))wheel.add(mesh);
 for(const [side,sign] of [['left',1],['right',-1]]){
  const grip=new T.Group();grip.name='steering-grip-'+side;grip.position.x=radius*sign;
  wheel.add(grip);
 }
 column.add(wheel);root.add(column);
 return original;
}

const svjTrim={
 'svj / Nappa bolsters and dash':({min:[x,y,z],max:[u,v,w]})=>
  (x>.10&&z>.69&&w<.86&&v>.82)||(x<-.70&&u>.70&&z>.69&&w>1.20),
 'svj / Console and intake covers':({min:[x,y,z],max:[u,v,w]})=>(x>.13&&z>.71&&w<1.08)||(x>-.15&&u<.15&&z>.24&&w<.96),
 'svj / Turned brightwork':({min:[x,y,z],max:[u,v,w]})=>z>.34&&w<.89,
 'svj / Cabin shadow floor':({min:[x,y,z],max:[u,v,w]})=>x>.14&&z>.77&&w<1,
};

function donorParts(T,skin,rules){
 const subsets=[];
 for(const [name,keep] of Object.entries(rules)){
  const mesh=skin.getObjectByName(name);
  if(!mesh)continue;
  const original=mesh.geometry,p=original.attributes.position,indices=[];
  for(const island of cabinIslands(original).islands){
   const faces=island.triangles;
   for(let i=0;i<faces.length;i+=3){
    const a=faces[i],b=faces[i+1],c=faces[i+2];
    if(keep(island,p,a,b,c))indices.push(a,b,c);
   }
  }
  if(indices.length<original.index.count)subsets.push({mesh,original,trimmed:cabinSubset(T,original,indices)});
 }
 return subsets;
}

const gtrParts={
 // The donated show car has an interior roll cage welded into a trim batch.
 // Select its connected component, leaving the street car's pillars and mirrors.
 'R35 | exterior satin-black trim':({min:[x,y,z],max:[u,v,w]})=>
  !(x>-.70&&x<-.66&&y>.23&&y<.27&&z>-1.40&&z<-1.36&&u<.70&&v>1.28&&w<.67),
 'R35 | grain-molded graphite':({min:[x,y,z],max:[u,v,w]})=>
  !(x>.193&&u<.552&&y>.69&&z>.209&&w<.49),
 'R35 | leather / anthracite':({min:[x,y,z],max:[u,v,w]},p,a,b,c)=>{
  const oldScreen=x>-.17&&u<.16&&y>.78&&z>.22&&w<.38;
  const dashIsland=x<-.73&&u>.73&&y<.27&&z<-.60&&w>.96&&w<1.0;
  if(!dashIsland)return !oldScreen;
  const average=(p.getX(a)+p.getX(b)+p.getX(c))/3;
  const forward=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
  const high=(p.getY(a)+p.getY(b)+p.getY(c))/3;
  return !(Math.abs(average)<.653&&forward>.34&&high>.795);
 },
};

export function mount(T,skin,model){
 if(!specs[model])throw new Error('Unsupported supercar cockpit '+model);
 const root=new T.Group(),gtr=model==='gtr',m=trims(T,model),kit=cabinMeshKit(T);
 root.name=model+' | driving cockpit';
 root.visible=false;skin.add(root);
 const oldRim=makeWheel(T,model,skin,root,m);
 const hideObjects=(gtr?[oldRim,skin.getObjectByName('R35 | gauge face'),skin.getObjectByName('R35 | dashboard screen')]:[])
  .filter(Boolean).map(mesh=>({mesh,visible:mesh.visible}));
 const subsets=donorParts(T,skin,gtr?gtrParts:Object.fromEntries(
  Object.entries(svjTrim).map(([name,remove])=>[name,island=>!remove(island)])
 ));
 if(gtr)nissanDash(T,kit);
 else{
  aventadorDash(T,kit);
  const mirror=new T.Group();
  mirror.position.set(0,1.039,.627);mirror.rotation.y=-.15;
  const rim=cabinMeshKit(T);
  plate(rim,'black',[0,-.002,.002],cutCorners(.094,.027,.016),.028,.004);
  mirror.add(...rim.build(m,model+' mirror'));
  const face=new T.Mesh(new T.PlaneGeometry(.164,.046),m.satin);
  face.name='driver-mirror-glass';face.position.z=-.0014;face.rotation.y=Math.PI;
  mirror.add(face);root.add(mirror);
  kit.cord('black',[[0,1.066,.673],[0,1.066,.650],[0,1.049,.636]],.006);
 }
 const update=gtr?buildGtrInstruments(T,kit,root,m):buildSvjInstruments(T,kit,root,m);
 root.add(...kit.build(m,model+' cockpit'));
 update({speed:0,rpm:800,gear:1});
 let shown=false;
 function show(){
  if(shown)return;
  for(const {mesh} of hideObjects)mesh.visible=false;
  for(const {mesh,trimmed} of subsets)mesh.geometry=trimmed;
  root.visible=shown=true;
 }
 function hide(){
  if(!shown)return;
  for(const {mesh,visible} of hideObjects)mesh.visible=visible;
  for(const {mesh,original} of subsets)mesh.geometry=original;
  root.visible=shown=false;
 }
 function dispose(){
  hide();root.removeFromParent();
  root.traverse(o=>o.isMesh&&o.geometry.dispose());
  for(const {trimmed} of subsets)trimmed.dispose();
  for(const material of Object.values(m))material.dispose();
 }
 return {show,hide,dispose,update};
}
