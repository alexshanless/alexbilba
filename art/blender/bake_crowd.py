"""The crowd for the web: a sprite sheet of dancers seen from behind, baked in Eevee.

    Blender -b --factory-startup -P art/blender/bake_crowd.py -- [--size 2048]

Rows are eight dances, columns sixteen frames of a two-beat loop. One render of
a grid of posed people per light: R = rim from the stage (the LED wall, behind
them as the camera sees them), G = rim from the warm accent on the right,
B = phone screens, A = coverage. Writes art/cache/crowd.png; the page colors
the channels with the live lights.
"""
import math
import os
import random
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

A = args()
SIZE = int(A.get('size', 2048))
COLS, ROWS = 16, 8
CELL_W, CELL_H = 1.5, 2.4
PITCH = math.radians(7)   # the camera looks slightly down on the crowd

scene = reset()
body = material('body', (0.01, 0.01, 0.011, 1), rough=0.38, spec=0.7)
for p in body.node_tree.nodes['Principled BSDF'].inputs:
    if p.name == 'Sheen Weight':
        p.default_value = 0.25
    if p.name == 'Coat Weight':
        p.default_value = 0.15


def pulse(b, sharp=5.0):
    """Sharp hit on each beat, decaying: b is the beat phase 0..1."""
    return math.exp(-b * sharp)


def dance(kind, phase, rnd):
    """Pose for a dance at phase 0..1 over two beats."""
    b = (phase * 2) % 1
    hit = pulse(b)
    s = math.sin(phase * 2 * math.pi)
    lift = 0.0
    down = {'raise': 0.25, 'forward': 0.5, 'elbow': 1.1, 'out': 0.1}
    if kind == 0:   # fist pump, right arm
        arms = [{'raise': 2.45 + 0.4 * hit, 'forward': 0.35, 'elbow': 0.9 - 0.6 * hit, 'out': 0.1}, dict(down, elbow=1.5)]
        pose = {'bounce': 0.07 * hit, 'head': 0.1 + 0.3 * hit, 'lean': 0.08}
    elif kind == 1:  # both arms up, swaying
        arms = [{'raise': 2.75 + 0.08 * s, 'forward': 0.35, 'elbow': 0.7, 'out': 0.0}, {'raise': 2.75 - 0.08 * s, 'forward': 0.35, 'elbow': 0.7, 'out': 0.0}]
        pose = {'bounce': 0.04 * hit, 'side': 0.1 * s, 'head': -0.1, 'hip': 0.04 * s}
    elif kind == 2:  # groove, elbows bent at the chest
        arms = [{'raise': 0.45 + 0.15 * hit, 'forward': 0.9, 'elbow': 1.7 - 0.3 * hit, 'out': 0.2}, {'raise': 0.45 + 0.15 * hit, 'forward': 0.9, 'elbow': 1.7 - 0.3 * hit, 'out': 0.2}]
        pose = {'bounce': 0.06 * hit, 'hip': 0.06 * s, 'twist': 0.25 * s, 'head': 0.15 + 0.15 * hit}
    elif kind == 3:  # filming the stage
        arms = [{'raise': 2.0, 'forward': 1.0, 'elbow': 0.5, 'out': 0.0, 'phone': True}, dict(down)]
        pose = {'bounce': 0.025 * hit, 'head': 0.05, 'side': 0.03 * s}
    elif kind == 4:  # jumping
        arms = [{'raise': 2.6 + 0.3 * hit, 'forward': 0.4, 'elbow': 0.8, 'out': 0.0}, {'raise': 0.5 + 0.3 * hit, 'forward': 0.6, 'elbow': 1.4, 'out': 0.1}]
        lift = 0.2 * max(0.0, math.sin(b * math.pi)) ** 1.5
        pose = {'bounce': 0.09 * hit, 'head': 0.15}
    elif kind == 5:  # clapping overhead: hands meet on the beat
        close = hit
        arms = [{'raise': 2.75, 'forward': 0.25, 'elbow': 0.35 + 0.5 * close, 'out': 0.3 * (1 - close)}, {'raise': 2.75, 'forward': 0.25, 'elbow': 0.35 + 0.5 * close, 'out': 0.3 * (1 - close)}]
        pose = {'bounce': 0.05 * hit, 'head': -0.15}
    elif kind == 6:  # one hand waving side to side
        arms = [{'raise': 2.5 + 0.35 * s, 'forward': 0.2, 'elbow': 0.4, 'out': 0.2}, dict(down, **{'raise': 0.3})]
        pose = {'bounce': 0.04 * hit, 'side': 0.06 * s, 'head': 0.05}
    else:            # head nodding, arms down, leaning in
        arms = [dict(down, elbow=1.3), dict(down, elbow=1.6)]
        pose = {'bounce': 0.06 * hit, 'head': 0.2 + 0.4 * hit, 'lean': 0.18}
    pose['arms'] = arms
    pose.setdefault('stance', 0.14)
    pose['step'] = -1
    return pose, lift


