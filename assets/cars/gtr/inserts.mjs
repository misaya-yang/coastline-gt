// Original jewellery placed from raycasts through the actual R35 mesh: the vertical
// heat exchanger is at z=2.15. Preserve honest gaps instead of painting a checker.
const shared=new WeakMap();
export function inserts(T){
 if(!shared.has(T)){
  const P=[],C=[],I=[],color=new T.Color(),trig=Math.PI*2;
  const vert=(p)=>{P.push(...p);C.push(color.r,color.g,color.b);};
  const quad=(a,b,c,d,hex)=>{color.setHex(hex);const o=P.length/3;for(const p of [a,b,c,d])vert(p);I.push(o,o+1,o+2,o,o+2,o+3);};
  // Roll-formed radiator fins behind the black grille; side bus-bars define the core.
  for(let i=0;i<14;i++){
   const y=.242+i*.0112,w=.303+(y-.242)*.16,z=2.159;
   quad([-w,y,z],[w,y,z],[w,y+.0026,z+.003],[-w,y+.0026,z+.003],i%4===1?0x7b7e78:0x646d6b);
   quad([-w,y+.0026,z+.003],[w,y+.0026,z+.003],[w,y+.0046,z-.001],[-w,y+.0046,z-.001],0x3d4442);
  }
  // Real open-cell insect grille: shallow dark ribbons project tiny side edges,
  // with no full alpha texture / no fragment discard, so only metal is shaded.
  const radius=.0156,z=2.185;
  const vtx=(x,y,j)=>[x+radius*Math.cos(j*Math.PI/3),y+radius*Math.sin(j*Math.PI/3)];
  function bar(a,b,z){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),ex=-dy/len*.00078,ey=dx/len*.00078;
    quad([a[0]+ex,a[1]+ey,z],[a[0]-ex,a[1]-ey,z],[b[0]-ex,b[1]-ey,z],[b[0]+ex,b[1]+ey,z],0x303637);
    quad([a[0]+ex,a[1]+ey,z],[b[0]+ex,b[1]+ey,z],[b[0]+ex,b[1]+ey,z-.0028],[a[0]+ex,a[1]+ey,z-.0028],0x141b1c);
  }
  for(let i=-12;i<=12;i++)for(let j=0;j<6;j++){const x=i*radius*1.5,y=.243+(j+.5*(Math.abs(i)%2))*radius*Math.sqrt(3);
   if(Math.abs(x)>.307||y>.396)continue;for(let k=0;k<3;k++)bar(vtx(x,y,k),vtx(x,y,k+1),z);}
  // Anonymous competition plate: physical aluminium blank, black laser-stamped
  // short identifier, four low-profile torx heads. No manufacturer trademarks.
  const baseY=.571,zr=-2.330,flat=(x,y,z=0)=>[x,y,zr+(y-baseY)*.223+z],plate=(xmin,lo,xmax,hi,h,col)=>quad(flat(xmax,lo,h),flat(xmin,lo,h),flat(xmin,hi,h),flat(xmax,hi,h),col);
  plate(-.218,baseY-.054,.218,baseY+.054,0,0x32373a);
  plate(-.211,baseY-.047,.211,baseY+.047,-.0025,0xcaccbd);
  const font={C:['111','100','100','100','111'],G:['111','100','101','101','111'],3:['111','001','111','001','111'],5:['111','100','111','001','111']};
  const N='CG35',cw=.011,ch=.0105,gap=.018,width=N.length*(cw*3+gap)-gap;
  for(let n=0;n<N.length;n++)for(let row=0;row<5;row++)for(let c=0;c<3;c++){
   if(font[N[n]][row][c]!=='1')continue;const x=-width*.5+n*(3*cw+gap)+c*cw,yy=baseY+(2-row)*ch;plate(-x-cw,yy-ch*.48,-x,yy+ch*.48,-.0039,0x313c3f);
  }
  for(const s of [-1,1])for(const t of [-1,1]){const x=s*.185,y=baseY+t*.033;for(let j=0;j<8;j++){
    const a=trig*j/8,b=trig*(j+1)/8;quad(flat(x,y,-.0052),flat(x+.0038*Math.cos(a),y+.0038*Math.sin(a),-.0047),flat(x+.0038*Math.cos(b),y+.0038*Math.sin(b),-.0047),flat(x,y,-.0052),j<4?0x969e97:0x555b5c);
  }}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  // DoubleSide on slender radiator vanes: one opaque draw, no reverse additive silhouette.
  const m=new T.MeshStandardMaterial({name:'R35 | folded heat exchanger, real open cells and competition plate',color:0xffffff,vertexColors:true,side:T.DoubleSide,roughness:.39,metalness:.43});shared.set(T,[g,m]);
 }const [g,m]=shared.get(T),o=new T.Mesh(g,m);o.name=m.name;o.receiveShadow=true;return o;
}
