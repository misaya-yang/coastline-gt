// Lowland summer channels in the game coordinate system (x,z in metres,
// half bankfull width, water surface level). Drawn against the assembled
// elevation survey. No real road position or vehicle track is used as a
// water axis. Both road layouts drain into the same Kaidu valley.
const grand=[
 // Westward overflow through the inner pasture below the bridge.
 [[38,404,11,26.4],[-44,421,18,26.1],[-122,406,26,25.8],[-192,370,32,25.5],
  [-267,383,22,25.1],[-321,362,28,24.8],[-349,313,21,24.3],[-332,255,22,23.9],
  [-348,203,34,23.5],[-326,148,20,22.9],[-270,119,23,22.4],[-246,71,27,21.7],
  [-256,18,12,20.7]],
 [[-128,403,12,25.8],[-182,338,19,25.34],[-245,322,12,25.1],
  [-296,331,16,24.8],[-335,330,9,24.58]],
 // North braid, separated by a low gravel island, fans into a closed bend.
 [[-110,290,9,25.2],[-54,247,24,25.0],[6,249,29,24.7],[45,219,19,24.4],
  [24,158,19,24.1],[-37,145,30,23.8],[-73,89,30,23.4],[-44,40,21,23.1],
  [4,13,25,22.9],[13,-60,33,22.6],[-51,-116,28,22.3],[-40,-174,16,22.1],
  [42,-199,24,21.9],[96,-160,27,21.7],[114,-100,9,21.5]],
 [[-57,240,10,25.0],[-19,200,14,24.6],[-10,167,11,24.2],[-34,144,10,23.82]],
 // The open alluvial wash below the high gravel traverse and the edge
 // of the eastern bench. Multiple mouths rejoin below the mid-channel bars.
 [[715,-93,11,25.25],[672,-47,20,24.98],[614,-59,27,24.7],[554,-27,24,24.3],
  [538,38,39,23.9],[566,110,21,23.5],[559,158,23,23.1],[612,202,33,22.72],
  [704,206,27,22.4],[762,249,31,22.05],[831,237,21,21.62],[875,190,30,21.17],
  [855,135,29,20.84],[906,90,19,20.49],[993,94,24,20.18],[1064,42,15,19.88]],
 [[578,-49,13,24.45],[632,15,21,24.13],[628,84,22,23.65],
  [674,122,17,23.15],[668,166,13,22.81],[634,201,10,22.65]],
 // A backwater parallel to the inside reach of the upper floodplain.
 [[314,809,15,29.6],[373,764,20,29.35],[423,752,30,28.61],[464,703,21,27.83],
  [461,645,25,27.11],[403,618,22,26.32],[346,568,31,25.89],[333,515,27,25.6],
  [268,492,14,25.44],[228,509,16,25.37],[200,487,10,25.31]],
 // The western braid drains through the embayed lower shelf below the turn.
 [[-625,75,16,25.2],[-588,106,32,24.97],[-563,165,21,24.55],[-495,173,22,24.12],
  [-449,202,26,23.75],[-438,260,9,23.56]],
 // Very shallow relict bed below the western divide.
 [[163,-521,10,25.6],[116,-466,27,25.3],[34,-448,30,25.0],[-15,-377,19,24.7],
  [30,-321,22,24.4],[89,-333,30,24.1],[125,-300,19,23.8],[95,-261,10,23.6]],
];
const classic=[
 [[-395,-420,11,19.5],[-457,-389,21,19.35],[-497,-320,22,19.2],
  [-469,-273,28,19.05],[-445,-223,22,18.9],[-471,-182,13,18.7]],
 [[-424,-74,13,18.6],[-473,-40,28,18.52],[-451,32,24,18.4],[-428,83,20,18.15],[-470,127,10,17.94]],
 [[-266,-67,11,18.02],[-289,-135,23,17.92],[-318,-204,21,17.85],[-300,-255,22,17.77],
  [-245,-260,28,17.69],[-182,-219,18,17.60],[-114,-239,29,17.49],[-64,-218,14,17.41],
  [-78,-142,25,17.32],[-136,-109,18,17.22],[-199,-127,10,17.13]],
 [[-190,-221,9,17.62],[-136,-176,15,17.51],[-107,-132,10,17.3]],
 [[-258,238,8,16.7],[-231,280,19,16.4],[-167,281,23,16.1],[-133,247,16,15.8],
  [-80,246,18,15.54],[-65,313,19,15.35],[-98,362,17,15.11],[-69,419,10,14.86]],
 [[-96,77,8,15.1],[-84,113,14,14.95],[-34,124,18,14.81],[16,83,19,14.65],
  [57,103,23,14.42],[47,155,17,14.16],[84,196,15,13.98],[114,175,9,13.87]],
];
const mix=(x,y,t)=>x+t*(y-x);
const clamp=v=>Math.max(0,Math.min(v,1));
function step(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
const cell=48,key=(i,j)=>i+128*j;
function channel(knots){
 const line=[];
 for(let i=1;i<knots.length;i++){
  const a=knots[i-1],b=knots[i],p=knots[i-2]??a,q=knots[i+1]??b;
  const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/5.5);
  for(let j=0;j<n;j++){
   const t=j/n,stop=i-1+t;
   const interpolate=c=>a[c]+.5*t*(b[c]-p[c]+t*(2*p[c]-5*a[c]+4*b[c]-q[c]+
    t*(3*(a[c]-b[c])+q[c]-p[c])));
   line.push({x:interpolate(0),z:interpolate(1),width:interpolate(2),
    y:mix(a[3],b[3],t),flow:step(0,.9,Math.min(stop,knots.length-1-stop))});
  }
 }
 const edges=[];
 for(const [i,p] of line.entries()){
  const a=line[i-1]||p,b=line[i+1]||p;
  const d=Math.hypot(b.x-a.x,b.z-a.z);
  p.dx=(a.z-b.z)/d;p.dz=(b.x-a.x)/d;
  if(i)edges.push({a,p,x:p.x-a.x,z:p.z-a.z});
 }
 return {line,edges};
}

