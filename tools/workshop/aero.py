"""Original air-management parts fitted to the eight loaded Coastline GT shells.

Blender --background --factory-startup --python-exit-code 1 --python tools/workshop/aero.py
Set COAST_AERO_BLEND_DIR to retain editable high-quality scenes.
Set COAST_AERO_OUTPUT to write the packed meshes to another directory.
"""
from pathlib import Path
from math import copysign, cos, sin, pi
import gzip
import json
import os
import struct

import bpy
import bmesh
from mathutils import Vector

HERE = Path(__file__).resolve().parent
OUT = Path(os.environ.get("COAST_AERO_OUTPUT", HERE.parents[1] / "assets" / "workshop" / "aero")).resolve()
PROFILES = json.loads((HERE / "aero-fit.json").read_text())
VARIANTS = ("street", "track", "drift", "rally", "sport", "race")
FINISHES = ("composite", "paint", "hardware", "stainless", "titanium", "inside")
BLEND_DIR = os.getenv("COAST_AERO_BLEND_DIR")
EXHAUST_STYLES = {"sport": (.026, 1.065), "race": (.047, 1.105)}
PARAMS = {
    "street": (.065,.02,.014,.026,.034,.066,3),
    "track": (.158,.031,.028,.059,.085,.132,5),
    "drift": (.201,.037,.035,.081,.106,.153,4),
    "rally": (.062,.038,-.024,.035,.027,.072,3),
}


def asset_point(point):
    x,y,z=point
    return x,-z,y


def mesh(name, kind, points, faces, smooth=False, recalc=True):
    geometry=bpy.data.meshes.new(name)
    geometry.from_pydata([asset_point(q) for q in points],[],faces)
    geometry.update()
    if recalc:
        edit=bmesh.new()
        edit.from_mesh(geometry)
        bmesh.ops.recalc_face_normals(edit,faces=list(edit.faces))
        edit.to_mesh(geometry)
        edit.free()
    if smooth:
        for face in geometry.polygons:
            face.use_smooth=True
    if kind not in bpy.data.materials:
        mat=bpy.data.materials.new(kind)
        mat.diffuse_color=dict(composite=(.022,.026,.031,1),paint=(.23,.042,.051,1),
            hardware=(.12,.13,.15,1),stainless=(.57,.59,.61,1),
            titanium=(.34,.28,.45,1),inside=(.021,.019,.017,1))[kind]
        mat.metallic=.78 if kind in ("hardware","stainless","titanium") else .16
        mat.roughness=.39 if kind=="composite" else .31
    geometry.materials.append(bpy.data.materials[kind])
    obj=bpy.data.objects.new(name,geometry)
    bpy.context.collection.objects.link(obj)
    return obj


def loft(name, kind, sections, *, caps=True, smooth=False):
    steps=len(sections[0])
    points=[p for section in sections for p in section]
    faces=[]
    if caps:
        faces.extend([tuple(reversed(range(steps))),tuple(range(len(points)-steps,len(points)))])
    for row in range(len(sections)-1):
        for i in range(steps):
            a=row*steps+i
            b=row*steps+(i+1)%steps
            # Open sleeve surfaces follow handed rings. Keeping their
            # winding explicit gives the bore and sleeve opposite normals.
            faces.append((a,b,b+steps,a+steps) if caps else (a,a+steps,b+steps,b))
    return mesh(name,kind,points,faces,smooth,recalc=caps)


def tube_link(name,kind,a,b,radius,segments):
    axis=Vector(b)-Vector(a)
    rotation=Vector((0,1,0)).rotation_difference(axis.normalized())
    ring=[rotation@Vector((radius*cos(i*2*pi/segments),0,radius*sin(i*2*pi/segments)))
        for i in range(segments)]
    return loft(name,kind,[[tuple(Vector(p)+v)for v in ring]for p in (a,b)],smooth=True)


def mirror(rows):
    return [(-x,y,z)for x,y,z in reversed(rows[1:])]+rows


def cross(x,floor,front,back,thickness,gain):
    bevel=min(thickness*.31,.012)
    return [(x,floor+bevel,front-bevel),(x,floor+bevel*.4,front-.025),
            (x,floor,back+.029),(x,floor+bevel,back),(x,floor+thickness*.62+gain,back),
            (x,floor+thickness+gain,back+.039),(x,floor+thickness,front-.019),
            (x,floor+thickness*.67,front)]


