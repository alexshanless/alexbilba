"""The club room for the web: geometry plus a light-group lightmap, baked in Cycles.

    Blender -b --factory-startup -P art/blender/bake_club.py -- [--size 2048] [--samples 256] [--suffix ""]

Writes public/3d/club.glb (room, floor and glow meshes) and public/3d/club-light<suffix>.png
(R = LED wall, G = cobalt rig, B = warm accent: each the luminance of that light
group alone, white lights on the real materials). The page multiplies each
channel by its light's live color, so the LED picture and the skins relight
the room. src/world/club/baked.json gets the scales and the dynamic parts'
positions (fixtures, speaker cones, the DJ, the back door).

Layout: the old club scaled by K = 26/18 so the LED wall is 26 m wide and the
other sections' camera views (scaled by the same K) frame the same pictures.
Authored in Blender with the camera looking down -y: three.js (X, Y, Z) is
Blender (-x, z, y). The page turns the glTF scene half a turn about Y.
"""
import json
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

A = args()
SIZE = int(A.get('size', 2048))
SAMPLES = int(A.get('samples', 256))
SUFFIX = A.get('suffix', '')
ROOT = os.path.dirname(ART)
OUT_DIR = os.path.join(ROOT, 'public', '3d')
os.makedirs(OUT_DIR, exist_ok=True)

K = 26 / 18
HW, DEPTH, HEIGHT = 14 * K, 30 * K, 13.0
LED_W = 26.0
LED_H = LED_W / (96 / 34)
LED_BOTTOM = 1.9 * K
LED_CZ = LED_BOTTOM + LED_H / 2
LED_Y = -DEPTH + 0.55 * K          # Blender y of the LED face
STAGE_FRONT = -22.6 * K
STAGE_H = 0.5 * K
BOOTH_Y = -24.1 * K
TRUSS_Z = 12.2
DOOR = {'x': -1.15, 'w': 1.05, 'h': 2.15}   # Blender x: three.js x = +1.15

scene = reset()


def three(v):
    """Blender point to three.js."""
    return [round(-v[0], 4), round(v[2], 4), round(v[1], 4)]


# ---------------------------------------------------------------- materials
floor_mat = textured('floor', 'concrete_floor_worn_001', scale=0.18, darken=0.16, rough_range=(0.01, 0.16), normal=0.35)
wall_mat = textured('wall', 'concrete_wall_008', scale=0.12, darken=0.1, rough_range=(0.5, 0.9), normal=1.2)
black = material('black', (0.012, 0.012, 0.014, 1), rough=0.55)
satin = material('satin', (0.025, 0.025, 0.028, 1), rough=0.3, spec=0.6)
metal = material('metal', (0.06, 0.06, 0.065, 1), rough=0.35, metal=1.0)
alu = material('alu', (0.3, 0.3, 0.32, 1), rough=0.28, metal=1.0)
rubber = material('rubber', (0.01, 0.01, 0.011, 1), rough=0.8)
grill = material('grill', (0.03, 0.03, 0.032, 1), rough=0.7, metal=0.4)
cone_mat = material('cone', (0.015, 0.015, 0.015, 1), rough=0.9)
felt = material('felt', (0.045, 0.045, 0.05, 1), rough=0.95)

static = []          # lightmapped
glow = []            # (object, (cobalt, warm, white)) unlit emissive parts


def S(o):
    static.append(o)
    return o


def G(o, rgb):
    glow.append((o, rgb))
    return o


# ---------------------------------------------------------------- shell
S(plane('floor', HW * 2, DEPTH, (0, -DEPTH / 2, 0), floor_mat, cuts=0))
S(plane('ceiling', HW * 2, DEPTH, (0, -DEPTH / 2, HEIGHT), black, rot=(math.pi, 0, 0)))
S(plane('far', HW * 2, HEIGHT, (0, -DEPTH, HEIGHT / 2), wall_mat, rot=(math.pi / 2, 0, 0)))
S(plane('left', DEPTH, HEIGHT, (-HW, -DEPTH / 2, HEIGHT / 2), wall_mat, rot=(math.pi / 2, 0, math.pi / 2)))
S(plane('right', DEPTH, HEIGHT, (HW, -DEPTH / 2, HEIGHT / 2), wall_mat, rot=(math.pi / 2, 0, -math.pi / 2)))
# The back wall, with the door from the hallway cut out of it.
dl, dr = DOOR['x'] - DOOR['w'] / 2, DOOR['x'] + DOOR['w'] / 2
for name, x0, x1, z0, z1 in (('back_l', -HW, dl, 0, HEIGHT), ('back_r', dr, HW, 0, HEIGHT), ('back_t', dl, dr, DOOR['h'], HEIGHT)):
    S(plane(name, x1 - x0, z1 - z0, ((x0 + x1) / 2, 0, (z0 + z1) / 2), wall_mat, rot=(math.pi / 2, 0, 0)))
