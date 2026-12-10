"""Contratos de datos de las simulaciones.

Responsable: Backend y Simulación.
"""
from typing import Literal

from pydantic import BaseModel, Field


class ParametrosSimulacion(BaseModel):
    escenario_id: str = Field(..., examples=["sd-urbano"])
    tipo_lluvia: Literal["moderada", "intensa", "extrema", "personalizada"] = "intensa"
    intensidad_mm_h: float = Field(30, ge=0, le=150, description="Intensidad de lluvia en mm/h")
    duracion_h: float = Field(3, gt=0, le=24, description="Duración de la lluvia en horas")
    factor_drenaje: float = Field(1.0, ge=0.1, le=2.0,
                                  description="1.0 = drenaje de diseño; 0.5 = obstruido a la mitad")
    humedad_suelo: Literal["seca", "normal", "saturada"] = "normal"
    patron: Literal["uniforme", "pico"] = "uniforme"
    etiqueta: str | None = Field(None, max_length=80)


class SimulacionResumen(BaseModel):
    id: int
    escenario_id: str
    etiqueta: str | None
    tipo_lluvia: str
    intensidad_mm_h: float
    duracion_h: float
    factor_drenaje: float
    humedad_suelo: str
    patron: str
    indice_max: float
    indice_promedio: float
    nivel_max: str
    sectores_en_alerta: int
    poblacion_expuesta: int
    creada_en: str
