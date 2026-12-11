"""Endpoints de clima real: pronóstico, días lluviosos y fuentes oficiales.

Responsable: Backend y Simulación.
Cada respuesta trae "serie_mm_h", la lluvia por hora lista para enviarla al
simulador en el campo lluvia_horaria_mm_h.
El lugar se indica con escenario_id (centro del escenario) o con ciudad_id (cualquier
ciudad del catálogo de ciudades del Ecuador).
"""
from datetime import date

from fastapi import APIRouter, HTTPException, Query

from ..services import ciudades, clima, escenarios

router = APIRouter(prefix="/api/clima", tags=["Clima real"])


def _centro(escenario_id: str | None, ciudad_id: str | None) -> tuple[float, float]:
    if ciudad_id:
        ciudad = ciudades.obtener(ciudad_id)
        if ciudad is None:
            raise HTTPException(404, f"No existe la ciudad '{ciudad_id}'")
        return ciudad["lat"], ciudad["lng"]
    if not escenario_id:
        raise HTTPException(422, "Indique escenario_id o ciudad_id")
    escenario = escenarios.obtener(escenario_id)
    if escenario is None:
        raise HTTPException(404, f"No existe el escenario '{escenario_id}'")
    lat, lng = escenario["centro"]
    return lat, lng


def _consultar(funcion, *argumentos):
    try:
        return funcion(*argumentos)
    except clima.ClimaNoDisponible as error:
        raise HTTPException(503, str(error))


@router.get("/fuentes", summary="Fuentes oficiales de Ecuador y fuente de los datos de clima")
def fuentes():
    return {"datos": clima.FUENTE, "oficiales": clima.FUENTES_OFICIALES}


@router.get("/pronostico", summary="Clima actual y lluvia de las próximas horas en el escenario o la ciudad")
def pronostico(escenario_id: str | None = None, ciudad_id: str | None = None, horas: int = Query(24, ge=6, le=24)):
    datos = _consultar(clima.pronostico, *_centro(escenario_id, ciudad_id), horas)
    datos["serie_mm_h"] = clima.recortar_serie([h["lluvia_mm"] for h in datos["horas"]])
    return datos


@router.get("/dias-lluviosos", summary="Días con más lluvia de los últimos años (reanálisis ERA5)")
def dias_lluviosos(escenario_id: str | None = None, ciudad_id: str | None = None,
                   anios: int = Query(2, ge=1, le=10), limite: int = Query(6, ge=1, le=20)):
    return _consultar(clima.dias_lluviosos, *_centro(escenario_id, ciudad_id), anios, limite)


@router.get("/historico", summary="Lluvia hora por hora de un día pasado")
def historico(fecha: date, escenario_id: str | None = None, ciudad_id: str | None = None):
    lat, lng = _centro(escenario_id, ciudad_id)
    try:
        datos = _consultar(clima.historico_dia, lat, lng, fecha)
    except ValueError as error:
        raise HTTPException(422, str(error))
    datos["serie_mm_h"] = clima.recortar_serie([h["lluvia_mm"] for h in datos["horas"]])
    return datos
