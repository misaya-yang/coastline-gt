import {rubbleFace,sealMasonry,stoneBuffer,stoneMaterial} from '../track/ginestre-masonry.mjs';

// Wall lengths, pitch and setbacks are in metres. A vineyard near Borgo
// follows its own contour, then closes behind the farmhouses. The lower
// olive yard sits on the south-facing shoulder of the returning road.
const fields=[
 {name:'Vigna di Borgo',x:-43,z:329,yaw:.36,span:66,tiers:[0,7.8,15.4,23.6],crop:'vine',seed:5411},
 {name:'Oliveto del Fosso',x:29,z:-419,yaw:.11,span:72,tiers:[0,8,16.4],crop:'olive',seed:16873},
];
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

export function buildGinestreContourFarms(T,group,{bed,accept,vine,plant,shoreMaterial,low=false,grand=false}) {
 const masonry=stoneMaterial(T);
 const soil=grand?new T.MeshStandardMaterial({vertexColors:true,roughness:.98,envMapIntensity:.19}):null;
 if(soil)shoreMaterial?.then(source=>{
  const map=source?.userData?.vergeScan?.map;
  if(map){soil.map=map;soil.needsUpdate=true;}
 });
 const wetEarth=new T.Color(0x75604b),dryEarth=new T.Color(0xa19173),wild=new T.Color(0x566044),tone=new T.Color();
 for(const field of grand?[...fields,...grandFields]:fields){
  const c=Math.cos(field.yaw),s=Math.sin(field.yaw),r=randomAt(field.seed);
  const world=(u,v)=>[field.x+c*u-s*v,field.z+s*u+c*v];
  const data=stoneBuffer(),p=[],c0=[],uv=[],tri=[];
  for(const [i,tier] of field.tiers.entries()){
   const start=-field.span/2+i*5.1,end=field.span/2-i*4.0;
   const crest=u=>tier+1.51*Math.sin(u*.091+i*.23)+.49*Math.cos(u*.18+field.seed);
   const isWet=(u)=>i>0&&i%3===0&&u>12&&u<19.5;
   const keep=u=>{
    const [x,z]=world(u,crest(u));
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
   const spacing=isVine?(field.soil?(low?4.9:3.3):(low?3.5:2.49)):(low?10:8.4);
   for(let u=start+2.8;u<end-2.4;u+=spacing){
    const jitter=u+(r()-.5)*.95;
    const [x,z]=world(jitter,crest(jitter)+3.1+.34*r());
    if(!keep(jitter)||!accept(x,z,2.1)||r()<.12)continue;
    if(isVine)vine(x,bed(x,z)+.024,z,1.04+.22*r(),.87+.24*r(),1.42+.29*r(),Math.PI*.5-field.yaw,.90+.15*r());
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
}
