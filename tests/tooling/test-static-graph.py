#!/usr/bin/env python3
"""Negative controls for static delivery: a missing lazy chunk must break the build."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

root=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('coast_static',root/'tools/verify-static.py')
graph=importlib.util.module_from_spec(spec);spec.loader.exec_module(graph)

class PackageGraph(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name).resolve()
        def write(name,text=''):
            path=self.root/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_text(text)
        for name in ('index','garage'):
            write(name+'.html','<canvas></canvas><link rel="stylesheet" href="./style.css"><script type="importmap">{"imports":{"three":"./lib/vendor.js","three/addons/":"./lib/addons/"}}</script><script type="module" src="./entry.mjs"></script>')
        write('entry.mjs','import "three";import { go } from "./engine.mjs";await import("three/addons/orbit.js");')
        write('engine.mjs','export const go=()=>import( "./lazy.mjs" );')
        write('lazy.mjs','const tex=new URL("./road.webp", import.meta.url);')
        write('lib/vendor.js','export { Camera } from "./core.js";')
        write('lib/core.js','export class Camera {}')
        write('lib/addons/orbit.js');write('road.webp');write('style.css','a{background:url("./poster.webp")}');write('poster.webp')
    def test_good_and_bad_graphs(self):
        expected={'entry.mjs','engine.mjs','lazy.mjs','lib/vendor.js','lib/core.js','lib/addons/orbit.js'}
        files,modules=graph.entry_graph(self.root)
        self.assertEqual({p.relative_to(self.root).as_posix() for p in modules},expected)
        for f in ('lazy.mjs','lib/core.js','lib/addons/orbit.js','road.webp','style.css','poster.webp'):
            with self.subTest(file=f):
                p=self.root/f;original=p.read_bytes();p.unlink()
                try:
                    with self.assertRaises(FileNotFoundError):graph.entry_graph(self.root)
                finally:p.write_bytes(original)
    def test_rejects_unmapped_bare_name(self):
        (self.root/'lazy.mjs').write_text('await import("unused-provider");')
        with self.assertRaisesRegex(ValueError,'unresolved import'):graph.entry_graph(self.root)

    def test_optional_root_license_is_packaged_without_replacing_asset_notices(self):
        # Include both real entry shapes and every required third-party notice.
        for name,canvas in [('index','world'),('garage','garage-view')]:
            page=self.root/(name+'.html')
            page.write_text(page.read_text().replace('<canvas>',f'<canvas id="{canvas}">'))
        notices=['ASSET-CREDITS.md','vendor/three/LICENSE',*(
            f'assets/cars/{car}/CREDITS.md' for car in ('930','svj','f40','gt3','chiron','gtr','r8','amggt'))]
        for name in notices:
            path=self.root/name;path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text('Independent notice: '+name)
        spec=importlib.util.spec_from_file_location('coast_pack_fixture',root/'tools/package-static.py')
        builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)
        out=self.root/'dist';license_file=self.root/'LICENSE'
        with patch.object(builder,'ROOT',self.root):
            builder.package(out)
            self.assertFalse((out/'LICENSE').exists())
            terms='Project-specific terms. 保留原样。\r\n'.encode()
            license_file.write_bytes(terms)
            builder.package(out)
            self.assertEqual((out/'LICENSE').read_bytes(),terms)
            for name in notices:
                self.assertEqual((out/name).read_bytes(),(self.root/name).read_bytes())
            # Reject a linked file, preserving the last good distribution.
            license_file.unlink();license_file.symlink_to(self.root/'ASSET-CREDITS.md')
            with self.assertRaisesRegex(ValueError,'ordinary file'):
                builder.package(out)
            self.assertEqual((out/'LICENSE').read_bytes(),terms)

if __name__=='__main__': unittest.main()
