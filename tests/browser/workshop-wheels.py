"""Capture paired front/rear workshop close-ups with the live WebGL car rig."""

import argparse
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

from local_case import read_hardware_webgl

CARS = ('930', 'f40', 'gt3', 'r8', 'amggt', 'gtr', 'svj', 'chiron')
STYLES = ('street', 'drift', 'track', 'rally', 'street', 'rally', 'track', 'drift')
SCENE = r"""async ({id, style, low, stockBrakes}) => {
    const T=await import('/vendor/three/build/three.module.js');
    const {createCar}=await import('/src/vehicles/car.mjs');
    const {createWheels}=await import('/src/workshop/wheels.mjs');
    const {createShowroomStudio}=await import('/assets/lighting/studio/showroom.mjs');
    const canvas=document.querySelector('#world');
    const old=window.rig;
    old?.dispose();
    const viewport=[1280,960];
    const renderer=window.renderer??=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
    renderer.setPixelRatio(1);
    renderer.setSize(...viewport);
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.16;
    let scene=window.studioScene;
    if(!scene){
        scene=window.studioScene=new T.Scene();
        window.studio=createShowroomStudio(T,renderer,scene,()=>new T.PMREMGenerator(renderer),{small:low});
        await studio.load(()=>{});
    }
    const track={width:6.2,project:(x,z)=>({s:z,lateral:x}),surfaceY:()=>0};
    const car=await createCar(T,scene,{model:id,track});
    if(car.fallback||car.model!==id)throw Error('Model fallback: '+id);
    await car.visualsReady;
    const wheels=await createWheels(T,car,id,{low});
    const camera=new T.PerspectiveCamera(38,4/3,.025,75);
    const pivots=car.roadPlane.children.filter(o=>o.name.endsWith('steering pivot'));
    const front=pivots.find(o=>o.position.x>0&&o.position.z>0);
    const rear=pivots.find(o=>o.position.x<0&&o.position.z<0);
    const state={x:0,y:0,z:0,yaw:0,gear:2,surface:'asphalt',steer:.21,frontLoad:.68,speed:14,normalLoad:2.1};
    const target=new T.Vector3();
    function pose(corner){
        const pivot=corner==='rear'?rear:front;
        const side=Math.sign(pivot.position.x);
        car.root.updateMatrixWorld(true);
        pivot.getWorldPosition(target);
        camera.position.set(target.x+side*1.276,target.y+.237,target.z+(corner==='rear'?-.44:.486));
        camera.lookAt(target.x,target.y-.035,target.z+.005);
        return {wheel:pivot.position.toArray(),steer:pivot.rotation.y,view:camera.position.toArray()};
    }
    function frame(label){
        let value;
        if(label==='stock'){
           wheels.update({});
           car.update(state,0);
           value=pose('front');
        }else {
           wheels.update({rims:style,tires:style,brakes:stockBrakes?'stock':style==='street'?'sport':'race'});
           car.update({...state,airborne:true},0);
           car.update({...state,z:.19,airborne:true},1/60);
           if(label!=='unloaded'){
               for(let i=0;i<16;i++)car.update({...state,z:.19},1/60);
           }
           if(label==='alternate-phase'){
               for(let i=1;i<=14;i++)car.update({...state,z:.19+i*.028},1/60);
           }
           value=pose(label==='rear'?'rear':'front');
        }
        studio.setCar(car.root);
        studio.prepare();
        renderer.render(scene,camera);
        const wheel=label==='rear'?rear:front;
        const spin=wheel.children[0].children[0];
        const tyre=spin.children.find(mesh=>mesh.userData.workshopPart==='tyre'&&mesh.visible);
        let flex;
        if(tyre){
            const uniform=tyre.material;
            const lines=chunks=>chunks.map(chunk=>'#include <'+chunk+'>').join(String.fromCharCode(10));
            const program={uniforms:{},vertexShader:lines(['common','begin_vertex']),
                fragmentShader:lines(['common','map_fragment','normal_fragment_maps','roughnessmap_fragment'])};
            uniform.onBeforeCompile(program,renderer);
            const index=tyre.geometry.attributes.coastWheelIndex.getX(0);
            const vector=program.uniforms.coastWheelFlex.value[index];
            const up=new T.Vector3(0,vector.x,vector.y).applyAxisAngle(new T.Vector3(1,0,0),spin.rotation.x);
            flex={index,compressM:vector.w,localUp:up.toArray(),spin:spin.rotation.x};
            if(up.distanceTo(new T.Vector3(0,1,0))>1e-6)throw Error('Tyre flex is not aligned with knuckle up');
        }
        return {...value,flex,triangles:renderer.info.render.triangles,
            drawingBuffer:[canvas.width,canvas.height],glError:renderer.getContext().getError()};
    }
    window.rig={frame,dispose(){wheels.dispose();car.root.removeFromParent();}};
    return {model:car.model,style,low,stockBrakes};
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8090')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--chrome', default=os.environ.get(
        'CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    parser.add_argument('--cars', choices=CARS, nargs='+', default=CARS)
    parser.add_argument('--low', action='store_true')
    parser.add_argument('--stock-brakes', action='store_true')
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=['--enable-gpu'])
        # Keep a single Metal context and studio probe across the eight models.
        with browser.new_context(viewport={'width':1280,'height':960}, device_scale_factor=1) as context:
            page=context.new_page()
            errors=[]
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('console', lambda msg: errors.append(msg.text) if msg.type=='error' else None)
            page.route('**/__coast-wheel-fixture__', lambda route: route.fulfill(
                content_type='text/html', body='<body style="margin:0"><canvas id="world"></canvas></body>'))
            page.goto(args.url.rstrip('/')+'/__coast-wheel-fixture__')
            records=[]
            for name,style in zip(CARS,STYLES):
                if name not in args.cars:
                    continue
                config=page.evaluate(SCENE,dict(id=name,style=style,low=args.low,stockBrakes=args.stock_brakes))
                hardware=read_hardware_webgl(page)
                dest=args.output/name
                dest.mkdir(exist_ok=True)
                photos={}
                angles=('stock','front','rear')
                if name in ('f40','chiron'):
                    angles+=('unloaded','alternate-phase')
                for angle in angles:
                    state=page.evaluate('angle=>rig.frame(angle)',angle)
                    assert not errors and state['glError']==0, (name,angle,errors,state)
                    assert state['drawingBuffer']==[1280,960]
                    page.locator('#world').screenshot(path=str(dest/(angle+'.png')))
                    photos[angle]=state
                assert photos['front']['flex']['compressM']>.016
                if 'unloaded' in photos:
                    assert photos['unloaded']['flex']['compressM']==0
                    assert abs(photos['front']['flex']['spin']-photos['alternate-phase']['flex']['spin'])>.15
                records.append(dict(**config,hardware=hardware,cameras=photos))
                print(name,style,flush=True)
            (args.output/'inspection.json').write_text(json.dumps(dict(records=records,errors=errors),indent=2)+'\n')
        browser.close()


if __name__=='__main__':
    main()
