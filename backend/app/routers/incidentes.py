"""Endpoints para registrar socavones, hundimientos y otros incidentes.

Responsable: Coordinación y GIS.
"""
from fastapi import APIRouter, HTTPException

from ..repos import incidentes as repo
from ..schemas.incidente import TIPOS_INCIDENTE, Incidente, IncidenteCrear
from ..services import escenarios

router = APIRouter(prefix="/api/incidentes", tags=["Incidentes"])


@router.get("/tipos", summary="Catálogo de tipos de incidente")
def tipos():
    return TIPOS_INCIDENTE


@router.get("", response_model=list[Incidente], summary="Incidentes registrados")
def listar(escenario_id: str | None = None):
    return repo.listar(escenario_id)


@router.post("", response_model=Incidente, status_code=201, summary="Registra un incidente")
def crear(datos: IncidenteCrear):
    escenario = escenarios.obtener(datos.escenario_id)
    if escenario is None:
        raise HTTPException(404, f"No existe el escenario '{datos.escenario_id}'")
    if not escenarios.dentro_del_area(escenario, datos.lat, datos.lng):
        raise HTTPException(422, "El punto está fuera del área del escenario seleccionado")
    sector = escenarios.sector_en_punto(escenario, datos.lat, datos.lng)
    return repo.crear(datos.model_dump(), sector["id"] if sector else None)


@router.delete("/{incidente_id}", status_code=204, summary="Elimina un incidente")
def eliminar(incidente_id: int):
    if not repo.eliminar(incidente_id):
        raise HTTPException(404, "Incidente no encontrado")
