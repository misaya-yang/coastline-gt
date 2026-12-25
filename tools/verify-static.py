#!/usr/bin/env python3
"""Check the actual browser entry graphs and licensed local content. No network/hosting account."""
import argparse
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

# Covers the import forms actually used here, including deferred imports. This is
# not a general JS parser. Computed filenames are additionally covered by content
# fixture tests and live-browser resource checks.
IMPORTS = re.compile(r"""\b(?:from\s*|import\s*\(\s*|import\s*)["']([^"'\s]+)["']""")
LITERAL_URL = re.compile(r"""new\s+URL\(\s*["'](\.[^"'\n]*)["']\s*,\s*import\.meta\.url\s*\)""")
CSS_URL = re.compile(r"""url\(\s*["']?([^)"']+)""")
MARKDOWN_URL = re.compile(r"""\]\(([^)]+)\)""")

class Entry(HTMLParser):
    def __init__(self):
        super().__init__()
        self.resources = []
        self.modules = []
        self.imports = {}
        self.importmap = False
    def handle_starttag(self, tag, attr):
        a = dict(attr)
        self.importmap = tag == 'script' and a.get('type') == 'importmap'
        if tag == 'script' and a.get('type') == 'module' and a.get('src'):
            self.modules.append(a['src'])
        if tag in ('script', 'img', 'source', 'a', 'link'):
            if a.get('src') or a.get('href'): self.resources.append((tag, a.get('src') or a['href']))
    def handle_endtag(self, tag):
        if tag == 'script': self.importmap = False
    def handle_data(self, data):
        if self.importmap: self.imports.update(json.loads(data)['imports'])

def inside(root, path):
    path = path.resolve()
    if not path.is_relative_to(root): raise ValueError('Reference escaped package: '+str(path))
    return path

def local(root, parent, spec):
    url=urlsplit(spec)
    if url.scheme == 'data' or (not url.path and not url.netloc and not url.scheme): return None
    if url.scheme or url.netloc or url.path.startswith('/'):
        raise ValueError(f'Expected a portable local reference in {parent.name}: {spec}')
    return inside(root, parent.parent / unquote(url.path))

def check_reference(root, parent, spec, files):
    p=local(root,parent,spec)
    if p is None: return
    if p.is_dir(): return
    if not p.is_file(): raise FileNotFoundError(f'{parent.relative_to(root)} -> missing {spec}')
    files.add(p)

def entry_graph(root):
    root=Path(root).resolve()
    files=set()
    modules=set()
    for entryname in ('index.html', 'garage.html'):
        html=root/entryname
        parser=Entry(); parser.feed(html.read_text())
        if not parser.modules: raise ValueError('No browser module entry in '+entryname)
        for tag,spec in parser.resources:
            # Only navigation may choose to leave the local app. Scripts/images/styles must not.
            if tag=='a' and urlsplit(spec).scheme in ('https','http','mailto'): continue
            check_reference(root,html,spec,files)
        queue=[local(root,html,s) for s in parser.modules]
        seen=set()
        while queue:
            p=queue.pop()
            if p in seen: continue
            seen.add(p);files.add(p);modules.add(p)
            source=p.read_text()
            for spec in IMPORTS.findall(source):
                if spec.startswith('node:'): continue  # file:// dev fallback in car loaders
                if spec.startswith('.'): target=local(root,p,spec)
                else:
                    hits=[k for k in parser.imports if k==spec or (k.endswith('/') and spec.startswith(k))]
                    if not hits: raise ValueError(f'{p.relative_to(root)}: unresolved import {spec}')
                    k=max(hits,key=len);target=local(root,html,parser.imports[k]+spec[len(k):])
                if target is None or not target.is_file(): raise FileNotFoundError(f'{p.relative_to(root)} -> missing import {spec}')
                queue.append(target)
            for name in LITERAL_URL.findall(source): check_reference(root,p,name,files)
    for css in tuple(f for f in files if f.suffix=='.css'):
        for name in CSS_URL.findall(css.read_text()): check_reference(root,css,name.strip(),files)
    return files, modules

def verify(directory, hosting=None):
    root=Path(directory).resolve()
    files, modules=entry_graph(root)
    for typ, tag in [('index.html','id="world"'), ('garage.html','id="garage-view"')]:
        if tag not in (root/typ).read_text(): raise ValueError('Missing game canvas: '+typ)
    for name in ('ASSET-CREDITS.md','vendor/three/LICENSE',
                 *(f'assets/cars/{x}/CREDITS.md' for x in ('930','svj','f40','gt3','chiron','gtr','r8','amggt'))):
        if not (root/name).is_file(): raise FileNotFoundError('Missing distributable credit: '+name)
    for credit in [root/'ASSET-CREDITS.md',*(root/'assets/cars').glob('*/CREDITS.md')]:
        for spec in MARKDOWN_URL.findall(credit.read_text()):
            if urlsplit(spec).scheme:continue
            check_reference(root,credit,spec,files)
    if hosting:
        manifest=json.loads(Path(hosting).read_text())
        if manifest.get('static',{}).get('directory')!='dist':
            raise ValueError('Hosting directory must match dist')
    items=[p for p in root.rglob('*') if p.is_file()]
    print(f'PASS static: 2 browser entries, {len(modules)} reachable JS modules, {len(items)} files, {sum(p.stat().st_size for p in items):,} bytes; local links & vehicle credits verified.')

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('directory',nargs='?',default='dist')
    ap.add_argument('--hosting',metavar='JSON',help='optional: also validate a Sites deployment manifest')
    args=ap.parse_args()
    verify(args.directory,args.hosting)
