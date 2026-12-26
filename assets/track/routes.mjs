import {yunlingRoute} from './yunling/route.mjs';

// Authored original regional closed ribbons (metres, world XYZ). They are not
// scaled copies of the coast and do not share a camera path. Negative/positive Z
// are arbitrary course-local coordinates. No external services or runtime imports.
export const courses=Object.freeze({
 yunling:yunlingRoute,
 bayin:{
  // Fictional, manually authored closed course inspired by the Bayinbuluke steppe.
  // Plateau acceleration -> meandering tributary -> unpaved fan -> gorge switches -> high ridge return.
  name:'Bayinbuluke Sky Loop',localName:'巴音布鲁克 · 天境环线',region:'天山 / BAYIN',route:'草原环线',km:'天境  07',
  places:['金草滩','九曲河谷','河床碎石','红石峡','天山脊线'],boards:['九曲河谷','河床碎石','天山脊线'],start:'草原起点',code:'BY07',seed:75249,
  sectionNames:['河谷变向','碎石双弯','峡谷回头弯'],
  points:[[-381,22,-302],[-371,22,-153],[-358,24,-12],[-334,29,98],[-286,29,178],[-224,24,213],[-177,19,213],[-135,16,184],[-92,14,168],[-51,13,183],[-16,13,222],[-29,14,263],[-13,16,300],[35,20,324],[101,25,317],[150,30,285],[181,32,226],[167,33,174],[128,34,151],[109,35,116],[126,39,85],[188,45,80],[220,50,58],[221,52,33],[195,54,12],[151,57,-2],[138,61,-28],[163,65,-49],[237,68,-59],[283,72,-87],[294,75,-128],[271,77,-150],[242,76,-157],[232,73,-181],[252,69,-206],[288,65,-229],[307,61,-274],[279,56,-310],[212,53,-314],[148,48,-296],[76,43,-315],[19,39,-348],[-55,35,-367],[-123,32,-356],[-188,28,-328],[-253,26,-341],[-308,25,-366],[-356,23,-355]]
 },
 akina:{
  // Original fictional loop inspired by Japanese mountain roads, not surveyed real-road data.
  // Five alternating hairpins descend the interior; the outer ridge climbs back without crossings.
  name:'Akina Night Pass',localName:'秋名山 · 夜峠',region:'群馬 / AKINA',route:'峠道 12',km:'峠  12',
  places:['頂上茶屋','第一折返','五連ヘアピン','谷底橋','高根展望台'],boards:['峠の頂上','五連ヘアピン','谷底橋'],start:'頂上 START',code:'AK12',seed:12517,
  sectionNames:['五连发夹 · 前段','五连发夹 · 尾段','东岭回山'],
  points:[[-310,117,289],[-260,115,287],[-135,112,280],[-25,107,274],[87,103,268],[145,100,254],[159,98,235],[150,96,218],[119,94,210],[18,90,208],[-83,87,200],[-145,84,189],[-163,82,170],[-155,80,151],[-120,78,141],[-35,75,138],[70,71,132],[122,69,122],[138,67,104],[127,65,84],[94,63,76],[17,60,72],[-84,57,64],[-147,54,53],[-166,52,33],[-156,50,14],[-119,48,7],[-17,45,4],[80,42,-4],[139,40,-15],[154,38,-35],[143,36,-56],[107,34,-62],[13,31,-68],[-74,28,-84],[-121,25,-109],[-130,23,-139],[-111,21,-165],[-55,19,-186],[37,17,-220],[123,15,-260],[215,15,-284],[278,17,-273],[331,21,-238],[365,30,-158],[331,37,-80],[326,43,-35],[355,50,10],[397,60,64],[391,69,128],[346,79,194],[339,87,252],[365,96,309],[340,105,361],[271,112,383],[183,117,374],[94,121,387],[17,125,402],[-81,127,400],[-167,128,377],[-236,126,389],[-309,123,369],[-343,120,332],[-339,118,304]]
 },
 alpine:{
  name:'Col des Aiguilles',localName:'针峰山口',region:'HAUTES ALPES',route:'D 903',km:'COL  903',
  places:['Lac Bleu','La Combe','Les Épingles','Refuge Nord','Les Aiguilles'],
  boards:['LAC BLEU','LE REFUGE','COL 903'],start:'DÉPART',code:'D903',seed:16063,
  sectionNames:['北坡折返','雪岭长弯','南麓连弯'],
  points:[[-255,15,-215],[-253,19,-125],[-245,27,-27],[-207,34,51],[-195,43,117],[-219,49,185],[-252,53,216],[-253,55,243],[-228,54,257],[-194,53,235],[-136,53,152],[-108,55,147],[-88,58,165],[-92,63,209],[-119,71,281],[-107,77,332],[-54,83,362],[12,81,346],[53,77,301],[58,69,240],[84,62,195],[149,55,169],[215,49,146],[254,43,87],[247,38,4],[183,34,-67],[156,30,-130],[182,24,-210],[174,20,-272],[129,16,-318],[40,11,-333],[-40,12,-295],[-105,12,-291],[-186,10,-311],[-235,12,-277]]
 },
 desert:{
  name:'Red Mesa Run',localName:'赤岩台地',region:'RED MESA COUNTY',route:'SR 66',km:'MILE  66',
  places:['Salt Pan','Twin Buttes','Dry Wash','Mesa Steps','Coyote Flats'],
  boards:['SALT PAN','DRY WASH','RED MESA'],start:'START',code:'SR66',seed:66673,
  sectionNames:['北台地大弯','干河折返','南坡盲弯'],
  points:[[-303,10,-170],[-302,9,-18],[-295,10,120],[-279,11,253],[-242,14,335],[-161,19,390],[-64,23,386],[15,28,340],[55,33,264],[40,36,201],[-14,36,162],[-37,34,124],[-17,32,92],[22,30,98],[84,32,139],[150,36,147],[243,35,100],[296,32,44],[309,30,-36],[280,23,-112],[205,15,-184],[127,10,-242],[114,9,-290],[65,10,-340],[-33,11,-362],[-120,13,-350],[-201,10,-293],[-261,10,-268],[-296,10,-230]]
 },
 city:{
  name:'Port Meridian',localName:'子午港区',region:'MERIDIAN DOCKS',route:'DOCK 09',km:'PORT  09',
  places:['Wharf Gate','Cold Storage','Exchange','Pier Three','Foundry'],
  boards:['DRY DOCK','EXCHANGE','PIER 03'],start:'GRID',code:'P09',seed:37867,
  sectionNames:['码头折线','仓库直角弯','货站街角'],
  points:[[-254,3,-160],[-254,3,-58],[-254,4,95],[-253,4,136],[-248,4,155],[-231,4,164],[-146,4,164],[-127,4,173],[-120,5,196],[-120,6,269],[-111,6,299],[-88,6,307],[55,5,307],[112,4,306],[133,4,297],[144,4,276],[144,4,213],[152,4,191],[174,4,181],[214,4,181],[235,3,170],[245,3,146],[246,3,-39],[246,3,-138],[237,3,-161],[215,3,-171],[103,3,-171],[81,3,-180],[70,3,-202],[70,3,-256],[58,3,-279],[32,3,-286],[-51,3,-286],[-73,3,-277],[-85,3,-253],[-91,3,-227],[-107,3,-213],[-170,3,-211],[-217,3,-209],[-241,3,-202],[-252,3,-184]]
 },
 forest:{
  name:'Alder Mill',localName:'桤木林场',region:'NORTH CASCADES',route:'NF 17',km:'NF  17',
  places:['Alder Creek','Old Mill','Fox Hollow','Log Yard','Fern Ridge'],
  boards:['ALDER CREEK','SAWMILL','FERN RIDGE'],start:'START',code:'NF17',seed:85133,
  sectionNames:['北林连弯','溪谷转向','南岭长弯'],
  points:[[-198,12,-203],[-213,13,-112],[-196,17,-48],[-149,23,8],[-149,27,58],[-197,31,111],[-214,35,158],[-186,40,202],[-131,43,225],[-106,45,257],[-111,46,299],[-78,43,332],[-22,38,332],[33,33,302],[37,29,253],[12,28,213],[16,25,174],[54,22,159],[104,19,177],[163,18,188],[214,15,154],[232,15,96],[212,17,49],[170,20,10],[177,24,-37],[223,26,-74],[249,25,-129],[238,24,-187],[197,21,-234],[134,18,-252],[69,15,-238],[4,12,-249],[-51,10,-305],[-106,9,-318],[-162,11,-283]]
 }
});
const arc=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Choose actual local extrema of integrated corner angle from each course's
// as-built spline, favouring different sectors; not hard-coded coast distances.
export function makeSections(track,meta){
 const {length:L,sample}=track,ids=['coastal','ridge','hairpin'];
 const bands=[[.13,.34],[.42,.63],[.69,.92]];
 return bands.map(([a,b],i)=>{
  const span=meta.practice?.[ids[i]];
  if(span)return Object.freeze({id:ids[i],name:meta.sectionNames[i],...span});
  let apex=L*a,max=-Infinity;
  for(let s=L*a;s<=L*b;s+=2){const v=Math.abs(arc(sample(s+21).yaw-sample(s-21).yaw))+.35*Math.abs(arc(sample(s+42).yaw-sample(s-42).yaw));if(v>max){max=v;apex=s;}}
  apex=Math.round(apex);return Object.freeze({id:ids[i],name:meta.sectionNames[i],start:apex-87,apex,end:apex+74});
 });
}

// One survey frame drives the valley shape, river mesh and bridge deck. Local axis is
// approximately transverse at the road crossing; the tributary follows its own slope.
const riverCache=new WeakMap();
export function bayinRiverFrame(track){
 if(riverCache.has(track))return riverCache.get(track);
 const station=.171*track.length,p=track.sample(station),a=p.yaw+Math.PI*.5,sn=Math.sin(a),cs=Math.cos(a);
 const axis=u=>9*Math.sin(u/33)+3.4*Math.sin(u/87),WIDTH=u=>8.8+2.4*Math.sin(.017*u+.5)+.9*Math.sin(.043*u-.3);
 const waterLevel=u=>p.y-2.75-.0085*u;
 const world=(u,d=0)=>{const v=axis(u)+d;return [p.x+sn*u+cs*v,p.z+cs*u-sn*v];};
 const at=(x,z)=>{const dx=x-p.x,dz=z-p.z,u=dx*sn+dz*cs,v=dx*cs-dz*sn;return {u,d:v-axis(u),width:WIDTH(u),wy:waterLevel(u)};};
 const frame={p,station,world,at,waterLevel,width:WIDTH};riverCache.set(track,frame);return frame;
}
