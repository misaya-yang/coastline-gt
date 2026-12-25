#!/usr/bin/env python3
"""Render both tiers from the portable Blender cuts with identical light and lens."""
import argparse
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def add_object(name, data):
    obj = bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def point_at(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('image',type=Path)
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:])
    scene = bpy.context.scene
    tiers = tuple(bpy.data.collections[n] for n in ('High / visible','Low / visible'))
    for i,tier in enumerate(tiers):
        tier.hide_viewport = tier.hide_render = False
        for obj in tier.objects:
            obj.location.z = 14 if i == 0 else 0

    camera_data = bpy.data.cameras.new('Matched geology profile')
    camera = add_object('Matched geology profile',camera_data)
    scene.camera = camera
    camera_data.type = 'ORTHO'
    camera_data.ortho_scale = 65
    camera.location = (27,-75,29)
    point_at(camera,(22,0,11.8))

    sun_data = bpy.data.lights.new('Left grazing daylight','SUN')
    sun_data.energy = 2.6
    sun_data.angle = .20
    sun_data.color = (1,.92,.83)
    sun = add_object('Left grazing daylight',sun_data)
    sun.location = (-13,-38,38)
    point_at(sun,(19,1,3))

    world = bpy.data.worlds.new('Neutral slate')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.19,.22,.24,1)
    bg.inputs[1].default_value = .38
    scene.render.film_transparent = False
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 18
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 760
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(args.image)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
