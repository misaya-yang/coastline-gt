"""Build the editable Alpine bedrock, couloir and moraine grading in Blender.

Use Blender --background --factory-startup --python this_file --
GRADE IGN OUTPUT_BLEND RUNTIME_DIR
"""
from pathlib import Path
from struct import pack, unpack
import gzip
import sys

import bpy
import numpy as np


def mix(a, b, t):
    return a + (b-a) * t


def smooth(lo, hi, value):
    t = np.clip((value-lo)/(hi-lo), 0, 1)
    return t*t*(3-2*t)


def averaged(values, step):
    pad = np.pad(values, step, mode='edge')
    n, m = values.shape
    return (pad[step:step+n,:m] + pad[step:step+n,2*step:]+pad[:n,step:step+m] + pad[2*step:,step:step+m])*.25


# The road is original. Hand-seated formations fit its measured terrain; no
# modern rock face is supplied by the road representation or orthophoto RGB.
# x, z, strike, length, depth, scale, dip, bedding interval, material, seed
OUTCROPS = (
    (-342,-97,1.11,127,76,8.0,.22,15.8,.19,11),
    (-325,20,1.46,146,111,10.4,.39,19.5,.08,35),
    (-276,125,2.25,104,87,8.1,.29,14.7,.60,59),
    (-149,35,1.06,105,91,8.3,.56,17.8,.13,81),
    (-258,43,1.05,121,58,8.6,.46,21.5,.29,103),
    (-102,122,.48,114,90,7.7,.38,22.5,.23,119),
    (-133,363,.38,103,69,7.6,.29,27.2,.29,151),
    (-116,421,.21,129,109,9.8,.36,31.7,.11,171),
    (5,443,-.48,165,118,10.8,.44,32.8,.33,193),
    (113,404,-.58,131,107,9.6,.55,29.1,.39,233),
    (26,193,1.24,134,69,11.7,.38,26.1,.64,259),
    (67,149,-.21,129,61,7.9,.49,32.9,.32,269),
    (127,265,.83,131,93,11.6,.46,21.8,.23,273),
    (208,230,-.35,164,112,10.2,.34,17.3,.63,313),
    (156,91,1.01,110,95,8.0,.28,17.5,.22,341),
    (324,-61,.51,154,105,7.9,.62,19.1,.70,359),
    (-289,-310,-.52,114,73,7.0,.45,16.0,.48,389),
)


def bedrock(base, detail, x, z, road):
    total = np.zeros_like(base)
    lithology = np.zeros_like(base)
    hue = np.zeros_like(base)
    apron = np.zeros_like(base)
    drifts = np.zeros_like(base)
    clear = smooth(17.5,39.,road)
    for tx,tz,angle,length,width,height,dip,rhythm,tint,seed in OUTCROPS:
        c,s = np.cos(angle),np.sin(angle)
        u=(x-tx)*c+(z-tz)*s
        v=(z-tz)*c-(x-tx)*s
        structure = 4.3*np.sin(u*.054+seed)+1.6*np.sin(u*.172-v*.068+seed)
        across=v+structure + .41*detail
        ellipse = np.sqrt((u/(length*.56))**2+(across/(width*.55))**2)
        exposure=(1-smooth(.35,1.,ellipse))*clear
        # Oblique compressed limestone or schist beds with irregular terminations.
        # Phase is continuous through saddles, so breaks line up with slope rather
        # than starting anew in every texture tile.
        phase = (across+dip*(base-58)+.21*u+2.3*np.sin(u*.039+seed))/rhythm
        stair = phase - np.floor(phase)
        bench = smooth(.06,.34,stair)*(1-smooth(.54,.98,stair))
        cap = smooth(.16,.34,stair)*(1-smooth(.50,.72,stair))
        joint = .46*np.sin(.081*u-.059*v+seed)+.31*np.sin(.129*u+.147*v)+.23*np.sin(.279*u-.233*v+seed)
        fracture = smooth(.29,.70,joint + detail*.19)
        tongue = np.exp(-((across+.36*width+.078*u)**2)/(width*width*.059))*(1-smooth(.12,.69,np.abs(u)/length))
        # Exposed ledges keep resistant rock above gullies; the apron carries
        # that same material down the slope and tapers into the ground.
        lift = exposure*height*((bench*.86+cap*.33)*(1-.67*fracture)-.34*fracture-.13)
        total += lift
        contact = np.clip(exposure*(.55+.35*bench+.21*cap+.11*np.abs(detail)-.36*fracture),0,1)
        hue = np.where(contact>lithology, tint, hue)
        lithology=np.maximum(lithology,contact)
        apron=np.maximum(apron, np.clip(exposure*(.16 + .57*fracture)+.45*tongue*clear,0,1))
        if seed in (81,171,193,233,273,313):
            hollow=smooth(.14,.58,fracture)*smooth(54.,104.,base)
            hollows = (exposure*.64 + tongue*.21) * hollow * (1-.78*cap) * (1-smooth(.37,.98,joint))
            drifts=np.maximum(drifts,hollows)
    return np.clip(total,-6.2,13.8), lithology, hue, apron, drifts


