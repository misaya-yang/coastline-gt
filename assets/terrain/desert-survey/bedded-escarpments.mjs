import {surveySurface} from './survey-surface.mjs';

// World-space crest picks read off the regional survey and calibrated against
// the driving sightline. The Salt Pan picks preserve the old mesa's outline.
// The last item is the trace of the downslope direction at each site.
const exposures=[{
 name:'Middle Flat divided caprock',station:1932,
 trace:[
  [147,1007,81],[161,1009,90],[180,1005,98],[194,1003,103],[206,1004,104],
  [218,1005,101],[236,997,101],[250,999,103],[272,993,103],
  [289,988,104],[311,990,103.4],[327,1000,103],[340,1007,102],[354,1020,99]
 ],
 faults:[[181,3.8,2.6,1.1],[218,5.4,5.8,1.3],[253,4.7,6.1,1.7],
  [287,3.7,3.4,1.0],[315,5.1,7.4,.9],[339,3.2,3.0,1.2]],
 toe:66,brow:14.5,run:[.13,-.992],rise:33,palette:[.425,.234,.125],talus:[.402,.25,.148]
},{
 name:'Salt Pan north remnant',station:7507,
 trace:[
  [-352,-692,-4],[-338,-698,18],[-324,-704,27],[-310,-705,33],[-297,-708,34],
  [-287,-707,31],[-274,-708,29],[-263,-713,31],[-251,-712,29],[-238,-709,25],
  [-223,-704,18],[-211,-696,8],[-197,-693,-7]
 ],
 faults:[[-337,3.4,4.5,1.4],[-321,5.0,8.2,2.4],[-307,2.8,2.4,.9],[-300,4.6,6.3,1.3],
  [-280,5.8,8.8,1.6],[-268,2.5,3.6,.7],[-255,4.9,6.9,1.1],[-228,4.6,6.0,1.4]],
 missingBeds:[[-307,14,.521,.548,.608,.661,6.2],[-267,13,.69,.738,.795,.835,6.6]],
 toe:61,brow:3.2,run:[.18,.984],rise:47,palette:[.438,.248,.129],talus:[.416,.257,.144],
 course:{
  full:[
   [1,0,0],[.91,.034,0],[.79,.087,0],[.66,.156,0],[.53,.222,0],
   [.46,.283,.09],[.395,.330,.25],[.337,.369,.32],[.349,.390,.71],
   [.364,.423,.98],[.367,.447,.97],[.358,.453,.92],[.320,.462,.70],
   [.249,.483,.17],[.222,.512,.20],[.218,.540,.43],[.235,.554,.74],
   [.256,.584,.98],[.259,.606,1],[.250,.612,.94],[.214,.625,.79],
   [.138,.647,.28],[.119,.678,.24],[.115,.713,.31],[.126,.735,.86],
   [.148,.768,1],[.146,.786,.98],[.135,.792,.87],[.103,.804,.70],
   [.055,.829,.29],[.038,.870,.35],[.042,.907,.88],[.034,.934,.76],
   [.006,.969,.58],[-.036,1,.70],[-.132,.974,.45],[-.230,.809,.24],
   [-.36,.51,.11],[-.57,.10,0],[-.75,0,0]
  ],
  low:[0,2,4,6,7,10,13,15,18,21,23,26,29,31,33,34,36,38,39]
 }
}];

