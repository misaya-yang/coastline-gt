// KTX2 subset for the two locally baked ASTC 6x6 LDR terrain textures.
// The mip payload is already GPU-ready. See CREDITS.md and the Khronos spec.
const signature=[0xab,0x4b,0x54,0x58,0x20,0x32,0x30,0xbb,0x0d,0x0a,0x1a,0x0a];
const fileNames={
 'alpine-headwall.webp':{url:new URL('./alpine-headwall.ktx2',import.meta.url),color:false,orientation:'rd'},
 'ginestre-upland-crowns.webp':{url:new URL('./ginestre-upland-crowns.ktx2.gz',import.meta.url),color:true,orientation:'ru',gzip:true},
};
const utf8=new TextDecoder();

function readOrientation(buffer,view){
 const start=view.getUint32(56,true),length=view.getUint32(60,true),end=start+length;
 if(end>buffer.byteLength||start<80)throw new Error('Invalid KTX2 key/value section');
 for(let cursor=start;cursor+4<=end;){
  const bytes=view.getUint32(cursor,true),offset=cursor+4;
  if(offset+bytes>end||!bytes)throw new Error('Invalid KTX2 key/value length');
  const entry=new Uint8Array(buffer,offset,bytes),separator=entry.indexOf(0);
  if(separator<0)throw new Error('Invalid KTX2 key');
  if(utf8.decode(entry.subarray(0,separator))==='KTXorientation'){
   const value=entry.subarray(separator+1),zero=value.indexOf(0);
   return utf8.decode(zero<0?value:value.subarray(0,zero));
  }
  cursor=offset+Math.ceil(bytes/4)*4;
 }
 return null;
}

export function readNativeAstc(buffer,{color,orientation}){
 if(buffer.byteLength<104)throw new Error('Truncated native terrain KTX2');
 const magic=new Uint8Array(buffer,0,12);
 if(signature.some((byte,i)=>magic[i]!==byte))throw new Error('Invalid KTX2 signature');
 const v=new DataView(buffer);
 const u=(offset)=>v.getUint32(offset,true);
 const width=u(20),height=u(24),levels=u(40);
 const fullMips=1+Math.floor(Math.log2(Math.max(width,height)));
 // Vulkan ASTC 6x6 UNORM and SRGB, respectively. Only 2D, one face, no wrappers.
 if(u(12)!==(color?166:165)||u(16)!==1||!width||!height||width>4096||height>4096||
    u(28)!==0||u(32)!==0||u(36)!==1||u(44)!==0||levels!==fullMips||80+24*levels>buffer.byteLength){
  throw new Error('Unsupported native terrain KTX2 layout');
 }
 if(readOrientation(buffer,v)!==orientation)throw new Error('Unexpected native terrain orientation');
 const mipmaps=[];
 let used=0,previousBase=buffer.byteLength;
 for(let i=0,w=width,h=height;i<levels;i++,w=Math.max(1,w>>1),h=Math.max(1,h>>1)){
  const entry=80+i*24;
  const start=Number(v.getBigUint64(entry,true));
  const length=Number(v.getBigUint64(entry+8,true));
  const unpacked=Number(v.getBigUint64(entry+16,true));
  const expected=Math.ceil(w/6)*Math.ceil(h/6)*16;
  if(!Number.isSafeInteger(start)||start%16||start<80+24*levels||length!==expected||
     unpacked!==length||start+length>previousBase)throw new Error('Invalid native terrain KTX2 mip');
  mipmaps.push({data:new Uint8Array(buffer,start,length),width:w,height:h});
  previousBase=start;
  used+=length;
 }
 return {width,height,mipmaps,used};
}

export async function loadTerrainKtx(T,file,color,repeat,gl){
 const asset=fileNames[file];
 if(!asset||asset.color!==color||(asset.gzip&&typeof DecompressionStream!=='function'))return null;
 const extension=gl?.getExtension('WEBGL_compressed_texture_astc');
 const format=color?extension?.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:extension?.COMPRESSED_RGBA_ASTC_6x6_KHR;
 if(!format)return null;
 const response=await fetch(asset.url,{signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error('Native terrain KTX2 HTTP '+response.status);
 let buffer=await response.arrayBuffer();
 const magic=new Uint8Array(buffer,0,Math.min(2,buffer.byteLength));
 if(asset.gzip&&magic[0]===31&&magic[1]===139){
  const raw=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  buffer=await new Response(raw).arrayBuffer();
 }
 const {width,height,mipmaps,used}=readNativeAstc(buffer,asset);
 const tex=new T.CompressedTexture(mipmaps,width,height,T.RGBA_ASTC_6x6_Format,T.UnsignedByteType);
 tex.name=file;tex.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.anisotropy=4;
 if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.userData.nativeTerrain={format,bytes:used,levels:mipmaps.length};
 tex.needsUpdate=true;
 return tex;
}