# Door frame and an open steel door swung into the room.
for x in (dl - 0.04, dr + 0.04):
    S(box('jamb', (0.08, 0.2, DOOR['h'] + 0.08), (x, -0.05, (DOOR['h'] + 0.08) / 2), metal))
S(box('head', (DOOR['w'] + 0.16, 0.2, 0.08), (DOOR['x'], -0.05, DOOR['h'] + 0.04), metal))
# Slatted acoustic panels along the walls: felt behind black slats, each lit from below by its
# own small uplight (in the rig group, below), and a dark wainscot.
PANEL_YS = [-4 - i * 4.4 for i in range(9)]
for side in (-1, 1):
    for y in PANEL_YS:
        S(box('panel_felt', (0.04, 3.6, 4.2), (side * (HW - 0.02), y, 4.6), felt))
        for j in range(9):
            sy = y - 1.72 + j * 0.43
            S(box('panel_slat', (0.07, 0.26, 4.2), (side * (HW - 0.075), sy, 4.6), satin))
        # The uplight: a small black fixture on a wall bracket, its lens lit in the rig's color.
        S(box('panel_light', (0.22, 0.5, 0.14), (side * (HW - 0.14), y, 2.3), black))
        S(box('panel_bracket', (0.12, 0.08, 0.04), (side * (HW - 0.06), y, 2.3), metal))
        G(box('panel_lens', (0.16, 0.42, 0.01), (side * (HW - 0.14), y, 2.375), None), (1, 0, 0))
    S(box('wainscot', (0.04, DEPTH, 1.1), (side * (HW - 0.02), -DEPTH / 2, 0.55), satin))
# A bar along the back wall, left of the door (screen right from the stage side doesn't matter).
S(box('bar', (6.0, 0.8, 1.1), (6.5, -1.2, 0.55), satin, bevel=0.02))
G(box('bar_strip', (5.9, 0.02, 0.03), (6.5, -1.61, 1.05), None), (0.6, 0, 0))

# ---------------------------------------------------------------- stage, LED frame
stage_depth = DEPTH + STAGE_FRONT
S(box('stage', (2 * 9.5 * K, stage_depth, STAGE_H), (0, (STAGE_FRONT - DEPTH) / 2, STAGE_H / 2), satin))
G(box('stage_lip', (2 * 9.5 * K, 0.03, 0.03), (0, STAGE_FRONT + 0.01, STAGE_H - 0.02), None), (1, 0, 0))
S(box('led_frame', (LED_W + 0.6, 0.3, LED_H + 0.6), (0, LED_Y - 0.2, LED_CZ), black))
S(box('led_foot', (LED_W, 1.2, LED_BOTTOM - STAGE_H), (0, LED_Y + 0.3, STAGE_H + (LED_BOTTOM - STAGE_H) / 2), black))
# The LED wall itself: drawn live by the page. Here a white light for the L bake.
led_light_mat = material('led_white', (0, 0, 0, 1), emit=(1, 1, 1, 1), strength=2.0)
led_plane = plane('led', LED_W, LED_H, (0, LED_Y + 0.02, LED_CZ), led_light_mat, rot=(math.pi / 2, 0, math.pi))

# ---------------------------------------------------------------- DJ booth
top = STAGE_H + 1.15
S(box('booth', (4.2, 1.3, 1.15), (0, BOOTH_Y, STAGE_H + 0.575), satin, bevel=0.02))
G(box('booth_strip', (4.0, 0.02, 0.04), (0, BOOTH_Y + 0.66, STAGE_H + 0.85), None), (1, 0, 0))
S(box('booth_top', (4.4, 1.5, 0.05), (0, BOOTH_Y, top + 0.025), metal, bevel=0.01))
for x in (-1.25, 1.25):
    S(box('player', (0.36, 0.42, 0.1), (x, BOOTH_Y, top + 0.1), black, bevel=0.01))
    S(cylinder('jog', 0.12, 0.02, (x, BOOTH_Y + 0.06, top + 0.16), alu))
    G(cylinder('jog_ring', 0.125, 0.004, (x, BOOTH_Y + 0.06, top + 0.15), None), (1, 0, 0.3))
    G(box('player_screen', (0.2, 0.02, 0.06), (x, BOOTH_Y - 0.15, top + 0.17), None, rot=(0.5, 0, 0)), (0.2, 0, 0.6))
