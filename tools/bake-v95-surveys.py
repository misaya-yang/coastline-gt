"""Write the two selected-only, quantized DEM grids used by the scene. Run from repo root.
Usage: python tools/bake-v95-surveys.py LOCATION_OF_SKADI_HGT_GZ
SRTM 1 arc sec HGT elevations in meters, big-endian, inclusive north-west origin.
The courses, original road engineering and verge surfaces are independent of the survey.
"""
import gzip, hashlib, json, math, pathlib, struct, sys
import numpy as np
from scipy.ndimage import map_coordinates,gaussian_filter
base=pathlib.Path(sys.argv[1]);dest=pathlib.Path('assets/terrain/regions'); n=241;radius=2040
specs={
 'bayin':('N42E084',42,84,42.753,84.381,15.9,2.43,.197,2385,24),
 'akina':('N36E138',36,138,36.4738,138.8639,2.38,-.56,.47,1080,45)}
hist={}
for id,(src,ilat,ilon,lat,lon,horiz,angle,vertical,datum,floor) in specs.items():
 data=(base/(src+'.hgt.gz')).read_bytes(); h=np.frombuffer(gzip.decompress(data),'>i2').reshape(3601,3601).astype('f4')
 x,z=np.meshgrid(np.linspace(-radius,radius,n),np.linspace(-radius,radius,n));east=(x*np.cos(angle)-z*np.sin(angle))*horiz;north=(x*np.sin(angle)+z*np.cos(angle))*horiz;u=3600*(lat+np.degrees(north/6371000)-ilat);v=3600*(lon+np.degrees(east/(6371000*math.cos(math.radians(lat))))-ilon);Y=map_coordinates(h,[3600-u,v],order=1,mode='nearest');Y=np.maximum(Y,0);height=floor+(Y-datum)*vertical
 if id=='akina': height=np.maximum(-28,height) # lowlands outside this fictional closed pass; never the public road datum
 # Surface concavity from 125–220 world metres of surveyed ground. The second channel
 # retains the measured hollows/re-entrants when summits are reduced for game scale.
 conc=(gaussian_filter(height,5.7)-height)/(7.5 if id=='akina' else 13.0); shade=np.uint8(np.rint(127.5+127.5*np.tanh(conc)))
 payload=struct.pack('<4sHh',b'HT95',n,radius)+np.rint(height*8).astype('<i2').tobytes()+shade.tobytes();out=dest/(id+'-survey95.bin.gz');out.write_bytes(gzip.compress(payload,9,mtime=0))
 hist[id]=dict(source='https://s3.amazonaws.com/elevation-tiles-prod/skadi/'+src[:3]+'/'+src+'.hgt.gz',provider='NASA/NGA SRTM via Mapzen Terrain Tiles; distributed by AWS Open Data',inputSha256=hashlib.sha256(data).hexdigest(),derivativeSha256=hashlib.sha256(out.read_bytes()).hexdigest(),bytes=out.stat().st_size,points=n*n,sourceResolution='1 arcsecond',worldRadiusM=radius,nominalWorldPitchM=2*radius/(n-1),centreLatLon=[lat,lon],horizontalRealPerGameMetre=horiz,rotationRadians=angle,verticalGamePerRealMetre=vertical,realVerticalDatumM=datum,gameVerticalOriginM=floor,mappedElevationRangeGameM=[round(float(height.min()),2),round(float(height.max()),2)],coverage='Outer Tian Shan/Bayanbulak basin, Xinjiang' if id=='bayin' else 'Haruna volcanic complex, Gunma')
print(json.dumps(hist,indent=2));(dest/'SURVEY95-SOURCES.json').write_text(json.dumps(hist,indent=2)+'\n')
