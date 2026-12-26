// Rounded cabin surfaces are lofted between sections measured in car metres.
function skin(T,kit,tag,rows,vertex,resolution=20,columns=12){
 const points=[],indices=[];
 const curves=Array.from({length:columns+1},(_,i)=>{
  const u=i/columns*2-1;
  return new T.CatmullRomCurve3(rows.map(row=>new T.Vector3(...vertex(row,u))),false,'centripetal');
 });
 for(let row=0;row<=resolution;row++){
  for(const curve of curves)points.push(...curve.getPoint(row/resolution).toArray());
  if(!row)continue;
  for(let col=0;col<columns;col++){
   const a=(row-1)*(columns+1)+col,b=a+columns+1;
   indices.push(a,b,a+1,b,b+1,a+1);
  }
 }
 kit.append(tag,points,indices,columns);
}

function upholstery(T,kit,side,exterior=false){
 const centre=side*.337;
 const sections=[[.379,.193,-.465,.052],[.449,.183,-.479,.063],[.568,.178,-.505,.071],
  [.704,.183,-.539,.059],[.821,.193,-.581,.042],[.904,.151,-.625,.015],
  [.951,.107,-.641,.008],[.982,.069,-.650,.002]];
 const point=([y,width,z,wing],u)=>[centre+u*width,y-.023*u*u,z+wing*Math.sqrt(Math.abs(u))];
 const back=([y,w,z,h],u)=>[centre+u*w,y-.023*u*u,z-.049+h*Math.sqrt(Math.abs(u))];
 skin(T,kit,'seat',sections,point,exterior?7:19,exterior?8:12);
 skin(T,kit,'seatEdge',sections,back,exterior?7:17,exterior?8:12);
 if(exterior){
  // Turn the rounded headrest over to meet the padded rear of the seat.
  skin(T,kit,'seatEdge',[[0],[.5],[1]],([f],u)=>{
   const [x,y,z]=point(sections.at(-1),u);
   return [x,y+.008*Math.sin(Math.PI*f),z-.049*f];
  },2,8);
 }
 for(const u of [-1,1]){
  const p=sections.map(row=>point(row,u));
  const a=p.flatMap(([x,y,z])=>[x,y,z,x,y,z-.049]),tri=[];
  for(let j=0;j<p.length-1;j++){const i=j*2;tri.push(i,i+1,i+2,i+1,i+3,i+2);}
  kit.append('seatEdge',a,tri,1);
  if(!exterior)kit.cord('piping',sections.map(row=>point(row,u*.67)),.0018);
 }
 if(exterior)return;
 for(const u of [-.49,-.24,0,.24,.49])kit.cord('seatEdge',sections.slice(0,6).map(row=>{
  const [x,y,z]=point(row,u);return [x,y,z+.0009];
 }),.0010);
 const bottom=[[-.491,.168,.354],[-.386,.195,.345],[-.25,.204,.347],[-.115,.194,.367],[-.034,.145,.361]];
 skin(T,kit,'seat',bottom,([z,w,y],u)=>[centre+u*w,y+.051*u*u,z-.025*u*u],14);
 skin(T,kit,'seatEdge',bottom,([z,w,y],u)=>[centre+u*w,y-.087,z-.025*u*u],12);
 for(const u of [-.65,.65])kit.cord('piping',bottom.map(([z,w,y])=>[centre+u*w,y+.051*u*u+.002,z-.025*u*u]),.0017);
}

function classicDash(T,kit){
 // The street-shell donor has no dashboard, tub, seat form or front bulkhead.
 // Close the cabin at the factory window-line and hide the exposed front tires.
 const rows=[[.871,.622],[.866,.502],[.863,.372],[.849,.290],[.820,.246],
  [.767,.235],[.705,.249],[.665,.287]];
 skin(T,kit,'upper',rows,([y,z],u)=>{
  const rake=Math.max(0,(z-.255)/(.622-.255));
  return [u*.691,y-.025*u*u,z-.031*u*u-.242*rake*Math.abs(u)**3];
 });
 skin(T,kit,'seatEdge',[[.714,.293],[.580,.422],[.394,.572],[.241,.59]],
  ([y,z],u)=>[u*.712,y-.004*u*u,z-.068*u*u],9,10);
}

