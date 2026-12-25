#!/usr/bin/env python3
"""Stage only playable assets/dependencies; verify before replacing a previous local dist."""
import argparse
import importlib.util
import os
from pathlib import Path
import shutil
import sys
sys.dont_write_bytecode=True
import tempfile

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('coast_graph',ROOT/'tools/verify-static.py')
graph=importlib.util.module_from_spec(spec);spec.loader.exec_module(graph)
ASSET_DIRS=('assets',)
DATA_SUFFIXES={'.bin','.geo','.gz','.json','.md','.mp3','.ogg','.png','.ktx2','.glb','.txt','.wav','.webp','.wasm','.jpg','.jpeg','.svg'}
OFFLINE_ONLY={
    'assets/cars/930/body.bin.gz','assets/lighting/kloppenheim06-probe.rgbe.gz',
    # Never ship retired third-party loop packs, even from a stale local checkout.
    'assets/audio/fleet-svj.wav','assets/audio/fleet-gt3.wav','assets/audio/fleet-r8.wav',
}

def package(dest):
    dest=Path(dest).resolve()
    # Build writes only to its own fixed output. Existing user folders and repo root cannot be selected.
    if dest!=ROOT/'dist': raise ValueError('Expected repository-local dist')
    required,_=graph.entry_graph(ROOT)
    required.update(ROOT/f for f in ('index.html','garage.html','ASSET-CREDITS.md','vendor/three/LICENSE'))
    # The project's own terms, if selected, accompany every release. They do
    # not replace the separately bundled third-party notices or asset credits.
    license_file=ROOT/'LICENSE'
    if license_file.is_symlink() or (license_file.exists() and not license_file.is_file()):
        raise ValueError('Root LICENSE must be an ordinary file')
    if license_file.is_file():
        required.add(license_file)
    for d in ASSET_DIRS:
        for p in (ROOT/d).rglob('*'):
            if not p.is_file(): continue
            rel=p.relative_to(ROOT)
            if 'rebuild' in rel.parts or 'node_modules' in rel.parts or any(part.startswith('.') for part in rel.parts): continue
            if str(rel) in OFFLINE_ONLY or (rel.parent.as_posix()=='assets/terrain/regions' and p.name.endswith('-light.rgbe.gz')): continue
            if p.suffix.lower() in DATA_SUFFIXES or p.name.startswith(('LICENSE','COPYING','NOTICE')): required.add(p)
    if not required: raise RuntimeError('Empty build')
    if dest.is_symlink() or (dest.exists() and not dest.is_dir()): raise ValueError('dist is not an ordinary directory')
    with tempfile.TemporaryDirectory(prefix='.coast-build-',dir=ROOT) as tmp:
        tmp=Path(tmp);stage=tmp/'next';stage.mkdir()
        for p in sorted(required):
            target=stage/p.relative_to(ROOT);target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,target)
        graph.verify(stage)
        prev=tmp/'previous'
        if dest.exists(): os.rename(dest,prev)
        try: os.rename(stage,dest)
        except BaseException:
            if prev.exists() and not dest.exists(): os.rename(prev,dest)
            raise

if __name__=='__main__':
    argparse.ArgumentParser(description=__doc__).parse_args()
    package(ROOT/'dist')
