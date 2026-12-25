// Two folded spurs beyond the aqueduct, both cut by the same side valley.
// Coordinate windows are in metres and end outside the paved road envelope.
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
const bell=(value,width)=>Math.exp(-((value/width)**2));
const folds=[
 // crest x/z, asymmetric face/back widths, strike extent, crest relief, dip
 [691,363,28,44,54,20,.22],
 [799,348,35,67,83,25,-.17],
];

export function arcadeRidgeHeight(x,z,roadDistance) {
 if(x<632||x>920||z<249||z>467||roadDistance<19)return 0;
 const safety=smooth(19,32,roadDistance);
 const boundary=smooth(632,659,x)*(1-smooth(861,920,x))*smooth(249,280,z)*(1-smooth(440,467,z));
 const drainage=bell(x-(738+.40*(z-360)),17)*bell(z-376,57)*7.3;
 let lift=0;
 for(const [cx,cz,front,back,span,rise,dip] of folds){
  const along=z-cz;
  const fault=2.4*Math.sin(along*.098)+.92*Math.sin(along*.244+cx);
  const cross=x-cx-dip*along-fault;
  const strike=bell(along,span)*(.90+.10*Math.cos(.126*along+cx));
  const undercut=bell(cross+front*.54,front*.29)*(.53+.47*Math.sin(.24*along+cx)**2);
  const roundedTop=bell(cross,cross<0?front:back);
  lift+=strike*(rise*roundedTop*(.94+.06*roundedTop)-3.9*undercut);
 }
 return safety*boundary*(lift-drainage);
}

const exposures=[
 // Finite rock packets follow the actual crests, breaking at shale joints.
 [675,347,686,367,8.7,2.8,.55],
 [680,370,695,395,8.0,2.6,1.67],
 [779,302,794,329,11.7,4.6,2.34],
 [790,331,797,361,9.8,4.0,.93],
 [792,361,800,385,9.0,3.4,1.83],
];
const section=[[-.65,-.26],[-.45,-.15],[-.30,.08],[-.27,.52],[-.17,.57],[-.11,.49],
 [-.08,.83],[.03,1.0],[.20,.78],[.32,.83],[.49,.21],[.65,-.23]];

export function buildArcadeRidgeRock(T,root,ground,material,distance,{low}) {
 const positions=[],indices=[],colors=[],uv=[],habitat=[];
 const rock=new T.Color(0x817d70),shale=new T.Color(0x554f47),tone=new T.Color();
 const surface={};
 for(const [ax,az,bx,bz,width,height,seed] of exposures){
  const length=Math.hypot(bx-ax,bz-az),nx=(bz-az)/length,nz=(ax-bx)/length;
  const rows=Math.ceil(length/(low?2.4:1.25)),columns=section.length;
  for(let i=0;i<=rows;i++){
   const t=i/rows,along=t*length,x=ax+(bx-ax)*t,z=az+(bz-az)*t;
   const pinch=smooth(0,.20,t)*(1-smooth(.76,1,t));
   const crack=.61*Math.sin(along*.61+seed)+.28*Math.sin(along*1.24+seed);
   const seam=smooth(.26,.84,crack),lift=height*pinch*(1-.75*seam);
   const bend=1.25*Math.sin(along*.14+seed)+.53*Math.cos(along*.53+seed);
   const first=positions.length/3;
   for(let j=0;j<columns;j++){
    const [across,profile]=section[j];
    const off=width*across+bend+.43*Math.sin(along*.81+j*.71+seed);
    const px=x+nx*off,pz=z+nz*off;
    ground(px,pz,surface);
    const safe=smooth(22,29,distance(px,pz));
    const y=surface.y-.24+Math.max(0,profile)*safe*lift;
    const bare=smooth(.025,.28,y-surface.y);
    positions.push(px,y,pz);
    uv.push(px*.17+pz*.014,pz*.17+y*.14);
    habitat.push(.32+.67*bare,surface.hab);
    const bedRock=(j===4||j===8)?.27:.71+.19*Math.sin(along*.37+j*.69);
    tone.copy(shale).lerp(rock,bedRock*(1-.34*seam));
    colors.push(tone.r,tone.g,tone.b);
    if(i===0||j===columns-1)continue;
    const a=first+j-columns,b=first+j;
    indices.push(a,b,a+1,b,b+1,a+1);
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setAttribute('coastalHabitat',new T.Float32BufferAttribute(habitat,2));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 const rockFace=new T.Mesh(geometry,material);
 rockFace.name='Ginestre / broken arcade ridge beds';
 rockFace.receiveShadow=true;
 root.add(rockFace);
}
