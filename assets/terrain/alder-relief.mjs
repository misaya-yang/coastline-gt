function blend(a,b,x){
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
}

// Two headwater swales on the slope above the north switchback. Their
// upper catchments taper before the crest and join on the wider lower fan.
export function alderHillsideRelief(x,z){
 if(z<482||z>769||x< -135||x>109)return 0;
 const d=z-518;
 const head=-44+d*.39+7*Math.sin(d*.024);
 const trunk=x-head;
 const source=blend(482,538,z)*(1-blend(720,769,z));
 const narrow=12+4*(1-blend(538,718,z));
 const lower=1-blend(narrow*.24,narrow*1.48,Math.abs(trunk));
 const hollow=1-blend(3.4,14.4,Math.abs(trunk-(21+.16*d)));
 const branches=blend(550,610,z)*(1-blend(684,732,z));
 const shoulder=blend(narrow*.40,narrow*1.36,Math.abs(trunk))*(1-blend(narrow*1.52,narrow*2.67,Math.abs(trunk)));
 return (-4.45*lower+1.36*shoulder)*source-2.75*hollow*branches;
}
