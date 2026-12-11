"""Conversación de Tamya dentro de WhatsApp.

Responsable: Alertas, IA y Pruebas.
Cada mensaje que una persona le escribe al número de Tamya llega aquí. Tamya la registra en
su ciudad, le dice el último aviso, responde dudas con el asistente explicativo y la da de
baja cuando lo pide. No guarda el estado de la conversación: cada mensaje se entiende solo.
"""
import re

from ..repos import simulaciones as repo_simulaciones
from ..repos import suscripciones as repo
from ..schemas.suscripcion import PATRON_CELULAR_EC
from . import asistente, ciudades, orquestador

SALUDOS = {"", "hola", "hola tamya", "tamya", "buenas", "buenos dias", "buenas tardes", "buenas noches",
           "menu", "ayuda", "inicio", "info", "hi", "hello"}
BAJAS = {"baja", "salir", "stop", "cancelar", "darme de baja", "dar de baja", "ya no"}
ESTADOS = {"estado", "alerta", "alertas", "aviso", "avisos", "riesgo", "hay alerta", "ultimo aviso"}
MIS_CIUDADES = {"mis ciudades", "ciudades", "mi ciudad", "registro"}
PREFIJOS = ("alta ", "registrar ", "registrarme en ", "ciudad ", "vivo en ", "soy de ", "estoy en ")
HERRAMIENTAS = {"simular": orquestador.ejecutar, "umbrales": orquestador.umbrales}

AYUDA = ("Puede escribirme:\n"
         "• El nombre de su *ciudad* para recibir sus alertas\n"
         "• *ESTADO* para ver el último aviso\n"
         "• *MIS CIUDADES* para ver dónde está registrado\n"
         "• *BAJA* para dejar de recibir avisos\n"
         "• Una pregunta, por ejemplo: _¿por qué hay alerta?_")
PIE = "_TAMYA es un prototipo académico con datos demostrativos. Emergencias reales: ECU 911._"


def _limpiar(texto: str) -> str:
    """Sin tildes, sin signos y en minúsculas, para comparar lo que escribe la persona."""
    return " ".join(re.sub(r"[^\w\s]", " ", ciudades.normalizar(texto)).split())


def buscar_ciudad(texto: str) -> list[dict]:
    """Ciudades cuyo nombre coincide con lo escrito. Si hay una exacta, solo esa."""
    buscado = _limpiar(texto)
    if len(buscado) < 3:
        return []
    candidatas = [c for c in ciudades.listar(buscado) if buscado in _limpiar(c["nombre"])]
    exactas = [c for c in candidatas if _limpiar(c["nombre"]) == buscado]
    return exactas or candidatas


def _nombres(suscripciones: list[dict]) -> str:
    return ", ".join((ciudades.obtener(s["ciudad_id"]) or {"nombre": s["ciudad_id"]})["nombre"]
                     for s in suscripciones)


def _bienvenida(nombre: str, suscripciones: list[dict]) -> str:
    if suscripciones:
        return (f"Hola, {nombre}. Soy *Tamya* 💧. Le aviso cuando hay alerta de inundación en "
                f"*{_nombres(suscripciones)}*.\n\n{AYUDA}")
    return (f"Hola, {nombre}. Soy *Tamya* 💧, el sistema de Territorio, Agua, Monitoreo y Alerta.\n\n"
            "Le aviso por aquí cuando un sector de su ciudad entra en alerta de inundación.\n\n"
            "Para empezar, escríbame el nombre de su *ciudad*. Por ejemplo: _Santo Domingo_, _Chone_ o "
            "_Babahoyo_. Al hacerlo acepta recibir avisos de prueba y puede salir cuando quiera con *BAJA*.\n\n"
            f"{PIE}")


def _registrar(telefono: str, nombre: str, ciudad: dict) -> str:
    try:
        repo.crear({"nombre": nombre, "telefono": telefono, "ciudad_id": ciudad["id"]})
    except repo.SuscripcionDuplicada:
        return (f"Ya estaba registrado en *{ciudad['nombre']}*. Le escribiré cuando haya alerta. "
                "Escriba *ESTADO* para ver el último aviso.")
    return (f"✅ Listo, {nombre}. Quedó registrado en *{ciudad['nombre']}*, {ciudad['provincia']}.\n\n"
            "Cuando un sector de la ciudad entre en alerta le llegará el aviso a este chat, con el nivel "
            "de agua esperado y qué hacer.\n\nEscriba *ESTADO* para ver el último aviso o *BAJA* para salir.")


