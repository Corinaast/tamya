"""Endpoints generales: salud del servicio, información y estadísticas del panel.

Responsable: Backend y Simulación.
"""
from fastapi import APIRouter

from .. import config
from ..repos import alertas as repo_alertas
from ..repos import incidentes as repo_incidentes
from ..repos import simulaciones as repo_simulaciones

router = APIRouter(prefix="/api", tags=["Sistema"])

EQUIPO = [
    {"nombre": "Corina Acosta", "cargo": "Coordinadora general y líder de GIS y mapas"},
    {"nombre": "Yeiko Vélez", "cargo": "Líder de backend y motor de simulación"},
    {"nombre": "Diego Montesdeoca", "cargo": "Líder de frontend y experiencia de usuario"},
    {"nombre": "Christopher Villareal", "cargo": "Líder de alertas, asistente inteligente y pruebas"},
]


@router.get("/salud", summary="Comprueba que la API responde")
def salud():
    return {"estado": "ok", "version": config.APP_VERSION}


@router.get("/sistema/info", summary="Datos del sistema y aviso de uso")
def info():
    return {
        "nombre": config.APP_NOMBRE,
        "nombre_completo": config.APP_NOMBRE_COMPLETO,
        "version": config.APP_VERSION,
        "aviso": config.AVISO_DEMO,
        "ia_modo": config.IA_MODO,
        "equipo": EQUIPO,
    }


@router.get("/estadisticas/resumen", summary="Indicadores generales para el panel")
def estadisticas():
    return {
        "simulaciones_total": repo_simulaciones.contar(),
        "incidentes_total": repo_incidentes.contar(),
        "alertas": repo_alertas.resumen(),
        "ultima_simulacion": repo_simulaciones.ultima(),
    }