S(box('mixer', (0.42, 0.45, 0.1), (0, BOOTH_Y, top + 0.1), black, bevel=0.01))
for i in range(4):
    for j in range(5):
        S(cylinder('knob', 0.012, 0.025, (-0.15 + i * 0.1, BOOTH_Y - 0.15 + j * 0.06, top + 0.17), alu, verts=8))
S(box('laptop', (0.34, 0.24, 0.015), (0.55, BOOTH_Y + 0.15, top + 0.06), alu, rot=(0, 0, 0.1)))
G(box('laptop_lid', (0.34, 0.01, 0.23), (0.55, BOOTH_Y + 0.28, top + 0.17), None, rot=(0.25, 0, 0.1)), (0, 0, 0.35))
S(cylinder('lamp', 0.03, 0.3, (-1.8, BOOTH_Y - 0.3, top + 0.2), metal, rot=(0.5, 0, 0)))
G(cylinder('lamp_bulb', 0.04, 0.03, (-1.8, BOOTH_Y - 0.15, top + 0.33), None), (0, 1, 0))

# ---------------------------------------------------------------- speakers
cones = []
for side in (-1, 1):
    x = side * 16.5
    turn = -side * 0.18
    across = (math.cos(turn), math.sin(turn))
    for k in range(10):
        z = 11.4 - k * 0.62
        tilt = 0.045 * k
        S(box('array', (2.2, 1.1, 0.58), (x, -35.0 + k * 0.03, z), black, rot=(tilt, 0, turn), bevel=0.02))
        S(box('array_grill', (2.1, 0.02, 0.5), (x - side * 0.1, -34.42 + k * 0.03, z), grill, rot=(tilt, 0, turn)))
        # Rigging links down both sides, each overlapping the next cabinet: one hanging column.
        for e in (-1, 1):
            S(box('array_link', (0.03, 0.16, 0.7), (x + e * 1.12 * across[0], -35.0 + k * 0.03 + e * 1.12 * across[1], z + 0.06), metal, rot=(tilt, 0, turn)))
    # The bumper (flying frame), on two chain hoists that hang from a steel beam across the ceiling.
    S(box('array_frame', (2.4, 1.2, 0.12), (x, -35.0, 11.85), metal, rot=(0, 0, turn)))
    for e in (-1, 1):
        S(box('array_link', (0.03, 0.16, 0.5), (x + e * 1.12 * across[0], -35.0 + e * 1.12 * across[1], 11.68), metal, rot=(0, 0, turn)))
        px, py = x + e * 0.9 * across[0], -35.0 + e * 0.9 * across[1]
        S(cylinder('array_shackle', 0.05, 0.08, (px, py, 11.95), metal, rot=(math.pi / 2, 0, 0), verts=10))
        S(cylinder('array_chain', 0.018, 12.36 - 11.95, (px, py, (12.36 + 11.95) / 2), metal, verts=6))
        S(box('hoist', (0.3, 0.26, 0.38), (px, py, 12.55), black, bevel=0.03))
        S(box('hoist_hook', (0.05, 0.05, 0.12), (px, py, 12.79), metal))
    for k in range(2):
        for j in range(3):
            sx = x - side * (j * 1.45)
            z = 0.55 + k * 1.12
            S(box('sub', (1.4, 1.2, 1.1), (sx, -35.0, z), black, bevel=0.02))
            S(cylinder('sub_surround', 0.46, 0.03, (sx, -34.39, z), rubber, rot=(math.pi / 2, 0, 0)))
            cones.append({'at': three((sx, -34.38, z)), 'r': 0.42})

# The steel beam across the ceiling that the line arrays hang from.
S(box('beam', (HW * 2, 0.22, 0.26), (0, -35.0, HEIGHT - 0.13), metal))
S(box('beam_flange', (HW * 2, 0.36, 0.03), (0, -35.0, HEIGHT - 0.255), metal))

