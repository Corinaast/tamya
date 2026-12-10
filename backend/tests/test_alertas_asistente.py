"""Pruebas de alertas. Las del asistente se agregan en la fase 5.
Responsable: Alertas, IA y Pruebas.
"""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.database import conexion
from app.repos import alertas as repo
from app.routers.alertas import router
from app.services.alertas import cargar_medidas, generar_alertas, tipo_por_indice

# App propia: así la prueba no depende de que main.py ya incluya el router
app = FastAPI()
app.include_router(router)
cliente = TestClient(app)


def sector(sector_id, indice):
    return {"sector_id": sector_id, "nombre": sector_id, "indice": indice,
            "factor_dominante": "profundidad_agua"}


def guardar_ejemplo():
    alertas = generar_alertas({"sectores": [sector("a", 55), sector("b", 82)]})
    with conexion() as con:
        cursor = con.execute(
            """INSERT INTO simulaciones (escenario_id, tipo_lluvia, intensidad_mm_h, duracion_h,
                   factor_drenaje, humedad_suelo, patron, indice_max, nivel_max,
                   sectores_en_alerta, poblacion_expuesta, resultado_json)
               VALUES ('sd-urbano', 'extrema', 60, 4, 1, 0.5, 'uniforme', 82, 'critico', 2, 0, '{}')"""
        )
        repo.guardar(con, cursor.lastrowid, alertas)
    return cursor.lastrowid


def test_medidas_completas():
    datos = cargar_medidas()
    assert set(datos["niveles"]) == {"bajo", "moderado", "alto", "critico"}
    assert len(datos["factores"]) == 8
    grupos = list(datos["niveles"].values()) + [f["medidas"] for f in datos["factores"].values()]
    assert all(m["fuente"] in datos["fuentes"] for grupo in grupos for m in grupo)


@pytest.mark.parametrize("indice, tipo", [
    (0, None), (49.9, None), (50, "preventiva"), (74.9, "preventiva"), (75, "critica"), (100, "critica"),
])
def test_umbrales(indice, tipo):
    assert tipo_por_indice(indice) == tipo


def test_criticas_primero():
    guardar_ejemplo()
    assert [a["tipo"] for a in cliente.get("/api/alertas").json()] == ["critica", "preventiva"]


def test_atender():
    guardar_ejemplo()
    alerta_id = cliente.get("/api/alertas").json()[0]["id"]
    assert cliente.patch(f"/api/alertas/{alerta_id}/atender").status_code == 200
    assert cliente.get("/api/alertas/resumen").json() == {"preventiva": 1, "critica": 0}
    assert cliente.patch("/api/alertas/9999/atender").status_code == 404


def test_borrado_en_cascada():
    simulacion_id = guardar_ejemplo()
    with conexion() as con:
        con.execute("DELETE FROM simulaciones WHERE id = ?", (simulacion_id,))
    assert repo.listar() == []