const doors930=[[-.725,.728,.645],[-.470,.810,.713],[-.205,.819,.720],[.102,.819,.718],[.333,.785,.667]];
function classicDoor(T,kit,side){
 skin(T,kit,'seatEdge',doors930,([z,y,x],u)=>{
  const h=(u+1)*.5;return [side*(x-.031*(1-h)**3),.246+h*(y-.246),z];
 },12,6);
}

// Coastline GT original 930 fit, in metres. The donor's outward-facing
// undertray is at .231 m. The rear engine bay rises to .714 m behind the
// seats. Follow that section up to the sloping window's lower surround.
function classicTub(T,kit){
 skin(T,kit,'floor',[[.594,.247],[.18,.245],[-.43,.244],[-.668,.255],
  [-.711,.348],[-.782,.548],[-.856,.686],[-.922,.772]],
  ([z,y],u)=>[u*.683,y+.024*u*u,z],18,8);
 skin(T,kit,'upper',[[-.914,.758,.677],[-.945,.801,.669],[-1.02,.814,.654],
  [-1.26,.818,.625],[-1.435,.846,.571],[-1.542,.864,.502]],
  ([z,y,w],u)=>[w*u,y-.037*u*u,z+.052*u*u],12,12);
 for(const side of [-1,1]){
  skin(T,kit,'seat',[[.399,-.705,.244],[.485,-.713,.261],[.646,-.791,.276],
   [.768,-.855,.279],[.802,-.879,.273],[.808,-.914,.265],[.787,-.967,.256]],
   ([y,z,w],u)=>[side*(.288+u*w),y-.011*u*u,z+.022*u*u],11,8);
 }
}

