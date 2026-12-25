// Leafless, jointed Ephedra viridis. Each clump has independent branching
// stems with age-dependent pigment, joint collars and exposed dead wood.
const tau=Math.PI*2;
const forms=[
 {n:15,spread:.56,bend:.21,dead:.18},
 {n:19,spread:.64,bend:.14,dead:.27},
 {n:13,spread:.39,bend:.34,dead:.15}
];

export function greenEphedra(T,variant,far=false){
 const shape=forms[variant],P=(x,y,z)=>new T.Vector3(x,y,z);
 const out={p:[],c:[],idx:[]};
 let seed=855701+variant*4327;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const point=(a,r,y)=>P(Math.cos(a)*r,y,Math.sin(a)*r);
 const sideCount=far?3:5;
 const woody=new T.Color(0x777357),stemColor=new T.Color(0x8b9a60),
  young=new T.Color(0xabaf75),straw=new T.Color(0xaaa074);
 function stem(path,width,vigor,dead,shade){
  const base=out.p.length/3;
  const axis=P(.23,0,.94);
  for(let j=0;j<path.length;j++){
   const p=path[j],a=path[Math.max(0,j-1)],b=path[Math.min(path.length-1,j+1)];
   const t=j/(path.length-1),dir=b.clone().sub(a).normalize();
   const u=dir.clone().cross(axis).normalize(),v=dir.clone().cross(u).normalize();
   const radius=Math.max(.0011,width*(1.-.84*t)*(1.+(j%2?.073:.0)));
   const pigment=dead?woody.clone().lerp(straw,t*.79):woody.clone().lerp(stemColor,.38+.62*t).lerp(young,t**3*vigor);
   pigment.multiplyScalar((.64+.36*Math.min(1,p.y*3.45))*shade);
   for(let i=0;i<sideCount;i++){
    const rot=tau*i/sideCount+.31*j;
    const q=p.clone().addScaledVector(u,Math.cos(rot)*radius).addScaledVector(v,Math.sin(rot)*radius);
    out.p.push(q.x,q.y,q.z);out.c.push(pigment.r,pigment.g,pigment.b);
    if(j){
     const a=base+(j-1)*sideCount+i,b=base+(j-1)*sideCount+(i+1)%sideCount;
     out.idx.push(a,b,a+sideCount,b,b+sideCount,a+sideCount);
    }
   }
  }
 }
 const turn=rand()*tau;
 for(let i=0;i<shape.n;i++){
  const a=turn+i*2.399963+(rand()-.5)*1.08;
  const center=.64+.28*Math.cos(a-turn);
  const height=(.51+.45*rand())*center+.13;
  const reach=(.15+.78*rand())*shape.spread*(1.+shape.bend*Math.cos(a-turn+.34));
  const vigor=rand(),dead=rand()<shape.dead,shade=.78+rand()*.23;
  const root=point(a,.038+.06*rand(),-.063);
  const first=point(a+.36,reach*.33,height*.235);
  const split=point(a-.18,reach*.73,height*.54);
  const last=point(a+.29,reach,height*.83);
  const tip=point(a+.08,reach*.93,height);
  stem([root,first,split,last,tip],.009+.014*rand(),vigor,dead,shade);
  for(let j=0;j<3;j++){
   const az=a+(j%2===0?-.62:.73)+(rand()-.5)*.56;
   const base=j===0?first:j===1?split:last;
   const extend=(.12+.15*rand())*(1.-.14*j);
   const endpoint=base.clone().add(point(az,extend,.15+(.10+.12*rand())*(1.-.23*j)));
   const fork=base.clone().lerp(endpoint,.46).add(point(az-.3,extend*.20,-.028));
   const leafShade=.89+.18*rand();
   if(!far||j%2===0)stem([base,fork,endpoint],.0062+.002*vigor,vigor,dead,leafShade);
   if(!far&&!dead){
    const fine=fork.clone().add(point(az+.79,extend*.34,.111+rand()*.073));
    stem([fork,fork.clone().lerp(fine,.59),fine],.0031,vigor,false,leafShade);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(out.p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(out.c,3));
 g.setIndex(out.idx);
 g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}

export function ephedraModels(T,low){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,envMapIntensity:.42});
 return forms.map((_,variant)=>{
  const tiers=(low?[true]:[false,true]).map(far=>[{geo:greenEphedra(T,variant,far),material}]);
  return {species:'tea',variant,height:1.03,radius:.99,lod:tiers};
 });
}
