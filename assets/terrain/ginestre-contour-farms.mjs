import {rubbleFace,sealMasonry,stoneBuffer,stoneMaterial} from '../track/ginestre-masonry.mjs';
import {ginestreTour} from './ginestre-tour-plan.mjs';

// Wall lengths, pitch and setbacks are in metres. A vineyard near Borgo
// follows its own contour, then closes behind the farmhouses. The lower
// olive yard sits on the south-facing shoulder of the returning road.
const fields=[
 {name:'Vigna di Borgo',x:-43,z:329,yaw:.36,span:66,tiers:[0,7.8,15.4,23.6],crop:'vine',seed:5411},
 {name:'Oliveto del Fosso',x:29,z:-419,yaw:.11,span:72,tiers:[0,8,16.4],crop:'olive',seed:16873},
];
const classicFields=[
 {name:'Fasce di Tornanti',x:157,z:216,yaw:2.48,span:101,tiers:[0,8.8,17.9,27.1],crop:'vine',seed:2187,soil:true},
 {name:'Uliveto della Sella',x:181,z:172,yaw:2.40,span:89,tiers:[0,8.8,17.9],crop:'olive',seed:2188,soil:true},
 {name:'Fasce di San Rocco',x:223,z:132,yaw:1.91,span:86,tiers:[0,9.6,20.3],crop:'vine',seed:2189,soil:true},
 {name:'Costa del Rio',x:138,z:277,yaw:-.61,span:92,tiers:[0,9.7,18.1],crop:'olive',seed:2190,soil:true},
 {name:'Orti di Levante',x:247,z:-122,yaw:-1.22,span:76,tiers:[0,8.1,16.5],crop:'vine',seed:2191,soil:true},
];

// On dry slopes tall pines break out of low, interlocking evergreen
// crowns. Leeward olives and mature orchard trees survive in the gullies.
// Keep the terrace fronts and the salt-exposed cliffs open.
const maritimeWoods=[
 [-161,-102,19,42,-.22,17],[-177,-22,15,28,.42,13],[-184,15,9,19,.23,9],
 [-147,80,29,16,.59,17],[-199,132,20,41,.76,22],[-216,240,13,24,.12,11],
 [-180,303,15,29,-.11,15],[-141,353,31,12,.61,21],
];
const dryWoods=[
 [159,296,27,17,-.7,24],[211,279,35,18,.58,29],[174,246,20,11,.71,15],
 [104,222,24,14,.36,23],[124,183,36,19,-.95,29],[152,156,34,12,-.25,18],
 [234,240,31,9,-.57,23],[264,230,24,15,-.62,23],[284,199,16,27,.65,25],
 [207,105,21,27,.51,21],[226,43,24,29,.23,22],[302,32,20,32,-.41,27],
 [281,-56,17,38,-.17,27],[197,-101,21,37,.51,23],[243,-236,21,35,-.63,22],
 [213,-284,28,18,-.87,23],[75,-399,22,10,.43,14],
 [218,233,13,8,-.53,8],[248,208,21,8,-.79,13],[276,168,26,9,-1.20,12],
 [289,122,33,8,-1.35,16],[309,86,30,10,-1.58,13],[302,53,22,14,.64,17],
 [201,189,19,9,-.64,9],[174,180,19,12,-.69,11],[143,211,15,9,-.63,8],
];
const riverWoods=[
 [120,246,23,16,-.44,21],[173,218,12,23,.42,10],[215,164,29,18,-.31,24],
 [205,252,32,13,-.61,29],[241,234,19,14,-.11,19],[269,238,28,12,.17,21],
 [355,247,19,11,.87,15],[316,196,19,9,-.19,13],[378,239,14,11,1.22,14],
 [491,-441,20,22,.5,16],[506,-504,15,27,-.33,15],[443,-526,29,13,1.8,16],
 [541,-553,25,38,-.28,24],[501,-609,17,24,-.5,15],[444,-641,22,12,.05,13],
 [219,157,19,8,-.64,14],[224,147,18,10,.59,18],[337,186,17,10,.45,10],
 [379,226,13,10,.47,9],[432,279,23,19,-.61,11],[506,-538,15,13,-.45,9],
];

