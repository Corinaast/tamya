"""Endpoint del asistente de voz (solo clima en Ecuador).

Responsable: Alertas, IA y Pruebas.
"""
from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from ..services import voz

router = APIRouter(prefix="/api/voz", tags=["Asistente de voz"])


class ConsultaVoz(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    pregunta: str = Field(min_length=2, max_length=300)
    ciudad_id: str | None = Field(default=None, max_length=80)


class RespuestaVoz(BaseModel):
    respuesta: str
    modo: str
    ciudad: str | None = None
    colgar: bool = False


@router.get("/info", summary="Motor que redacta las respuestas habladas: local o Grok")
def info():
    return {"modo": voz.modo(), "saludo": voz.PRESENTACION}


@router.post("/consultar", response_model=RespuestaVoz, summary="Pregunta hablada sobre el clima en Ecuador")
def consultar(consulta: ConsultaVoz):
    return voz.responder(consulta.pregunta, consulta.ciudad_id)
