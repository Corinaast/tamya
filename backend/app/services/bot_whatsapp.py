"""Puente con el chatbot Tamya de WhatsApp.

Responsable: Alertas, IA y Pruebas.
El chatbot es un programa aparte (carpeta whatsapp-bot) que mantiene abierta la sesión de
WhatsApp del número de Tamya. Aquí solo se le pregunta el estado y se le pide enviar mensajes.
Si el chatbot está apagado, el panel sigue funcionando con el envío asistido.
"""
import json
import urllib.error
import urllib.request

from .. import config


class BotNoDisponible(RuntimeError):
    pass


def _llamar(ruta: str, datos: dict | None = None, espera: float = 4) -> dict:
    cuerpo = json.dumps(datos).encode("utf-8") if datos is not None else None
    solicitud = urllib.request.Request(config.BOT_WHATSAPP_URL + ruta, data=cuerpo,
                                       headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(solicitud, timeout=espera) as respuesta:
            return json.loads(respuesta.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        try:
            detalle = json.loads(error.read().decode("utf-8")).get("error", "")
        except ValueError:
            detalle = ""
        raise BotNoDisponible(detalle or f"El chatbot respondió {error.code}") from error
    except (OSError, ValueError) as error:
        raise BotNoDisponible("El chatbot de WhatsApp no está encendido") from error


def estado() -> dict:
    """Estado del chatbot. Nunca falla: si está apagado devuelve activo = False."""
    try:
        return {"activo": True, **_llamar("/estado")}
    except BotNoDisponible:
        return {"activo": False, "conectado": False, "numero": None, "qr": None, "codigo": None, "enlace": None,
                "qr_enlace": None}


def enviar(telefono: str, mensaje: str) -> None:
    """Pide al chatbot que envíe un mensaje. Lanza BotNoDisponible si no se pudo."""
    _llamar("/enviar", {"telefono": telefono, "mensaje": mensaje}, espera=30)
