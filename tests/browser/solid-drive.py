#!/usr/bin/env python3
"""Replay off-road keyboard crashes into rendered geometry in local Chrome.

Example: python3 tests/browser/solid-drive.py --url http://127.0.0.1:8090 --output /tmp/solid
Use --baseline on the older build. The launch station replaces grid 8 m once,
on the road at rest. W and N stay down through the same frames in both runs.
After a hard stop, hold S to verify that the driver can back away.
The RAF clock is stepped for repeatability. These captures do not measure FPS.
"""
import argparse
import json
import math
import os
import runpy
from pathlib import Path

from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

CLOCK = runpy.run_path(str(Path(__file__).with_name('drive-replay.py')))['CLOCK']
# On a bend the tangent crosses the shoulder through an actual gap in the steel.
# Positions are mesh-instance origins, not proxy centres from the collision index.
CASES = {
    'fir': ('forest', 'chiron', 5007.79336, 'Alder timber / mature Douglas-fir 0', 655.17819, -391.43151, 196),
    'cedar': ('forest', 'chiron', 872.36191, 'Alder timber / redcedar 0', -492.57943, 382.99100, 180),
    'boulder': ('yunling', 'f40', 3778.0254, 'Yunling / glacial cobbles', 536.89136, 194.50174, 232),
    'shingle': ('yunling', 'f40', 886.0, 'Yunling / glacial cobbles', -576.31592, 144.58202, 236),
}

# The observer only reads the displayed LOD. Intersect the actual triangles of
# one visible instance, not the InstancedMesh bounds or a worldSolids proxy.
WITNESS = """({name,x,z})=>{
 const {T,terrain,track,halfWidth,halfLength}=solidAudit,view=__coastState();
 const start=track.sample(solidAudit.start),forward=new T.Vector3(Math.sin(start.yaw),0,Math.cos(start.yaw));
 const right=new T.Vector3(forward.z,0,-forward.x),m=new T.Matrix4(),ray=new T.Raycaster();
 const ground=(terrain.renderedGroundY??terrain.groundY)(x,z),roots=[],points=[];
 const target=new T.Vector3(x,ground,z),offset=right.dot(target.clone().sub(start));
 terrain.group.traverseVisible(o=>{
  if(!o.isInstancedMesh||!o.name.startsWith(name))return;
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);
   if(Math.hypot(x-m.elements[12],z-m.elements[14])>.04)continue;
   roots.push({mesh:o.name,instance:i,origin:m.elements.slice(12,15)});
   const mesh=new T.Mesh(o.geometry,o.material);
   mesh.matrixWorld.copy(m);
   for(const height of [.27,.42,.64,.86,1.1,1.35,1.55,1.85])for(let j=-10;j<=10;j++){
    const across=j*halfWidth/11;
    const origin=target.clone().addScaledVector(right,across-offset).addScaledVector(forward,-6);
    origin.y+=height;ray.set(origin,forward);
    const hit=ray.intersectObject(mesh,false)[0];
    if(hit)points.push({point:hit.point.toArray(),across,height,distance:hit.distance});
   }
  }
 });
 points.sort((a,b)=>a.distance-b.distance);
 const road=track.project(x,z);
 return {roots,ground,offset,halfWidth,halfLength,station:road.s,branch:road.branchId,
         branchS:road.branchS,framePosition:view.position,points:points.length,
         front:points.find(p=>p.height<=.89),samples:points.map(h=>h.point)};
}"""

BATCH = """n=>{
 const rows=[];
 for(let i=0;i<n;i++){
  advance(1);
  const q=__coastState();
  if(q.mode!=='drive'||(q.time>.034&&(!q.throttle||!q.nitroHeld)))throw Error('Keyboard input lost');
  const {time,s,branchId,branchS,roadOffset,yaw,position,visualPosition,speed,surface,airborne,impact,
         impactType,railContact,postHits,solidHits,lastSolidHit}=q;
  rows.push({time,s,branchId,branchS,roadOffset,yaw,position,visualPosition,speed,surface,airborne,impact,
             impactType,railContact,postHits,solidHits,lastSolidHit});
 }
 return rows;
}"""


