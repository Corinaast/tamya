"""Catálogo de ciudades del Ecuador con sus antecedentes de lluvias e inundaciones.

Responsable: Coordinación y GIS.
El archivo data/ciudades.json lo genera scripts/generar_ciudades.py. Cada ciudad trae:
    antecedentes            "documentada" (inundación descrita por la fuente) o
                            "emergencia_2024" (activó su COE cantonal por lluvias), con sus fuentes
    susceptible_nino_2026   la SGR la ubicó entre los cantones más expuestos a El Niño 2026
    escenario_id            escenario demostrativo del simulador ubicado en esa ciudad, si existe
"""
import json
import unicodedata
from functools import lru_cache

from .. import config

ORDEN_ANTECEDENTE = {"documentada": 0, "emergencia_2024": 1, None: 2}


@lru_cache(maxsize=1)
def _datos() -> dict:
    with open(config.DATA_DIR / "ciudades.json", encoding="utf-8") as archivo:
        return json.load(archivo)


@lru_cache(maxsize=1)
def _por_id() -> dict[str, dict]:
    return {c["id"]: c for c in _datos()["ciudades"]}


def normalizar(texto: str) -> str:
    """Quita tildes y mayúsculas para buscar: "Quinindé" y "quinind" coinciden."""
    descompuesto = unicodedata.normalize("NFD", texto or "")
    return "".join(c for c in descompuesto if unicodedata.category(c) != "Mn").lower().strip()


def con_antecedentes(ciudad: dict) -> bool:
    return ciudad["antecedentes"] is not None or ciudad["susceptible_nino_2026"]


def listar(texto: str | None = None, provincia: str | None = None, solo_antecedentes: bool = False) -> list[dict]:
    """Ciudades que coinciden con el filtro. Primero las de inundación documentada, luego por nombre."""
    buscado = normalizar(texto or "")
    lista = []
    for ciudad in _datos()["ciudades"]:
        if provincia and ciudad["provincia"] != provincia:
            continue
        if solo_antecedentes and not con_antecedentes(ciudad):
            continue
        if buscado and buscado not in normalizar(f"{ciudad['nombre']} {ciudad['canton']} {ciudad['provincia']}"):
            continue
        lista.append(ciudad)
    nivel = lambda c: ORDEN_ANTECEDENTE[c["antecedentes"]["nivel"] if c["antecedentes"] else None]  # noqa: E731
    lista.sort(key=lambda c: (nivel(c), not c["susceptible_nino_2026"], normalizar(c["nombre"])))
    return lista


def obtener(ciudad_id: str) -> dict | None:
    return _por_id().get(ciudad_id)


def de_escenario(escenario_id: str) -> dict | None:
    """Ciudad donde está ubicado un escenario demostrativo."""
    return next((c for c in _datos()["ciudades"] if c["escenario_id"] == escenario_id), None)


def provincias() -> list[dict]:
    """Las 24 provincias con su número de ciudades y las inundaciones registradas en 2024."""
    resumen: dict[str, dict] = {}
    for ciudad in _datos()["ciudades"]:
        fila = resumen.setdefault(ciudad["provincia"], {
            "provincia": ciudad["provincia"], "ciudades": 0, "con_antecedentes": 0,
            "inundaciones_2024": ciudad["inundaciones_provincia_2024"],
        })
        fila["ciudades"] += 1
        fila["con_antecedentes"] += con_antecedentes(ciudad)
    return sorted(resumen.values(), key=lambda f: normalizar(f["provincia"]))


def fuentes() -> dict:
    return _datos()["fuentes"]


def resumen() -> dict:
    ciudades = _datos()["ciudades"]
    contar = lambda nivel: sum(1 for c in ciudades if c["antecedentes"] and c["antecedentes"]["nivel"] == nivel)  # noqa: E731
    return {
        "ciudades": len(ciudades),
        "documentadas": contar("documentada"),
        "emergencia_2024": contar("emergencia_2024"),
        "susceptibles_nino_2026": sum(c["susceptible_nino_2026"] for c in ciudades),
        "con_escenario": sum(1 for c in ciudades if c["escenario_id"]),
    }
