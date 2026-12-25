"""Verify the complete export, copy licence notes, and index only the portable files."""
import argparse,hashlib,json,shutil
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load(p):return json.loads(p.read_text())
def run(out):
    if out.is_relative_to(ROOT):raise ValueError('Exchange artifacts belong outside the game tree')
    reports=load(out/'blender-audit.json')
    if not reports['valid']:raise ValueError('Review failing Blender parts before indexing')
    imported={e['file']:e for e in reports['assets']}
    checked={e['name']:e for e in load(out/'validation/index.json')}
    alignments=load(out/'alignments/manifest.json')
    sources={}
    entries=[]
    for glb in sorted(out.glob('*.glb')):
        name=glb.name
        meta=load(glb.with_suffix('.json'))
        tests=checked[name]
        if (tests['warnings'] or tests['errors'] or not imported[name]['valid']
            or len({sha(glb),tests['sha256'],meta['sha256'],imported[name]['sha256']})!=1):
            raise ValueError(name+' is stale, invalid, or mismatched')
        for src,digest in meta['sourceSha256'].items():
            if src not in sources:
                sources[src]=sha(ROOT/src)
            if sources[src]!=digest:
                raise ValueError('Changed source since export: '+src)
        blend=out/'blend'/(glb.stem+'.blend')
        entries.append(dict(id=meta['id'],kind=imported[name]['kind'],lod=meta['lod'],
            file=name,sha256=meta['sha256'],sidecar=glb.stem+'.json',kit=meta.get('kit'),
            landmark=meta.get('landmark'),source=meta['source'],triangles=meta['mesh']['triangles'],
            uvTriangles=meta['mesh']['uvTriangles'],blend=blend.relative_to(out).as_posix(),
            blendSha256=sha(blend)))
    docs=[ROOT/'ASSET-CREDITS.md',ROOT/'tools/workshop/TRANSFER.md',ROOT/'tools/interchange/README.md']
    for f in (ROOT/'assets').rglob('*'):
        if f.is_file() and (f.suffix=='.md' or 'source' in f.name.lower() or 'license' in f.name.lower() or f.suffix=='.txt'):
            docs.append(f)
    # Preserve attribution paths and offline audio cuts. No private access tokens
    # or unedited Sound sessions are needed for this interchange folder.
    docs.extend(ROOT/'assets/audio/sound'/f for f in {Path(s).name for s in sources if s.endswith('.mp3')})
    for f in docs:
        destination=out/f.relative_to(ROOT)
        destination.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(f,destination)
    package=dict(format='coastline-gt.interchange',version=1,
        coordinates=dict(length='m',up='+Y',forward='+Z',driverLeft='+X',rightHanded=True),
        material=dict(colorTextures='sRGB',linear=['normal +Y','roughness G','metalness B','occlusion R','clearcoat','vertex color'],
                      pbr='glTF metallic roughness with KHR_materials extensions where present'),
        author='Coastline GT and credited original authors',credits='ASSET-CREDITS.md',
        routes='alignments/manifest.json',alignmentVersion=alignments['version'],sourceTree='tools/interchange/README.md',
        blender=reports['blender'],assets=entries)
    (out/'manifest.json').write_text(json.dumps(package,indent=2,ensure_ascii=False)+'\n')
    print(len(entries),'audited files,',len(sources),'input checksums,',len(docs),'licence, build and audio files')
if __name__=='__main__':
    cmd=argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('directory',type=Path)
    run(cmd.parse_args().directory.resolve())
