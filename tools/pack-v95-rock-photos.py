"""python tools/pack-v95-rock-photos.py source-dir .  -- colour/normal PBR, plus CC0 receipts."""
import PIL.Image as I,sys,pathlib,json,hashlib
src,root=map(pathlib.Path,sys.argv[1:3]);dest=root/'assets/terrain/regions';ledger={}
for id,pre in [('fern_02','akina-fern'),('rock_face_02','bayin-cut'),('rock_moss_set_01','akina-moss')]:
 bank=(src/id/'textures');variants=['diff'] if id=='fern_02' else ['diff','nor_gl'];name=src/id/'src.json';m=json.loads(name.read_bytes())['gltf']['1k']['gltf'];maps={};srcs={}
 if id=='fern_02':
  import urllib.request as u
  alpha=json.loads(name.read_bytes())['Alpha']['1k']['png'];af=bank/'fern_02_alpha_1k.png';srcs[af.name]=dict(url=alpha['url'],md5=alpha['md5']);
  if not af.exists():af.write_bytes(u.urlopen(alpha['url'],timeout=45).read());
  assert hashlib.md5(af.read_bytes()).hexdigest()==alpha['md5']
 for k,v in list(m['include'].items())+[(id+'.gltf',m)]:srcs[k]={'url':v['url'],'md5':v['md5']}
 for a,n in zip(variants,['color','normal']):
  f=next(bank.glob('*_'+a+'*'));im=I.open(f).convert('RGB');im.putalpha(I.open(af).convert('L')) if id=='fern_02' else None;im.thumbnail((768 if id=='fern_02' else 1024 if n=='color' else 640,)*2,I.Resampling.LANCZOS);out=dest/(pre+'-'+n+'.webp');im.save(out,'webp',quality=(80 if n=='color' else 84),method=4);maps[out.name]=dict(bytes=out.stat().st_size,sha256=hashlib.sha256(out.read_bytes()).hexdigest())
 ledger[id]=dict(asset='https://polyhaven.com/a/'+id,license='CC0-1.0',licenseUrl='https://polyhaven.com/license',downloadedFrom='https://api.polyhaven.com/files/'+id,source=srcs,derivedMaps=maps)
(dest/'V95-ROCK-SOURCES.json').write_text(json.dumps(ledger,indent=2)+'\n')
