import {assembly} from './geometry.mjs';
import {MERIDIAN_BERTH,portConcreteFinish} from '../port-quay.mjs';

const yards=[
 {kind:'Cable and pipe inventory',s:187,d:19,width:11,length:28,range:150},
 {kind:'Reefer service rack',x:-274.1,z:62.5,y:MERIDIAN_BERTH.deck,yaw:0,width:4,length:19,pier:true,range:166},
 {kind:'Customs inspection apron',s:833,d:-20,width:9,length:16,range:177},
 {kind:'Exchange maintenance court',s:1293,d:20.6,width:10,length:25,range:162},
 {kind:'South Exchange utility yard',s:1608,d:-21,width:11,length:18,range:169},
 {kind:'Steam District pipe bedding and valve yard',s:1665,x:-3.6,z:-316.8,yaw:Math.PI/2,width:13.9,length:25.1,range:146},
 {kind:'South Exchange transformer exchange',s:1642,x:83.5,z:-352.8,yaw:-.33,width:11.5,length:17.6,range:182},
 {kind:'South Exchange returnable freight racks',s:1568,x:26.55,z:-227.75,yaw:0,width:11.2,length:17.8,range:141},
];
const dark=0x474e48,zinc=0x778077,oldIron=0x646158,ochre=0xa68d51;

function lane(k,at,width,length,palette) {
 const x=width/2;
 const P=(a,z)=>[a,at(a,z)+.026,z];
 for(let z=-length/2;z<length/2;z+=2.7) {
  const b=Math.min(z+2.676,length/2),tone=palette[Math.round((z+length/2)/2.7)%palette.length];
  k.face('concrete',tone,[P(-x,z),P(-x,b),P(x,b),P(x,z)]);
  for(const s of [-1,1]) {
   const u=(x-.22)*s;
   if(Math.round(z*10)%4===0)continue;
   k.face('paint',0x989065,[[u-.046,P(u,z)[1]+.013,z+.20],
    [u-.046,P(u,b)[1]+.013,b-.26],[u+.046,P(u,b)[1]+.013,b-.26],[u+.046,P(u,z)[1]+.013,z+.20]]);
  }
 }
}

function post(k,x,y,z,height) {
 k.slab('concrete',0x8c8576,[x,y+.074,z],[.36,.17,.36]);
 k.round('paint',ochre,[x,y+.10,z],[x,y+height,z],.067);
 k.round('steel',dark,[x,y+height-.23,z],[x,y+height-.12,z],.074);
}

function inventory(k,at,low){
 lane(k,at,9.5,28,[0x797367,0x827b6e,0x868173]);
 // Two rows of inventory remain separately accessible to a fork. Use
 // spools for cable and timber chocks for the long steel lengths.
 for(const [z,r,w,spin] of [[-9.8,.82,1.12,.09],[-6.3,1.08,.94,-.08],[4.1,.68,.89,.16],[6.9,.91,1.20,-.11]]) {
  const x=z<0?1.65:2.35,y=at(x,z)+r+.11;
  const end=f=>[x+f*Math.cos(spin),y,z+f*Math.sin(spin)];
  k.round('steel',0x373c39,end(-w*.44),end(w*.44),r*.74);
  for(const s of [-1,1]) {
   k.round('paint',s===1?0x95856a:0x776f59,end(s*w*.45),end(s*w*.53),r);
   k.round('steel',oldIron,end(s*w*.54),end(s*w*.60),r*.21);
  }
  for(const o of [-.45,.45])k.slab('paint',0x686053,[x,at(x,z+o)+.075,z+o],[w+.61,.15,.19]);
  if(!low)for(const f of [-.2,0,.18])k.round('steel',0x575852,end(f-.018),end(f+.018),r*.753);
 }
 for(const [x,z,length,tone] of [[-1.7,-3.9,6.48,0x6f756d],[-1.95,6.2,5.75,0x7d7569]]) {
  const y=at(x,z);
  for(const dz of [-length*.34,length*.36])k.slab('paint',0x6b6151,[x,y+.13,z+dz],[1.95,.26,.32]);
  for(let tier=0;tier<2;tier++)for(let j=0;j<4-tier;j++){
   const u=x+(j-1.5+tier*.5)*.36,h=y+.42+tier*.30;
   k.round('steel',tone,[u,h,z-length/2],[u,h,z+length/2],.168);
   k.round('steel',dark,[u,h,z-length/2-.015],[u,h,z-length/2],.094);
  }
 }
 // The stock shelter uses cantilever arms rather than stacked loose
 // materials. Leave a central aisle open to the berth's handling equipment.
 for(const z of [3.7,8.1,11.8]) {
  const x=-3.3,y=at(x,z);
  k.slab('concrete',0x847c6c,[x,y+.067,z],[.83,.21,.62]);
  k.beam('steel',0x636f66,[x,y+.19,z],[x,y+2.61,z],.147,.182);
  for(const h of [1.15,1.95]){
   k.beam('steel',0x788078,[x,y+h,z],[x+2.06,y+h+.08,z],.091,.143);
   k.beam('paint',ochre,[x+2.06,y+h+.08,z],[x+2.06,y+h+.26,z],.071);
  }
 }
 for(const [h,x,r] of [[1.29,-2.84,.107],[1.29,-2.47,.126],[2.08,-2.78,.085],[2.10,-1.98,.131]]){
  k.round('steel',0x65716c,[x,at(x,3.80)+h,3.43],[x,at(x,11.5)+h,12.18],r);
 }
 for(const x of [-4.55,4.65])for(const z of [-12.2,12.7])post(k,x,at(x,z),z,.86);
}

