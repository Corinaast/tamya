"""Pruebas del asistente de voz (solo clima en Ecuador).

Responsable: Alertas, IA y Pruebas.
No usan internet: el pronóstico de Open-Meteo se reemplaza por datos fijos.
"""
import pytest

from app import config
from app.services import clima, voz

PRONOSTICO = {
    "actual": {"temperatura_c": 14.2, "descripcion": "Lluvia moderada", "humedad_pct": 90, "lluvia_mm": 1.2},
    "resumen": {"llovera": True, "lluvia_total_mm": 18.5, "lluvia_max_mm_h": 9.0,
                "hora_max": "2026-12-11T16:00", "probabilidad_max": 95},
}
SECO = {
    "actual": {"temperatura_c": 27.6, "descripcion": "Despejado", "humedad_pct": 60, "lluvia_mm": 0},
    "resumen": {"llovera": False, "lluvia_total_mm": 0, "lluvia_max_mm_h": 0,
                "hora_max": "2026-12-11T16:00", "probabilidad_max": 5},
}


@pytest.fixture
def con_lluvia(monkeypatch):
    pedidos = []

    def pronostico(lat, lng, horas=24):
        pedidos.append((lat, lng))
        return PRONOSTICO
    monkeypatch.setattr(clima, "pronostico", pronostico)
    monkeypatch.setattr(config, "XAI_API_KEY", "")
    return pedidos


def test_encuentra_la_ciudad_dentro_de_la_frase():
    assert voz.buscar_ciudad("¿Va a llover hoy en Quito?")["id"] == "quito-pichincha"
    assert voz.buscar_ciudad("oye, y en santo domingo qué tal")["nombre"] == "Santo Domingo"
    assert voz.buscar_ciudad("¿cómo está el clima?") is None


def test_responde_el_clima_de_la_ciudad_nombrada(con_lluvia):
    r = voz.responder("¿Va a llover hoy en Quito?")
    assert r["ciudad"] == "Quito" and r["modo"] == "local" and not r["colgar"]
    assert "En Quito ahora hay 14 grados" in r["respuesta"]
    assert "cerca de las 16:00" in r["respuesta"]
    assert "lluvia fuerte" in r["respuesta"]
    assert len(con_lluvia) == 1


def test_sin_ciudad_usa_la_del_panel(con_lluvia):
    r = voz.responder("¿necesito paraguas?", "guayaquil-guayas")
    assert r["ciudad"] == "Guayaquil"


def test_dia_seco(monkeypatch):
    monkeypatch.setattr(clima, "pronostico", lambda lat, lng, horas=24: SECO)
    monkeypatch.setattr(config, "XAI_API_KEY", "")
    r = voz.responder("clima en Guayaquil y el tráfico")
    assert "No se espera lluvia importante" in r["respuesta"]
    assert "no debería haber problemas de tránsito" in r["respuesta"]


def test_solo_habla_de_clima_en_ecuador(con_lluvia):
    r = voz.responder("cuéntame un chiste de fútbol")
    assert r["respuesta"] == voz.FUERA_DE_TEMA and con_lluvia == []


def test_saludo_y_despedida(con_lluvia):
    assert voz.responder("hola")["respuesta"] == voz.PRESENTACION
    assert voz.responder("gracias, adiós")["colgar"] is True


def test_si_no_hay_internet_lo_dice(monkeypatch):
    def falla(lat, lng, horas=24):
        raise clima.ClimaNoDisponible("sin red")
    monkeypatch.setattr(clima, "pronostico", falla)
    assert voz.responder("clima en Quito")["respuesta"] == voz.SIN_CLIMA


def test_con_clave_redacta_grok_y_si_falla_responde_local(con_lluvia, monkeypatch):
    monkeypatch.setattr(config, "XAI_API_KEY", "clave-de-prueba")
    monkeypatch.setattr(voz, "_preguntar_a_grok", lambda p, c, d: "En Quito llueve fuerte esta tarde.")
    r = voz.responder("clima en Quito")
    assert r["modo"] == "grok" and r["respuesta"] == "En Quito llueve fuerte esta tarde."
    monkeypatch.setattr(voz, "_preguntar_a_grok", lambda p, c, d: None)
    assert voz.responder("clima en Quito")["modo"] == "local"


def test_endpoint_de_voz(cliente, con_lluvia):
    assert cliente.get("/api/voz/info").json()["modo"] == "local"
    r = cliente.post("/api/voz/consultar", json={"pregunta": "¿llueve en Quito?"})
    assert r.status_code == 200 and r.json()["ciudad"] == "Quito"
    assert cliente.post("/api/voz/consultar", json={"pregunta": "a"}).status_code == 422
