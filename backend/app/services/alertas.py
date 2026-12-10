"""Reglas de alerta de TAMYA.
Responsable: Alertas, IA y Pruebas.
Funciones puras: no leen ni escriben en la base de datos.
"""
import json
from functools import lru_cache

from app import config


@lru_cache
def cargar_medidas():
    ruta = config.CARPETA_DATOS / "medidas.json"
    return json.loads(ruta.read_text(encoding="utf-8"))


def tipo_por_indice(indice):
    """Devuelve 'critica', 'preventiva' o None."""
    if indice >= config.UMBRAL_CRITICA:
        return "critica"
    if indice >= config.UMBRAL_PREVENTIVA:
        return "preventiva"
    return None


def _crear_alerta(sector, tipo):
    medidas = cargar_medidas()
    factor = medidas["factores"].get(sector.get("factor_dominante"))
    nivel = "critico" if tipo == "critica" else "alto"

    # En crítica manda la medida del nivel; en preventiva, la del factor
    if tipo == "preventiva" and factor:
        medida = factor["medidas"][0]["texto"]
    else:
        medida = medidas["niveles"][nivel][0]["texto"]

    titulo = "ALERTA CRÍTICA" if tipo == "critica" else "ALERTA PREVENTIVA"
    mensaje = f"{titulo} (simulación) en {sector['nombre']}: índice {sector['indice']:.1f} de 100."
    if factor:
        mensaje += f" Factor principal: {factor['nombre'].lower()}."

    return {
        "sector_id": sector["sector_id"],
        "sector_nombre": sector["nombre"],
        "tipo": tipo,
        "indice": sector["indice"],
        "mensaje": mensaje,
        "medida": medida,
    }


def generar_alertas(resultado):
    """Recibe el resultado de la simulación y devuelve las alertas, la más grave primero."""
    alertas = []
    for sector in resultado["sectores"]:
        tipo = tipo_por_indice(sector["indice"])
        if tipo:
            alertas.append(_crear_alerta(sector, tipo))
    return sorted(alertas, key=lambda a: a["indice"], reverse=True)
