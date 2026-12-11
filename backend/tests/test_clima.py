"""Pruebas del clima real y de la simulación con lluvia por hora.

Responsable: Backend y Simulación.
No usan internet: reemplazan la descarga de Open-Meteo por datos fijos.
"""
from datetime import date, timedelta

import pytest

from app.schemas.simulacion import ParametrosSimulacion
from app.services import ciudades, clima, orquestador, simulador

PRONOSTICO_FALSO = {
    "current": {"time": "2026-12-09T22:15", "temperature_2m": 22.9, "relative_humidity_2m": 99,
                "precipitation": 0.1, "weather_code": 61, "is_day": 0},
    "hourly": {
        "time": [f"2026-12-09T{h:02d}:00" for h in range(24)] + [f"2026-12-10T{h:02d}:00" for h in range(24)],
        "precipitation": [0.0] * 22 + [2.0, 8.4, 3.0] + [0.0] * 23,
        "precipitation_probability": [10] * 22 + [80, 95, 70] + [5] * 23,
        "temperature_2m": [24.0] * 48,
        "weather_code": [3] * 22 + [63, 65, 61] + [2] * 23,
    },
}


@pytest.fixture
def sin_internet(monkeypatch):
    """Simula Open-Meteo: devuelve PRONOSTICO_FALSO o el día histórico pedido."""
    def descargar(url, parametros, tipo):
        if url == clima.URL_PRONOSTICO:
            return PRONOSTICO_FALSO
        if "daily" in parametros:
            return {"daily": {"time": ["2025-01-01", "2025-01-02", "2025-01-03"],
                              "precipitation_sum": [12.0, None, 121.2]}}
        return {"hourly": {"time": [f"{parametros['start_date']}T{h:02d}:00" for h in range(24)],
                           "precipitation": [3.0, 16.1, 24.4, 9.1] + [0.0] * 20}}
    monkeypatch.setattr(clima, "_descargar", descargar)


def test_pronostico_empieza_en_la_hora_actual(sin_internet):
    datos = clima.pronostico(-0.254, -79.17)
    assert datos["horas"][0]["hora"] == "2026-12-09T22:00"
    assert len(datos["horas"]) == 24
    assert datos["actual"]["descripcion"] == "Lluvia ligera"


def test_resumen_dice_si_va_a_llover(sin_internet):
    resumen = clima.pronostico(-0.254, -79.17)["resumen"]
    assert resumen["llovera"] is True
    assert resumen["lluvia_max_mm_h"] == 8.4
    assert resumen["hora_max"] == "2026-12-09T23:00"
    assert "Sí, probablemente llueva" in resumen["texto"]
    assert "8,4 mm" in resumen["texto"]  # coma decimal, como el resto de la interfaz


def test_resumen_sin_lluvia():
    filas = [{"hora": f"2026-12-09T{h:02d}:00", "lluvia_mm": 0.0, "probabilidad": 5, "temperatura_c": 25.0}
             for h in range(24)]
    resumen = clima.resumir_pronostico(filas)
    assert resumen["llovera"] is False
    assert resumen["texto"].startswith("No se espera lluvia")


def test_noche_despejada_usa_icono_de_luna():
    assert clima.describir_codigo(0, es_de_dia=False)["icono"] == "noche"
    assert clima.describir_codigo(95)["icono"] == "tormenta"


def test_endpoint_pronostico_entrega_serie_para_simular(cliente, sin_internet):
    datos = cliente.get("/api/clima/pronostico", params={"escenario_id": "sd-urbano"}).json()
    assert datos["serie_mm_h"] == [2.0, 8.4, 3.0]
    assert datos["fuente"]["licencia"] == "CC BY 4.0"


def test_dias_lluviosos_ordenados_y_sin_vacios(cliente, sin_internet):
    dias = cliente.get("/api/clima/dias-lluviosos", params={"escenario_id": "sd-urbano"}).json()["dias"]
    assert [d["lluvia_mm"] for d in dias] == [121.2, 12.0]


