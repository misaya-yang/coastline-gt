// Reuse the measured Coast Land Rocks 02 surface along selected beds on
// the Levante promontory. These are metres of ledge, arranged along two
// tilted packets, with breaks where the scree reaches the water.
const profiles=[
 [[-230,543],[-238,548],[-245,552],[-255,559],[-266,564],[-275,568],[-288,574]],
 [[-255,583],[-262,585],[-271,589],[-281,595],[-294,601],[-306,607],[-318,615]],
 [[-325,657],[-335,657],[-342,664],[-355,672],[-362,678],[-372,682]],
];

export function seatGinestreCapeLedges(T,capes,track,ground,add,{low=false,level=-17}={}) {
 const cape=capes.find(mesh=>mesh.userData.geography==='survey-coastal-chain-levante');
 if(!cape)return;
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
 for(const [i,bed] of profiles.entries()){
  for(const [j,[x,z]] of bed.entries()){
   if(low&&j%2!==0||Math.abs(track.project(x,z).lateral)<track.width+26)continue;
   ray.ray.origin.set(x,170,z);
   const hit=ray.intersectObject(cape,false)[0];
   if(!hit||!hit.normal||hit.point.y<Math.max(level+7,ground(x,z)-.1))continue;
   const relief=.5+.5*Math.sin(x*.119+z*.033);
   const tilt=-1.04+.18*Math.sin(j*.46+i);
   add(hit.point,hit.normal,tilt,1.34+.38*relief,1.30+.44*relief,1.15+.34*relief,
    .51+.09*relief,.79+.07*relief);
  }
 }
}

const roadBeds=[
 [[273,24],[273,17],[272,9],[271,2],[269,-6],[268,-13],[270,-20]],
 [[288,4],[286,-6],[285,-14],[284,-23],[281,-33],[281,-43]],
 [[260,-45],[260,-53],[262,-60],[264,-67],[263,-75]],
 [[270,-299],[265,-303],[260,-309],[256,-315],[251,-320]],
];
const upperRoadBeds=[
 [[774,143],[776,133],[774,124],[776,111],[771,102]],
 [[769,40],[768,32],[770,22],[776,12],[778,3]],
 [[511,-510],[514,-522],[517,-532],[521,-542],[525,-554]],
];

export function seatGinestreRoadLedges(track,ground,accept,add,{low=false,grand=false}={}) {
 for(const [i,bed] of (grand?upperRoadBeds:roadBeds).entries()){
  for(const [j,[x,z]] of bed.entries()){
   const h=ground(x,z),d=Math.abs(track.project(x,z).lateral);
   if(d<track.width+13||j%3!==i%3||low&&j%2!==0||!accept(x,z,3.0))continue;
   const grade=Math.hypot(ground(x+2,z)-h,ground(x,z+2)-h)*.5;
   if(grade<.29||grade>.99)continue;
   const relief=.5+.5*Math.sin(x*.119+z*.033);
   add(x,z,-.88-i*.11+.24*relief,.60+.22*relief,.66+.42*relief,
    .50+.19*relief,.28+.13*relief,.68+.09*relief);
  }
 }
}
