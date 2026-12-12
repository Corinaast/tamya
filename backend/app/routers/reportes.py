"""Endpoints de informes descargables de la simulación actual.

Responsable: Backend y Simulación.
"""
from datetime import datetime

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from ..schemas.simulacion import ParametrosSimulacion
from ..services import orquestador, reportes

router = APIRouter(prefix="/api/reportes", tags=["Reportes"])

EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _datos(parametros: ParametrosSimulacion) -> dict:
    try:
        return reportes.reunir(parametros.model_dump())
    except orquestador.EscenarioNoEncontrado:
        raise HTTPException(404, f"No existe el escenario '{parametros.escenario_id}'")


def _descarga(contenido: bytes, tipo: str, escenario_id: str, extension: str) -> Response:
    nombre = f"tamya-reporte-{escenario_id}-{datetime.now():%Y%m%d-%H%M}.{extension}"
    return Response(contenido, media_type=tipo,
                    headers={"Content-Disposition": f'attachment; filename="{nombre}"'})


@router.post("/pdf", summary="Informe de la simulación en PDF")
def informe_pdf(parametros: ParametrosSimulacion):
    datos = _datos(parametros)
    return _descarga(reportes.pdf(datos), "application/pdf", datos["escenario"]["id"], "pdf")


@router.post("/excel", summary="Datos de la simulación en Excel")
def informe_excel(parametros: ParametrosSimulacion):
    datos = _datos(parametros)
    return _descarga(reportes.excel(datos), EXCEL, datos["escenario"]["id"], "xlsx")
