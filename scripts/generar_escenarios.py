"""Generador de escenarios demostrativos de TAMYA.

Responsable: Coordinación y GIS.
Crea backend/app/data/escenarios.json con sectores (polígonos), cauce e
incidentes de ejemplo. Todos los nombres y valores son FICTICIOS y solo
sirven para demostrar el funcionamiento del prototipo.

Uso (desde la raíz del proyecto):
    python scripts/generar_escenarios.py
"""
import json
import math
import random
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "backend" / "app" / "data" / "escenarios.json"
M_POR_GRADO = 111_320  # metros aproximados por grado de latitud


def poligono_irregular(lat, lng, radio_grados, semilla, vertices=7):
    """Polígono de 'vertices' lados alrededor de un centro, con bordes irregulares."""
    rnd = random.Random(semilla)
    puntos = []
    for i in range(vertices):
        angulo = 2 * math.pi * i / vertices + rnd.uniform(-0.18, 0.18)
        r = radio_grados * rnd.uniform(0.82, 1.08)
        puntos.append([round(lat + r * math.sin(angulo), 6),
                       round(lng + r * math.cos(angulo), 6)])
    return puntos


def a_metros(lat, lng, lat0):
    """Proyección equirectangular local (suficiente para distancias cortas)."""
    return (lng * M_POR_GRADO * math.cos(math.radians(lat0)), lat * M_POR_GRADO)


def area_km2(poligono):
    lat0 = poligono[0][0]
    pts = [a_metros(la, ln, lat0) for la, ln in poligono]
    suma = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        suma += x1 * y2 - x2 * y1
    return round(abs(suma) / 2 / 1_000_000, 3)


def distancia_punto_segmento(p, a, b):
    (px, py), (ax, ay), (bx, by) = p, a, b
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def distancia_al_cauce_m(poligono, trazado):
    lat0 = poligono[0][0]
    pts = [a_metros(la, ln, lat0) for la, ln in poligono]
    rio = [a_metros(la, ln, lat0) for la, ln in trazado]
    minima = min(
        distancia_punto_segmento(p, rio[i], rio[i + 1])
        for p in pts for i in range(len(rio) - 1)
    )
    return int(round(minima / 10) * 10)  # redondeo a 10 m


def trazado_meandro(lat_inicio, lng_inicio, lat_fin, lng_fin, amplitud, ondas, n=24):
    puntos = []
    for i in range(n + 1):
        t = i / n
        lat = lat_inicio + (lat_fin - lat_inicio) * t
        lng = lng_inicio + (lng_fin - lng_inicio) * t
        lat += amplitud * math.sin(ondas * math.pi * t)
        puntos.append([round(lat, 6), round(lng, 6)])
    return puntos


def construir_escenario(base):
    trazado = trazado_meandro(**base["cauce_trazado"])
    sectores = []
    for i, s in enumerate(base["sectores"]):
        lat = base["centro"][0] + s.pop("dlat")
        lng = base["centro"][1] + s.pop("dlng")
        poligono = poligono_irregular(lat, lng, base["radio"], semilla=f"{base['id']}-{i}")
        s["poligono"] = poligono
        s["area_km2"] = area_km2(poligono)
        s["distancia_cauce_m"] = distancia_al_cauce_m(poligono, trazado)
        s["centroide"] = [round(sum(p[0] for p in poligono) / len(poligono), 6),
                          round(sum(p[1] for p in poligono) / len(poligono), 6)]
        sectores.append(s)

    incidentes = []
    rnd = random.Random(base["id"])
    for inc in base["incidentes_demo"]:
        datos_inc = dict(inc)
        id_sector = datos_inc.pop("sector")
        destino = next(x for x in sectores if x["id"] == id_sector)
        c = destino["centroide"]
        incidentes.append({
            **datos_inc,
            "lat": round(c[0] + rnd.uniform(-0.0012, 0.0012), 6),
            "lng": round(c[1] + rnd.uniform(-0.0012, 0.0012), 6),
        })

    cauce = dict(base["cauce"])
    cauce["trazado"] = trazado
    return {
        "id": base["id"],
        "nombre": base["nombre"],
        "region": base["region"],
        "descripcion": base["descripcion"],
        "centro": base["centro"],
        "zoom": base["zoom"],
        "demostrativo": True,
        "cauce": cauce,
        "sectores": sectores,
        "incidentes_demo": incidentes,
    }


def sector(id_, nombre, dlat, dlng, *, elev, pend, c, dren, pob, vuln, suelo, infra):
    return {
        "id": id_, "nombre": nombre, "dlat": dlat, "dlng": dlng,
        "elevacion_relativa": elev, "pendiente_pct": pend,
        "coef_escorrentia": c, "capacidad_drenaje_mm_h": dren,
        "poblacion": pob, "poblacion_vulnerable_pct": vuln,
        "susceptibilidad_suelo": suelo, "infraestructura_critica": infra,
    }


