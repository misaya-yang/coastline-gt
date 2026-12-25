"""Bake meter-scale gravel fans and weathered bed contacts in Blender."""
import argparse
import gzip
from math import cos, sin
from pathlib import Path
from random import Random
import runpy
import sys

import bpy
import numpy as np


OUTPUT = Path(__file__).resolve().parents[2] / 'assets/terrain/desert-survey/north-beds'
SPAN = (300, 64)
FLATS = (
    ('Gate clay apron', ((.12,.09,1.24,.07),(.39,.16,1.9,-.14),(.70,.13,2.63,.12)),1.9),
    ('Claron banks', ((.17,.17,3.65,-.11),(.46,.10,1.69,.13),(.78,.15,2.93,.20)),4.4),
    ('Juniper sandstone till', ((.15,.17,2.84,-.16),(.45,.12,4.2,.18),(.74,.19,3.58,-.24)),4.8),
    ('Ferry bend gravel', ((.26,.20,3.7,.21),(.55,.12,2.26,-.17),(.82,.13,2.8,.08)),3.6),
    ('Lower ferry collar', ((.13,.14,3.02,-.10),(.41,.17,2.28,.16),(.72,.14,4.25,-.23)),4.2),
    ('Middle Flat bench', ((.16,.12,3.31,-.20),(.44,.17,3.89,.16),(.78,.18,3.12,-.07)),4.1),
    ('Dry Crossing wash', ((.12,.13,2.18,.09),(.47,.21,3.7,-.17),(.77,.15,2.7,.11)),3.4),
)
SAND = (.468,.285,.165)
SILT = (.417,.257,.146)
TALUS = (.456,.245,.136)
BED = (.395,.200,.104)
CAP = (.488,.273,.155)


def fade(a,b,x):
    t = max(0,min(1,(x-a)/(b-a)))
    return t*t*(3-2*t)


def mix(a,b,t):
    return a+(b-a)*t


def build_section(site, low, deposit):
    _, fans, cliff = FLATS[site]
    columns, rows = (56,20) if low else (105,37)
    points, colours, roots, drains, gravel, faces = [], [], [], [], [], []
    for i in range(columns+1):
        t = i/columns
        end = fade(0,.085,t)*(1-fade(.91,1,t))
        toe = .083*sin(7.3*t+site*.55)+.028*sin(29*t-site)
        undulation = .053*sin(t*13.87+site)+.031*cos(t*27.5+site)
        for j in range(rows+1):
            v = j/rows
            width = fade(0,.19,v)*(1-fade(.78,1,v))
            dip = v+toe+undulation*fade(.15,.76,v)
            lower = fade(.13,.34,dip)*(1-fade(.49,.80,dip))
            weathered = fade(.43,.62,dip)
            crest = fade(.66,.79,dip)*(1-fade(.80,1,dip))
            fan, channel, clasts = 0,0,0
            for origin,span,rise,splay in fans:
                axis = origin+splay*(1-fade(.13,.78,v))+.024*sin(v*5+site)
                distance = (t-axis)/(span*mix(1.27,.63,fade(.10,.70,v)))
                shape = 1-fade(.10,1,abs(distance))
                wash = (1-fade(.09,.32,abs(distance-.13)))*fade(.13,.52,v)*(1-fade(.71,.90,v))
                branch = (1-fade(.055,.25,abs(distance+.52*fade(.25,.76,v))))*fade(.34,.73,v)
                cut = max(wash,.61*branch)
                clasts = max(clasts,shape*(.55+.41*weathered)*(1-.74*cut))
                fan = max(fan,rise*shape*(1-.74*cut))
                channel = max(channel,cut)

            # The lower bench is rounded, the resistant hinge is much steeper,
            # and the cap disintegrates into the irregular upstream side.
            bedrock = cliff*(.27*lower+.46*weathered+.35*crest)
            bedrock *= (.62+.38*max(clasts,abs(sin(9*t+site+.61))))*(1-.79*channel)
            waterline = fade(.16,.39,dip)*(1-fade(.50,.84,dip))
            aggrade = fan*mix(.55,1.04,waterline)
            fallen = fade(.09,.174,dip)*(1-fade(.27,.48,dip))
            toe_gravel = fallen*clasts*(1.3+.33*sin(t*27.69+site))
            creases = (.14*sin(t*47.3+v*9.6)+.16*cos(t*80.5-v*19.8))*clasts
            z = mix(-.45,bedrock+aggrade+toe_gravel+creases,end*width)
            x = (t-.5)*SPAN[0]
            y = (v-.5)*SPAN[1]+width*(1.4*sin(19*t-2.8*v)+.54*sin(33*t+5.2*v))
            points.append((x,y,z))
            stain = .12+.67*clasts
            colour = [mix(a,b,stain) for a,b in zip(SAND,SILT if site==3 else TALUS)]
            cap = fade(.55,.86,v)*(.69+.21*cos(14*t+site))
            colours.append(tuple(mix(a,mix(b,c,crest),cap) for a,b,c in zip(colour,BED,CAP)))
            roots.append(0)
            drains.append(end*width*channel)
            gravel.append(end*width*(.17+.80*clasts))
            if i and j:
                a=(i-1)*(rows+1)+j-1
                b=a+rows+1
                faces.append((a,b,b+1,a+1))
    sources=[(2*(origin+splay*.53)-1, span*.54, 3.5*rise, rise) for origin,span,rise,splay in fans]
    deposit(points,colours,roots,drains,gravel,faces,SPAN,sources,(TALUS,BED),low,Random(30281+site*807))
    return points,colours,roots,drains,gravel,faces


