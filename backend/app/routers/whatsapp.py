"""Chatbot Tamya dentro de WhatsApp.

Responsable: Alertas, IA y Pruebas.
El programa de la carpeta whatsapp-bot mantiene la sesión de WhatsApp del número de Tamya.
Cuando alguien le escribe, el programa llama a /entrante y devuelve lo que Tamya contesta.
Cuando hay alerta, el panel llama a /avisar y Tamya escribe a cada persona de la ciudad.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..repos import suscripciones as repo
from ..schemas.suscripcion import Envio, enmascarar
from ..services import bot_whatsapp, chat_whatsapp, ciudades

router = APIRouter(prefix="/api/whatsapp", tags=["Chatbot Tamya de WhatsApp"])


class MensajeEntrante(BaseModel):
    telefono: str = Field(..., max_length=20, description="Número de quien escribe, solo dígitos")
    nombre: str = Field("", max_length=120)
    texto: str = Field("", max_length=2000)


class SolicitudAviso(BaseModel):
    ciudad_id: str
    mensaje: str = Field(..., min_length=1, max_length=3000)
    sectores: int = Field(0, ge=0, le=50)


class Fallido(BaseModel):
    nombre: str
    telefono_mascara: str
    motivo: str


class ResultadoAviso(BaseModel):
    enviados: list[Envio]
    fallidos: list[Fallido]


@router.get("/estado", summary="Si el chatbot está encendido y vinculado, y el enlace para escribirle")
def estado():
    return bot_whatsapp.estado()


@router.post("/entrante", summary="Mensaje que alguien le escribió a Tamya; devuelve sus respuestas")
def entrante(mensaje: MensajeEntrante):
    return {"respuestas": chat_whatsapp.responder(mensaje.telefono, mensaje.nombre, mensaje.texto)}


@router.post("/avisar", response_model=ResultadoAviso,
             summary="Tamya envía el aviso por WhatsApp a todas las personas de la ciudad")
def avisar(solicitud: SolicitudAviso):
    if ciudades.obtener(solicitud.ciudad_id) is None:
        raise HTTPException(404, f"No existe la ciudad '{solicitud.ciudad_id}'")
    if not bot_whatsapp.estado()["conectado"]:
        raise HTTPException(503, "El chatbot Tamya no está conectado a WhatsApp. Enciéndalo y vincule el número.")
    enviados, fallidos = [], []
    for persona in repo.de_ciudad(solicitud.ciudad_id):
        try:
            bot_whatsapp.enviar(persona["telefono"], solicitud.mensaje)
        except bot_whatsapp.BotNoDisponible as error:
            fallidos.append({"nombre": persona["nombre"], "telefono_mascara": enmascarar(persona["telefono"]),
                             "motivo": str(error)})
        else:
            enviados.append(repo.registrar_envio(persona, solicitud.mensaje, solicitud.sectores))
    return {"enviados": enviados, "fallidos": fallidos}