export function growMaritimeWoods(bed,plant,accept,{low=false,grand=false}={}){
 const holds=ginestreTour.filter(p=>grand||p.shared).flatMap(p=>p.houses);
 let count=0;
 for(const patch of [...maritimeWoods,...(grand?riverWoods:dryWoods)]){
  const [cx,cz,rx,rz,az,n]=patch;
  const c=Math.cos(az),s=Math.sin(az),rnd=randomAt(cx*93287+cz);
  const sites=[];
  for(let i=0;i<n;i++){
   const r=Math.sqrt(rnd()),theta=rnd()*2*Math.PI;
   const u=r*rx*Math.cos(theta),v=r*rz*Math.sin(theta);
   const x=cx+c*u-s*v,z=cz+s*u+c*v;
   const mature=rnd()>.69,scale=rnd(),yaw=6.28*rnd();
   const h=(mature?6.3+4.8*scale:2.75+3.66*scale)*(1.14-.35*r);
   const radius=h*.55;
   if(low&&i%3===1||!accept(x,z,radius+3.5))continue;
   if(holds.some(([a,b,w,d])=>Math.abs(x-a)<w*.67+radius&&Math.abs(z-b)<d*.63+radius))continue;
   const slope=Math.hypot(bed(x+1,z)-bed(x-1,z),bed(x,z+1)-bed(x,z-1))*.5;
   if(slope>.85||bed(x,z)<5)continue;
   if(sites.some(p=>(p.x-x)**2+(p.z-z)**2<(.65*(p.radius+radius))**2))continue;
   const style={sx:1.16+.28*r,sz:1.09+.10*scale,tint:mature?0x72865b:0x899665};
   if(plant(x,z,mature?'pine':'olive',h,yaw,style)!==false){
    sites.push({x,z,radius});count++;
   }
  }
 }
 return count;
}
const grandFields=[
 {name:'Fasce di Capo Nord',x:-38,z:762,yaw:-.52,span:107,tiers:[0,9.8,17.2,27.1],crop:'vine',seed:26613},
 {name:'Vigne del Poggio',x:44,z:757,yaw:.19,span:84,tiers:[0,7.7,16.1,24.7],crop:'vine',seed:53177,soil:true},
 {name:'Oliveto dei Ronchi',x:146,z:735,yaw:-.24,span:102,tiers:[0,10.7,21.6],crop:'olive',seed:48563,soil:true},
 {name:'Fasce della Fonte',x:277,z:869,yaw:.27,span:88,tiers:[0,8.9,18.4,28.1],crop:'olive',seed:76381,soil:true},
 {name:'Piana del Frantoio',x:354,z:754,yaw:2.61,span:86,tiers:[0,9.7,20.4],crop:'olive',seed:94383,soil:true},
 {name:'Oliveto di Croce Alta',x:649,z:-106,yaw:-.46,span:93,tiers:[0,10,17.8],crop:'olive',seed:59213},
 {name:'Poderi del Golfo Sud',x:333,z:-676,yaw:.17,span:89,tiers:[0,7.8,16.3],crop:'olive',seed:27793},
 {name:'Vigneto del Vallone',x:545,z:516,yaw:.08,span:83,tiers:[0,7.8,15.2],crop:'vine',seed:72927,soil:true},
 {name:'Terrazze di Pianalto',x:863,z:-28,yaw:1.31,span:106,tiers:[0,9.1,17.6,27.1],crop:'olive',seed:73177,soil:true},
 {name:'Orti di Croce Alta',x:510,z:-119,yaw:1.25,span:81,tiers:[0,8.6,17.4],crop:'olive',seed:13737,soil:true},
 {name:'Vigna della Sella',x:569,z:-365,yaw:3.02,span:94,tiers:[0,8.4,17,26.3],crop:'vine',seed:91213,soil:true},
 {name:'Oliveto delle Fonti',x:405,z:-733,yaw:2.87,span:90,tiers:[0,9.8,19.7],crop:'olive',seed:63217,soil:true},
 {name:'Vigna della Costa Bassa',x:205,z:-417,yaw:.48,span:86,tiers:[0,9.0,18.2],crop:'vine',seed:88819,soil:true},
 // Classic crosses these south-facing fields. Only Grand has an
 // unbroken slope between the two streets of the Vallone.
 {name:'Vigne del Frantoio',x:228,z:176,yaw:3.07,span:35,tiers:[0,7.4,14.8,22.1],crop:'vine',seed:35721,soil:true},
 {name:'Oliveto dei Castagni',x:244,z:148,yaw:3.02,span:39,tiers:[0,8.2,15.7],crop:'olive',seed:61428,soil:true},
 {name:'Fascia Bassa del Rio',x:245,z:185,yaw:3.12,span:43,tiers:[0],crop:'olive',seed:96124,soil:true},
 // Follow the two opposite crossfalls of the spring valley. The
 // farmhouse lane opens between the orchard and the old vineyard.
 {name:'Vigna delle Sorgenti',x:505,z:-555,yaw:-1.52,span:76,tiers:[0,7.6,15.2,23.9],crop:'vine',seed:16273,soil:true},
 {name:'Orti del Fosso',x:468,z:-563,yaw:1.72,span:92,tiers:[0,9.7,21.6],crop:'olive',seed:46218,soil:true},
];

