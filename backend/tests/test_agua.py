"""Pruebas de Agua segura: agrupación de pedidos, reparto del costo y flujo de los viajes.
Responsable: Alertas, IA y Pruebas.
"""
import pytest

from app.services import agua


def pedido(id_, litros, sector="sd-01", lat=-0.2490, lng=-79.1790):
    return {"id": id_, "litros": litros, "sector_id": sector, "lat": lat, "lng": lng}


def test_litros_sugeridos_usa_el_minimo_por_persona():
    assert agua.litros_sugeridos(4, 3) == 4 * 15 * 3


def test_agrupa_los_pedidos_cercanos_que_caben():
    viajes, sin_asignar = agua.agrupar([pedido(1, 3000), pedido(2, 2000), pedido(3, 4000)], 8000)
    assert sin_asignar == []
    assert [v["litros_totales"] for v in viajes] == [7000, 2000]   # 4000 + 3000 y, aparte, 2000
    assert all(v["litros_totales"] <= 8000 for v in viajes)


def test_no_mezcla_sectores_ni_pedidos_lejanos():
    lejos = pedido(2, 500, lat=-0.2700)   # a más de dos kilómetros
    otro_sector = pedido(3, 500, sector="sd-02")
    viajes, _ = agua.agrupar([pedido(1, 500), lejos, otro_sector], 8000, radio_m=1000)
    assert len(viajes) == 3


def test_el_pedido_que_no_cabe_queda_sin_asignar():
    viajes, sin_asignar = agua.agrupar([pedido(1, 9000), pedido(2, 100)], 8000)
    assert [p["id"] for v in viajes for p in v["pedidos"]] == [2]
    assert sin_asignar == [{"id": 1, "motivo": "El pedido supera la capacidad del tanquero"}]


def test_el_sector_de_mayor_riesgo_va_primero():
    pedidos = [pedido(1, 5000, "sd-01"), pedido(2, 300, "sd-02")]
    viajes, _ = agua.agrupar(pedidos, 8000, prioridades={"sd-01": 20, "sd-02": 80})
    assert [v["sector_id"] for v in viajes] == ["sd-02", "sd-01"]
    assert viajes[0]["indice_riesgo"] == 80


def test_el_reparto_suma_exactamente_el_costo():
    pedidos = [pedido(1, 1000), pedido(2, 1000), pedido(3, 1000)]
    partes = agua.repartir_costo(4000, pedidos)        # 40 dólares entre tres partes iguales
    assert sum(partes.values()) == 4000
    assert sorted(partes.values()) == [1333, 1333, 1334]
    assert agua.repartir_costo(4000, [pedido(1, 3000), pedido(2, 1000)]) == {1: 3000, 2: 1000}


def test_el_reparto_rechaza_datos_sin_sentido():
    with pytest.raises(ValueError):
        agua.repartir_costo(-1, [pedido(1, 100)])


def test_ahorro_frente_a_viajes_individuales():
    assert agua.ahorro_centavos(4, 4000) == 12000
    assert agua.ahorro_centavos(1, 4000) == 0


PEDIDO = {"escenario_id": "sd-urbano", "nombre": "Familia Prueba", "direccion": "Casa azul de la esquina",
          "lat": -0.2493, "lng": -79.1705, "litros": 300, "personas": 4}


def test_flujo_completo_de_pedidos_y_viajes(cliente):
    assert cliente.post("/api/agua/demo", json={"escenario_id": "sd-urbano"}).json()["pedidos_creados"] == 40
    creado = cliente.post("/api/agua/pedidos", json=PEDIDO)
    assert creado.status_code == 201
    assert creado.json()["estado"] == "pendiente" and creado.json()["sector_id"]

    r = cliente.post("/api/agua/viajes/generar", json={
        "escenario_id": "sd-urbano", "capacidad_litros": 8000, "costo_viaje": 40,
        "prioridades": {creado.json()["sector_id"]: 90},
    }).json()
    assert r["pedidos_asignados"] == 41 and r["sin_asignar"] == [] and r["con_prioridad_de_riesgo"]

    viajes = cliente.get("/api/agua/viajes", params={"escenario_id": "sd-urbano"}).json()
    assert len(viajes) == r["viajes_creados"]
    assert viajes[0]["sector_id"] == creado.json()["sector_id"]        # el de mayor riesgo, primero
    for viaje in viajes:
        assert viaje["litros_totales"] <= 8000
        assert round(sum(p["costo"] for p in viaje["pedidos"]), 2) == viaje["costo"] == 40

    primero = viajes[0]["id"]
    assert cliente.patch(f"/api/agua/viajes/{primero}/estado", json={"estado": "entregado"}).status_code == 409
    assert cliente.patch(f"/api/agua/viajes/{primero}/estado", json={"estado": "en_camino"}).status_code == 200
    assert cliente.patch(f"/api/agua/viajes/{primero}/estado", json={"estado": "entregado"}).status_code == 200

    resumen = cliente.get("/api/agua/resumen", params={"escenario_id": "sd-urbano"}).json()
    assert resumen["pedidos"] == 41 and resumen["pendientes"] == 0
    assert resumen["entregados"] == len(viajes[0]["pedidos"])
    assert resumen["ahorro_estimado"] == (41 - len(viajes)) * 40

    # un pedido que ya va en un viaje no se elimina
    assert cliente.delete(f"/api/agua/pedidos/{creado.json()['id']}").status_code == 409
    assert cliente.delete("/api/agua", params={"escenario_id": "sd-urbano"}).status_code == 204
    assert cliente.get("/api/agua/pedidos", params={"escenario_id": "sd-urbano"}).json() == []


def test_validaciones_de_pedidos(cliente):
    assert cliente.post("/api/agua/pedidos", json={**PEDIDO, "escenario_id": "no-existe"}).status_code == 404
    assert cliente.post("/api/agua/pedidos", json={**PEDIDO, "lat": -2.19, "lng": -79.88}).status_code == 422
    assert cliente.post("/api/agua/pedidos", json={**PEDIDO, "litros": 5}).status_code == 422
    creado = cliente.post("/api/agua/pedidos", json=PEDIDO).json()
    assert cliente.delete(f"/api/agua/pedidos/{creado['id']}").status_code == 204
    assert cliente.delete(f"/api/agua/pedidos/{creado['id']}").status_code == 404
