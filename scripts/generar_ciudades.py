"""Genera backend/app/data/ciudades.json: ciudades del Ecuador con sus antecedentes de lluvias.

Responsable: Coordinación y GIS.

Uso (Git Bash, desde la raíz del proyecto):
    python scripts/generar_ciudades.py <carpeta donde descargó EC.zip de GeoNames>

Las coordenadas salen de GeoNames (https://download.geonames.org/export/dump/, CC BY 4.0):
capital, capitales de provincia, cabeceras cantonales y ciudades de más de 10.000 habitantes.
Los antecedentes se copian a mano de las fuentes de FUENTES; nada se estima ni se inventa.
"""
import json
import sys
import unicodedata
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "backend" / "app" / "data" / "ciudades.json"

PROVINCIAS = {
    "01": "Galápagos", "02": "Azuay", "03": "Bolívar", "04": "Cañar", "05": "Carchi",
    "06": "Chimborazo", "07": "Cotopaxi", "08": "El Oro", "09": "Esmeraldas", "10": "Guayas",
    "11": "Imbabura", "12": "Loja", "13": "Los Ríos", "14": "Manabí", "15": "Morona Santiago",
    "17": "Pastaza", "18": "Pichincha", "19": "Tungurahua", "20": "Zamora Chinchipe",
    "22": "Sucumbíos", "23": "Napo", "24": "Orellana", "25": "Santa Elena",
    "26": "Santo Domingo de los Tsáchilas",
}

FUENTES = {
    "sgr-2024": {
        "titulo": "SitRep No. 73 · Lluvias, del 29 de enero al 5 de mayo de 2024",
        "institucion": "Secretaría Nacional de Gestión de Riesgos",
        "fecha": "2024-05-05",
        "url": "https://www.gestionderiesgos.gob.ec/wp-content/uploads/2024/05/"
               "SitRep-No-73-Lluvias-29012024-al-05052024.pdf",
    },
    "sgr-2016-2025": {
        "titulo": "Chone y Babahoyo, las poblaciones que históricamente siguen siendo las más afectadas por las lluvias",
        "institucion": "Primicias, con datos de la Secretaría de Gestión de Riesgos de 2016 a 2025",
        "fecha": "2026-03-18",
        "url": "https://www.primicias.ec/sociedad/chone-babahoyo-ecuador-lluvias-inundaciones-"
               "evolucion-historica-afectados-118295/",
    },
    "sgr-nino-2026": {
        "titulo": "El Niño pone en alerta a Ecuador: 143 cantones y 491 parroquias están en zonas vulnerables",
        "institucion": "Teleamazonas, con datos de la Secretaría Nacional de Gestión de Riesgos",
        "fecha": "2026-05-27",
        "url": "https://www.teleamazonas.com/actualidad/noticias/ecuador/"
               "nino-2026-parroquias-cantones-provincias-vulnerables-ecuador/",
    },
    "geonames": {
        "titulo": "GeoNames · Ecuador (EC.zip)",
        "institucion": "GeoNames, licencia CC BY 4.0",
        "fecha": "2026-12-09",
        "url": "https://download.geonames.org/export/dump/",
    },
}

# Inundaciones registradas por la SGR en la temporada de lluvias 2024, por provincia (SitRep 73).
INUNDACIONES_2024 = {
    "Guayas": 243, "Pichincha": 40, "Manabí": 116, "Los Ríos": 113, "Esmeraldas": 73, "El Oro": 48,
    "Bolívar": 22, "Azuay": 15, "Cotopaxi": 13, "Santo Domingo de los Tsáchilas": 20, "Santa Elena": 26,
    "Chimborazo": 8, "Morona Santiago": 10, "Loja": 8, "Napo": 5, "Pastaza": 9, "Zamora Chinchipe": 9,
    "Imbabura": 8, "Orellana": 7, "Carchi": 3, "Tungurahua": 4, "Cañar": 2, "Galápagos": 5, "Sucumbíos": 1,
}