function reefer(k,at,low){
 lane(k,at,3.76,19,[0x8b8277,0x837d70]);
 for(const z of [-7.45,0,7.38]) {
  const y=at(0,z);
  k.slab('concrete',0x8f8877,[.79,y+.13,z],[.96,.26,.82]);
  k.beam('steel',oldIron,[.79,y+.18,z],[.79,y+1.93,z],.125,.153);
  k.slab('paint',0x69776e,[.58,y+1.38,z],[.45,.81,.91]);
  k.slab('steel',dark,[.303,y+1.35,z],[.077,.49,.61]);
  for(const a of [-.19,.19]) {
   k.round('paint',0x827868,[.23,y+1.28,z+a],[.29,y+1.28,z+a],.088);
   if(!low) {
    k.round('steel',dark,[.32,y+1.20,z+a],[.33,y+.46,z+a],.022);
    k.round('steel',dark,[.33,y+.46,z+a],[-.67,y+.18,z+a+.12],.022);
   }
  }
  post(k,-.55,y,z+.67,.84);
 }
 k.beam('steel',zinc,[.79,1.92,-8.26],[.79,1.92,8.23],.096,.108);
 for(const z of [-4.3,4.1])k.slab('steel',dark,[1.6,.045,z],[.31,.077,1.8]);
}

function cabinet(k,x,y,z,h,wide,tint) {
 k.slab('concrete',0x8d8475,[x,y+.083,z],[1.07,.19,wide+.15]);
 k.slab('paint',tint,[x,y+h*.50+.17,z],[.83,h,wide]);
 k.slab('steel',dark,[x-.43,y+h*.67,z],[.09,h*.31,wide*.58]);
 for(const d of [-.21,.18])k.slab('paint',zinc,[x-.485,y+h*.53,z+wide*d],[.071,.13,.047]);
}

