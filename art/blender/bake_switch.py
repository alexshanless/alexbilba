"""The hallway's light switch and the caged lamp above it, for the web.

    blender -b --factory-startup -P art/blender/bake_switch.py -- [--size 512]

Modelled at the size the page shows them (twice life size: the switch is the one
thing to find in the dark). One plate with rounded corners and edges, a recessed
slot, a toggle on a barrel in it, two domed screws; above it a small wall lamp:
backplate, collar, a frosted globe and a wire cage.

Writes public/3d/switch.glb (plate, screws, toggle with its origin on the pivot,
lamp, globe) and art/cache/switch-shade.png (albedo times ambient occlusion: the
baked shading the live lights fall on) and art/cache/switch-glow.png (the light
the globe throws on its own cage and collar, which no live light reaches).
sh art/convert.sh switch turns them into WebP.

Blender is z up with the wall at y = 0 and the room toward -y; glTF export turns
that into the page's space (x right, y up, z out of the wall). The switch's centre
is the origin; the lamp sits LAMP_UP above it.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import args, hexcolor, material, reset  # noqa: E402

A = args()
SIZE = int(A.get('size', 512))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(ROOT, 'art', 'cache')
OUT = os.path.join(ROOT, 'public', '3d')
os.makedirs(CACHE, exist_ok=True)

LAMP_UP = 0.38
# The plate: 172 x 260 mm, 16 mm deep, 12 mm corners, 5 mm rounded front edge.
PW, PH, PD, PR, PB = 0.172, 0.26, 0.016, 0.012, 0.005
# The slot: 30 x 56 mm, 8 mm deep.
SW, SH, SD = 0.030, 0.056, 0.008
PIVOT = (0.0, -(PD - SD) - 0.001, 0.0)

scene = reset()
ivory = material('ivory', hexcolor('#d9cfbb'), rough=0.45)
recess = material('recess', hexcolor('#2a2622'), rough=0.7)
steel = material('screw', hexcolor('#9a958b'), rough=0.35, metal=1.0)
bronze = material('bronze', hexcolor('#3a2f26'), rough=0.5, metal=0.6)
globe_mat = material('globe', hexcolor('#ffd9a8'), emit=hexcolor('#ffc27a'), strength=12)


def mesh_object(name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.data.materials.append(mat)
    return o


def apply_all(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def bevel(o, width, segments, angle=40):
    m = o.modifiers.new('bevel', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    m.harden_normals = False
    return m


def rounded_slab(name, w, h, depth, radius, mat, y0=0.0, seg=8):
    """A rounded rectangle in x/z, extruded from y0 toward -y by depth."""
    bm = bmesh.new()
    pts = []
    for cx, cz, a0 in ((w / 2 - radius, h / 2 - radius, 0), (-w / 2 + radius, h / 2 - radius, 90), (-w / 2 + radius, -h / 2 + radius, 180), (w / 2 - radius, -h / 2 + radius, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + radius * math.cos(a), cz + radius * math.sin(a)))
    verts = [bm.verts.new((x, y0, z)) for x, z in pts]
    face = bm.faces.new(verts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    moved = [v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=moved, vec=(0, -depth, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(name, bm, mat)


def cube(name, size, loc, mat):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.translate(bm, vec=loc, verts=bm.verts)
    return mesh_object(name, bm, mat)


def cyl_y(name, radius, y0, y1, mat, segs=32):
    """A cylinder along y, from y0 to y1."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius, radius2=radius, depth=abs(y1 - y0))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, vec=(0, (y0 + y1) / 2, 0), verts=bm.verts)
    return mesh_object(name, bm, mat)


def tube(name, points, radius, mat):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 1
    data.use_fill_caps = True
    sp = data.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    sp.use_cyclic_u = len(points) > 2 and points[0] == points[-1]
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
    return o


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


def smooth(o, angle=35):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_auto_smooth(angle=math.radians(angle))
    apply_all(o)
    # Flat faces stay flat: smooth normals leaned across the plate's long quads, from its rounded edge
    # to the slot's, and drew faint diagonals on a face that is dead flat.
    me = o.data
    for poly in me.polygons:
        if poly.area > 2e-5 and max(abs(c) for c in poly.normal) > 0.9995:
            poly.use_smooth = False
            for li in poly.loop_indices:
                me.edges[me.loops[li].edge_index].use_edge_sharp = True


