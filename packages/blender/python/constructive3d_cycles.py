"""Build and render a Constructive3D render scene (from @constructive-3d/blender) with Blender Cycles.

blender --background --factory-startup --python constructive3d_cycles.py -- scene.json out.png '{"width":1280,...}'

Constructive3D is Y-up (+X east, +Y up, -Z north); Blender is Z-up, so (x, y, z) -> (x, -z, y).
Light units follow SPEC.md Lighting; three.js and Cycles both reflect albedo * E / pi:
  directional: Sun strength = E (W/m^2)
  point, spot: power = 4 pi I (W), I radiant intensity
  area:        power = pi L w h (W), L radiance
Approximate fill (ambient, hemisphere, default sky) is not world light: each material adds
albedo * fill(n) / pi as emission, times 1 - strength * (1 - AO(radius)) when AO is on,
while physical sky lighting uses the same AO multiplier on base color as a contact tint.
Haze is a Principled Volume box around the scene: density * exp(-height / falloff)
per metre. Beams are camera-only additive shafts; in haze each also casts a narrow
spot that only the volume sees (so the air glows around it), and `light` beams let
that spot light and shadow surfaces too, at `beamPower` W/sr per unit intensity.
"""
import base64
import json
import math
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from urllib.request import urlretrieve

import bpy
import numpy as np
from mathutils import Matrix, Vector


def axis(v):
    return Vector((v[0], -v[2], v[1]))


AXES = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def places(data):
    """Where a mesh drawn at many places stands: a Blender-space matrix for each."""
    m = data.get("instances") or []
    turn = AXES.inverted()
    return [AXES @ Matrix([m[i + r:i + 16:4] for r in range(4)]) @ turn for i in range(0, len(m) - 15, 16)]


def basis(direction, up=(0.0, 1.0, 0.0)):
    """Rotation whose local -Z is `direction` and local +Y leans to `up` (Constructive3D axes)."""
    z = -axis(direction).normalized()
    hint = axis(up)
    if abs(hint.normalized().dot(z)) > 1 - 1e-6:
        hint = Vector((0.0, 0.0, 1.0)) if abs(z.z) < 0.9 else Vector((0.0, 1.0, 0.0))
    x = hint.cross(z).normalized()
    y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_4x4()


def place(obj, position, direction, up=(0.0, 1.0, 0.0)):
    obj.matrix_world = Matrix.Translation(axis(position)) @ basis(direction, up)


def constructive3d_axis(v):
    return [v[0], v[2], -v[1]]


def closed(obj):
    """True when obj's mesh is watertight once coincident vertices are welded: every edge joins two faces."""
    mesh = obj.data
    if not mesh.polygons:
        return False
    key = [tuple(round(c, 5) for c in v.co) for v in mesh.vertices]
    uses = {}
    for poly in mesh.polygons:
        ring = [key[i] for i in poly.vertices]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            edge = (a, b) if a < b else (b, a)
            uses[edge] = uses.get(edge, 0) + 1
    return all(n == 2 for n in uses.values())


def inside(obj, p):
    """True when world point p is behind the closest surface of obj's closed mesh."""
    local = obj.matrix_world.inverted() @ p
    box = [Vector(c) for c in obj.bound_box]
    if any(local[i] < min(c[i] for c in box) or local[i] > max(c[i] for c in box) for i in range(3)):
        return False
    ok, loc, normal, _ = obj.closest_point_on_mesh(local)
    return ok and normal.dot(loc - local) > 0


def exit_distance(obj, p, d, reach):
    inverse = obj.matrix_world.inverted()
    local, direction = inverse @ p, (inverse.to_3x3() @ d).normalized()
    hit, loc, normal, _ = obj.ray_cast(local, direction, distance=reach)
    if not hit or normal.dot(direction) <= 0:
        return None
    return (obj.matrix_world @ loc - p).length


def emerge(data, solids, reach=5.0):
    """Move a beam's origin out of the closed solids enclosing it (fixture heads, rigs)."""
    o, d = axis(data["origin"]), axis(data["direction"]).normalized()
    exits = [exit_distance(obj, o, d, reach) for obj in solids if inside(obj, o)]
    exits = [e for e in exits if e is not None]
    if not exits:
        return data
    t = max(exits) + 1e-3
    if t >= data["length"]:
        return data
    width = data["width"] + 2 * t * math.tan(math.radians(data["spread"]))
    return dict(data, origin=constructive3d_axis(o + d * t), length=data["length"] - t, width=width)