function canopy(k,at,kind,low) {
 const inspection=kind===0,w=inspection?3.79:4.19,l=inspection?5.86:7.78;
 const x0=inspection?1.39:-1.05,top=inspection?3.37:3.04;
 const roof=x=>top+(x-x0)*.075;
 for(const x of [x0-w*.48,x0+w*.48])for(const z of [-l*.47,l*.47]) {
  const y=at(x,z);
  k.slab('concrete',0x8d8978,[x,y+.061,z],[.54,.27,.57]);
  k.beam('steel',0x56635a,[x,y+.17,z],[x,roof(x),z],.146,.173);
  k.beam('steel',0x6b7367,[x,roof(x)-.69,z],[x+(x<x0?.64:-.64),roof(x)-.064,z],.082);
 }
 k.slab('paint',0x777c72,[x0,roof(x0)+.084,0],[w+.49,.17,l+.52],[0,0,.075]);
 for(const z of [-l*.49,l*.49]) {
  k.beam('steel',zinc,[x0-w*.57,roof(x0-w*.57)+.038,z],[x0+w*.57,roof(x0+w*.57)+.038,z],.181);
 }
 if(!low)for(const z of [-l*.33,.03,l*.33])k.beam('steel',oldIron,[x0-w*.48,roof(x0-w*.48)-.022,z],[x0+w*.48,roof(x0+w*.48)-.022,z],.09);
 if(inspection){
  cabinet(k,2.43,at(2.43,-.75),-.75,1.71,1.32,0x738072);
  for(const z of [-1.9,1.33])k.slab('paint',0x88836c,[-.05,at(-.05,z)+.42,z],[.80,.73,1.14]);
 }else{
  for(const z of [-2.26,-.25,2.09]){
   const x=x0+.35,y=at(x,z);
   k.slab('paint',z<0?0x58675c:0x596259,[x,y+.51,z],[1.12,.93,1.63]);
   k.slab('steel',dark,[x,y+1.025,z],[1.21,.10,1.71],[.042,0,0]);
   for(const a of [-.43,.43])k.round('steel',oldIron,[x+a,y+.083,z-.69],[x+a,y+.083,z-.62],.112);
  }
  cabinet(k,2.79,at(2.79,4.78),4.78,1.36,1.57,0x72786d);
 }
}

function utility(k,at,low) {
 lane(k,at,10.4,18,[0x827d6e,0x79786d,0x898173]);
 const bend=-2.3,end=5.9;
 // Three parallel pipes reach the isolation hatch under an open frame.
 // Concrete bases follow the surveyed road apron.
 for(const z of [-5.95,-1.74,3.72,6.3]) {
  for(const x of [-3.98,-.74]){
   const y=at(x,z);
   k.slab('concrete',0x857f6e,[x,y+.083,z],[.59,.23,.64]);
   k.beam('steel',0x626a62,[x,y+.19,z],[x,3.22,z],.155,.176);
  }
  k.beam('steel',0x717567,[-4.33,3.17,z],[-.34,3.17,z],.189,.206);
 }
 for(const [x,r,tint] of [[-3.50,.188,0x85867b],[-2.44,.174,0x757e75],[-1.29,.264,0x877966]]) {
  k.round('steel',tint,[x,3.43,-6.44],[x,3.43,end],r);
  k.round('steel',tint,[x,3.43,end],[x,1.2,end],r);
  k.round('steel',tint,[x,1.2,end],[bend,1.2,end+.16],r);
  for(const z of [-5.5,-1.56,3.79])k.round('steel',oldIron,[x,3.43,z-.069],[x,3.43,z+.068],r+.052);
  if(!low)k.round('steel',dark,[x,3.43,-4.1],[x,3.86,-4.1],.059);
 }
 cabinet(k,2.46,at(2.46,-4.0),-4.0,1.66,1.72,0x7a8579);
 const y=at(1.7,2.36);
 k.slab('paint',0x645e54,[1.7,y+.141,2.36],[2.77,.27,3.34]);
 for(const z of [1.6,3.13]){
  k.round('steel',0x6a766f,[.9,y+.50,z],[2.48,y+.50,z],.27);
  k.round('paint',0x5e6b62,[2.48,y+.50,z],[2.74,y+.50,z],.36);
 }
 for(const z of [-6.9,6.6])post(k,4.76,at(4.76,z),z,.94);
 const x=3.12,z=4.10,base=at(x,z);
 k.slab('concrete',0x847b67,[x,base+.102,z],[2.17,.27,1.86]);
 k.round('steel',0x75827a,[x,base+.24,z],[x,base+2.77,z],.64);
 for(const h of [.41,.97,2.48])k.round('steel',0x57645d,[x,base+h,z],[x,base+h+.06,z],.661);
 k.round('steel',zinc,[x,base+2.77,z],[x,base+2.92,z],.55);
 k.round('steel',dark,[x+.20,base+2.88,z+.13],[x+.20,base+3.16,z+.13],.072);
}

