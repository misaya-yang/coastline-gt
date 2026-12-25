// Convex, bevelled section, in local XY with the visible face towards -Z.
export function plate(kit,tag,[x,y,z],outline,depth,bevel){
 const points=[],index=[],n=outline.length;
 for(const [scale,offset] of [[1,depth],[1,bevel],[.944,0]]){
  for(const [u,v] of outline)points.push(x+scale*u,y+scale*v,z+offset);
 }
 for(let row=0;row<2;row++)for(let i=0;i<n;i++){
  const a=row*n+i,b=row*n+(i+1)%n;
  index.push(a,b,a+n,b,b+n,a+n);
 }
 for(let i=1;i<n-1;i++)index.push(n*2,n*2+i+1,n*2+i);
 kit.append(tag,points,index);
}

export function cutCorners(w,h,c){
 return [[-w+c,-h],[w-c,-h],[w,-h+c],[w,h-c],[w-c,h],[-w+c,h],[-w,h-c],[-w,-h+c]];
}

const down=-Math.PI*.22;
const sweep=Math.PI*1.44;
const segments=['abcfed','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abfgcd'];
const strokes={a:[[0,1],[1,1]],b:[[1,1],[1,.5]],c:[[1,.5],[1,0]],d:[[0,0],[1,0]],
 e:[[0,.5],[0,0]],f:[[0,1],[0,.5]],g:[[0,.5],[1,.5]]};

function mark(kit,tag,x,y,z,w,h,span,letter){
 const [[a,b],[c,d]]=strokes[letter],dx=b===d?0:span,dy=a===c?0:span;
 const ax=x-a*w,ay=y+b*h,bx=x-c*w,by=y+d*h;
 return kit.append(tag,[ax-dx,ay-dy,z,ax+dx,ay+dy,z,bx-dx,by-dy,z,bx+dx,by+dy,z],
  [0,1,2,1,3,2]);
}

function label(kit,tag,text,x,y,z,h){
 const w=h*.51;
 for(const [i,character] of [...text].entries()){
  for(const letter of segments[Number(character)]){
   mark(kit,tag,x+(text.length*.5-i)*w*1.35,y-h*.5,z,w,h,h*.055,letter);
  }
 }
}

function pointer(T,[x,y,z,r],material,kind,range,from=down,arc=sweep){
 const tip=[r*.72*Math.cos(from),r*.72*Math.sin(from)];
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([
  -.003,-.003,0,.003,-.003,0,0,.004,0,tip[0],tip[1],0
 ],3));
 g.setIndex([0,1,2,0,3,1]);g.computeVertexNormals();
 const mesh=new T.Mesh(g,material);
 mesh.name='driver-'+kind+'-needle';mesh.position.set(x,y,z);
 mesh.userData.range=range;
 mesh.userData.sweep=arc;
 return mesh;
}

function dial(T,kit,[x,y,z,r],count,range,red=false){
 kit.solid('screen',new T.CircleGeometry(r,44),x,y,z);
 kit.solid('satin',new T.TorusGeometry(r,.0023,6,44),x,y,z-.002);
 kit.solid('matte',new T.TorusGeometry(r*.92,.0018,5,44),x,y,z-.002);
 for(let i=0;i<=count;i++){
  const a=down+i/count*sweep,c=Math.cos(a),s=Math.sin(a),large=i%5===0;
  const w=large?.00105:.00055,inner=r*(large?.79:.86),outer=r*.922;
  const q=[x+c*inner+s*w,y+s*inner-c*w,z-.003,
   x+c*inner-s*w,y+s*inner+c*w,z-.003,
   x+c*outer+s*w,y+s*outer-c*w,z-.003,
   x+c*outer-s*w,y+s*outer+c*w,z-.003];
  kit.append(red&&i/count>.79?'redTick':'mark',q,[0,1,2,1,3,2]);
  if(large)label(kit,'mark',String(Math.round(range*i/count)),x+c*r*.64,y+s*r*.64,z-.003,r*.13);
 }
 kit.solid('matte',new T.SphereGeometry(1,14,8).scale(.006,.006,.0027),x,y,z-.007);
}

function reader(T,root,material,width,height,places){
 const group=new T.Group();
 const positions=[],holders=[];
 const glyphs={append(_tag,points,indices){
  const base=positions.length/3;
  positions.push(...points);
  return indices.map(i=>base+i);
 }};
 for(let i=0;i<places;i++){
  const segmentsAt=[];
  for(const letter of 'abcdefg'){
   const indices=mark(glyphs,'glyph',(places*.5-i)*width*1.42,0,0,width,height,height*.064,letter);
   segmentsAt.push([letter,indices]);
  }
  holders.push(segmentsAt);
 }
 const g=new T.BufferGeometry(),indices=new Uint16Array(places*7*6);
 let start=0;
 for(const parts of holders)for(const [,part] of parts){indices.set(part,start);start+=part.length;}
 const index=new T.BufferAttribute(indices,1).setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(index);
 g.setDrawRange(0,0);g.computeVertexNormals();g.computeBoundingSphere();
 const face=new T.Mesh(g,material);face.name='Live numerical readout';group.add(face);
 root.add(group);
 let shown;
 return {group,set(value){
  const text=String(value);
  if(text===shown)return;
  shown=text;
  const padded=text.padStart(places,' ');
  let count=0;
  holders.forEach((parts,i)=>{
   const active=padded[i]==='R'?'eg':padded[i]==='N'?'ceg':segments[Number(padded[i])]||'';
   for(const [letter,part] of parts)if(padded[i]!==' '&&active.includes(letter)){
    indices.set(part,count);count+=part.length;
   }
  });
  g.setDrawRange(0,count);index.needsUpdate=true;
 }};
}

