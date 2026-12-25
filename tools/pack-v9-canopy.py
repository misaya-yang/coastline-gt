#!/usr/bin/env python3
"""Usage: python tools/pack-v9-canopy.py <official 1K leaves_diff.jpg + leaves_alpha.jpg dir> <game root>.
UV padding in the source sheet is excluded; individually captured leaves are composed into four original sprays.
"""
import json,hashlib,sys
from pathlib import Path
from PIL import Image,ImageDraw
s=Path(sys.argv[1]);root=Path(sys.argv[2]);d=root/'assets/terrain'/'regions';expected={'leaves_diff':'315cbc2cebfb399e649ccd39112c109a','leaves_alpha':'d36f9fbfa91af8dc1bca0cbafee70070'}
for k,h in expected.items():assert hashlib.md5((s/(k+'.jpg')).read_bytes()).hexdigest()==h
im=Image.open(s/'leaves_diff.jpg').convert('RGB');mask=Image.open(s/'leaves_alpha.jpg').convert('L')
# Crops in source-pixel half-scale; polygon isolates leaf lamina rather than atlas padding. Original leaf vein, pigmentation and silhouette preserved.
forms=[[(14,125),(23,108),(43,100),(72,94),(88,88),(91,105),(85,117),(65,131),(39,144),(22,142)],[(27,188),(38,175),(53,169),(82,163),(100,160),(102,171),(93,185),(70,197),(41,203)],[(119,153),(132,146),(147,144),(169,151),(178,161),(188,173),(182,179),(163,182),(148,177),(130,169)],[(289,232),(299,226),(315,222),(340,228),(352,239),(350,247),(336,256),(313,258),(298,250)],[(368,135),(370,117),(384,101),(401,92),(418,87),(422,98),(421,118),(414,129),(399,142),(379,148)],[(293,284),(301,279),(317,276),(332,277),(349,284),(352,291),(344,300),(322,306),(302,301)]]
leaves=[]
for points in forms:
 poly=Image.new('L',im.size);ImageDraw.Draw(poly).polygon([(x*2,y*2)for x,y in points],fill=255);import PIL.ImageChops as C;alpha=C.multiply(poly,mask);box=alpha.getbbox();leaf=im.convert('RGBA');leaf.putalpha(alpha);leaves.append(leaf.crop(box))
a=Image.new('RGBA',(768,192),(80,88,59,0))
import math,random
for k in range(4):
 r=random.Random(1099+151*k);tile=Image.new('RGBA',(192,192));tw=ImageDraw.Draw(tile);x0=96.;lean=r.uniform(-24,25);nodes=[]
 def xy(t):return 96+lean*t+7*math.sin(t*3.1),179-162*t
 tw.line([xy(t/14)for t in range(15)],fill=(82,79,49,230),width=2)
 for i in range(9):
  t=.115+i*.093; x,y=xy(t);side=1 if i%2 else -1; nx=x+side*(41+20*math.sin(t*3.14))*r.uniform(.8,1.1);ny=y-r.uniform(12,23);tw.line([(x,y),(nx,ny)],fill=(91,89,52,228),width=2)
  for m in range(3):
   f=.27+m*.32;sx=x+(nx-x)*f;sy=y+(ny-y)*f;leaf=leaves[(i+m+2*k)%len(leaves)].copy();w=r.randint(28,44);leaf.thumbnail((w,round(w*.78)),Image.Resampling.LANCZOS);ang=(13 if side>0 else 158)+(m%2*36-18)+r.uniform(-18,19);leaf=leaf.rotate(ang,Image.Resampling.BICUBIC,expand=True);tile.alpha_composite(leaf,(round(sx-leaf.width/2),round(sy-leaf.height*.62)))
 top=leaves[(k+1)%len(leaves)].copy();top.thumbnail((39,35));top=top.rotate(57,Image.Resampling.BICUBIC,expand=True);x,y=xy(1);tile.alpha_composite(top,(int(x-top.width*.5),int(y-top.height*.5)));a.alpha_composite(tile,(192*k,0))
a.save(d/'akina-broadleaf.webp','WEBP',quality=87,method=6,exact=True)