function treatmentCourt(k,at,low){
 const deck=(x,z,raise=.034)=>[x,at(x,z)+raise,z];
 for(const [xa,xb,length,palette] of [
  [-6.76,-2.63,23.9,[0x807970,0x847d70,0x777468]],
  [-2.58,4.49,21.4,[0x7d796d,0x77736a,0x8a8274]],
  [4.57,6.75,23.9,[0x82796e,0x766e64]],
 ]){
  let panel=0;
  for(let z=-length*.5;z<length*.5;z+=4.31){
   const end=Math.min(z+4.255,length*.5);
   if(end-z<.03)break;
   k.face('concrete',palette[panel++%palette.length],[deck(xa,z),deck(xa,end),deck(xb,end),deck(xb,z)]);
  }
 }
 for(let z=-11.5;z<11.5;z+=2.16){
  const u=4.54,y=at(u,z);
  k.slab('steel',0x3f4842,[u,y+.049,z],[.253,.034,2.082]);
  if(!low)for(let b=-.86;b<.97;b+=.17)k.slab('steel',0x656c63,[u,y+.068,z+b],[.265,.027,.036]);
 }
 // Twin lagged steam headers and return below an open service walkway.
 const legs=[-9.1,-2.28,4.1,9.04],header=-3.74,plinth=.22;
 for(const z of legs){
  const y=at(header,z);
  k.slab('concrete',0x868176,[header,y+.11,z],[1.79,.41,1.24]);
  k.beam('steel',0x655f56,[header,y+plinth,z],[header,4.91,z],.237,.29);
  k.beam('steel',zinc,[header-.81,4.34,z],[header+1.54,4.34,z],.212,.263);
  k.beam('steel',dark,[header,3.17,z],[header+1.46,4.34,z],.124,.161);
 }
 for(const [x,y,r,color] of [[-4.26,4.69,.265,0x89938b],[-3.36,4.83,.327,0x87918b],[-2.50,4.54,.166,0x7e7568]]){
  k.round('steel',color,[x,y,-11.02],[x,y,10.18],r);
  for(const z of [-9.18,-3.27,2.90,8.11])k.round('steel',dark,[x,y,z],[x,y,z+.15],r+.056);
  k.round('steel',color,[x,y,10.11],[x,1.42,10.11],r);
  k.round('steel',zinc,[x,1.43,10.11],[x,1.43,8.76],r+.034);
 }
 k.beam('steel',oldIron,[-5.2,4.63,-10.77],[-5.2,4.63,9.29],.155);
 for(const [i,z] of [-6.48,1.18,6.06].entries()){
  const x=1.42,y=at(x,z);
  // A shallow sealed drip base and distinct removable pump housings.
  k.slab('concrete',0x827869,[x,y+.105,z],[3.55,.27,2.99]);
  k.slab('paint',0x73716a,[x,y+.27,z],[2.75,.20,2.10]);
  k.round('steel',i===0?0x707568:0x627971,[x-1.09,y+.85,z],[x+.60,y+.85,z],.52);
  k.round('steel',oldIron,[x+.58,y+.85,z],[x+.78,y+.85,z],.65);
  k.round('steel',0x758075,[x+.78,y+.85,z],[x+1.40,y+.85,z],.40);
  k.round('steel',zinc,[x-1.18,y+.85,z],[x-2.54,y+.85,z],.202);
  k.round('steel',zinc,[x-2.54,y+.85,z],[x-2.54,4.80,z],.202);
  if(!low){
   k.round('steel',oldIron,[x-2.54,y+1.48,z],[x-2.54,y+1.53,z],.286);
   k.beam('steel',dark,[x-2.54,y+1.52,z],[x-2.27,y+1.87,z],.066);
   k.round('paint',0x997454,[x-2.31,y+1.87,z],[x-2.20,y+1.87,z],.129);
  }
 }
 cabinet(k,1.79,at(1.79,-10.05),-10.05,1.63,1.97,0x78827a);
 for(const z of [-10.88,-7.16,6.74,10.75])post(k,5.72,at(5.72,z),z,.88);
}

