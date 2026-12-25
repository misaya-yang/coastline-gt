const dialStart=-.19*Math.PI;
const dialSweep=1.38*Math.PI;

function dial(T,kit,{x,y,z,r,vintage=false}) {
 const depth=vintage?.0027:.0032;
 const large=r>.025,segments=large?40:24,divisions=large?30:15;
 kit.solid('dial',new T.CircleGeometry(r,segments),x,y,z+.002);
 kit.solid(vintage?'rail':'bright',new T.TorusGeometry(r,depth,6,segments),x,y,z);
 kit.solid('eyelet',new T.TorusGeometry(r*.91,.0013,5,segments),x,y,z-.001);
 for(let i=0;i<=divisions;i++){
  const a=dialStart+dialSweep*i/divisions,major=i%5===0;
  const c=Math.cos(a),s=Math.sin(a),width=major?.00083:.00048;
  const inner=r*(major?.715:.782),outer=r*.849,points=[];
  for(const d of [inner,outer])for(const side of [-1,1]){
   points.push(x+c*d+s*width*side,y+s*d-c*width*side,z-.002);
  }
  kit.append(major||vintage?'marks':'badge',points,[0,1,2,1,3,2]);
 }
 kit.solid(vintage?'eyelet':'bright',new T.SphereGeometry(1,16,8).scale(.004,.004,.002),x,y,z-.004);
}

const digits=['abcfed','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abfgcd'];
const strokes={a:[[0,1],[1,1]],b:[[1,1],[1,.5]],c:[[1,.5],[1,0]],d:[[0,0],[1,0]],
 e:[[0,.5],[0,0]],f:[[0,1],[0,.5]],g:[[0,.5],[1,.5]]};

function markings(kit,{x,y,z,r},divisions,step){
 const height=r*.087,width=height*.53,gap=width*.38,weight=height*.105;
 for(let i=0;i<=divisions;i++){
  const angle=dialStart+dialSweep*i/divisions,label=String(i*step);
  const radius=r*.594,baseline=y+Math.sin(angle)*radius-height*.50;
  for(let j=0;j<label.length;j++){
   // The driver looks towards +Z. Display glyph order is viewed from −Z.
   const x0=x+Math.cos(angle)*radius+(label.length*.5-j)*(width+gap);
   for(const line of digits[Number(label[j])]){
    const [[a,b],[c,d]]=strokes[line];
    const ax=x0-a*width,ay=baseline+b*height,bx=x0-c*width,by=baseline+d*height;
    const dx=ay===by?0:weight,dy=ax===bx?0:weight;
    kit.append('marks',[ax-dx,ay-dy,z-.003,ax+dx,ay+dy,z-.003,bx-dx,by-dy,z-.003,
     bx+dx,by+dy,z-.003],[0,1,2,1,3,2]);
   }
  }
 }
}

function needle(T,{x,y,z,r},kind,range) {
 const vx=Math.cos(dialStart)*r*.69,vy=Math.sin(dialStart)*r*.69;
 const bx=-Math.sin(dialStart)*.00135,by=Math.cos(dialStart)*.00135;
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-bx,-by,0,bx,by,0,vx,vy,0],3));
 geometry.setIndex([0,1,2]);geometry.computeVertexNormals();
 return {geometry,x,y,z:z-.005,range,sweep:dialSweep,name:`driver-${kind}-needle`};
}

function vintageInstruments(T,kit) {
 const gauges=[[.275,.783,.037],[.380,.783,.038],[.435,.734,.015],[.224,.734,.015],
  [-.101,.690,.019],[-.012,.690,.019],[.065,.690,.019]].map(([x,y,r])=>({x,y,z:x<.15?.642:.679,r,vintage:true}));
 for(const gauge of gauges)dial(T,kit,gauge);
 // The visible gate has six cut channels and a matte base below the plate.
 kit.solid('eyelet',new T.BoxGeometry(.065,.004,.087),.035,.385,.441);
 for(const [i,off] of [-.031,-.014,.014,.031].entries()){
  const rib=i===0||i===3;
  kit.solid('bright',new T.BoxGeometry(rib?.006:.004,.0024,.086),.035+off,.389,.441);
 }
 for(const off of [-.041,.0,.041]){
  kit.solid('bright',new T.BoxGeometry(.068,.0024,off===0?.005:.004),.035,.389,.441+off);
 }
 const [tach,speed,...aux]=gauges;
 markings(kit,tach,5,2);markings(kit,speed,6,60);
 return [needle(T,tach,'tachometer',10000),needle(T,speed,'speedometer',360),
  ...aux.map((g,i)=>needle(T,g,'auxiliary-'+i,1))];
}

function wrappedSurface(T,kit,tag,rows,profile,resolution){
 const lanes=[-1,-.91,-.69,-.36,0,.36,.69,.91,1];
 const curves=lanes.map(u=>new T.CatmullRomCurve3(rows.map(row=>new T.Vector3(...profile(row,u)))));
 const points=[],indices=[],width=lanes.length;
 for(let row=0;row<=resolution;row++){
  for(const curve of curves)points.push(...curve.getPoint(row/resolution).toArray());
  if(!row)continue;
  for(let col=0;col<width-1;col++){
   const a=(row-1)*width+col,b=a+width;
   indices.push(a,a+1,b,a+1,b+1,b);
  }
 }
 kit.append(tag,points,indices);
}

