// Seats are drawn in metres around the original cabin hardpoints. Rows give
// the front skin along the spine, half-width, shell depth, and side support.
const layouts={
 f40:{x:.330,back:[
  [.355,.174,.071,.088,.026],[.432,.183,.047,.089,.070],
  [.547,.172,-.002,.079,.079],[.654,.194,-.047,.071,.080],
  [.733,.218,-.085,.064,.101],[.764,.220,-.096,.067,.088],
  [.808,.198,-.111,.066,.057],[.843,.165,-.125,.071,.038],
  [.887,.133,-.142,.063,.025],[.926,.106,-.159,.053,.012],
  [.940,.073,-.166,.041,.004],
 ],base:[[-.066,.176,.335],[.031,.206,.325],[.158,.215,.334],[.285,.210,.344],[.365,.187,.336],[.397,.147,.320]],thickness:.069,rise:.075},
 chiron:{x:.392,back:[
  [.414,.203,.084,.100,.054],[.478,.210,.067,.104,.079],
  [.565,.196,.027,.102,.071],[.657,.185,-.020,.091,.058],
  [.741,.192,-.061,.086,.052],[.802,.206,-.085,.081,.053],
  [.859,.184,-.112,.074,.042],[.929,.151,-.138,.071,.030],
  [1.004,.129,-.162,.067,.018],[1.045,.118,-.179,.055,.011],
  [1.063,.079,-.186,.045,.003],
 ],base:[[-.052,.191,.419],[.037,.214,.411],[.152,.229,.424],[.270,.228,.440],[.375,.204,.437],[.438,.160,.421]],thickness:.098,rise:.055}
};
const lanes=[-1,-.90,-.77,-.63,-.48,-.24,0,.24,.48,.63,.77,.90,1];
const subdivisions=3;

