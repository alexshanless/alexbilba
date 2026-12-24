"""The hallway for the web: its geometry from hallway.py, with surface atlases baked in Cycles.

    Blender -b --factory-startup -P art/blender/bake_hall.py -- [--size 2048]

No light is baked: the page lights the hallway live with the flashlight (with
shadows) and the glow from the party door. Writes public/3d/hall.glb (hall:
everything fixed; leaf: the party door, origin on its hinge) and, in art/cache,
hall-albedo.png (RGB albedo with grime and occlusion, A roughness),
hall-normal.png (tangent space) and hall-emit.png. src/world/hall/baked.json
gets the doors' corners and the hinge.

Placement: the corridor's end wall is the club's back wall (Blender y = 0),
the corridor runs toward +y. three.js (X, Y, Z) is Blender (-x, z, y), as in bake_club.py.
"""
import json
import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SRC = open(os.path.join(HERE, 'hallway.py')).read().split('# ---- dust in the air')[0]
exec(compile(SRC, 'hallway.py', 'exec'))  # noqa: S102 - our own script: builds the corridor, doors and posters

SIZE = int(A.get('size', 2048))  # noqa: F405
OUT_DIR = os.path.join(ROOT, 'public', '3d')  # noqa: F405
os.makedirs(OUT_DIR, exist_ok=True)
SHIFT = -END  # noqa: F405  (moves the end wall to y = 0)


def three(v):
    return [round(-v[0], 4), round(v[2], 4), round(v[1], 4)]


# ---- the end wall again, with both doors' openings cut out ----
for o in list(bpy.data.objects):
    if o.name.split('.')[0] in ('end', 'end_dado', 'end_rail'):
        bpy.data.objects.remove(o)
holes = sorted([(x - DW / 2, x + DW / 2) for x in (PARTY_X, SIMPLE_X)])  # noqa: F405
edges = [-CW / 2] + [v for h in holes for v in h] + [CW / 2]  # noqa: F405
pieces = [(f'end_{i}', edges[2 * i], edges[2 * i + 1], 0, CH) for i in range(len(holes) + 1)]  # noqa: F405
pieces += [(f'end_top{i}', x0, x1, DH, CH) for i, (x0, x1) in enumerate(holes)]  # noqa: F405
for name, x0, x1, z0, z1 in pieces:
    plane(name, x1 - x0, z1 - z0, ((x0 + x1) / 2, END, (z0 + z1) / 2), wall, rot=(math.pi / 2, 0, math.pi))  # noqa: F405
    if z0 == 0:
        box('end_dado', (x1 - x0, 0.02, 1.05), ((x0 + x1) / 2, END + 0.011, 0.525), dado)  # noqa: F405
        box('end_rail', (x1 - x0, 0.05, 0.06), ((x0 + x1) / 2, END + 0.03, 1.08), frame_mat, bevel=0.01)  # noqa: F405
# Behind the camera: a wall, so the corridor is closed when the light swings round.
plane('back', CW, CH, (0, 2.0, CH / 2), wall, rot=(math.pi / 2, 0, 0))  # noqa: F405

LEAF = {'party', 'port_ring', 'port_glass', 'bar', 'sign', 'pushbar', 'pushbar_mount', 'leak'}
SLEAF = {'simple', 'panel', 'lever_plate', 'note', 'tape'}
statics, leaf, sleaf, lever = [], [], [], []
for o in list(bpy.data.objects):
    if o.type not in ('MESH', 'CURVE', 'FONT'):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
        continue
    base = o.name.split('.')[0]
    on_party = abs(o.location.x - PARTY_X) < 0.6  # noqa: F405
    on_simple = abs(o.location.x - SIMPLE_X) < 0.6 and o.location.y > END - 0.01 and o.location.y < END + 0.2  # noqa: F405
    if base in LEAF or (base == 'text' and on_party):
        leaf.append(o)
    elif base == 'lever':
        lever.append(o)
    elif (base in SLEAF and on_simple) or (base == 'text' and on_simple):
        sleaf.append(o)
    else:
        statics.append(o)
    o.location.y += SHIFT

bpy.ops.object.select_all(action='DESELECT')
for o in statics + leaf + sleaf + lever:
    if o.type in ('CURVE', 'FONT'):
        # Fewer points per curve: the letters stay crisp at this size, the model gets lighter.
        o.data.resolution_u = 3
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.convert(target='MESH')
        o.select_set(False)
hall = join(statics, 'hall')  # noqa: F405
leaf_obj = join(leaf, 'leaf')  # noqa: F405
sleaf_obj = join(sleaf, 'sleaf')  # noqa: F405
lever_obj = join(lever, 'lever')  # noqa: F405


def set_origin(o, at):
    bpy.context.scene.cursor.location = at
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')


# Both doors hinge on their outer edge and swing away from the corridor.
hinge = (PARTY_X - DW / 2, 0.03, 0.0)  # noqa: F405
set_origin(leaf_obj, hinge)
simple_hinge = (SIMPLE_X + DW / 2, 0.03, 0.0)  # noqa: F405
set_origin(sleaf_obj, simple_hinge)
# The lever turns on its spindle, at the plate.
spindle = (SIMPLE_X - DW / 2 + 0.1, 0.09, 1.04)  # noqa: F405
set_origin(lever_obj, spindle)