function randomAt(seed) {
 return () => {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 };
}

// Follow the actual contour in the steep return. Cast out from the nominal
// terrace in both directions, then fair its path. Limit travel to less than
// half a terrace interval so two adjacent courses cannot cross.
function measuredCourse(start,end,tier,bed,world){
 const height=(u,v)=>bed(...world(u,v));
 const count=Math.ceil((end-start)/1.45),step=(end-start)/count;
 const datum=height(0,tier);
 const samples=[];
 for(let i=0;i<=count;i++){
  const u=start+step*i;
  let q=tier,error=Infinity;
  for(let k=-12;k<=12;k++){
   const v=tier+k*.26;
   const cost=Math.abs(height(u,v)-datum-.018*u)+Math.abs(k)*.024;
   if(cost<error){error=cost;q=v;}
  }
  samples.push(q);
 }
 const sample=i=>samples[Math.max(0,Math.min(count,i))];
 const filtered=samples.map((v,i)=>(sample(i-2)+2*sample(i-1)+3*v+2*sample(i+1)+sample(i+2))/9);
 return u=>{
  const f=Math.max(0,Math.min(count,(u-start)/step)),k=Math.min(count-1,Math.floor(f));
  return filtered[k]+(f-k)*(filtered[k+1]-filtered[k]);
 };
}

