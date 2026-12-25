"""Create glTF 2.0 delivery copies outside the static site. Requires Playwright."""
import argparse,base64,hashlib,json,struct,threading
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote,urlsplit
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class LocalServer(ThreadingHTTPServer):
    request_queue_size=128
class Content(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def save(path,obj):path.write_text(json.dumps(obj,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
def run():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('output',type=Path)
    a.add_argument('--cars',nargs='*',help='Vehicle IDs. Omit for the full fleet, pass empty to skip.')
    a.add_argument('--sites',nargs='*',help='Circuit IDs. Omit for all seven, pass empty to skip.')
    a.add_argument('--kit',choices=['stock','track','rally','street','drift'],default='stock')
    a.add_argument('--compact',action='store_true',help='Use the actual game low-detail asset selection')
    args=a.parse_args()
    out=args.output.resolve()
    if out.is_relative_to(ROOT):a.error('Use an external output directory, outside the site and source tree.')
    out.mkdir(exist_ok=True,parents=True)
    with LocalServer(('127.0.0.1',0),partial(Content,directory=ROOT)) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(channel='chrome',headless=True,args=['--disable-gpu'])
        page=browser.new_page()
        def open_page():
            page.route('**/exchange.html',lambda r:r.fulfill(content_type='text/html',body="""<!doctype html>
              <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>"""))
            page.goto(f'http://127.0.0.1:{server.server_port}/exchange.html')
        open_page()
        api="import('/tools/interchange/assemble.mjs')"
        cat=page.evaluate(api+'.then(m=>m.catalogue())')
        # The catalogue imports the assembler and its static dependencies.
        # Observe these in a fresh realm for the first asset as well.
        page.close()
        page=browser.new_page()
        open_page()
        for kind,values,valid in [('car',args.cars,cat['cars']),('site',args.sites,cat['circuits'])]:
            for item in values if values is not None else valid:
                if item not in valid:a.error('Unknown catalogue entry '+item)
                spec=dict(type=kind,id=item,kit=args.kit,low=args.compact)
                name=f'{kind}-{item}'+('-'+args.kit if kind=='car' and args.kit!='stock' else '')+('-low' if args.compact else '')
                temp=out/(name+'.part')
                with temp.open('wb') as sink:
                    page.expose_function('writeChunk',lambda data:sink.write(base64.b64decode(data)))
                    failures=[]
                    inputs={'tools/export-interchange.py'}
                    def observe(response):
                        if response.status>=400:failures.append((response.url,response.status))
                        url=urlsplit(response.url)
                        if url.hostname=='127.0.0.1':
                            raw=unquote(url.path.lstrip('/'))
                            file=(ROOT/raw).resolve()
                            if file.is_relative_to(ROOT) and file.is_file():inputs.add(raw)
                    page.on('requestfailed',lambda req:failures.append((req.url,req.failure)))
                    page.on('response',observe)
                    page.on('console',lambda m:failures.append(m.text) if m.type=='error' else None)
                    meta=page.evaluate('args=>'+api+'.then(m=>m.assemble(args))',spec)
                    if meta.get('audio'):inputs.add(meta['audio']['url'])
                    inputs.add(meta['source'])
                    if failures:raise RuntimeError(f'Incomplete sources for {name}: {failures}')
                with temp.open('rb') as f:
                    magic,version,size,span,typ=struct.unpack('<4sIII4s',f.read(20))
                    assert (magic,version,size,typ)==(b'glTF',2,temp.stat().st_size,b'JSON')
                    model=json.loads(f.read(span))
                assert model['meshes'] and model['materials'] and all('uri' not in img for img in model.get('images',[]))
                path=out/(name+'.glb')
                temp.replace(path)
                meta.update(bytes=size,sha256=digest(path),gltfExtensions=model.get('extensionsUsed',[]),
                            gltfMeshes=len(model['meshes']),embeddedImages=len(model.get('images',[])))
                meta['sourceSha256']={src:digest(ROOT/src) for src in sorted(inputs)}
                save(out/(name+'.json'),meta)
                print(name,meta['mesh']['triangles'],'tris',size,'bytes',meta['embeddedImages'],'images',flush=True)
                page.close()
                page=browser.new_page()
                open_page()
        browser.close()
        server.shutdown()
if __name__=='__main__':run()