function transformerCourt(k,at,low){
 lane(k,at,10.86,17.55,[0x827a6d,0x8b8172,0x837c71]);
 const rail=-2.42,base=at(rail,0);
 for(const z of [-6.92,.44,6.4]){
  const y=at(rail,z);
  k.slab('concrete',0x81786b,[rail,y+.097,z],[.71,.30,.79]);
  k.beam('steel',0x686960,[rail,y+.17,z],[rail,base+5.26,z],.212,.285);
  if(!low)k.beam('steel',dark,[rail,base+4.09,z],[rail+.91,base+5.24,z],.117);
 }
 for(const x of [rail-.18,rail+.57])k.beam('steel',zinc,[x,base+5.25,-7.41],[x,base+5.25,6.63],.147,.168);
 for(const [i,z] of [-4.78,2.26].entries()){
  const x=.46,y=at(x,z),top=y+2.91-i*.34;
  k.slab('concrete',0x888071,[x,y+.137,z],[4.47,.29,4.6]);
  k.slab('steel',0x666e68,[x,y+.293,z],[3.67,.26,3.74]);
  k.slab('paint',i?0x747f77:0x6f7c75,[x,(y+.41+top)*.5,z],[2.48,top-y-.41,2.36]);
  k.slab('steel',0x69736e,[x,top+.098,z],[2.62,.19,2.59]);
  for(const side of [-1,1]){
   const a=x+side*1.40;
   for(let j=0;j<(low?5:9);j++){
    const b=z+(j-(low?2:4))*(low?.42:.235);
    k.slab('steel',0x5b6861,[a,y+1.54,b],[.60,1.94,.132]);
   }
  }
  for(const [j,r] of [[-.70,.18],[0,.20],[.70,.17]]){
   k.round('paint',0x8c836d,[x+j,top+.20,z],[x+j,top+1.18,z],r);
   for(const h of [.30,.53,.75,.96])k.round('steel',0x625f54,[x+j,top+h,z],[x+j,top+h+.107,z],r+.083);
   k.beam('steel',dark,[x+j,top+1.16,z],[x+j-.24,top+1.23,z-.14],.039);
  }
 }
 cabinet(k,2.62,at(2.62,6.31),6.31,1.91,2.16,0x7e8175);
 for(const z of [-8.05,-5.62,4.94,7.88])post(k,4.16,at(4.16,z),z,.91);
 for(let z=-8;z<8;z+=2.5){
  const y=at(-4.8,z);
  k.slab('steel',0x545b54,[-4.8,y+.051,z],[.36,.068,2.405]);
 }
}

function returnableRacks(k,at,low){
 lane(k,at,10.79,17.34,[0x817a6b,0x8f8678,0x837c6f]);
 const steel=0x626c63,paint=0x8a7956,fork=0x5d5b52;
 const z0=-5.18,z1=4.83,rows=[z0,-.27,z1],rail=-2.83;
 for(const z of rows){
  const y=at(rail,z);
  k.slab('concrete',0x827c6c,[rail,y+.089,z],[.62,.227,.68]);
  k.beam('steel',steel,[rail,y+.12,z],[rail,y+2.76,z],.117,.155);
  k.beam('steel',steel,[rail,y+1.10,z],[rail+1.27,y+1.10,z],.141);
  k.beam('steel',steel,[rail,y+2.31,z],[rail+1.27,y+2.31,z],.127);
 }
 for(const [i,z] of [-3.13,2.19].entries()) {
  const x=-2.17,y=at(x,z),w=4.24+i*.20;
  for(const tier of i?[0]:[0,1]) {
   const top=y+.79+1.22*tier;
   k.slab('paint',fork,[x,top-.227,z],[1.06,.186,w]);
   for(const u of [-1,1])k.beam('steel',steel,[x+u*.55,top+.411,z-w/2],[x+u*.55,top+.411,z+w/2],.091);
   for(const q of [-w*.47,w*.47]){
    k.slab('steel',steel,[x,top+.073,z+q],[1.29,.738,.134]);
    for(const r of [-.54,.54])k.beam('steel',paint,[x+r,top-.289,z+q],[x+r,top+.59,z+q],.096,.112);
   }
  }
 }
 for(const [i,z] of [-5.57,-2.91,3.41].entries()){
  const x=2.45+(i===1?.46:0),y=at(x,z),height=[1.03,1.38,.78][i],size=1.45;
  k.slab('paint',0x746554,[x,y+.084,z],[size+.14,.176,1.37]);
  for(const u of [-size*.45,size*.45])k.slab('paint',0x817158,[x+u,y+.222,z],[.163,.115,1.29]);
  k.slab('paint',i===0?0x777261:0x756651,[x,y+.279+height/2,z],[size,height,1.24]);
  for(const side of [-1,1]){
   for(const off of [-.49,.49])k.slab('steel',dark,[x+off,y+.302+height*.5,z+side*.626],[.091,height,.055]);
   k.slab('steel',dark,[x,y+.243+height,z+side*.631],[size-.062,.072,.077]);
   if(!low)k.slab('steel',zinc,[x-.30,y+.418+height*.55,z+side*.648],[.25,.14,.012]);
  }
 }
 const slot=1.22;
 for(let z=-8.10;z<8.1;z+=2.46) {
  k.face('paint',0xac9b69,[
   [slot-.038,at(slot,z)+.043,z],[slot-.038,at(slot,z+1.83)+.043,z+1.83],
   [slot+.038,at(slot,z+1.83)+.043,z+1.83],[slot+.038,at(slot,z)+.043,z]
  ]);
 }
 for(const z of [-7.75,7.12])post(k,4.87,at(4.87,z),z,.94);
}

