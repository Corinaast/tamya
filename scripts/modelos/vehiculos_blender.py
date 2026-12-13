"""Modela en Blender el carro y el bus de la ciudad 3D y los exporta a frontend/assets/modelos.

Uso (Blender 4.2 o posterior, sin abrir la ventana):
    blender --background --python scripts/modelos/vehiculos_blender.py -- frontend/assets/modelos

Genera carro.glb (sedán de 4,3 m; con el letrero del techo sirve de taxi) y bus.glb (bus urbano de
10,6 m). El frente mira hacia -Y de Blender, que al exportar queda como +Z en la ciudad. Cada parte
usa un material con nombre (Carroceria, Vidrio, Llanta...) para que la aplicación pinte solo la
carrocería del color de cada vehículo.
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
    # nombre: (color, rugosidad, metálico, emisión)
    "Carroceria": ((0.80, 0.80, 0.80), 0.35, 0.3, 0.0),
    "Vidrio": ((0.05, 0.08, 0.11), 0.08, 0.0, 0.0),
    "Llanta": ((0.03, 0.03, 0.035), 0.9, 0.0, 0.0),
    "Aro": ((0.62, 0.64, 0.67), 0.3, 0.8, 0.0),
    "Plastico": ((0.07, 0.07, 0.08), 0.6, 0.0, 0.0),
    "LuzDelantera": ((1.0, 0.95, 0.75), 0.2, 0.0, 1.5),
    "LuzTrasera": ((0.85, 0.06, 0.05), 0.3, 0.0, 0.8),
    "Franja": ((0.95, 0.95, 0.95), 0.5, 0.0, 0.0),
    "Letrero": ((1.0, 0.93, 0.45), 0.4, 0.0, 0.6),
}
INDICE = {nombre: n for n, nombre in enumerate(MATERIALES)}


def crear_materiales():
    lista = []
    for nombre, (color, rugosidad, metalico, emision) in MATERIALES.items():
        m = bpy.data.materials.new(nombre)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = rugosidad
        bsdf.inputs["Metallic"].default_value = metalico
        if emision:
            bsdf.inputs["Emission Color"].default_value = (*color, 1)
            bsdf.inputs["Emission Strength"].default_value = emision
        m.diffuse_color = (*color, 1)
        lista.append(m)
    return lista


def objeto(nombre, bm, materiales, suave=True):
    malla = bpy.data.meshes.new(nombre)
    bm.normal_update()
    bm.to_mesh(malla)
    bm.free()
    for poligono in malla.polygons:
        poligono.use_smooth = suave
    for m in materiales:
        malla.materials.append(m)
    obj = bpy.data.objects.new(nombre, malla)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def caja(bm, centro, medidas, material, bisel=0.0):
    """Caja con las medidas dadas (x, y, z); con bisel, las aristas quedan redondeadas."""
    nuevos = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(centro) @ Matrix.Diagonal((*medidas, 1)))["verts"]
    caras = {f for v in nuevos for f in v.link_faces}
    if bisel:
        aristas = list({e for f in caras for e in f.edges})
        resultado = bmesh.ops.bevel(bm, geom=aristas, offset=bisel, segments=3, profile=0.5, affect="EDGES")
        caras = {f for v in resultado["verts"] for f in v.link_faces} | {f for f in resultado["faces"]}
    for cara in caras:
        cara.material_index = INDICE[material]


def rueda(bm, x, y, radio, ancho):
    lado = 1 if x > 0 else -1
    giro = Matrix.Rotation(math.pi / 2, 4, "Y")
    for r, grosor, material, corrimiento in ((radio, ancho, "Llanta", 0.0), (radio * 0.58, 0.04, "Aro", lado * (ancho / 2 + 0.005))):
        nuevos = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=20, radius1=r, radius2=r, depth=grosor,
                                       matrix=Matrix.Translation((x + corrimiento, y, radio)) @ giro)["verts"]
        for cara in {f for v in nuevos for f in v.link_faces}:
            cara.material_index = INDICE[material]


# ---------------------------------------------------------------- carro
# Cortes a lo largo del carro, del frente (-Y) a la cola: (y, medio ancho, altura del capó o la cajuela,
# altura del techo o None donde no hay cabina)
CORTES = [
    (-2.15, 0.66, 0.60, None), (-2.06, 0.82, 0.70, None), (-1.45, 0.88, 0.80, None), (-0.78, 0.89, 0.90, None),
    (-0.10, 0.89, 0.93, 1.42), (0.55, 0.89, 0.94, 1.44), (1.08, 0.89, 0.94, 1.40),
    (1.62, 0.88, 0.95, None), (2.04, 0.84, 0.90, None), (2.15, 0.70, 0.78, None),
]
PISO = 0.27
MEDIA_CABINA = 0.66


def perfil(ancho, capo, techo):
    """Medio contorno de un corte, de abajo al centro del techo. El punto 4 es la línea de las ventanas."""
    puntos = [(0.0, PISO), (ancho * 0.93, PISO), (ancho, PISO + 0.16), (ancho, capo - 0.14), (ancho * 0.97, capo)]
    if techo is None:
        puntos += [(ancho * 0.80, capo + 0.015), (ancho * 0.45, capo + 0.03), (0.0, capo + 0.035)]
    else:
        puntos += [(MEDIA_CABINA * 1.06, techo - 0.10), (MEDIA_CABINA * 0.80, techo), (0.0, techo + 0.02)]
    return puntos


def carro():
    bm = bmesh.new()
    anillos = []
    for y, ancho, capo, techo in CORTES:
        mitad = perfil(ancho, capo, techo)
        contorno = mitad + [(-x, z) for x, z in reversed(mitad[1:-1])]
        anillos.append([bm.verts.new((x, y, z)) for x, z in contorno])
    total = len(anillos[0])
    franjas_altas = {4, 5, 6, 7, 8, 9}          # de la línea de ventanas al techo, a los dos lados
    franjas_laterales = {4, 9}
    for n in range(len(anillos) - 1):
        cabina_a, cabina_b = CORTES[n][3] is not None, CORTES[n + 1][3] is not None
        for k in range(total):
            s = (k + 1) % total
            cara = bm.faces.new((anillos[n][k], anillos[n + 1][k], anillos[n + 1][s], anillos[n][s]))
            parabrisas = k in franjas_altas and cabina_a != cabina_b      # vidrio delantero y trasero
            ventana = k in franjas_laterales and cabina_a and cabina_b
            cara.material_index = INDICE["Vidrio" if parabrisas or ventana else "Carroceria"]
    bm.faces.new(anillos[0]).material_index = INDICE["Carroceria"]
    bm.faces.new(reversed(anillos[-1])).material_index = INDICE["Carroceria"]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    cuerpo = objeto("carro", bm, crear_materiales())
    suavizado = cuerpo.modifiers.new("Suavizado", "SUBSURF")
    suavizado.levels = 1

    bm = bmesh.new()
    for x in (-0.79, 0.79):
        for y in (-1.33, 1.30):
            rueda(bm, x, y, 0.33, 0.22)
        caja(bm, (x * 0.70, -2.16, 0.66), (0.34, 0.06, 0.12), "LuzDelantera", 0.02)
        caja(bm, (x * 0.72, 2.15, 0.80), (0.32, 0.06, 0.11), "LuzTrasera", 0.02)
        caja(bm, (x * 1.20, -0.22, 1.02), (0.16, 0.07, 0.10), "Plastico", 0.02)       # retrovisor
    caja(bm, (0, -2.17, 0.50), (0.78, 0.05, 0.16), "Plastico", 0.015)                 # parrilla
    caja(bm, (0, -2.13, 0.36), (1.50, 0.16, 0.14), "Plastico", 0.03)                  # parachoques
    caja(bm, (0, 2.14, 0.40), (1.52, 0.14, 0.16), "Plastico", 0.03)
    objeto("carro_detalles", bm, list(bpy.data.materials), suave=False)

    bm = bmesh.new()
    caja(bm, (0, 0.45, 1.535), (0.40, 0.15, 0.13), "Letrero", 0.02)
    objeto("letrero_taxi", bm, list(bpy.data.materials), suave=False)


# ---------------------------------------------------------------- bus
def bus():
    largo, ancho, alto, piso = 10.6, 2.5, 3.1, 0.42
    bm = bmesh.new()
    caja(bm, (0, 0, piso + (alto - piso) / 2), (ancho, largo, alto - piso), "Carroceria", 0.16)
    caja(bm, (0, 0, 1.22), (ancho + 0.03, largo * 0.97, 0.16), "Franja")
    caja(bm, (0, 0.2, alto + 0.05), (ancho * 0.7, largo * 0.55, 0.12), "Franja", 0.03)      # aire acondicionado
    # ventanas corridas a los dos lados, parabrisas y vidrio trasero
    for x in (-1, 1):
        caja(bm, (x * (ancho / 2 + 0.005), 0.35, 2.12), (0.03, largo * 0.80, 0.92), "Vidrio")
        if x == -1:                                                                          # puertas, al lado de la acera
            for y in (-4.45, 0.70):
                caja(bm, (x * (ancho / 2 + 0.012), y, 1.46), (0.03, 1.05, 1.72), "Vidrio")
        for y in (-2.95, 3.30):
            rueda(bm, x * (ancho / 2 - 0.16), y, 0.50, 0.30)
        caja(bm, (x * 0.88, -largo / 2 - 0.01, 0.82), (0.42, 0.05, 0.16), "LuzDelantera", 0.02)
        caja(bm, (x * 0.95, largo / 2 + 0.01, 1.05), (0.26, 0.05, 0.36), "LuzTrasera", 0.02)
        caja(bm, (x * (ancho / 2 + 0.16), -largo / 2 + 0.25, 2.35), (0.10, 0.10, 0.34), "Plastico", 0.02)   # retrovisores
    caja(bm, (0, -largo / 2 - 0.005, 2.02), (ancho * 0.90, 0.04, 1.30), "Vidrio")
    caja(bm, (0, -largo / 2 - 0.012, 2.84), (ancho * 0.62, 0.04, 0.24), "Letrero")              # rótulo de la ruta
    caja(bm, (0, largo / 2 + 0.005, 2.25), (ancho * 0.80, 0.04, 0.78), "Vidrio")
    caja(bm, (0, -largo / 2 - 0.03, 0.50), (ancho * 0.98, 0.14, 0.26), "Plastico", 0.03)
    caja(bm, (0, largo / 2 + 0.03, 0.50), (ancho * 0.98, 0.14, 0.26), "Plastico", 0.03)
    cuerpo = objeto("bus", bm, crear_materiales(), suave=True)
    normales = cuerpo.modifiers.new("Normales", "WEIGHTED_NORMAL")     # caras planas lisas y biseles suaves
    normales.keep_sharp = False


def exportar(nombre):
    ruta = os.path.join(CARPETA, nombre)
    bpy.ops.export_scene.gltf(filepath=ruta, export_format="GLB", export_apply=True, export_yup=True,
                              export_animations=False, export_cameras=False, export_lights=False)
    grafo = bpy.context.evaluated_depsgraph_get()
    triangulos = 0
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        malla = o.evaluated_get(grafo).to_mesh()
        triangulos += sum(len(p.vertices) - 2 for p in malla.polygons)
    print(f"VEHICULO_LISTO {ruta} · {triangulos} triángulos")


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
    escena.display.shading.show_shadows = True
    escena.render.resolution_x, escena.render.resolution_y = 900, 560
    escena.render.filepath = archivo
    bpy.ops.render.render(write_still=True)


for nombre, modelar, camara_en, mira_a in (
    ("carro.glb", carro, (4.6, -6.2, 2.6), (0, 0, 0.7)),
    ("bus.glb", bus, (9.5, -13.0, 5.2), (0, 0, 1.5)),
):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    modelar()
    exportar(nombre)
    if VISTA_PREVIA:
        vista_previa(os.path.join(VISTA_PREVIA, nombre.replace(".glb", ".png")), camara_en, mira_a)