def lens(data, settings):
    """The fixture's exit aperture, glowing in the beam colour."""
    radius = max(data["width"] / 2, settings.get("lensRadius", 0.05))
    bpy.ops.mesh.primitive_circle_add(vertices=24, radius=radius, fill_type="NGON")
    obj = bpy.context.active_object
    obj.name = data["name"] + ".lens"
    mat = bpy.data.materials.new(obj.name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.remove(nodes["Principled BSDF"])
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = (*data["color"], 1.0)
    emission.inputs["Strength"].default_value = data["intensity"] * settings.get("lensGlow", 20.0)
    mat.node_tree.links.new(emission.outputs[0], nodes["Material Output"].inputs["Surface"])
    obj.data.materials.append(mat)
    place(obj, data["origin"], data["direction"])
    ray_visibility(obj, surfaces=False, volume=False)


def mean(c):
    return (c[0] + c[1] + c[2]) / 3


_BUILTIN_SIZE = 64
_BUILTIN_NAMES = ("asphalt", "brick", "concrete", "grass", "stone", "water", "windows", "wood")
_BUILTIN_STRENGTH = {
    "asphalt": 0.6, "brick": 2.5, "concrete": 1.5, "grass": 0.8,
    "stone": 2.0, "water": 0.5, "windows": 3.0, "wood": 0.8,
}
_IMAGE_CACHE = {}
# The images the scene made itself: a texture whose asset is "image:N" is the one at N.
_SCENE_IMAGES = []


def _imul(a, b):
    return (a * b) & 0xFFFFFFFF


def _noise(x, y, seed):
    h = _imul((x * 374761393 + y * 668265263 + seed * 2147483647) & 0xFFFFFFFF, 1274126177)
    h = _imul((h ^ (h >> 13)) & 0xFFFFFFFF, 1103515245)
    return ((h ^ (h >> 16)) & 0xFFFFFFFF) / 4294967295.0


def _mix3(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def _shade3(c, k):
    return (c[0] * k, c[1] * k, c[2] * k)


def _builtin_color(name, x, y):
    if name == "asphalt":
        return _shade3((70, 72, 76), 0.8 + 0.4 * _noise(x, y, 1))
    if name == "brick":
        row = y // 4
        offset = 4 if row % 2 else 0
        if y % 4 == 0 or (x + offset) % 8 == 0:
            return (196, 188, 172)
        brick = _mix3((150, 62, 45), (178, 88, 60), _noise((x + offset) // 8, row, 2))
        return _shade3(brick, 0.9 + 0.2 * _noise(x, y, 3))
    if name == "concrete":
        joint = -0.15 if (x % 32 == 0 or y % 32 == 0) else 0.0
        return _shade3((168, 166, 160), 0.88 + 0.2 * _noise(x, y, 4) + joint)
    if name == "grass":
        return _mix3((58, 112, 44), (96, 150, 60), _noise(x, y, 5))
    if name == "stone":
        if x % 16 == 0 or y % 16 == 0:
            return (90, 88, 84)
        cell = _noise(x // 16, y // 16, 6)
        return _shade3(_mix3((128, 126, 120), (160, 154, 144), cell), 0.9 + 0.15 * _noise(x, y, 7))
    if name == "water":
        t = 0.5 + 0.5 * math.sin((x + 2 * math.sin(y / 5.0)) / 3.0) * _noise(x >> 2, y >> 2, 8)
        return _mix3((28, 74, 120), (52, 112, 160), t)
    if name == "windows":
        px = x % 32
        if px < 5 or px > 26 or y < 14 or y > 54:
            return _shade3((186, 180, 168), 0.92 + 0.1 * _noise(x, y, 10))
        if _noise(x // 32, 0, 9) > 0.6:
            return (236, 210, 140)
        return _mix3((44, 66, 92), (92, 122, 150), (y - 14) / 40.0)
    t = 0.5 + 0.5 * math.sin(x / 2.0 + 3 * _noise(x >> 3, y >> 4, 11))
    return _shade3(_mix3((120, 78, 44), (156, 106, 62), t), 0.9 + 0.1 * _noise(x, y, 12))


def _builtin_height(name, x, y):
    if name == "asphalt":
        return _noise(x, y, 1)
    if name == "brick":
        offset = 4 if (y // 4) % 2 else 0
        return 0.0 if (y % 4 == 0 or (x + offset) % 8 == 0) else 0.85 + 0.15 * _noise(x, y, 3)
    if name == "concrete":
        return 0.2 if (x % 32 == 0 or y % 32 == 0) else 0.8 + 0.2 * _noise(x, y, 4)
    if name == "grass":
        return _noise(x, y, 5)
    if name == "stone":
        return 0.0 if (x % 16 == 0 or y % 16 == 0) else 0.7 + 0.3 * _noise(x // 16, y // 16, 6)
    if name == "water":
        return 0.5 + 0.5 * math.sin((x + 2 * math.sin(y / 5.0)) / 3.0)
    if name == "windows":
        px = x % 32
        return 1.0 if (px < 5 or px > 26 or y < 14 or y > 54) else 0.0
    return 0.5 + 0.5 * math.sin(x / 2.0 + 3 * _noise(x >> 3, y >> 4, 11))


def _builtin_image(name, normal):
    key = ("builtin_n" if normal else "builtin_c", name)
    if key in _IMAGE_CACHE:
        return _IMAGE_CACHE[key]
    if name not in _BUILTIN_NAMES:
        return None
    size = _BUILTIN_SIZE
    pixels = [0.0] * (size * size * 4)
    if normal:
        k = _BUILTIN_STRENGTH[name]
        for y in range(size):
            for x in range(size):
                dx = (_builtin_height(name, (x + 1) % size, y) - _builtin_height(name, (x - 1) % size, y)) * k
                dy = (_builtin_height(name, x, (y + 1) % size) - _builtin_height(name, x, (y - 1) % size)) * k
                length = math.hypot(dx, dy, 1.0)
                idx = (y * size + x) * 4
                pixels[idx] = (-dx / length) * 0.5 + 0.5
                pixels[idx + 1] = (-dy / length) * 0.5 + 0.5
                pixels[idx + 2] = (1.0 / length) * 0.5 + 0.5
                pixels[idx + 3] = 1.0
    else:
        for y in range(size):
            for x in range(size):
                r, g, b = _builtin_color(name, x, y)
                idx = (y * size + x) * 4
                pixels[idx] = max(0.0, min(1.0, r / 255.0))
                pixels[idx + 1] = max(0.0, min(1.0, g / 255.0))
                pixels[idx + 2] = max(0.0, min(1.0, b / 255.0))
                pixels[idx + 3] = 1.0
    img = bpy.data.images.new(f"builtin:{name}{'_normal' if normal else ''}", width=size, height=size, alpha=True)
    # The colour space first: Blender 5 clears the pixels of a made image when it is set after them.
    img.colorspace_settings.name = "Non-Color" if normal else "sRGB"
    img.pixels.foreach_set(pixels)
    img.pack()
    _IMAGE_CACHE[key] = img
    return img


def _scene_image(asset, colorspace):
    """An image a mesh carries: RGBA bytes, row by row from the bottom, as the viewer draws it."""
    key = (colorspace, asset)
    if key in _IMAGE_CACHE:
        return _IMAGE_CACHE[key]
    img = None
    try:
        spec = _SCENE_IMAGES[int(asset[len("image:"):])]
        width, height = spec["width"], spec["height"]
        raw = base64.b64decode(spec["data"])
        if len(raw) == width * height * 4:
            img = bpy.data.images.new(f"{asset}:{colorspace}", width=width, height=height, alpha=True)
            img.alpha_mode = "CHANNEL_PACKED"
            # The colour space first: Blender 5 clears the pixels of a made image when it is set after them.
            img.colorspace_settings.name = colorspace
            img.pixels.foreach_set([byte / 255.0 for byte in raw])
            img.pack()
    except (ValueError, IndexError, KeyError):
        img = None
    if img is None:
        print(f"constructive-3d-blender: scene image not found, skipping: {asset}")
    _IMAGE_CACHE[key] = img
    return img


def load_image(asset, colorspace, kind="color"):
    if asset.startswith("image:"):
        return _scene_image(asset, colorspace)
    if asset.startswith("builtin:"):
        if kind == "data":
            return None
        return _builtin_image(asset[len("builtin:"):], normal=(kind == "normal"))
    key = (colorspace, asset)
    if key in _IMAGE_CACHE:
        return _IMAGE_CACHE[key]
    if not os.path.isfile(asset):
        print(f"constructive-3d-blender: texture not found, skipping: {asset}")
        _IMAGE_CACHE[key] = None
        return None
    img = bpy.data.images.load(asset, check_existing=False)
    img.colorspace_settings.name = colorspace
    _IMAGE_CACHE[key] = img
    return img


def tex_node(nodes, links, spec, colorspace, kind="color"):
    img = load_image(spec["asset"], colorspace, kind)
    if img is None:
        return None
    coords = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    repeat = spec.get("repeat", (1.0, 1.0))
    mapping.inputs["Scale"].default_value = (repeat[0], repeat[1], 1.0)
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.extension = "REPEAT"
    links.new(coords.outputs["UV"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    return tex


def shade_with_ao(nodes, links, ao, source, color=None):
    occlusion = nodes.new("ShaderNodeAmbientOcclusion")
    occlusion.samples = 16
    occlusion.inputs["Distance"].default_value = ao["radius"]
    factor = nodes.new("ShaderNodeMath")
    factor.operation = "MULTIPLY_ADD"
    factor.inputs[1].default_value = ao["strength"]
    factor.inputs[2].default_value = 1.0 - ao["strength"]
    links.new(occlusion.outputs["AO"], factor.inputs[0])
    shade = nodes.new("ShaderNodeMix")
    shade.data_type = "RGBA"
    shade.blend_type = "MULTIPLY"
    shade.inputs["Factor"].default_value = 1.0
    if source is None:
        shade.inputs["A"].default_value = color
    else:
        links.new(source, shade.inputs["A"])
    links.new(factor.outputs[0], shade.inputs["B"])
    return shade.outputs["Result"]


def shader_math(nodes, links, operation, *args, clamp=False):
    node = nodes.new("ShaderNodeMath")
    node.operation = operation
    node.use_clamp = clamp
    for i, arg in enumerate(args):
        if isinstance(arg, (int, float)):
            node.inputs[i].default_value = arg
        else:
            links.new(arg, node.inputs[i])
    return node.outputs[0]


def principled_input(bsdf, *names):
    for name in names:
        socket = bsdf.inputs.get(name)
        if socket is not None:
            return socket
    return None


def apply_wetness(nodes, links, bsdf, authored, world_wet, albedo, color, roughness, coat, coat_roughness):
    wet = authored
    if world_wet > authored:
        geometry = nodes.new("ShaderNodeNewGeometry")
        split = nodes.new("ShaderNodeSeparateXYZ")
        links.new(geometry.outputs["Normal"], split.inputs[0])
        up = shader_math(nodes, links, "MULTIPLY", split.outputs["Z"], 1.0, clamp=True)
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 1.8
        links.new(geometry.outputs["Position"], noise.inputs["Vector"])
        patches = shader_math(nodes, links, "MULTIPLY_ADD", noise.outputs["Fac"], 0.35, 0.65)
        surface = shader_math(nodes, links, "MULTIPLY", up, patches)
        wet = shader_math(nodes, links, "MULTIPLY", world_wet, surface)
        wet = shader_math(nodes, links, "MAXIMUM", authored, wet)

    darkness = shader_math(nodes, links, "MULTIPLY_ADD", wet, -0.55, 1.0)
    tint = nodes.new("ShaderNodeVectorMath")
    tint.operation = "SCALE"
    if albedo is None:
        tint.inputs[0].default_value = color[:3]
    else:
        links.new(albedo, tint.inputs[0])
    links.new(darkness, tint.inputs["Scale"])
    albedo = tint.outputs["Vector"]
    links.new(albedo, bsdf.inputs["Base Color"])
    smooth = shader_math(nodes, links, "MULTIPLY_ADD", wet, -0.72, 1.0)
    rough = shader_math(nodes, links, "MULTIPLY", roughness, smooth)
    links.new(rough, bsdf.inputs["Roughness"])
    coat_socket = principled_input(bsdf, "Coat Weight", "Clearcoat")
    if coat_socket is not None:
        film = shader_math(nodes, links, "MULTIPLY", wet, 0.85)
        links.new(shader_math(nodes, links, "MAXIMUM", coat, film), coat_socket)
    coat_rough_socket = principled_input(bsdf, "Coat Roughness", "Clearcoat Roughness")
    if coat_rough_socket is not None and coat_roughness > 0.08:
        has_film = shader_math(nodes, links, "GREATER_THAN", wet, 0.0)
        links.new(shader_math(nodes, links, "MULTIPLY_ADD", has_film, 0.08 - coat_roughness, coat_roughness),
                  coat_rough_socket)
    return albedo


def material(data, fill, ao, vertex_colors=False, physical_sky=False, world_wet=0.0, instance_colors=False):
    mat = bpy.data.materials.new(data["name"])
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    out = nodes["Material Output"]
    color = (*data["color"], 1.0)
    is_pbr = any(k in data for k in (
        "roughness", "metalness", "transmission", "ior", "roughnessMap", "clearcoat", "clearcoatRoughness",
        "sheen", "sheenRoughness", "anisotropy", "subsurface", "bumpScale", "bumpMap", "wetness"
    ))

    albedo_socket = None
    cutout = None
    if data.get("texture"):
        ctex = tex_node(nodes, links, data["texture"], "sRGB", "color")
        if ctex is not None and data["texture"].get("cutout"):
            # See-through where the image's alpha is under a half, as the viewer cuts it.
            cutout = nodes.new("ShaderNodeMath")
            cutout.operation = "GREATER_THAN"
            cutout.inputs[1].default_value = 0.5
            links.new(ctex.outputs["Alpha"], cutout.inputs[0])
        if ctex is not None:
            tinted = nodes.new("ShaderNodeMix")
            tinted.data_type = "RGBA"
            tinted.blend_type = "MULTIPLY"
            tinted.inputs["Factor"].default_value = 1.0
            links.new(ctex.outputs["Color"], tinted.inputs["A"])
            tinted.inputs["B"].default_value = color
            albedo_socket = tinted.outputs["Result"]
            links.new(albedo_socket, bsdf.inputs["Base Color"])
        else:
            bsdf.inputs["Base Color"].default_value = color
    else:
        bsdf.inputs["Base Color"].default_value = color

    if vertex_colors:
        attribute = nodes.new("ShaderNodeVertexColor")
        attribute.layer_name = "constructive3d_color"
        tinted = nodes.new("ShaderNodeMix")
        tinted.data_type = "RGBA"
        tinted.blend_type = "MULTIPLY"
        tinted.inputs["Factor"].default_value = 1.0
        if albedo_socket is None:
            tinted.inputs["A"].default_value = color
        else:
            links.new(albedo_socket, tinted.inputs["A"])
        links.new(attribute.outputs["Color"], tinted.inputs["B"])
        albedo_socket = tinted.outputs["Result"]
        links.new(albedo_socket, bsdf.inputs["Base Color"])

    if instance_colors:
        object_info = nodes.new("ShaderNodeObjectInfo")
        tinted = nodes.new("ShaderNodeMix")
        tinted.data_type = "RGBA"
        tinted.blend_type = "MULTIPLY"
        tinted.inputs["Factor"].default_value = 1.0
        if albedo_socket is None:
            tinted.inputs["A"].default_value = color
        else:
            links.new(albedo_socket, tinted.inputs["A"])
        links.new(object_info.outputs["Color"], tinted.inputs["B"])
        albedo_socket = tinted.outputs["Result"]
        links.new(albedo_socket, bsdf.inputs["Base Color"])

    metalness = max(0.0, min(1.0, data.get("metalness", 0.0)))
    bsdf.inputs["Metallic"].default_value = metalness

    if "roughness" in data:
        roughness = max(0.0, min(1.0, data["roughness"]))
    elif data.get("roughnessMap"):
        roughness = 1.0
    else:
        shine = data.get("shininess", 0)
        roughness = min(1.0, math.sqrt(2.0 / (shine + 2.0)))

    if data.get("roughnessMap"):
        rtex = tex_node(nodes, links, data["roughnessMap"], "Non-Color", "data")
        if rtex is not None:
            rmul = nodes.new("ShaderNodeMath")
            rmul.operation = "MULTIPLY"
            rmul.use_clamp = True
            links.new(rtex.outputs["Color"], rmul.inputs[0])
            rmul.inputs[1].default_value = roughness
            roughness = rmul.outputs[0]
            links.new(roughness, bsdf.inputs["Roughness"])
        else:
            bsdf.inputs["Roughness"].default_value = roughness
    else:
        bsdf.inputs["Roughness"].default_value = roughness

    ior = max(1.0, data.get("ior", 1.5))
    bsdf.inputs["IOR"].default_value = ior
    transmission = max(0.0, min(1.0, data.get("transmission", 0.0)))
    for value, names in (
        (transmission, ("Transmission Weight", "Transmission")),
        (data.get("clearcoat", 0.0), ("Coat Weight", "Clearcoat")),
        (data.get("clearcoatRoughness", 0.0), ("Coat Roughness", "Clearcoat Roughness")),
        (data.get("sheen", 0.0), ("Sheen Weight", "Sheen")),
        (data.get("sheenRoughness", 1.0), ("Sheen Roughness",)),
        (data.get("anisotropy", 0.0), ("Anisotropic", "Anisotropic IOR Level")),
        (data.get("subsurface", 0.0), ("Subsurface Weight", "Subsurface")),
    ):
        socket = principled_input(bsdf, *names)
        if socket is not None:
            socket.default_value = value
    if transmission > 0:
        if hasattr(mat, "use_raytrace_refraction"):
            mat.use_raytrace_refraction = True
        elif hasattr(mat, "use_screen_refraction"):
            mat.use_screen_refraction = True

    spec = data.get("specular", (0, 0, 0))
    if not (is_pbr and max(spec) <= 0):
        socket = principled_input(bsdf, "Specular IOR Level", "Specular")
        if socket is not None:
            socket.default_value = min(1.0, mean(spec))

    bsdf.inputs["Alpha"].default_value = data.get("opacity", 1.0)
    if cutout is not None:
        solid = nodes.new("ShaderNodeMath")
        solid.operation = "MULTIPLY"
        links.new(cutout.outputs[0], solid.inputs[0])
        solid.inputs[1].default_value = data.get("opacity", 1.0)
        links.new(solid.outputs[0], bsdf.inputs["Alpha"])
    if data.get("emission"):
        principled_input(bsdf, "Emission Color", "Emission").default_value = (*data["emission"], 1.0)
        bsdf.inputs["Emission Strength"].default_value = 1.0

    ntex = None
    if data.get("normalMap"):
        ntex = tex_node(nodes, links, data["normalMap"], "Non-Color", "normal")
    elif data.get("texture") and data["texture"]["asset"].startswith("builtin:"):
        ntex = tex_node(nodes, links, data["texture"], "Non-Color", "normal")
    normal = None
    if ntex is not None:
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.space = "TANGENT"
        links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        normal = nmap.outputs["Normal"]
    if data.get("bumpMap"):
        height = tex_node(nodes, links, data["bumpMap"], "Non-Color", "data")
        if height is not None:
            bump = nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = 1.0
            bump.inputs["Distance"].default_value = 0.001 * data.get("bumpScale", 1.0)
            links.new(height.outputs["Color"], bump.inputs["Height"])
            if normal is not None:
                links.new(normal, bump.inputs["Normal"])
            normal = bump.outputs["Normal"]
    if normal is not None:
        links.new(normal, bsdf.inputs["Normal"])

    wet = data.get("wetness", 0.0)
    if wet > 0 or world_wet > 0:
        albedo_socket = apply_wetness(nodes, links, bsdf, wet, world_wet, albedo_socket, color, roughness,
                                     data.get("clearcoat", 0.0), data.get("clearcoatRoughness", 0.0))

    if physical_sky and ao and ao["strength"] > 0:
        contact_color = shade_with_ao(nodes, links, ao, albedo_socket, color)
        links.new(contact_color, bsdf.inputs["Base Color"])

    c0, c1 = fill["c0"], fill["c1"]
    diffuse_factor = (1.0 - metalness) * (1.0 - transmission)
    if diffuse_factor <= 0 or max(*c0, *[a + b for a, b in zip(c0, c1)]) <= 0:
        return mat
    geometry = nodes.new("ShaderNodeNewGeometry")
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(geometry.outputs["Normal"], split.inputs[0])
    t = nodes.new("ShaderNodeMath")
    t.operation = "MULTIPLY_ADD"
    t.inputs[1].default_value = 0.5
    t.inputs[2].default_value = 0.5
    links.new(split.outputs["Z"], t.inputs[0])
    sky = nodes.new("ShaderNodeMix")
    sky.data_type = "RGBA"
    links.new(t.outputs[0], sky.inputs["Factor"])
    alpha = data.get("opacity", 1.0) * diffuse_factor / math.pi
    sky.inputs["A"].default_value = (*[v * alpha for v in c0], 1.0)
    sky.inputs["B"].default_value = (*[(a + b) * alpha for a, b in zip(c0, c1)], 1.0)
    albedo = nodes.new("ShaderNodeMix")
    albedo.data_type = "RGBA"
    albedo.blend_type = "MULTIPLY"
    albedo.inputs["Factor"].default_value = 1.0
    links.new(sky.outputs["Result"], albedo.inputs["A"])
    if albedo_socket is not None:
        links.new(albedo_socket, albedo.inputs["B"])
    else:
        albedo.inputs["B"].default_value = color
    radiance = albedo.outputs["Result"]
    if ao:
        radiance = shade_with_ao(nodes, links, ao, radiance)
    emission = nodes.new("ShaderNodeEmission")
    links.new(radiance, emission.inputs["Color"])
    total = nodes.new("ShaderNodeAddShader")
    links.new(bsdf.outputs[0], total.inputs[0])
    links.new(emission.outputs[0], total.inputs[1])
    links.new(total.outputs[0], out.inputs["Surface"])
    return mat


def srgb_to_linear(value):
    """A colour written as a screen shows it, as the light it is."""
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def sky_mesh(data):
    """Cloud: drawn by its image alone, as solid as the image's alpha, seen by the camera and by nothing else."""
    p, idx, uvs = data["positions"], data["indices"], data.get("uvs")
    verts = [axis(p[i:i + 3]) for i in range(0, len(p), 3)]
    me = bpy.data.meshes.new(data["name"])
    me.from_pydata(verts, [], [idx[i:i + 3] for i in range(0, len(idx) - 2, 3)])
    if uvs and len(uvs) == 2 * len(verts):
        uv_layer = me.uv_layers.new(name="UVMap")
        for loop in me.loops:
            uv_layer.data[loop.index].uv = (uvs[2 * loop.vertex_index], uvs[2 * loop.vertex_index + 1])
    mat = bpy.data.materials.new(data["name"])
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.remove(nodes["Principled BSDF"])
    out = nodes["Material Output"]
    tex = tex_node(nodes, links, data["texture"], "sRGB", "color") if data.get("texture") else None
    if tex is None:
        return
    sky = data["sky"]
    # The viewer writes the image's own bytes times the light, and takes that as what the screen shows.
    light = [max(0.0, v) ** 2.2 for v in sky["light"]]
    lit = nodes.new("ShaderNodeMix")
    lit.data_type = "RGBA"
    lit.blend_type = "MULTIPLY"
    lit.inputs["Factor"].default_value = 1.0
    links.new(tex.outputs["Color"], lit.inputs["A"])
    lit.inputs["B"].default_value = (*light, 1.0)
    glow = nodes.new("ShaderNodeEmission")
    links.new(lit.outputs["Result"], glow.inputs["Color"])
    # It thins away toward the horizon: by how steeply the line of sight climbs.
    geometry = nodes.new("ShaderNodeNewGeometry")
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(geometry.outputs["Incoming"], split.inputs[0])
    rise = nodes.new("ShaderNodeMath")
    rise.operation = "ABSOLUTE"
    links.new(split.outputs["Z"], rise.inputs[0])
    fade = nodes.new("ShaderNodeMapRange")
    fade.interpolation_type = "SMOOTHSTEP"
    fade.inputs["From Min"].default_value = 0.015
    fade.inputs["From Max"].default_value = 0.16
    links.new(rise.outputs[0], fade.inputs["Value"])
    solid = nodes.new("ShaderNodeMath")
    solid.operation = "MULTIPLY"
    links.new(tex.outputs["Alpha"], solid.inputs[0])
    links.new(fade.outputs["Result"], solid.inputs[1])
    horizon = sky.get("horizon")
    if horizon and horizon[3] > 0:
        # It thins not to nothing but to one colour, as solid as its fourth number: the layer seen far off.
        gone = nodes.new("ShaderNodeMath")
        gone.operation = "SUBTRACT"
        gone.inputs[0].default_value = 1.0
        links.new(fade.outputs["Result"], gone.inputs[1])
        far = nodes.new("ShaderNodeMath")
        far.operation = "MULTIPLY"
        links.new(gone.outputs[0], far.inputs[0])
        far.inputs[1].default_value = horizon[3]
        both = nodes.new("ShaderNodeMath")
        both.operation = "ADD"
        links.new(solid.outputs[0], both.inputs[0])
        links.new(far.outputs[0], both.inputs[1])
        share = nodes.new("ShaderNodeMath")
        share.operation = "DIVIDE"
        links.new(solid.outputs[0], share.inputs[0])
        links.new(both.outputs[0], share.inputs[1])
        blend = nodes.new("ShaderNodeMix")
        blend.data_type = "RGBA"
        links.new(share.outputs[0], blend.inputs["Factor"])
        blend.inputs["A"].default_value = (*[srgb_to_linear(v) for v in horizon[:3]], 1.0)
        links.new(tex.outputs["Color"], blend.inputs["B"])
        links.new(blend.outputs["Result"], lit.inputs["A"])
        solid = both
    whole = nodes.new("ShaderNodeMath")
    whole.operation = "MULTIPLY"
    links.new(solid.outputs[0], whole.inputs[0])
    whole.inputs[1].default_value = sky.get("opacity", 1.0)
    clear = nodes.new("ShaderNodeBsdfTransparent")
    mix = nodes.new("ShaderNodeMixShader")
    links.new(whole.outputs[0], mix.inputs["Fac"])
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(glow.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs["Surface"])
    me.materials.append(mat)
    obj = bpy.data.objects.new(data["name"], me)
    bpy.context.scene.collection.objects.link(obj)
    for ray in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter", "visible_shadow"):
        setattr(obj, ray, False)


def move(obj, start, end):
    """Takes an object from one matrix on frame 1 to another on frame 2."""
    obj.rotation_mode = "QUATERNION"
    before = None
    for frame, matrix in ((1, start), (2, end)):
        obj.location, rotation, obj.scale = matrix.decompose()
        if before is not None:
            rotation.make_compatible(before)
        obj.rotation_quaternion = before = rotation
        for path in ("location", "rotation_quaternion", "scale"):
            obj.keyframe_insert(path, frame=frame)


def deform(obj, positions):
    """Takes a mesh's vertices from where they are on frame 1 to `positions` on frame 2."""
    obj.shape_key_add(name="frame")
    after = obj.shape_key_add(name="next")
    after.data.foreach_set("co", [c for i in range(0, len(positions), 3) for c in axis(positions[i:i + 3])])
    for frame, value in ((1, 0.0), (2, 1.0)):
        after.value = value
        after.keyframe_insert("value", frame=frame)


def rigid(now, after):
    """The turn, move and even scale that takes the points `now` to `after`, or None when no one of them does."""
    a, b = np.array(now, dtype=np.float64), np.array(after, dtype=np.float64)
    ca, cb = a.mean(axis=0), b.mean(axis=0)
    a, b = a - ca, b - cb
    spread = (a ** 2).sum()
    if not spread > 0:
        return None
    u, stretch, vt = np.linalg.svd(a.T @ b)
    flip = np.array([1.0, 1.0, np.sign(np.linalg.det(u @ vt))])
    turn = (u * flip) @ vt
    scale = (stretch * flip).sum() / spread
    if np.abs(scale * a @ turn - b).max() > 1e-4 * np.abs(a).max() + 1e-6 * np.abs(cb).max():
        return None
    matrix = np.identity(4)
    matrix[:3, :3] = scale * turn.T
    matrix[:3, 3] = cb - scale * ca @ turn
    return Matrix(matrix.tolist())


def mesh(data, fill, ao, physical_sky, world_wet):
    if data.get("sky"):
        return sky_mesh(data)
    p, n, idx = data["positions"], data.get("normals"), data["indices"]
    verts = [axis(p[i:i + 3]) for i in range(0, len(p), 3)]
    faces = [idx[i:i + 3] for i in range(0, len(idx) - 2, 3)]
    me = bpy.data.meshes.new(data["name"])
    me.from_pydata(verts, [], faces)
    me.validate(clean_customdata=False)
    for poly in me.polygons:
        poly.use_smooth = True
    if n and len(n) == len(p):
        me.normals_split_custom_set_from_vertices([axis(n[i:i + 3]).normalized() for i in range(0, len(n), 3)])
    uvs = data.get("uvs")
    if uvs and len(uvs) == 2 * len(verts):
        uv_layer = me.uv_layers.new(name="UVMap")
        for loop in me.loops:
            vi = loop.vertex_index
            uv_layer.data[loop.index].uv = (uvs[2 * vi], uvs[2 * vi + 1])
    colors = data.get("colors")
    vertex_colors = bool(colors and len(colors) == len(p))
    if vertex_colors:
        layer = me.color_attributes.new(name="constructive3d_color", type="FLOAT_COLOR", domain="POINT")
        for i, vertex in enumerate(layer.data):
            vertex.color = (*colors[3 * i:3 * i + 3], 1.0)
    grouped = data.get("materials") and data.get("groups")
    materials = data["materials"] if grouped else [data]
    instance_colors = data.get("instanceColors")
    if grouped:
        for i, mat_data in enumerate(materials):
            named = dict(mat_data, name=data["name"] if i == 0 else f"{data['name']}#{i}")
            me.materials.append(material(named, fill, ao, vertex_colors, physical_sky, world_wet, bool(instance_colors)))
        for group in data["groups"]:
            start = group["start"] // 3
            end = min(len(me.polygons), (group["start"] + group["count"]) // 3)
            mat_index = group["materialIndex"]
            for poly_idx in range(start, end):
                me.polygons[poly_idx].material_index = mat_index
    else:
        me.materials.append(material(data, fill, ao, vertex_colors, physical_sky, world_wet, bool(instance_colors)))
    obj = bpy.data.objects.new(data["name"], me)
    bpy.context.scene.collection.objects.link(obj)
    if physical_sky and ao and ao["strength"] > 0 and all(mat.get("opacity", 1.0) <= 0 for mat in materials):
        obj.visible_shadow = False
    after = data.get("next", {})
    turn = None
    if after.get("positions") and len(me.vertices) == len(verts):
        p2 = after["positions"]
        # A mesh that only turns and moves keeps its shape on the way; its vertices would cut across.
        turn = rigid(verts, [axis(p2[i:i + 3]) for i in range(0, len(p2), 3)])
        if turn is None:
            deform(obj, p2)
    later = list(places({"instances": after["instances"]})) if after.get("instances") else None
    at = places(data)
    if turn is not None:
        at = at or [Matrix.Identity(4)]
        later = [place @ turn for place in later or at]
    # Turning is blurred about an object's origin, so a moving one's is put in the middle of its mesh.
    centre = Matrix.Translation(sum(verts, Vector()) / len(verts)) if later else Matrix.Identity(4)
    if later:
        me.transform(centre.inverted(), shape_keys=True)
    # Drawn at many places: the one mesh, an object at each.
    for i, place in enumerate(at):
        if i:
            obj = obj.copy()
            obj.animation_data_clear()
            bpy.context.scene.collection.objects.link(obj)
        if instance_colors:
            obj.color = (*instance_colors[i], 1.0)
        obj.matrix_world = place @ centre
        if later:
            move(obj, place @ centre, later[i] @ centre)


def line_material(data):
    mat = bpy.data.materials.new(data["name"])
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.remove(nodes["Principled BSDF"])
    emission = nodes.new("ShaderNodeEmission")
    color = tuple(a + b for a, b in zip(data["color"], data.get("emission", (0, 0, 0))))
    emission.inputs["Color"].default_value = (*color, 1.0)
    surface = emission.outputs[0]
    opacity = data.get("opacity", 1.0)
    if opacity < 1.0:
        transparent = nodes.new("ShaderNodeBsdfTransparent")
        mix = nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = opacity
        links.new(transparent.outputs[0], mix.inputs[1])
        links.new(surface, mix.inputs[2])
        surface = mix.outputs[0]
    links.new(surface, nodes["Material Output"].inputs["Surface"])
    return mat


def curve(data):
    cu = bpy.data.curves.new(data["name"], type="CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = data["radius"]
    cu.bevel_resolution = 3
    cu.use_fill_caps = True
    for path in data["splines"]:
        points = path["points"]
        spline = cu.splines.new("POLY")
        spline.points.add(len(points) - 1)
        for point, position in zip(spline.points, points):
            point.co = (*axis(position), 1.0)
        spline.use_cyclic_u = path["cyclic"]
        spline.use_smooth = True
    cu.materials.append(line_material(data))
    obj = bpy.data.objects.new(data["name"], cu)
    bpy.context.scene.collection.objects.link(obj)


def light(data):
    kind = {"point": "POINT", "spot": "SPOT", "directional": "SUN", "area": "AREA"}[data["kind"]]
    lamp = bpy.data.lights.new(data["name"], kind)
    lamp.color = data["color"]
    intensity = data["intensity"]
    shadow = data["shadow"]
    lamp.use_shadow = shadow["enabled"]
    if hasattr(lamp, "cycles") and hasattr(lamp.cycles, "cast_shadow"):
        lamp.cycles.cast_shadow = shadow["enabled"]
    if kind == "SUN":
        lamp.energy = intensity
        lamp.angle = math.radians(shadow["softness"])
    elif kind == "AREA":
        w, h = data["size"]
        lamp.shape = "RECTANGLE"
        lamp.size, lamp.size_y = w, h
        lamp.energy = math.pi * intensity * w * h
    else:
        lamp.energy = 4 * math.pi * intensity
        lamp.shadow_soft_size = shadow["softness"]
        if kind == "SPOT":
            lamp.spot_size = math.radians(2 * data["coneAngle"])
            lamp.spot_blend = data["penumbra"]
    obj = bpy.data.objects.new(data["name"], lamp)
    bpy.context.scene.collection.objects.link(obj)
    place(obj, data["position"], data["direction"], data.get("up", (0.0, 1.0, 0.0)))


def ray_visibility(obj, surfaces, volume=True, camera=True, shadow=None):
    obj.visible_camera = camera
    obj.visible_diffuse = obj.visible_glossy = obj.visible_transmission = surfaces
    obj.visible_volume_scatter = volume
    obj.visible_shadow = surfaces if shadow is None else shadow


def beam(data, haze, settings):
    segments = 16
    start = data["width"] / 2
    end = start + data["length"] * math.tan(math.radians(data["spread"]))
    verts, faces = [], []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        verts.append((start * math.cos(a), start * math.sin(a), 0.0))
        verts.append((end * math.cos(a), end * math.sin(a), -data["length"]))
    for i in range(segments):
        j = (i + 1) % segments
        faces.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    me = bpy.data.meshes.new(data["name"])
    me.from_pydata(verts, [], faces)
    mat = bpy.data.materials.new(data["name"])
    mat.use_nodes = True
    mat.blend_method = "BLEND"
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    out = nodes["Material Output"]
    nodes.remove(nodes["Principled BSDF"])
    coords = nodes.new("ShaderNodeTexCoord")
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(coords.outputs["Object"], split.inputs[0])
    t = nodes.new("ShaderNodeMath")
    t.operation = "DIVIDE"
    t.inputs[1].default_value = -data["length"]
    links.new(split.outputs["Z"], t.inputs[0])
    fade = nodes.new("ShaderNodeMath")
    if haze:
        # Visibility follows the medium: how dense the haze is where the beam passes.
        position = nodes.new("ShaderNodeNewGeometry")
        height = nodes.new("ShaderNodeSeparateXYZ")
        links.new(position.outputs["Position"], height.inputs[0])
        fade = density_node(nodes, links, height.outputs["Z"], 1.0, haze["height"])
    else:
        fade.operation = "MULTIPLY_ADD"
        fade.use_clamp = True
        fade.inputs[1].default_value = -data["haze"]
        fade.inputs[2].default_value = 1.0
        links.new(t.outputs[0], fade.inputs[0])
    strength = nodes.new("ShaderNodeMath")
    strength.operation = "MULTIPLY"
    strength.inputs[1].default_value = data["intensity"] * settings.get("beamGlow", 1.0)
    links.new(fade.outputs[0], strength.inputs[0])
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = (*data["color"], 1.0)
    links.new(strength.outputs[0], emission.inputs["Strength"])
    clear = nodes.new("ShaderNodeBsdfTransparent")
    total = nodes.new("ShaderNodeAddShader")
    links.new(clear.outputs[0], total.inputs[0])
    links.new(emission.outputs[0], total.inputs[1])
    links.new(total.outputs[0], out.inputs["Surface"])
    me.materials.append(mat)
    obj = bpy.data.objects.new(data["name"], me)
    bpy.context.scene.collection.objects.link(obj)
    place(obj, data["origin"], data["direction"])
    ray_visibility(obj, surfaces=False, volume=False)
    if not (haze or data["light"]):
        return
    lamp = bpy.data.lights.new(data["name"] + ".light", "SPOT")
    lamp.color = data["color"]
    lamp.energy = 4 * math.pi * data["intensity"] * settings.get("beamPower", 1000.0)
    lamp.spot_size = max(math.radians(1.0), math.radians(2 * data["spread"]))
    lamp.spot_blend = 0.2
    lamp.shadow_soft_size = start
    # Rays at the cone edge travel length / cos(half-angle) to the shaft's end cap.
    cutoff(lamp, data["length"] / math.cos(lamp.spot_size / 2))
    spot = bpy.data.objects.new(lamp.name, lamp)
    bpy.context.scene.collection.objects.link(spot)
    place(spot, data["origin"], data["direction"])
    # A light whose shadow visibility is off is never sampled, so keep it on.
    ray_visibility(spot, surfaces=data["light"], volume=bool(haze), camera=False, shadow=True)


def cutoff(lamp, length):
    """Light only within `length` metres of the fixture, so the shaft and spill end with the beam."""
    lamp.use_nodes = True
    nodes, links = lamp.node_tree.nodes, lamp.node_tree.links
    path = nodes.new("ShaderNodeLightPath")
    within = nodes.new("ShaderNodeMath")
    within.operation = "LESS_THAN"
    within.inputs[1].default_value = length
    links.new(path.outputs["Ray Length"], within.inputs[0])
    links.new(within.outputs[0], nodes["Emission"].inputs["Strength"])


def projector_image(source):
    asset = source["asset"]
    if source["kind"] != "video" and urlsplit(asset).scheme not in ("https", "http"):
        return load_image(asset, "sRGB")
    with TemporaryDirectory(prefix="constructive-3d-media-") as directory:
        local = os.path.abspath(asset)
        if urlsplit(asset).scheme in ("https", "http"):
            local = str(Path(directory) / ("source" + Path(urlsplit(asset).path).suffix))
            urlretrieve(asset, local)
        if source["kind"] == "video":
            frame = str(Path(directory) / "frame.png")
            command = ["ffmpeg", "-nostdin", "-loglevel", "error", "-y"]
            output = ["-map", "0:v:0", "-frames:v", "1", "-threads", "1", frame]
            time = source["time"]
            time_base = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
                                                "-show_entries", "stream=time_base", "-of", "csv=p=0", local], text=True)
            num, den = map(int, time_base.strip().split("/"))
            # Allow time arithmetic at frame boundaries, then floor in exact PTS units.
            target_num, target_den = (time + 4 * math.ulp(time)).as_integer_ratio()
            end_pts = (target_num * den) // (target_den * num) + 1
            subprocess.run(command + ["-ss", str(time), "-noaccurate_seek", "-copyts", "-start_at_zero",
                                      "-i", local, "-vf", f"trim=end_pts={end_pts},reverse"] + output, check=True)
            if not os.path.isfile(frame):
                subprocess.run(command + ["-i", local] + output, check=True)
            local = frame
        image = bpy.data.images.load(local, check_existing=False)
        image.pack()
        return image


def projector(data):
    image = projector_image(data["source"])
    if image is None:
        return
    name = data["path"]
    lamp = bpy.data.lights.new(name, "SPOT")
    lamp.use_shadow = True
    lamp.shadow_soft_size = 0
    lamp.spot_blend = 0
    sx, sy = (math.tan(math.radians(data[f"fov{dim}"]) / 2) for dim in "XY")
    kx, ky = data["keystoneX"], data["keystoneY"]
    lamp.spot_size = 2 * math.atan2(math.hypot(sx, sy), 1 - abs(kx) - abs(ky))
    lamp.energy = 4 * math.pi * 1000 * data["brightness"]
    obj = bpy.data.objects.new(name, lamp)
    bpy.context.scene.collection.objects.link(obj)
    place(obj, data["position"], data["direction"], data["up"])

    lamp.use_nodes = True
    nodes, links = lamp.node_tree.nodes, lamp.node_tree.links

    def assign(socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            links.new(value, socket)
        else:
            socket.default_value = value

    def scalar(operation, a, b):
        node = nodes.new("ShaderNodeMath")
        node.operation = operation
        assign(node.inputs[0], a)
        assign(node.inputs[1], b)
        return node.outputs[0]

    incoming = nodes.new("ShaderNodeNewGeometry").outputs["Incoming"]

    def component(vector):
        node = nodes.new("ShaderNodeVectorMath")
        node.operation = "DOT_PRODUCT"
        links.new(incoming, node.inputs[0])
        node.inputs[1].default_value = axis(vector)
        return node.outputs["Value"]

    depth = component(data["direction"])
    x = scalar("DIVIDE", component(data["right"]), scalar("MULTIPLY", depth, sx))
    y = scalar("DIVIDE", component(data["up"]), scalar("MULTIPLY", depth, sy))
    w = scalar("SUBTRACT", 1, scalar("ADD", scalar("MULTIPLY", x, kx), scalar("MULTIPLY", y, ky)))
    uv = nodes.new("ShaderNodeCombineXYZ")
    for i, coordinate in enumerate((x, y)):
        assign(uv.inputs[i], scalar("ADD", 0.5, scalar("MULTIPLY", 0.5, scalar("DIVIDE", coordinate, w))))
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.extension = "CLIP"
    links.new(uv.outputs[0], tex.inputs["Vector"])
    emission = nodes.get("Emission")
    links.new(tex.outputs["Color"], emission.inputs["Color"])
    length = nodes.new("ShaderNodeLightPath").outputs["Ray Length"]
    within = scalar("LESS_THAN", length, data["range"])
    strength = scalar("MULTIPLY", within, scalar("GREATER_THAN", w, 0))
    links.new(scalar("MULTIPLY", strength, tex.outputs["Alpha"]), emission.inputs["Strength"])


def density_node(nodes, links, z, density, falloff):
    """density * exp(-max(z, 0) / falloff), or density when falloff is 0."""
    if falloff <= 0:
        value = nodes.new("ShaderNodeValue")
        value.outputs[0].default_value = density
        return value
    above = nodes.new("ShaderNodeMath")
    above.operation = "MAXIMUM"
    above.inputs[1].default_value = 0.0
    links.new(z, above.inputs[0])
    scaled = nodes.new("ShaderNodeMath")
    scaled.operation = "MULTIPLY"
    scaled.inputs[1].default_value = -1.0 / falloff
    links.new(above.outputs[0], scaled.inputs[0])
    exp = nodes.new("ShaderNodeMath")
    exp.operation = "EXPONENT"
    links.new(scaled.outputs[0], exp.inputs[0])
    out = nodes.new("ShaderNodeMath")
    out.operation = "MULTIPLY"
    out.inputs[1].default_value = density
    links.new(exp.outputs[0], out.inputs[0])
    return out


def haze_volume(haze, lo, hi):
    me = bpy.data.meshes.new("haze")
    corners = [(x, y, z) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(corners, [], faces)
    mat = bpy.data.materials.new("haze")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.remove(nodes["Principled BSDF"])
    volume = nodes.new("ShaderNodeVolumePrincipled")
    volume.inputs["Color"].default_value = (*haze["color"], 1.0)
    volume.inputs["Anisotropy"].default_value = haze["anisotropy"]
    position = nodes.new("ShaderNodeNewGeometry")
    height = nodes.new("ShaderNodeSeparateXYZ")
    links.new(position.outputs["Position"], height.inputs[0])
    density = density_node(nodes, links, height.outputs["Z"], haze["density"], haze["height"])
    links.new(density.outputs[0], volume.inputs["Density"])
    links.new(volume.outputs[0], nodes["Material Output"].inputs["Volume"])
    # Blender 5 works this out for itself, and no longer has the setting.
    if hasattr(mat.cycles, "homogeneous_volume"):
        mat.cycles.homogeneous_volume = haze["height"] <= 0
    me.materials.append(mat)
    obj = bpy.data.objects.new("haze", me)
    bpy.context.scene.collection.objects.link(obj)


def bounds(data, reach):
    """Blender-space box around the camera's surroundings, at most `reach` metres from it."""
    eye = axis(data["camera"]["position"])
    points = [eye]
    for m in data["meshes"]:
        p = m["positions"]
        own = [axis(p[i:i + 3]) for i in range(0, len(p), 3)]
        if m.get("instances"):
            # The corners of its box, at each place it stands.
            lo, hi = [min(v[i] for v in own) for i in range(3)], [max(v[i] for v in own) for i in range(3)]
            corners = [Vector((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
            own = [place @ corner for place in places(m) for corner in corners]
        points += own
    for c in data.get("curves", []):
        for spline in c["splines"]:
            points += [axis(p) for p in spline["points"]]
    for b in data.get("beams", []):
        points.append(axis(b["origin"]))
        points.append(axis([o + d * b["length"] for o, d in zip(b["origin"], b["direction"])]))
    lo = Vector([max(min(p[i] for p in points), eye[i] - reach) - 1 for i in range(3)])
    hi = Vector([min(max(p[i] for p in points), eye[i] + reach) + 1 for i in range(3)])
    return lo, hi


# What is done to the picture's light before the display transform, as @constructive-3d/threejs does it: glare,
# exposure, the film look, then the grade. Pixels are (height, width, 3) scene-linear, rows from the bottom.

LUMA = (0.2126, 0.7152, 0.0722)

PASSES = {
    "depth": "use_pass_z", "normal": "use_pass_normal", "position": "use_pass_position",
    # A surface's colour is split between these by how it scatters: a metal's is all in the glossy one.
    "albedo": ("use_pass_diffuse_color", "use_pass_glossy_color", "use_pass_transmission_color"), "diffuse-direct": "use_pass_diffuse_direct",
    "diffuse-indirect": "use_pass_diffuse_indirect", "glossy-direct": "use_pass_glossy_direct",
    "glossy-indirect": "use_pass_glossy_indirect", "transmission-direct": "use_pass_transmission_direct",
    "transmission-indirect": "use_pass_transmission_indirect", "emission": "use_pass_emit",
    "environment": "use_pass_environment", "ao": "use_pass_ambient_occlusion",
}


def luminance(c):
    return c @ np.array(LUMA, dtype=np.float32)


def smoothstep(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def centres(n):
    return (np.arange(n, dtype=np.float32) + 0.5) / n


def sample(image, u, v):
    """The image read between its pixels at each row `v` and column `u`, held at its edges."""
    def along(data, at, axis):
        n = data.shape[axis]
        x = at * n - 0.5
        low = np.floor(x)
        shape = [1, 1, 1]
        shape[axis] = -1
        part = (x - low).reshape(shape).astype(np.float32)
        low = low.astype(np.int64)
        return mix(data.take(np.clip(low, 0, n - 1), axis), data.take(np.clip(low + 1, 0, n - 1), axis), part)
    return along(along(image, v, 0), u, 1)


def glare(image, amount, threshold, knee=0.6, radius=0.7, levels=5):
    height, width = image.shape[:2]

    def bright(c, first):
        c = np.clip(np.nan_to_num(c, posinf=65504.0), 0, 65504)
        if not first:
            return np.minimum(c, 64)
        peak = c.max(axis=2)
        soft = np.clip(peak - threshold + threshold * knee, 0, 2 * threshold * knee)
        soft = soft * soft / (4 * threshold * knee + 1e-5)
        return np.minimum(c * (np.maximum(soft, peak - threshold) / np.maximum(peak, 1e-5))[..., None], 64)

    mips, source = [], image
    for level in range(levels):
        w, h = max(1, width >> (level + 1)), max(1, height >> (level + 1))
        u, v = centres(w), centres(h)
        source = sum(bright(sample(source, u + dx / w, v + dy / h), level == 0)
                     for dx in (-0.5, 0.5) for dy in (-0.5, 0.5)) * 0.25
        mips.append(source)
        if w == 1 and h == 1:
            break

    def widen(source, base, weight):
        u, v = centres(base.shape[1]), centres(base.shape[0])
        tx, ty = 1 / source.shape[1], 1 / source.shape[0]
        blur = sample(source, u, v) * 4
        for dx, dy, part in ((tx, 0, 2), (-tx, 0, 2), (0, ty, 2), (0, -ty, 2),
                             (tx, ty, 1), (-tx, ty, 1), (tx, -ty, 1), (-tx, -ty, 1)):
            blur += sample(source, u + dx, v + dy) * part
        return base + blur * (weight / 16)

    source = mips[-1]
    for level in range(len(mips) - 2, -1, -1):
        source = widen(source, mips[level], radius)
    return widen(source, image, amount)


def streaks(image, strength, count, angle, threshold):
    """The camera's star filter, as the Three.js viewer draws it: three widening four-tap passes along each streak."""
    height, width = image.shape[:2]
    w, h = max(1, width // 2), max(1, height // 2)
    u, v = centres(w), centres(h)
    c = np.clip(np.nan_to_num(image, posinf=65504.0), 0, 65504)
    peak = c.max(axis=2)
    # What is over the threshold is found pixel by pixel, so that a small light is not averaged away first.
    bright = sample(np.minimum(c * (np.maximum(peak - threshold, 0) / np.maximum(peak, 1e-5))[..., None], 64), u, v)
    total = np.zeros_like(bright)
    for streak in range(count):
        turn = math.radians(angle) + streak * 2 * math.pi / count
        source = bright
        for step in (1, 4, 16):
            length = step * max(h / 360, 0.5)
            x, y = math.cos(turn) * length / w, math.sin(turn) * length / h
            fade = 0.92 ** step
            source = sum(sample(source, u + x * tap, v + y * tap) * fade ** tap for tap in range(4)) / sum(fade ** tap for tap in range(4))
        total += source
    return image + sample(total, centres(width), centres(height)) * (strength * 1.2 / count)


def film_exposure(image, key, most_open, meter=0.6):
    """The film look's meter (`filmExposure`): the mean log of the light over 8 by 8 parts of the picture."""
    logs = np.log(np.maximum(luminance(image), 1e-4))
    rows = np.array_split(logs, min(8, logs.shape[0]), axis=0)
    readings = np.array([[cell.mean() for cell in np.array_split(row, min(8, row.shape[1]), axis=1)] for row in rows])
    x, y = np.meshgrid(centres(readings.shape[1]), centres(readings.shape[0]))
    part = 1 - 0.6 * smoothstep(0.2, 0.7, np.hypot(x - 0.5, y - 0.5))
    metered = min(max((key / math.exp((readings * part).sum() / part.sum())) ** meter, 0.45), most_open)
    return max(metered, min(1.0, 0.6 / math.exp(readings.max())))


def corners(height, width):
    x, y = np.meshgrid(centres(width), centres(height))
    return ((x - 0.5) ** 2 + (y - 0.5) ** 2)[..., None]


def film_look(image, film, stops):
    """The film look, `createFilmLookPlugin` with its defaults."""
    height, width = image.shape[:2]
    exposure = 2 ** stops if stops is not None else film_exposure(
        image, min(1.0, max(0.01, film["key"])), max(1.0, film["open"]))
    padded = np.pad(image, ((1, 1), (1, 1), (0, 0)), mode="edge")
    around = (padded[1:-1, 2:] + padded[1:-1, :-2] + padded[2:, 1:-1] + padded[:-2, 1:-1]) * 0.25
    c = np.maximum(image + np.clip(image - around, -0.5 * image, 0.5 * image) * 0.3, 0) * exposure
    c = c * mix(np.ones(3), np.array((0.955, 1.005, 1.09)), film["daylight"]).astype(np.float32)
    rods = np.maximum(c @ np.array((-0.06, 0.544, 0.36), dtype=np.float32), 0)[..., None] * np.array((0.8, 1.0, 1.42), dtype=np.float32)
    c = mix(c, rods, film["night"] * (1 - smoothstep(0.08, 0.5, luminance(c)))[..., None])
    l = np.maximum(luminance(c), 1e-5)
    spread = 0.18 * (l / 0.18) ** 1.3
    c = c * (spread / l)[..., None]
    peak = c.max(axis=2)
    vivid = np.where(peak > 0, (peak - c.min(axis=2)) / np.maximum(peak, 1e-9), 0)
    c = np.maximum(mix(spread[..., None], c, (1 + 0.3 * (1 - vivid))[..., None]), 0)
    peak = c.max(axis=2)
    each = np.where(c >= 0.6, 0.6 + 0.4 * (1 - np.exp(-np.maximum(c - 0.6, 0) / 0.4)), c)
    rolled = 0.6 + 0.4 * (1 - np.exp(-np.maximum(peak - 0.6, 0) / 0.4))
    kept = c * (rolled / np.maximum(peak, 1e-9))[..., None]
    c = np.where((peak > 0.6)[..., None], mix(each, kept, 0.5), c).astype(np.float32)
    l = np.where(peak > 0.6, np.maximum(luminance(c), 1e-5), spread)
    low = film["golden"]
    warm = smoothstep(0.18, 1.2, l) * low
    cool = (1 - smoothstep(0.0, 0.14, l)) * low
    c = c * mix(1.0, np.array((1.08, 1.0, 0.88), dtype=np.float32), warm[..., None])
    c = c * mix(1.0, np.array((0.92, 1.0, 1.12), dtype=np.float32), cool[..., None])
    return c * (1 - corners(height, width) * 0.35)


def grade_light(image, grade):
    """core's `gradeColor`: white balance, contrast about middle grey, saturation, vignette."""
    temperature, tint = grade["temperature"], grade["tint"]
    c = image * np.array((1 + 0.2 * temperature, 1 - 0.2 * tint, 1 - 0.2 * temperature), dtype=np.float32)
    l = np.maximum(luminance(c), 1e-5)
    spread = (0.18 * (l / 0.18) ** grade["contrast"])[..., None]
    c = np.maximum(mix(spread, c * (spread / l[..., None]), grade["saturation"]), 0)
    return c * (1 - corners(*image.shape[:2]) * grade["vignette"])


def finish(scene, output, data, shine, star):
    """Renders the scene's light, does the streaks, glare, film look and grade to it, and writes it through the display transform."""
    with TemporaryDirectory() as directory:
        light_file = os.path.join(directory, "light.exr")
        settings = scene.render.image_settings
        settings.file_format = "OPEN_EXR"
        settings.color_depth = "32"
        scene.render.filepath = light_file
        bpy.ops.render.render(write_still=True)
        loaded = bpy.data.images.load(light_file)
        width, height = loaded.size
        pixels = np.empty(width * height * 4, dtype=np.float32)
        loaded.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    image = pixels[..., :3].copy()
    if star:
        image = streaks(image, star["strength"], star["count"], star["angle"], star["threshold"])
    if shine:
        image = glare(image, shine["amount"], shine["threshold"])
    if "film" in data:
        image = film_look(image, data["film"], data.get("exposure"))
    elif "exposure" in data:
        image = image * 2 ** data["exposure"]
    if "grade" in data:
        image = grade_light(image, data["grade"])
    pixels[..., :3] = image
    graded = bpy.data.images.new("finished", width, height, alpha=True, float_buffer=True)
    graded.pixels.foreach_set(pixels.ravel())
    settings.file_format = "PNG"
    settings.color_depth = "8"
    graded.save_render(output, scene=scene)


EEVEE_UNWRITTEN = ("diffuse-indirect", "glossy-indirect", "transmission-direct", "transmission-indirect")


def linear_output(scene, passes):
    """A 32-bit EXR of the scene-linear light, before exposure, grade and display transform, with its passes."""
    settings = scene.render.image_settings
    if passes:
        layer = scene.view_layers[0]
        for name in passes:
            flags = PASSES[name]
            for flag in (flags,) if isinstance(flags, str) else flags:
                setattr(layer, flag, True)
        if hasattr(settings, "media_type"):
            settings.media_type = "MULTI_LAYER_IMAGE"
        settings.file_format = "OPEN_EXR_MULTILAYER"
    else:
        settings.file_format = "OPEN_EXR"
    settings.color_depth = "32"
    settings.exr_codec = "ZIP"


def camera(data, width, height):
    cam = bpy.data.cameras.new("camera")
    optics = data.get("optics")
    half = math.radians(data["fovy"]) / 2
    if not optics:
        cam.sensor_fit = "VERTICAL"
        cam.angle_y = 2 * half
    else:
        # The picture takes the largest part of the sensor that has its shape.
        sensor_width, sensor_height = optics["sensor"]
        aspect = width / height
        used = min(sensor_height, sensor_width / aspect)
        if aspect >= sensor_width / sensor_height:
            cam.sensor_fit = "HORIZONTAL"
            cam.sensor_width = sensor_width
        else:
            cam.sensor_fit = "VERTICAL"
            cam.sensor_height = sensor_height
        cam.lens = optics.get("focalLength") or used / (2 * math.tan(half))
        aperture = optics.get("aperture")
        if aperture:
            cam.dof.use_dof = True
            cam.dof.focus_distance = aperture["focusDistance"]
            cam.dof.aperture_fstop = aperture["fstop"]
            cam.dof.aperture_blades = aperture["blades"]
            cam.dof.aperture_rotation = math.radians(aperture["rotation"])
            cam.dof.aperture_ratio = aperture["ratio"]
    cam.clip_start, cam.clip_end = data["znear"], data["zfar"]
    obj = bpy.data.objects.new("camera", cam)
    bpy.context.scene.collection.objects.link(obj)
    place(obj, data["position"], data["direction"], data["up"])
    bpy.context.scene.camera = obj
    if optics and optics.get("shutter") and data.get("next"):
        move(obj, obj.matrix_world.copy(),
             Matrix.Translation(axis(data["next"]["position"])) @ basis(data["next"]["direction"], data["next"]["up"]))


def world(background, lighting_intensity, environment=None):
    w = bpy.data.worlds.new("constructive-3d")
    bpy.context.scene.world = w
    w.use_nodes = True
    nodes, links = w.node_tree.nodes, w.node_tree.links
    bg = nodes["Background"]
    if environment:
        physical_environment(w, environment, background)
        return
    coords = nodes.new("ShaderNodeTexCoord")
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(coords.outputs["Generated"], split.inputs[0])
    up = nodes.new("ShaderNodeMath")
    up.operation = "MAXIMUM"
    up.inputs[1].default_value = 0.0
    links.new(split.outputs["Z"], up.inputs[0])
    gradient = nodes.new("ShaderNodeMix")
    gradient.data_type = "RGBA"
    links.new(up.outputs[0], gradient.inputs["Factor"])
    gradient.inputs["A"].default_value = (*background["horizon"], 1.0)
    gradient.inputs["B"].default_value = (*background["zenith"], 1.0)
    path = nodes.new("ShaderNodeLightPath")
    direct = nodes.new("ShaderNodeMath")
    direct.operation = "MAXIMUM"
    links.new(path.outputs["Is Camera Ray"], direct.inputs[0])
    links.new(path.outputs["Is Transmission Ray"], direct.inputs[1])
    seen = nodes.new("ShaderNodeMath")
    seen.operation = "MULTIPLY_ADD"
    links.new(direct.outputs[0], seen.inputs[0])
    seen.inputs[1].default_value = 1.0 - lighting_intensity
    seen.inputs[2].default_value = lighting_intensity
    links.new(gradient.outputs["Result"], bg.inputs["Color"])
    links.new(seen.outputs[0], bg.inputs["Strength"])
    w.cycles.sampling_method = "AUTOMATIC" if lighting_intensity > 0 else "NONE"


# The computed sky is in physical radiance; lamps, fills and exposure are in the scene's units. These bring its sunlight
# down to them and, as the viewer's sky does, leave the sky itself two stops brighter against the sun.
SKY_UNIT = 2.0 ** -4
SUN_DISC = 2.0 ** -2.5


def nishita_sun(environment):
    elevation = environment.get("sunElevation", environment["elevation"])
    intensity = environment.get("sunIntensity", 1) * environment["intensity"] * environment.get("daylight", 1)
    if elevation < 0 or intensity <= 0:
        return
    altitude = math.radians(elevation)
    # Nishita measures azimuth from Blender +Y toward -X.
    azimuth = math.radians(environment.get("sunAzimuth", environment["rotation"]) % 360) + math.pi / 2
    horizontal = math.cos(altitude)
    toward = (horizontal * math.cos(azimuth), horizontal * math.sin(azimuth), math.sin(altitude))
    light(dict(name="@world/sun", kind="directional", position=(0, 0, 0),
               direction=constructive3d_axis(tuple(-component for component in toward)),
               color=(1, 1, 1), intensity=intensity, shadow=dict(enabled=True, softness=0.545)))


def physical_environment(world, environment, background):
    nodes, links = world.node_tree.nodes, world.node_tree.links
    intensity = environment["intensity"]
    if environment["kind"] == "hdr":
        tex = nodes.new("ShaderNodeTexEnvironment")
        asset = environment["asset"]
        if urlsplit(asset).scheme in ("https", "http"):
            with TemporaryDirectory(prefix="constructive-3d-hdri-") as directory:
                local = str(Path(directory) / ("environment" + Path(urlsplit(asset).path).suffix))
                urlretrieve(asset, local)
                tex.image = bpy.data.images.load(local)
                tex.image.pack()
        else:
            tex.image = bpy.data.images.load(os.path.abspath(asset))
        coords = nodes.new("ShaderNodeTexCoord")
        rotation = nodes.new("ShaderNodeVectorRotate")
        rotation.rotation_type = "Z_AXIS"
        rotation.inputs["Angle"].default_value = math.radians(environment["rotation"])
        links.new(coords.outputs["Generated"], rotation.inputs["Vector"])
        links.new(rotation.outputs["Vector"], tex.inputs["Vector"])
        color = tex.outputs["Color"]
    else:
        tex = nodes.new("ShaderNodeTexSky")
        sky_types = tex.bl_rna.properties["sky_type"].enum_items
        # Blender 5 calls the original Nishita model Single Scattering.
        tex.sky_type = "NISHITA" if "NISHITA" in sky_types.keys() else "SINGLE_SCATTERING"
        elevation = environment.get("sunElevation", environment["elevation"])
        azimuth = environment.get("sunAzimuth", environment["rotation"])
        tex.sun_elevation = math.radians(max(0, elevation))
        tex.sun_rotation = math.radians(azimuth % 360)
        tex.altitude = environment["altitude"]
        tex.air_density = environment["air"]
        if hasattr(tex, "aerosol_density"):
            tex.aerosol_density = environment["dust"]
        else:
            tex.dust_density = environment["dust"]
        tex.ozone_density = environment["ozone"]
        sun_intensity = environment.get("sunIntensity", 1)
        tex.sun_disc = sun_intensity > 0 and elevation >= 0
        tex.sun_intensity = sun_intensity * SUN_DISC
        fade = nodes.new("ShaderNodeVectorMath")
        fade.operation = "SCALE"
        fade.inputs["Scale"].default_value = environment.get("daylight", 1) * SKY_UNIT
        links.new(tex.outputs["Color"], fade.inputs[0])
        color = fade.outputs["Vector"]
        if "ground" in environment:
            coords = nodes.new("ShaderNodeTexCoord")
            split = nodes.new("ShaderNodeSeparateXYZ")
            links.new(coords.outputs["Generated"], split.inputs[0])
            below = nodes.new("ShaderNodeMath")
            below.operation = "LESS_THAN"
            links.new(split.outputs["Z"], below.inputs[0])
            below.inputs[1].default_value = 0
            hemisphere = nodes.new("ShaderNodeMix")
            hemisphere.data_type = "RGBA"
            links.new(below.outputs[0], hemisphere.inputs["Factor"])
            links.new(color, hemisphere.inputs["A"])
            hemisphere.inputs["B"].default_value = (*environment["ground"], 1.0)
            color = hemisphere.outputs["Result"]
    bg = nodes["Background"]
    links.new(color, bg.inputs["Color"])
    bg.inputs["Strength"].default_value = intensity
    camera_bg = nodes.new("ShaderNodeBackground")
    if environment["visible"]:
        links.new(color, camera_bg.inputs["Color"])
    else:
        camera_bg.inputs["Color"].default_value = (*background["horizon"], 1)
    path = nodes.new("ShaderNodeLightPath")
    # Cycles includes the background emission event in Ray Depth, but not in Transmission Depth.
    background_depth = nodes.new("ShaderNodeMath")
    background_depth.operation = "ADD"
    background_depth.inputs[1].default_value = 1
    links.new(path.outputs["Transmission Depth"], background_depth.inputs[0])
    transmission_only = nodes.new("ShaderNodeMath")
    transmission_only.operation = "COMPARE"
    transmission_only.inputs[2].default_value = 0.1
    links.new(path.outputs["Ray Depth"], transmission_only.inputs[0])
    links.new(background_depth.outputs[0], transmission_only.inputs[1])
    through_glass = nodes.new("ShaderNodeMath")
    through_glass.operation = "MULTIPLY"
    links.new(transmission_only.outputs[0], through_glass.inputs[0])
    links.new(path.outputs["Is Transmission Ray"], through_glass.inputs[1])
    seen = nodes.new("ShaderNodeMath")
    seen.operation = "MAXIMUM"
    links.new(path.outputs["Is Camera Ray"], seen.inputs[0])
    links.new(through_glass.outputs[0], seen.inputs[1])
    mix = nodes.new("ShaderNodeMixShader")
    links.new(seen.outputs[0], mix.inputs[0])
    links.new(bg.outputs[0], mix.inputs[1])
    links.new(camera_bg.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes["World Output"].inputs["Surface"])
    world.cycles.sampling_method = "AUTOMATIC" if intensity > 0 else "NONE"


def configure_path_tracing(cycles, settings):
    for field, (prop, default) in {
        "maxBounces": ("max_bounces", 12),
        "diffuseBounces": ("diffuse_bounces", 4),
        "glossyBounces": ("glossy_bounces", 4),
        "transmissionBounces": ("transmission_bounces", 12),
        "volumeBounces": ("volume_bounces", 2),
        "transparentBounces": ("transparent_max_bounces", 8),
        "clampDirect": ("sample_clamp_direct", 0),
        "clampIndirect": ("sample_clamp_indirect", 0),
    }.items():
        setattr(cycles, prop, settings.get(field, default))


def use_gpu(scene):
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type == kind]
        if gpus:
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            print(f"constructive-3d-blender: rendering on {kind}: {', '.join(d.name for d in gpus)}")
            return


def configure_engine(scene, data, settings):
    engine = settings.get("engine", "cycles")
    samples = max(1, settings.get("samples", 128))
    degradations = []

    def limited(feature, reason, severity="approximation"):
        degradations.append(dict(feature=feature, reason=reason, severity=severity))

    if engine == "eevee":
        try:
            scene.render.engine = "BLENDER_EEVEE_NEXT"
        except (TypeError, ValueError):
            scene.render.engine = "BLENDER_EEVEE"
        eevee = scene.eevee
        eevee.taa_render_samples = samples
        samples = eevee.taa_render_samples
        if hasattr(eevee, "use_shadows"):
            eevee.use_shadows = True
        if hasattr(eevee, "use_raytracing"):
            eevee.use_raytracing = True
        elif hasattr(eevee, "use_ssr"):
            eevee.use_ssr = True
            if hasattr(eevee, "use_ssr_refraction"):
                eevee.use_ssr_refraction = True
        device = "GPU"
        if "pathTracing" in data:
            limited("pathTracing", "EEVEE does not apply authored path-tracing bounce limits.", "unsupported")
        if settings.get("denoise", True):
            limited("denoise", "EEVEE does not use the Cycles render denoiser.", "unsupported")
        if data.get("haze"):
            limited("haze", "EEVEE integrates haze in a view-space volume grid.")
        if data.get("beams"):
            limited("beams", "EEVEE does not preserve Cycles ray visibility for shafts and beam lights.")
        if data.get("projectors"):
            limited("projectors", "EEVEE ignores projector light shader nodes and renders a plain spotlight.", "degraded")
        if data.get("environment", {}).get("kind") == "nishita":
            limited("environment", "EEVEE substitutes the scene sky gradient for the Nishita atmosphere.")
        materials = [m for mesh in data["meshes"] for m in (mesh.get("materials") or [mesh]) if not mesh.get("sky")]
        for feature, reason, severity in (
            ("transmission", "EEVEE refraction depends on visible surfaces and available ray-tracing features.", "approximation"),
            ("subsurface", "EEVEE estimates subsurface scattering in screen space.", "approximation"),
            ("anisotropy", "EEVEE does not reproduce anisotropic Principled reflections.", "unsupported"),
        ):
            if any(m.get(feature, 0) > 0 for m in materials):
                limited(feature, reason, severity)
    else:
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        if settings.get("device") == "GPU":
            use_gpu(scene)
            if scene.cycles.device != "GPU":
                limited("device", "No compatible Cycles GPU was available; rendered on CPU.")
        device = scene.cycles.device
        scene.cycles.samples = samples
        samples = scene.cycles.samples
        scene.cycles.use_denoising = settings.get("denoise", True)
    return dict(engine=engine, blenderEngine=scene.render.engine, blenderVersion=bpy.app.version_string,
                device=device, samples=samples, degradations=degradations)
    print("constructive-3d-blender: no GPU found, rendering on CPU")


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    scene_file, output = args[0], args[1]
    settings = json.loads(args[2]) if len(args) > 2 else {}
    with open(scene_file) as f:
        data = json.load(f)
    _SCENE_IMAGES[:] = data.get("images", [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    report = configure_engine(scene, data, settings)
    cycles = report["engine"] == "cycles"
    scene.render.resolution_x = settings.get("width", 1280)
    scene.render.resolution_y = settings.get("height", 720)
    scene.render.resolution_percentage = 100
    optics = (data.get("camera") or {}).get("optics") or {}
    shutter = optics.get("shutter", 0)
    if shutter:
        bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
        scene.frame_set(1)
        scene.render.use_motion_blur = True
        scene.render.motion_blur_shutter = shutter / 360
        (scene.render if hasattr(scene.render, "motion_blur_position") else scene.cycles).motion_blur_position = "START"
    transform = settings.get("viewTransform", data.get("displayTransform", "standard"))
    scene.view_settings.view_transform = {"standard": "Standard", "agx": "AgX"}[transform]
    scene.view_settings.look = "None"
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = output
    scene.render.use_file_extension = False
    ao = data.get("ambientOcclusion")
    sky_lighting_intensity = data.get("skyLightingIntensity", 0.0)
    environment = data.get("environment")
    if not cycles and environment and environment["kind"] == "nishita":
        sky_lighting_intensity = environment["intensity"]
        nishita_sun(environment)
        environment = None
    if cycles and (environment or "pathTracing" in data):
        configure_path_tracing(scene.cycles, data.get("pathTracing", {}))
    physical_sky = bool(environment) or data.get("skyLighting", sky_lighting_intensity > 0)
    world(data["background"], sky_lighting_intensity, environment)
    rain = data.get("rain", 0.0)
    world_wet = max(data.get("wet", 0.0), 0.7 + 0.3 * rain if rain > 0 else 0.0)
    for m in data["meshes"]:
        mesh(m, data["fill"], ao, physical_sky, world_wet)
    for c in data.get("curves", []):
        curve(c)
    for l in data["lights"]:
        light(l)
    if not data.get("camera"):
        raise SystemExit("constructive-3d-blender: the scene has no camera")
    camera(data["camera"], scene.render.resolution_x, scene.render.resolution_y)
    haze = data.get("haze")
    solids = [obj for obj in scene.objects if obj.type == "MESH" and closed(obj)]
    beams = [emerge(b, solids) for b in data.get("beams", [])]
    for b in beams:
        beam(b, haze, settings)
        if settings.get("lensGlow", 20.0) > 0:
            lens(b, settings)
    for p in data.get("projectors", []):
        projector(p)
    if haze:
        haze_volume(haze, *bounds(data, settings.get("hazeReach", 3000.0)))
        if cycles:
            scene.cycles.volume_step_rate = settings.get("volumeStepRate", 1.0)
            scene.cycles.volume_max_steps = settings.get("volumeMaxSteps", 1024)
    shine = data.get("glare")
    if "bloom" in settings:
        shine = {"amount": settings["bloom"], "threshold": shine["threshold"] if shine else 1.0}
    if shine and not shine["amount"] > 0:
        shine = None
    if shutter:
        scene.frame_set(1)
    linear = output.lower().endswith(".exr")
    star = optics.get("streaks")
    post = not linear and (shine or star or "film" in data or "grade" in data)
    if linear:
        passes = settings.get("passes", data.get("passes", []))
        linear_output(scene, passes)
        unwritten = [name for name in passes if name in EEVEE_UNWRITTEN]
        if unwritten and not cycles:
            report["degradations"].append(dict(feature="passes", severity="unsupported",
                                               reason=f"EEVEE does not write these passes: {', '.join(unwritten)}."))
    elif not post:
        scene.view_settings.exposure = data.get("exposure", 0.0)
    if post:
        finish(scene, output, data, shine, star)
    else:
        bpy.ops.render.render(write_still=True)
    if settings.get("reportFile"):
        report.update(width=scene.render.resolution_x, height=scene.render.resolution_y)
        Path(settings["reportFile"]).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

main()
