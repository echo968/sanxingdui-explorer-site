"""Build an editable Sanxingdui-style relief fridge magnet in Blender.

Run with:
  blender --background --python create_relief_fridge_magnet.py

The file creates a 68 x 76 mm medallion body, rear magnets, one removable
mask subject, optional sun/cloud motifs, and an optional hanging ring. Every
part is kept in a named collection for direct editing and variant export.
The generated form is a design prototype; calibrate dimensions and minimum
feature sizes against the chosen manufacturer's process and a physical sample.
"""

import os
import bpy
from math import radians
from mathutils import Vector


OUT_DIR = os.path.dirname(os.path.abspath(__file__))
BLEND_PATH = os.path.join(OUT_DIR, "sanxingdui_relief_magnet.blend")
GLB_PATH = os.path.join(OUT_DIR, "sanxingdui_relief_magnet.glb")


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection.name != "Collection":
            bpy.data.collections.remove(collection)
    root = bpy.context.scene.collection
    for collection in list(root.children):
        root.children.unlink(collection)


def make_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def move_to_collection(obj, collection):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def material(name, color, metallic=0.0, roughness=0.38):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    principled = mat.node_tree.nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = (*color, 1.0)
    principled.inputs["Metallic"].default_value = metallic
    principled.inputs["Roughness"].default_value = roughness
    return mat


