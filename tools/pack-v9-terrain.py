#!/usr/bin/env python3
"""Build game-local photographic derivatives from verified Poly Haven originals.
Usage: python tools/pack-v9-terrain.py <downloads dir> <game dir>. Game uses no vendor API.
Input files: {key}_diff.jpg, {key}_nor_gl.jpg, {key}_rough.jpg, {id}_env.hdr;
plus <slug>.json from https://api.polyhaven.com/files/<slug>. Ids are below.
"""
from pathlib import Path
import sys,io,json,hashlib,gzip,math,re
from PIL import Image
import numpy as np
src=Path(sys.argv[1]); out=Path(sys.argv[2])/'assets/terrain/regions';out.mkdir(exist_ok=True,parents=True)
scans={'bayin':'withered_grass','bayin2':'rocky_gravel','alpine':'rocky_terrain','alpine2':'snow_02','desert':'red_sand','desert2':'rock_face','city':'concrete_floor','city2':'rusty_corrugated_iron','forest':'forest_floor','forest2':'mossy_rock','coast2':'plastered_wall_02','akina':'forrest_ground_01','akina2':'rocks_ground_05'}
envs={'bayin':('kloofendal_48d_partly_cloudy',[-.57,.66,-.31]),'alpine':('snowy_hillside',[-.48,.53,.60]),'desert':('the_lost_city',[-.76,.31,.53]),'city':('docklands_01',[-.62,.20,-.75]),'forest':('forest_slope',[.58,.31,.69]),'akina':('narrow_moonlit_road',[-.58,.52,-.61])}
manifest={}
def checked(key,id,typ):
 path=src/(key+'_'+typ+('.hdr' if typ=='env' else '.jpg')); original=path.read_bytes()
 j=json.load(open(src/(id+'.json')));k={'diff':'Diffuse','rough':'Rough','nor_gl':'nor_gl','env':'hdri'}[typ]; q=j[k]['1k']['hdr' if typ=='env' else 'jpg']; assert q['md5']==hashlib.md5(original).hexdigest(),str(path)+' upstream hash mismatch'
 manifest.setdefault(id,{'license':'CC0-1.0','source':'https://polyhaven.com/a/'+id,'maps':{}})['maps'][k]={'url':q['url'],'md5':q['md5'],'bytes':len(original)};return original
def decodehdr(raw):
 f=io.BytesIO(raw)
 while True:
  s=f.readline()
  if not s:raise ValueError('no header')
  if s.startswith(b'-Y '):h,w=[int(n) for n in re.findall(rb'\d+',s)];break
 buf=np.empty((h,4,w),dtype=np.uint8)
 for row in buf:
  head=f.read(4);assert head[:2]==b'\2\2' and (head[2]*256+head[3])==w
  for channel in row:
   i=0
   while i<w:
    l=f.read(1)[0]
    if l>128:channel[i:i+l-128]=f.read(1)[0];i+=l-128
    else:channel[i:i+l]=np.frombuffer(f.read(l),dtype=np.uint8);i+=l
 e=buf[:,3].astype(np.float32)-136
 return np.transpose(buf[:,:3],(0,2,1)).astype(np.float32)*np.exp2(e)[:,:,None]
for key,id in scans.items():
 if not (src/(key+'_diff.jpg')).exists():continue
 alb=Image.open(io.BytesIO(checked(key,id,'diff'))).convert('RGB');nor=Image.open(io.BytesIO(checked(key,id,'nor_gl'))).convert('RGB');rough=Image.open(io.BytesIO(checked(key,id,'rough'))).convert('L')
 crop=key in ['coast2','city2']; size=768 if crop else 1024;alb=alb.resize((size,size),Image.Resampling.LANCZOS);alb.save(out/(key+'-albedo.webp'),quality=83,method=5)
 nr=nor.resize((512,512),Image.Resampling.LANCZOS).split(); packed=Image.merge('RGB',(nr[0],nr[1],rough.resize((512,512),Image.Resampling.LANCZOS)));packed.save(out/(key+'-relief.webp'),quality=90,method=5)
 mean=np.asarray(alb.resize((1,1),Image.Resampling.BOX)).reshape(3)/255;lin=np.where(mean<.04045,mean/12.92,((mean+.055)/1.055)**2.4)
 manifest[id]['neutralLinear']=[round(a,3) for a in lin];print(key,id,'avg',manifest[id]['neutralLinear'],flush=True)
for key,(id,d) in envs.items():
 if not (src/(key+'_env.hdr')).exists():continue
 hdr=decodehdr(checked(key,id,'env'))
 top=hdr[:hdr.shape[0]//2-5];lum=top@np.array([.2126,.7152,.0722]); hottest=np.quantile(lum,.9991); yy,xx=np.nonzero(lum>=hottest);ang=2*np.pi*(xx/hdr.shape[1]-.5);az0=np.arctan2(np.mean(np.sin(ang)),np.mean(np.cos(ang)))
 needed=round(hdr.shape[1]*(math.atan2(d[2],d[0])-az0)/(2*math.pi))
 hdr=np.roll(hdr,needed,axis=1)
 # Neutralize absolute capture exposure, preserve scene-linear ratios and hues.
 lum=hdr@np.array([.2126,.7152,.0722]);target=.13 if key=='akina' else .345;scale=target/max(.0001,np.quantile(lum,.60));hdr=np.minimum(hdr*scale,128.)
 def resize(w,h):
  return np.stack([np.asarray(Image.fromarray(hdr[:,:,c]).resize((w,h),Image.Resampling.BOX)) for c in range(3)],axis=-1)
 rad=resize(256,128);exp=np.floor(np.log2(np.maximum(1e-12,rad.max(axis=2)))).astype(int)+1;rgb=(rad*np.exp2(8-exp)[:,:,None]).clip(0,255).astype(np.uint8);packed=np.concatenate([rgb,(exp+128).clip(0,255).astype(np.uint8)[:,:,None]],axis=2);(out/(key+'-light.rgbe.gz')).write_bytes(gzip.compress(packed.transpose(2,0,1).tobytes(),6,mtime=0))
 # The other regional plates are produced by bake-regional-sky.py.
 if key not in ("akina","city"):continue
 img=s=np.maximum(0,resize(1024,512));img=np.clip((s*(2.51*s+.03))/(s*(2.43*s+.59)+.14),0,1);img=np.where(img<=.0031308,12.92*img,1.055*np.power(img,1/2.4)-.055)
 Image.fromarray((img*255+.5).astype(np.uint8)[:256]).save(out/(key+'-sky.webp'),quality=82,method=5)
 print(key,'HDR',id,scale,flush=True)
(out/'SOURCES.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
