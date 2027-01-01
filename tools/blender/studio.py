"""Studio commun aux rendus du jeu : matières mates, lumière venue de la gauche, fond transparent."""

import math
import os
import tempfile

import bmesh
import bpy
import numpy
from mathutils import Vector

# Couleurs de `src/index.css`, reprises à la main : Blender ne lit pas le CSS.
EMERALD = "#14b88a"
CORAL = "#ff5a4f"
INK = "#f5f5f7"


def linear(color):
    """Couleur hexadécimale, dans l'espace linéaire attendu par Blender."""
    channels = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels] + [1]


def material(name, color, roughness=0.6, metallic=0.0, glow=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = linear(color)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if glow:
        shader.inputs["Emission Color"].default_value = linear(color)
        shader.inputs["Emission Strength"].default_value = glow
    return made


MATERIALS = {
    "light": dict(color="#d9d9de", roughness=0.55),
    "stone": dict(color="#9b9ba3", roughness=0.65),
    "shade": dict(color="#5d5d66", roughness=0.65),
    "anthracite": dict(color="#34343a", roughness=0.55),
    "black": dict(color="#141416", roughness=0.7),
    "glass": dict(color="#101214", roughness=0.16),
    "metal": dict(color="#b9b9c0", roughness=0.28, metallic=1.0),
    "lamp": dict(color=INK, glow=3.0),
    "window": dict(color=INK, glow=0.85),
    "emerald": dict(color=EMERALD, roughness=0.45),
    "emerald-lamp": dict(color=EMERALD, glow=0.8),
    "coral": dict(color=CORAL, roughness=0.45),
}


def matter(name):
    return material(name, **MATERIALS[name])


def finish(obj, matter_name, bevel=0.0, segments=4):
    obj.data.materials.clear()
    obj.data.materials.append(matter(matter_name))
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    if bevel:
        modifier = obj.modifiers.new("bevel", "BEVEL")
        modifier.width = bevel
        modifier.segments = segments
        modifier.limit_method = "ANGLE"
        modifier.angle_limit = math.radians(40)
        modifier.harden_normals = True
    else:
        # Les arêtes vives restent nettes, les courbes restent lisses.
        obj.data.set_sharp_from_angle(angle=math.radians(35))
    return obj


def add_mesh(name, build):
    """Objet dont `build` remplit le maillage."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    shape = bmesh.new()
    build(shape)
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
    shape.to_mesh(mesh)
    shape.free()
    return obj


def box(matter_name, center, size, bevel=0.03, rotation=0.0):
    """Bloc aux arêtes adoucies ; `rotation` en degrés, autour de la verticale."""

    def build(shape):
        bmesh.ops.create_cube(shape, size=1)
        bmesh.ops.scale(shape, vec=size, verts=shape.verts)

    obj = add_mesh("box", build)
    obj.location = center
    obj.rotation_euler.z = math.radians(rotation)
    return finish(obj, matter_name, min(bevel, min(size) * 0.49))


def cylinder(matter_name, center, radius, depth, axis="z", bevel=0.02, top=None, sides=48):
    def build(shape):
        bmesh.ops.create_cone(
            shape,
            cap_ends=True,
            segments=sides,
            radius1=radius,
            radius2=radius if top is None else top,
            depth=depth,
        )

    obj = add_mesh("cylinder", build)
    obj.location = center
    if axis == "y":
        obj.rotation_euler.x = math.radians(90)
    elif axis == "x":
        obj.rotation_euler.y = math.radians(90)
    return finish(obj, matter_name, bevel, 3)


def ball(matter_name, center, radius, scale=(1, 1, 1)):
    def build(shape):
        bmesh.ops.create_icosphere(shape, subdivisions=4, radius=radius)
        bmesh.ops.scale(shape, vec=scale, verts=shape.verts)

    obj = add_mesh("ball", build)
    obj.location = center
    return finish(obj, matter_name)


def prism(matter_name, points, center, depth, bevel=0.02, axis="y"):
    """Polygone (largeur, hauteur) étiré en profondeur : toits, pignons, marches."""

    def build(shape):
        front = [shape.verts.new((x, -depth / 2, z)) for x, z in points]
        back = [shape.verts.new((x, depth / 2, z)) for x, z in points]
        shape.faces.new(front)
        shape.faces.new(back[::-1])
        for index in range(len(points)):
            follower = (index + 1) % len(points)
            shape.faces.new((front[index], back[index], back[follower], front[follower]))

    obj = add_mesh("prism", build)
    obj.location = center
    if axis == "x":
        obj.rotation_euler.z = math.radians(90)
    return finish(obj, matter_name, bevel, 3)


def smooth_outline(points, rounds=3):
    """Arrondit les angles d'un contour fermé en les coupant, plusieurs fois (Chaikin)."""
    for _ in range(rounds):
        rounded = []
        for index, (x, z) in enumerate(points):
            next_x, next_z = points[(index + 1) % len(points)]
            rounded.append((x * 0.75 + next_x * 0.25, z * 0.75 + next_z * 0.25))
            rounded.append((x * 0.25 + next_x * 0.75, z * 0.25 + next_z * 0.75))
        points = rounded
    return points


def loft(matter_name, outline, half_width, shape_vertex, slices=15, bevel=0.0):
    """Contour de profil étiré sur la largeur ; `shape_vertex` courbe chaque point (x, t, z)."""

    def build(shape):
        rows = []
        for index in range(slices):
            t = index / (slices - 1) * 2 - 1
            row = []
            for x, z in outline:
                px, py, pz = shape_vertex(x, t, z)
                row.append(shape.verts.new((px, py * half_width, pz)))
            rows.append(row)
        for near, far in zip(rows, rows[1:]):
            for index in range(len(outline)):
                follower = (index + 1) % len(outline)
                shape.faces.new((near[index], far[index], far[follower], near[follower]))
        shape.faces.new(rows[0])
        shape.faces.new(rows[-1][::-1])

    return finish(add_mesh("loft", build), matter_name, bevel, 5)


def cut(obj, cutter):
    """Retire de `obj` le volume de `cutter`, qui ne se voit plus."""
    modifier = obj.modifiers.new("cut", "BOOLEAN")
    modifier.operation = "DIFFERENCE"
    modifier.object = cutter
    modifier.solver = "EXACT"
    cutter.hide_render = True


def add_light(location, target, size, energy):
    data = bpy.data.lights.new("light", "AREA")
    data.shape = "DISK"
    data.size = size
    data.energy = energy
    obj = bpy.data.objects.new("light", data)
    obj.location = location
    obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(obj)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def use_graphics_card():
    """Calcule sur la carte graphique quand il y en a une : dix fois plus rapide."""
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            preferences.compute_device_type = kind
        except TypeError:
            continue
        preferences.get_devices()
        if any(device.type == kind for device in preferences.devices):
            for device in preferences.devices:
                device.use = device.type == kind
            bpy.context.scene.cycles.device = "GPU"
            return


def measure(right, top):
    """Largeur, hauteur et centre de tout ce qui se voit, dans le plan de la photo, et point le plus bas."""
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    spots = []
    for obj in bpy.context.scene.objects:
        if obj.type in {"MESH", "FONT"} and not obj.hide_render:
            shown = obj.evaluated_get(graph)
            mesh = shown.to_mesh()
            spots += [shown.matrix_world @ vertex.co for vertex in mesh.vertices]
            shown.to_mesh_clear()
    across = [spot.dot(right) for spot in spots]
    along = [spot.dot(top) for spot in spots]
    center = right * (min(across) + max(across)) / 2 + top * (min(along) + max(along)) / 2
    return max(across) - min(across), max(along) - min(along), center, min(spot.z for spot in spots)


def soften_edges(raw_path, path, quality, reach=0.13):
    """Efface l'ombre vers les bords : l'image se pose sur n'importe quel fond, sans cadre visible."""
    image = bpy.data.images.load(raw_path)
    width, height = image.size
    pixels = numpy.empty(width * height * 4, dtype=numpy.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    columns = numpy.minimum(numpy.arange(width), numpy.arange(width)[::-1]) / width
    rows = numpy.minimum(numpy.arange(height), numpy.arange(height)[::-1]) / height
    fade = numpy.clip(numpy.minimum(columns[None, :], rows[:, None]) / reach, 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    is_shadow = pixels[:, :, :3].max(axis=2) < 0.02
    pixels[:, :, 3] *= numpy.where(is_shadow, fade, 1)
    image.pixels.foreach_set(pixels.ravel())
    image.file_format = "WEBP"
    image.save(filepath=path, quality=quality)


def shoot(path, size, azimuth, elevation, margin=1.08, samples=128, quality=74):
    """Photographie la scène : caméra sans perspective, lumière douce, ombre posée au sol."""
    scene = bpy.context.scene
    a, e = math.radians(azimuth), math.radians(elevation)
    direction = Vector((-math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    right = Vector((math.cos(a), -math.sin(a), 0))
    # Tout tient dans l'image, quelle que soit la maquette.
    width, height, target, ground = measure(right, direction.cross(right))
    span = max(width, height * size[0] / size[1]) * margin
    # Chaque maquette repose sur la même ligne, près du bas de l'image.
    room = span * size[1] / size[0] - height
    target += direction.cross(right) * max(0, room / 2 - span * 0.05)

    floor = add_mesh("floor", lambda shape: bmesh.ops.create_grid(shape, size=60))
    floor.location.z = ground - 0.002
    floor.is_shadow_catcher = True

    data = bpy.data.cameras.new("camera")
    data.type = "ORTHO"
    data.ortho_scale = span
    data.clip_end = 400
    camera = bpy.data.objects.new("camera", data)
    camera.location = Vector(target) + direction * 60
    camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(camera)
    scene.camera = camera

    front = Vector((direction.x, direction.y, 0)).normalized()
    up = Vector((0, 0, 1))
    reach = span * 1.1
    center = Vector(target)
    power = reach * reach
    # Une grande source à gauche, un contre-jour qui dessine les bords, un peu de retour à droite.
    add_light(center + (-right * 0.9 + front * 0.7 + up * 1.1) * reach, target, reach * 0.9, 16 * power)
    add_light(center + (right * 0.7 - front * 1.0 + up * 0.8) * reach, target, reach * 0.6, 22 * power)
    add_light(center + (right * 1.1 + front * 0.8 + up * 0.4) * reach, target, reach, 4 * power)

    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    background = world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = linear("#8c8c96")
    background.inputs["Strength"].default_value = 0.22
    scene.world = world

    render = scene.render
    render.engine = "CYCLES"
    use_graphics_card()
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    render.film_transparent = True
    render.resolution_x, render.resolution_y = size
    render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGBA"
    with tempfile.TemporaryDirectory() as folder:
        render.filepath = os.path.join(folder, "raw.png")
        bpy.ops.render.render(write_still=True)
        soften_edges(render.filepath, path, quality)