def preview_material():
    material=bpy.data.materials.new('Rockfall and gravel | dry scanned facies')
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    surface=nodes.get('Principled BSDF')
    physical=nodes.new('ShaderNodeTexCoord')
    lanes=nodes.new('ShaderNodeAttribute')
    lanes.attribute_name='weathered debris'
    atlas=bpy.data.images.load(str(OUTPUT/'sediment.webp'),check_existing=True)
    atlas.colorspace_settings.name='Non-Color'
    edge=atlas.size[0]
    pixels=np.empty(edge*edge*4,dtype=np.float32)
    atlas.pixels.foreach_get(pixels)
    pixels=pixels.reshape(edge,edge,4)
    tile=edge//2
    gutter=round(tile/98)
    side=tile-2*gutter
    scan={}
    for index,(specimen,metres) in enumerate((('sand',2.53),('talus',1.5))):
        mapping=nodes.new('ShaderNodeVectorMath')
        mapping.operation='SCALE'
        mapping.inputs['Scale'].default_value=1/metres
        links.new(physical.outputs['Object'],mapping.inputs[0])
        x=index*tile+gutter
        albedo=pixels[tile+gutter:edge-gutter,x:x+side].copy()
        data=pixels[gutter:tile-gutter,x:x+side]
        normal=np.ones_like(albedo)
        normal[...,:2]=data[...,:2]
        xy=2*normal[...,:2]-1
        normal[...,2]=.5+.5*np.sqrt(np.maximum(0,1-(xy**2).sum(axis=2)))
        arm=np.ones_like(albedo)
        arm[...,0],arm[...,1],arm[...,2]=data[...,3],data[...,2],0
        for channel,colour in (('albedo',albedo),('normal',normal),('arm',arm)):
            node=nodes.new('ShaderNodeTexImage')
            node.label=f'{specimen} {channel} | {metres:g} m'
            node.image=bpy.data.images.new(node.label,width=side,height=side,alpha=True)
            if channel!='albedo':
                node.image.colorspace_settings.name='Non-Color'
            node.image.pixels.foreach_set(colour.ravel())
            node.image.pack()
            links.new(mapping.outputs[0],node.inputs['Vector'])
            scan[specimen,channel]=node.outputs['Color']
    bpy.data.images.remove(atlas)
    mixtures={}
    for channel in ('albedo','normal','arm'):
        node=nodes.new('ShaderNodeMixRGB')
        links.new(lanes.outputs['Fac'],node.inputs[0])
        links.new(scan['sand',channel],node.inputs[1])
        links.new(scan['talus',channel],node.inputs[2])
        mixtures[channel]=node.outputs[0]
    links.new(mixtures['albedo'],surface.inputs['Base Color'])
    bump=nodes.new('ShaderNodeNormalMap')
    links.new(mixtures['normal'],bump.inputs['Color'])
    links.new(bump.outputs[0],surface.inputs['Normal'])
    arm=nodes.new('ShaderNodeSeparateColor')
    links.new(mixtures['arm'],arm.inputs[0])
    links.new(arm.outputs['Green'],surface.inputs['Roughness'])
    return material


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--blend',type=Path,required=True)
    p.add_argument('--output',type=Path,default=OUTPUT)
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    shared=runpy.run_path(str(Path(__file__).with_name('river-terraces.py')))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    bpy.context.scene['Assets']='Coastline GT northern sandstone fans | CC0 1.0'
    material=preview_material()
    args.output.mkdir(parents=True,exist_ok=True)
    args.blend.parent.mkdir(parents=True,exist_ok=True)
    for low in (False,True):
        tier='Low' if low else 'High'
        collection=bpy.data.collections.new(tier)
        bpy.context.scene.collection.children.link(collection)
        packed=[]
        for i,(name,_,_) in enumerate(FLATS):
            geom=build_section(i,low,shared['add_bed_fragments'])
            model=shared['make'](f'{name} | {tier}',geom,SPAN,int(low),collection,material,i)
            bpy.data.objects[model.name].location=(i*320,115*int(low),0)
            packed.append(shared['pack'](model))
            print(f'{model.name}: {len(model.vertices)} editable vertices')
        suffix='-low' if low else ''
        args.output.joinpath('fans'+suffix+'.bin.gz').write_bytes(gzip.compress(
            b'RTM1'+bytes([len(packed)])+b''.join(packed),compresslevel=9,mtime=0))
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)


if __name__=='__main__':
    main()