def melt_valley(base, x, z, road):
    # Incised run-off branches at the floor of the compressed measured glacial
    # valley. The visible channel migrates along the outside of the authored loop.
    origin = -439 + .083*x + 24*np.sin(x*.009 + .80) + 9*np.sin(x*.020-1.4)
    d = z-origin
    broad = 1-smooth(153,225,np.abs(d))
    low = (1-smooth(8,34,base))*smooth(18,75,road)*broad
    gradient = (x+330)/500.
    centre = 5.0*np.sin(x*.031)+2.4*np.cos(x*.057)
    gravel = 1-smooth(4,29+11*np.sin(x*.021)**2,np.abs(d-centre))
    fork = 1-smooth(2,17,np.abs(d+36+19*np.cos(x*.018)))
    beds=(1-smooth(2.5,8.5,np.abs(d-centre)))
    beds=np.maximum(beds, .61*(1-smooth(1.4,4.8,np.abs(d+36+19*np.cos(x*.018)))))
    banks = np.exp(-((d-45-14*np.cos(x*.019))**2)/1251)-.45*np.exp(-((d+86)**2)/3531)
    moraine = (.66*np.sin(x*.038+d*.055)+.31*np.cos(x*.106-d*.02)+.26*np.sin(x*.065-d*.13))
    outer_bank = np.exp(-((d+128+36*np.sin(x*.013))**2)/4096)
    y=low*(banks*(4.6+1.1*moraine)+outer_bank*(3.1+.91*moraine)-
           beds*(2.9+.41*np.cos(gradient*9.))+1.92*moraine*(1-gravel))
    till=np.clip((.56*gravel+.42*fork+.25*(.55+.45*moraine))*low,0,1)
    wet=np.clip((.81*beds+.28*gravel+.19*fork)*low,0,1)
    return y,till,wet


