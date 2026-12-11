"""Configuración común de las pruebas.
Responsable: Alertas, IA y Pruebas.
"""
import pytest
from fastapi.testclient import TestClient

from app import config
from app.database import inicializar_bd
from app.main import app
from app.services import escenarios


@pytest.fixture(autouse=True)
def bd_temporal(tmp_path, monkeypatch):
    """Cada prueba usa una base nueva y nunca toca tamya.db."""
    ruta = tmp_path / "prueba.db"
    monkeypatch.setattr(config, "DB_PATH", ruta)
    inicializar_bd()
    return ruta


@pytest.fixture
def cliente():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def escenario_urbano():
    return escenarios.obtener("sd-urbano")


@pytest.fixture
def parametros_intensa():
    return {
        "escenario_id": "sd-urbano", "tipo_lluvia": "intensa", "intensidad_mm_h": 30,
        "duracion_h": 3, "factor_drenaje": 1.0, "humedad_suelo": "normal", "patron": "uniforme",
    }
