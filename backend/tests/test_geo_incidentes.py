"""Pruebas de geografía, escenarios e incidentes.

Responsable: Coordinación y GIS.
"""
from app.services import escenarios, geo

CUADRADO = [[0, 0], [0, 1], [1, 1], [1, 0]]


def test_punto_en_poligono():
    assert geo.punto_en_poligono(0.5, 0.5, CUADRADO)
    assert not geo.punto_en_poligono(1.5, 0.5, CUADRADO)


def test_distancia_un_grado_de_latitud():
    assert 110_000 < geo.distancia_m(0, 0, 1, 0) < 112_000


def test_centroide_de_cada_sector_cae_en_su_sector():
    for resumen in escenarios.listar():
        escenario = escenarios.obtener(resumen["id"])
        for sector in escenario["sectores"]:
            lat, lng = sector["centroide"]
            assert escenarios.sector_en_punto(escenario, lat, lng)["id"] == sector["id"]


def test_geojson_usa_orden_lng_lat(cliente):
    datos = cliente.get("/api/escenarios/sd-urbano").json()
    lng, lat = datos["sectores_geojson"]["features"][0]["geometry"]["coordinates"][0][0]
    assert -80 < lng < -79 and -1 < lat < 0


def test_registrar_incidente_asigna_sector(cliente):
    escenario = escenarios.obtener("sd-urbano")
    lat, lng = escenario["sectores"][4]["centroide"]
    r = cliente.post("/api/incidentes", json={
        "escenario_id": "sd-urbano", "tipo": "socavon", "severidad": "moderada",
        "descripcion": "Prueba automática", "lat": lat, "lng": lng})
    assert r.status_code == 201
    assert r.json()["sector_id"] == escenario["sectores"][4]["id"]
    assert cliente.delete(f"/api/incidentes/{r.json()['id']}").status_code == 204


def test_incidente_fuera_del_area_es_rechazado(cliente):
    r = cliente.post("/api/incidentes", json={
        "escenario_id": "sd-urbano", "tipo": "socavon", "severidad": "leve",
        "descripcion": "Punto en Quito", "lat": -0.18, "lng": -78.48})
    assert r.status_code == 422


def test_incidentes_demostrativos_cargados(cliente):
    datos = cliente.get("/api/incidentes", params={"escenario_id": "andino-quebrada"}).json()
    assert any(i["es_demo"] for i in datos)