def finish_mesh(obj, name, mat, collection, bevel=0.00025, smooth=True):
    obj.name = name
    move_to_collection(obj, collection)
    obj.data.materials.append(mat)
    if smooth and obj.type == "MESH":
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
    if bevel > 0:
        mod = obj.modifiers.new("圆润倒角 · 可按工艺调整", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        normal = obj.modifiers.new("加权法线", "WEIGHTED_NORMAL")
        normal.keep_sharp = True
    return obj


def add_uv_sphere(name, location, scale, mat, collection, segments=40, rings=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, location=location)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(obj, name, mat, collection, bevel=0, smooth=True)


def add_curve(name, points, radius, mat, collection, cyclic=False, resolution=12):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 24
    curve.bevel_depth = radius
    curve.bevel_resolution = 4
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for item, point in zip(spline.points, points):
        item.co = (*point, 1)
    spline.use_cyclic_u = cyclic
    obj = bpy.data.objects.new(name, curve)
    collection.objects.link(obj)
    curve.materials.append(mat)
    return obj


def add_torus(name, location, major, minor, mat, collection, scale=(1, 1, 1), rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=64, minor_segments=16, location=location,
        major_radius=major, minor_radius=minor,
        rotation=rotation,
    )
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(obj, name, mat, collection, bevel=0, smooth=True)


def add_cylinder(name, location, radius, depth, mat, collection, vertices=64, bevel=0.0002):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    return finish_mesh(bpy.context.object, name, mat, collection, bevel=bevel, smooth=True)


def configure_scene():
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "MILLIMETERS"
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 1100
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world.color = (0.045, 0.05, 0.045)
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = os.path.join(OUT_DIR, "sanxingdui_relief_magnet_preview.png")


def build():
    clear_scene()
    configure_scene()
    base = make_collection("00 底模 | 68×76×5 mm")
    subject = make_collection("10 可替换主体 | 纵目面具")
    motifs = make_collection("20 可替换纹样 | 日轮与云雷纹")
    accessories = make_collection("30 可选配件 | 悬挂环")
    hardware = make_collection("90 背面结构 | 双磁铁")

    bronze = material("青铜 | 暖褐金属", (0.31, 0.205, 0.105), 0.72, 0.3)
    patina = material("青铜绿 | 浮雕主体", (0.105, 0.255, 0.205), 0.42, 0.34)
    gold = material("鎏金 | 高点与边线", (0.72, 0.46, 0.15), 0.78, 0.24)
    dark = material("深色珐琅 | 眼部", (0.035, 0.075, 0.062), 0.34, 0.2)
    magnet = material("磁铁 | 背面黑色", (0.055, 0.06, 0.058), 0.08, 0.7)

    # Standard rounded oval medallion: diameter 68 x 76 mm, 5 mm thick.
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=0.034, depth=0.005, location=(0, 0, 0))
    body = bpy.context.object
    body.scale.y = 1.12
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish_mesh(body, "BASE_标准椭圆底座_68x76x5mm", bronze, base, bevel=0.0012, smooth=False)

    # Thin raised rim, made separately so a user can recolor or remove it.
    add_torus("RIM_鎏金外圈", (0, 0, 0.0028), 0.0302, 0.00065, gold, base, scale=(1, 1.12, 1))

    # Rear hardware is separate, editable, and deliberately visible in back view.
    for index, x in enumerate((-0.011, 0.011), 1):
        add_cylinder(f"MAGNET_{index}_直径10mm", (x, -0.003, -0.0030), 0.005, 0.0015, magnet, hardware, bevel=0.00035)

    # Raised face plate and cheek forms. Front of the product is +Z.
    add_uv_sphere("SUBJECT_面具主浮雕", (0, 0.001, 0.0057), (0.022, 0.026, 0.0040), patina, subject)
    add_uv_sphere("SUBJECT_额部冠饰", (0, 0.019, 0.0090), (0.011, 0.008, 0.0027), gold, subject)
    add_uv_sphere("SUBJECT_鼻梁", (0, -0.002, 0.0102), (0.0044, 0.0135, 0.0038), gold, subject)
    add_uv_sphere("SUBJECT_鼻尖", (0, -0.013, 0.0102), (0.0060, 0.0040, 0.0025), patina, subject)
    for side, label in ((-1, "左"), (1, "右")):
        x = side * 0.0112
        add_uv_sphere(f"SUBJECT_{label}颧骨", (side * 0.014, -0.008, 0.0082), (0.0080, 0.0080, 0.0030), patina, subject)
        add_torus(f"SUBJECT_{label}眼眶浮雕", (x, 0.007, 0.0097), 0.0060, 0.00125, gold, subject, scale=(1, 1.16, 1))
        add_uv_sphere(f"SUBJECT_{label}深色眼芯", (x, 0.007, 0.0092), (0.0043, 0.0048, 0.00125), dark, subject)
        add_uv_sphere(f"SUBJECT_{label}瞳点", (x, 0.007, 0.0104), (0.00155, 0.0018, 0.00075), gold, subject)
        brow = [
            (side * 0.004, 0.014, 0.0100),
            (side * 0.010, 0.017, 0.0120),
            (side * 0.018, 0.016, 0.0100),
            (side * 0.025, 0.010, 0.0075),
        ]
        add_curve(f"SUBJECT_{label}上扬眉脊", brow, 0.00155, gold, subject)
        ear = [
            (side * 0.021, 0.002, 0.0080),
            (side * 0.028, 0.009, 0.0090),
            (side * 0.032, 0.021, 0.0085),
            (side * 0.031, 0.032, 0.0065),
        ]
        add_curve(f"SUBJECT_{label}纵目外伸弧", ear, 0.0017, patina, subject)
        add_uv_sphere(f"SUBJECT_{label}纵目端珠", ear[-1], (0.0020, 0.0020, 0.0017), gold, subject)

    mouth_points = [(-0.009, -0.020, 0.0088), (-0.004, -0.022, 0.0097), (0, -0.0225, 0.0100), (0.004, -0.022, 0.0097), (0.009, -0.020, 0.0088)]
    add_curve("SUBJECT_弧形口线", mouth_points, 0.0008, dark, subject)
    add_curve("SUBJECT_口沿鎏金下唇", [(x, y - 0.0024, z) for x, y, z in mouth_points], 0.00065, gold, subject)

    # Interchangeable sun ring and cloud bands remain independent mesh objects.
    add_torus("MOTIF_日轮外环_可隐藏", (0, 0.025, 0.0073), 0.0052, 0.00075, gold, motifs)
    for index in range(8):
        angle = index * 45
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.025, 0.0070))
        ray = bpy.context.object
        ray.name = f"MOTIF_日轮短芒_{index + 1:02d}"
        ray.dimensions = (0.0011, 0.0032, 0.0010)
        ray.rotation_euler.z = radians(angle)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        finish_mesh(ray, ray.name, gold, motifs, bevel=0.0004)
    for side, label in ((-1, "左"), (1, "右")):
        pts = [
            (side * 0.022, -0.018, 0.0068),
            (side * 0.027, -0.016, 0.0078),
            (side * 0.030, -0.012, 0.0082),
            (side * 0.027, -0.009, 0.0078),
            (side * 0.022, -0.011, 0.0068),
        ]
        add_curve(f"MOTIF_{label}云雷卷纹_可隐藏", pts, 0.0007, gold, motifs)

    # Optional hanging ring is a separate accessory. Hide the collection for a plain magnet.
    add_torus("ACCESSORY_顶部挂环_可隐藏", (0, 0.036, 0.0045), 0.0044, 0.00085, gold, accessories)
    add_uv_sphere("ACCESSORY_挂环连接珠", (0, 0.032, 0.0046), (0.0020, 0.0023, 0.0016), gold, accessories)

    # Place a useful three-quarter camera and soft studio lights in a separate collection.
    studio = make_collection("99 展示灯光与相机")
    bpy.ops.object.camera_add(location=(0.105, -0.125, 0.145))
    camera = move_to_collection(bpy.context.object, studio)
    camera.name = "展示相机_三分之四视角"
    camera.rotation_euler = (Vector((0, 0, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 0.12
    bpy.context.scene.camera = camera

    def area_light(name, location, power, size, color):
        bpy.ops.object.light_add(type="AREA", location=location)
        light = move_to_collection(bpy.context.object, studio)
        light.name = name
        light.data.energy = power
        light.data.shape = "DISK"
        light.data.size = size
        light.data.color = color
        light.rotation_euler = (Vector((0, 0, 0)) - light.location).to_track_quat("-Z", "Y").to_euler()

    area_light("主光_暖色柔光", (0.02, -0.06, 0.12), 18, 0.09, (1.0, 0.83, 0.62))
    area_light("轮廓光_青绿色", (-0.07, 0.02, 0.07), 10, 0.07, (0.48, 0.72, 0.62))
    area_light("补光_正面", (0.07, 0.06, 0.09), 8, 0.08, (1.0, 0.94, 0.80))

    scene = bpy.context.scene
    scene.camera.data.lens = 55
    # Set the 3D cursor at the model center and select the base for immediate editing.
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    bpy.ops.export_scene.gltf(filepath=GLB_PATH, export_format="GLB", export_apply=True)
    print(f"Saved editable Blender file: {BLEND_PATH}")
    print(f"Exported web preview model: {GLB_PATH}")


if __name__ == "__main__":
    build()