def editable_object(name, x, y, z, step=1):
    x,y,z = [k[::step,::step] for k in (x,y,z)]
    height, width = y.shape
    points = np.stack([x,-z,y],axis=-1).reshape(-1,3).tolist()
    faces=[]
    for j in range(height-1):
        for i in range(width-1):
            a=j*width+i
            faces.append((a,a+width,a+1))
            faces.append((a+1,a+width,a+width+1))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(points,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def make_scene(grade, ign, blend, folder):
    raw = grade.read_bytes()
    x0,z0,nx,nz,step = unpack('<hhHHf',raw[:12])
    base, road = np.moveaxis(np.frombuffer(raw,offset=12,dtype='<f4').reshape(nz,nx,2),-1,0)
    dem = np.fromfile(ign,dtype='<f4').reshape(nz,nx)
    x,z = np.meshgrid(x0+step*np.arange(nx),z0+step*np.arange(nz))
    native = np.clip(dem-averaged(dem,2),-3.5,3.5)
    release = smooth(19,85,road)*smooth(15,63,base)
    dem_shape = native*release*.69
    rock, mask, hue, scree, snow = bedrock(base,native,x,z,road)
    valley, till, wet = melt_valley(base,x,z,road)
    border=(1-smooth(.90,1.,np.maximum(np.abs(np.linspace(-1,1,nx))[None,:],np.abs(np.linspace(-1,1,nz))[:,None])))
    # Keep fracture transitions continuous through the game lattice. The
    # finest ripple is represented by measured texture and material masks.
    rock=mix(averaged(rock, 1), rock, .42)
    rock=mix(averaged(rock, 2), rock, .67)
    y = base + (dem_shape*.68+rock+valley)*border
    relief=np.rint(np.clip(y-base,-15.9,15.9)*2048).astype('<i2')
    lands=np.rint(np.stack([mask,snow,np.maximum(scree,till),np.clip(hue*(1-wet)+wet,0,1)],axis=-1)*border[...,None]*255).astype(np.uint8)

    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scan=editable_object('IGN LiDAR HD source at game scale',x,dem,z,step=3)
    scan.hide_set(True)
    scan.hide_render=True
    ground=editable_object('Original course grade and survey alignment',x,base,z,step=2)
    ground.hide_set(True)
    ground.hide_render=True
    sculpt=editable_object('Galibier / dipping beds, talus and glacial grade',x,y,z)
    colors=sculpt.data.color_attributes.new(name='Bedrock · snow retention · scree · lithology',type='FLOAT_COLOR',domain='POINT')
    colors.data.foreach_set('color',np.ascontiguousarray(lands/255,dtype=np.float32).reshape(-1))
    for material_name, rgb in [('Dark flysch / limestone',(.15,.16,.15,1)),('Remnant snow',(.61,.66,.69,1)),('Moraine / exposed till',(.32,.28,.19,1)),('Subalpine turf',(.24,.24,.11,1))]:
        material=bpy.data.materials.new(material_name)
        material.diffuse_color=rgb
        sculpt.data.materials.append(material)
    categories = np.where(lands[...,1]>73,1,np.where(lands[...,0]>86,0,np.where(lands[...,2]>67,2,3)))
    for i, p in enumerate(sculpt.data.polygons):
        face=i//2
        j,k=divmod(face,nx-1)
        p.material_index=int(categories[j,k])
        p.use_smooth=True
    bpy.context.view_layer.objects.active=sculpt
    sculpt.select_set(True)
    notes=bpy.data.texts.new('Survey and authored geometry')
    notes.write('IGN LiDAR HD Galibier / Licence Ouverte 2.0. Hidden source and legacy grade objects are for comparison. The visible object sculpts original bedding, alluvial/moraine cuts and couloir snow retention around the fictional game road. Z up, game +Z = Blender -Y. Point colors store exposure, remnant snow, loose scree and lithology/wetness.')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                area.spaces.active.region_3d.view_distance=1730
                area.spaces.active.region_3d.view_location=(0,50,22)
                area.spaces.active.shading.color_type='MATERIAL'
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

    folder.mkdir(parents=True,exist_ok=True)
    for name, grid_step in (('full',1),('compact',2)):
        dg,lg=relief[::grid_step,::grid_step],lands[::grid_step,::grid_step]
        h,w=dg.shape
        bytefield=gzip.compress(pack('<4shhHHf',b'AGS1',x0,z0,w,h,step*grid_step)+dg.tobytes()+lg.tobytes(),mtime=0)
        (folder/f'galibier-grading-{name}.bin.gz').write_bytes(bytefield)
        print(name, w,h,len(bytefield), 'relief range',float(y.min()),float(y.max()))


args = [Path(p).resolve() for p in sys.argv[sys.argv.index('--')+1:]]
make_scene(*args)
