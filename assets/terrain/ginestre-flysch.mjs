import {buildArcadeRidgeRock} from './ginestre-arcade-ridges.mjs';

// Selected sandstone cuts and rockfall aprons. Coordinates are fixed to the
// Ligurian landscape rather than derived from laps or route station numbers.
const outcrops = [
 // strike endpoints x/z, breadth, relief, nominal bed thickness, dip
 [-283,105,-280,186,25,4.2,2.6,.42],
 [-246,247,-251,344,23,4.6,3.1,.37],
 [-238,368,-221,446,19,4.1,2.9,.46],
 [308,105,365,155,36,5.8,3.9,.38],
 [287,39,328,-40,35,7.3,3.4,.33],
 [258,-42,307,-113,34,6.8,3.9,.43],
 [305,-169,326,-238,27,5.4,3.2,.31],
 [272,-270,251,-326,22,4.0,2.8,.39],
 [137,-382,92,-410,27,3.2,2.8,.34],
 [65,795,116,842,35,4.5,3.6,.34],
 [427,727,443,662,41,6.2,3.8,.42],
 [800,178,796,91,45,8.1,4.2,.46],
 [779,36,781,-47,38,6.9,3.8,.41],
 [501,-527,553,-586,52,6.4,4.5,.35],
 [307,-657,236,-631,47,5.1,3.7,.38],
];
const smooth = (a,b,x) => {
 const t = Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
const mix = (a,b,t) => a+(b-a)*t;

const exposures=outcrops.map(([x,z,ex,ez,breadth,relief,thickness,dip],i)=>{
 const span=Math.hypot(ex-x,ez-z);
 return {x,z,span,tx:(ex-x)/span,tz:(ez-z)/span,breadth,relief,thickness,dip,
  seed:.87+i*2.37,minX:Math.min(x,ex)-breadth,maxX:Math.max(x,ex)+breadth,
  minZ:Math.min(z,ez)-breadth,maxZ:Math.max(z,ez)+breadth};
});

/**
 * A finite, folded packet of thin weak beds and thicker overhanging ledges.
 * Highly fractured areas have shorter stone runs and shallower beds. At the
 * slope foot the same joints widen into oblique runnels and rockfall aprons.
 */
export function ginestreFlysch(x,z,y,distance,width,out) {
 out.height=0;
 out.exposure=0;
 out.scree=0;
 out.sandstone=0;
 if(distance<=width+8)return out;
 const safe=smooth(width+8,width+23,distance);
 for(const q of exposures){
  if(x<q.minX||x>q.maxX||z<q.minZ||z>q.maxZ)continue;
  const dx=x-q.x,dz=z-q.z;
  const s=dx*q.tx+dz*q.tz;
  const t=s/q.span;
  if(t<-.13||t>1.13)continue;
  const cross=dx*q.tz-dz*q.tx;
  const bend=.15*Math.sin(t*4.8+q.seed)+.065*Math.cos(t*8.2);
  const u=cross/q.breadth-bend;
  if(Math.abs(u)>=.99)continue;
  const envelope=smooth(-.13,.16,t)*(1-smooth(.73,1.13,t));
  const ribs=smooth(.22,.67,.5+.29*Math.sin(t*17.6+q.seed)+.19*Math.sin(t*9.1));
  const cut=(1-smooth(.09,.62,Math.abs(u)))*envelope;
  const fan=smooth(.22,.52,Math.abs(u))*(1-smooth(.60,.99,Math.abs(u)))*envelope;
  const fault=.36*Math.sin(t*24.8+u*2.3+q.seed)+.14*Math.sin(t*47.6+u*1.9);
  const scree=fan*smooth(.22,.64,1-ribs)*(.59+.41*Math.cos(u*5.8+t*2.3)**2);
  const fold=2.15*Math.sin(t*5.12+q.seed)-.043*s;
  const planes=(y+q.dip*cross+fold+2.5*fault)/(q.thickness*(.92+.19*Math.cos(t*9.5+q.seed)));
  const bed=planes-Math.floor(planes);
  const sandstone=smooth(.10,.30,bed)*(1-smooth(.56,.95,bed));
  const weak=1-smooth(.01,.19,Math.abs(bed-.14));
  const slip=smooth(.01,.34,fault)*(.61+.39*(1-ribs));
  out.height+=safe*q.relief*(cut*(.76*ribs+.42*sandstone-.48*weak-.83*slip)+.33*scree);
  const visibility=safe*cut*(.35+.40*ribs+.22*sandstone);
  if(visibility>out.exposure){
   out.exposure=visibility;
   out.sandstone=sandstone;
  }
  out.scree=Math.max(out.scree,safe*scree*(.70+.22*weak));
 }
 out.height=Math.max(-4.5,Math.min(7.5,out.height));
 return out;
}

export function paintGinestreFlysch(T) {
 const exposed=new T.Color(0x887768),shale=new T.Color(0x545047),fragment=new T.Color(0x999079);
 const stone=new T.Color();
 return (color,exposure,scree,sandstone,grain)=>{
  stone.copy(exposed).lerp(shale,smooth(.21,.75,grain*.49+(1-sandstone)*.51)*.88);
  color.lerp(stone,exposure*.91);
  color.lerp(fragment,scree*.62);
  return Math.min(1,mix(scree*.47,1,exposure));
 };
}

const cuts=[
 [275,21,260,-61,4.2,1.29,.13],
 [283,10,266,-69,4.9,1.85,.73],
 [294,-5,279,-80,6.4,2.52,1.21],
 [308,-31,286,-87,5.4,1.94,1.75],
];
const upperCuts=[
 [775,127,775,45,5.3,1.93,.37],
 [786,129,788,38,5.1,2.48,.89],
 [771,25,784,-35,4.9,1.63,1.59],
];
const section=[
 [-.57,-.24],[-.30,-.19],[-.12,.12],[.00,.84],[.15,1.0],[.33,.91],[.47,.47],[.63,-.22],
];

/**
 * The exposed flysch face has finer geometry than the inland height field.
 * Packets feather below the same visible slope at their ends and interruptions.
 * Use the rock map and distance atmosphere already assigned to the ground.
 */
export function buildGinestreCutFaces(T,group,ground,material,distance,{low=false,grand=false,width=6.2}={}){
 const position=[],colors=[],habitat=[],uv=[],index=[];
 const sand=new T.Color(0xa08c76),seam=new T.Color(0x686050);
 const fill=new T.Color(),tone=new T.Color(),surface={};
 for(const [ax,az,bx,bz,breadth,relief,seed] of grand?upperCuts:cuts){
  const length=Math.hypot(bx-ax,bz-az),sx=(bz-az)/length,sz=(ax-bx)/length;
  const rows=Math.ceil(length/(low?3.08:1.78)),N=section.length;
  let previous=-1;
  for(let i=0;i<=rows;i++){
   const t=i/rows,along=t*length;
   const x=ax+(bx-ax)*t,z=az+(bz-az)*t;
   if(distance(x,z)<width+11+breadth*.7){previous=-1;continue;}
   const pinch=smooth(-.03,.21,t)*(1-smooth(.73,1.0,t));
   const joint=1-.79*smooth(.40,.94,.5+.5*Math.sin(t*24.3+seed));
   const bend=1.19*Math.sin(t*8.7+seed)+.47*Math.sin(t*25.7+seed*2.0);
   const asymmetry=.75+.38*Math.cos(t*6.1+seed);
   const a=position.length/3;
   for(const [span,step] of section){
    const across=span*breadth*asymmetry+bend,px=x+sx*across,pz=z+sz*across;
    ground(px,pz,surface);
    const lip=relief*pinch*joint;
    const dy=-.18+lip*Math.max(0,step)-.14*(1-pinch);
    position.push(px,surface.y+dy,pz);
    uv.push(px*.17+pz*.014,pz*.17+(surface.y+dy)*.14);
    const exposed=pinch*joint*smooth(.0,.43,step);
    habitat.push(.27+.69*exposed,surface.hab);
    fill.copy(seam).lerp(sand,smooth(.29,.56,span+.33+.08*Math.sin(along*.28+seed)));
    tone.setRGB(surface.r,surface.g,surface.b).lerp(fill,exposed*.85);
    colors.push(tone.r,tone.g,tone.b);
   }
   if(previous>=0)for(let j=0;j<N-1;j++){
    const a0=previous+j,b0=a+j;
    index.push(a0,b0,a0+1,b0,b0+1,a0+1);
   }
   previous=a;
  }
 }
 if(!index.length)return;
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setAttribute('coastalHabitat',new T.Float32BufferAttribute(habitat,2));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(index);
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Ginestre / recessed shale and connected sandstone ledges';
 mesh.receiveShadow=true;
 group.add(mesh);
 if(grand)buildArcadeRidgeRock(T,group,ground,material,distance,{low});
}