# Inundaciones descritas cantón por cantón en las fuentes.
DOCUMENTADAS = {
    ("Chone", "Manabí"): (
        ["Declaró desastre por inundaciones el 22 de febrero de 2024.",
         "Es el cantón con más personas afectadas por lluvias entre 2016 y 2025: 53.055 en 2024."],
        ["sgr-2024", "sgr-2016-2025"]),
    ("Babahoyo", "Los Ríos"): (
        ["Segundo cantón con más personas afectadas por lluvias entre 2016 y 2025: 17.574 en 2022.",
         "En la temporada de 2026 las inundaciones golpearon al 90 % del cantón."],
        ["sgr-2016-2025"]),
    ("Vinces", "Los Ríos"): (
        ["Inundaciones y deslizamientos en la parroquia Antonio Sotomayor en 2026.",
         "Activó su COE cantonal por lluvias el 8 de marzo de 2024."],
        ["sgr-2016-2025", "sgr-2024"]),
    ("Francisco de Orellana", "Orellana"): (
        ["Inundación de sectores de El Coca como El Rancho, Moretal y Julio Llori entre el 4 y el 5 de mayo de 2024, "
         "con los ríos Coca y Payamino desbordados."],
        ["sgr-2024"]),
    ("Eloy Alfaro", "Esmeraldas"): (
        ["Desbordamiento del río Cayapas el 3 de mayo de 2024, con 400 personas afectadas según el dato preliminar."],
        ["sgr-2024"]),
    ("Quito", "Pichincha"): (
        ["Aluvión en La Gasca el 2 de abril de 2024, con una persona fallecida."],
        ["sgr-2024"]),
}

# Cantones que activaron su COE por lluvias entre el 29 de enero y el 5 de mayo de 2024 (SitRep 73).
COE_2024 = {
    "Azuay": ["Camilo Ponce Enríquez"],
    "Bolívar": ["Caluma", "Chillanes", "Chimbo", "Echeandía"],
    "Cañar": ["La Troncal"],
    "Carchi": ["Tulcán"],
    "Chimborazo": ["Pallatanga", "Alausí", "Chunchi", "Cumandá"],
    "El Oro": ["Pasaje", "Balsas"],
    "Esmeraldas": ["Esmeraldas", "Muisne", "Quinindé", "San Lorenzo"],
    "Guayas": ["Alfredo Baquerizo Moreno", "Balao", "Balzar", "Daule", "General Antonio Elizalde", "Guayaquil",
               "Milagro", "Naranjito", "Palestina", "Playas", "Santa Lucía", "Simón Bolívar"],
    "Imbabura": ["Antonio Ante"],
    "Los Ríos": ["Baba", "Buena Fe", "Mocache", "Palenque", "Puebloviejo", "Valencia", "Ventanas", "Vinces"],
    "Manabí": ["Chone", "Flavio Alfaro", "Jipijapa", "Olmedo", "Pedernales", "Portoviejo", "Puerto López",
               "Santa Ana", "Tosagua"],
    "Napo": ["Quijos"],
    "Orellana": ["Francisco de Orellana"],
    "Pastaza": ["Santa Clara"],
    "Pichincha": ["San Miguel de los Bancos"],
    "Santo Domingo de los Tsáchilas": ["La Concordia"],
    "Zamora Chinchipe": ["Nangaritza"],
}