def _estado(suscripciones: list[dict]) -> list[str]:
    respuestas = []
    for suscripcion in suscripciones:
        ciudad = ciudades.obtener(suscripcion["ciudad_id"]) or {"nombre": suscripcion["ciudad_id"]}
        ultimo = repo.ultimo_envio(suscripcion["ciudad_id"])
        if ultimo:
            respuestas.append(f"Último aviso de *{ciudad['nombre']}* ({ultimo['enviado_en'][:16]}):\n\n"
                              f"{ultimo['mensaje']}")
        else:
            respuestas.append(f"Por ahora no hay avisos de alerta para *{ciudad['nombre']}*. "
                              "Le escribiré en cuanto haya uno.")
    return respuestas


def _pregunta(texto: str, suscripciones: list[dict]) -> str | None:
    """Responde con el asistente explicativo sobre la última simulación guardada de su ciudad."""
    if len(texto.strip()) < 3:
        return None
    for suscripcion in suscripciones:
        ciudad = ciudades.obtener(suscripcion["ciudad_id"])
        if not ciudad or not ciudad["escenario_id"]:
            continue
        guardadas = repo_simulaciones.listar(ciudad["escenario_id"], 1)
        if not guardadas:
            continue
        resultado = repo_simulaciones.obtener(guardadas[0]["id"])
        return asistente.responder(texto[:300], resultado, HERRAMIENTAS)["respuesta"]
    return None


def responder(telefono: str, nombre: str, texto: str) -> list[str]:
    """Lo que Tamya contesta a un mensaje recibido por WhatsApp."""
    nombre = " ".join((nombre or "").split())[:60]
    if len(nombre) < 2:
        nombre = "vecino"
    if not PATRON_CELULAR_EC.match(telefono or ""):
        return ["Hola, soy *Tamya* 💧. Por ahora solo puedo registrar celulares de Ecuador. " + PIE]

    mensaje = _limpiar(texto)
    suscripciones = repo.de_telefono(telefono)

    if mensaje in BAJAS or mensaje.startswith("baja"):
        if repo.eliminar_de_telefono(telefono):
            return ["Listo, ya no recibirá avisos de Tamya. Si quiere volver, escríbame el nombre de su ciudad."]
        return ["No tenía ningún registro con este número. Escríbame el nombre de su ciudad para empezar."]
    if mensaje in SALUDOS:
        return [_bienvenida(nombre, suscripciones)]
    if mensaje in ESTADOS:
        return _estado(suscripciones) or ["Todavía no está registrado. Escríbame el nombre de su ciudad."]
    if mensaje in MIS_CIUDADES:
        if suscripciones:
            return [f"Está registrado en: *{_nombres(suscripciones)}*. Escriba otra ciudad para agregarla "
                    "o *BAJA* para salir."]
        return ["Todavía no está registrado. Escríbame el nombre de su ciudad."]

    pidio_alta = mensaje.startswith(PREFIJOS)
    buscado = next((mensaje[len(p):] for p in PREFIJOS if mensaje.startswith(p)), mensaje)
    encontradas = buscar_ciudad(buscado) if len(buscado.split()) <= 6 else []
    if len(encontradas) == 1:
        return [_registrar(telefono, nombre, encontradas[0])]
    if 1 < len(encontradas) <= 8:
        opciones = "\n".join(f"• {c['nombre']} ({c['provincia']})" for c in encontradas)
        return [f"Encontré varias ciudades. Escríbame el nombre completo de la suya:\n{opciones}"]
    if len(encontradas) > 8:
        return ["Hay muchas ciudades con ese nombre. Escríbalo un poco más completo, por favor."]
    if pidio_alta:
        return [f"No encontré la ciudad «{buscado}» en el catálogo. Revise cómo está escrita o pruebe "
                "con la cabecera de su cantón."]

    explicacion = _pregunta(texto, suscripciones)
    if explicacion:
        return [f"{explicacion}\n\n{PIE}"]
    return [f"No le entendí del todo. {AYUDA}"]
