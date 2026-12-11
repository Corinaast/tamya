"""Une los módulos: escenario + incidentes + simulación + alertas.

Responsable: Backend y Simulación (punto de integración con GIS y Alertas).
"""
from ..repos import incidentes as repo_incidentes
from . import alertas, ciudades, escenarios, simulador


class EscenarioNoEncontrado(LookupError):
    pass


def _preparar(escenario_id: str) -> tuple[dict, dict]:
    escenario = escenarios.obtener(escenario_id)
    if escenario is None:
        raise EscenarioNoEncontrado(escenario_id)
    return escenario, repo_incidentes.contar_por_sector(escenario_id)


def ejecutar(parametros: dict) -> dict:
    escenario, incidentes = _preparar(parametros["escenario_id"])
    resultado = simulador.simular(escenario, parametros, incidentes)
    resultado["alertas"] = alertas.generar_alertas(resultado)
    ciudad = ciudades.de_escenario(escenario["id"])
    resultado["ciudad"] = {k: ciudad[k] for k in ("id", "nombre", "provincia")} if ciudad else None
    resultado["aviso_ciudad"] = (alertas.aviso_ciudad(ciudad, resultado["alertas"], escenario["nombre"])
                                 if ciudad else None)
    return resultado


def umbrales(parametros: dict) -> list[dict]:
    escenario, incidentes = _preparar(parametros["escenario_id"])
    return simulador.calcular_umbrales(escenario, parametros, incidentes)


def comparar(a: dict, b: dict) -> dict:
    """Compara dos resultados guardados sector por sector (B menos A)."""
    indices_a = {s["sector_id"]: s for s in a["sectores"]}
    filas = []
    for sb in b["sectores"]:
        sa = indices_a.get(sb["sector_id"])
        if sa is None:
            continue
        filas.append({
            "sector_id": sb["sector_id"],
            "nombre": sb["nombre"],
            "indice_a": sa["indice"], "indice_b": sb["indice"],
            "nivel_a": sa["nivel"], "nivel_b": sb["nivel"],
            "diferencia": round(sb["indice"] - sa["indice"], 1),
            "profundidad_a_cm": sa["profundidad_max_cm"],
            "profundidad_b_cm": sb["profundidad_max_cm"],
        })
    filas.sort(key=lambda f: f["sector_id"])
    ra, rb = a["resumen"], b["resumen"]
    return {
        "a": {"id": a["id"], "etiqueta": a.get("etiqueta"), "parametros": a["parametros"], "resumen": ra},
        "b": {"id": b["id"], "etiqueta": b.get("etiqueta"), "parametros": b["parametros"], "resumen": rb},
        "mismo_escenario": a["escenario_id"] == b["escenario_id"],
        "sectores": filas,
        "diferencias": {
            "indice_promedio": round(rb["indice_promedio"] - ra["indice_promedio"], 1),
            "indice_max": round(rb["indice_max"] - ra["indice_max"], 1),
            "sectores_en_alerta": rb["sectores_en_alerta"] - ra["sectores_en_alerta"],
            "poblacion_expuesta": rb["poblacion_expuesta"] - ra["poblacion_expuesta"],
        },
    }