// One opaque batch in the garage and exterior cameras. Reuse the driver
// view's sections without loading its controls, gauges or individual seams.
export function roadCabin930(T){
 const positions=[],indices=[],colors=[],uv=[];
 const tones={floor:0x292826,upper:0x373530,seat:0x50483f,seatEdge:0x302e28};
 const kit={append(tag,points,triangles,columns){
  const start=positions.length/3,rows=points.length/3/(columns+1)-1;
  const tone=new T.Color(tones[tag]);
  positions.push(...points);
  for(let i=0;i<points.length/3;i++){
   colors.push(tone.r,tone.g,tone.b);
   uv.push((i%(columns+1))/columns,Math.floor(i/(columns+1))/rows);
  }
  for(const i of triangles)indices.push(start+i);
 }};
 classicDash(T,kit);
 classicTub(T,kit);
 for(const side of [-1,1]){
  classicDoor(T,kit,side);
  upholstery(T,kit,side,true);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

// The original reflective island has no driver-facing casing or support.
// Fit a rubber rim to its tilted perimeter and take its joint to the header.
// It shares the cabin trim batch on both static and live mirror settings.
function mirror930(T,kit){
 const edge=[[-.0802,1.1419,.1772],[.0806,1.1477,.1930],[.0867,1.1465,.1937],
  [.0921,1.1429,.1947],[.0954,1.1373,.1958],[.1060,1.1033,.2014],[.1063,1.0984,.2021],
  [.1045,1.0959,.2021],[.0999,1.0946,.2019],[-.0972,1.0875,.1826],[-.1018,1.0885,.1820],
  [-.1036,1.0908,.1815],[-.1038,1.0956,.1810],[-.0947,1.1305,.1772],
  [-.0916,1.1360,.1770],[-.0865,1.1401,.1770]];
 const points=[.001,1.119,.209],faces=[],n=edge.length;
 for(const [sx,sy,d] of [[.995,.988,-.001],[1.036,1.11,-.002],[1.057,1.19,.002],[1.047,1.16,.014]]){
  const base=points.length/3;
  for(const [x,y,z] of edge)points.push(x*sx,1.118+(y-1.118)*sy,z+d);
  if(base>1)for(let i=0;i<n;i++){
   const a=base+i,b=base+(i+1)%n;
   faces.push(a-n,b-n,a,b-n,b,a);
  }
 }
 for(let i=0;i<n;i++)faces.push(0,3*n+i+1,3*n+(i+1)%n+1);
 kit.append('rim',points,faces);
 kit.solid('rim',new T.SphereGeometry(.013,12,8),.001,1.128,.204);
 kit.cord('rim',[[.001,1.128,.204],[0,1.165,.196],[0,1.188,.151],[0,1.210,.108]],.0085);
 kit.solid('rim',new T.BoxGeometry(.047,.014,.040),0,1.207,.108,.10);
}

export function classicTrim(T,kit) {
 mirror930(T,kit);
 classicDash(T,kit);
 classicTub(T,kit);
 const edge=Array.from({length:17},(_,i)=>-1+i/8);
 kit.cord('seatEdge',edge.map(u=>[u*.691,.766-.025*u*u,.234-.031*u*u]),.0084);
 kit.cord('rim',edge.map(u=>[u*.691,.715-.024*u*u,.244-.031*u*u]),.0029);
 kit.cord('rim',edge.map(u=>[u*.665,.868-.025*u*u,.613-.263*Math.abs(u)**3]),.009);
 for(const side of [-1,1]){
  const x=side*.292;
  for(let i=0;i<10;i++)kit.solid('rim',new T.BoxGeometry(.008,.002,.038),x+i*.009,.867,.475,-.1);
 }
 skin(T,kit,'headliner',[[-.822,1.178],[-.601,1.226],[-.328,1.233],[-.049,1.231],[.119,1.211]],
  ([z,y],u)=>[u*.557,y-.026*u*u,z-.04*u*u],9);
 for(const side of [-1,1]){
  classicDoor(T,kit,side);
  skin(T,kit,'door',doors930,([z,y,x],u)=>{
   const h=(u+1)*.5;return [side*(x-.021-.014*Math.sin(h*Math.PI)),.435+h*(y-.481),z];
  },14);
  kit.cord('upper',doors930.map(([z,y,x])=>[side*(x-.009),y-.030,z]),.013);
  kit.cord('seatEdge',[[side*.663,.632,-.434],[side*.681,.653,-.256],[side*.676,.647,-.048],
   [side*.647,.631,.058]],.024);
  kit.cord('rim',[[side*.667,.688,-.188],[side*.661,.695,-.108],[side*.669,.687,-.024]],.0056);
  kit.cord('headliner',[[side*.688,.851,.365],[side*.675,.899,.315],[side*.655,.949,.277],
   [side*.634,.999,.231],[side*.604,1.049,.192],[side*.582,1.101,.143],[side*.563,1.149,.086],
   [side*.528,1.197,.057],[side*.532,1.211,.002]],.021);
  kit.cord('seatEdge',[[side*.612,.801,-.548],[side*.584,.970,-.531],[side*.546,1.137,-.612],
   [side*.526,1.185,-.732]],.026);
  upholstery(T,kit,side);
 }
 kit.solid('floor',new T.BoxGeometry(.144,.111,.899),0,.260,-.030);
 const bellows=[new T.Vector2(.065,0),new T.Vector2(.062,.014),new T.Vector2(.047,.021),
  new T.Vector2(.052,.031),new T.Vector2(.038,.037),new T.Vector2(.041,.047),
  new T.Vector2(.026,.052),new T.Vector2(.027,.063),new T.Vector2(.016,.070),new T.Vector2(0,.072)];
 kit.solid('rim',new T.LatheGeometry(bellows,24),0,.308,.118);
 kit.solid('steel',new T.CylinderGeometry(.008,.010,.137,16),0,.429,.117);
 kit.solid('grip',new T.SphereGeometry(1,20,10).scale(.028,.027,.027),0,.502,.119);
 const radio=[[-.195,.127],[-.374,.142]];
 for(const [centre,w] of radio)kit.solid('rim',new T.BoxGeometry(w,.052,.021),centre,.749,.228);
 kit.solid('radio',new T.BoxGeometry(.079,.014,.003),-.192,.756,.214);
 for(const x of [-.243,-.140,-.410,-.322])kit.solid('steel',new T.CylinderGeometry(.009,.009,.011,18).rotateX(Math.PI/2),x,.743,.210);
 for(let i=0;i<7;i++)kit.solid('seatEdge',new T.BoxGeometry(.008,.007,.004),-.229+i*.012,.735,.213);
 for(const centre of [-.432,-.077,.558]){
  kit.solid('rim',new T.BoxGeometry(.096,.042,.011),centre,.808,.227);
  for(let j=0;j<4;j++)kit.solid('seatEdge',new T.BoxGeometry(.089,.002,.009),centre,.794+j*.008,.220);
 }
 for(const x of [.249,.332,.410]){
  kit.solid('rim',new T.BoxGeometry(.028,.062,.012),x,.305,.483,-.22);
  for(let j=0;j<3;j++)kit.solid('steel',new T.BoxGeometry(.023,.002,.001),x,.289+j*.014,.475);
 }
}

export function gt3Trim(T,kit){
 // Keep the donor's dash, door cards, seats and five recessed instrument
 // housings. Add the separate PCM display and the silver PDK control panel.
 const panel=[[.059,.523,.046],[.116,.541,.060],[.192,.577,.070],[.265,.612,.076],
  [.332,.663,.075],[.386,.711,.073],[.415,.748,.067]];
 skin(T,kit,'console',panel,([z,y,w],u)=>[u*w,y-.012*u*u,z],18);
 for(const side of [-1,1]){
  kit.cord('silver',panel.map(([z,y,w])=>[side*w*.92,y+.001,z]),.0031);
  for(let n=0;n<5;n++){
   const z=.147+.050*n,y=.558+.027*n;
   kit.solid('rim',new T.BoxGeometry(.028,.006,.027),side*.039,y,z,-.38);
   kit.solid('marks',new T.BoxGeometry(.010,.001,.002),side*.039,y+.004,z-.004);
  }
 }
 kit.solid('rim',new T.BoxGeometry(.060,.009,.100),0,.614,.243,-.38);
 kit.solid('grip',new T.SphereGeometry(1,22,12).scale(.022,.048,.022),0,.664,.248);
 kit.solid('silver',new T.BoxGeometry(.027,.019,.031),0,.682,.247,-.29);
 kit.solid('rim',new T.BoxGeometry(.247,.071,.010),0,.795,.407);
 kit.solid('display',new T.BoxGeometry(.212,.050,.003),0,.797,.400);
 // A vector map for the parked PCM panel, independent of the live TFT.
 for(const shift of [-.049,0,.053]){
  kit.cord('console',[[shift+.012,.774,.397],[shift,.791,.397],[shift+.013,.805,.397],
   [shift+.025,.820,.397]],.00075);
 }
 kit.cord('console',[[.100,.805,.397],[.053,.811,.397],[.023,.803,.397],[-.044,.805,.397],
  [-.071,.809,.397],[-.096,.815,.397]],.00065);
 kit.cord('radio',[[.092,.788,.397],[.064,.790,.397],[.042,.784,.397],[.010,.789,.397],
  [-.019,.784,.397],[-.064,.794,.397],[-.092,.790,.397]],.00078);
 for(const side of [-1,1]){
  const x=side*.071;
  kit.solid('rim',new T.BoxGeometry(.122,.028,.012),x,.844,.414);
  for(let i=0;i<4;i++)kit.solid('upper',new T.BoxGeometry(.111,.0017,.006),x,.836+i*.005,.405);
  const centre=side*.335;
  const panels=[
   [[.466,.095,-.257],[.494,.109,-.267],[.532,.111,-.289],[.570,.109,-.308]],
   [[.572,.108,-.309],[.606,.109,-.324],[.655,.109,-.343],[.692,.106,-.365]],
   [[.694,.104,-.365],[.731,.102,-.380],[.770,.103,-.399],[.815,.101,-.412],[.865,.092,-.422]],
  ];
  function insertPoint([y,w,z],u){
   return [centre+u*w,y-.012*u*u,z+.012*Math.cos(u*Math.PI*.5)**2];
  }
  for(const panel of panels){
   skin(T,kit,'microsuede',panel,insertPoint,8,8);
   for(const u of [-.95,.95])kit.cord('thread',panel.map(row=>{
    const [x,y,z]=insertPoint(row,u);return [x,y,z+.0018];
   }),.0010);
  }
 }
}