HEIGHTS = [1.82, 1.7, 1.76, 1.66, 1.8, 1.74, 1.68, 1.86]
# One outline per dance, so neighbours differ: heads read against the wall's light.
HEADS = ['cap', 'long', 'beanie', 'ponytail', 'afro', 'bun', 'hood', 'short']
for row in range(ROWS):
    for col in range(COLS):
        pose, lift = dance(row, col / COLS, random.Random(row))
        o = person(f'p{row}_{col}', pose, body, height=HEIGHTS[row], seed=100 + row * 7, head_style=HEADS[row])
        x = (col - (COLS - 1) / 2) * CELL_W
        z = (ROWS - 1 - row) * CELL_H - ROWS * CELL_H / 2 + 0.05
        o.location = (x, 0, z + lift)
        o.rotation_euler = (-PITCH, 0, 0)

cam = camera((0, 40, 0), (0, 0, 0))
cam.data.type = 'ORTHO'
cam.data.ortho_scale = COLS * CELL_W
scene.render.resolution_x = SIZE
scene.render.resolution_y = int(SIZE * (ROWS * CELL_H) / (COLS * CELL_W))
scene.render.resolution_percentage = 100
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 32
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
world = bpy.data.worlds.new('world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
scene.world = world


def sun(name, direction, energy):
    data = bpy.data.lights.new(name, 'SUN')
    data.energy = energy
    data.angle = math.radians(8)
    data.use_shadow = False
    obj = link(bpy.data.objects.new(name, data))
    obj.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    return obj


rim = sun('rim', (0, 1, -0.22), 7.0)       # from the stage, behind the dancers
top = sun('top', (0, 0.6, -1), 0.35)        # the wall is high: some light on shoulders and heads
warm = sun('warm', (0.75, 1, -0.3), 7.0)   # from three.js +x (Blender -x), the right of the frame
phone = phone_material()
phone_strength = phone.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']

passes = {}
for name, on in (('rim', (rim, top)), ('warm', (warm,)), ('phone', ())):
    for light in (rim, top, warm):
        light.hide_render = light not in on
    phone_strength.default_value = 1.0 if name == 'phone' else 0.0
    path = os.path.join(ART, 'cache', f'crowd-{name}.png')
    scene.render.filepath = path
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '16'
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    px = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    passes[name] = px.reshape(img.size[1], img.size[0], 4)

w, h = scene.render.resolution_x, scene.render.resolution_y
lum = lambda p: p[..., 0] * 0.2126 + p[..., 1] * 0.7152 + p[..., 2] * 0.0722  # noqa: E731
packed = np.zeros((h, w, 4), dtype=np.float32)
alpha = passes['rim'][..., 3]
for i, name in enumerate(('rim', 'warm', 'phone')):
    p = passes[name]
    # Unpremultiply is not needed: Blender PNGs are straight alpha.
    v = lum(p)
    packed[..., i] = np.clip(v, 0, 1)
packed[..., 3] = alpha
out = bpy.data.images.new('crowd', w, h, alpha=True)
out.colorspace_settings.name = 'Non-Color'
out.pixels.foreach_set(packed.ravel())
path = os.path.join(ART, 'cache', 'crowd.png')
out.filepath_raw = path
out.file_format = 'PNG'
out.save()
print('crowd sheet', path, w, h, 'rim max', float(packed[..., 0].max()), 'warm max', float(packed[..., 1].max()))
