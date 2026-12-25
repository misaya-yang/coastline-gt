#!/usr/bin/env python3
"""Verify pinned source files, pack shared photographs, and build the Blender cuts."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import urllib.request


HERE = Path(__file__).resolve().parent
DEFAULT_OUTPUT = HERE.parents[1] / 'assets/terrain/scanned-outcrops'
MAPS = (('diff','albedo',89,82), ('nor_gl','normal',92,86), ('arm','arm',83,80))


def source_file(directory, name, source, download):
    file = directory / name
    if not file.exists() and download:
        file.parent.mkdir(parents=True,exist_ok=True)
        request = urllib.request.Request(source['url'], headers={'User-Agent':'Coastline GT asset provenance'})
        with urllib.request.urlopen(request,timeout=60) as response:
            data = response.read()
    else:
        data = file.read_bytes()
    received = hashlib.sha256(data).hexdigest()
    if len(data) != source['bytes'] or received != source['sha256']:
        raise ValueError(f'Source hash or size differs for {name}: {received}')
    if not file.exists():
        file.write_bytes(data)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('--download',action='store_true',help='Fetch official files missing from the local source copy')
    cli.add_argument('--blender',default='blender')
    cli.add_argument('--output',type=Path,default=DEFAULT_OUTPUT)
    cli.add_argument('--blend',type=Path)
    args = cli.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    inputs = json.loads((DEFAULT_OUTPUT/'sources.json').read_text())
    for name, source in inputs.items():
        source_file(args.source,name,source,args.download)
    for source, channel, high, low in MAPS:
        for label, size, quality in (('',2048,high),('-low',512,low)):
            original = args.source/f'textures/coastal_cliff_01_{source}_4k.jpg'
            artifact = args.output/f'coastal-{channel}{label}.webp'
            subprocess.run(['cwebp','-quiet','-resize',str(size),str(size),'-q',str(quality),'-m','5',
                            str(original),'-o',str(artifact)],check=True)
    command = [args.blender,'-b','-t','2','--python-exit-code','1','--python',str(HERE/'sections.py'),'--',
               str(args.source/'coastal_cliff_01_4k.gltf'),'--output',str(args.output)]
    if args.blend:
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        command.extend(('--blend',str(args.blend)))
    subprocess.run(command,check=True)


if __name__ == '__main__':
    main()
