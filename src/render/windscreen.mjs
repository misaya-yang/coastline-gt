// Glass station sections measured in the two cockpit shells. Coupling the film
// to this coordinate system keeps it fixed to the car under head movement.
import {cabinIslands,cabinSubset} from '../../assets/cars/cabin-mesh-kit.mjs';
const profiles={
 f40:{base:.81,rise:.30,length:.781,half:.672,taper:.194,x:-.026,inner:.126,outer:.633,
  z:[1.011,.948,.883,.818,.749,.680,.607,.533,.456,.377,.288],
  bow:[0,.006,.014,.034,.070,.147,.253],relief:.72},
 chiron:{base:.87,rise:.27,length:.827,half:.723,taper:.212,x:.057,inner:.093,outer:.594,pair:true,
  z:[1.262,1.196,1.129,1.057,.975,.893,.803,.712,.604,.483],
  bow:[0,.016,.043,.077,.13,.211,.325],relief:.18}
};
const lo=-1.464,hi=1.166;
const tau=2*Math.PI;
function interp(values,u){
 const i=Math.min(values.length-2,Math.max(0,Math.floor(u)));
 return values[i]+(values[i+1]-values[i])*(u-i);
}
export function panePoint(p,x,y){
 const h=y/p.length,curvature=interp(p.bow,Math.abs(x)/.12)*(1-p.relief*h*h);
 return interp(p.z,h*(p.z.length-1))-curvature;
}

// Angle measured on the raked glass from its lower edge towards the driver.
// Phase and angle have a single authority for the rubber edge and the cleared arc.
function travel(p){return .5-.5*Math.cos(tau*p);}
export function sweep(phase,paired=false){
 return paired?1.547-1.567*travel(phase):lo+(hi-lo)*travel(phase);
}
const vertexShader=`
varying vec2 sheet;
void main(){
 sheet=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragmentShader=`