def distances(rows, mesh):
    fx, _, fz = mesh['front']['point']
    for row in rows:
        px, py, pz = row['position']
        sin, cos = math.sin(row['yaw']), math.cos(row['yaw'])
        along = (fx-px)*sin + (fz-pz)*cos
        row['frontGap'] = along - mesh['halfLength']
        row['clearance'] = min(max(abs((x-px)*sin + (z-pz)*cos)-mesh['halfLength'],
                                   abs((x-px)*cos - (z-pz)*sin)-mesh['halfWidth'], py-y, y-py-1.1)
                               for x, y, z in mesh['samples'])


def run(page, args, key):
    circuit, car, start, name, x, z, frame = CASES[key]
    options = dict(circuit=circuit, car=car, scene='regional', weather='clear', quality=args.quality,
                   layout='grand' if circuit == 'forest' else 'classic')
    resolution = '720p' if args.quality in ('low', 'eco') else 'native'
    url = case_url(args.url, options) + '&resolution=' + resolution
    # Some optional placements really are missing on the light tier. Those
    # locations must remain drivable. The nearby cedar and shingle stone
    # exist on both tiers, test their real contact in either case.
    empty = args.quality in ('low', 'eco') and key in ('fir', 'boulder')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)

    def observe(route):
        response = route.fetch()
        source = response.text()
        anchor = "vehicle.reset(race.start,{startingGrid:raceMode!=='practice'});race.reset(race.start);"
        assert source.count(anchor) == 1
        once = f"""if(launchReady&&!window.solidAudit&&raceMode==='solo'){{
           vehicle.reset({start});race.reset({start});
           window.solidAudit={{T,terrain,track,start:{start},halfWidth:vehicle.halfWidth,halfLength:vehicle.halfLength}};
          }}else{{{anchor}}}"""
        route.fulfill(response=response, body=source.replace(anchor, once))

    page.route('**/src/app/main.mjs*', observe)
    page.add_init_script(CLOCK + ";localStorage.setItem('coast-gt-mute','1')")
    page.goto(url, wait_until='domcontentloaded')
    page.wait_for_function('()=>{advance(1);return window.__coastState?.().launchReady}', polling=16, timeout=120000)
    gpu = read_hardware_webgl(page)
    verify_case(page.evaluate('__coastState()'), options)
    page.locator('#startBtn').dispatch_event('click')
    initial = page.evaluate('__coastState()')
    assert abs(initial['s']-start) < .001 and initial['speed'] == 0 and abs(initial['roadOffset']) < .001
    page.wait_for_function("""()=>{advance(1);const s=__coastState();
      return s.mode==='drive'&&s.countdown===0}""", polling=2, timeout=45000)
    rows = []
    mesh = None
    photos = {'approach': frame-22, 'contact': frame+4, 'exit': frame+18}
    if key == 'cedar':
        photos = {'post': frame-58, **photos}
    if key == 'boulder' and not empty:
        # The rear wing hides the rock when stopped. Use the game's V
        # camera briefly at the same elapsed time on both builds.
        photos = {'approach': frame-22, 'contact': frame+4, 'side': frame+6, 'exit': frame+18}
    if empty and key == 'fir':
        # There is a second, visible trunk further on.
        photos['exit'] = frame+12
    page.keyboard.down('w')
    page.keyboard.down('n')
    for photo, until in photos.items():
        if photo == 'side':
            page.keyboard.down('v')
        while len(rows) < until:
            rows.extend(page.evaluate(BATCH, min(10, until-len(rows))))
        page.screenshot(path=args.output / f'{key}-{photo}.png')
        if photo == 'side':
            page.keyboard.up('v')
        if photo == 'approach':
            mesh = page.evaluate(WITNESS, dict(name=name, x=x, z=z))
    page.keyboard.up('n')
    page.keyboard.up('w')
    post = page.evaluate('__coastState().lastPostHit')
    if mesh.get('front'):
        distances(rows, mesh)
    closest = min(row.get('clearance', math.inf) for row in rows)
    first = next((i for i, row in enumerate(rows) if row.get('solidHits')), None)
    recovery = None
    if first is not None and not empty:
        page.keyboard.down('s')
        page.evaluate('advance(108)')
        page.keyboard.up('s')
        exit_state = page.evaluate('__coastState()')
        px, _, pz = rows[-1]['position']
        ex, _, ez = exit_state['position']
        yaw = rows[-1]['yaw']
        recovery = dict(gear=exit_state['gear'], speed=exit_state['speed'], position=exit_state['position'],
                        back=(px-ex)*math.sin(yaw)+(pz-ez)*math.cos(yaw))
    summary = dict(key=key, start=start, photos=photos, minClearance=closest if mesh.get('front') else None,
                   contact=first+1 if first is not None else None, peak=max(row['speed'] for row in rows),
                   arrival=rows[(first if first is not None else frame)-1]['speed'], end=rows[-1]['speed'],
                   impact=max(row['impact'] for row in rows), post=post, hit=rows[-1].get('lastSolidHit'), reverse=recovery,
                   branch=next((r['branchId'] for r in rows if r.get('branchId')), None),
                   glError=page.evaluate("document.querySelector('#world').getContext('webgl2').getError()"))
    report = dict(summary=summary, url=url, browser=page.context.browser.version, gpu=gpu, errors=errors,
                  buffer=initial['drawingBuffer'], inputs='W+N from stationary road centre', witness=mesh, rows=rows)
    (args.output / f'{key}.json').write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(summary, {k:v for k,v in mesh.items() if k!='samples'}, errors, flush=True)
    assert not errors and not summary['glError']
    assert all(not r['railContact'] for r in rows)
    if key == 'cedar':
        # Before reaching the rigid tree, cross exactly one breakaway post.
        tap = next(i for i, r in enumerate(rows) if r['postHits'])
        assert rows[-1]['postHits'] == 1 and rows[tap]['impactType'] == 'post'
        assert 905 < rows[tap]['s'] < 907 and 0 < post['impulse'] <= 390
        assert rows[tap]['speed'] > 100 and post['speed']*3.6 - rows[tap]['speed'] < 1.6
        assert tap < photos['approach'] < (first or frame)
    else:
        assert all(not r['postHits'] for r in rows)
    assert summary['arrival'] > 65
    if empty:
        assert not mesh['roots'] and not summary['impact'] and first is None
        px, _, pz = rows[-1]['position']
        assert (px-x)*math.sin(initial['yaw']) + (pz-z)*math.cos(initial['yaw']) > mesh['halfLength']
        return
    assert len(mesh['roots']) == 1 and mesh['points']
    if key == 'shingle':
        assert summary['branch'] == mesh['branch'] == 'shingle'
    if args.baseline:
        assert closest < -.1 and rows[-1]['frontGap'] < -2*mesh['halfLength']
        assert first is None and all(r['impactType'] in (None,'post') for r in rows)
    else:
        assert first is not None and summary['impact'] > .3 and -.05 < closest < .08
        hit = rows[first]['lastSolidHit']
        assert hit['kind'] == rows[first]['impactType'] == ('trunk' if circuit == 'forest' else 'rock')
        assert hit['source'].startswith(name) and math.hypot(hit['x']-x, hit['z']-z) < 1.6
        assert summary['end'] < .5*summary['arrival']
        assert recovery['gear'] == -1 and recovery['back'] > .4


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8090')
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--baseline', action='store_true')
    parser.add_argument('--case', choices=CASES, action='append')
    parser.add_argument('--quality', choices=['high', 'low', 'standard', 'eco'], default='high')
    parser.add_argument('--chrome', default=os.getenv('CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=args.chrome, args=['--enable-gpu', '--mute-audio']) as browser:
            for key in args.case or CASES:
                with browser.new_context(viewport=dict(width=1280, height=720)) as ctx:
                    run(ctx.new_page(), args, key)


if __name__ == '__main__':
    main()
