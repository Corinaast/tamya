"""Endpoints del catálogo de ciudades del Ecuador.

Responsable: Coordinación y GIS.
"""
from fastapi import APIRouter, HTTPException

from ..services import ciudades

router = APIRouter(prefix="/api/ciudades", tags=["Ciudades"])


@router.get("", summary="Ciudades del Ecuador, con filtro por nombre, provincia y antecedentes")
def listar(q: str | None = None, provincia: str | None = None, antecedentes: bool = False):
    return ciudades.listar(q, provincia, antecedentes)


@router.get("/resumen", summary="Cuántas ciudades hay y cuántas tienen antecedentes de inundación")
def resumen():
    return ciudades.resumen()


@router.get("/provincias", summary="Provincias con sus ciudades y las inundaciones registradas en 2024")
def provincias():
    return ciudades.provincias()


@router.get("/fuentes", summary="Fuentes de los antecedentes y de las coordenadas")
def fuentes():
    return ciudades.fuentes()


@router.get("/{ciudad_id}", summary="Detalle de una ciudad")
def detalle(ciudad_id: str):
    ciudad = ciudades.obtener(ciudad_id)
    if ciudad is None:
        raise HTTPException(404, f"No existe la ciudad '{ciudad_id}'")
    return ciudad