const selectedGear=state=>state.gear<0?'R':state.gear||'N';

export function buildGtrInstruments(T,kit,root,materials){
 const cluster=[.372,.891,.409],outline=cutCorners(.155,.067,.028);
 plate(kit,'matte',cluster,outline,.031,.007);
 const tach=[.372,.892,.397,.052],speed=[.465,.886,.401,.041],aux=[.280,.887,.401,.032];
 dial(T,kit,tach,40,8,true);
 dial(T,kit,speed,40,320);
 dial(T,kit,aux,15,120);
 for(const xx of [.248,.281,.316,.325,.419]){
  kit.solid('panel',new T.BoxGeometry(.012,.0052,.004),xx,.935,.398);
 }
 kit.solid('screen',new T.BoxGeometry(.033,.024,.004),.332,.851,.386);
 const gear=reader(T,root,materials.ice,.0085,.016,1);gear.group.position.set(.328,.845,.382);
 const needles=[
  pointer(T,[...speed.slice(0,2),speed[2]-.006,speed[3]],materials.needle,'speedometer',320),
  pointer(T,[...tach.slice(0,2),tach[2]-.006,tach[3]],materials.needle,'tachometer',8000),
 ];
 root.add(...needles);
 return state=>gear.set(selectedGear(state));
}

export function buildSvjInstruments(T,kit,root,materials){
 const x=.315,y=.812,z=.917;
 const outer=[[-.147,-.069],[.147,-.069],[.164,-.036],[.150,.050],[.108,.067],[-.103,.067],[-.148,.049],[-.165,-.034]];
 plate(kit,'matte',[x,y,z],outer,.097,.009);
 plate(kit,'panel',[x,y,z-.006],outer.map(([a,b])=>[a*.875,b*.85]),.010,.003);
 plate(kit,'screen',[x,y,z-.009],outer.map(([a,b])=>[a*.81,b*.75]),.008,.0018);
 const arc=[[-.103,-.010],[-.094,.001],[-.076,.018],[-.050,.029],[-.019,.034],[.015,.035],
  [.043,.032],[.071,.025],[.091,.016],[.106,.003]];
 kit.cord('mark',arc.map(([a,b])=>[x+a,y+b,z-.013]),.0015);
 const count=28;
 const leds=new T.InstancedMesh(new T.BoxGeometry(.0035,.0084,.0013),materials.tft,count);
 leds.name='SVJ / RPM light segments';
 root.add(leds);
 const position=new T.Vector3(),spin=new T.Quaternion(),up=new T.Vector3(0,0,1);
 const scale=new T.Vector3(1,1,1),matrix=new T.Matrix4();
 for(let i=0;i<count;i++){
  const unit=i/(count-1),a=Math.PI*(.09+.82*unit);
  position.set(x+Math.cos(a)*.106,y-.017+Math.sin(a)*.054,z-.013);
  spin.setFromAxisAngle(up,a-Math.PI*.5);
  leds.setMatrixAt(i,matrix.compose(position,spin,scale));
  leds.setColorAt(i,(unit>.82?materials.redTick:unit>.67?materials.amber:materials.ice).color);
 }
 leds.computeBoundingSphere();
 for(let i=1;i<=9;i++){
  const a=Math.PI*(.09+.82*(i-1)/8);
  label(kit,i>7?'redTick':'mark',String(i),x+Math.cos(a)*.094,y-.019+Math.sin(a)*.046,z-.014,.0071);
 }
 const speed=reader(T,root,materials.mark,.013,.022,3);
 speed.group.name='driver-speedometer-needle';speed.group.position.set(x+.011,y-.042,z-.015);
 // The common rig resolves this node for lighting and speed metadata. Its
 // numeric geometry remains level on the real car's TFT.
 speed.group.userData.range=380;speed.group.userData.sweep=0;
 const gear=reader(T,root,materials.ice,.012,.023,1);
 gear.group.name='SVJ / selected gear';
 gear.group.position.set(x-.029,y-.046,z-.015);
 kit.solid('ice',new T.BoxGeometry(.017,.0016,.001),x-.026,y-.049,z-.014);
 const marker=pointer(T,[x,y-.017,z-.016,.064],materials.ice,'tachometer',9000,Math.PI*.09,Math.PI*.82);
 marker.scale.y=.55;
 root.add(marker);
 let prev=-1;
 return state=>{
  speed.set(Math.round(Math.min(999,Math.abs(state.speed||0)*3.6)));
  gear.set(selectedGear(state));
  const current=Math.min(count,Math.round((state.rpm||0)/9000*count));
  if(prev!==current)leds.count=current;
  prev=current;
 };
}