# Cantones que la SGR señaló como los más expuestos a El Niño 2026-2027 (inundaciones y movimientos en masa).
SUSCEPTIBLES_2026 = {
    "Azuay": ["Camilo Ponce Enríquez", "Cuenca", "Girón", "Nabón", "Oña", "Pucará", "Santa Isabel"],
    "Bolívar": ["Caluma", "Chillanes", "Chimbo", "Echeandía", "Guaranda", "Las Naves", "San Miguel"],
    "Cañar": ["Cañar", "La Troncal", "Suscal"],
    "Carchi": ["Espejo", "Mira", "Tulcán"],
    "Chimborazo": ["Alausí", "Chunchi", "Colta", "Cumandá", "Pallatanga"],
    "Cotopaxi": ["La Maná", "Pangua", "Pujilí", "Sigchos"],
    "El Oro": ["Arenillas", "Atahualpa", "Balsas", "Chilla", "El Guabo", "Huaquillas", "Las Lajas", "Machala",
               "Marcabelí", "Pasaje", "Piñas", "Portovelo", "Santa Rosa", "Zaruma"],
    "Esmeraldas": ["Atacames", "Eloy Alfaro", "Esmeraldas", "Muisne", "Quinindé", "Rioverde", "San Lorenzo"],
    "Galápagos": ["Santa Cruz", "San Cristóbal", "Isabela"],
    "Guayas": ["Alfredo Baquerizo Moreno", "Balao", "Balzar", "Colimes", "Coronel Marcelino Maridueña", "Daule",
               "Durán", "El Empalme", "El Triunfo", "General Antonio Elizalde", "Guayaquil", "Isidro Ayora",
               "Lomas de Sargentillo", "Milagro", "Naranjal", "Naranjito", "Nobol", "Palestina", "Pedro Carbo",
               "Playas", "Salitre", "Samborondón", "San Jacinto de Yaguachi", "Santa Lucía", "Simón Bolívar"],
    "Imbabura": ["Cotacachi", "Ibarra", "Otavalo", "San Miguel de Urcuquí"],
    "Loja": ["Calvas", "Catamayo", "Celica", "Chaguarpamba", "Espíndola", "Gonzanamá", "Loja", "Macará",
             "Olmedo", "Paltas", "Pindal", "Puyango", "Quilanga", "Saraguro", "Sozoranga", "Zapotillo"],
    "Los Ríos": ["Baba", "Babahoyo", "Buena Fe", "Mocache", "Montalvo", "Palenque", "Puebloviejo", "Quevedo",
                 "Quinsaloma", "Urdaneta", "Valencia", "Ventanas", "Vinces"],
    "Manabí": ["24 de Mayo", "Bolívar", "Chone", "El Carmen", "Flavio Alfaro", "Jama", "Jaramijó", "Jipijapa",
               "Junín", "Manta", "Montecristi", "Olmedo", "Paján", "Pedernales", "Pichincha", "Portoviejo",
               "Puerto López", "Rocafuerte", "San Vicente", "Santa Ana", "Sucre", "Tosagua"],
    "Pichincha": ["Quito", "Mejía", "Pedro Vicente Maldonado", "Puerto Quito", "San Miguel de los Bancos"],
    "Santa Elena": ["La Libertad", "Salinas", "Santa Elena"],
    "Santo Domingo de los Tsáchilas": ["La Concordia", "Santo Domingo"],
}

# Cantón -> nombre de su cabecera en GeoNames, cuando no coinciden.
CABECERAS = {
    ("Alfredo Baquerizo Moreno", "Guayas"): "Juján",
    ("General Antonio Elizalde", "Guayas"): "Bucay",
    ("Francisco de Orellana", "Orellana"): "Puerto Francisco de Orellana",
    ("San Jacinto de Yaguachi", "Guayas"): "Yaguachi Nuevo",
    ("Sucre", "Manabí"): "Bahía de Caráquez",
    ("24 de Mayo", "Manabí"): "Sucre",
    ("Bolívar", "Manabí"): "Calceta",
    ("Mejía", "Pichincha"): "Machachi",
    ("Quinindé", "Esmeraldas"): "Rosa Zarate",
    ("Playas", "Guayas"): "General Villamil",
    ("Antonio Ante", "Imbabura"): "Atuntaqui",
    ("Buena Fe", "Los Ríos"): "San Jacinto de Buena Fe",
    ("Urdaneta", "Los Ríos"): "Catarama",
    ("Quijos", "Napo"): "Baeza",
    ("Nangaritza", "Zamora Chinchipe"): "Guayzimi",
    ("Chimbo", "Bolívar"): "San José de Chimbo",
    ("Eloy Alfaro", "Esmeraldas"): "Valdez",
    ("Santa Ana", "Manabí"): "Santa Ana de Vuelta Larga",
    ("Durán", "Guayas"): "Eloy Alfaro",
    ("El Empalme", "Guayas"): "Velasco Ibarra",
    ("Salitre", "Guayas"): "El Salitre",
    ("Nobol", "Guayas"): "Narcisa de Jesús",
    ("Santa Cruz", "Galápagos"): "Puerto Ayora",
    ("San Cristóbal", "Galápagos"): "Puerto Baquerizo Moreno",
    ("Isabela", "Galápagos"): "Puerto Villamil",
    ("Atahualpa", "El Oro"): "Paccha",
    ("Las Lajas", "El Oro"): "La Victoria",
    ("Calvas", "Loja"): "Cariamanga",
    ("Espíndola", "Loja"): "Amaluza",
    ("Paltas", "Loja"): "Catacocha",
    ("Puyango", "Loja"): "Alamor",
    ("Espejo", "Carchi"): "El Ángel",
    ("Colta", "Chimborazo"): "Cajabamba",
    ("Pangua", "Cotopaxi"): "El Corazón",
    ("San Miguel de Urcuquí", "Imbabura"): "Urcuquí",
    ("San Lorenzo", "Esmeraldas"): "San Lorenzo de Esmeraldas",
    ("Santa Lucía", "Guayas"): "Santa Lucía",
    ("San Miguel", "Bolívar"): "San Miguel de Bolívar",
    ("Oña", "Azuay"): "San Felipe de Oña",
    ("Rioverde", "Esmeraldas"): "Río Verde",
    ("Puebloviejo", "Los Ríos"): "Pueblo Viejo",
    ("San Miguel de los Bancos", "Pichincha"): "Los Bancos",
    ("Santo Domingo", "Santo Domingo de los Tsáchilas"): "Santo Domingo de los Colorados",
}

