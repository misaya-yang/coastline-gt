#!/usr/bin/env python3
"""Usage: python tools/pack-v9-cliff.py <game root>. Uses the already MD5-verified CC0 Rock Face scan conversion. No new source or generated pixels."""
from pathlib import Path
from PIL import Image
import numpy as np,sys
d=Path(sys.argv[1])/'assets/terrain/regions'
a=np.asarray(Image.open(d/'desert2-albedo.webp').convert('RGB').resize((640,640),Image.Resampling.LANCZOS),np.float32)/255
Y=.26*a[:,:,0]+.61*a[:,:,1]+.13*a[:,:,2]
minv,maxv=np.percentile(Y,(1,99))
G=np.clip((Y-minv)/(maxv-minv),0,1)**.85
v=np.clip(np.stack([.34+.48*G,.35+.43*G,.34+.40*G],-1)*255,0,255).astype('uint8');Image.fromarray(v).save(d/'bedrock-albedo.webp','WEBP',quality=82,method=4)
r=np.asarray(Image.open(d/'desert2-relief.webp').convert('RGB'),np.float32)/255
xy=r[:,:,:2]*2.-1.;nz=np.sqrt(np.maximum(0.,1-(xy**2).sum(axis=2)));out=np.concatenate((r[:,:,:2],(nz*.5+.5)[:,:,None]),2);Image.fromarray(np.uint8(np.clip(out*255,0,255))).save(d/'bedrock-normal.webp','WEBP',quality=83,method=4)
