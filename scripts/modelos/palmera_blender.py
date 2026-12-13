"""Modela la palmera de la ciudad 3D en Blender y la exporta a frontend/assets/modelos/palmera.glb.

Uso (Blender 4.2 o posterior, sin abrir la ventana):
    blender --background --python scripts/modelos/palmera_blender.py -- frontend/assets/modelos/palmera.glb

Es una palmera real de unos 8 metros, como las del centro de Santo Domingo: tronco gris con
anillos y base ensanchada, capitel verde y una copa de hojas pinnadas que se curvan con su peso.
Los colores van pintados en los vértices para que el archivo no necesite imágenes.
"""
import math
import random
import sys

import bmesh
import bpy
from mathutils import Vector

SALIDA = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "palmera.glb"
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)

ALTO_TRONCO = 7.4
LADOS = 9
ANILLOS = 20


def material(nombre, doble_cara, rugosidad):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rugosidad
    color = m.node_tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Col"
    m.node_tree.links.new(color.outputs["Color"], bsdf.inputs["Base Color"])
    m.use_backface_culling = not doble_cara
    return m


def objeto(nombre, bm, mat, suave):
    malla = bpy.data.meshes.new(nombre)
    bm.normal_update()
    bm.to_mesh(malla)
    bm.free()
    for poligono in malla.polygons:
        poligono.use_smooth = suave
    malla.color_attributes.active_color = malla.color_attributes["Col"]
    malla.color_attributes.render_color_index = malla.color_attributes.find("Col")
    malla.materials.append(mat)
    obj = bpy.data.objects.new(nombre, malla)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def pintar(cara, capa, colores):
    for vuelta, color in zip(cara.loops, colores):
        vuelta[capa] = (*color, 1.0)


