"""Catálogo de escenarios demostrativos (sectores, cauce e incidentes de ejemplo).

Responsable: Coordinación y GIS.
"""
import json
from functools import lru_cache

from .. import config
from . import geo


@lru_cache(maxsize=1)
def _catalogo() -> dict[str, dict]:
    with open(config.DATA_DIR / "escenarios.json", encoding="utf-8") as archivo:
        datos = json.load(archivo)
    return {escenario["id"]: escenario for escenario in datos["escenarios"]}


def listar() -> list[dict]:
    return [
        {
            "id": e["id"],
            "nombre": e["nombre"],
            "region": e["region"],
            "descripcion": e["descripcion"],
            "num_sectores": len(e["sectores"]),
            "poblacion_total": sum(s["poblacion"] for s in e["sectores"]),
            "demostrativo": e["demostrativo"],
        }
        for e in _catalogo().values()
    ]


def obtener(escenario_id: str) -> dict | None:
    return _catalogo().get(escenario_id)


def a_geojson(escenario: dict) -> tuple[dict, dict]:
    """Convierte sectores y cauce a GeoJSON. Ojo: GeoJSON usa el orden [lng, lat]."""
    features = []
    for sector in escenario["sectores"]:
        anillo = [[lng, lat] for lat, lng in sector["poligono"]]
        anillo.append(anillo[0])  # GeoJSON exige cerrar el polígono
        propiedades = {k: v for k, v in sector.items() if k != "poligono"}
        features.append({
            "type": "Feature",
            "geometry": {"type": "Polygon", "coordinates": [anillo]},
            "properties": propiedades,
        })
    cauce = {
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": [[lng, lat] for lat, lng in escenario["cauce"]["trazado"]],
        },
        "properties": {"nombre": escenario["cauce"]["nombre"]},
    }
    return {"type": "FeatureCollection", "features": features}, cauce


def detalle(escenario: dict) -> dict:
    sectores_geojson, cauce_geojson = a_geojson(escenario)
    parametros_cauce = {k: v for k, v in escenario["cauce"].items() if k != "trazado"}
    return {
        "id": escenario["id"],
        "nombre": escenario["nombre"],
        "region": escenario["region"],
        "descripcion": escenario["descripcion"],
        "centro": escenario["centro"],
        "zoom": escenario["zoom"],
        "demostrativo": escenario["demostrativo"],
        "cauce": parametros_cauce,
        "sectores_geojson": sectores_geojson,
        "cauce_geojson": cauce_geojson,
        "aviso": config.AVISO_DEMO,
    }


def sector_en_punto(escenario: dict, lat: float, lng: float) -> dict | None:
    for sector in escenario["sectores"]:
        if geo.punto_en_poligono(lat, lng, sector["poligono"]):
            return sector
    return None


def dentro_del_area(escenario: dict, lat: float, lng: float) -> bool:
    """El punto debe caer cerca de los sectores del escenario (margen de unos 1,1 km)."""
    todos = [p for s in escenario["sectores"] for p in s["poligono"]]
    return geo.dentro_de_caja(lat, lng, geo.caja_envolvente(todos, margen=0.01))