# ---- the plate: a ring of quads from its rounded outline in to the slot, walls down to the slot's floor ----
# Built by hand rather than cut with a boolean: the cut left a long sliver across the face that baked as a line.
def plate_mesh():
    bm = bmesh.new()
    outer = []
    seg = 10
    for cx, cz, a0 in ((PW / 2 - PR, PH / 2 - PR, 0), (-PW / 2 + PR, PH / 2 - PR, 90), (-PW / 2 + PR, -PH / 2 + PR, 180), (PW / 2 - PR, -PH / 2 + PR, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            outer.append((cx + PR * math.cos(a), cz + PR * math.sin(a)))

    def on_slot(x, z):
        # Where the ray from the centre through (x, z) meets the slot's outline (a rectangle, corners 3 mm).
        k = min((SW / 2) / max(abs(x), 1e-9), (SH / 2) / max(abs(z), 1e-9))
        px, pz = x * k, z * k
        r = 0.003
        cx, cz = SW / 2 - r, SH / 2 - r
        if abs(px) > cx and abs(pz) > cz:
            ox, oz = math.copysign(cx, px), math.copysign(cz, pz)
            d = math.hypot(px - ox, pz - oz)
            px, pz = ox + (px - ox) * r / d, oz + (pz - oz) * r / d
        return px, pz

    inner = [on_slot(x, z) for x, z in outer]
    n = len(outer)
    fo = [bm.verts.new((x, -PD, z)) for x, z in outer]
    bo = [bm.verts.new((x, 0.0, z)) for x, z in outer]
    fi = [bm.verts.new((x, -PD, z)) for x, z in inner]
    di = [bm.verts.new((x, -PD + SD, z)) for x, z in inner]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((fo[i], fo[j], fi[j], fi[i]))  # the face
        bm.faces.new((bo[i], bo[j], fo[j], fo[i]))  # the outer edge, back to the wall
        bm.faces.new((fi[i], fi[j], di[j], di[i])).material_index = 1  # the slot's walls
    bm.faces.new(list(reversed(di))).material_index = 1  # the slot's floor
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('plate')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('plate', me)
    scene.collection.objects.link(o)
    o.data.materials.append(ivory)
    o.data.materials.append(recess)
    return o


plate = plate_mesh()
bevel(plate, PB, 5)
apply_all(plate)
smooth(plate)

# ---- the screws: low domes ----
screws = []
for z in (-0.096, 0.096):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=0.0075)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > 0.0001], context='VERTS')
    bmesh.ops.scale(bm, vec=(1, 0.38, 1), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, -PD + 0.0005, z), verts=bm.verts)
    screws.append(mesh_object('screw', bm, steel))
screws = join(screws, 'screws')
smooth(screws, 60)

# ---- the toggle: a barrel across the slot and a tapered lever, origin on the pivot ----
barrel = cyl_y('barrel', 0.0085, -0.011, 0.011, ivory, segs=24)
barrel.rotation_euler = (0, 0, math.pi / 2)
bpy.ops.object.select_all(action='DESELECT')
barrel.select_set(True)
bpy.context.view_layer.objects.active = barrel
bpy.ops.object.transform_apply(rotation=True)
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
for v in bm.verts:
    tip = v.co.y < 0
    v.co.x *= 0.014 if tip else 0.016
    v.co.z *= 0.012 if tip else 0.014
    v.co.y = -0.044 if tip else 0.0
lever = mesh_object('lever', bm, ivory)
bevel(lever, 0.0032, 4, 30)
apply_all(lever)
toggle = join([barrel, lever], 'toggle')
smooth(toggle)
for v in toggle.data.vertices:
    v.co.x += PIVOT[0]
    v.co.y += PIVOT[1]
    v.co.z += PIVOT[2]
scene.cursor.location = PIVOT
bpy.ops.object.select_all(action='DESELECT')
toggle.select_set(True)
bpy.context.view_layer.objects.active = toggle
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

# ---- the lamp: backplate, collar, globe, cage ----
L = LAMP_UP
back = cyl_y('backplate', 0.062, 0.0, -0.014, bronze, segs=32)
back.location.z = L
bevel(back, 0.004, 2)
apply_all(back)
collar = cyl_y('collar', 0.042, -0.012, -0.046, bronze, segs=32)
collar.location.z = L
bevel(collar, 0.003, 2)
apply_all(collar)
GC, GR = -0.082, 0.046  # globe centre (y) and radius
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=GR)
bmesh.ops.translate(bm, vec=(0, GC, L), verts=bm.verts)
globe = mesh_object('globe', bm, globe_mat)
smooth(globe, 80)
CR, WIRE = GR + 0.009, 0.0042  # cage radius, wire radius


def on_cage(theta, phi):
    r = CR * math.sin(theta)
    return (r * math.cos(phi), GC - CR * math.cos(theta), L + r * math.sin(phi))


