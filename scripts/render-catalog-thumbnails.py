"""Studio-render catalog models, preserving the glTF materials and textures."""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector


# The GLTF importer maps its +Z/front to Blender -Y. Some legacy assets
# face another direction, and very flat objects benefit from a steeper angle.
ANGLES = {
    "bed": (30, 36),
    "washed-rug": (7, 83),
    "picture-frame": (189, 8),
    "gallery-abstract": (9, 10),
    "pleated-curtains": (13, 12),
    "picture-ledge": (15, 19),
    "blanket-ladder": (26, 18),
    "tube-light": (18, 51),
    "compact-led-tube": (16, 52),
    "twin-led-tube": (17, 62),
    "diffused-led-tube": (15, 52),
    "countertop-stand-mixer": (42, 24),
    "heated-towel-ladder": (15, 18),
    "frameless-corner-shower": (30, 20),
}


# Ceiling fixture previews show the underside you see from the room.
BOTTOM_VIEW = {"compact-led-tube", "twin-led-tube", "diffused-led-tube"}


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def area(scene, name, location, energy, size, color):
    bulb = bpy.data.lights.new(name, "AREA")
    bulb.energy = energy
    bulb.shape = "DISK"
    bulb.size = size
    bulb.color = color
    obj = bpy.data.objects.new(name, bulb)
    scene.collection.objects.link(obj)
    obj.location = location
    aim(obj, (0, 0, 0.30))


def corners(objects):
    return [obj.matrix_world @ Vector(corner) for obj in objects for corner in obj.bound_box]


def axes(points):
    return [(min(p[axis] for p in points), max(p[axis] for p in points)) for axis in range(3)]


def thumbnail(asset, destination):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 6
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.transparent_max_bounces = 14
    scene.render.resolution_x = scene.render.resolution_y = 192
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"

    bpy.ops.import_scene.gltf(filepath=asset["file"])
    imported = list(scene.objects)
    meshes = [obj for obj in imported if obj.type == "MESH"]
    if not meshes:
        raise ValueError(f'{asset["id"]} has no geometry.')
    placement = bpy.data.objects.new("Catalog normalization", None)
    scene.collection.objects.link(placement)
    for obj in imported:
        if obj.parent is None:
            obj.parent = placement
    if asset["id"] in BOTTOM_VIEW:
        placement.rotation_euler.x = math.pi
    bpy.context.view_layer.update()
    points = corners(meshes)
    intervals = axes(points)
    scale = 1 / max(high - low for low, high in intervals)
    placement.scale = (scale, scale, scale)
    placement.location = Vector((-(intervals[0][0] + intervals[0][1]) / 2,
                                 -(intervals[1][0] + intervals[1][1]) / 2,
                                 -intervals[2][0])) * scale
    bpy.context.view_layer.update()

    world = bpy.data.worlds.new("Soft studio fill")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.71, 0.79, 0.92, 1)
    bg.inputs["Strength"].default_value = 0.34
    scene.world = world
    area(scene, "Large warm key", (-1.65, -2.3, 2.8), 185, 2.4, (1.0, 0.94, 0.87))
    area(scene, "Clean side softbox", (2.1, -0.65, 1.65), 115, 1.65, (0.83, 0.91, 1.0))
    area(scene, "Rim and separation", (0.0, 1.6, 2.3), 155, 1.75, (1.0, 0.97, 0.92))

    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.008))
    floor = bpy.context.object
    surface = bpy.data.materials.new("Matte blue-gray studio surface")
    surface.use_nodes = True
    shader = surface.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (0.46, 0.53, 0.62, 1)
    shader.inputs["Roughness"].default_value = 0.76
    floor.data.materials.append(surface)

    camera_data = bpy.data.cameras.new("Catalog camera")
    camera = bpy.data.objects.new("Catalog camera", camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera_data.type = "ORTHO"
    camera_data.clip_end = 100
    yaw, elevation = map(math.radians, ANGLES.get(asset["id"], (28, 27)))
    direction = Vector((math.sin(yaw)*math.cos(elevation),
                       -math.cos(yaw)*math.cos(elevation), math.sin(elevation)))
    camera.location = direction * 4
    aim(camera, (0, 0, 0))
    rotation = camera.rotation_euler.to_quaternion()
    right = rotation @ Vector((1, 0, 0))
    up = rotation @ Vector((0, 1, 0))
    points = corners(meshes)
    horizontal = [point.dot(right) for point in points]
    vertical = [point.dot(up) for point in points]
    frame = max(max(horizontal) - min(horizontal), max(vertical) - min(vertical))
    camera_data.ortho_scale = frame * 1.17
    camera.location += right * ((max(horizontal) + min(horizontal)) / 2)
    camera.location += up * ((max(vertical) + min(vertical)) / 2 - frame * 0.015)
    scene.render.filepath = str(destination)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    manifest, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
    for asset in json.loads(manifest.read_text()):
        print(f'Rendering catalog thumbnail: {asset["id"]}', flush=True)
        thumbnail(asset, output / f'{asset["id"]}.png')
