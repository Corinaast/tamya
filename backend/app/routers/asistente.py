"""Endpoint del asistente explicativo.

Responsable: Alertas, IA y Pruebas.
"""
from fastapi import APIRouter, HTTPException

from .. import config
from ..repos import simulaciones as repo_simulaciones
from ..schemas.asistente import ConsultaAsistente, RespuestaAsistente
from ..services import asistente, orquestador

router = APIRouter(prefix="/api/asistente", tags=["Asistente"])

HERRAMIENTAS = {"simular": orquestador.ejecutar, "umbrales": orquestador.umbrales}


@router.get("/info", summary="Modo de funcionamiento y preguntas sugeridas")
def info():
    return {"modo": config.IA_MODO, "sugerencias": asistente.SUGERENCIAS_BASE}


@router.post("/consultar", response_model=RespuestaAsistente, summary="Pregunta al asistente")
def consultar(consulta: ConsultaAsistente):
    if consulta.simulacion_id is not None:
        resultado = repo_simulaciones.obtener(consulta.simulacion_id)
        if resultado is None:
            raise HTTPException(404, "Simulación no encontrada")
    elif consulta.parametros is not None:
        try:
            resultado = orquestador.ejecutar(consulta.parametros.model_dump())
        except orquestador.EscenarioNoEncontrado:
            raise HTTPException(404, "Escenario no encontrado")
    else:
        raise HTTPException(422, "Ejecute una simulación antes de consultar al asistente")
    return asistente.responder(consulta.pregunta, resultado, HERRAMIENTAS, consulta.sector_id)