varying vec2 sheet;
uniform vec4 stroke;
uniform vec2 span;
uniform float flow;
uniform float pivot;
uniform bool dual;
uniform vec2 passenger;
uniform float wiping;
uniform float rain;
vec3 random3(vec2 p){
 vec3 s=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
 s+=dot(s,s.yzx+19.19);
 return fract((s.xxy+s.yzz)*s.zyx);
}
// Deposition is sparse and asynchronous. Small beads stay pinned, the large
// ones creep with gravity, then climb the glass under aerodynamic shear.
vec2 beads(vec2 v,float scale,float age,float density){
 vec2 st=v*scale;
 vec2 cell=floor(st);
 vec3 rand=random3(cell);
 float time=stroke.y*(.32+.57*rand.z)+rand.x;
 float t=fract(time);
 vec3 r=random3(cell+floor(time)*2.35);
 float wet=smoothstep(.0,.12,t)*(1.-smoothstep(.64,1.,t));
 float wall=smoothstep(.05,.16,age-r.y*.51);
 float size=mix(.036,.151,r.z*r.z)*sqrt(wet)*wall;
 vec2 q=fract(st)-.50-(r.xy-.5)*.54;
 q.y-=t*t*(flow*.22-.068)*r.z;
 q.y*=1.-.37*flow*r.z;
 float d=length(q);
 float aa=max(.007,fwidth(d)*.72);
 float a=(1.-smoothstep(size-aa,size+aa,d))*smoothstep(0.,.04,size)*step(rand.z,density);
 float edge=smoothstep(.10,.96,d/max(.01,size));
 float light=dot(q/max(.025,d),vec2(-.51,-.86));
 float lobe=pow(max(0.,light),5.)*edge;
 return vec2(a*(.17+.37*edge),a*lobe);
}
vec2 clearedFilm(vec2 polar,float reach){
 float radius=length(polar);
 float a=atan(polar.x,max(.0001,polar.y));
 float fraction=clamp((a-stroke.z)/stroke.w,0.,1.);
 float cleared=smoothstep(span.x-.004,span.x+.004,radius)*(1.-smoothstep(reach-.003,reach+.006,radius));
 cleared*=smoothstep(.0,.005,fraction)*(1.-smoothstep(.992,1.,fraction));
 float outward=acos(1.-2.*fraction)*.15915494309;
 float age=mix(1.,min(fract(stroke.x-wiping*outward),fract(stroke.x-wiping*(1.-outward))),cleared);
 float fine=radius+.0006*sin(34.*a+radius*80.);
 float seal=smoothstep(.18,.81,sin(37.*a+radius*63.)*.5+.5);
 float trace=cleared*exp(-13.*age);
 float trail=trace*(.012+.014*seal+.019*random3(vec2(floor(fine*466.),1.)).x);
 return vec2(age,trail);
}
void main(){
 vec2 track=clearedFilm(vec2((dual?abs(sheet.x):sheet.x)-pivot,sheet.y),span.y);
 if(passenger.y>0.){
  vec2 second=clearedFilm(vec2(sheet.x-passenger.x,sheet.y),passenger.y);
  if(second.x<track.x)track=second;
 }
 float age=track.x,trail=track.y;
 float catchLight=smoothstep(.05,.20,sheet.y)*.6+.4;
 vec2 water=beads(sheet,44.,age,.48+.15*flow)+beads(sheet+vec2(.021,.027),102.,age,.61);
 float opacity=clamp(catchLight*(water.x+water.y*.31)+trail,.0,.67)*rain;
 if(opacity<.005)discard;
 vec3 colour=mix(vec3(.018,.026,.032),vec3(.76,.84,.88),clamp(3.1*water.y+trail/max(opacity,.01)*.46,.0,1.));
 gl_FragColor=vec4(colour,opacity);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

function film(T,p,uniforms){
 const pos=[],uv=[],idx=[],nx=36,ny=18;
 for(let j=0;j<=ny;j++){
  const v=j/ny;
  for(let i=0;i<=nx;i++){
   const x=(2*i/nx-1)*(p.half-p.taper*v*v),y=p.length*v;
   pos.push(x,p.base+p.rise*v,panePoint(p,x,y)-.006);
   uv.push(x,y);
   if(i&&j){
    const k=j*(nx+1)+i,m=k-nx-1;
    idx.push(m-1,m,k,k,k-1,m-1);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);
 const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
  depthWrite:false,side:T.DoubleSide,transparent:true});
 mat.forceSinglePass=true;
 const mesh=new T.Mesh(g,mat);mesh.name='Rain | windscreen film';mesh.renderOrder=9;
 return mesh;
}

// One dynamic indexed mesh with a flexible moulding, end caps, a tapered
// linkage and a short offset from its spindle. No allocations during a wipe.
// Forward offset and drop from the bottom of the measured windscreen to
// the fixed cowl. The R35 passenger shaft sits on a separate transverse rib.
// In the forward seat the 30–70 mm gap below a moving arm is in plain view.
const spindleSeats={
 '930':[.038,.019],gt3:[.082,.046],f40:[.052,.024],chiron:[.038,.021],
 svj:[.024,.014],amggt:[.038,.024],r8:[.024,.016],gtr:[.038,.019]
};
function linkage(T,p,model){
 const rows=[],index=[];
 function strip(n,from,to,width0,width1,height,lift0,lift1,offset){
  const start=4*rows.length;
  for(let i=0;i<=n;i++){
   const t=i/n;
   rows.push([from+(to-from)*t,width0+(width1-width0)*t,height,
    lift0+(lift1-lift0)*t,offset*Math.sin(t*Math.PI)]);
   if(!i)continue;
   for(let j=0;j<4;j++){
    const a=start+(i-1)*4+j,b=start+(i-1)*4+(j+1)%4;
    index.push(a,b,a+4,b,b+4,a+4);
   }
  }
  const end=start+n*4;
  index.push(start,start+2,start+1,start,start+3,start+2,end,end+1,end+2,end,end+2,end+3);
 }
 strip(22,p.inner,p.outer,.004,.004,.007,.003,.003,0);
 strip(14,p.inner+.01,p.outer-.01,.0075,.005,.009,.010,.010,0);
 strip(10,.008,.38,.009,.005,.009,.028,.017,-.021);
 if(p.pair)strip(12,.007,.362,.006,.0035,.006,.029,.024,.009);
 strip(1,.347,.39,.011,.011,.020,.014,.014,0);
 // A fixed shoulder, shaft and pivot cap share the linkage's one draw.
 // Only the articulated prefix of the buffer changes as the motor turns.
 const [seat,drop]=model==='gtr'&&p.x<0?[.052,.019]:spindleSeats[model];
 const collar=[[seat,-drop,.018],[seat,.006-drop,.018],[seat,.009-drop,.011],
  [.011,.023,.010],[.011,.025,.014],[.011,.038,.014],[.011,.041,.010]];
 const n=10,base=rows.length*4,z=panePoint(p,p.x,0);
 const g=new T.BufferGeometry(),buf=new T.BufferAttribute(new Float32Array((base+n*collar.length)*3),3);
 for(let i=0;i<collar.length;i++){
  const [forward,lift,r]=collar[i];
  for(let j=0;j<n;j++){
   const a=base+i*n+j,b=base+i*n+(j+1)%n;
   buf.setXYZ(a,p.x+r*Math.cos(tau*j/n),p.base+lift,z+forward+r*Math.sin(tau*j/n));
   if(i)index.push(a-n,b-n,a,b-n,b,a);
   if(i===collar.length-1&&j>0&&j<n-1)index.push(base+i*n,a,b);
  }
 }
 g.setAttribute('position',buf.setUsage(T.DynamicDrawUsage));g.setIndex(index);
 const material=new T.MeshStandardMaterial({color:0x252930,roughness:.52,metalness:.35,flatShading:true,side:T.DoubleSide});
 const mesh=new T.Mesh(g,material);
 mesh.frustumCulled=false;mesh.name='Rain | articulated wiper';
 function setAngle(angle){
  const sx=Math.sin(angle),sy=Math.cos(angle);
  let k=0;
  for(const row of rows){
   for(let j=0;j<4;j++){
    const u=(j===0||j===3?-row[1]:row[1])+row[4];
    const x=p.x+sx*row[0]+sy*u,y=sy*row[0]-sx*u;
    const z=panePoint(p,x,y),rise=row[3]+(j>=2?row[2]:0);
    buf.setXYZ(k++,x,p.base+p.rise*y/p.length+rise,z+.39*rise);
   }
  }
  buf.needsUpdate=true;
 }
 return {mesh,setAngle};
}

// Only the parked donor mechanism is replaced in the wet cockpit. Keep the
// factory chrome/grille mesh for exterior views, dry drives and replays.
function stowedBlade(T,skin,model,part){
 if(!part&&model!=='f40'&&model!=='chiron')return;
 const dual=model==='chiron';
 const name=part?.mesh??(dual?'Chiron / Intake fillet and grille':'F40 / F40_Chrome');
 const mesh=skin.getObjectByName(name);
 if(!mesh)return;
 // The cabin can temporarily remove pieces from this same mesh. Register
 // against that active interior version, then restore in reverse order.
 let geometry,cleared,inUse=false;
 function bind(){
  const retained=[];
  geometry=mesh.geometry;
  for(const island of cabinIslands(geometry).islands){
   const [x,y,z]=island.min,[u,v,w]=island.max;
   const parked=part?part.match(island):dual?x>-.68&&u<.68&&y>.849&&v<.89&&z>1&&w<1.31
    :x>-.67&&u<.02&&y>.76&&v>.798&&v<.90&&z>.74&&w<1.12;
   if(!parked)for(const index of island.triangles)retained.push(index);
  }
  cleared?.dispose();
  cleared=cabinSubset(T,geometry,retained);
 }
 function set(active){
  if(inUse===active)return;
  if(active&&mesh.geometry!==geometry)bind();
  mesh.geometry=active?cleared:geometry;
  inUse=active;
 }
 return {set,dispose(){set(false);cleared?.dispose();}};
}

export function fitWindscreen(T,skin,model,measured,parkedPart){
 const p=measured&&!measured.parallel?{...measured,
  outer:Math.min(measured.outer,measured.half-Math.abs(measured.x)-.013,measured.length-.021)
 }:measured??profiles[model];
 if(!p)return null;
 const start=p.park??sweep(0,p.pair),end=p.sweepEnd??sweep(.5,p.pair);
 const stroke=new T.Vector4(0,0,start,end-start);
 const flow={value:0},wiping={value:.81},rain={value:1};
 const second=p.parallel?{...p,x:p.parallelX,outer:p.parallelOuter}:p;
 const pane=film(T,p,{stroke:{value:stroke},flow,wiping,rain,pivot:{value:p.x},dual:{value:!!p.pair&&!p.parallel},
  passenger:{value:new T.Vector2(second.x,p.parallel?second.outer:0)},span:{value:new T.Vector2(p.inner,p.outer)}});
 const arm=linkage(T,p,model),pair=p.pair?linkage(T,second,model):null,parked=stowedBlade(T,skin,model,parkedPart);
 const group=new T.Group();
 group.name='Front glass | weather';group.visible=false;
 group.add(arm.mesh,pane);skin.add(group);
 if(pair){if(!p.parallel)pair.mesh.scale.x=-1;group.add(pair.mesh);}
 let angle=lo;
 return {
  update(dt,speed,reduced,precipitation=1){
   const rate=Math.min(1,Math.max(0,precipitation));
   // Windshield deposition follows falling rain, not lingering water on the
   // road. Let a stroke finish before restoring the original parked blades.
   const drying=rate<.025;
   if(reduced||drying&&(!group.visible||stroke.x>=wiping.value)){
    group.visible=false;parked?.set(false);
    if(drying){stroke.x=0;rain.value=0;}
    return;
   }
   const elapsed=Math.min(.08,Math.max(0,dt));
   flow.value=Math.min(1,Math.abs(speed)/45);
   rain.value=Math.sqrt(rate);
   const advance=elapsed*(.59+.47*flow.value);
   // One complete wipe takes a similar time in drizzle and a downpour.
   // Vary the parked interval instead of dragging the blade slowly on glass.
   const step=stroke.x<wiping.value?advance:advance*(.065+.935*rate);
   stroke.x+=step;
   if(drying&&stroke.x>=wiping.value){
    group.visible=false;parked?.set(false);stroke.x=0;return;
   }
   if(stroke.x>=1)stroke.x-=1;
   stroke.y+=elapsed;
   // Change cadence only at the bottom of a wipe, with a short park
   // between strokes. The two half-strokes and rain film share one clock.
   if(stroke.x<=step&&step>0)wiping.value=.81+.14*flow.value;
   angle=start+(end-start)*travel(Math.min(1,stroke.x/wiping.value));
   parked?.set(true);arm.setAngle(angle);pair?.setAngle(angle);group.visible=true;
  },
  snapshot:()=>group.visible?{angle,phase:Math.min(1,stroke.x/wiping.value),flow:flow.value,rain:rain.value,blades:pair?2:1}:null,
  hide(){parked?.set(false);group.visible=false;},
  dispose(){parked?.dispose();group.removeFromParent();for(const m of group.children){m.geometry.dispose();m.material.dispose();}}
 };
}
