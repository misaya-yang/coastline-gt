// A controlled comparison, not a recording of a real vehicle driving this
// scenario. Both renderers consume this exact immutable 60Hz telemetry.
export const duration=12.4;
export const sampleHz=60;
export const chapters=Object.freeze([
  [.40,'idle'],[1.10,'launch / pull'],[2.88,'high-RPM held throttle'],
  [3.78,'lift at the same 5900 rpm'],[4.53,'same RPM, back on power'],
  [5.72,'2 → 3 upshift'],[7.22,'3 → 2 downshift under braking'],
  [8.22,'steady power, no boost'],[9.00,'boost engages'],[9.89,'back off boost'],
  [10.55,'rear tyre slip, then gravel'],[11.58,'coast into idle']
].map(Object.freeze));
const mix=(a,b,f)=>a+(b-a)*Math.max(0,Math.min(1,f));
export function sampleDrive(t){
 let d={rpm:850,redline:6650,speed:0,gear:1,throttle:0,brake:0,shifting:false,
   boostActive:false,boostAmount:0,frontScrub:0,rearScrub:0,slip:0,impact:0,
   lateral:0,grassRatio:0,shoulderRatio:0,surface:'asphalt'};
 if(t<1.10)return d;
 if(t<2.88)return {...d,rpm:mix(1250,5900,(t-1.10)/1.78),speed:mix(3,32,(t-1.10)/1.78),gear:2,throttle:.88};
 d={...d,rpm:5900,speed:32,gear:2,throttle:.88};
 if(t<5.72)return {...d,throttle:t>=3.78&&t<4.53?0:d.throttle};
 d={...d,rpm:mix(4180,5320,(t-5.72)/1.50),gear:3,shifting:t<5.89,speed:mix(32,42,(t-5.72)/1.5),throttle:.90};
 if(t<7.22)return d;
 if(t<8.22)return {...d,rpm:mix(6320,4650,(t-7.22)/.86),gear:2,shifting:t<7.41,
   speed:mix(42,31,(t-7.22)),throttle:.04,brake:.78};
 d={...d,rpm:5300,gear:3,speed:39,throttle:.81};
 if(t>=9&&t<9.89)return {...d,boostAmount:mix(0,.98,(t-9)/.065),boostActive:true};
 if(t<10.55)return d;
 if(t<11.58){
   const skid=.82*Math.sin(Math.PI*Math.min(1,(t-10.55)/1.03));
   return {...d,rpm:4400,speed:26,throttle:.35,slip:skid,rearScrub:skid,shoulderRatio:t>11.12?.70:0};
 }
 return {...d,rpm:mix(3500,850,(t-11.58)/.54),gear:1,throttle:0,speed:mix(27,0,(t-11.58)/.60),brake:t<12.18?.48:0};
}