# ---------------------------------------------------------------- truss and fixtures
def truss(y, z, length):
    parts = []
    for dx, dz in ((-0.2, 0), (0.2, 0), (-0.2, 0.4), (0.2, 0.4)):
        parts.append(cylinder('chord', 0.025, length, (0, y + dx, z + dz), alu, rot=(0, math.pi / 2, 0), verts=8))
    n = int(length / 0.5)
    for i in range(n):
        x = -length / 2 + (i + 0.5) * 0.5
        for dx in (-0.2, 0.2):
            parts.append(cylinder('lace', 0.012, 0.6, (x, y + dx, z + 0.2), alu, rot=(0, (0.8 if i % 2 else -0.8), 0), verts=6))
    return parts


fixtures = []
for row, ty in enumerate((LED_Y + 3.0, -28.0, -16.5)):
    for p in truss(ty, TRUSS_Z, 33):
        S(p)
    for side in (-1, 1):
        # A chain hoist under a ceiling plate, its chain down to the truss's top chords.
        motor_bottom = HEIGHT - 0.62
        S(box('motor_plate', (0.4, 0.4, 0.03), (side * 15.5, ty, HEIGHT - 0.015), metal))
        S(box('motor', (0.3, 0.26, 0.38), (side * 15.5, ty, HEIGHT - 0.43), black, bevel=0.03))
        S(cylinder('motor_chain', 0.015, motor_bottom - TRUSS_Z - 0.4, (side * 15.5, ty, (motor_bottom + TRUSS_Z + 0.4) / 2), metal, verts=6))
        S(box('motor_sling', (0.08, 0.5, 0.03), (side * 15.5, ty, TRUSS_Z + 0.42), black))
    for i in range(8):
        x = -14 + i * 4
        S(box('base', (0.55, 0.45, 0.2), (x, ty, TRUSS_Z - 0.18), black, bevel=0.03))
        # Two hook clamps: from the base's bracket up around each bottom chord.
        S(box('bracket', (0.08, 0.5, 0.03), (x, ty, TRUSS_Z - 0.065), metal))
        for dy in (-0.2, 0.2):
            S(box('clamp_bolt', (0.03, 0.03, 0.07), (x, ty + dy, TRUSS_Z - 0.035), metal))
            S(cylinder('clamp', 0.04, 0.07, (x, ty + dy, TRUSS_Z), metal, rot=(0, math.pi / 2, 0), verts=8))
        tilt = 0.75 if row == 0 else 0.25
        lens_at = (x, ty + 0.25 * math.sin(tilt), TRUSS_Z - 0.68 - 0.25 * math.cos(tilt))
        # The heads that throw beams move with them: the page draws their yoke and head.
        # (Club x is Blender -x: the middle truss's beams are at club x 10 and 2.)
        moving = row == 0 or (row == 1 and x in (-10, -2))
        if not moving:
            for dx in (-0.26, 0.26):
                S(box('yoke', (0.06, 0.3, 0.55), (x + dx, ty, TRUSS_Z - 0.5), black, bevel=0.02))
            S(cylinder('head', 0.22, 0.5, (x, ty, TRUSS_Z - 0.68), satin, rot=(-tilt, 0, 0), verts=16))
            G(cylinder('lens', 0.17, 0.02, lens_at, None, rot=(-tilt, 0, 0)), (0, 0, 1))
        fixtures.append({'at': three(lens_at), 'row': row, 'tilt': tilt, 'moving': moving, 'pivot': three((x, ty, TRUSS_Z - 0.68)), 'top': three((x, ty, TRUSS_Z - 0.28))})
    # Cables, each plugged in at both ends: power down to a floor box by one wall, data to a
    # junction box on the other, and a run tied along the truss from fixture to fixture.
    S(curve_cable('cable', [(-16, ty + 0.3, TRUSS_Z), (-19.2, ty + 0.5, 8), (-HW + 0.12, ty + 0.5, 0.32)], 0.018, rubber, sag=0.05))
    S(box('floor_box', (0.24, 0.5, 0.34), (-HW + 0.13, ty + 0.5, 0.17), black, bevel=0.02))
    S(curve_cable('cable', [(16, ty - 0.3, TRUSS_Z + 0.4), (HW - 0.1, ty - 0.3, TRUSS_Z - 0.8)], 0.016, rubber, sag=0.06))
    S(box('wall_box', (0.12, 0.34, 0.42), (HW - 0.06, ty - 0.3, TRUSS_Z - 0.9), black, bevel=0.015))
    run = [(-14, ty - 0.235, TRUSS_Z - 0.14)] + [(fx, ty - 0.235, TRUSS_Z - 0.04) for fx in (-12, -8, -4, 0, 4, 8)] + [(10, ty - 0.235, TRUSS_Z - 0.14)]
    S(curve_cable('cable', run, 0.012, rubber, sag=0.01))