ESCENARIOS = [
    {
        "id": "sd-urbano",
        "nombre": "Santo Domingo · Zona urbana ribereña",
        "region": "Santo Domingo de los Tsáchilas (ubicación referencial)",
        "descripcion": ("Ciudad intermedia de clima húmedo tropical atravesada por un cauce. "
                        "Barrios bajos junto a la ribera, centro comercial impermeabilizado "
                        "y lomas al norte con antecedentes de hundimientos."),
        "centro": [-0.2540, -79.1700], "zoom": 14, "radio": 0.0038,
        "cauce": {"nombre": "Cauce principal (trazado demostrativo)", "nivel_base_m": 1.2,
                  "nivel_desborde_m": 3.0, "coef_escorrentia_cuenca": 0.55,
                  "ganancia_m_por_mm": 0.045, "constante_recesion_h": 3.0},
        "cauce_trazado": {"lat_inicio": -0.2532, "lng_inicio": -79.1850, "lat_fin": -0.2548,
                          "lng_fin": -79.1550, "amplitud": 0.0009, "ondas": 3},
        "sectores": [
            sector("sd-01", "Ribera Norte", 0.0050, -0.0090, elev=0.10, pend=1.2, c=0.72, dren=12,
                   pob=6400, vuln=38, suelo=0.75, infra=["Unidad educativa (demo)"]),
            sector("sd-02", "La Hondonada", 0.0050, 0.0000, elev=0.05, pend=0.8, c=0.80, dren=10,
                   pob=5100, vuln=42, suelo=0.80,
                   infra=["Mercado barrial (demo)", "Subcentro de salud (demo)"]),
            sector("sd-03", "Zona Comercial Centro", 0.0050, 0.0090, elev=0.35, pend=2.0, c=0.90,
                   dren=22, pob=8900, vuln=18, suelo=0.45,
                   infra=["Terminal de buses (demo)", "Hospital (demo)", "Mercado central (demo)"]),
            sector("sd-04", "Cooperativa Nueva Esperanza", -0.0050, -0.0090, elev=0.15, pend=1.5,
                   c=0.68, dren=8, pob=4300, vuln=47, suelo=0.85, infra=["Escuela fiscal (demo)"]),
            sector("sd-05", "Sector Las Palmas", -0.0050, 0.0000, elev=0.30, pend=2.5, c=0.70,
                   dren=16, pob=3900, vuln=30, suelo=0.55, infra=[]),
            sector("sd-06", "Urbanización Los Laureles", -0.0050, 0.0090, elev=0.45, pend=3.5,
                   c=0.75, dren=26, pob=3100, vuln=12, suelo=0.35, infra=["Guardería (demo)"]),
            sector("sd-07", "Barrio El Mirador", 0.0140, -0.0045, elev=0.85, pend=9.0, c=0.62,
                   dren=18, pob=2800, vuln=25, suelo=0.60, infra=[]),
            sector("sd-08", "Lotización Bellavista", 0.0140, 0.0045, elev=0.70, pend=6.0, c=0.58,
                   dren=14, pob=2200, vuln=28, suelo=0.50,
                   infra=["Tanque de agua potable (demo)"]),
        ],
        "incidentes_demo": [
            {"sector": "sd-04", "tipo": "socavon", "severidad": "moderada",
             "descripcion": "Socavón junto a una alcantarilla en la calle principal (registro demostrativo)."},
            {"sector": "sd-02", "tipo": "colapso_alcantarilla", "severidad": "grave",
             "descripcion": "Colapso parcial del colector tras lluvias fuertes (registro demostrativo)."},
            {"sector": "sd-02", "tipo": "socavon", "severidad": "leve",
             "descripcion": "Hundimiento pequeño en la acera del mercado (registro demostrativo)."},
            {"sector": "sd-07", "tipo": "hundimiento", "severidad": "leve",
             "descripcion": "Asentamiento del terreno en un talud de la loma (registro demostrativo)."},
        ],
    },
    {
        "id": "costa-llanura",
        "nombre": "Llanura aluvial costera",
        "region": "Los Ríos (ubicación referencial)",
        "descripcion": ("Planicie muy plana junto a un río caudaloso de respuesta lenta. "
                        "Suelos arcillosos que se saturan con facilidad y drenaje urbano limitado."),
        "centro": [-1.8010, -79.5340], "zoom": 14, "radio": 0.0038,
        "cauce": {"nombre": "Río de llanura (trazado demostrativo)", "nivel_base_m": 2.0,
                  "nivel_desborde_m": 3.4, "coef_escorrentia_cuenca": 0.65,
                  "ganancia_m_por_mm": 0.035, "constante_recesion_h": 6.0},
        "cauce_trazado": {"lat_inicio": -1.8000, "lng_inicio": -79.5500, "lat_fin": -1.8020,
                          "lng_fin": -79.5180, "amplitud": 0.0010, "ondas": 2},
        "sectores": [
            sector("cl-01", "Malecón Sur", 0.0050, -0.0090, elev=0.10, pend=0.4, c=0.70, dren=10,
                   pob=5200, vuln=36, suelo=0.80, infra=["Muelle fluvial (demo)"]),
            sector("cl-02", "Ciudadela Las Garzas", 0.0050, 0.0000, elev=0.20, pend=0.5, c=0.75,
                   dren=12, pob=4600, vuln=33, suelo=0.75, infra=["Colegio (demo)"]),
            sector("cl-03", "Recinto El Arrozal", 0.0050, 0.0090, elev=0.05, pend=0.3, c=0.55,
                   dren=6, pob=1800, vuln=52, suelo=0.90, infra=[]),
            sector("cl-04", "Barrio La Playita", -0.0050, -0.0090, elev=0.08, pend=0.3, c=0.65,
                   dren=7, pob=3300, vuln=49, suelo=0.85, infra=["Dispensario médico (demo)"]),
            sector("cl-05", "Lotización Primavera", -0.0050, 0.0000, elev=0.30, pend=0.8, c=0.72,
                   dren=14, pob=2900, vuln=27, suelo=0.65, infra=[]),
            sector("cl-06", "Sector Las Balsas", -0.0050, 0.0090, elev=0.40, pend=1.0, c=0.60,
                   dren=12, pob=1200, vuln=31, suelo=0.70, infra=["Centro de acopio (demo)"]),
        ],
        "incidentes_demo": [
            {"sector": "cl-04", "tipo": "anegamiento", "severidad": "moderada",
             "descripcion": "Calle anegada por varios días tras el invierno anterior (registro demostrativo)."},
            {"sector": "cl-01", "tipo": "socavon", "severidad": "leve",
             "descripcion": "Erosión del muro del malecón (registro demostrativo)."},
        ],
    },
    {
        "id": "andino-quebrada",
        "nombre": "Ladera andina con quebrada urbana",
        "region": "Pichincha (ubicación referencial)",
        "descripcion": ("Barrios en pendiente atravesados por una quebrada rellenada en parte. "
                        "Respuesta rápida del cauce, colectores antiguos y rellenos propensos a socavones."),
        "centro": [-0.2950, -78.5500], "zoom": 14, "radio": 0.0038,
        "cauce": {"nombre": "Quebrada urbana (trazado demostrativo)", "nivel_base_m": 0.3,
                  "nivel_desborde_m": 1.5, "coef_escorrentia_cuenca": 0.70,
                  "ganancia_m_por_mm": 0.06, "constante_recesion_h": 1.0},
        "cauce_trazado": {"lat_inicio": -0.2830, "lng_inicio": -78.5590, "lat_fin": -0.3070,
                          "lng_fin": -78.5410, "amplitud": 0.0012, "ondas": 3},
        "sectores": [
            sector("aq-01", "Barrio Quebrada Honda", 0.0045, -0.0005, elev=0.20, pend=7.0, c=0.82,
                   dren=18, pob=4800, vuln=35, suelo=0.80, infra=["Escuela (demo)"]),
            sector("aq-02", "Barrio Relleno Sur", -0.0045, 0.0005, elev=0.15, pend=6.0, c=0.85,
                   dren=16, pob=5600, vuln=40, suelo=0.90, infra=["Centro de salud (demo)"]),
            sector("aq-03", "Ciudadela Los Andes", 0.0060, 0.0085, elev=0.55, pend=12.0, c=0.80,
                   dren=24, pob=3900, vuln=22, suelo=0.55, infra=[]),
            sector("aq-04", "Sector Loma Linda", -0.0020, -0.0095, elev=0.80, pend=18.0, c=0.70,
                   dren=20, pob=2600, vuln=30, suelo=0.70, infra=[]),
            sector("aq-05", "Plaza y Mercado Central", -0.0100, 0.0070, elev=0.35, pend=5.0, c=0.88,
                   dren=28, pob=7200, vuln=20, suelo=0.50,
                   infra=["Mercado (demo)", "Estación de bomberos (demo)"]),
            sector("aq-06", "Conjunto Pinar Alto", 0.0120, -0.0070, elev=0.90, pend=15.0, c=0.65,
                   dren=22, pob=1900, vuln=15, suelo=0.45, infra=[]),
        ],
        "incidentes_demo": [
            {"sector": "aq-02", "tipo": "socavon", "severidad": "grave",
             "descripcion": "Socavón sobre el relleno de la quebrada (registro demostrativo)."},
            {"sector": "aq-02", "tipo": "socavon", "severidad": "moderada",
             "descripcion": "Grieta y hundimiento de calzada sobre colector antiguo (registro demostrativo)."},
            {"sector": "aq-01", "tipo": "hundimiento", "severidad": "moderada",
             "descripcion": "Asentamiento de veredas junto al cauce (registro demostrativo)."},
            {"sector": "aq-04", "tipo": "deslizamiento", "severidad": "leve",
             "descripcion": "Pequeño deslizamiento de talud (registro demostrativo)."},
        ],
    },
]


def main():
    datos = {
        "aviso": "Datos FICTICIOS con fines académicos. No representan mediciones reales.",
        "version": 1,
        "escenarios": [construir_escenario(dict(e)) for e in ESCENARIOS],
    }
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")
    total = sum(len(e["sectores"]) for e in datos["escenarios"])
    print(f"Escenarios generados: {len(datos['escenarios'])} | sectores: {total} | archivo: {SALIDA}")


if __name__ == "__main__":
    main()
