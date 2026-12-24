"""Shared helpers for the art scripts. Run inside Blender 5.3:

    Blender -b --factory-startup -P art/blender/club.py -- --out still.png

Everything is built from code: no .blend files are checked in. Textures are
CC0 from Poly Haven (see art/SOURCES.md), cached in art/cache/ (not in git).
"""
import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Euler, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
TEX = os.path.join(ART, 'cache', 'tex')


def args():
    """Arguments after `--`, as a dict of --key value."""
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = {}
    for i, a in enumerate(argv):
        if a.startswith('--'):
            out[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else '1'
    return out


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    return scene


def hexcolor(h, alpha=1.0):
    """sRGB hex to linear RGBA."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, alpha)


# ---------------------------------------------------------------- materials

def material(name, color=(0.02, 0.02, 0.02, 1), rough=0.6, metal=0.0, emit=None, strength=0.0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = color
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Specular IOR Level'].default_value = spec
    if emit is not None:
        p.inputs['Emission Color'].default_value = emit
        p.inputs['Emission Strength'].default_value = strength
    return m


def textured(name, texture, scale=1.0, tint=(1, 1, 1, 1), darken=1.0, rough_range=(0.0, 1.0), normal=1.0, emit_image=None, grime=0.0):
    """PBR material from a Poly Haven set: <texture>_diff/_nor/_rough.jpg, box-mapped in object space."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    n = nt.nodes
    p = n['Principled BSDF']
    coord = n.new('ShaderNodeTexCoord')
    mapping = n.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (scale, scale, scale)
    nt.links.new(coord.outputs['Object'], mapping.inputs['Vector'])

    def image(kind, data):
        path = os.path.join(TEX, f'{texture}_{kind}.jpg')
        node = n.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(path, check_existing=True)
        node.image.colorspace_settings.name = 'sRGB' if not data else 'Non-Color'
        node.projection = 'BOX'
        node.projection_blend = 0.25
        nt.links.new(mapping.outputs['Vector'], node.inputs['Vector'])
        return node

    diff = image('diff', False)
    mix = n.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    nt.links.new(diff.outputs['Color'], mix.inputs['A'])
    mix.inputs['B'].default_value = tuple(t * darken for t in tint[:3]) + (1,)
    color_out = mix.outputs['Result']
    if grime:
        # Grime: darker in corners and creases, and toward the floor.
        ao = n.new('ShaderNodeAmbientOcclusion')
        ao.inputs['Distance'].default_value = 0.6
        geo = n.new('ShaderNodeNewGeometry')
        sep = n.new('ShaderNodeSeparateXYZ')
        nt.links.new(geo.outputs['Position'], sep.inputs['Vector'])
        low = n.new('ShaderNodeMapRange')
        low.inputs['From Min'].default_value = 0.0
        low.inputs['From Max'].default_value = 1.4
        low.inputs['To Min'].default_value = 1 - grime
        low.inputs['To Max'].default_value = 1.0
        nt.links.new(sep.outputs['Z'], low.inputs['Value'])
        noise = n.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 1.6
        noise.inputs['Detail'].default_value = 6
        stain = n.new('ShaderNodeMapRange')
        stain.inputs['From Min'].default_value = 0.45
        stain.inputs['From Max'].default_value = 0.7
        stain.inputs['To Min'].default_value = 1.0
        stain.inputs['To Max'].default_value = 1 - grime * 0.8
        nt.links.new(noise.outputs['Fac'], stain.inputs['Value'])
        m1 = n.new('ShaderNodeMath'); m1.operation = 'MULTIPLY'
        nt.links.new(low.outputs['Result'], m1.inputs[0])
        nt.links.new(stain.outputs['Result'], m1.inputs[1])
        m2 = n.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'
        nt.links.new(m1.outputs[0], m2.inputs[0])
        nt.links.new(ao.outputs['AO'], m2.inputs[1])
        dirty = n.new('ShaderNodeMix'); dirty.data_type = 'RGBA'; dirty.blend_type = 'MULTIPLY'
        dirty.inputs['Factor'].default_value = 1.0
        nt.links.new(color_out, dirty.inputs['A'])
        nt.links.new(m2.outputs[0], dirty.inputs['B'])
        color_out = dirty.outputs['Result']
    nt.links.new(color_out, p.inputs['Base Color'])
    rough = image('rough', True)
    ramp = n.new('ShaderNodeMapRange')
    ramp.inputs['To Min'].default_value = rough_range[0]
    ramp.inputs['To Max'].default_value = rough_range[1]
    nt.links.new(rough.outputs['Color'], ramp.inputs['Value'])
    nt.links.new(ramp.outputs['Result'], p.inputs['Roughness'])
    nor = image('nor', True)
    nmap = n.new('ShaderNodeNormalMap')
    nmap.inputs['Strength'].default_value = normal
    nt.links.new(nor.outputs['Color'], nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'], p.inputs['Normal'])
    return m


def image_emission(name, path, strength=4.0, dots=None):
    """An emissive picture (the LED wall). `dots` adds round LED pixels: (columns, rows)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    n = nt.nodes
    for node in list(n):
        if node.type != 'OUTPUT_MATERIAL':
            n.remove(node)
    out = n['Material Output']
    tex = n.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(path, check_existing=True)
    tex.interpolation = 'Closest' if dots else 'Linear'
    em = n.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength
    color = tex.outputs['Color']
    if dots:
        # A round LED per cell: the picture shows only inside each dot.
        uv = n.new('ShaderNodeTexCoord')
        sep = n.new('ShaderNodeSeparateXYZ')
        nt.links.new(uv.outputs['UV'], sep.inputs['Vector'])
        comb = n.new('ShaderNodeCombineXYZ')
        for axis, count in (('X', dots[0]), ('Y', dots[1])):
            mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = count
            nt.links.new(sep.outputs[axis], mul.inputs[0])
            fr = n.new('ShaderNodeMath'); fr.operation = 'FRACT'
            nt.links.new(mul.outputs[0], fr.inputs[0])
            sub = n.new('ShaderNodeMath'); sub.operation = 'SUBTRACT'; sub.inputs[1].default_value = 0.5
            nt.links.new(fr.outputs[0], sub.inputs[0])
            nt.links.new(sub.outputs[0], comb.inputs[axis])
        length = n.new('ShaderNodeVectorMath'); length.operation = 'LENGTH'
        nt.links.new(comb.outputs[0], length.inputs[0])
        mask = n.new('ShaderNodeMapRange')
        mask.inputs['From Min'].default_value = 0.42
        mask.inputs['From Max'].default_value = 0.30
        nt.links.new(length.outputs['Value'], mask.inputs['Value'])
        mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1.0
        nt.links.new(tex.outputs['Color'], mul.inputs['A'])
        nt.links.new(mask.outputs['Result'], mul.inputs['B'])
        color = mul.outputs['Result']
    nt.links.new(color, em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


def volume(name, density=0.02, color=(1, 1, 1, 1), noise_scale=0.25, noise_amount=0.6, anisotropy=0.3):
    """Haze: a principled volume whose density drifts with noise."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    n = nt.nodes
    n.remove(n['Principled BSDF'])
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = color
    vol.inputs['Anisotropy'].default_value = anisotropy
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = noise_scale
    noise.inputs['Detail'].default_value = 3
    rng = n.new('ShaderNodeMapRange')
    rng.inputs['From Min'].default_value = 0.35
    rng.inputs['From Max'].default_value = 0.75
    rng.inputs['To Min'].default_value = density * (1 - noise_amount)
    rng.inputs['To Max'].default_value = density * (1 + noise_amount)
    nt.links.new(noise.outputs['Fac'], rng.inputs['Value'])
    nt.links.new(rng.outputs['Result'], vol.inputs['Density'])
    nt.links.new(vol.outputs['Volume'], n['Material Output'].inputs['Volume'])
    return m


# ---------------------------------------------------------------- objects

def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def box(name, size, loc, mat=None, rot=(0, 0, 0), bevel=0.0):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = link(bpy.data.objects.new(name, mesh))
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    return obj


def cylinder(name, radius, depth, loc, mat=None, rot=(0, 0, 0), verts=24, cap=True):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=verts, radius1=radius, radius2=radius, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    obj = link(bpy.data.objects.new(name, mesh))
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    return obj


def plane(name, w, h, loc, mat=None, rot=(0, 0, 0), cuts=0):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=cuts + 1, y_segments=cuts + 1, size=0.5)
    bmesh.ops.scale(bm, vec=Vector((w, h, 1)), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    mesh.uv_layers.new(name='UV')
    # Grid UVs from positions: 0..1 over the plane.
    for loop in mesh.loops:
        co = mesh.vertices[loop.vertex_index].co
        mesh.uv_layers[0].data[loop.index].uv = (co.x / w + 0.5, co.y / h + 0.5)
    obj = link(bpy.data.objects.new(name, mesh))
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    return obj


def join(objects, name):
    """Joins objects into one (applies modifiers first)."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    for o in objects:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name
    return objects[0]


def curve_cable(name, points, radius, mat, sag=0.0):
    """A hanging cable through points, sagging in the middle of each span."""
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 2
    spline = data.splines.new('BEZIER')
    pts = []
    for a, b in zip(points[:-1], points[1:]):
        a, b = Vector(a), Vector(b)
        pts.append(a)
        mid = (a + b) / 2
        mid.z -= sag * (a - b).length
        pts.append(mid)
    pts.append(Vector(points[-1]))
    spline.bezier_points.add(len(pts) - 1)
    for bp, co in zip(spline.bezier_points, pts):
        bp.co = co
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    obj = link(bpy.data.objects.new(name, data))
    obj.data.materials.append(mat)
    return obj


def spot(name, loc, target, color, energy, size_deg, blend=0.3, radius=0.05, shadow=True):
    data = bpy.data.lights.new(name, 'SPOT')
    data.color = color[:3]
    data.energy = energy
    data.spot_size = math.radians(size_deg)
    data.spot_blend = blend
    data.shadow_soft_size = radius
    data.use_shadow = shadow
    obj = link(bpy.data.objects.new(name, data))
    obj.location = loc
    aim(obj, target)
    return obj


def area(name, loc, target, color, energy, size, size_y=None, shape='RECTANGLE'):
    data = bpy.data.lights.new(name, 'AREA')
    data.color = color[:3]
    data.energy = energy
    data.shape = shape
    data.size = size
    if size_y is not None:
        data.size_y = size_y
    obj = link(bpy.data.objects.new(name, data))
    obj.location = loc
    aim(obj, target)
    return obj


def point(name, loc, color, energy, radius=0.05):
    data = bpy.data.lights.new(name, 'POINT')
    data.color = color[:3]
    data.energy = energy
    data.shadow_soft_size = radius
    obj = link(bpy.data.objects.new(name, data))
    obj.location = loc
    return obj


def aim(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def camera(loc, target, lens=28, shift_x=0.0, shift_y=0.0):
    data = bpy.data.cameras.new('camera')
    data.lens = lens
    data.shift_x = shift_x
    data.shift_y = shift_y
    data.clip_end = 300
    obj = link(bpy.data.objects.new('camera', data))
    obj.location = loc
    aim(obj, target)
    bpy.context.scene.camera = obj
    return obj


# ---------------------------------------------------------------- people

# Joint chain for a standing person, metres, z up, facing -y.
# Each pose is built by forward kinematics from a few angles, then skinned.

def person(name, pose, mat, height=1.75, seed=0, head_style=None):
    """A believable human silhouette: a skin-modifier body on a posed skeleton, smoothed.

    pose keys (radians unless noted): lean (forward), side (lean sideways), twist,
    bounce (m, knees bend), arms: list of two dicts {raise, forward, elbow, out}, head (nod), hip (sway, m).
    """
    rnd = random.Random(seed)
    s = height / 1.75
    # Build and clothes: slim to broad, some in hoodies, some with caps or hair up.
    girth = rnd.uniform(0.88, 1.25)
    hoodie = rnd.random() < 0.35
    bounce = pose.get('bounce', 0.0)
    hip_sway = pose.get('hip', 0.0)
    pelvis = Vector((hip_sway, 0, (0.98 - bounce) * s))
    lean = pose.get('lean', 0.0)
    side = pose.get('side', 0.0)
    twist = pose.get('twist', 0.0)
    rot = Euler((lean, side, twist), 'XYZ').to_matrix()
    up = rot @ Vector((0, 0, 1))
    waist = pelvis + up * 0.2 * s
    chest = pelvis + up * 0.46 * s
    neck = pelvis + up * 0.62 * s
    nod = pose.get('head', 0.0)
    head_dir = (rot @ Euler((nod, 0, 0)).to_matrix()) @ Vector((0, 0, 1))
    head = neck + head_dir * 0.13 * s
    right = rot @ Vector((1, 0, 0))
    fwd = rot @ Vector((0, -1, 0))
    verts, edges, radii = [], [], []

    flat = []

    def add(co, r, parent=None, depth=0.85):
        verts.append(co.copy())
        radii.append(r * s)
        flat.append(depth)
        i = len(verts) - 1
        if parent is not None:
            edges.append((parent, i))
        return i

    # The torso is wider than it is deep.
    ip = add(pelvis, 0.16 * girth, depth=0.62)
    iw = add(waist, 0.14 * girth * (1.12 if hoodie else 1), ip, depth=0.6)
    ic = add(chest, 0.17 * girth * (1.12 if hoodie else 1), iw, depth=0.58)
    ineck = add(neck, 0.06, ic)
    phone_at = None
    # Shoulders and arms.
    for k, side_sign in enumerate((1, -1)):
        arm = pose['arms'][k]
        sh = chest + up * 0.08 * s + right * side_sign * 0.2 * s * girth
        ish = add(sh, 0.065 * girth, ic)
        # Upper arm direction: down, raised outward and forward.
        a_raise = arm.get('raise', 0.2)
        a_fwd = arm.get('forward', 0.0)
        a_out = arm.get('out', 0.15)
        down = -up
        d = (down * math.cos(a_raise) + up * 0.0 + right * side_sign * math.sin(a_raise) * math.cos(a_fwd) + fwd * math.sin(a_fwd)).normalized()
        d = (d + right * side_sign * a_out * 0.3).normalized()
        elbow = sh + d * 0.29 * s
        iel = add(elbow, 0.052 * girth * (1.15 if hoodie else 1), ish)
        # Forearm bends toward up/forward by the elbow angle.
        bend = arm.get('elbow', 0.3)
        axis = d.cross(fwd if abs(d.dot(fwd)) < 0.9 else right).normalized()
        f = Matrix.Rotation(-bend * side_sign, 3, axis) @ d
        if arm.get('fist_up'):
            f = (f + up * 1.5).normalized()
        wrist = elbow + f * 0.26 * s
        iwr = add(wrist, 0.036, iel)
        add(wrist + f * 0.09 * s, 0.042, iwr, depth=0.55)
        if arm.get('phone'):
            phone_at = (wrist + f * 0.14 * s, f)
    # Hips and legs: knees bend with the bounce.
    knee_bend = bounce * 3.2 + pose.get('knee', 0.0)
    for k, side_sign in enumerate((1, -1)):
        hip = pelvis + Vector((side_sign * 0.1 * s, 0, -0.04 * s))
        ih = add(hip, 0.105 * girth, ip)
        stance = pose.get('stance', 0.12) * side_sign
        foot_x = hip.x + stance * s
        ankle = Vector((foot_x, (rnd.random() - 0.5) * 0.15 * s - (0.05 if k == pose.get('step', -1) else 0), 0.08 * s))
        knee = (hip + ankle) / 2 + Vector((0, -0.08 - knee_bend * 0.12, 0)) * s
        ik = add(knee, 0.066 * girth, ih)
        ia = add(ankle, 0.045, ik)
        add(ankle + Vector((0, -0.16 * s, -0.04 * s)), 0.04, ia)

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], edges, [])
    obj = link(bpy.data.objects.new(name, mesh))
    skin = obj.modifiers.new('skin', 'SKIN')
    for sv, r, d in zip(obj.data.skin_vertices[0].data, radii, flat):
        sv.radius = (r, r * d)
    obj.data.skin_vertices[0].data[0].use_root = True
    sub = obj.modifiers.new('smooth', 'SUBSURF')
    sub.levels = 2
    sub.render_levels = 2
    # The head: an egg, a little taller than wide, with some hair volume.
    hair = rnd.random()
    hmesh = bpy.data.meshes.new(name + '_head')
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=12, radius=0.105 * s)
    bmesh.ops.scale(bm, vec=Vector((0.9, 1.0, 1.15 + 0.1 * hair)), verts=bm.verts)
    if head_style is not None:
        head_shape(bm, head_style, s)
    elif hair < 0.25:
        # A cap with a brim.
        extra = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.11 * s, radius2=0.1 * s, depth=0.06 * s)
        bmesh.ops.translate(bm, vec=Vector((0, 0, 0.07 * s)), verts=extra['verts'])
        brim = bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.08 * s, radius2=0.08 * s, depth=0.01 * s)
        bmesh.ops.translate(bm, vec=Vector((0, -0.1 * s, 0.05 * s)), verts=brim['verts'])
    elif hair > 0.6:
        # A bun or ponytail.
        bmesh.ops.translate(bm, vec=Vector((0, 0, 0)), verts=bm.verts)
        extra = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=0.055 * s)
        bmesh.ops.translate(bm, vec=Vector((0, 0.08 * s, 0.06 * s)), verts=extra['verts'])
    bm.to_mesh(hmesh)
    bm.free()
    hobj = link(bpy.data.objects.new(name + '_head', hmesh))
    hobj.location = head
    hobj.rotation_euler = (lean + nod, side, twist)
    for o in (obj, hobj):
        o.data.materials.append(mat)
    for poly in hobj.data.polygons:
        poly.use_smooth = True
    joined = join([obj, hobj], name)
    if phone_at:
        # A phone filming the stage: its lit screen faces the person, and so the camera behind.
        at, direction = phone_at
        ph = box(name + '_phone', (0.075, 0.01, 0.15), at, phone_material())
        ph.rotation_euler = (math.radians(rnd.uniform(-15, 10)), 0, rnd.uniform(-0.2, 0.2))
        ph.parent = joined
    return joined


def _blob(bm, radius, at, scale=(1, 1, 1), segments=(12, 8)):
    extra = bmesh.ops.create_uvsphere(bm, u_segments=segments[0], v_segments=segments[1], radius=radius)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=extra['verts'])
    bmesh.ops.translate(bm, vec=Vector(at), verts=extra['verts'])
    return extra


def head_shape(bm, style, s):
    """Hair and hats that change the outline of a head seen from behind, against the light.
    Head space: z up, -y toward the stage (the person faces it), the camera behind at +y."""
    if style == 'cap':
        crown = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.118 * s, radius2=0.1 * s, depth=0.07 * s)
        bmesh.ops.translate(bm, vec=Vector((0, 0, 0.075 * s)), verts=crown['verts'])
        brim = bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.085 * s, radius2=0.085 * s, depth=0.012 * s)
        bmesh.ops.scale(bm, vec=Vector((1, 1.3, 1)), verts=brim['verts'])
        bmesh.ops.translate(bm, vec=Vector((0, -0.12 * s, 0.05 * s)), verts=brim['verts'])
    elif style == 'beanie':
        _blob(bm, 0.11 * s, (0, 0.005 * s, 0.07 * s), (1, 1, 1.25))
        _blob(bm, 0.03 * s, (0, 0.01 * s, 0.215 * s))   # the pompom
    elif style == 'bun':
        _blob(bm, 0.058 * s, (0, 0.03 * s, 0.14 * s))
    elif style == 'ponytail':
        # Swung to one side, so it shows past the head's outline.
        _blob(bm, 0.045 * s, (0.06 * s, 0.1 * s, 0.03 * s), (0.8, 0.9, 1.6))
        _blob(bm, 0.035 * s, (0.11 * s, 0.11 * s, -0.08 * s), (0.7, 0.8, 1.8))
    elif style == 'afro':
        for k in range(9):
            a = k / 9 * math.tau
            _blob(bm, 0.075 * s, (math.cos(a) * 0.07 * s, math.sin(a) * 0.05 * s + 0.01 * s, 0.06 * s + (k % 3) * 0.015 * s))
        _blob(bm, 0.1 * s, (0, 0.01 * s, 0.1 * s))
    elif style == 'long':
        _blob(bm, 0.115 * s, (0, 0.03 * s, -0.04 * s), (1.05, 0.75, 1.5))
    elif style == 'hood':
        _blob(bm, 0.135 * s, (0, 0.025 * s, 0.0), (1.05, 1.1, 1.2))
        _blob(bm, 0.1 * s, (0, 0.05 * s, -0.12 * s), (1.5, 0.9, 0.7))
    # 'short': the plain head.


_phone = None


def phone_material():
    global _phone
    if _phone is None:
        _phone = material('phone', (0.01, 0.01, 0.01, 1), emit=(0.85, 0.9, 1.0, 1), strength=6)
    return _phone


def dance_pose(rnd, energy=1.0):
    """A random dance pose: arms up, fists pumping, swaying, some just nodding."""
    kind = rnd.random()
    def arm(up):
        if up:
            return {'raise': rnd.uniform(2.3, 3.0), 'forward': rnd.uniform(-0.2, 0.4), 'elbow': rnd.uniform(0.1, 0.9), 'out': rnd.uniform(0, 0.3)}
        return {'raise': rnd.uniform(0.15, 0.6), 'forward': rnd.uniform(0.2, 0.9), 'elbow': rnd.uniform(0.8, 1.7), 'out': 0.1}
    if kind < 0.08:
        # Filming: one arm up holding a phone.
        a = arm(True)
        a.update({'raise': rnd.uniform(2.0, 2.4), 'forward': rnd.uniform(0.6, 1.0), 'elbow': rnd.uniform(0.3, 0.7), 'phone': True})
        arms = [a, arm(False)] if rnd.random() < 0.5 else [arm(False), a]
    elif kind < 0.3 * energy:
        arms = [arm(True), arm(True)]
    elif kind < 0.65:
        up = rnd.random() < 0.5
        arms = [arm(up), arm(not up and rnd.random() < 0.3)]
    else:
        arms = [arm(False), arm(False)]
    return {
        'lean': rnd.uniform(-0.15, 0.25), 'side': rnd.uniform(-0.12, 0.12), 'twist': rnd.uniform(-0.6, 0.6),
        'bounce': rnd.uniform(0.0, 0.09) * energy, 'hip': rnd.uniform(-0.05, 0.05), 'head': rnd.uniform(-0.1, 0.35),
        'arms': arms, 'stance': rnd.uniform(0.08, 0.2), 'step': rnd.choice([-1, 0, 1]),
    }


# ---------------------------------------------------------------- render

def setup_render(scene, width, height, samples=64, exposure=0.0, look='AgX - Punchy', bloom=0.6, threshold=1.0):
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    e = scene.eevee
    e.taa_render_samples = samples
    e.use_raytracing = True
    e.ray_tracing_options.resolution_scale = '1'
    e.use_shadows = True
    e.volumetric_tile_size = '4'
    e.volumetric_samples = 96
    e.volumetric_end = 80
    e.use_volumetric_shadows = True
    e.use_fast_gi = True
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = look
    except TypeError:
        pass
    scene.view_settings.exposure = exposure
    world = bpy.data.worlds.new('world')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
    scene.world = world
    if bloom > 0:
        tree = bpy.data.node_groups.new('post', 'CompositorNodeTree')
        tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        rl = tree.nodes.new('CompositorNodeRLayers')
        glare = tree.nodes.new('CompositorNodeGlare')
        glare.inputs['Type'].default_value = 'Bloom'
        glare.inputs['Quality'].default_value = 'High'
        glare.inputs['Threshold'].default_value = threshold
        glare.inputs['Strength'].default_value = bloom
        glare.inputs['Size'].default_value = 0.6
        out = tree.nodes.new('NodeGroupOutput')
        tree.links.new(rl.outputs['Image'], glare.inputs['Image'])
        tree.links.new(glare.outputs['Image'], out.inputs['Image'])
        scene.compositing_node_group = tree
        scene.render.use_compositing = True


def render(path):
    scene = bpy.context.scene
    scene.render.filepath = path
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
