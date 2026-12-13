"""Endpoints de Agua segura: pedidos de agua de las familias y viajes compartidos de tanquero.

Responsable: Backend y Simulación.
"""
from fastapi import APIRouter, HTTPException

from ..repos import agua as repo
from ..schemas.agua import CambioEstado, EscenarioAgua, GenerarViajes, Pedido, PedidoCrear
from ..services import agua, escenarios

router = APIRouter(prefix="/api/agua", tags=["Agua segura"])


def _escenario(escenario_id: str) -> dict:
    escenario = escenarios.obtener(escenario_id)
    if escenario is None:
        raise HTTPException(404, f"No existe el escenario '{escenario_id}'")
    return escenario


@router.get("/pedidos", response_model=list[Pedido], summary="Pedidos de agua del escenario")
def pedidos(escenario_id: str):
    _escenario(escenario_id)
    return repo.listar_pedidos(escenario_id)


@router.post("/pedidos", response_model=Pedido, status_code=201, summary="Registra un pedido de agua")
def crear_pedido(datos: PedidoCrear):
    escenario = _escenario(datos.escenario_id)
    if not escenarios.dentro_del_area(escenario, datos.lat, datos.lng):
        raise HTTPException(422, "El punto está fuera del área del escenario seleccionado")
    sector = escenarios.sector_en_punto(escenario, datos.lat, datos.lng)
    return repo.crear_pedido(datos.model_dump(), sector["id"] if sector else None)


@router.delete("/pedidos/{pedido_id}", status_code=204, summary="Elimina un pedido que sigue pendiente")
def eliminar_pedido(pedido_id: int):
    resultado = repo.eliminar_pedido(pedido_id)
    if resultado == "no_existe":
        raise HTTPException(404, "Pedido no encontrado")
    if resultado == "asignado":
        raise HTTPException(409, "El pedido ya va en un viaje y no se puede eliminar")


@router.get("/viajes", summary="Viajes de tanquero con sus pedidos")
def viajes(escenario_id: str):
    _escenario(escenario_id)
    return repo.listar_viajes(escenario_id)


@router.post("/viajes/generar", summary="Agrupa los pedidos pendientes en viajes compartidos")
def generar_viajes(datos: GenerarViajes):
    _escenario(datos.escenario_id)
    pendientes = repo.listar_pedidos(datos.escenario_id, solo_pendientes=True)
    armados, sin_asignar = agua.agrupar(pendientes, datos.capacidad_litros, datos.radio_m, datos.prioridades)
    creados = repo.guardar_viajes(datos.escenario_id, armados, datos.capacidad_litros, round(datos.costo_viaje * 100))
    return {
        "viajes_creados": creados,
        "pedidos_asignados": sum(len(v["pedidos"]) for v in armados),
        "sin_asignar": sin_asignar,
        "con_prioridad_de_riesgo": bool(datos.prioridades),
    }


@router.patch("/viajes/{viaje_id}/estado", summary="Avanza un viaje: confirmado, en camino, entregado")
def avanzar_viaje(viaje_id: int, datos: CambioEstado):
    resultado = repo.avanzar_viaje(viaje_id, datos.estado)
    if resultado == "no_existe":
        raise HTTPException(404, "Viaje no encontrado")
    if resultado == "orden":
        raise HTTPException(409, "El viaje debe pasar por cada estado en orden: confirmado, en camino, entregado")
    return {"id": viaje_id, "estado": datos.estado}


@router.get("/resumen", summary="Indicadores de Agua segura")
def resumen(escenario_id: str):
    _escenario(escenario_id)
    return repo.resumen(escenario_id)


@router.post("/demo", status_code=201, summary="Carga pedidos ficticios para la demostración")
def cargar_demo(datos: EscenarioAgua):
    _escenario(datos.escenario_id)
    return {"pedidos_creados": repo.sembrar_demostrativos(datos.escenario_id)}


@router.delete("", status_code=204, summary="Borra los pedidos y los viajes del escenario")
def reiniciar(escenario_id: str):
    _escenario(escenario_id)
    repo.reiniciar(escenario_id)