// From the distal toe towards the crown and buried back. Each line is
// run from the crown, height fraction, and resistant fraction of the bed.
// The retreat above a projecting lip exposes a real overhanging face.
const section=[
 [1,0,0],[.91,.034,0],[.79,.085,0],[.67,.143,0],[.55,.217,0],
 [.46,.286,.13],[.39,.345,.31],[.35,.395,.62],[.36,.450,.93],
 [.285,.485,.31],[.25,.515,.24],[.216,.548,.31],[.208,.585,.63],
 [.219,.622,.98],[.146,.655,.30],[.116,.69,.19],[.095,.724,.57],
 [.110,.771,.97],[.069,.796,.49],[.055,.828,.24],[.036,.861,.43],
 [.047,.897,.94],[.024,.935,.71],[.007,.968,.51],[-.036,1,.74],
 [-.132,.976,.48],[-.228,.818,.24],[-.345,.56,.09],[-.57,.12,0],[-.75,0,0]
];
const economy=[0,2,4,6,8,9,11,13,14,16,17,19,21,23,24,26,28,29];
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,f)=>a+(b-a)*f;
const smooth=(a,b,x)=>{const f=clamp((x-a)/(b-a));return f*f*(3-2*f);};

function crestAt(trace,x){
 const end=trace.findIndex(([u])=>u>=x);
 const i=Math.max(0,(end<0?trace.length-1:end)-1);
 const a=trace[i],b=trace[i+1];
 const t=clamp((x-a[0])/(b[0]-a[0]));
 return [mix(a[1],b[1],t),mix(a[2],b[2],t)];
}

