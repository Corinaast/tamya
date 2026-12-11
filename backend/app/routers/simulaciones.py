"""Endpoints de simulación, historial, comparación y umbrales.

Responsable: Backend y Simulación.
"""
from fastapi import APIRouter, HTTPException, Query

from ..repos import alertas as repo_alertas
from ..repos import simulaciones as repo
from ..schemas.simulacion import ParametrosSimulacion, SimulacionResumen
from ..services import orquestador, simulador

router = APIRouter(prefix="/api/simulaciones", tags=["Simulaciones"])


def _ejecutar(parametros: ParametrosSimulacion) -> dict:
    try:
        return orquestador.ejecutar(parametros.model_dump())
    except orquestador.EscenarioNoEncontrado:
        raise HTTPException(404, f"No existe el escenario '{parametros.escenario_id}'")


@router.get("/presets", summary="Tipos de lluvia predefinidos")
def presets():
    return simulador.PRESETS_LLUVIA


@router.post("/previsualizar", summary="Simula sin guardar (simulador en vivo)")
def previsualizar(parametros: ParametrosSimulacion):
    return _ejecutar(parametros)


@router.post("", status_code=201, summary="Simula y guarda en el historial")
def crear(parametros: ParametrosSimulacion):
    resultado = _ejecutar(parametros)
    simulacion_id = repo.guardar(resultado, parametros.etiqueta)
    repo_alertas.guardar(simulacion_id, resultado["escenario_id"], resultado["alertas"])
    return resultado


@router.post("/umbrales", summary="Lluvia mínima que lleva a cada sector a nivel Alto y Crítico")
def umbrales(parametros: ParametrosSimulacion):
    try:
        return orquestador.umbrales(parametros.model_dump())
    except orquestador.EscenarioNoEncontrado:
        raise HTTPException(404, f"No existe el escenario '{parametros.escenario_id}'")


@router.get("", response_model=list[SimulacionResumen], summary="Historial de simulaciones")
def listar(escenario_id: str | None = None, limite: int = Query(50, ge=1, le=200)):
    return repo.listar(escenario_id, limite)


@router.get("/comparar", summary="Compara dos simulaciones guardadas")
def comparar(a: int, b: int):
    resultado_a, resultado_b = repo.obtener(a), repo.obtener(b)
    if resultado_a is None or resultado_b is None:
        raise HTTPException(404, "Alguna de las simulaciones no existe")
    if resultado_a["escenario_id"] != resultado_b["escenario_id"]:
        raise HTTPException(422, "Solo se pueden comparar simulaciones del mismo escenario")
    return orquestador.comparar(resultado_a, resultado_b)


@router.get("/{simulacion_id}", summary="Resultado completo de una simulación guardada")
def obtener(simulacion_id: int):
    resultado = repo.obtener(simulacion_id)
    if resultado is None:
        raise HTTPException(404, "Simulación no encontrada")
    return resultado


@router.delete("/{simulacion_id}", status_code=204, summary="Elimina una simulación y sus alertas")
def eliminar(simulacion_id: int):
    if not repo.eliminar(simulacion_id):
        raise HTTPException(404, "Simulación no encontrada")