export function installMeridianServiceYards(T,parent,track,groundY,{low=false,loadTextures=false,quayReady=true}={}){
 const finish=(name,roughness,metalness)=>new T.MeshStandardMaterial({
  name,vertexColors:true,roughness,metalness,envMapIntensity:.56
 });
 const materials={concrete:portConcreteFinish(T),steel:finish('Meridian service / galvanized hardware and pipes',.67,.39),
  paint:finish('Meridian service / matte enamel and handled timber',.81,.08)};
 if(loadTextures&&!low)materials.concrete.userData.loadScan().catch(()=>{});
 const group=new T.Group();group.name='Meridian / service yards and freight courts';
 parent.add(group);
 const kept=[];
 const shape=[inventory,reefer,(k,h,l)=>{lane(k,h,8.4,16,[0x827d70,0x918a7d]);canopy(k,h,0,l);},
  (k,h,l)=>{lane(k,h,9.6,25,[0x787766,0x8a8776,0x817d70]);canopy(k,h,1,l);},
  utility,treatmentCourt,transformerCourt,returnableRacks];
 for(const [index,site] of yards.entries()){
  if(site.pier&&!quayReady)continue;
  const q=site.pier?null:track.sample(site.s),yaw=site.yaw??q.yaw;
  const C=Math.cos(yaw),S=Math.sin(yaw);
  const x=site.x??q.x+site.d*C,z=site.z??q.z-site.d*S;
  const y=site.y??groundY(x,z);
  const world=(a,b)=>[x+C*a+S*b,z-S*a+C*b];
  const height=(a,b)=>groundY(...world(a,b))-y;
  const bed=site.pier?()=>0:height;
  let margin=Infinity;
  for(const a of [-site.width/2,0,site.width/2])for(const b of [-site.length/2,0,site.length/2]){
   const [wx,wz]=world(a,b),at=track.sample(track.project(wx,wz).s);
   margin=Math.min(margin,Math.hypot(wx-at.x,wz-at.z)-track.width);
  }
  if(!Number.isFinite(y)||margin<5.0)continue;
  const kit=assembly(T,materials,{segments:low?8:12});
  shape[index](kit,bed,low);
  const node=kit.finish('Meridian / '+site.kind);
  node.position.set(x,y,z);node.rotation.y=yaw;
  for(const mesh of node.children)mesh.castShadow=!low&&mesh.material!==materials.concrete;
  group.add(node);kept.push({node,x,y,z,margin,range:site.range,site});
 }
 function update(camera){
  for(const {node,x,z,range} of kept)node.visible=(camera.x-x)**2+(camera.z-z)**2<range*range;
 }
 return {group,update,sites:kept.map(s=>({kind:s.site.kind,x:s.x,y:s.y,z:s.z,margin:s.margin,pier:!!s.site.pier}))};
}
