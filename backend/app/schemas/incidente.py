"""Contratos de datos de los incidentes (socavones, hundimientos y similares).

Responsable: Coordinación y GIS.
"""
from typing import Literal

from pydantic import BaseModel, Field

TIPOS_INCIDENTE = {
    "socavon": "Socavón",
    "hundimiento": "Hundimiento de calzada o vereda",
    "colapso_alcantarilla": "Colapso de alcantarilla o colector",
    "anegamiento": "Calle anegada",
    "deslizamiento": "Deslizamiento menor",
}


class IncidenteCrear(BaseModel):
    escenario_id: str
    tipo: Literal["socavon", "hundimiento", "colapso_alcantarilla", "anegamiento", "deslizamiento"]
    severidad: Literal["leve", "moderada", "grave"]
    descripcion: str = Field(..., min_length=5, max_length=300)
    lat: float = Field(..., ge=-5.1, le=1.7, description="Latitud dentro de Ecuador continental")
    lng: float = Field(..., ge=-81.2, le=-75.1, description="Longitud dentro de Ecuador continental")
    reportado_por: str = Field("Anónimo", max_length=60)
    # Fotografía opcional como data URL (JPEG, PNG o WebP). El panel la reduce antes de enviarla.
    foto: str | None = Field(None, max_length=3_000_000)


class Incidente(BaseModel):
    id: int
    escenario_id: str
    sector_id: str | None
    tipo: str
    severidad: str
    descripcion: str
    lat: float
    lng: float
    reportado_por: str
    es_demo: bool
    creado_en: str
    foto_url: str | None = None
