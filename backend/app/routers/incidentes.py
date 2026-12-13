"""Endpoints para registrar socavones, hundimientos y otros incidentes.

Responsable: Coordinación y GIS.
"""
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from ..repos import incidentes as repo
from ..schemas.incidente import TIPOS_INCIDENTE, Incidente, IncidenteCrear
from ..services import escenarios, fotos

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
    try:
        archivo = fotos.guardar(datos.foto) if datos.foto else None
    except fotos.FotoNoValida as error:
        raise HTTPException(422, str(error))
    return repo.crear(datos.model_dump(), sector["id"] if sector else None, archivo)


@router.get("/{incidente_id}/foto", summary="Fotografía de un incidente")
def foto(incidente_id: int):
    archivo = repo.archivo_foto(incidente_id)
    ruta = fotos.ruta(archivo) if archivo else None
    if ruta is None:
        raise HTTPException(404, "El incidente no tiene fotografía")
    return FileResponse(ruta, media_type=fotos.tipo_mime(archivo))


@router.delete("/{incidente_id}", status_code=204, summary="Elimina un incidente")
def eliminar(incidente_id: int):
    archivo = repo.archivo_foto(incidente_id)
    if not repo.eliminar(incidente_id):
        raise HTTPException(404, "Incidente no encontrado")
    if archivo:
        fotos.borrar(archivo)
