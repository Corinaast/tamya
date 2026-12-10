"""Contratos Pydantic del asistente explicativo.
Responsable: Alertas, IA y Pruebas.
"""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.simulacion import ParametrosSimulacion

Intencion = Literal[
    "por_que", "factores", "medidas", "prioridad",
    "drenaje", "umbral", "resumen", "fuera_de_alcance",
]
ModoAsistente = Literal["local", "claude"]


class ConsultaAsistente(BaseModel):
    """Cuerpo de POST /api/asistente/consultar."""

    model_config = ConfigDict(str_strip_whitespace=True)

    pregunta: str = Field(min_length=3, max_length=300)
    simulacion_id: int | None = Field(default=None, ge=1)
    parametros: ParametrosSimulacion | None = None
    sector_id: str | None = Field(default=None, max_length=40)

    @model_validator(mode="after")
    def exigir_un_origen(self):
        """Se necesita una simulación guardada o sus parámetros, no ambos."""
        if (self.simulacion_id is None) == (self.parametros is None):
            raise ValueError("Envíe simulacion_id o parametros (solo uno).")
        return self


class RespuestaAsistente(BaseModel):
    """Respuesta del asistente. Siempre indica de dónde salieron los datos."""

    respuesta: str = Field(min_length=1)
    intencion: Intencion
    fuentes: list[str] = Field(min_length=1)
    sugerencias: list[str] = Field(default_factory=list)
    modo: ModoAsistente = "local"


class InfoAsistente(BaseModel):
    """Respuesta de GET /api/asistente/info."""

    modo: ModoAsistente
    sugerencias: list[str]
