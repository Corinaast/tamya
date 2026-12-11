"""Pruebas del motor de simulación y del índice de riesgo.

Responsable: Backend y Simulación.
"""
import pytest

from app.services import riesgo, simulador


def test_hietograma_conserva_volumen():
    dt = 10 / 60
    uniforme = simulador.hietograma(30, 3, "uniforme", 40, dt)
    pico = simulador.hietograma(30, 3, "pico", 40, dt)
    assert sum(uniforme) * dt == pytest.approx(90, rel=0.01)
    assert sum(pico) * dt == pytest.approx(90, rel=0.05)
    assert max(pico) > max(uniforme)


@pytest.mark.parametrize("indice,nivel", [(0, "bajo"), (24.9, "bajo"), (25, "moderado"),
                                          (50, "alto"), (74.9, "alto"), (75, "critico")])
def test_clasificacion_de_niveles(indice, nivel):
    assert riesgo.clasificar(indice) == nivel


def test_mas_lluvia_nunca_reduce_el_riesgo(escenario_urbano, parametros_intensa):
    anterior = None
    for intensidad in (10, 30, 60, 90):
        r = simulador.simular(escenario_urbano, {**parametros_intensa, "intensidad_mm_h": intensidad})
        if anterior:
            assert r["resumen"]["indice_max"] >= anterior["resumen"]["indice_max"]
        anterior = r


def test_mejor_drenaje_reduce_la_lamina(escenario_urbano, parametros_intensa):
    obstruido = simulador.simular(escenario_urbano, {**parametros_intensa, "factor_drenaje": 0.5})
    limpio = simulador.simular(escenario_urbano, {**parametros_intensa, "factor_drenaje": 1.5})
    suma = lambda r: sum(s["profundidad_max_cm"] for s in r["sectores"])  # noqa: E731
    assert suma(limpio) < suma(obstruido)


def test_resultado_tiene_series_completas(escenario_urbano, parametros_intensa):
    r = simulador.simular(escenario_urbano, parametros_intensa)
    pasos = len(r["series"]["minutos"])
    assert len(r["series"]["lluvia_mm_h"]) == pasos
    assert len(r["series"]["nivel_cauce_m"]) == pasos
    assert set(r["series"]["profundidad_cm"]) == {s["id"] for s in escenario_urbano["sectores"]}
    assert [s["prioridad"] for s in r["sectores"]] == list(range(1, len(r["sectores"]) + 1))


def test_indices_dentro_de_rango_y_factores_suman_100(escenario_urbano, parametros_intensa):
    r = simulador.simular(escenario_urbano, {**parametros_intensa, "intensidad_mm_h": 150})
    for s in r["sectores"]:
        assert 0 <= s["indice"] <= 100
        assert sum(f["aporte_pct"] for f in s["factores_amenaza"]) == pytest.approx(100, abs=0.5)
        assert sum(f["aporte_pct"] for f in s["factores_condicion"]) == pytest.approx(100, abs=0.5)


def test_socavones_aumentan_la_vulnerabilidad(escenario_urbano, parametros_intensa):
    sin = simulador.simular(escenario_urbano, parametros_intensa, {})
    con = simulador.simular(escenario_urbano, parametros_intensa, {"sd-05": 3})
    v = lambda r: next(s for s in r["sectores"] if s["sector_id"] == "sd-05")  # noqa: E731
    assert v(con)["vulnerabilidad"] > v(sin)["vulnerabilidad"]
    assert v(con)["indice"] >= v(sin)["indice"]


def test_umbrales_son_coherentes(escenario_urbano, parametros_intensa):
    for fila in simulador.calcular_umbrales(escenario_urbano, parametros_intensa):
        if fila["umbral_alto_mm_h"] and fila["umbral_critico_mm_h"]:
            assert fila["umbral_alto_mm_h"] <= fila["umbral_critico_mm_h"]
