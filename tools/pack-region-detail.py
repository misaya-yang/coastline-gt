"""Bake close-view port material and forest/desert swatches from the game's existing CC0 photographs.
Usage: python tools/pack-region-detail.py [source assets/terrain] [output directory]. No downloads.
"""
from pathlib import Path
import sys,math
import numpy as np
from PIL import Image,ImageFont,ImageDraw,ImageFilter
src=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'assets/terrain'
out=Path(sys.argv[2]) if len(sys.argv)>2 else src/'detail-v9';out.mkdir(exist_ok=True,parents=True)
rng=np.random.default_rng(149925)
def gray(f,w,h):
 a=np.asarray(Image.open(src/f).convert('L').resize((w,h),Image.Resampling.LANCZOS)).astype(float);return (a-a.mean())/(a.std()+1)
def write(a,n,q=82):Image.fromarray(np.uint8(np.clip(a,0,255))).save(out/n,quality=q,method=6)
def pat(tex,c,contr=10):return np.array(c,dtype=float)[None,None,:]+tex[:,:,None]*contr
def font(sz):
 for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf','/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf']:
  if Path(p).is_file():return ImageFont.truetype(p,sz)
 return ImageFont.load_default()
def txt(d,x,y,s,size,fill):
 d.text((x,y),s,font=font(size),fill=fill,stroke_width=0)