def test_historico_rechaza_fechas_sin_datos(cliente, sin_internet):
    manana = (date.today() + timedelta(days=1)).isoformat()
    respuesta = cliente.get("/api/clima/historico", params={"escenario_id": "sd-urbano", "fecha": manana})
    assert respuesta.status_code == 422


def test_sin_internet_responde_503(cliente, monkeypatch):
    def falla(*_):
        raise clima.ClimaNoDisponible("sin conexión")
    monkeypatch.setattr(clima, "_descargar", falla)
    respuesta = cliente.get("/api/clima/pronostico", params={"escenario_id": "sd-urbano"})
    assert respuesta.status_code == 503


def test_fuentes_oficiales_incluyen_inamhi_sgr_y_ecu911(cliente):
    nombres = " ".join(f["nombre"] for f in cliente.get("/api/clima/fuentes").json()["oficiales"])
    for institucion in ("INAMHI", "SGR", "ECU 911"):
        assert institucion in nombres


def test_serie_horaria_reparte_cada_hora_en_seis_pasos():
    serie = simulador.serie_horaria([6.0, 12.0], pasos=15, dt_h=1 / 6)
    assert serie == [6.0] * 6 + [12.0] * 6 + [0.0] * 3


def test_parametros_con_serie_real_ajustan_intensidad_y_duracion():
    p = ParametrosSimulacion(escenario_id="sd-urbano", lluvia_horaria_mm_h=[3.0, 16.1, 24.4, 9.1],
                             origen_lluvia="historico", intensidad_mm_h=1, duracion_h=1)
    assert p.intensidad_mm_h == 24.4
    assert p.duracion_h == 4
    assert p.tipo_lluvia == "personalizada"
    sin_serie = ParametrosSimulacion(escenario_id="sd-urbano", origen_lluvia="pronostico")
    assert sin_serie.origen_lluvia == "simulada"


def test_simulacion_con_lluvia_real_conserva_el_volumen():
    serie = [3.0, 16.1, 24.4, 9.1]
    p = ParametrosSimulacion(escenario_id="sd-urbano", lluvia_horaria_mm_h=serie, origen_lluvia="historico")
    resultado = orquestador.ejecutar(p.model_dump())
    assert resultado["resumen"]["lluvia_acumulada_mm"] == pytest.approx(sum(serie), abs=0.1)
    assert resultado["parametros"]["origen_lluvia"] == "historico"
    assert resultado["parametros"]["lluvia_horaria_mm_h"] == serie


def test_umbrales_siguen_variando_con_serie_real():
    p = ParametrosSimulacion(escenario_id="sd-urbano", lluvia_horaria_mm_h=[1.0, 1.0], origen_lluvia="pronostico")
    filas = orquestador.umbrales(p.model_dump())
    assert any(f["umbral_alto_mm_h"] is not None for f in filas)


def test_pronostico_de_cualquier_ciudad_usa_sus_coordenadas(cliente, monkeypatch):
    pedidos = []

    def descargar(url, parametros, tipo):
        pedidos.append((parametros["latitude"], parametros["longitude"]))
        horas = [f"2026-12-09T{h:02d}:00" for h in range(24)] + [f"2026-12-10T{h:02d}:00" for h in range(24)]
        return {"current": {"time": "2026-12-09T08:00", "temperature_2m": 25.0, "relative_humidity_2m": 80,
                            "precipitation": 0.0, "weather_code": 2, "is_day": 1},
                "hourly": {"time": horas, "precipitation": [0.0] * 48, "precipitation_probability": [5] * 48,
                           "temperature_2m": [25.0] * 48, "weather_code": [2] * 48}}

    monkeypatch.setattr(clima, "_descargar", descargar)
    chone = ciudades.obtener("chone-manabi")
    assert cliente.get("/api/clima/pronostico", params={"ciudad_id": "chone-manabi"}).status_code == 200
    assert pedidos[-1] == (chone["lat"], chone["lng"])
    assert cliente.get("/api/clima/pronostico").status_code == 422
    assert cliente.get("/api/clima/pronostico", params={"ciudad_id": "no-existe"}).status_code == 404