def mezclar(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


# ---------------------------------------------------------------- tronco y capitel
def eje_tronco(t):
    """Centro del tronco a la altura relativa t: sube con una curva suave, como las palmeras reales."""
    return Vector((0.55 * t * t, 0.12 * math.sin(t * 2.2), ALTO_TRONCO * t))


def radio_tronco(t):
    base = 0.17 + 0.20 * math.exp(-t * 9)          # base ensanchada
    return base - 0.035 * t


def tronco():
    bm = bmesh.new()
    capa = bm.loops.layers.color.new("Col")
    gris, gris_oscuro, musgo = (0.50, 0.46, 0.40), (0.33, 0.29, 0.25), (0.36, 0.40, 0.28)
    anillos, tonos = [], []
    for n in range(ANILLOS + 1):
        t = n / ANILLOS
        centro = eje_tronco(t)
        cicatriz = n % 2 == 1                        # anillos que dejan las hojas caídas
        radio = radio_tronco(t) * (1.07 if cicatriz else 1.0)
        tono = mezclar(gris_oscuro if cicatriz else gris, musgo, 0.35 * max(0.0, 1 - t * 3))
        tonos.append(mezclar(tono, (1, 1, 1), random.uniform(-0.04, 0.05)))
        anillos.append([bm.verts.new(centro + Vector((math.cos(a) * radio, math.sin(a) * radio, 0)))
                        for a in (2 * math.pi * k / LADOS for k in range(LADOS))])
    # capitel verde y liso entre el tronco y las hojas
    verde, verde_claro = (0.30, 0.45, 0.16), (0.47, 0.58, 0.22)
    cima = eje_tronco(1)
    for paso, (alto, radio) in enumerate([(0.0, 0.19), (0.45, 0.17), (0.95, 0.11), (1.15, 0.03)]):
        centro = cima + Vector((0.02 * alto, 0, alto))
        tonos.append(mezclar(verde, verde_claro, paso / 3))
        anillos.append([bm.verts.new(centro + Vector((math.cos(a) * radio, math.sin(a) * radio, 0)))
                        for a in (2 * math.pi * k / LADOS for k in range(LADOS))])
    for n in range(len(anillos) - 1):
        for k in range(LADOS):
            s = (k + 1) % LADOS
            cara = bm.faces.new((anillos[n][k], anillos[n][s], anillos[n + 1][s], anillos[n + 1][k]))
            pintar(cara, capa, (tonos[n], tonos[n], tonos[n + 1], tonos[n + 1]))
    return objeto("tronco", bm, material("Tronco", False, 0.9), True)


# ---------------------------------------------------------------- hojas
def hoja(bm, capa, origen, azimut, inclinacion, caida, largo, seca):
    """Hoja pinnada: un raquis que se curva hacia abajo y foliolos a los dos lados."""
    adelante = Vector((math.cos(azimut), math.sin(azimut), 0))
    costado = Vector((-math.sin(azimut), math.cos(azimut), 0))
    arriba = Vector((0, 0, 1))
    verde_base, verde_punta = (0.13, 0.33, 0.09), (0.35, 0.55, 0.15)
    pajizo = (0.62, 0.52, 0.24)
    nervio = (0.52, 0.60, 0.26)
    pasos = 11
    puntos, direcciones = [origen.copy()], []
    for n in range(pasos):
        s = n / pasos
        angulo = inclinacion + caida * s ** 1.4      # ángulo respecto a la vertical
        direccion = adelante * math.sin(angulo) + arriba * math.cos(angulo)
        direcciones.append(direccion)
        puntos.append(puntos[-1] + direccion * (largo / pasos))
    direcciones.append(direcciones[-1])

    def tono(s, extra=0.0):
        color = mezclar(verde_base, verde_punta, min(1.0, s * 0.8 + extra))
        return mezclar(color, pajizo, seca)

    for n in range(pasos):
        s0, s1 = n / pasos, (n + 1) / pasos
        a, b = puntos[n], puntos[n + 1]
        # raquis: cinta angosta
        ancho = 0.045 * (1 - s0 * 0.7)
        cara = bm.faces.new([bm.verts.new(p) for p in (a - costado * ancho, a + costado * ancho,
                                                       b + costado * ancho * 0.8, b - costado * ancho * 0.8)])
        pintar(cara, capa, [mezclar(nervio, pajizo, seca)] * 4)
        # foliolos: largos en el centro de la hoja, cortos en la base y en la punta
        largo_foliolo = (0.28 + 0.95 * math.sin(math.pi * (0.1 + 0.82 * s1)) ** 0.8) * (largo / 3.4)
        normal_hoja = direcciones[n].cross(costado).normalized()
        for lado in (1, -1):
            hacia = (costado * lado * 0.9 + direcciones[n] * 0.42 + normal_hoja * random.uniform(-0.05, 0.22)).normalized()
            cuelga = Vector((0, 0, -1)) * (0.30 + 0.25 * random.random())
            medio = a.lerp(b, 0.5) + (hacia + cuelga * 0.25) * largo_foliolo * 0.55
            punta = a.lerp(b, 0.7) + (hacia + cuelga) * largo_foliolo
            v = [bm.verts.new(p) for p in (a, b, medio + direcciones[n] * 0.07, medio - direcciones[n] * 0.07)]
            cara = bm.faces.new(v if lado == 1 else v[::-1])
            colores = [tono(s0), tono(s1), tono(s1, 0.25), tono(s0, 0.25)]
            pintar(cara, capa, colores if lado == 1 else colores[::-1])
            w = [v[3], v[2], bm.verts.new(punta)]
            cara = bm.faces.new(w if lado == 1 else w[::-1])
            colores = [tono(s0, 0.25), tono(s1, 0.25), tono(s1, 0.55)]
            pintar(cara, capa, colores if lado == 1 else colores[::-1])


def copa():
    bm = bmesh.new()
    capa = bm.loops.layers.color.new("Col")
    origen = eje_tronco(1) + Vector((0.02, 0, 1.0))
    # tres pisos de hojas: las nuevas casi verticales, las maduras abiertas y las viejas colgando
    pisos = [(5, 0.30, 0.62, 1.15, 3.0, 0.0), (7, 0.95, 1.30, 1.05, 3.6, 0.0), (5, 1.55, 1.85, 0.85, 3.3, 0.22)]
    for cuantas, inc_min, inc_max, caida, largo, seca in pisos:
        giro = random.uniform(0, math.pi)
        for k in range(cuantas):
            hoja(bm, capa, origen + Vector((0, 0, random.uniform(-0.25, 0.05))),
                 giro + 2 * math.pi * k / cuantas + random.uniform(-0.22, 0.22),
                 random.uniform(inc_min, inc_max), caida * random.uniform(0.85, 1.15),
                 largo * random.uniform(0.9, 1.1), seca * random.uniform(0.4, 1.0))
    return objeto("hojas", bm, material("Hojas", True, 0.7), False)


tronco()
copa()
bpy.ops.export_scene.gltf(
    filepath=SALIDA, export_format="GLB", export_apply=True, export_yup=True,
    export_vertex_color="MATERIAL", export_animations=False, export_cameras=False, export_lights=False,
)
triangulos = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
print(f"PALMERA_LISTA {SALIDA} · {triangulos} triángulos")

# vista previa opcional: blender ... -- salida.glb vista.png
if "--" in sys.argv and len(sys.argv) > sys.argv.index("--") + 2:
    escena = bpy.context.scene
    camara = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
    escena.collection.objects.link(camara)
    camara.location = (13.0, -11.0, 6.5)
    apunta = Vector((0.3, 0, 5.2)) - camara.location
    camara.rotation_euler = apunta.to_track_quat("-Z", "Y").to_euler()
    escena.camera = camara
    escena.render.engine = "BLENDER_WORKBENCH"
    escena.display.shading.light = "STUDIO"
    escena.display.shading.color_type = "VERTEX"
    escena.display.shading.show_shadows = True
    escena.render.resolution_x, escena.render.resolution_y = 700, 900
    escena.render.filepath = sys.argv[sys.argv.index("--") + 2]
    bpy.ops.render.render(write_still=True)