def nose(fit,preset,low):
    extension,thickness,undershoot,*_=PARAMS[preset]
    rows=fit["nose"]
    sections=[]
    width=rows[-1][0]
    for x,y,z in mirror([tuple(r)for r in rows]):
        u=abs(x)/width
        flare=extension*(.90+.19*u-.44*u**7)
        front=z+flare
        back=z-(.162+.075*(1-u))
        floor=max(.067,y-undershoot-thickness)
        sections.append(cross(x,floor,front,back,thickness,.024 if preset=="rally" else .032))
    kind="hardware" if preset=="rally" else "composite"
    loft("Moulded front splitter and bumper return",kind,sections)
    # Two triangulated stays lead to the bumper rather than hanging in front of it.
    if preset in ("track","drift"):
        for sign in (-1,1):
            x,y,z=rows[2]
            low_eye=(sign*x,y+.006,z+extension*.73)
            upper_eye=(sign*(x+.065),y+.166,z-.06)
            segments=6 if low else 8
            tube_link("Splitter tension stay","hardware",low_eye,upper_eye,.007 if low else .009,segments)
            tube_link("Recessed stay base","hardware",
                (low_eye[0],low_eye[1]-.021,low_eye[2]),(low_eye[0],low_eye[1]+.007,low_eye[2]),.016,segments)
            tube_link("Nose stay washer","hardware",
                (upper_eye[0],upper_eye[1],upper_eye[2]-.034),(upper_eye[0],upper_eye[1],upper_eye[2]+.014),.015,segments)
    if preset=="drift":
        # Corners turn air outboard while leaving a pressure gap above the blade.
        for sign in (-1,1):
            x,y,z=rows[-2]
            sections=[]
            for t in (0,.48,1):
                u=sign*(x+.062*t)
                a=y+.018+t*.127
                b=z+.15-.31*t
                sections.append([(u,a,b),(u+sign*.016,a+.019,b-.024),
                    (u+sign*.022,a+.043,b-.196),(u,a+.006,b-.205)])
            loft("Turn-out vane", "paint", sections)


def sill(fit,preset,low):
    reach=PARAMS[preset][3]
    ytrim=.019 if preset=="rally" else .001
    for side in (-1,1):
        rows=[]
        for i,(z,x,y) in enumerate(fit["sills"]):
            reach_local=reach*(.53 if i in (0,4) else .98)
            a=max(.071,y-.031)+ytrim
            X=lambda offset:side*(x+offset)
            rows.append([(X(-.052),a,z), (X(-.025),a-.007,z), (X(reach_local*.67),a-.009,z),
                (X(reach_local),a+.012,z), (X(reach_local*.85),a+.032,z),
                (X(-.005),y+.042+ytrim,z), (X(-.068),y+.021,z)])
        loft("Castellated sill protector","hardware" if preset=="rally" else "composite",rows)
        if preset in ("street","drift"):
            strip=[]
            for z,x,y in fit["sills"]:
                offset=reach*.61
                strip.append([(side*(x+offset-.008),y+.007,z),(side*(x+offset+.009),y+.010,z),
                    (side*(x+offset-.003),y+.034,z),(side*(x+offset-.017),y+.033,z)])
            loft("Paint-matched sill blade","paint",strip)


def diffuser(fit,preset,low):
    half,z_back,upper,floor=fit["tail"]
    extension=PARAMS[preset][4]
    z_tail=z_back-extension
    z_start=z_back+.44
    high=upper+(.013 if preset=="track" else .004)
    low_y=floor
    rear_gap=dict(street=.012,track=.035,drift=.026,rally=-.010)[preset]
    if preset=="rally":
        z_tail+=.040
        low_y=max(.141,floor+.020)
    ramp=[]
    # Tail exit is high and wider. Front mouth attaches under the flat floor.
    for t in (0,.31,.66,1):
        z=z_start+(z_tail-z_start)*t
        y=low_y+(high-low_y)*t**1.47
        w=half*(.77+.23*t)
        ramp.append([(-w,y+.016,z),(-w+.038,y+.032,z),(w-.038,y+.032,z),(w,y+.014,z),
             (w-.009,y-.012,z),(-w+.009,y-.012,z)])
    loft("Shaped diffuser extraction ramp","hardware" if preset=="rally" else "composite",ramp)
    for side in (-1,1):
        x=side*half*.645
        w=.049
        z=z_back+.091
        # Brackets rise from the outlet web to mounting shoes under the bumper.
        loft("Diffuser seat on lower fascia","hardware",[
            [(x-w,high-.046,z-.021),(x-w,high-.031,z+.100),
             (x+w,high-.031,z+.100),(x+w,high-.046,z-.021)],
            [(x-w,high+.085,z+.014),(x-w,high+.101,z+.080),
             (x+w,high+.101,z+.080),(x+w,high+.085,z+.014)]])
    # The two centre banks leave open air at the actual exhaust outlets.
    vans=PARAMS[preset][-1]
    for i in range(vans):
        n=(i-(vans-1)/2)/max(1,(vans-1)/2)
        x=n*half*.91
        if any(abs(x-pipe[0]) < pipe[3]+.016 and high>pipe[1]-pipe[4]-.01 for pipe in fit["pipes"]):
            continue
        rows=[]
        for t in (0,.49,.84,1):
            z=z_start+.438*(1-.3*abs(n))-(.83+extension)*t
            peak=low_y+(high-low_y)*t**1.47+.017
            foot=max(.077,peak-.021-(.056+rear_gap)*(t**.65))
            width=.010 if low else .013
            rows.append([(x-width*.75,foot+.008,z),(x,foot,z),(x+width*.75,foot+.008,z),
                (x+width,peak,z),(x-width,peak,z)])
        loft("Rounded diffuser strake", "composite",rows)


