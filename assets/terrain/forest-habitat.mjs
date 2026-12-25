// Forest habitat along the Alder Mill valley. The two sides of the road share
// a terrain-aware canopy, but have independent regeneration, clearings and groves.
// Fixed seed/route positions keep all weather variants and lap records comparable.
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
// Each sector: left/right canopy density, height scale, old-growth species pair.
// The broad grid is a habitat map, never the tree placement grid.
const zones=[
 {label:'mill clearing / riverbank',d:[.24,.68],h:.83,pair:[0,3]},
 {label:'young hillside regeneration',d:[.88,.43],h:.70,pair:[1,2]},
 {label:'mature north stand',d:[.94,.97],h:1.12,pair:[0,2]},
 {label:'windthrow meadow / mixed ridge',d:[.23,.90],h:.88,pair:[1,3]},
 {label:'fern-covered old growth',d:[.97,.78],h:1.16,pair:[2,0]},
 {label:'riparian break / open ridge',d:[.65,.25],h:.77,pair:[0,1]},
 {label:'logging access / replanting',d:[.33,.71],h:.68,pair:[3,1]},
 {label:'undisturbed timber',d:[.81,.96],h:1.11,pair:[2,3]},
 {label:'scattered edge / valley opening',d:[.48,.31],h:.92,pair:[1,0]}
];
const hash=(i,j)=>{let n=Math.imul(i,374761393)+Math.imul(j,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295};
function noise(x,z){const i=Math.floor(x),j=Math.floor(z),a=smooth(x-i),b=smooth(z-j);return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b);}
export function forestHabitat(s,L,side,x,z){
 const f=((s/L)%1+1)%1*9-.5,k=Math.floor(f),t=smooth(f-k),a=zones[(k+9)%9],b=zones[(k+10)%9],q=side>0?1:0,here=t<.5?a:b;
 const broad=mix(a.d[q],b.d[q],t),patch=noise(x*.035+17,z*.035-8),small=noise(x*.083-11,z*.083+23);
 return{density:Math.max(.035,Math.min(.99,broad*(.25+1.2*patch)+.13*(small-.5))),height:mix(a.h,b.h,t),pair:here.pair,label:here.label};
}
export function forestStemAllowed(x,z,landmarks,groundY,s=Infinity,d=Infinity){
 for(const [u,v,across,along] of [[108,-34.8,12,16],[120,-20.8,8,14],[124,-32.5,6.6,6.8],[142,-45,7.8,8],[510,42,8,9],[1224,-22.5,6,13]]){
  if(((s-u)/along)**2+((d-v)/across)**2<1.5)return false;
 }
 const mill=landmarks?.sawmill;
 if(mill&&Math.hypot(x-mill.x,z-mill.z)<25)return false;
 const creek=24*Math.sin(x*.0107)-27*Math.sin(x*.0041)+28;
 if(Math.abs(z-creek)<9)return false;
 const slope=Math.hypot((groundY(x+1.5,z)-groundY(x-1.5,z))/3,(groundY(x,z+1.5)-groundY(x,z-1.5))/3);
 return slope<1.18;
}
export function forestStemIndex(){const grid=new Map(),size=4;function cell(x){return Math.floor(x/size)}
 return{add(x,z,r=2.8){const a=cell(x),b=cell(z),range=Math.ceil((r+4)/size);for(let i=a-range;i<=a+range;i++)for(let j=b-range;j<=b+range;j++){for(const e of grid.get(i+','+j)||[]){if(Math.hypot(x-e.x,z-e.z)<Math.max(r,e.r))return false;}}const key=a+','+b;if(!grid.has(key))grid.set(key,[]);grid.get(key).push({x,z,r});return true}};
}

// Groups are sampled against the finished terrain, after optional survey relief
// has been mounted. Each ledge keeps its own planting quota across the route.
export function growWoodlandPatches(id,track,surface,datum,landmarks,existing){
 const patches=[];
 if(id==='akina'){
  for(const s of [3179,3262,3341,3418,3500])for(const side of [-1,1]){
   patches.push({s,side,lo:41,span:42,spread:62,limit:8,small:false});
   patches.push({s,side,lo:12.2,span:3.9,spread:47,limit:5,small:true});
  }
 }else if(id==='forest'){
  for(let i=0;i<16;i++)patches.push({s:(i+.39)*track.length/16,side:i%3===1?-1:1,lo:178,span:138,spread:91,limit:8,small:false});
  for(const s of [1778,1851,1932,2009])for(const side of [-1,1]){
   patches.push({s,side,lo:43,span:97,spread:78,limit:8,small:false});
   if(side===-1)patches.push({s,side,lo:15.4,span:10.2,spread:32,limit:5,small:true});
  }
 }else return [];
 const index=forestStemIndex(),sites=[];
 for(const [x,,z] of existing)index.add(x,z,4.1);
 let seed=id==='forest'?790130:990183;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const patch of patches){
  let count=0;
  for(let trial=0;trial<3.5*patch.limit&&count<patch.limit;trial++){
   const s=patch.s+patch.spread*(rand()-.5),p=track.sample(s),d=patch.side*(patch.lo+patch.span*rand());
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d,y=surface(x,z);
   const clearance=datum.near(x,z).d;
   const slope=Math.hypot(surface(x+1,z)-surface(x-1,z),surface(x,z+1)-surface(x,z-1))*.5;
   if(clearance<track.width+(patch.small?4.7:12.5)||slope>(patch.small?.95:1.12)||id==='forest'&&(y>172||!forestStemAllowed(x,z,landmarks,surface,s,d)))continue;
   if(!index.add(x,z,patch.small?3.4:id==='forest'?8.1:6.7))continue;
   const h=patch.small?2.6+5.6*rand():id==='forest'?12+16*rand():9+15*rand();
   const rad=.037*h;
   const foot=Math.min(y,surface(x+rad,z),surface(x-rad,z),surface(x,z+rad),surface(x,z-rad))-.072;
   sites.push([x,foot,z,h,.61+.25*rand(),id==='forest'&&patch.small&&rand()<.33,rand()*2*Math.PI]);
   count++;
  }
 }
 return sites;
}
