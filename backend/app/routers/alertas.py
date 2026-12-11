"""Endpoints de alertas.
Responsable: Alertas, IA y Pruebas.
"""
from fastapi import APIRouter, HTTPException

from app.repos import alertas as repo

router = APIRouter(prefix="/api/alertas", tags=["Alertas"])


@router.get("", summary="Alertas registradas, primero las críticas")
def listar(solo_activas: bool = False):
    return repo.listar(solo_activas)


@router.get("/resumen", summary="Conteo de alertas activas por tipo")
def resumen():
    return repo.resumen()


@router.patch("/{alerta_id}/atender", summary="Marca una alerta como atendida")
def atender(alerta_id: int):
    if not repo.atender(alerta_id):
        raise HTTPException(404, "Alerta no encontrada")
    return {"id": alerta_id, "atendida": True}