# Ducts across the ceiling.
for x in (-9, 9):
    S(cylinder('duct', 0.45, DEPTH, (x, -DEPTH / 2, HEIGHT - 0.7), metal, rot=(math.pi / 2, 0, 0), verts=20))

# ---------------------------------------------------------------- lights, by group
# White lights: the page colors each group. Energies set the balance.
groups = {'led': [], 'rig': [], 'warm': []}
groups['led'].append(('emit', led_light_mat, 2.0))
# Grazers up the back wall either side of the LED, and a soft glow along the wall's top edge.
for x in (-18.6, -15.6, 15.6, 18.6):
    groups['rig'].append(('light', spot(f'up{x}', (x, -DEPTH + 0.7, STAGE_H + 0.2), (x, -DEPTH, HEIGHT), (1, 1, 1, 1), 7000, 18, blend=0.6, radius=0.05), 7000))
for x in (-9, -3, 3, 9):
    groups['rig'].append(('light', spot(f'wash{x}', (x, STAGE_FRONT - 0.6, 1.6), (x * 0.5, -12, 0), (1, 1, 1, 1), 26000, 22, blend=0.6, radius=0.1), 26000))
# The panels' uplights: each washes its own panel from below.
for side in (-1, 1):
    for i, y in enumerate(PANEL_YS):
        groups['rig'].append(('light', spot(f'panel{side}{i}', (side * (HW - 0.16), y, 2.4), (side * (HW - 0.05), y, 6.7), (1, 1, 1, 1), 700, 46, blend=0.85, radius=0.05), 700))
# The warm accent: an amber spot raking in low from three.js +x (screen right at Intro), and the booth lamp.
groups['warm'].append(('light', spot('amber', (-15, -27, 11.5), (2.5, -10, 0.4), (1, 1, 1, 1), 90000, 9, blend=0.45, radius=0.1), 90000))
groups['warm'].append(('light', point('lamp_light', (-1.8, BOOTH_Y - 0.1, top + 0.4), (1, 1, 1, 1), 40, radius=0.03), 40))
groups['warm'].append(('light', point('bar_glow', (6.5, -1.9, 1.6), (1, 1, 1, 1), 120, radius=0.4), 120))

# Cables: six steps per span is smooth enough at club distance, and keeps the model small.
for o in static:
    if o.type == 'CURVE':
        o.data.resolution_u = 6

# --count: print vertices per part and stop (to keep the model small).
if A.get('count'):
    from collections import Counter
    deps = bpy.context.evaluated_depsgraph_get()
    tally = Counter()
    for o in static:
        tally[o.name.split('.')[0]] += len(o.evaluated_get(deps).to_mesh().vertices)
    for name, n in tally.most_common(25):
        print('verts', name, n)
    print('verts total', sum(tally.values()))
    sys.exit(0)

# ---------------------------------------------------------------- join and unwrap
bpy.ops.object.select_all(action='DESELECT')
for o in static:
    if o.type == 'CURVE':
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.convert(target='MESH')
        o.select_set(False)
room = join(static, 'room')
mesh = room.data
for uv in list(mesh.uv_layers):
    mesh.uv_layers.remove(uv)
lm = mesh.uv_layers.new(name='lightmap')
mesh.uv_layers.active = lm
lm.active_render = True
bpy.ops.object.select_all(action='DESELECT')
room.select_set(True)
bpy.context.view_layer.objects.active = room
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015, area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.pack_islands(rotate=True, margin=0.0015)
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- bake
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for d in prefs.devices:
    d.use = True
