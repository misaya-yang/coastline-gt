// Integrate distributed surface runoff over the visible triangle field.
// Seasonal rills take the same downhill network in the dry and rain scenes.
const nearOffsets=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
const smooth=(a,b,v)=>{
 const t=Math.min(1,Math.max(0,(v-a)/(b-a)));
 return t*t*(3-2*t);
};

export function mesaRunoff(width,height,spacing,surface,grid){
 const size=width*height,area=new Float32Array(size).fill(1);
 const grade=new Float32Array(size);
 const order=new Uint32Array(size);
 const xSpace=new Float32Array(width).fill(spacing),zSpace=new Float32Array(height).fill(spacing);
 // On the terrain tiles, rain contributing to each vertex is proportional
 // to its plan area. The fixed-interval drainage texture uses cell counts.
 if(grid){
  for(let i=0;i<width-1;i++)xSpace[i]=grid.x[i+1]-grid.x[i];
  for(let j=0;j<height-1;j++)zSpace[j]=grid.z[j+1]-grid.z[j];
  xSpace[width-1]=xSpace[width-2];zSpace[height-1]=zSpace[height-2];
 }
 for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++,k++){
  order[k]=k;
  if(grid)area[k]=(.5*(xSpace[i]+xSpace[Math.max(0,i-1)]))*(.5*(zSpace[j]+zSpace[Math.max(0,j-1)]));
 }
 order.sort((a,b)=>surface[b]-surface[a]);
 for(const k of order){
  const j=Math.floor(k/width),i=k-j*width,y=surface[k];
  let first=-1,second=-1,steepest=.008,next=.008;
  for(const [dx,dz] of nearOffsets){
   const a=i+dx,b=j+dz;
   if(a<0||b<0||a>=width||b>=height)continue;
   const q=a+b*width,fall=y-surface[q];
   if(fall<=0)continue;
   const x=dx?xSpace[Math.min(a,i)]:0,z=dz?zSpace[Math.min(b,j)]:0;
   const drop=fall/(dx&&dz?Math.sqrt(x*x+z*z):x+z);
   if(drop>steepest){next=steepest;second=first;steepest=drop;first=q;}
   else if(drop>next){next=drop;second=q;}
  }
  grade[k]=steepest;
  if(first<0)continue;
  const share=second<0?1:Math.min(.94,Math.max(.59,steepest/(steepest+next)));
  area[first]+=area[k]*share;
  if(second>=0)area[second]+=area[k]*(1-share);
 }
 return {area,grade};
}

export function bakeMesaDrainage(T,field,low){
 const left=-518,start=-485,spacing=low?4.2:2.7;
 const width=Math.ceil(900/spacing),height=Math.ceil(1090/spacing);
 const size=width*height,surface=new Float32Array(size);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++)surface[i+j*width]=field.ground(left+(i+.5)*spacing,start+(j+.5)*spacing);
 const {area,grade}=mesaRunoff(width,height,spacing,surface),pixels=new Uint8Array(size*2);
 for(let j=1;j<height-1;j++)for(let i=1;i<width-1;i++){
  const k=i+j*width,x=left+(i+.5)*spacing,z=start+(j+.5)*spacing;
  const gradeSlope=grade[k],squareMetres=area[k]*spacing*spacing;
  if(squareMetres<210)continue;
  const near=field.near(x,z);
  if(near?.d<10.6)continue;
  const bank=near? smooth(10.6,18.5,near.d) : 1;
  const aperture=smooth(0,26,i*spacing)*smooth(0,26,j*spacing)*
   smooth(0,26,(width-1-i)*spacing)*smooth(0,26,(height-1-j)*spacing);
  const erosion=smooth(190,4350,squareMetres)*smooth(.21,.55,gradeSlope)*(1-smooth(.95,1.8,gradeSlope));
  const deposit=smooth(290,4070,squareMetres)*smooth(.025,.14,gradeSlope)*(1-smooth(.28,.57,gradeSlope));
  pixels[k*2]=Math.round(255*erosion*aperture*bank);
  pixels[k*2+1]=Math.round(255*deposit*aperture*bank);
 }
 // Keep the different metre scales separate on one sampler. Padding the
 // runoff map avoids filtering the edge of the relief into its first row.
 const {apron}=field,offset=apron?apron.height+32:0;
 const cols=Math.max(width,apron?.width??0),rows=offset+height;
 const atlas=new Uint8Array(cols*rows*4);
 if(apron)for(let j=0;j<apron.height;j++){
  atlas.set(apron.rgba.subarray(4*j*apron.width,4*(j+1)*apron.width),4*j*cols);
 }
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=2*(j*width+i),p=4*((offset+j)*cols+i);
  atlas[p]=pixels[k];atlas[p+1]=pixels[k+1];
 }
 const texture=new T.DataTexture(atlas,cols,rows,T.RGBAFormat);
 texture.name='Fruita / mapped rills and alluvial fans';
 texture.magFilter=T.LinearFilter;
 texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 texture.anisotropy=low?2:4;
 return {
  texture,bounds:new T.Vector4(left,start,1/(spacing*cols),1/(spacing*rows)),
  window:new T.Vector4(width/cols,height/rows,offset/rows,(apron?.height??0)/rows),
  relief:apron?new T.Vector4(apron.x-.5,apron.z-.5,1/cols,1/rows):new T.Vector4()
 };
}