# GeoNames conserva códigos de provincia anteriores a 2007 en algunos lugares.
PROVINCIA_CORREGIDA = {("La Libertad", "10"): "25"}

# Nombre que la gente usa para la ciudad, cuando GeoNames trae el de la cabecera.
NOMBRE_VISIBLE = {
    ("Eloy Alfaro", "Guayas"): "Durán",
    ("Rosa Zarate", "Esmeraldas"): "Quinindé",
    ("General Villamil", "Guayas"): "Playas",
    ("Yaguachi Nuevo", "Guayas"): "Yaguachi",
    ("San Lorenzo de Esmeraldas", "Esmeraldas"): "San Lorenzo",
    ("Puerto Francisco de Orellana", "Orellana"): "El Coca",
    ("Santa Ana de Vuelta Larga", "Manabí"): "Santa Ana",
    ("Valdez", "Esmeraldas"): "Limones",
    ("Santo Domingo de los Colorados", "Santo Domingo de los Tsáchilas"): "Santo Domingo",
    ("San Felipe de Oña", "Azuay"): "Oña",
    ("Río Verde", "Esmeraldas"): "Rioverde",
    ("Pueblo Viejo", "Los Ríos"): "Puebloviejo",
    ("Los Bancos", "Pichincha"): "San Miguel de los Bancos",
}

# Escenarios demostrativos del simulador y la ciudad que representan.
ESCENARIOS = {
    ("Santo Domingo", "Santo Domingo de los Tsáchilas"): "sd-urbano",
    ("Babahoyo", "Los Ríos"): "costa-llanura",
    ("Quito", "Pichincha"): "andino-quebrada",
}

RANGO = {"PPLC": 0, "PPLA": 1, "PPLA2": 2, "PPL": 3, "PPLX": 4, "PPLA3": 5}


