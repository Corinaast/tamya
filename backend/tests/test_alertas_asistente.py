"""Pruebas de alertas y del asistente explicativo.

Responsable: Alertas, IA y Pruebas.
"""
import pytest

from app.services import alertas, asistente, orquestador


@pytest.fixture
def resultado_extremo(parametros_intensa):
    return orquestador.ejecutar({**parametros_intensa, "intensidad_mm_h": 60, "duracion_h": 4})


def test_tipo_de_alerta_por_umbral():
    assert alertas.tipo_alerta(80) == "critica"
    assert alertas.tipo_alerta(60) == "preventiva"
    assert alertas.tipo_alerta(49.9) is None


def test_alertas_coinciden_con_indices(resultado_extremo):
    esperadas = {s["sector_id"] for s in resultado_extremo["sectores"] if s["indice"] >= 50}
    generadas = {a["sector_id"] for a in resultado_extremo["alertas"]}
    assert generadas == esperadas
    tipos = [a["tipo"] for a in resultado_extremo["alertas"]]
    assert tipos == sorted(tipos, key=lambda t: t != "critica")  # críticas primero


@pytest.mark.parametrize("pregunta,intencion", [
    ("¿Por qué se generó la alerta?", "por_que"),
    ("¿Qué factores aumentan el riesgo?", "factores"),
    ("¿Qué medidas preventivas se recomiendan?", "medidas"),
    ("¿Cuáles son las zonas prioritarias?", "prioridad"),
    ("¿Qué pasa si mejoramos el drenaje?", "drenaje"),
    ("¿Con cuánta lluvia llega a nivel crítico?", "umbral"),
    ("¿Va a llover mañana en Santo Domingo?", "fuera_de_alcance"),
    ("¿Dónde hay zonas seguras?", "zona_segura"),
    ("¿A dónde ir si se inunda mi barrio?", "zona_segura"),
    ("¿Hay algún refugio cerca?", "zona_segura"),
])
def test_detecta_intenciones(pregunta, intencion):
    assert asistente.detectar_intencion(pregunta) == intencion


def test_respuesta_usa_solo_datos_del_sistema(resultado_extremo):
    herramientas = {"simular": orquestador.ejecutar, "umbrales": orquestador.umbrales}
    r = asistente.responder("¿Por qué hay alerta en La Hondonada?", resultado_extremo, herramientas)
    sector = next(s for s in resultado_extremo["sectores"] if s["sector_id"] == "sd-02")
    assert r["sector_id"] == "sd-02"
    assert f"{sector['indice']:.0f}/100" in r["respuesta"]
    assert r["modo"] == "local"
    assert r["fuentes"]


def test_zonas_seguras_son_las_de_menos_agua(parametros_intensa):
    resultado = orquestador.ejecutar(parametros_intensa)
    seguras = asistente.zonas_seguras(resultado)
    assert seguras, "con la lluvia intensa quedan sectores altos casi sin agua"
    assert all(x["nivel"] == "bajo" and x["profundidad_max_cm"] < asistente.LAMINA_SEGURA_CM for x in seguras)
    assert [x["profundidad_max_cm"] for x in seguras] == sorted(x["profundidad_max_cm"] for x in seguras)
    critico = resultado["sectores"][0]
    cercana, metros = asistente.zona_segura_cercana(critico, seguras)
    assert cercana["sector_id"] != critico["sector_id"] and 0 < metros < 5000

    r = asistente.responder("¿Dónde hay zonas seguras?", resultado, {})
    assert r["intencion"] == "zona_segura"
    assert seguras[0]["nombre"] in r["respuesta"] and cercana["nombre"] in r["respuesta"]
    assert "min a pie" in r["respuesta"] and "no albergues oficiales" in r["respuesta"]


def test_sin_zonas_seguras_lo_dice(resultado_extremo):
    """Con la lluvia extrema todos los sectores se anegan: el asistente lo dice y no inventa un refugio."""
    assert asistente.zonas_seguras(resultado_extremo) == []
    r = asistente.responder("¿Dónde hay un lugar seguro?", resultado_extremo, {})
    assert "ningún sector queda como zona segura" in r["respuesta"]
    assert "ECU 911" in r["respuesta"]


def test_fuera_de_alcance_no_inventa(resultado_extremo):
    r = asistente.responder("¿Va a llover mañana?", resultado_extremo, {})
    assert "no pronostica" in r["respuesta"]
    assert "ECU 911" in r["respuesta"]


def test_api_flujo_completo(cliente, parametros_intensa):
    """Simular, guardar, consultar historial, comparar, preguntar y atender alertas."""
    a = cliente.post("/api/simulaciones", json={**parametros_intensa, "etiqueta": "Base"})
    b = cliente.post("/api/simulaciones", json={**parametros_intensa, "factor_drenaje": 0.5,
                                                "etiqueta": "Drenaje obstruido"})
    assert a.status_code == b.status_code == 201
    id_a, id_b = a.json()["id"], b.json()["id"]

    historial = cliente.get("/api/simulaciones").json()
    assert {id_a, id_b} <= {h["id"] for h in historial}

    comparacion = cliente.get("/api/simulaciones/comparar", params={"a": id_a, "b": id_b}).json()
    assert comparacion["diferencias"]["indice_promedio"] > 0  # obstruir el drenaje empeora

    respuesta = cliente.post("/api/asistente/consultar",
                             json={"pregunta": "Dame un resumen", "simulacion_id": id_b})
    assert respuesta.status_code == 200 and "Índice máximo" in respuesta.json()["respuesta"]

    activas = cliente.get("/api/alertas").json()
    assert activas, "La simulación con drenaje obstruido debe generar alertas"
    assert cliente.patch(f"/api/alertas/{activas[0]['id']}/atender").status_code == 200

    assert cliente.delete(f"/api/simulaciones/{id_a}").status_code == 204
    assert cliente.get(f"/api/simulaciones/{id_a}").status_code == 404


def test_validaciones_de_entrada(cliente, parametros_intensa):
    assert cliente.post("/api/simulaciones/previsualizar",
                        json={**parametros_intensa, "intensidad_mm_h": 500}).status_code == 422
    assert cliente.post("/api/simulaciones/previsualizar",
                        json={**parametros_intensa, "escenario_id": "no-existe"}).status_code == 404
    assert cliente.post("/api/asistente/consultar", json={"pregunta": "hola"}).status_code == 422
