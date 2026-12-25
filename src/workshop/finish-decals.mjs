// Four independent projections share a CanvasTexture. All motifs are original
// procedural geometry or locally rendered racing numbers.
export const DECAL_ZONES=['hood','roof','left','right'];
const SHAPES=new Set(['stripe','number','bolt','roundel']);
const TILE=512,GUTTER=12;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const hexColor=color=>typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color);
const numeric=(n,d)=>typeof n==='number'&&Number.isFinite(n)?n:d;

export function finishDecals(input){
 if(!Array.isArray(input))return [];
 return input.slice(0,8).flatMap(layer=>{
  if(!layer||!SHAPES.has(layer.shape)||!DECAL_ZONES.includes(layer.zone)||!hexColor(layer.color))return [];
  return [{
   shape:layer.shape,zone:layer.zone,color:layer.color.toLowerCase(),
   text:String(layer.text??'23').replace(/[^0-9]/g,'').slice(0,3)||'23',
   x:clamp(numeric(layer.x,0),-1,1),y:clamp(numeric(layer.y,0),-1,1),
   scale:clamp(numeric(layer.scale,1),.15,3),angle:numeric(layer.angle,0)%360,mirror:layer.mirror===true
  }];
 });
}

function contrast(hex){
 const n=parseInt(hex.slice(1),16);
 return (.213*(n>>16)+.715*((n>>8)&255)+.072*(n&255))>142?'#11151b':'#f3f1e8';
}

function number(ctx,text,paint,{height=.23,edge=.010}={}){
 ctx.save();
 // Use ordinary font units, then project the glyphs at physical scale.
 ctx.scale(.001,.001);
 ctx.textAlign='center';
 ctx.textBaseline='alphabetic';
 ctx.font=`italic 900 ${height*1000}px "Arial", sans-serif`;
 const measure=ctx.measureText(text);
 ctx.lineJoin='round';
 ctx.strokeStyle=contrast(paint);
 ctx.lineWidth=edge*1000;
 const y=(measure.actualBoundingBoxAscent-measure.actualBoundingBoxDescent)*.5;
 ctx.strokeText(text,0,y);
 ctx.fillStyle=paint;
 ctx.fillText(text,0,y);
 ctx.restore();
}

function motif(ctx,layer,width,height){
 const {shape,zone,color,text}=layer;
 ctx.fillStyle=color;
 if(shape==='stripe'){
  const side=zone==='left'||zone==='right';
  const length=(side?width:height)*1.12,thickness=side?.097:.163;
  if(!side)ctx.rotate(Math.PI*.5);
  ctx.fillRect(-length*.5,-thickness*.5,length,thickness);
  ctx.fillRect(-length*.5,thickness*.69,length,thickness*.14);
 }else if(shape==='bolt'){
  ctx.beginPath();
  ctx.moveTo(-.26,.09);ctx.lineTo(.02,-.16);ctx.lineTo(-.006,-.035);
  ctx.lineTo(.265,-.084);ctx.lineTo(-.009,.165);ctx.lineTo(.019,.039);
  ctx.closePath();ctx.fill();
 }else if(shape==='roundel'){
  const side=zone==='left'||zone==='right';
  const r=side?.17:.22;
  ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fill();
  ctx.strokeStyle=contrast(color);
  ctx.lineWidth=.008;
  ctx.beginPath();ctx.arc(0,0,r-.017,0,2*Math.PI);ctx.stroke();
  number(ctx,text,contrast(color),{height:r*(text.length===3?.91:1.16),edge:.004});
 }else{
  number(ctx,text,color,{height:zone==='left'||zone==='right'?.24:.30});
 }
}

const zonesFor=layer=>layer.mirror&&DECAL_ZONES.indexOf(layer.zone)>1?
 [layer.zone,layer.zone==='left'?'right':'left']:[layer.zone];

export function createDecalSheet(T,profile){
 const canvas=globalThis.document?.createElement?.('canvas');
 if(!canvas)return null;
 canvas.width=canvas.height=TILE*2;
 const ctx=canvas.getContext('2d');
 if(!ctx)return null;
 const map=new T.CanvasTexture(canvas);
 map.name='Workshop / layered vinyl';
 map.colorSpace=T.SRGBColorSpace;
 map.anisotropy=4;
 map.minFilter=T.LinearMipmapLinearFilter;
 let signature;
 function update(layers){
  const next=JSON.stringify(layers);
  if(next===signature)return;
  signature=next;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  for(const layer of layers)for(const zone of zonesFor(layer)){
   const side=zone==='left'||zone==='right',slot=DECAL_ZONES.indexOf(zone);
   const box=side?profile.side:profile[zone];
   const width=side?box[1]-box[0]:2*Math.max(box[2],zone==='hood'?box[3]:box[2]);
   const height=side?box[3]-box[2]:box[1]-box[0];
   const pad=TILE-2*GUTTER,flipped=zone!==layer.zone;
   const x0=(slot%2)*TILE+GUTTER,y0=Math.floor(slot/2)*TILE+GUTTER;
   ctx.save();
   ctx.beginPath();ctx.rect(x0,y0,pad,pad);ctx.clip();
   ctx.translate(x0+pad*(.5+.5*layer.x*(flipped?-1:1)),y0+pad*(.5-.5*layer.y));
   ctx.scale(pad/width,pad/height);
   ctx.rotate(-layer.angle*(flipped?-1:1)*Math.PI/180);
   const flip=(flipped&&layer.shape==='bolt')||(layer.mirror&&!side);
   ctx.scale(layer.scale*(flip?-1:1),layer.scale);
   motif(ctx,{...layer,zone},width,height);
   ctx.restore();
  }
  map.needsUpdate=true;
 }
 return {map,update};
}

// World-to-atlas uses the same inset so material mip levels have a clean gutter.
export const decalInset=GUTTER/TILE;
