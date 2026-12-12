"""Suscripciones a alertas por WhatsApp con envío asistido.

Responsable: Alertas, IA y Pruebas.
Cada persona se registra en su ciudad, cualquiera del Ecuador, y recibe un solo aviso
con todos los sectores en alerta de esa ciudad.
El prototipo no envía mensajes por su cuenta: arma un enlace wa.me por persona
con el aviso escrito, y quien opera TAMYA lo abre y pulsa Enviar. El envío
automático necesita la API de WhatsApp Business y queda como siguiente paso.
"""
from urllib.parse import quote

from fastapi import APIRouter, HTTPException

from ..repos import suscripciones as repo
from ..schemas.suscripcion import Envio, EnvioCrear, SolicitudEnlaces, Suscripcion, SuscripcionCrear, enmascarar
from ..services import ciudades

router = APIRouter(prefix="/api/suscripciones", tags=["Suscripciones WhatsApp"])


def _ciudad(ciudad_id: str) -> dict:
    ciudad = ciudades.obtener(ciudad_id)
    if ciudad is None:
        raise HTTPException(404, f"No existe la ciudad '{ciudad_id}'")
    return ciudad


@router.get("", response_model=list[Suscripcion], summary="Personas registradas (número enmascarado)")
def listar(ciudad_id: str | None = None):
    return repo.listar(ciudad_id)


@router.get("/por-ciudad", summary="Cuántas personas hay registradas en cada ciudad")
def por_ciudad():
    return repo.por_ciudad()


@router.post("", response_model=Suscripcion, status_code=201, summary="Registra un celular en una ciudad")
def crear(datos: SuscripcionCrear):
    _ciudad(datos.ciudad_id)
    try:
        return repo.crear(datos.model_dump())
    except repo.SuscripcionDuplicada as error:
        raise HTTPException(409, str(error))


@router.post("/enlaces", summary="Enlaces de WhatsApp para avisar a todas las personas de la ciudad")
def enlaces(solicitud: SolicitudEnlaces):
    ciudad = _ciudad(solicitud.ciudad_id)
    texto = quote(solicitud.mensaje)
    return [
        {
            "id": p["id"],
            "nombre": p["nombre"],
            "telefono_mascara": enmascarar(p["telefono"]),
            "ciudad_nombre": ciudad["nombre"],
            "enlace": f"https://wa.me/{p['telefono']}?text={texto}",
        }
        for p in repo.de_ciudad(solicitud.ciudad_id)
    ]


@router.get("/envios", response_model=list[Envio], summary="Avisos que ya salieron hacia WhatsApp")
def envios(limite: int = 30):
    return repo.listar_envios(max(1, min(limite, 100)))


@router.post("/envios", response_model=Envio, status_code=201,
             summary="Registra que el aviso se abrió en WhatsApp para una persona")
def registrar_envio(datos: EnvioCrear):
    persona = repo.obtener(datos.suscripcion_id)
    if persona is None:
        raise HTTPException(404, "Suscripción no encontrada")
    return repo.registrar_envio(persona, datos.mensaje, datos.sectores)


@router.delete("/{suscripcion_id}", status_code=204, summary="Da de baja una suscripción")
def eliminar(suscripcion_id: int):
    if not repo.eliminar(suscripcion_id):
        raise HTTPException(404, "Suscripción no encontrada")
