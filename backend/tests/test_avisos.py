"""Pruebas del aviso a la comunidad (voz, WhatsApp y tarjeta imprimible).

Responsable: Alertas, IA y Pruebas.
"""
import pytest

from app.services import alertas, orquestador

SANTO_DOMINGO = "santo-domingo-santo-domingo-de-los-tsachilas"
LLUVIA_EXTREMA = {"escenario_id": "sd-urbano", "tipo_lluvia": "extrema", "intensidad_mm_h": 60,
                  "duracion_h": 4, "factor_drenaje": 1.0, "humedad_suelo": "normal", "patron": "uniforme"}


@pytest.fixture
def alertas_extremas(parametros_intensa):
    resultado = orquestador.ejecutar({**parametros_intensa, "intensidad_mm_h": 60, "duracion_h": 4})
    assert resultado["alertas"], "la lluvia extrema debe generar alertas"
    return resultado["alertas"]


def test_cada_alerta_trae_su_aviso(alertas_extremas):
    for alerta in alertas_extremas:
        aviso = alerta["aviso"]
        assert aviso["voz"] and aviso["whatsapp"]
        assert aviso["tarjeta"]["sector"] == alerta["sector_nombre"]
        assert 1 <= len(aviso["tarjeta"]["medidas"]) <= 3


def test_el_aviso_no_se_confunde_con_uno_oficial(alertas_extremas):
    for alerta in alertas_extremas:
        aviso = alerta["aviso"]
        for texto in (aviso["voz"], aviso["whatsapp"]):
            assert "ECU 911" in texto
            assert "Simulación" in texto or "SIMULACIÓN" in texto
            assert "demostrativos" in texto
        assert "No es un aviso oficial" in aviso["tarjeta"]["pie"]


def test_el_titulo_corresponde_al_tipo(alertas_extremas):
    for alerta in alertas_extremas:
        titulo = alerta["aviso"]["tarjeta"]["titulo"]
        assert titulo == ("ALERTA CRÍTICA" if alerta["tipo"] == "critica" else "ALERTA PREVENTIVA")
        assert titulo in alerta["aviso"]["whatsapp"]


def test_la_voz_no_usa_abreviaturas(alertas_extremas):
    for alerta in alertas_extremas:
        voz = alerta["aviso"]["voz"]
        assert "centímetros" in voz
        assert " cm" not in voz and "/100" not in voz


def test_la_medida_de_la_alerta_es_la_primera_del_aviso(alertas_extremas):
    for alerta in alertas_extremas:
        assert alerta["aviso"]["tarjeta"]["medidas"][0] in alerta["mensaje"]


@pytest.mark.parametrize("minutos,esperado", [
    (230, "3 horas y 50 minutos"),
    (60, "1 hora"),
    (40, "40 minutos"),
    (61, "1 hora y 1 minuto"),
])
def test_tiempo_hablado(minutos, esperado):
    assert alertas.tiempo_hablado(minutos) == esperado


def test_aviso_de_ciudad_junta_todos_los_sectores_en_alerta():
    resultado = orquestador.ejecutar(LLUVIA_EXTREMA)
    aviso = resultado["aviso_ciudad"]
    assert resultado["ciudad"]["id"] == SANTO_DOMINGO
    assert aviso["sectores"] == [a["sector_nombre"] for a in resultado["alertas"]]
    assert len(aviso["sectores"]) >= 2
    assert "Avisos para Santo Domingo" in aviso["whatsapp"]
    for nombre in aviso["sectores"]:
        assert f"*{nombre}*" in aviso["whatsapp"]
    assert "No es un aviso oficial" in aviso["whatsapp"]


def test_sin_sectores_en_alerta_no_hay_aviso_de_ciudad():
    resultado = orquestador.ejecutar({**LLUVIA_EXTREMA, "tipo_lluvia": "ligera", "intensidad_mm_h": 2, "duracion_h": 1})
    assert resultado["alertas"] == []
    assert resultado["aviso_ciudad"] is None