export function buildGinestreContourFarms(T,group,{bed,accept,vine,plant,shoreMaterial,low=false,grand=false}) {
 const masonry=stoneMaterial(T);
 const soil=new T.MeshStandardMaterial({vertexColors:true,roughness:.98,envMapIntensity:.19});
 if(soil)shoreMaterial?.then(source=>{
  const map=source?.userData?.vergeScan?.map;
  if(map){soil.map=map;soil.needsUpdate=true;}
 });
 const wetEarth=new T.Color(0x75604b),dryEarth=new T.Color(0xa19173),wild=new T.Color(0x566044),tone=new T.Color();
 for(const field of [...fields,...(grand?grandFields:classicFields)]){
  const c=Math.cos(field.yaw),s=Math.sin(field.yaw),r=randomAt(field.seed);
  const world=(u,v)=>[field.x+c*u-s*v,field.z+s*u+c*v];
  const data=stoneBuffer(),p=[],c0=[],uv=[],tri=[];
  for(const [i,tier] of field.tiers.entries()){
   const start=-field.span/2+i*5.1,end=field.span/2-i*4.0;
   const steep=classicFields.includes(field);
   const crest=steep?measuredCourse(start,end,tier,bed,world):
    u=>tier+1.51*Math.sin(u*.091+i*.23)+.49*Math.cos(u*.18+field.seed);
   const isWet=(u)=>i>0&&i%3===0&&u>12&&u<19.5;
   const keep=u=>{
    const [x,z]=world(u,crest(u));
    if(steep){
     const l=bed(...world(u-1,crest(u-1))),r=bed(...world(u+1,crest(u+1)));
     if(Math.abs(l-r)>.71)return false;
    }
    return Math.abs(u-(-10+i*4.8))>2.55&&!isWet(u)&&accept(x,z,2.2);
   };
   const wallHeight=u=>.54+.22*i+.22*Math.cos(u*.116+i*.73)+.19*Math.sin(u*.23+i*2.28);
   rubbleFace(T,data,{start,end,pitch:low?1.23:.94,height:.94,rows:2,seed:field.seed+i*831,backed:true,keep,
     heightAt:u=>wallHeight(u)+.23,point:(u,v,relief)=>{
      const [x,z]=world(u,crest(u)+.16*v-relief);
      const [bx,bz]=world(u,crest(u)+.47);
      const ground=Math.min(bed(x,z),bed(bx,bz))-.22;
      return [x,ground+(wallHeight(u)+.23)*v,z];
     }});
   const isVine=field.crop==='vine';
   if(field.soil){
    const rows=Math.ceil((end-start)/(low?2.7:1.8)),section=[.35,1.24,2.22,3.46,4.65,5.76];
    let previous=-1;
    for(let row=0;row<=rows;row++){
     const u=start+(end-start)*row/rows;
     if(!keep(u)||section.some(v=>!accept(...world(u,crest(u)+v),1.9))){previous=-1;continue;}
     const index=p.length/3;
     for(const [k,v] of section.entries()){
      const [x,z]=world(u,crest(u)+v);
      const edge=(k===0||k===section.length-1);
      const grain=.52+.24*Math.sin(u*.41+i*1.12)+.19*Math.sin(u*.11+v*2.4);
      // The narrow bare strip follows working rows. Its two edges tuck into
      // the slope, and the banks of unplanted grass remain open between rows.
      p.push(x,bed(x,z)+(edge?-.063:.035+.050*grain),z);
      uv.push(x*.231+z*.029,z*.238-x*.041);
      tone.copy(wetEarth).lerp(dryEarth,grain*.72).lerp(wild,edge?.47:.13);
      c0.push(tone.r,tone.g,tone.b);
     }
     if(previous>=0)for(let k=0;k<section.length-1;k++){
      const a=previous+k,b=index+k;
      tri.push(a,a+1,b,b,a+1,b+1);
     }
     previous=index;
    }
   }
   const spacing=isVine?(steep?(low?2.78:1.90):field.soil?(low?4.9:3.3):(low?3.5:2.49)):(low?10:8.4);
   for(let u=start+2.8;u<end-2.4;u+=spacing){
    const jitter=u+(r()-.5)*.95;
    const [x,z]=world(jitter,crest(jitter)+3.1+.34*r());
    if(!keep(jitter)||!accept(x,z,2.1)||r()<.12)continue;
    if(isVine)vine(x,bed(x,z)+.024,z,1.04+.22*r(),.87+.24*r(),(steep?1.62:1.42)+.29*r(),Math.PI*.5-field.yaw,.90+.15*r());
    else plant(x,z,'olive',3.38+r()*1.4,field.yaw+r()*1.67,{sx:1.23,sz:1.17,tint:0x9eab8b});
   }
  }
  sealMasonry(T,group,'Ginestre / '+field.name+' / contour courses',data,masonry);
  if(tri.length){
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
   geo.setAttribute('color',new T.Float32BufferAttribute(c0,3));
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   geo.setIndex(tri);
   geo.computeVertexNormals();
   geo.computeBoundingSphere();
   const earth=new T.Mesh(geo,soil);
   earth.name='Ginestre / '+field.name+' / worked soil';
   earth.receiveShadow=true;
   group.add(earth);
  }
 }
 growMaritimeWoods(bed,plant,accept,{low,grand});
}