scene.cycles.device = 'GPU'
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = False
scene.render.bake.margin = 6
world = bpy.data.worlds.new('world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
scene.world = world
# Glow parts take no part in the bake.
for o, _ in glow:
    o.hide_render = True
led_plane.hide_render = False

target = bpy.data.images.new('bake', SIZE, SIZE, float_buffer=True)
for slot in room.material_slots:
    nt = slot.material.node_tree
    node = nt.nodes.new('ShaderNodeTexImage')
    node.image = target
    node.select = True
    nt.nodes.active = node


def set_group(active):
    for name, items in groups.items():
        for kind, thing, energy in items:
            on = name == active
            if kind == 'emit':
                thing.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = energy if on else 0
            else:
                thing.data.energy = energy if on else 0


channels = {}
for name in ('led', 'rig', 'warm'):
    set_group(name)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'}, margin=6, use_clear=True)
    px = np.empty(SIZE * SIZE * 4, dtype=np.float32)
    target.pixels.foreach_get(px)
    px = px.reshape(SIZE, SIZE, 4)
    channels[name] = px[..., 0] * 0.2126 + px[..., 1] * 0.7152 + px[..., 2] * 0.0722
    print('baked', name, float(channels[name].max()))

# Pack: each channel encoded as (v / scale) ^ (1 / 2.2); scale near the top of its range.
scales = {}
packed = np.zeros((SIZE, SIZE, 4), dtype=np.float32)
packed[..., 3] = 1
for i, name in enumerate(('led', 'rig', 'warm')):
    v = channels[name]
    lit = v[v > 1e-5]
    scale = float(np.percentile(lit, 99.8)) if lit.size else 1.0
    scales[name] = round(scale, 5)
    packed[..., i] = np.clip(v / scale, 0, 1) ** (1 / 2.2)
out = bpy.data.images.new('packed', SIZE, SIZE, alpha=False)
out.colorspace_settings.name = 'Non-Color'
out.pixels.foreach_set(packed.ravel())
png = os.path.join(ART, 'cache', f'club-light{SUFFIX}.png')
out.filepath_raw = png
out.file_format = 'PNG'
out.save()
print('lightmap', png, scales)

# ---------------------------------------------------------------- export
# The floor is its own mesh (the page gives it reflections). Split it out by material.
bpy.ops.object.select_all(action='DESELECT')
room.select_set(True)
bpy.context.view_layer.objects.active = room
floor_index = [i for i, s in enumerate(room.material_slots) if s.material.name == 'floor'][0]
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='DESELECT')
room.active_material_index = floor_index
bpy.ops.object.material_slot_select()
bpy.ops.mesh.separate(type='SELECTED')
bpy.ops.object.mode_set(mode='OBJECT')
floor_obj = [o for o in bpy.context.selected_objects if o != room][0]
floor_obj.name = 'floor'

# Glow parts: one mesh, a color attribute per vertex holding (cobalt, warm, white).
glow_objs = []
for o, rgb in glow:
    o.hide_render = False
    attr = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for d in attr.data:
        d.color = (*rgb, 1)
    glow_objs.append(o)
glow_obj = join(glow_objs, 'glow')
for uv in list(glow_obj.data.uv_layers):
    glow_obj.data.uv_layers.remove(uv)

for o in (room, floor_obj, glow_obj):
    o.data.materials.clear()
    for uv in list(o.data.uv_layers):
        if uv.name != 'lightmap' and o is not glow_obj:
            o.data.uv_layers.remove(uv)
bpy.ops.object.select_all(action='DESELECT')
for o in (room, floor_obj, glow_obj):
    o.select_set(True)
glb = os.path.join(OUT_DIR, 'club.glb')
bpy.ops.export_scene.gltf(
    filepath=glb, export_format='GLB', use_selection=True, export_apply=True,
    export_texcoords=True, export_normals=False, export_materials='NONE',
    export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True,
)
print('glb', glb, os.path.getsize(glb))

layout = {
    'scale': K,
    'lightScale': scales,
    'room': {'halfWidth': HW, 'depth': DEPTH, 'height': HEIGHT},
    'led': {'width': LED_W, 'height': LED_H, 'center': three((0, LED_Y + 0.03, LED_CZ))},
    'stage': {'front': STAGE_FRONT, 'height': STAGE_H},
    'booth': three((0, BOOTH_Y, top)),
    'dj': three((0.05, BOOTH_Y - 0.85, STAGE_H)),
    'door': {'center': three((DOOR['x'], 0, 0)), 'width': DOOR['w'], 'height': DOOR['h']},
    'fixtures': fixtures,
    'cones': cones,
    'trussHeight': TRUSS_Z,
}
with open(os.path.join(ROOT, 'src', 'world', 'club', 'baked.json'), 'w') as f:
    json.dump(layout, f, indent=1)
print('layout written')