export function buildCabinSeats(T,kit,model){
 const vintage=model==='f40',plan=layouts[model],count=lanes.length;
 for(const side of [-1,1]){
  const x=plan.x*side;
  function skin(row,u,back=false){
   const [y,w,z,t,wing]=plan.back[row],tip=1-.23*Math.abs(u)**4;
   const edge=Math.max(0,(Math.abs(u)-.52)/.48);
   const upholsteryLift=.016*Math.cos(u*Math.PI/2)**2;
   return [x+u*w,y-(row>7?.028:.006)*Math.abs(u)**2,z+(back?-t*tip:upholsteryLift+wing*Math.sin(edge*Math.PI*.78))];
  }
  function cushion(row,u,bottom=false){
   const [z,w,y]=plan.base[row],edge=Math.max(0,(Math.abs(u)-.49)/.51);
   return [x+u*w,y+(bottom?-plan.thickness:plan.rise*Math.sin(edge*Math.PI*.83)),z-.016*u*u];
  }
  const backRows=(plan.back.length-1)*subdivisions+1,baseRows=(plan.base.length-1)*subdivisions+1;
  function loft(sections,surface,reverse){
   const columns=lanes.map(u=>new T.CatmullRomCurve3(sections.map((_,i)=>new T.Vector3(...surface(i,u,reverse))),
     false,'centripetal'));
   const rows=(sections.length-1)*subdivisions+1;
   return Array.from({length:rows},(_,i)=>columns.map(curve=>curve.getPoint(i/(rows-1)).toArray())).flat();
  }
  const backFront=loft(plan.back,skin,false),backShell=loft(plan.back,skin,true);
  const padTop=loft(plan.base,cushion,false),padBottom=loft(plan.base,cushion,true);
  function face(surface,a,b,c,d,tag,reverse=false){
   kit.append(tag,[...surface[a],...surface[b],...surface[c],...surface[d]],
    reverse?[0,2,1,1,2,3]:[0,1,2,1,3,2]);
  }
  function bridge(a,b,i,j,tag='shell'){
   kit.append(tag,[...a[i],...a[j],...b[i],...b[j]],[0,1,2,1,3,2]);
  }
  function closeEdges(a,b,rows){
   for(let i=0;i<count-1;i++){
    bridge(a,b,i+1,i);
    const top=(rows-1)*count+i;bridge(a,b,top,top+1);
   }
   for(let row=0;row<rows-1;row++){
    const k=row*count;bridge(a,b,k,k+count);bridge(a,b,k+2*count-1,k+count-1);
   }
  }
  const openingRow=5*subdivisions;
  for(let row=0;row<backRows-1;row++)for(let col=0;col<count-1;col++){
   const a=row*count+col,b=a+count;
   if(vintage&&(col===4||col===7)&&row>=openingRow&&row<openingRow+subdivisions){
    bridge(backFront,backShell,a+1,b+1,'eyelet');
    bridge(backFront,backShell,b,a,'eyelet');
    if(row===openingRow)bridge(backFront,backShell,a,a+1,'eyelet');
    if(row===openingRow+subdivisions-1)bridge(backFront,backShell,b+1,b,'eyelet');
    continue;
   }
   const inner=Math.abs((lanes[col]+lanes[col+1])*.5)<.645;
   face(backFront,a,a+1,b,b+1,inner?'insert':'bolster');
   face(backShell,a,a+1,b,b+1,'shell',true);
  }
  closeEdges(backFront,backShell,backRows);
  for(let row=0;row<baseRows-1;row++)for(let col=0;col<count-1;col++){
   const a=row*count+col,b=a+count;
   const inner=Math.abs((lanes[col]+lanes[col+1])*.5)<.645;
   face(padTop,a,a+1,b,b+1,inner?'insert':'bolster',true);
   face(padBottom,a,a+1,b,b+1,'shell');
  }
  closeEdges(padTop,padBottom,baseRows);

  // Recesses leave a separate tactile edge instead of painting an outline.
  for(const sign of [-1,1]){
   kit.cord('seam',plan.back.map((_,i)=>skin(i,sign*.638).map((v,k)=>v+(k===2?.003:0))),.00155);
   kit.cord('seam',plan.base.map((_,i)=>cushion(i,sign*.636).map((v,k)=>v+(k===1?.003:0))),.00140);
  }
  for(const row of vintage?[1,2,3,4]:[2,4,6]){
   const inset=lanes.slice(3,10).map(u=>skin(row,u*.94).map((v,k)=>v+(k===2?.0037:0)));
   kit.cord('padSeam',inset,vintage?.0018:.00135);
  }
  if(vintage){
   for(const u of [-.64,.64]){
    const origin=skin(1,u);
    kit.solid('rail',new T.BoxGeometry(.026,.032,.043),origin[0],origin[1]-.077,origin[2]-.01);
   }
   // Road belt runs over the outer wing to an accessible steel buckle.
   const belt=[[.524,.808,-.345],[.542,.850,-.193],[.524,.829,-.093],[.495,.789,-.014],[.496,.750,.023],
    [.501,.660,.068],[.510,.546,.122],[.495,.449,.175],[.510,.275,.108]];
   const curve=new T.CatmullRomCurve3(belt.map(([x,y,z])=>new T.Vector3(x*side,y,z)));
   const strip=[],indices=[],segments=20;
   for(let i=0;i<=segments;i++){
    const p=curve.getPoint(i/segments),d=curve.getTangent(i/segments);
    const w=new T.Vector3(d.y,-d.x,0).normalize().multiplyScalar(.018);
    strip.push(...p.clone().sub(w).toArray(),...p.clone().add(w).toArray());
    if(i<segments){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
   }
   kit.append('belt',strip,indices);
   kit.solid('eyelet',new T.BoxGeometry(.039,.056,.012),side*.5,.490,.146,-.47);
   kit.solid('rail',new T.BoxGeometry(.023,.012,.008),side*.5,.500,.154,-.47);
  }else{
   const p=skin(8,0);
   for(let i=0;i<7;i++)for(const sign of [-1,1]){
    const u=sign*(.14+.06*i);
    kit.cord('padSeam',[skin(7,u),skin(8,u),skin(9,u)].map(q=>[q[0],q[1],q[2]+.0017]),.0006);
   }
   kit.solid('badge',new T.SphereGeometry(1,20,8).scale(.017,.006,.0017),p[0],p[1]+.006,p[2]+.004);
  }
 }
}
