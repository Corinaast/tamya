"""Endpoints de escenarios demostrativos y su geometría.

Responsable: Coordinación y GIS.
"""
from fastapi import APIRouter, HTTPException

from ..services import escenarios

router = APIRouter(prefix="/api/escenarios", tags=["Escenarios"])


@router.get("", summary="Lista de escenarios disponibles")
def listar():
    return escenarios.listar()


@router.get("/{escenario_id}", summary="Detalle del escenario con sectores y cauce en GeoJSON")
def detalle(escenario_id: str):
    escenario = escenarios.obtener(escenario_id)
    if escenario is None:
        raise HTTPException(404, f"No existe el escenario '{escenario_id}'")
    return escenarios.detalle(escenario)