function chironInstruments(T,kit) {
 const speed={x:.395,y:.796,z:.756,r:.039};
 dial(T,kit,speed);
 markings(kit,speed,5,100);
 for(const side of [-1,1]){
  const x=.395+side*.075;
  kit.solid('dial',new T.BoxGeometry(.054,.043,.004),x,.792,.770,0,-side*.18);
  for(let column=0;column<4;column++){
   const w=.011,yy=.782+column*.006;
   kit.solid(column===3?'marks':'badge',new T.BoxGeometry(w*(2.4-column*.39),.0013,.001),x,yy,.766);
  }
 }
 // The arch sits over the screen surrounds. Raised outer edges turn down
 // into the existing dash, so the instrument cover reads as a padded part.
 const hood=[[.233,.772,.765,.059],[.258,.800,.747,.068],[.300,.832,.722,.082],
  [.347,.855,.701,.095],[.395,.860,.694,.110],[.443,.849,.704,.097],
  [.482,.828,.727,.081],[.518,.805,.749,.067],[.545,.774,.769,.060]];
 wrappedSurface(T,kit,'visor',hood,([x,y,z,span],u)=>{
  const v=(u+1)*.5;
  return [x,y+.011*Math.sin(v*Math.PI)-.008*v*v,z+span*v];
 },28);
 const brow=hood.map(([x,y,z])=>[x,y-.004,z+.003]);
 kit.cord('visor',brow,.0052);

 // Fill the cutout at the top of the tunnel with the upholstered control
 // panel. Its perimeter lies on the measured rails of the donor console.
 const console=[[.538,.574,.015],[.567,.592,.043],[.605,.620,.050],[.644,.648,.050],
  [.693,.682,.049],[.742,.717,.047],[.787,.750,.046],[.816,.773,.043],
  [.850,.795,.040],[.890,.815,.037],[.921,.829,.030],[.949,.841,.010]];
 function controlSkin([z,y,width],u){
  const rise=.021*Math.min(1,(z-.538)*22,(.949-z)*25);
  return [u*width,y+rise*(1-u*u)-.011*Math.abs(u)**6,z];
 }
 wrappedSurface(T,kit,'fascia',console,controlSkin,36);
 for(const side of [-1,1]){
  kit.cord('seam',console.map(row=>{const [x,y,z]=controlSkin(row,side*.79);return [x,y+.0018,z];}),.0017);
 }

 // The back-lit blade is seated in a sectioned leather bridge between the
 // seats. Its tail runs around the rear bulkhead and forward under the roof.
 const spine=[[0,.538,.206],[0,.573,.177],[0,.617,.048],[0,.666,-.027],[0,.726,-.064],
  [0,.817,-.086],[0,.904,-.080],[0,.995,-.055],[0,1.043,-.008],[0,1.087,.066],
  [0,1.123,.177],[0,1.149,.287],[0,1.141,.385],[0,1.089,.526]];
 const path=new T.CatmullRomCurve3(spine.map(v=>new T.Vector3(...v)),false,'centripetal');
 const spineBody=[],blade=[],index=[],n=42;
 for(let i=0;i<=n;i++){
  const u=i/n,p=path.getPoint(u),t=path.getTangent(u),ny=-t.z,nz=t.y;
  const blend=Math.min(1,u*14),width=(.017+.027*(1-u)**2)*(.70+.30*blend);
  const top=-.019+.035*blend;
  for(const [x,d] of [[-width,top-.026],[-width*.87,top],[width*.87,top],[width,top-.026]]){
   spineBody.push(x,p.y+ny*d,p.z+nz*d);
  }
  const edge=.0017+.0035*blend,depth=top+.0015;
  for(const x of [-edge,edge])blade.push(x,p.y+ny*depth,p.z+nz*depth);
  if(i===0)continue;
  for(let j=0;j<3;j++){
   const a=(i-1)*4+j,b=a+4;index.push(a,b,a+1,b,b+1,a+1);
  }
 }
 kit.append('console',spineBody,index);
 const strips=[];
 for(let i=0;i<n;i++){const a=2*i;strips.push(a,a+1,a+2,a+1,a+3,a+2);}
 kit.append('badge',blade,strips);
 for(const [y,z] of [[.646,.605],[.689,.666],[.733,.727],[.777,.788]]){
  const tilt=-.61;
  kit.solid('dial',new T.CylinderGeometry(.0145,.0155,.012,24),0,y+.004,z-.005,tilt);
  kit.solid('bright',new T.TorusGeometry(.0135,.0014,6,24),0,y+.008,z-.008,tilt-Math.PI/2);
  kit.solid('marks',new T.BoxGeometry(.0013,.0027,.0008),0,y+.014,z-.012,tilt-Math.PI/2);
 }
 return [needle(T,speed,'speedometer',500)];
}

export function buildCabinInstruments(T,kit,model) {
 return model==='f40'?vintageInstruments(T,kit):chironInstruments(T,kit);
}
