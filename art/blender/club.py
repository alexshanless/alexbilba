"""The club, Intro view: near-black room, a huge LED wall, cobalt light, one warm accent.

    Blender -b --factory-startup -P art/blender/club.py -- --out still.png [--w 1600 --h 900] [--phone 1]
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
OUT = A.get('out', os.path.join(ART, 'cache', 'club.png'))
SAMPLES = int(A.get('samples', 64))

COBALT = hexcolor('#2f4dff')
COBALT_DEEP = hexcolor('#1426d9')
ICE = hexcolor('#bfd0ff')
AMBER = hexcolor('#ff9a3c')

scene = reset()
rnd = random.Random(606)

# ---- room: 36 wide, 44 deep, 13 high; stage at the far end (-y) ----
RW, RD, RH = 36.0, 44.0, 16.0
STAGE_Y = -34.0
LED_W, LED_H = 26.0, 26.0 / (96 / 34)
LED_Z = 3.0 + LED_H / 2

floor_mat = textured('floor', 'concrete_floor_worn_001', scale=0.18, darken=0.05, rough_range=(0.01, 0.16), normal=0.35)
wall_mat = textured('wall', 'concrete_wall_008', scale=0.12, darken=0.035, rough_range=(0.5, 0.9), normal=1.2)
black = material('black', (0.006, 0.006, 0.007, 1), rough=0.55)
satin = material('satin', (0.012, 0.012, 0.014, 1), rough=0.3, spec=0.6)
metal = material('metal', (0.05, 0.05, 0.055, 1), rough=0.35, metal=1.0)
alu = material('alu', (0.25, 0.25, 0.27, 1), rough=0.28, metal=1.0)
rubber = material('rubber', (0.008, 0.008, 0.009, 1), rough=0.8)
grill = material('grill', (0.02, 0.02, 0.022, 1), rough=0.7, metal=0.4)

plane('floor', RW, RD, (0, -RD / 2 + 4, 0), floor_mat, cuts=0)
plane('ceiling', RW, RD, (0, -RD / 2 + 4, RH), black, rot=(math.pi, 0, 0))
plane('back', RW, RH, (0, STAGE_Y - 2.5, RH / 2), wall_mat, rot=(math.pi / 2, 0, 0))
plane('left', RD, RH, (-RW / 2, -RD / 2 + 4, RH / 2), wall_mat, rot=(math.pi / 2, 0, math.pi / 2))
plane('right', RD, RH, (RW / 2, -RD / 2 + 4, RH / 2), wall_mat, rot=(math.pi / 2, 0, -math.pi / 2))

# ---- LED wall, its frame and the light it throws ----
led = image_emission('led', os.path.join(ART, 'cache', 'led-intro.png'), strength=1.5)
plane('led', LED_W, LED_H, (0, STAGE_Y - 2.3, LED_Z), led, rot=(math.pi / 2, 0, math.pi))
box('led_frame', (LED_W + 0.6, 0.3, LED_H + 0.6), (0, STAGE_Y - 2.47, LED_Z), black)
# Panel seams: the wall is built from 1.3 m cabinets.
for i in range(1, 20):
    box('seam', (0.025, 0.02, LED_H), (-LED_W / 2 + i * LED_W / 20, STAGE_Y - 2.27, LED_Z), black)
for j in range(1, 7):
    box('seam', (LED_W, 0.02, 0.025), (0, STAGE_Y - 2.27, LED_Z - LED_H / 2 + j * LED_H / 7), black)
# The wall lights the room: a soft cobalt area light over its face.
area('led_light', (0, STAGE_Y - 2.0, LED_Z), (0, 0, LED_Z - 2), COBALT, 7000, LED_W, LED_H)

# ---- stage, booth and DJ gear ----
box('stage', (24, 7, 1.2), (0, STAGE_Y + 1.0, 0.6), satin)
box('stage_lip', (24, 0.06, 0.04), (0, STAGE_Y + 4.52, 1.18), material('lip', emit=COBALT, strength=6))
box('booth', (4.2, 1.3, 1.15), (0, STAGE_Y + 2.6, 1.2 + 0.575), satin, bevel=0.02)
box('booth_strip', (4.0, 0.02, 0.05), (0, STAGE_Y + 3.26, 1.2 + 0.8), material('strip', emit=COBALT, strength=10))
top = 1.2 + 1.15
box('booth_top', (4.4, 1.5, 0.05), (0, STAGE_Y + 2.6, top + 0.025), metal, bevel=0.01)
screen = material('screen', emit=ICE, strength=3)
for x in (-1.25, 1.25):
    box('player', (0.36, 0.42, 0.1), (x, STAGE_Y + 2.6, top + 0.1), black, bevel=0.01)
    cylinder('jog', 0.12, 0.02, (x, STAGE_Y + 2.66, top + 0.16), alu)
    ring = cylinder('jog_ring', 0.125, 0.004, (x, STAGE_Y + 2.66, top + 0.15), material('ring', emit=COBALT, strength=8))
    box('player_screen', (0.2, 0.02, 0.06), (x, STAGE_Y + 2.45, top + 0.17), screen, rot=(0.5, 0, 0))
box('mixer', (0.42, 0.45, 0.1), (0, STAGE_Y + 2.6, top + 0.1), black, bevel=0.01)
for i in range(4):
    for j in range(5):
        cylinder('knob', 0.012, 0.025, (-0.15 + i * 0.1, STAGE_Y + 2.45 + j * 0.06, top + 0.17), alu, verts=10)
box('laptop', (0.34, 0.24, 0.015), (0.55, STAGE_Y + 2.75, top + 0.06), alu, rot=(0, 0, 0.1))
box('laptop_lid', (0.34, 0.01, 0.23), (0.55, STAGE_Y + 2.88, top + 0.17), material('lid', emit=ICE, strength=1.5), rot=(0.25, 0, 0.1))
# The warm accent: a small booth lamp, and its glow on the DJ.
cylinder('lamp', 0.03, 0.3, (-1.8, STAGE_Y + 2.3, top + 0.2), metal, rot=(0.5, 0, 0))
point('lamp_light', (-1.8, STAGE_Y + 2.45, top + 0.35), AMBER, 60, radius=0.03)
person('dj', {'lean': 0.25, 'twist': 0, 'bounce': 0.04, 'head': 0.35, 'arms': [
    {'raise': 0.5, 'forward': 0.9, 'elbow': 1.2}, {'raise': 0.4, 'forward': 0.8, 'elbow': 1.4}]},
    material('dj', (0.01, 0.01, 0.012, 1), rough=0.6), height=1.8, seed=3).location = (0.1, STAGE_Y + 1.6, 1.2)

# ---- speakers: hanging line arrays and floor subs ----
cone_mat = material('cone', (0.01, 0.01, 0.01, 1), rough=0.9)
for side in (-1, 1):
    x = side * 14.5
    for k in range(9):
        z = 11.0 - k * 0.62
        tilt = 0.04 * k
        b = box('array', (2.2, 1.1, 0.58), (x, STAGE_Y + 3.2 + k * 0.03, z), black, rot=(tilt, 0, -side * 0.18), bevel=0.02)
        box('array_grill', (2.1, 0.02, 0.5), (x - side * 0.1, STAGE_Y + 3.78 + k * 0.03, z), grill, rot=(tilt, 0, -side * 0.18))
    for k in range(2):
        for j in range(2):
            sx = x - side * (j * 1.45)
            box('sub', (1.4, 1.2, 1.1), (sx, STAGE_Y + 5.2, 0.55 + k * 1.12), black, bevel=0.02)
            cylinder('sub_cone', 0.42, 0.05, (sx, STAGE_Y + 5.82, 0.55 + k * 1.12), cone_mat, rot=(math.pi / 2, 0, 0))
            cylinder('sub_cap', 0.1, 0.06, (sx, STAGE_Y + 5.84, 0.55 + k * 1.12), rubber, rot=(math.pi / 2, 0, 0))
    curve_cable('array_chain', [(x, STAGE_Y + 3.2, 11.3), (x, STAGE_Y + 3.2, RH)], 0.02, metal)

# ---- ceiling truss with moving-head fixtures ----
def truss(y, z, length):
    parts = []
    for dx, dz in ((-0.2, 0), (0.2, 0), (-0.2, 0.4), (0.2, 0.4)):
        parts.append(cylinder('chord', 0.025, length, (0, y + dx, z + dz), alu, rot=(0, math.pi / 2, 0), verts=8))
    n = int(length / 0.5)
    for i in range(n):
        x = -length / 2 + (i + 0.5) * 0.5
        for dx in (-0.2, 0.2):
            o = cylinder('lace', 0.012, 0.6, (x, y + dx, z + 0.2), alu, rot=(0, (0.8 if i % 2 else -0.8), 0), verts=6)
            parts.append(o)
    return join(parts, 'truss')

fixture_lens = material('lens', emit=ICE, strength=60)
TRUSS_Z = 13.4
beams = []
for ty in (STAGE_Y + 3, STAGE_Y + 14, STAGE_Y + 25):
    truss(ty, TRUSS_Z, 30)
    for i in range(7):
        x = -12 + i * 4
        box('base', (0.55, 0.45, 0.2), (x, ty, TRUSS_Z - 0.18), black, bevel=0.03)
        for dx in (-0.26, 0.26):
            box('yoke', (0.06, 0.3, 0.55), (x + dx, ty, TRUSS_Z - 0.5), black, bevel=0.02)
        tilt = 0.9 if ty == STAGE_Y + 3 else 0.2
        cylinder('head', 0.22, 0.5, (x, ty, TRUSS_Z - 0.68), satin, rot=(-tilt, 0, 0), verts=20)
        cylinder('lens', 0.17, 0.02, (x, ty + 0.25 * math.sin(tilt), TRUSS_Z - 0.68 - 0.25 * math.cos(tilt)), fixture_lens, rot=(-tilt, 0, 0))
        beams.append((x, ty))
    # Cables down the truss and off to the side walls.
    curve_cable('cable', [(-15, ty + 0.3, TRUSS_Z), (-17.8, ty + 0.5, 8), (-17.9, ty + 0.5, 0.1)], 0.018, rubber, sag=0.05)
    curve_cable('cable', [(15, ty - 0.3, TRUSS_Z), (16.5, ty, TRUSS_Z + 0.4), (17.9, ty, TRUSS_Z - 1)], 0.016, rubber, sag=0.15)
    curve_cable('cable', [(-10, ty - 0.25, TRUSS_Z), (-2, ty - 0.25, TRUSS_Z), (6, ty - 0.25, TRUSS_Z)], 0.012, rubber, sag=0.04)

# Beams: narrow cobalt spots from the fixtures into the haze, crossing over the crowd.
for k, (x, ty) in enumerate(beams):
    # Only the stage truss fires beams now: a fan toward the crowd.
    if ty != STAGE_Y + 3:
        continue
    tx = x * 1.6 + rnd.uniform(-2, 2)
    color = ICE if k % 3 == 0 else COBALT
    spot(f'beam{k}', (x, ty + 0.1, TRUSS_Z - 0.9), (tx, STAGE_Y + 22, 0), color, 160000, 4.5, blend=0.2, radius=0.02)
# One warm accent: an amber light raking in from the left, low, catching the crowd's edges.
# One warm accent: an amber beam from stage right, raking low across the crowd.
spot('amber', (-14, STAGE_Y + 9, 12.5), (-1.5, -9, 0.6), AMBER, 160000, 6, blend=0.35, radius=0.1)
point('amber_source', (-14.1, STAGE_Y + 8.9, 12.7), AMBER, 600, radius=0.15)
# Cobalt wash from behind the stage, rimming the crowd.
# Backlights at stage level: shafts through the haze toward the camera, rimming the crowd.
# Uplights behind the booth: a fan of shafts climbing the haze in front of the wall.
for k, x in enumerate((-10, -6, -2, 2, 6, 10)):
    spot(f'up{x}', (x, STAGE_Y + 0.5, 1.3), (x * 1.8, STAGE_Y + 10, 16), ICE if k % 2 else COBALT, 60000, 3.5, blend=0.2, radius=0.02)
for x in (-9, -3, 3, 9):
    spot(f'back{x}', (x, STAGE_Y + 4.3, 1.4), (x * 0.4, -4, 3.2), COBALT, 14000, 16, blend=0.5, radius=0.05)

# ---- crowd ----
body = material('body', (0.002, 0.002, 0.0025, 1), rough=0.62, spec=0.35)
for p in body.node_tree.nodes['Principled BSDF'].inputs:
    if p.name == 'Sheen Weight':
        p.default_value = 0.3
people = []
# Packed near the stage, looser toward the back, like a real floor (about 1 to 2 people a square metre).
for i in range(900):
    for _ in range(30):
        x = rnd.uniform(-15, 15)
        y = STAGE_Y + 7.5 + (1.6 - STAGE_Y - 7.5) * rnd.random() ** 1.6
        if all((x - a) ** 2 + (y - b) ** 2 > 0.55 ** 2 for a, b in people[-400:]):
            break
    people.append((x, y))
    o = person(f'p{i}', dance_pose(rnd, energy=1.3 if y < STAGE_Y + 16 else 1.0), body, height=rnd.uniform(1.6, 1.92), seed=i)
    o.location = (x, y, 0)
    o.rotation_euler = (0, 0, rnd.uniform(-0.4, 0.4))

# ---- haze ----
haze = box('haze', (RW - 0.5, RD - 0.5, RH - 0.5), (0, -RD / 2 + 4, RH / 2), volume('haze', density=0.01, color=(0.9, 0.92, 1, 1), noise_scale=0.14, noise_amount=0.9, anisotropy=0.75))

# ---- camera: Intro. Text sits on the left over the dark side of the room ----
if PHONE:
    cam = camera((1.5, 3.0, 2.4), (0.5, STAGE_Y, 5.2), lens=22, shift_y=-0.08)
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = 30
    cam.data.dof.aperture_fstop = 1.6
else:
    cam = camera((5.0, 3.0, 2.6), (2.0, STAGE_Y, 4.4), lens=26, shift_x=-0.12)
    # Focus on the stage: the nearest heads soften, like a long lens at a gig.
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = 30
    cam.data.dof.aperture_fstop = 2.0

setup_render(scene, W, H, samples=SAMPLES, exposure=float(A.get('exposure', 0)), bloom=float(A.get('bloom', 0.8)), threshold=float(A.get('threshold', 0.9)))
render(OUT)