def build_wicker(fit,preset):
    _,half,z,y,sweep,tilt=fit["wing"]
    taper=fit.get("wickerScale",1)
    rise={"street":.037,"track":.086,"drift":.124,"rally":.025}[preset]*taper
    depth={"street":.058,"track":.124,"drift":.175,"rally":.056}[preset]*taper
    rows=[]
    for t in (-1,-.82,-.48,0,.48,.82,1):
        x=t*half
        u=abs(t)
        front=z+.056+sweep*u**2
        back=z-depth+sweep*u**2
        v=y+tilt*u*u
        rise_u=rise*(.99-.15*u**6)
        rows.append([(x,v-.018,front),(x,v+.012,front+.006),(x,v+.021,front-.012),
            (x,v+rise_u*.71,back+.033),(x,v+rise_u,back+.007),(x,v+rise_u-.012,back-.004),
            (x,v+.018,back-.002),(x,v-.003,back+.035)])
    loft("Trailing-edge wicker with embedded base", "paint" if preset in ("street","rally") else "composite",rows)
    if preset in ("track","drift"):
        for side in (-1,1):
            x=side*half
            part_z=z+sweep
            shape=[(y+tilt-.028,part_z+.092),(y+tilt+.024,part_z+.073),
                   (y+tilt+rise*.62,part_z-.013),(y+tilt+rise+.045*taper,part_z-depth+.028),
                   (y+tilt+rise-.016,part_z-depth-.025),(y+tilt+.010,part_z-depth-.019)]
            loft("Fastened wing end fence","paint",[
                [(x+side*offset,v,w)for v,w in shape]for offset in (-.012,.012)])


def build_wing(fit,preset,low):
    variant,half,z,y,sweep,tilt=fit["wing"]
    if variant=="wicker":
        build_wicker(fit,preset)
        return
    span=half+dict(street=.092,track=.279,drift=.363,rally=.116)[preset]
    rise=dict(street=.081,track=.337,drift=.449,rally=.119)[preset]
    chord=dict(street=.154,track=.328,drift=.366,rally=.199)[preset]
    base=y+rise
    if preset in ("street","rally"):
        fit_override={"wing":["wicker",span,z-.023,y-.005,sweep+.06,tilt]}
        build_wicker(fit_override,"street" if preset=="street" else "rally")
        return
    runs=[]
    chord_coordinates=(0,.060,.18,.32,.52,.73,.90,1)
    # Cambered inverted section: fuller underside, thin sloping trailing edge.
    thickness=(0,.025,.040,.046,.043,.034,.018,0)
    for t in (-1,-.83,-.49,0,.49,.83,1):
        u=abs(t)
        width=chord*(1-.20*u**3)
        front=z+.111+(sweep+.062)*u*u
        mount=base+tilt*u*u+.05*u**4
        def point(t2,offset):
            return (t*span,mount+offset+t2*.076-.006*u,front-width*t2)
        runs.append([point(s,.48*h)for s,h in zip(chord_coordinates,thickness)]+
            [point(s,-.78*h)for s,h in zip(chord_coordinates[-2:0:-1],thickness[-2:0:-1])])
    loft("Inverted composite aerofoil", "composite", runs)
    for side in (-1,1):
        x=side*half*.79
        # Bases are captured in the rear shell. Angled braces bolt to the foil side.
        def foot(width,front,rear):
            return [(x-width,*front),(x-width,*rear),(x+width,*rear),(x+width,*front)]
        loft("Swept pylon on deck footing", "hardware",[
            foot(.026,(y-.040,z+.087),(y-.036,z-.065)),
            foot(.014,(base+.014,z+.137),(base-.017,z+.034))
        ])
        px=side*span
        outline=[(base-.043,z+.177),(base+.061,z+.223),(base+.155,z+.095),
            (base+.168,z-.133),(base+.053,z-.208),(base-.023,z-.192)]
        loft("Sweep-cut wing endplate","paint",[
            [(px+side*d,a,b)for a,b in outline]for d in (-.012,.012)])
        if not low:
            for off in (-.043,.011):
                tube_link("Endplate flush fastener","hardware",
                   (px+side*.010,base+.046,z+off),(px+side*.019,base+.046,z+off),.008,8)


