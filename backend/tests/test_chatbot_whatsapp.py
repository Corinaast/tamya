"""Pruebas del chatbot Tamya de WhatsApp.

Responsable: Alertas, IA y Pruebas.
El programa que habla con WhatsApp se reemplaza por un doble: aquí se prueba qué contesta Tamya
y a quién le escribe, sin enviar ningún mensaje real.
"""
import pytest

from app.services import bot_whatsapp

SANTO_DOMINGO = "santo-domingo-santo-domingo-de-los-tsachilas"
CELULAR = "593991234567"


def escribir(cliente, texto, telefono=CELULAR, nombre="Rosa"):
    respuesta = cliente.post("/api/whatsapp/entrante", json={"telefono": telefono, "nombre": nombre, "texto": texto})
    assert respuesta.status_code == 200
    return respuesta.json()["respuestas"]


@pytest.fixture
def bot(monkeypatch):
    """Doble del chatbot: conectado, y anota lo que se le pide enviar."""
    enviados = []
    monkeypatch.setattr(bot_whatsapp, "estado", lambda: {"activo": True, "conectado": True})
    monkeypatch.setattr(bot_whatsapp, "enviar", lambda telefono, mensaje: enviados.append((telefono, mensaje)))
    return enviados


def test_saluda_y_pide_la_ciudad(cliente):
    respuestas = escribir(cliente, "Hola")
    assert "Tamya" in respuestas[0] and "ciudad" in respuestas[0]
    assert cliente.get("/api/suscripciones").json() == []


@pytest.mark.parametrize("texto", ["Santo Domingo", "santo domingo", "Vivo en Santo Domingo.", "ALTA santo domingo"])
def test_registra_a_la_persona_al_escribir_su_ciudad(cliente, texto):
    respuestas = escribir(cliente, texto)
    assert "Quedó registrado en *Santo Domingo*" in respuestas[0]
    registradas = cliente.get("/api/suscripciones").json()
    assert [(p["nombre"], p["ciudad_id"]) for p in registradas] == [("Rosa", SANTO_DOMINGO)]
    assert "1234567" not in str(registradas)


def test_no_registra_dos_veces_la_misma_ciudad(cliente):
    escribir(cliente, "Chone")
    assert "Ya estaba registrado" in escribir(cliente, "chone")[0]
    assert len(cliente.get("/api/suscripciones").json()) == 1


def test_ciudad_desconocida_y_mensaje_que_no_entiende(cliente):
    assert "No encontré la ciudad" in escribir(cliente, "alta Narnia")[0]
    assert "No le entendí" in escribir(cliente, "qwerty asdf")[0]
    assert cliente.get("/api/suscripciones").json() == []


def test_baja_borra_el_registro(cliente):
    escribir(cliente, "Chone")
    assert "ya no recibirá avisos" in escribir(cliente, "BAJA")[0]
    assert cliente.get("/api/suscripciones").json() == []
    assert "No tenía ningún registro" in escribir(cliente, "baja")[0]


def test_solo_celulares_de_ecuador(cliente):
    assert "solo puedo registrar celulares de Ecuador" in escribir(cliente, "Chone", telefono="573001234567")[0]
    assert cliente.get("/api/suscripciones").json() == []


def test_avisar_escribe_a_cada_persona_de_la_ciudad_y_deja_constancia(cliente, bot):
    escribir(cliente, "Santo Domingo")
    escribir(cliente, "Santo Domingo", telefono="593987654321", nombre="Luis")
    escribir(cliente, "Chone", telefono="593911111111", nombre="Ana")
    assert "no hay avisos" in escribir(cliente, "estado")[0]

    respuesta = cliente.post("/api/whatsapp/avisar",
                             json={"ciudad_id": SANTO_DOMINGO, "mensaje": "*TAMYA* alerta de prueba", "sectores": 6})
    assert respuesta.status_code == 200
    assert sorted(t for t, _ in bot) == ["593987654321", CELULAR]
    assert {e["nombre"] for e in respuesta.json()["enviados"]} == {"Rosa", "Luis"}
    assert respuesta.json()["fallidos"] == []
    assert len(cliente.get("/api/suscripciones/envios").json()) == 2
    assert "alerta de prueba" in escribir(cliente, "ESTADO")[0]


def test_avisar_informa_a_quien_no_se_pudo_enviar(cliente, bot, monkeypatch):
    escribir(cliente, "Chone")

    def falla(telefono, mensaje):
        raise bot_whatsapp.BotNoDisponible("Ese número no tiene WhatsApp")

    monkeypatch.setattr(bot_whatsapp, "enviar", falla)
    datos = cliente.post("/api/whatsapp/avisar", json={"ciudad_id": "chone-manabi", "mensaje": "aviso"}).json()
    assert datos["enviados"] == [] and datos["fallidos"][0]["motivo"] == "Ese número no tiene WhatsApp"
    assert cliente.get("/api/suscripciones/envios").json() == []


def test_sin_chatbot_encendido_el_estado_lo_dice_y_avisar_responde_503(cliente, monkeypatch):
    monkeypatch.setattr("app.config.BOT_WHATSAPP_URL", "http://127.0.0.1:9")
    assert cliente.get("/api/whatsapp/estado").json()["activo"] is False
    respuesta = cliente.post("/api/whatsapp/avisar", json={"ciudad_id": "chone-manabi", "mensaje": "aviso"})
    assert respuesta.status_code == 503


def test_responde_preguntas_con_la_ultima_simulacion_de_su_ciudad(cliente, parametros_intensa):
    escribir(cliente, "Santo Domingo")
    assert cliente.post("/api/simulaciones", json=parametros_intensa).status_code == 201
    respuesta = escribir(cliente, "¿Por qué hay alerta?")[0]
    assert "No le entendí" not in respuesta and "ECU 911" in respuesta