def normal(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFD", texto)
    return "".join(c for c in sin_tildes if unicodedata.category(c) != "Mn").lower().strip()


def slug(texto: str) -> str:
    return "-".join(normal(texto).replace("(", " ").replace(")", " ").replace(".", " ").split())


def leer_geonames(carpeta: Path) -> list[dict]:
    with zipfile.ZipFile(carpeta / "EC.zip") as zf:
        lineas = zf.read("EC.txt").decode("utf-8").splitlines()
    lugares = []
    for linea in lineas:
        f = linea.split("\t")
        codigo = PROVINCIA_CORREGIDA.get((f[1], f[10]), f[10])
        if f[6] != "P" or f[7] not in RANGO or codigo not in PROVINCIAS:
            continue
        lugares.append({"nombre": f[1], "provincia": PROVINCIAS[codigo], "tipo": f[7],
                        "lat": round(float(f[4]), 4), "lng": round(float(f[5]), 4),
                        "poblacion": int(f[14] or 0)})
    return lugares


def buscar(lugares, nombre, provincia):
    """Lugar de GeoNames con ese nombre en esa provincia, el de mayor rango y población."""
    clave = normal(nombre)
    opciones = [l for l in lugares if l["provincia"] == provincia and normal(l["nombre"]) == clave]
    if not opciones:
        return None
    return min(opciones, key=lambda l: (RANGO[l["tipo"]], -l["poblacion"]))


def main(carpeta: Path) -> None:
    lugares = leer_geonames(carpeta)
    base = [l for l in lugares if l["tipo"] in ("PPLC", "PPLA", "PPLA2")
            or (l["tipo"] in ("PPL", "PPLX") and l["poblacion"] >= 10000)]

    ciudades: dict[tuple, dict] = {}

    def agregar(lugar, canton=None):
        clave = (normal(lugar["nombre"]), lugar["provincia"])
        previa = ciudades.get(clave)
        if previa and RANGO[previa["_tipo"]] <= RANGO[lugar["tipo"]]:
            if canton:
                previa["canton"] = canton
            return previa
        nombre = NOMBRE_VISIBLE.get((lugar["nombre"], lugar["provincia"]), lugar["nombre"])
        ciudad = {
            "id": slug(f"{nombre} {lugar['provincia']}"),
            "nombre": nombre,
            "canton": canton or (previa or {}).get("canton") or nombre,
            "provincia": lugar["provincia"],
            "lat": lugar["lat"], "lng": lugar["lng"], "poblacion": lugar["poblacion"],
            "_tipo": lugar["tipo"],
        }
        ciudades[clave] = ciudad
        return ciudad

    for lugar in base:
        agregar(lugar)

    def ciudad_del_canton(canton, provincia):
        cabecera = CABECERAS.get((canton, provincia), canton)
        lugar = buscar(lugares, cabecera, provincia) or buscar(lugares, canton, provincia)
        if lugar is None:
            return None
        return agregar(lugar, canton)

    faltan = []

    def marcar(canton, provincia, campo, valor):
        ciudad = ciudad_del_canton(canton, provincia)
        if ciudad is None:
            faltan.append(f"{canton} ({provincia})")
            return
        ciudad[campo] = valor

    for provincia, cantones in SUSCEPTIBLES_2026.items():
        for canton in cantones:
            marcar(canton, provincia, "_susceptible", True)
    for provincia, cantones in COE_2024.items():
        for canton in cantones:
            marcar(canton, provincia, "_coe", True)
    for (canton, provincia), (detalle, fuentes) in DOCUMENTADAS.items():
        marcar(canton, provincia, "_documentada", (detalle, fuentes))
    for (nombre, provincia), escenario in ESCENARIOS.items():
        marcar(nombre, provincia, "_escenario", escenario)

    salida = []
    for ciudad in ciudades.values():
        documentada = ciudad.pop("_documentada", None)
        coe = ciudad.pop("_coe", False)
        susceptible = ciudad.pop("_susceptible", False)
        tipo = ciudad.pop("_tipo")
        if documentada:
            antecedentes = {"nivel": "documentada", "detalle": documentada[0], "fuentes": documentada[1]}
        elif coe:
            antecedentes = {"nivel": "emergencia_2024",
                            "detalle": ["Activó su COE cantonal por lluvias en la temporada de 2024."],
                            "fuentes": ["sgr-2024"]}
        else:
            antecedentes = None
        ciudad.update({
            "capital": tipo in ("PPLC", "PPLA"),
            "escenario_id": ciudad.pop("_escenario", None),
            "antecedentes": antecedentes,
            "susceptible_nino_2026": susceptible,
            "inundaciones_provincia_2024": INUNDACIONES_2024.get(ciudad["provincia"], 0),
        })
        salida.append(ciudad)

    salida.sort(key=lambda c: (normal(c["provincia"]), normal(c["nombre"])))
    ids = [c["id"] for c in salida]
    assert len(ids) == len(set(ids)), "ids repetidos"
    datos = {
        "descripcion": "Ciudades del Ecuador con antecedentes de lluvias e inundaciones. Coordenadas de GeoNames.",
        "fuentes": FUENTES,
        "ciudades": salida,
    }
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    documentadas = sum(1 for c in salida if c["antecedentes"] and c["antecedentes"]["nivel"] == "documentada")
    emergencia = sum(1 for c in salida if c["antecedentes"] and c["antecedentes"]["nivel"] == "emergencia_2024")
    print(f"{len(salida)} ciudades · {documentadas} con inundación documentada · {emergencia} con emergencia "
          f"por lluvias en 2024 · {sum(c['susceptible_nino_2026'] for c in salida)} susceptibles a El Niño 2026")
    if faltan:
        print("Sin coordenadas en GeoNames:", ", ".join(faltan))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
