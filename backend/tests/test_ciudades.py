"""Pruebas del catálogo de ciudades del Ecuador.

Responsable: Coordinación y GIS.
"""
from app.services import ciudades

SANTO_DOMINGO = "santo-domingo-santo-domingo-de-los-tsachilas"


def test_catalogo_cubre_las_24_provincias_sin_ids_repetidos():
    lista = ciudades.listar()
    assert len({c["provincia"] for c in lista}) == 24
    assert len({c["id"] for c in lista}) == len(lista)
    assert all(-5.1 < c["lat"] < 1.5 and -92 < c["lng"] < -75 for c in lista)


def test_busca_sin_tildes_ni_mayusculas():
    assert [c["nombre"] for c in ciudades.listar("quinind")] == ["Quinindé"]
    assert "Durán" in [c["nombre"] for c in ciudades.listar("DURAN")]


def test_filtro_de_antecedentes_pone_primero_las_inundaciones_documentadas():
    lista = ciudades.listar(solo_antecedentes=True)
    primeras = {c["nombre"] for c in lista[:6]}
    assert {"Chone", "Babahoyo", "Vinces", "El Coca", "Quito", "Limones"} == primeras
    assert all(ciudades.con_antecedentes(c) for c in lista)


def test_cada_antecedente_cita_una_fuente_del_catalogo():
    fuentes = ciudades.fuentes()
    for ciudad in ciudades.listar(solo_antecedentes=True):
        if ciudad["antecedentes"]:
            assert ciudad["antecedentes"]["fuentes"]
            assert set(ciudad["antecedentes"]["fuentes"]) <= set(fuentes)
    assert all(f["url"].startswith("https://") for f in fuentes.values())


def test_resumen_coincide_con_las_fuentes():
    resumen = ciudades.resumen()
    assert resumen["susceptibles_nino_2026"] == 143  # cantones que nombra la SGR para El Niño 2026
    assert resumen["documentadas"] == 6
    assert resumen["con_escenario"] == 3


def test_cada_escenario_esta_ubicado_en_una_ciudad():
    assert ciudades.de_escenario("sd-urbano")["id"] == SANTO_DOMINGO
    assert ciudades.de_escenario("costa-llanura")["nombre"] == "Babahoyo"
    assert ciudades.de_escenario("andino-quebrada")["nombre"] == "Quito"


def test_endpoints_de_ciudades(cliente):
    assert cliente.get("/api/ciudades", params={"provincia": "Manabí", "antecedentes": True}).status_code == 200
    assert cliente.get("/api/ciudades/chone-manabi").json()["antecedentes"]["nivel"] == "documentada"
    assert cliente.get("/api/ciudades/no-existe").status_code == 404
    provincias = cliente.get("/api/ciudades/provincias").json()
    assert next(p for p in provincias if p["provincia"] == "Guayas")["inundaciones_2024"] == 243