cage = []
# Three bars over the front, top to bottom, and a ring round the middle: from the front it reads as
# a guarded lamp, not a wheel (radial spokes did).
for c in (-0.024, 0.0, 0.024):
    r = math.sqrt(CR * CR - c * c)
    pts = []
    for k in range(15):
        a = math.radians(-118 + 236 * k / 14)  # from behind the top, over the front, to behind the bottom
        pts.append((c, GC - r * math.cos(a), L + r * math.sin(a)))
    cage.append(tube('bar', pts, WIRE, bronze))
pts = [on_cage(math.radians(90), 2 * math.pi * k / 32) for k in range(32)]
pts.append(pts[0])
cage.append(tube('ring', pts, WIRE, bronze))
lamp = join([back, collar] + cage, 'lamp')
smooth(lamp, 50)

parts = [plate, screws, toggle, lamp, globe]
for layer in list(globe.data.uv_layers):
    globe.data.uv_layers.remove(layer)

# ---- one atlas for everything but the globe ----
baked = [plate, screws, toggle, lamp]
bpy.ops.object.select_all(action='DESELECT')
for o in baked:
    # Only the atlas: curves converted to mesh bring a UV map of their own.
    for layer in list(o.data.uv_layers):
        o.data.uv_layers.remove(layer)
    o.data.uv_layers.active = o.data.uv_layers.new(name='atlas')
    o.select_set(True)
bpy.context.view_layer.objects.active = lamp
plate.select_set(False)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(55), island_margin=0.004, area_weight=0.0, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
# The plate's face is one island (a smart projection split it along the boolean's triangulation,
# and the seam baked into a line): a box projection keeps every face that looks the same way together.
bpy.ops.object.select_all(action='DESELECT')
plate.select_set(True)
bpy.context.view_layer.objects.active = plate
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.cube_project(cube_size=1.0, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
for o in baked:
    o.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=0.006, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = int(A.get('samples', 256))
scene.render.bake.margin = 6
scene.world = scene.world or bpy.data.worlds.new('world')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
# The wall behind, so occlusion and the globe's light see it.
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.6)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.pi / 2, 3, 'X'))
bmesh.ops.translate(bm, vec=(0, 0.0005, 0.2), verts=bm.verts)
wall = mesh_object('wall', bm, material('wallpaint', hexcolor('#5a2a24'), rough=0.9))


def target(name):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=True)
    for o in baked:
        for m in o.data.materials:
            nodes = m.node_tree.nodes
            n = nodes.get('bake') or nodes.new('ShaderNodeTexImage')
            n.name = 'bake'
            n.image = img
            nodes.active = n
    return img


def run(kind, **kw):
    bpy.ops.object.select_all(action='DESELECT')
    for o in baked:
        o.select_set(True)
    bpy.context.view_layer.objects.active = plate
    bpy.ops.object.bake(type=kind, uv_layer='atlas', **kw)


def pixels(img):
    a = np.empty(SIZE * SIZE * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(SIZE, SIZE, 4)


def save(name, rgb):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    out = np.ones((SIZE, SIZE, 4), dtype=np.float32)
    # Linear to sRGB.
    c = np.clip(rgb, 0, 1)
    out[..., :3] = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    img.pixels.foreach_set(out.ravel())
    img.filepath_raw = os.path.join(CACHE, f'{name}.png')
    img.file_format = 'PNG'
    img.save()
    print('wrote', img.filepath_raw)


# Albedo.
img = target('albedo')
run('DIFFUSE', pass_filter={'COLOR'})
albedo = pixels(img)[..., :3]
# Occlusion within a few centimetres: the slot, under the toggle, round the screws, where the cage meets the collar.
img = target('ao')
scene.world.light_settings.distance = 0.03
run('AO')
ao = pixels(img)[..., :3]
save('switch-shade', albedo * (0.25 + 0.75 * ao))
# The globe's light on the lamp's own metal (the plate is lit live).
img = target('glow')
run('DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'})
glow = pixels(img)[..., :3]
save('switch-glow', glow / max(1e-6, float(np.percentile(glow, 99.5))))
print('glow scale', float(np.percentile(glow, 99.5)))

# ---- export ----
bpy.data.objects.remove(wall)
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
glb = os.path.join(OUT, 'switch.glb')
bpy.ops.export_scene.gltf(
    filepath=glb, export_format='GLB', use_selection=True, export_apply=True,
    export_texcoords=True, export_normals=True, export_materials='NONE', export_yup=True,
)
print('glb', glb, os.path.getsize(glb))