def exhaust(fit,preset,low):
    segments=12 if low else 24
    extent,growth=EXHAUST_STYLES[preset]
    exponent=fit.get("pipeProfile",1)
    def signed_pow(x):
        return copysign(abs(x)**exponent,x)
    for p,(x,y,z,r1,r2) in enumerate(fit["pipes"]):
        # The F40 wastegate and all asymmetric twin/quad outlets keep their own axes.
        inner=min(.004,.125*min(r1,r2))
        kind="titanium" if preset=="race" else "stainless"
        def ring(back,f,wall=0):
            points=[]
            for i in range(segments):
                angle=2*pi*i/segments
                u,v=signed_pow(cos(angle)),signed_pow(sin(angle))
                points.append((x+(r1*f-wall)*u,y+(r2*f-wall)*v,z+back+.08*r2*v))
            return points
        rings=[ring(back,ratio)for back,ratio in ((.064,.90),(.021,1),(-extent+.011,growth),(-extent,growth-.025))]
        inner_rings=[ring(back,ratio,inner)for back,ratio in
            ((-extent,growth-.025),(-extent+.006,growth-.014),(.023,.80),(.062,.74))]
        loft(f"Outlet {p+1} outer sleeve",kind,rings,caps=False,smooth=True)
        loft(f"Outlet {p+1} rolled open lip", "stainless" if preset=="sport" else "hardware",
            [rings[-2],rings[-1],inner_rings[0],inner_rings[1]],caps=False,smooth=True)
        loft(f"Outlet {p+1} internal soot wall", "inside",inner_rings[1:],caps=False,smooth=True)
        mesh(f"Outlet {p+1} recessed silencer wall","inside",inner_rings[-1],[tuple(range(segments))])


def export_scene(buckets):
    for obj in bpy.context.scene.objects:
        geo=obj.data
        geo.calc_loop_triangles()
        index=FINISHES.index(geo.materials[0].name)
        lookup,vertices,faces=buckets[index]
        for tri in geo.loop_triangles:
            for ix in tri.loops:
                loop=geo.loops[ix]
                p=geo.vertices[loop.vertex_index].co
                n=geo.corner_normals[ix].vector
                v=(round(p.x*1e4),round(p.z*1e4),round(-p.y*1e4),
                   round(n.x*127),round(n.z*127),round(-n.y*127))
                if v not in lookup:
                    lookup[v]=len(vertices)
                    vertices.append(v)
                faces.append(lookup[v])


def bake(model,fit,low):
    blob=bytearray(b"AER2")
    blob.extend(struct.pack("<I",len(VARIANTS)))
    total_triangles=0
    for j,preset in enumerate(VARIANTS):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.unit_settings.system="METRIC"
        if j<4:
            nose(fit,preset,low)
            sill(fit,preset,low)
            diffuser(fit,preset,low)
            build_wing(fit,preset,low)
        else:
            exhaust(fit,preset,low)
        if BLEND_DIR and not low:
            directory=Path(BLEND_DIR)
            directory.mkdir(parents=True,exist_ok=True)
            bpy.context.preferences.filepaths.save_version=0
            bpy.ops.wm.save_as_mainfile(filepath=str(directory/f"{model}-{preset}.blend"),compress=True)
        buckets=[({},[],[])for _ in FINISHES]
        export_scene(buckets)
        batches=[(k,p,index)for k,(_,p,index)in enumerate(buckets)if index]
        blob.extend(struct.pack("<II",j,len(batches)))
        for k,points,index in batches:
            total_triangles+=len(index)//3
            blob.extend(struct.pack("<III",k,len(points),len(index)))
            blob.extend(b"".join(struct.pack("<hhhbbb",*p)for p in points))
            blob.extend(struct.pack(f"<{len(index)}H",*index))
    blob.extend(struct.pack("<I",len(fit["pipes"])))
    for name in ("sport","race"):
        extent,growth=EXHAUST_STYLES[name]
        for x,y,z,rx,ry in fit["pipes"]:
            port=(x,y,z-extent,min(rx*(growth-.06),.13),min(ry*(growth-.06),.10))
            blob.extend(struct.pack("<hhhhh",*[round(value*1e4)for value in port]))
    file=OUT/f"{model}{'-low' if low else ''}.bin.gz"
    file.write_bytes(gzip.compress(blob,compresslevel=9,mtime=0))
    print(file.name,file.stat().st_size,total_triangles,"triangles across six variants")


if __name__=="__main__":
    OUT.mkdir(parents=True,exist_ok=True)
    bpy.context.preferences.filepaths.save_version=0
    for model,fit in PROFILES.items():
        for low in (False,True):
            bake(model,fit,low)