function buildExposure(T,site,{group,track,datum,ground,low,material,pigments}){
 const {trace,faults,toe,brow,run,rise,palette,talus,missingBeds=[]}=site;
 const from=trace[0][0],to=trace.at(-1)[0],span=to-from;
 const sites=new Set(trace.map(point=>point[0]));
 for(const [x,width] of faults)for(const f of (low?[-1,0,1]:[-1,-.42,0,.48,1]))sites.add(x+width*f);
 for(let x=from;x<to;x+=low?5.8:2.8)sites.add(x);
 const columns=[...sites].sort((a,b)=>a-b);
 const strata=site.course?.full??section;
 const profile=low?(site.course?.low??economy):strata.map((_,i)=>i),rows=profile.length;
 const p=[],rgb=[],runoff=[],curve=[],indices=[],feather=[];
 for(const [i,x] of columns.entries()){
  const [z,top]=crestAt(trace,x);
  const dip=.035*(x-((from+to)*.5));
  const active=smooth(0,.16,(x-from)/span)*(1-smooth(.88,1,(x-from)/span));
  const reach=toe*(.95+.050*Math.sin(x*.133)+.045*Math.cos(x*.058));
  const foot=ground(x+reach*run[0],z+reach*run[1]);
  const lift=Math.min(rise,Math.max(0,top-foot));
  for(const [j,row] of profile.entries()){
   const [distance,level,rock]=strata[row];
   const ribs=smooth(.22,.48,level)*(1-smooth(.92,1,level));
   const dipWeight=1-smooth(.70,.97,level);
   let recess=0,sag=0;
   for(const [centre,width,depth,drop] of faults){
    const shift=width*(.58*level-.22)+.39*Math.sin(8.7*level+centre);
    const split=1-clamp(Math.abs(x-centre-shift)/width);
    recess+=depth*Math.pow(split,rock>.44?1.36:2.21)*ribs;
    sag+=drop*split;
   }
   // Short irregular bedding courses track the same scratch line through
   // cliff and fallen material. At the base their gravel tongues divide as
   // the fault channels spread onto the native toe surface.
   const spill=smooth(.02,.24,level)*(1-smooth(.25,.39,level));
   const lobe=.9*Math.sin(.216*x+.08*reach)+.55*Math.sin(.43*x+2.1);
   const flap=active*(.83*Math.sin(.30*x+1.61*row)+.42*Math.cos(.60*x-.56*row));
   const chip=rock*ribs*(.78*Math.sin(1.41*x+2.8*row)+.56*Math.cos(.86*x-1.73*row));
   let erodedBed=0;
   for(const [centre,width,start,bottom,top,end,depth] of missingBeds){
    const along=1-smooth(width*.27,width,Math.abs(x-centre-.54*Math.sin(19.2*level)));
    erodedBed+=depth*along*smooth(start,bottom,level)*(1-smooth(top,end,level));
   }
   const exposedBrow=brow*ribs*(.79+.18*Math.sin(.149*x)+.12*Math.sin(.34*x));
   const depth=reach*distance-recess+spill*lobe*2.95+flap+exposedBrow+chip-erodedBed;
   const px=x+depth*run[0],pz=z+depth*run[1];
   if(datum.near(px,pz).d<track.width+9)return;
   const bed=ground(px,pz);
   const deposits=spill*(1.3+.83*lobe-.42*sag);
   const dipFace=rock*dip*dipWeight+rock*.32*Math.sin(x*.29+level*4.8);
   const face=foot+lift*level+dipFace+deposits+.46*chip-sag*smooth(.26,.94,level)*.85-.18*erodedBed;
   // Both long ends, toe and back close below the same terrain mesh. The
   // terrain supplies colour and normal continuously through each merge.
   const seat=active*smooth(0,.115,level);
   const exposed=mix(bed-.89,face,seat);
   const amount=smooth(.02,2.45,exposed-bed);
   const native=pigments?.(px,pz)??{r:.39,g:.23,b:.14,channel:0,deposit:0,curvature:0};
   const clay=1-rock;
   const iron=.94+.062*Math.sin(x*.092+level*8.8)-.17*smooth(.48,4.8,recess);
   const gravel=.94+.068*lobe+.11*spill;
   const bedding=smooth(.24,.54,level);
   for(const [k,key] of ['r','g','b'].entries()){
    const stone=mix(talus[k]*gravel,palette[k]*iron*(.94+.15*rock),bedding);
    rgb.push(mix(native[key],stone,amount));
   }
   runoff.push(mix(native.channel,.35*smooth(.46,4,recess)+.19*spill,amount),
    mix(native.deposit,(1-smooth(.14,.56,level))*(.27+.21*gravel),amount));
   curve.push(mix(native.curvature,-.21*rock+.089*clay+.21*smooth(1.2,5,recess),amount));
   p.push(px,exposed,pz);feather.push(amount);
   if(!i||!j)continue;
   const a=(i-1)*rows+j-1,b=a+rows,c=a+1,d=b+1;
   if(run[1]>0)indices.push(a,b,c,b,d,c);
   else indices.push(a,c,b,b,c,d);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 geo.setAttribute('arroyos',new T.Float32BufferAttribute(runoff,2));
 geo.setAttribute('landformCurvature',new T.Float32BufferAttribute(curve,1));
 geo.setAttribute('ridgeLight',new T.Uint8BufferAttribute(new Uint8Array(feather.length*2).fill(255),2,true));
 geo.setIndex(indices);geo.computeVertexNormals();
 const {normal}=geo.attributes;
 const fromGround=new T.Vector3(),fromRock=new T.Vector3();
 for(let i=0;i<normal.count;i++){
  const weight=feather[i];
  if(weight>.996)continue;
  const x=p[3*i],z=p[3*i+2];
  fromGround.set(ground(x-1.1,z)-ground(x+1.1,z),2.2,ground(x,z-1.1)-ground(x,z+1.1)).normalize();
  fromRock.fromBufferAttribute(normal,i);
  fromGround.lerp(fromRock,weight).normalize();
  normal.setXYZ(i,fromGround.x,fromGround.y,fromGround.z);
 }
 geo.computeBoundingBox();geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,material);
 mesh.name='Painted Rim / '+site.name;
 mesh.userData.station=site.station;
 mesh.receiveShadow=true;
 group.add(mesh);
 return mesh;
}

export function installBeddedEscarpments(T,group,environment){
 const pigments=surveySurface(group);
 const setup={...environment,group,pigments};
 const layers=exposures.map(site=>buildExposure(T,site,setup));
 if(layers.some(Boolean)){
  environment.material.userData.beddedEscarpments=true;
  environment.material.needsUpdate=true;
 }
}
