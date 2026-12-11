"""Contratos Pydantic de las simulaciones.
Responsable: Backend y Simulación.
"""
from typing import Literal

from pydantic import BaseModel, Field

from app import config

TipoLluvia = Literal["moderada", "intensa", "extrema", "personalizada"]
Patron = Literal["uniforme", "pico"]
Nivel = Literal["bajo", "moderado", "alto", "critico"]
TipoAlerta = Literal["preventiva", "critica"]


class ParametrosSimulacion(BaseModel):
    """Lo que el usuario configura en el simulador."""

    escenario_id: str = Field(min_length=1, max_length=40)
    tipo_lluvia: TipoLluvia = "personalizada"
    intensidad_mm_h: float = Field(ge=config.INTENSIDAD_MIN, le=config.INTENSIDAD_MAX)
    duracion_h: float = Field(ge=config.DURACION_MIN, le=config.DURACION_MAX)
    factor_drenaje: float = Field(default=1.0, ge=config.DRENAJE_MIN, le=config.DRENAJE_MAX)
    humedad_suelo: float = Field(default=0.5, ge=0, le=1)
    patron: Patron = "uniforme"
    etiqueta: str | None = Field(default=None, max_length=80)


class SerieTemporal(BaseModel):
    """Una posición por cada paso de 10 minutos. Las tres listas miden lo mismo."""

    minutos: list[int]
    lluvia_mm_h: list[float]
    nivel_cauce_m: list[float]


class ResultadoSector(BaseModel):
    sector_id: str
    nombre: str
    indice: float = Field(ge=0, le=100)
    nivel: Nivel
    profundidad_max_cm: float = Field(ge=0)
    minuto_pico: int = Field(ge=0)
    amenaza: float = Field(ge=0, le=1)
    vulnerabilidad: float = Field(ge=0, le=1)
    exposicion: float = Field(ge=0, le=1)
    factor_dominante: str
    aportes_pct: dict[str, float]
    lamina_cm: list[float]


class ResumenSimulacion(BaseModel):
    indice_max: float = Field(ge=0, le=100)
    nivel_max: Nivel
    sector_indice_max: str
    sectores_en_alerta: int = Field(ge=0)
    total_sectores: int = Field(ge=1)
    poblacion_expuesta: int = Field(ge=0)
    nivel_cauce_max_m: float
    hay_desborde: bool
    lluvia_acumulada_mm: float = Field(ge=0)


class AlertaResultado(BaseModel):
    sector_id: str
    sector_nombre: str
    tipo: TipoAlerta
    indice: float
    mensaje: str
    medida: str


class ResultadoSimulacion(BaseModel):
    """Respuesta de previsualizar y de guardar. El frontend usa solo esto."""

    parametros: ParametrosSimulacion
    resumen: ResumenSimulacion
    serie: SerieTemporal
    sectores: list[ResultadoSector]
    alertas: list[AlertaResultado]


class SimulacionGuardada(BaseModel):
    """Respuesta de POST /api/simulaciones (201)."""

    id: int
    alertas_registradas: int
    resultado: ResultadoSimulacion


class ItemHistorial(BaseModel):
    id: int
    escenario_id: str
    etiqueta: str | None
    tipo_lluvia: TipoLluvia
    intensidad_mm_h: float
    duracion_h: float
    indice_max: float
    nivel_max: Nivel
    sectores_en_alerta: int
    poblacion_expuesta: int
    creada_en: str


class UmbralSector(BaseModel):
    """Lluvia mínima con la que el sector llega a Alto y a Crítico.

    Es None si con 150 mm/h nunca llega a ese nivel.
    """

    sector_id: str
    nombre: str
    lluvia_alto_mm_h: float | None
    lluvia_critico_mm_h: float | None


class FilaComparacion(BaseModel):
    sector_id: str
    nombre: str
    indice_a: float
    indice_b: float
    diferencia: float
    nivel_a: Nivel
    nivel_b: Nivel


class Comparacion(BaseModel):
    a: int
    b: int
    escenario_id: str
    filas: list[FilaComparacion]
    indice_max_a: float
    indice_max_b: float
    sectores_en_alerta_a: int
    sectores_en_alerta_b: int