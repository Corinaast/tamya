"""Contratos de datos de Agua segura (pedidos de agua y viajes de tanquero).

Responsable: Backend y Simulación.
"""
from typing import Literal

from pydantic import BaseModel, Field


class PedidoCrear(BaseModel):
    escenario_id: str
    nombre: str = Field(..., min_length=2, max_length=60, description="Nombre de la familia o de quien pide")
    direccion: str = Field(..., min_length=4, max_length=140, description="Referencia para encontrar la casa")
    lat: float = Field(..., ge=-5.1, le=1.7)
    lng: float = Field(..., ge=-81.2, le=-75.1)
    litros: int = Field(..., ge=20, le=20000)
    personas: int = Field(1, ge=1, le=60)


class Pedido(BaseModel):
    id: int
    escenario_id: str
    sector_id: str | None
    sector_nombre: str
    nombre: str
    direccion: str
    lat: float
    lng: float
    litros: int
    personas: int
    estado: str
    viaje_id: int | None
    costo: float | None
    es_demo: bool
    creado_en: str


class GenerarViajes(BaseModel):
    escenario_id: str
    capacidad_litros: int = Field(8000, ge=500, le=40000)
    costo_viaje: float = Field(40.0, ge=0, le=2000, description="Costo de un viaje del tanquero, en dólares")
    radio_m: int = Field(1000, ge=100, le=5000)
    # Índice de riesgo de cada sector en la simulación que está en pantalla (0 a 100)
    prioridades: dict[str, float] = Field(default_factory=dict)


class CambioEstado(BaseModel):
    estado: Literal["en_camino", "entregado"]


class EscenarioAgua(BaseModel):
    escenario_id: str