// Group segments in map coordinates once. The terrain, the flood mask and
// the plants query the same cross sections, never the centreline camera.
export function floodplainBelt(track){
 const channels=(track.layout==='grand'?grand:classic).map(channel),cells=new Map();
 for(const {edges} of channels)for(const edge of edges){
  const {p,a,x,z}=edge;
  edge.inverse=1/(x*x+z*z);
  const w=Math.max(a.width,p.width)*2.25;
  for(let i=Math.floor((Math.min(a.x,p.x)-w)/cell);i<=Math.floor((Math.max(a.x,p.x)+w)/cell);i++){
   for(let j=Math.floor((Math.min(a.z,p.z)-w)/cell);j<=Math.floor((Math.max(a.z,p.z)+w)/cell);j++){
    const k=key(i,j);
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(edge);
   }
  }
 }
 function grade(x,z,y,margin,out){
  out.inundation=0;
  if(!margin)return;
  const bucket=cells.get(key(Math.floor(x/cell),Math.floor(z/cell)));
  if(!bucket)return;
  let closest=2.25**2,section,s,across;
  for(const edge of bucket){
   const u=x-edge.a.x,v=z-edge.a.z;
   const t=clamp((u*edge.x+v*edge.z)*edge.inverse);
   const r=mix(edge.a.width,edge.p.width,t);
   const d=((u-t*edge.x)**2+(v-t*edge.z)**2)/(r*r);
   if(d>=closest)continue;
   closest=d;section=edge;s=t;across=(edge.x*v-edge.z*u)*Math.sqrt(edge.inverse)/r;
  }
  if(!section)return;
  const {a,p}=section,stage=mix(a.y,p.y,s),flow=mix(a.flow,p.flow,s);
  const side=Math.sqrt(closest),lip=.09*Math.sin(.16*x+.28*z)+.12*Math.cos(.23*x-.13*z);
  const inside=step(.08,.64,across)*step(1.21,.64,side);
  const shoal=1.20*inside*(.61+.37*Math.sin(.059*x+.11*z));
  const depth=1.68-2.52*step(.32,1.32,side+.12*lip)-shoal-lip-.48*step(1.18,1.94,side);
  const change=margin*flow*(1-step(1.16,2.25,side));
  const sill=stage-depth;
  const dy=change*Math.max(-10,Math.min(2.35,sill-y));
  const edge=change*(1-step(.1,1.6,Math.abs(depth)));
  out.delta+=dy;
  out.inundation=change*Math.max(0,stage-y-dy);
  out.riparian=Math.max(out.riparian,edge);
  out.meadowMud=Math.max(out.meadowMud,change*step(-.88,.5,depth));
  out.damp=Math.max(out.damp,change*.78);
  out.meadowCover=Math.max(out.meadowCover,edge*step(.25,-.38,depth));
  out.meadowSilt=Math.max(out.meadowSilt,edge*(.54+.36*inside));
  out.meadowReeds=Math.max(out.meadowReeds,edge*(1-.59*inside));
 }
 return {grade,lines:channels.map(q=>q.line)};
}
