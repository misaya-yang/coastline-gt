// Vegetation follows cuts, orchard boundaries and saline pockets. The broad
// intervals describe habitat, not individual tree positions. Gaps preserve
// the stop, Casa landing, boat ramp, lighthouse, church and aqueduct.
const exposed=[
 [22,60,-1,22,32], [94,174,-1,14,27], [200,258,-1,15,29],
 [299,421,-1,15,27], [506,567,-1,13,25],
];
const approaches=[
 [15,56,1,15,27], [108,219,1,11,21], [216,335,1,15,27],
 [322,403,1,14,26], [463,585,1,13,23],
];
const classic=[
 [612,755,-1,13,24], [677,812,1,13,24], [850,969,1,12,28],
 [1028,1097,-1,16,25], [1125,1254,-1,12,27], [1165,1252,1,12,24],
];
const grand=[
 [667,829,-1,15,24], [898,1182,1,12,20], [1224,1490,-1,13,27],
 [1530,1778,1,13,24], [1813,2084,-1,11,21], [2026,2240,1,13,25],
 [2248,2490,-1,14,23], [2525,2690,1,12,26], [2695,2831,-1,12,25],
 [2755,3025,1,13,29], [2836,3112,-1,12,23], [3030,3280,1,12,23],
 [3196,3426,-1,13,22], [3487,3705,1,14,26], [3612,3754,-1,14,27],
 [3864,4057,-1,13,25], [3971,4269,1,12,28], [4152,4394,-1,13,23],
 [4336,4618,1,12,23], [4552,4924,-1,11,25], [4820,5176,1,12,23],
 [5094,5425,-1,14,27], [5317,5724,1,12,25], [5402,5650,-1,12,22],
 [5673,5957,-1,13,27], [5815,6176,1,12,25], [6094,6206,-1,12,21],
 [6226,6437,1,11,21], [6380,6521,-1,12,26], [6509,6691,1,12,25],
];

function random(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// Rooted Bermuda grass grades into taller mastic on the sheltered side of a
// rock or terrace. Reuse the shared Ginestre plant bins and geometry levels.
// A whole clump shares a wind direction and a colour zone, not a uniform grid.
export function coastalSuccession(track,surface,accept,low,crowded){
 const planted=[];
 for(const belt of [...exposed,...approaches,...(track.layout==='grand'?grand:classic)]){
  const [start,end,side,inner,outer]=belt;
  const salt=exposed.includes(belt),next=random(start*987967+side*231);
  for(let focus=start+next()*11;focus<end;focus+=12+next()*23){
   const reach=7+next()*14,step=inner+next()*(outer-inner-3),depth=3.5+next()*4;
   const tilt=next()*.71-.36,lush=next(),hue=next();
   const roots=6+Math.floor(7*lush);

   for(let i=0;i<roots+12;i++){
    const f=2*next()-1;
    const s=focus+reach*f;
    const shrub=i<roots;
    const offset=step+Math.sin(f*2.6)*tilt*reach+(next()+next()-1)*depth;
    const d=side*(shrub?Math.max(inner,offset):Math.max(9.6,offset-3.7));
    const scale=shrub?(salt?2.49:3.65)*(.69+.52*next())*(1.08-.42*f*f):1.35+1.46*next();
    const form=Math.floor(next()*3),yaw=next()*6.28;
    const blend=hue*.64+next()*.36;
    const keep=next();
    if(s<=start||s>=end||Math.abs(d)>outer||low&&keep<(shrub?.28:.46))continue;
    const p=track.sample(s),x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
    const radius=scale*(shrub?.88:.56);
    if(!accept(x,z,2.1+radius))continue;
    const y=surface(x,z);
    const dx=(surface(x+.45,z)-surface(x-.45,z))/.90;
    const dz=(surface(x,z+.45)-surface(x,z-.45))/.90;
    if(!Number.isFinite(y)||y-p.y< -5||Math.hypot(dx,dz)>(shrub?.77:.54))continue;
    const type=shrub?'scrub':'turf';
    if(crowded(x,z,radius,type))continue;
    const colour=shrub?[.57+.29*blend,.62+.25*blend,.50+.22*blend]:
     [1.01-.24*blend,.81+.055*blend,.55+.12*blend];
    planted.push({s,x,y:y-.035,z,yaw,scale,form,type,colour,radius,dx,dz});
   }
  }
 }
 return planted;
}
