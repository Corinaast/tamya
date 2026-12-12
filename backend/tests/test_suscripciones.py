"""Pruebas de las suscripciones a alertas por WhatsApp.

Responsable: Alertas, IA y Pruebas.
"""
import sqlite3
from urllib.parse import unquote

import pytest

from app import database
from app.schemas.suscripcion import enmascarar, normalizar_celular

SANTO_DOMINGO = "santo-domingo-santo-domingo-de-los-tsachilas"


def nueva(**cambios):
    datos = {"nombre": "Vecina de prueba", "telefono": "0991234567", "ciudad_id": "chone-manabi",
             "consentimiento": True}
    return {**datos, **cambios}


@pytest.mark.parametrize("texto", ["0991234567", "099 123 4567", "991234567", "+593 99 123 4567", "593991234567"])
def test_normaliza_celulares_de_ecuador(texto):
    assert normalizar_celular(texto) == "593991234567"


@pytest.mark.parametrize("texto", ["022345678", "12345", "+57 300 123 4567", "0991234"])
def test_rechaza_numeros_que_no_son_celulares_de_ecuador(texto):
    with pytest.raises(ValueError):
        normalizar_celular(texto)


def test_mascara_oculta_el_numero():
    assert enmascarar("593991234567") == "+593 99 *** 4567"


def test_registrar_y_listar_sin_mostrar_el_numero(cliente):
    respuesta = cliente.post("/api/suscripciones", json=nueva(telefono="0987654321"))
    assert respuesta.status_code == 201
    creada = respuesta.json()
    assert (creada["ciudad_nombre"], creada["provincia"]) == ("Chone", "Manabí")
    lista = cliente.get("/api/suscripciones", params={"ciudad_id": "chone-manabi"}).text
    assert "987654321" not in lista
    assert "+593 98 *** 4321" in lista


def test_sin_consentimiento_no_se_registra(cliente):
    assert cliente.post("/api/suscripciones", json=nueva(consentimiento=False)).status_code == 422


def test_numero_invalido_se_rechaza(cliente):
    assert cliente.post("/api/suscripciones", json=nueva(telefono="022345678")).status_code == 422


def test_ciudad_que_no_existe_se_rechaza(cliente):
    assert cliente.post("/api/suscripciones", json=nueva(ciudad_id="no-existe")).status_code == 404


def test_cualquier_ciudad_del_pais_se_puede_elegir(cliente):
    respuesta = cliente.post("/api/suscripciones", json=nueva(telefono="0950000001", ciudad_id="macas-morona-santiago"))
    assert respuesta.status_code == 201
    assert respuesta.json()["ciudad_nombre"] == "Macas"


def test_no_se_duplica_el_mismo_celular_en_la_misma_ciudad(cliente):
    cliente.post("/api/suscripciones", json=nueva(telefono="0981112233"))
    repetida = cliente.post("/api/suscripciones", json=nueva(telefono="098 111 2233"))
    assert repetida.status_code == 409


def test_enlaces_para_todas_las_personas_de_la_ciudad(cliente):
    cliente.post("/api/suscripciones", json=nueva(telefono="0970000001", ciudad_id=SANTO_DOMINGO))
    cliente.post("/api/suscripciones", json=nueva(telefono="0970000002", ciudad_id=SANTO_DOMINGO))
    cliente.post("/api/suscripciones", json=nueva(telefono="0970000003", ciudad_id="quito-pichincha"))
    mensaje = "*Avisos para Santo Domingo* & más"
    enlaces = cliente.post("/api/suscripciones/enlaces",
                           json={"ciudad_id": SANTO_DOMINGO, "mensaje": mensaje}).json()
    assert [e["telefono_mascara"][-4:] for e in enlaces] == ["0001", "0002"]
    enlace = enlaces[0]["enlace"]
    assert enlace.startswith("https://wa.me/593970000001?text=")
    assert unquote(enlace.split("text=")[1]) == mensaje


def test_cuenta_personas_por_ciudad(cliente):
    cliente.post("/api/suscripciones", json=nueva(telefono="0940000001", ciudad_id="vinces-los-rios"))
    assert cliente.get("/api/suscripciones/por-ciudad").json()["vinces-los-rios"] == 1


def test_migra_suscripciones_por_sector_a_su_ciudad(tmp_path, monkeypatch):
    ruta = tmp_path / "antigua.db"
    with sqlite3.connect(ruta) as con:
        con.executescript("""
            CREATE TABLE suscripciones (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
                telefono TEXT NOT NULL, escenario_id TEXT NOT NULL, sector_id TEXT NOT NULL,
                consentimiento INTEGER NOT NULL, creada_en TEXT NOT NULL DEFAULT '2026-12-08 10:00',
                UNIQUE (telefono, escenario_id, sector_id));
            CREATE INDEX idx_suscripciones_sector ON suscripciones(escenario_id, sector_id);
            INSERT INTO suscripciones (nombre, telefono, escenario_id, sector_id, consentimiento) VALUES
                ('Ana', '593991112222', 'sd-urbano', 'sd-01', 1),
                ('Ana', '593991112222', 'sd-urbano', 'sd-02', 1),
                ('Luis', '593993334444', 'costa-llanura', 'cl-01', 1);
        """)
    monkeypatch.setattr(database.config, "DB_PATH", ruta)
    database.inicializar_bd()
    with sqlite3.connect(ruta) as con:
        filas = con.execute("SELECT nombre, ciudad_id FROM suscripciones ORDER BY id").fetchall()
    assert filas == [("Ana", SANTO_DOMINGO), ("Luis", "babahoyo-los-rios")]


def test_dar_de_baja(cliente):
    creada = cliente.post("/api/suscripciones", json=nueva(telefono="0960000009")).json()
    assert cliente.delete(f"/api/suscripciones/{creada['id']}").status_code == 204
    assert cliente.delete(f"/api/suscripciones/{creada['id']}").status_code == 404


def test_registrar_un_envio_deja_constancia_sin_mostrar_el_numero(cliente):
    persona = cliente.post("/api/suscripciones", json=nueva(telefono="0981112233")).json()
    respuesta = cliente.post("/api/suscripciones/envios",
                             json={"suscripcion_id": persona["id"], "mensaje": "Aviso de prueba", "sectores": 6})
    assert respuesta.status_code == 201
    envio = respuesta.json()
    assert envio["nombre"] == persona["nombre"]
    assert envio["sectores"] == 6
    assert envio["telefono_mascara"] == "+593 98 *** 2233"
    assert "593981112233" not in respuesta.text

    lista = cliente.get("/api/suscripciones/envios").json()
    assert lista[0]["id"] == envio["id"]
    assert lista[0]["mensaje"] == "Aviso de prueba"


def test_no_se_registra_un_envio_para_una_suscripcion_inexistente(cliente):
    respuesta = cliente.post("/api/suscripciones/envios",
                             json={"suscripcion_id": 999999, "mensaje": "Aviso", "sectores": 1})
    assert respuesta.status_code == 404
