"""Prueba mínima de la fase 0: la API responde.

Responsable: Alertas, IA y Pruebas.
"""
from fastapi.testclient import TestClient

from app.main import app


def test_salud():
    respuesta = TestClient(app).get("/api/salud")
    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "ok"
