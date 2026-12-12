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
    monkeypatch.setattr(config, "GROQ_API_KEYS", [])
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
    monkeypatch.setattr(config, "GROQ_API_KEYS", [])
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
    monkeypatch.setattr(config, "GROQ_API_KEYS", [])
    assert voz.responder("clima en Quito")["respuesta"] == voz.SIN_CLIMA


def test_las_claves_se_usan_por_turnos_y_si_una_falla_sigue_la_otra(con_lluvia, monkeypatch):
    monkeypatch.setattr(config, "GROQ_API_KEYS", ["clave-a", "clave-b", "clave-c"])
    monkeypatch.setattr(voz, "_turno", 0)
    usadas = []
    agotadas = set()

    def llamar(proveedor, mensajes):
        usadas.append(proveedor["clave"])
        return None if proveedor["clave"] in agotadas else f"Respuesta de {proveedor['clave']}"
    monkeypatch.setattr(voz, "_llamar", llamar)

    primeras = [voz.responder("clima en Quito")["respuesta"] for _ in range(4)]
    assert primeras == ["Respuesta de clave-a", "Respuesta de clave-b", "Respuesta de clave-c", "Respuesta de clave-a"]

    usadas.clear()
    agotadas.add("clave-b")           # le toca a clave-b, pero se quedó sin cupo
    r = voz.responder("clima en Quito")
    assert usadas == ["clave-b", "clave-c"]
    assert r["respuesta"] == "Respuesta de clave-c" and r["modo"] == "groq"

    agotadas.update({"clave-a", "clave-c"})   # todas agotadas: responde con las reglas locales
    r = voz.responder("clima en Quito")
    assert r["modo"] == "local" and "En Quito ahora hay 14 grados" in r["respuesta"]


def test_endpoint_de_voz(cliente, con_lluvia):
    assert cliente.get("/api/voz/info").json()["modo"] == "local"
    r = cliente.post("/api/voz/consultar", json={"pregunta": "¿llueve en Quito?"})
    assert r.status_code == 200 and r.json()["ciudad"] == "Quito"
    assert cliente.post("/api/voz/consultar", json={"pregunta": "a"}).status_code == 422