# One four-region atlas; each panel's UV maps only to its own locked section, no proprietary shipping lines/logotypes.
atlas=Image.new('RGB',(1024,1024))
for k in range(4):
 W,H=512,256;g=gray('regions/city2-albedo.webp',W,H);con=gray('regions/city-albedo.webp',W,H)
 yy,xx=np.mgrid[:H,:W];freq=2*np.pi*(xx-10)/19.3;flute=(np.maximum(0,np.sin(freq))**2)*15-np.maximum(0,-np.sin(freq)*1.3)*16
 a=pat(g,[(130,64,48),(43,92,97),(67,83,83),(139,120,82)][k],8.3)+flute[:,:,None]
 a-=np.maximum(0,(yy-186)/70)[:,:,None]*(8+np.maximum(g,0)[:,:,None]*7)
 a*=np.where((yy<9)|(yy>246),.82,1)[:,:,None]
 img=Image.fromarray(np.uint8(np.clip(a,0,255)));d=ImageDraw.Draw(img)
 txt(d,24,36,['MERIDIAN','PACIFIC','NORTH  QUAY','ATLAS'][k],37,(222,214,185));txt(d,27,82,['F R E I G H T','L I N E S','S H I P P I N G','M A R I N E'][k],12,(220,211,189))
 txt(d,401,31,str([73624,54213,55239,82486][k]),15,(224,215,181));txt(d,405,54,'22 G1',12,(225,219,186))
 txt(d,24,216,'CARGO  /  30 480 KG',10,(220,205,168))
 for cx in [4,496]:
  for cy in [4,236]:
   d.rectangle((cx,cy,cx+11,cy+16),fill=(79,78,66));d.rounded_rectangle((cx+3,cy+5,cx+8,cy+10),2,fill=(41,40,35))
 atlas.paste(img,((k%2)*512,(k//2)*256))
W,H=512,512;g=gray('regions/city-albedo.webp',W,H);a=pat(g,(135,104,82),11);Y,X=np.mgrid[:H,:W]
for y in range(0,H,15):
 off=14*((y//15)%2)
 for x in range(-35,W,31):
  x+=off;c=rng.normal(0,9);a[y+1:y+13,max(0,x+1):max(0,min(W,x+29))]+=np.array([c,c*.65,c*.40])
 a[y:y+1]*=.77;a[y+13:y+15]=np.array([116,110,94])+g[y+13:y+15,:,None]*5
 for x in range(-35+off,W,31):a[y+1:y+13,max(0,x):max(0,min(W,x+1))]*=.68
brick=Image.fromarray(np.uint8(np.clip(a,0,255)));atlas.paste(brick,(0,512));img=brick.copy();d=ImageDraw.Draw(img)
d.rectangle((15,43,497,204),fill=(74,87,83),outline=(186,174,138),width=5);txt(d,34,48,'MERIDIAN',77,(224,213,177));txt(d,40,149,'C O L D   S T O R A G E',26,(222,213,183))
d.rectangle((53,296,467,421),fill=(164,149,121),outline=(102,97,80),width=3);txt(d,74,337,'Q U A Y   0 9',37,(56,66,65));txt(d,73,305,'MUNICIPAL FREIGHT DEPOT',12,(67,73,66));atlas.paste(img,(512,512));atlas.save(out/'harbor-atlas.webp',quality=85,method=6)
# Build an irregular branch from 19 original CC0 pine sprigs on alpha.
t=Image.open(src/'pine-sprays.webp').convert('RGBA');w,h=t.size;tile=t.crop((0,0,w//4,h));im=tile.crop(tile.getbbox()).resize((158,184),Image.Resampling.LANCZOS)
size=256;cx=128;cy=246;bg=Image.new('RGBA',(size,size))
def spray(x,y,w,h,angle,light=1):
 out=im.resize((w,h),Image.Resampling.LANCZOS);ar=np.array(out);ar[:,:,:3]=np.uint8(np.clip(ar[:,:,:3].astype(float)*np.array([.79,.95,.83])[None,None,:]*light+np.array([5,9,6])[None,None,:],0,255));out=Image.fromarray(ar);c=Image.new('RGBA',(size,size));c.alpha_composite(out,dest=(round(x-w/2),round(y-h)));c=c.rotate(angle,Image.Resampling.BICUBIC,center=(x,y));bg.alpha_composite(c)
for i,(y,w,h,ang,dx) in enumerate([(240,51,121,53,0),(226,58,126,54,0),(203,56,126,54,0),(181,54,112,44,0),(156,52,103,42,0),(130,48,93,38,0),(106,45,79,30,0),(83,39,67,20,0)]):
 for sign in [-1,1]:spray(cx+dx,y-(5 if sign>0 else 0),w+(i%2)*4,h+(6 if sign>0 else -2),sign*ang,.86+.12*i/7)
spray(128,247,52,133,-3,.91);spray(128,178,60,117,-2,.99);spray(128,103,61,96,0,1.10)
b=bg.getbbox();bg=bg.crop(b).resize((192,230),Image.Resampling.LANCZOS);bg.save(out/'douglas-spray.webp',quality=88,method=1)
# Desert cliff scarp. The vertical mineral staining and dark flecks are the source photograph;
# deposition bands are warped in metres during geometry creation rather than camera space.
W,H=512,512;y,x=np.mgrid[:H,:W];fine=gray('regions/desert2-albedo.webp',W,H);sand=gray('regions/desert-albedo.webp',W,H)
lane=np.sin(2*np.pi*(y+2.4*np.sin(x*.025)+1.9*np.sin(x*.007))/76.)
silt=(np.power(np.maximum(0,lane),5)*13+np.power(np.maximum(0,np.cos((y+.008*x)*.083)),18)*6)
a=pat(fine,(182,133,93),10)+sand[:,:,None]*[2.2,1.9,1.7]+silt[:,:,None]*[1.0,.95,.82]
write(a,'sandstone.webp',83)
# PBR source maps store normal-X/Y in R/G and measured roughness in B. The packed output
# is real XYZ normal + ORM for Three, not the material's albedo fed through a bump filter.
def surface_maps(base,name,kind):
 side=1024 if kind=='port' else 512
 def read(f):
  return np.array(Image.open(src/'regions'/(f+'-relief.webp')).convert('RGB').resize((side,side),Image.Resampling.LANCZOS),dtype=float)/255.
 nor=read(base);R=nor[:,:,0]*2-1;G=nor[:,:,1]*2-1;rough=nor[:,:,2];yy,xx=np.mgrid[0:side,0:side]
 if kind=='port':
  masonry=read('city');sl=yy>=512;R=np.where(sl,(masonry[:,:,0]*2-1)*.72,R*.38+np.cos((xx%512-10)*2*np.pi/19.3)*.26)
  G=np.where(sl,(masonry[:,:,1]*2-1)*.72,G*.46)
  mortar=(yy%15>12)&sl;G=np.where(mortar,G+.17,G);rough=np.where(sl,.72+.23*masonry[:,:,2],.25+.66*rough)
  metallic=np.where(sl,.02,.42+.40*np.clip((.81-rough)/.54,0,1))
 else:
  R=R*.67;G=G*.72+np.sin((yy+2.4*np.sin(xx*.025)+1.9*np.sin(xx*.007))*2*np.pi/76.)*.095
  rough=np.clip(.63+.32*rough,0,1);metallic=np.zeros_like(rough)
 nn=np.sqrt(R*R+G*G+1);N=np.stack([.5+.5*R/nn,.5+.5*G/nn,.5+.5/nn],-1)
 # A uniform R channel stands for unoccluded texels; G=roughness, B=metalness.
 orm=np.stack([np.ones_like(rough),rough,metallic],axis=-1)
 write(N*255,name+'-normal.webp',81);write(orm*255,name+'-orm.webp',81)
surface_maps('city2','harbor','port');surface_maps('desert2','sandstone','geology')