objs = (hall, leaf_obj, sleaf_obj, lever_obj)
for o in objs:
    # Keep any existing UV for the poster prints and paper: the bake reads materials through it.
    atlas = o.data.uv_layers.new(name='atlas')
    o.data.uv_layers.active = atlas
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = hall
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, area_weight=0.0, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
# What people read up close gets more texels: posters, the note, the sign, the doors. Packing keeps relative sizes.
import bmesh  # noqa: E402
SHARP = {'print': 3.0, 'paper': 3.0, 'ink': 3.0, 'sign': 3.0, 'sign_ink': 3.0, 'tape': 2.0, 'white_paint': 1.5, 'steel': 1.5, 'port': 2.0, 'chrome': 1.5}
for o in objs:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    layer = bm.loops.layers.uv['atlas']
    for face in bm.faces:
        mat = o.material_slots[face.material_index].material.name if o.material_slots else ''
        k = next((v for key, v in SHARP.items() if mat.split('.')[0] == key or mat.startswith(key + '_')), 1.0)
        if k != 1.0:
            for loop in face.loops:
                loop[layer].uv *= k
    bm.to_mesh(o.data)
    bm.free()
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=0.002)
bpy.ops.object.mode_set(mode='OBJECT')
# Poster and paper materials sample their picture through the old 'UV' map: point those nodes at it.
for o in objs:
    for slot in o.material_slots:
        nt = slot.material.node_tree
        for node in list(nt.nodes):
            if node.type == 'TEX_IMAGE' and not node.inputs['Vector'].is_linked and node.projection == 'FLAT':
                uvn = nt.nodes.new('ShaderNodeUVMap')
                uvn.uv_map = 'UV'
                nt.links.new(uvn.outputs['UV'], node.inputs['Vector'])

scene.render.engine = 'CYCLES'  # noqa: F405
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for d in prefs.devices:
    d.use = True
scene.cycles.device = 'GPU'  # noqa: F405
scene.cycles.samples = 64  # noqa: F405
scene.render.bake.margin = 8  # noqa: F405
world = bpy.data.worlds.new('world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
scene.world = world  # noqa: F405

target = bpy.data.images.new('bake', SIZE, SIZE, float_buffer=True)
mats = {slot.material for o in objs for slot in o.material_slots}
for m in mats:
    nt = m.node_tree
    node = nt.nodes.new('ShaderNodeTexImage')
    node.image = target
    for n in nt.nodes:
        n.select = False
    node.select = True
    nt.nodes.active = node


def bake(kind, **kw):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = hall
    bpy.ops.object.bake(type=kind, margin=8, use_clear=True, **kw)
    px = np.empty(SIZE * SIZE * 4, dtype=np.float32)
    target.pixels.foreach_get(px)
    return px.reshape(SIZE, SIZE, 4).copy()


albedo = bake('DIFFUSE', pass_filter={'COLOR'})
rough = bake('ROUGHNESS')
normal = bake('NORMAL', normal_space='TANGENT')
emit = bake('EMIT')


def save(name, rgba, srgb):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=True)
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    data = rgba.copy()
    if srgb:
        c = np.clip(data[..., :3], 0, 1)
        data[..., :3] = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    img.pixels.foreach_set(np.clip(data, 0, 1).ravel())
    path = os.path.join(ART, 'cache', f'{name}.png')  # noqa: F405
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    print('saved', path)


packed = albedo.copy()
packed[..., 3] = rough[..., 0]
save('hall-albedo', packed, True)
normal[..., 3] = 1
save('hall-normal', normal, False)
EMIT_SCALE = 12.0
emit[..., :3] = emit[..., :3] / EMIT_SCALE
emit[..., 3] = 1
save('hall-emit', emit, True)

# A per-corner emission mask (R): 1 on faces whose material glows, 0 elsewhere. Small islands next
# to glowing ones would otherwise pick up their light in the texture's smaller mip levels.
for o in objs:
    mask = o.data.color_attributes.new('emit', 'BYTE_COLOR', 'CORNER')
    for poly in o.data.polygons:
        m = o.material_slots[poly.material_index].material if o.material_slots else None
        p = m.node_tree.nodes.get('Principled BSDF') if m and m.node_tree else None
        glows = bool(p) and p.inputs['Emission Strength'].default_value > 0
        for li in poly.loop_indices:
            mask.data[li].color = (1.0, 1.0, 1.0, 1.0) if glows else (0.0, 0.0, 0.0, 1.0)
    o.data.color_attributes.active_color = mask
    o.data.color_attributes.render_color_index = o.data.color_attributes.find('emit')
for o in objs:
    o.data.materials.clear()
    for uv in list(o.data.uv_layers):
        if uv.name != 'atlas':
            o.data.uv_layers.remove(uv)
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
glb = os.path.join(OUT_DIR, 'hall.glb')
bpy.ops.export_scene.gltf(
    filepath=glb, export_format='GLB', use_selection=True, export_apply=True,
    export_texcoords=True, export_normals=True, export_materials='NONE', export_yup=True,
    export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
)
print('glb', glb, os.path.getsize(glb))


def rect(x, w, z0, z1, y):
    return [three((x + w / 2, y, z0)), three((x - w / 2, y, z1))]


layout = {
    'emitScale': EMIT_SCALE,
    'hinge': three(hinge),
    'simpleHinge': three(simple_hinge),
    'spindle': three(spindle),
    'party': rect(PARTY_X, DW, 0, DH, 0.1),  # noqa: F405
    'simple': rect(SIMPLE_X, DW, 0, DH, 0.1),  # noqa: F405
    'porthole': three((PARTY_X, 0.11, PORT_Z)),  # noqa: F405
    'bulb': three((0, -5 + SHIFT, CH - 0.81)),  # noqa: F405
    'size': {'width': CW, 'length': SHIFT + 2.0, 'height': CH},  # noqa: F405
}
os.makedirs(os.path.join(ROOT, 'src', 'world', 'hall'), exist_ok=True)  # noqa: F405
with open(os.path.join(ROOT, 'src', 'world', 'hall', 'baked.json'), 'w') as f:  # noqa: F405
    json.dump(layout, f, indent=1)
print('layout written')
