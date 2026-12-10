"""Configuración común de las pruebas.
Responsable: Alertas, IA y Pruebas.
"""
import pytest

from app import config
from app.database import inicializar_bd


@pytest.fixture(autouse=True)
def bd_temporal(tmp_path, monkeypatch):
    """Cada prueba usa una base vacía y nunca toca tamya.db."""
    ruta = tmp_path / "prueba.db"
    monkeypatch.setattr(config, "RUTA_BD", ruta)
    inicializar_bd()
    return ruta
