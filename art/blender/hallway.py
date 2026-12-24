"""The hallway: a worn back corridor, two doors, a dead bulb, and a flashlight.

    Blender -b --factory-startup -P art/blender/hallway.py -- --out still.png [--w 1600 --h 900] [--phone 1]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

A = args()
W = int(A.get('w', 1600))
H = int(A.get('h', 900))
PHONE = A.get('phone') == '1'
OUT = A.get('out', os.path.join(ART, 'cache', 'hallway.png'))
SAMPLES = int(A.get('samples', 64))
ROOT = os.path.dirname(ART)

COBALT = hexcolor('#2f4dff')
ICE = hexcolor('#bff0ff')
TORCH = (1.0, 0.86, 0.68, 1)

scene = reset()
rnd = random.Random(11)

# Corridor: x across (+x is screen left, the camera looks down -y), z up.
CW, CL, CH = 5.0, 7.5, 3.4
END = -CL

wall = textured('plaster', 'red_plaster_weathered', scale=0.22, darken=0.55, rough_range=(0.55, 0.95), normal=2.2, grime=0.75)
dado = textured('dado', 'red_plaster_weathered', scale=0.5, tint=(0.35, 0.08, 0.08, 1), darken=0.45, rough_range=(0.35, 0.7), normal=1.2, grime=0.5)
floor = textured('floor', 'concrete_floor_worn_001', scale=0.5, darken=0.3, rough_range=(0.12, 0.6), normal=1.2, grime=0.4)
ceiling = textured('ceiling', 'concrete_wall_008', scale=0.3, darken=0.25, rough_range=(0.7, 1.0))
steel = textured('steel', 'rusty_metal_02', scale=0.8, tint=(0.12, 0.12, 0.14, 1), darken=0.5, rough_range=(0.3, 0.75), normal=0.6)
paint_white = textured('white_paint', 'concrete_wall_008', scale=0.4, tint=hexcolor('#d9d4c7'), darken=0.75, rough_range=(0.35, 0.6), normal=0.3, grime=0.5)
chrome = material('chrome', (0.8, 0.8, 0.82, 1), rough=0.18, metal=1.0)
dark = material('dark', (0.01, 0.006, 0.006, 1), rough=0.6)
frame_mat = material('frame', hexcolor('#2a0c10'), rough=0.4, spec=0.5)

plane('floor', CW, CL + 2, (0, -CL / 2 + 1, 0), floor)
plane('ceiling', CW, CL + 2, (0, -CL / 2 + 1, CH), ceiling, rot=(math.pi, 0, 0))
plane('end', CW, CH, (0, END, CH / 2), wall, rot=(math.pi / 2, 0, math.pi))
for side in (-1, 1):
    plane('side', CL + 2, CH, (side * CW / 2, -CL / 2 + 1, CH / 2), wall, rot=(math.pi / 2, 0, side * -math.pi / 2))
    # Dado: a darker painted band below a chair rail, scuffed.
    box('dado', (0.02, CL + 2, 1.05), (side * (CW / 2 - 0.011), -CL / 2 + 1, 0.525), dado)
    box('rail', (0.05, CL + 2, 0.06), (side * (CW / 2 - 0.03), -CL / 2 + 1, 1.08), frame_mat, bevel=0.01)
    box('skirting', (0.03, CL + 2, 0.12), (side * (CW / 2 - 0.016), -CL / 2 + 1, 0.06), frame_mat)
box('end_dado', (CW, 0.02, 1.05), (0, END + 0.011, 0.525), dado)
box('end_rail', (CW, 0.05, 0.06), (0, END + 0.03, 1.08), frame_mat, bevel=0.01)

# A conduit along the ceiling corner and a junction box.
cylinder('conduit', 0.025, CL + 2, (CW / 2 - 0.15, -CL / 2 + 1, CH - 0.12), dark, rot=(math.pi / 2, 0, 0), verts=12)
box('junction', (0.14, 0.14, 0.1), (CW / 2 - 0.15, -4, CH - 0.12), dark, bevel=0.01)

# The dead bulb on its cord.
curve_cable('cord', [(0, -5, CH), (0, -5, CH - 0.7)], 0.006, dark)
cylinder('socket', 0.025, 0.07, (0, -5, CH - 0.73), dark, verts=12)
glass = material('glass', (0.9, 0.9, 0.85, 1), rough=0.05, spec=0.6)
glass.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value = 0.9
bulb = cylinder('bulb', 0.05, 0.1, (0, -5, CH - 0.81), glass, verts=16)

# ---- doors on the end wall: simple (screen left, +x), party (screen right, -x) ----
DW, DH = 1.05, 2.15
SIMPLE_X, PARTY_X = 1.15, -1.15
for x in (SIMPLE_X, PARTY_X):
    # Frame: jambs and head.
    box('jamb', (0.09, 0.14, DH + 0.09), (x - DW / 2 - 0.045, END + 0.07, (DH + 0.09) / 2), frame_mat, bevel=0.01)
    box('jamb', (0.09, 0.14, DH + 0.09), (x + DW / 2 + 0.045, END + 0.07, (DH + 0.09) / 2), frame_mat, bevel=0.01)
    box('head', (DW + 0.18, 0.14, 0.09), (x, END + 0.07, DH + 0.045), frame_mat, bevel=0.01)

# Simple door: painted panel door, lever, a taped note.
box('simple', (DW, 0.05, DH), (SIMPLE_X, END + 0.03, DH / 2), paint_white, bevel=0.005)
for z in (0.62, 1.55):
    box('panel', (DW - 0.3, 0.02, 0.72 if z < 1 else 0.82), (SIMPLE_X, END + 0.06, z), paint_white, bevel=0.02)
box('lever_plate', (0.05, 0.01, 0.2), (SIMPLE_X - DW / 2 + 0.1, END + 0.06, 1.0), chrome, bevel=0.005)
box('lever', (0.14, 0.025, 0.025), (SIMPLE_X - DW / 2 + 0.16, END + 0.09, 1.04), chrome, bevel=0.008)
# The note sits proud of the upper panel's face (END + 0.07). Off-white, not paper-white, so the
# flashlight does not clip it; a faint glow of its own keeps it readable outside the beam.
note = material('paper', hexcolor('#9a9483'), rough=0.9, spec=0.2, emit=hexcolor('#fff4dc'), strength=0.5)
plane('note', 0.4, 0.32, (SIMPLE_X + 0.02, END + 0.074, 1.6), note, rot=(math.pi / 2, math.radians(-3), math.pi))
tape = material('tape', hexcolor('#d9c37f', 0.8), rough=0.4)
for dx, deg in ((-0.14, 8), (0.16, -6)):
    plane('tape', 0.11, 0.035, (SIMPLE_X + 0.02 + dx, END + 0.0755, 1.76), tape, rot=(math.pi / 2, math.radians(deg), math.pi))
font_saira = bpy.data.fonts.load(os.path.join(ROOT, 'reference', 'fonts', 'saira-Saira[wdth,wght].ttf'))
font_m = bpy.data.fonts.load(os.path.join(ROOT, 'reference', 'fonts', 'michroma-Michroma-Regular.ttf'))


def text(body, font, size, loc, rot, mat, align='CENTER'):
    data = bpy.data.curves.new('text', 'FONT')
    data.body = body
    data.font = font
    data.size = size
    data.align_x = align
    data.align_y = 'CENTER'
    obj = link(bpy.data.objects.new('text', data))
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    return obj


ink = material('ink', hexcolor('#0b0b0e'), rough=0.9, spec=0.2)
# Marker strokes: the outline pushed out so the letters are thick enough to survive the bake.
text('Keep it\nsimple', font_saira, 0.1, (SIMPLE_X + 0.02, END + 0.0765, 1.6), (math.pi / 2, math.radians(-3), math.pi), ink).data.offset = 0.0035

# Party door: black steel, a porthole glowing cobalt, a push bar, a sign.
box('party', (DW, 0.06, DH), (PARTY_X, END + 0.035, DH / 2), steel, bevel=0.004)
PORT_Z = 1.62
ring = cylinder('port_ring', 0.21, 0.05, (PARTY_X, END + 0.08, PORT_Z), chrome, rot=(math.pi / 2, 0, 0), verts=40)
port = material('port', emit=COBALT, strength=6)
cylinder('port_glass', 0.17, 0.052, (PARTY_X, END + 0.081, PORT_Z), port, rot=(math.pi / 2, 0, 0), verts=40)
bars = material('port_bars', emit=ICE, strength=10)
for i in range(5):
    hgt = 0.06 + 0.12 * abs(math.sin(i * 1.7 + 0.5))
    box('bar', (0.035, 0.01, hgt), (PARTY_X - 0.09 + i * 0.045, END + 0.11, PORT_Z - 0.12 + hgt / 2), bars)
# A lit sign: a black lightbox with glowing letters. The flashlight barely lifts the black face, so
# the words read the same in the beam and out of it.
box('sign', (0.9, 0.04, 0.3), (PARTY_X, END + 0.085, 1.26), material('sign', hexcolor('#060608'), rough=0.35, spec=0.4), bevel=0.006)
text('FULL ON\nPARTY', font_m, 0.1, (PARTY_X, END + 0.1062, 1.26), (math.pi / 2, 0, math.pi), material('sign_ink', hexcolor('#202430'), rough=0.5, emit=ICE, strength=11))
box('pushbar', (0.8, 0.05, 0.05), (PARTY_X, END + 0.14, 0.98), chrome, bevel=0.015)
for dx in (-0.38, 0.38):
    box('pushbar_mount', (0.06, 0.08, 0.1), (PARTY_X + dx, END + 0.1, 0.98), chrome, bevel=0.01)
# The party leaks out: cobalt under the door and through the porthole.
box('leak', (DW - 0.04, 0.01, 0.012), (PARTY_X, END + 0.07, 0.006), material('leak', emit=COBALT, strength=40))
area('leak_light', (PARTY_X, END + 0.12, 0.02), (PARTY_X, END + 3, 0.0), COBALT, 40, DW, 0.05)
spot('port_light', (PARTY_X, END + 0.05, PORT_Z), (PARTY_X - 0.3, END + 6, 0.6), COBALT, 60, 60, blend=1.0, radius=0.17)

# ---- posters on the side walls: original designs, layered and peeling ----
poster_dir = os.path.join(ART, 'posters')
spots = [('night-shift', 1, -2.6, 1.75, 3), ('cobalt-room', 1, -3.45, 1.62, -4), ('subfloor', -1, -3.0, 1.7, 2), ('night-shift', -1, -5.6, 1.66, -2), ('cobalt-room', -1, -1.4, 1.8, 5)]
for name, side, y, z, deg in spots:
    m = bpy.data.materials.new(f'print_{name}_{y}')
    m.use_nodes = True
    tex = m.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(os.path.join(poster_dir, f'{name}.png'), check_existing=True)
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value = 0.75
    m.node_tree.links.new(tex.outputs['Color'], p.inputs['Base Color'])
    o = plane('poster', 0.6, 0.85, (side * (CW / 2 - 0.012), y, z), m, rot=(math.pi / 2, math.radians(deg), side * -math.pi / 2), cuts=12)
    # A little wrinkle.
    for v in o.data.vertices:
        v.co.z += (rnd.random() - 0.5) * 0.004

# ---- dust in the air, and the flashlight ----
dust = material('dust', (0.5, 0.48, 0.44, 1), rough=0.9)
parts = []
for i in range(320):
    # Only in the beam, and not right at the lens.
    y = rnd.uniform(END + 0.6, -1.8)
    spread = 0.1 + 0.25 * (-y)
    parts.append(cylinder('mote', rnd.uniform(0.0006, 0.0014), 0.0012, (rnd.uniform(-spread, spread) - 0.2, y, 1.4 + rnd.uniform(-spread, spread) * 0.6), dust, verts=6))
join(parts, 'dust')
box('air', (CW - 0.1, CL - 1.6, CH - 0.1), (0, -CL / 2 - 0.8, CH / 2), volume('air', density=0.035, color=(1, 0.95, 0.9, 1), noise_scale=0.6, noise_amount=0.8, anisotropy=0.6))

if PHONE:
    cam = camera((0.0, 0.2, 1.55), (-0.35, END, 1.35), lens=20)
else:
    cam = camera((0.3, 0.4, 1.62), (0.0, END, 1.5), lens=24, shift_y=0.06)
# The flashlight, held a little right of and below the eye.
# Held low at the right hip, so everything it hits throws a shadow up and to the left.
torch = spot('torch', cam.location + Vector((-0.5, -0.2, -0.6)), (0.1, END, 1.3), TORCH, 6500, 30, blend=0.55, radius=0.012)
spot('torch_spill', cam.location + Vector((-0.5, -0.2, -0.6)), (0.1, END, 1.3), TORCH, 160, 80, blend=1.0, radius=0.012)
# A faint bounce off the floor where the beam lands, so the walls read in the dark.
area('bounce', (0, END + 2.5, 0.05), (0, END + 2.5, 3), TORCH, 18, 2.5, 3.0)
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = 7.6
cam.data.dof.aperture_fstop = 2.8

setup_render(scene, W, H, samples=SAMPLES, exposure=float(A.get('exposure', 0)), bloom=float(A.get('bloom', 0.6)), threshold=float(A.get('threshold', 1.0)))
render(OUT)
