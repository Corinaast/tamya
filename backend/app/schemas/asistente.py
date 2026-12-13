"""Contratos Pydantic del asistente explicativo.
Responsable: Alertas, IA y Pruebas.
"""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.simulacion import ParametrosSimulacion

Intencion = Literal[
    "por_que", "factores", "medidas", "prioridad",
    "drenaje", "umbral", "resumen", "fuera_de_alcance", "zona_segura",
]
ModoAsistente = Literal["local", "claude"]


class ConsultaAsistente(BaseModel):
    """Cuerpo de POST /api/asistente/consultar."""

    model_config = ConfigDict(str_strip_whitespace=True)

    pregunta: str = Field(min_length=3, max_length=300)
    simulacion_id: int | None = Field(default=None, ge=1)
    parametros: ParametrosSimulacion | None = None
    sector_id: str | None = Field(default=None, max_length=40)


class RespuestaAsistente(BaseModel):
    """Respuesta del asistente. Siempre indica de dónde salieron los datos."""

    respuesta: str = Field(min_length=1)
    intencion: Intencion
    fuentes: list[str] = Field(min_length=1)
    sugerencias: list[str] = Field(default_factory=list)
    modo: ModoAsistente = "local"
    sector_id: str | None = None


class InfoAsistente(BaseModel):
    """Respuesta de GET /api/asistente/info."""

    modo: ModoAsistente
    sugerencias: list[str]
