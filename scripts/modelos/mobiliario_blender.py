"""Modela en Blender el semáforo y el poste de luz de la ciudad 3D.

Uso (Blender 4.2 o posterior, sin abrir la ventana):
    blender --background --python scripts/modelos/mobiliario_blender.py -- frontend/assets/modelos

Genera semaforo.glb (poste con brazo sobre la calzada, caja de tres luces y una caja baja en el
poste) y poste.glb (luminaria de 7,5 m). En los dos el brazo sale hacia -X y las luces del semáforo
miran hacia -Y de Blender. Las luces usan materiales con nombre (LuzRoja, LuzAmarilla, LuzVerde,
Foco) para que la aplicación las encienda y las apague.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ARGUMENTOS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
CARPETA = ARGUMENTOS[0] if ARGUMENTOS else "."
VISTA_PREVIA = ARGUMENTOS[1] if len(ARGUMENTOS) > 1 else None

MATERIALES = {
    "Poste": ((0.34, 0.37, 0.38), 0.55, 0.6),
    "Caja": ((0.04, 0.04, 0.045), 0.6, 0.0),
    "Borde": ((0.93, 0.74, 0.10), 0.6, 0.0),
    "LuzRoja": ((1.0, 0.16, 0.12), 0.3, 0.0),
    "LuzAmarilla": ((1.0, 0.76, 0.10), 0.3, 0.0),
    "LuzVerde": ((0.15, 0.88, 0.42), 0.3, 0.0),
    "Foco": ((1.0, 0.94, 0.75), 0.3, 0.0),
}
INDICE = {nombre: n for n, nombre in enumerate(MATERIALES)}


def crear_materiales():
    lista = []
    for nombre, (color, rugosidad, metalico) in MATERIALES.items():
        m = bpy.data.materials.new(nombre)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = rugosidad
        bsdf.inputs["Metallic"].default_value = metalico
        m.diffuse_color = (*color, 1)
        lista.append(m)
    return lista


def pintar(vertices, material):
    for cara in {f for v in vertices for f in v.link_faces}:
        cara.material_index = INDICE[material]


def tubo(bm, desde, hasta, radio_a, radio_b, material, lados=12):
    """Cilindro (o cono truncado) entre dos puntos."""
    a, b = Vector(desde), Vector(hasta)
    giro = (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    matriz = Matrix.Translation((a + b) / 2) @ giro
    pintar(bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=lados, radius1=radio_a, radius2=radio_b,
                                 depth=(b - a).length, matrix=matriz)["verts"], material)


def caja(bm, centro, medidas, material, bisel=0.0):
    nuevos = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(centro) @ Matrix.Diagonal((*medidas, 1)))["verts"]
    if bisel:
        aristas = list({e for v in nuevos for e in v.link_edges})
        nuevos = bmesh.ops.bevel(bm, geom=aristas, offset=bisel, segments=2, profile=0.5, affect="EDGES")["verts"]
    pintar(nuevos, material)


def caja_de_luces(bm, x, y, z, escala=1.0):
    """Caja negra con borde amarillo y tres luces que miran hacia -Y."""
    alto, ancho, fondo = 1.08 * escala, 0.38 * escala, 0.26 * escala
    caja(bm, (x, y + 0.02, z), (ancho + 0.12 * escala, 0.03, alto + 0.12 * escala), "Borde")
    caja(bm, (x, y - fondo / 2, z), (ancho, fondo, alto), "Caja", 0.025 * escala)
    for n, material in enumerate(("LuzRoja", "LuzAmarilla", "LuzVerde")):
        centro = Vector((x, y - fondo - 0.005, z + (1 - n) * 0.33 * escala))
        tubo(bm, centro + Vector((0, 0.03, 0)), centro - Vector((0, 0.02, 0)), 0.125 * escala, 0.125 * escala, material, 16)
        caja(bm, centro + Vector((0, -0.07 * escala, 0.14 * escala)), (0.30 * escala, 0.16 * escala, 0.025), "Caja")   # visera


def objeto(nombre, bm):
    malla = bpy.data.meshes.new(nombre)
    bm.normal_update()
    bm.to_mesh(malla)
    bm.free()
    for poligono in malla.polygons:
        poligono.use_smooth = False
    for m in crear_materiales():
        malla.materials.append(m)
    obj = bpy.data.objects.new(nombre, malla)
    bpy.context.scene.collection.objects.link(obj)
    suave = obj.modifiers.new("Normales", "WEIGHTED_NORMAL")
    suave.keep_sharp = False
    for poligono in malla.polygons:
        poligono.use_smooth = True
    return obj


def semaforo():
    bm = bmesh.new()
    tubo(bm, (0, 0, 0), (0, 0, 0.45), 0.17, 0.13, "Poste")
    tubo(bm, (0, 0, 0.45), (0, 0, 5.75), 0.095, 0.075, "Poste")
    tubo(bm, (0.15, 0, 5.50), (-3.55, 0, 5.62), 0.065, 0.05, "Poste")          # brazo sobre la calzada
    tubo(bm, (0, 0, 4.7), (-1.1, 0, 5.53), 0.03, 0.03, "Poste", 8)             # tirante
    caja_de_luces(bm, -3.15, -0.06, 5.02)
    caja_de_luces(bm, 0.0, -0.10, 3.05, 0.8)                                   # caja baja, a la vista del peatón
    objeto("semaforo", bm)


def poste():
    bm = bmesh.new()
    tubo(bm, (0, 0, 0), (0, 0, 0.55), 0.16, 0.12, "Poste")
    tubo(bm, (0, 0, 0.55), (0, 0, 7.3), 0.10, 0.065, "Poste")
    # brazo curvo en tres tramos
    puntos = [(0, 0, 7.25), (-0.55, 0, 7.72), (-1.25, 0, 7.92), (-1.9, 0, 7.95)]
    for a, b in zip(puntos, puntos[1:]):
        tubo(bm, a, b, 0.05, 0.05, "Poste", 10)
    caja(bm, (-2.25, 0, 7.93), (0.85, 0.30, 0.13), "Caja", 0.04)                # luminaria
    caja(bm, (-2.28, 0, 7.855), (0.62, 0.22, 0.03), "Foco")
    objeto("poste", bm)


def exportar(nombre):
    ruta = os.path.join(CARPETA, nombre)
    bpy.ops.export_scene.gltf(filepath=ruta, export_format="GLB", export_apply=True, export_yup=True,
                              export_animations=False, export_cameras=False, export_lights=False)
    grafo = bpy.context.evaluated_depsgraph_get()
    triangulos = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH"
                     for p in o.evaluated_get(grafo).to_mesh().polygons)
    print(f"MOBILIARIO_LISTO {ruta} · {triangulos} triángulos")


def vista_previa(archivo, camara_en, mira_a):
    escena = bpy.context.scene
    camara = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
    escena.collection.objects.link(camara)
    camara.location = camara_en
    camara.rotation_euler = (Vector(mira_a) - Vector(camara_en)).to_track_quat("-Z", "Y").to_euler()
    escena.camera = camara
    escena.render.engine = "BLENDER_WORKBENCH"
    escena.display.shading.light = "STUDIO"
    escena.display.shading.color_type = "MATERIAL"
    escena.render.resolution_x, escena.render.resolution_y = 700, 800
    escena.render.filepath = archivo
    bpy.ops.render.render(write_still=True)


for nombre, modelar, camara_en, mira_a in (
    ("semaforo.glb", semaforo, (-6.5, -9.0, 5.0), (-1.6, 0, 3.6)),
    ("poste.glb", poste, (-7.0, -10.0, 6.0), (-1.0, 0, 4.4)),
):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    modelar()
    exportar(nombre)
    if VISTA_PREVIA:
        vista_previa(os.path.join(VISTA_PREVIA, nombre.replace(".glb", ".png")), camara_en, mira_a)
