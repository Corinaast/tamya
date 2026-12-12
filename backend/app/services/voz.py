"""Asistente de voz de TAMYA: responde solo sobre el clima en Ecuador.

Responsable: Alertas, IA y Pruebas.
La respuesta sale de los datos de Open-Meteo de la ciudad nombrada. Si en el archivo .env hay una
o varias claves en GROQ_API_KEYS (o una XAI_API_KEY), la frase final la redacta un modelo de IA con esos
mismos datos. Las claves se usan por turnos y, si una se agota, se pasa a la siguiente; si ninguna
responde, se usa la respuesta local. El texto está pensado para leerse en voz alta: frases cortas y sin símbolos.
"""
import json
import re
import urllib.error
import urllib.request

from .. import config
from . import ciudades, clima

CIUDAD_POR_DEFECTO = "santo-domingo-santo-domingo-de-los-tsachilas"
LLUVIA_FUERTE_MM_H = 7.5

TEMAS_CLIMA = (
    "clima", "tiempo", "llov", "lluv", "llueve", "temperatura", "calor", "frio", "tormenta", "pronostico",
    "paraguas", "inunda", "sol", "soleado", "nubla", "nube", "humedad", "grados", "garua", "aguacero",
    "riesgo", "alerta", "trafico", "transito", "socavon", "crecida", "rio", "desborde",
)
SALUDOS = ("hola", "buenos dias", "buenas tardes", "buenas noches", "buenas", "que tal", "alo")
DESPEDIDAS = ("adios", "chao", "hasta luego", "gracias", "colgar", "eso es todo", "nada mas")

PRESENTACION = ("Hola, soy Tamya. Dígame una ciudad del Ecuador y le cuento cómo está el clima "
                "y si va a llover en las próximas horas.")
FUERA_DE_TEMA = ("Solo puedo hablar del clima en Ecuador. Pregúnteme, por ejemplo, "
                 "si va a llover hoy en Quito o qué temperatura hay en Guayaquil.")
DESPEDIDA = "Con gusto. Cuídese de la lluvia. Hasta luego."
SIN_CLIMA = ("En este momento no pude consultar el clima. Revise la conexión a internet "
             "e inténtelo de nuevo en un momento.")

INSTRUCCIONES_GROK = (
    "Eres Tamya, una asistente de voz del prototipo académico TAMYA. Hablas solo del clima y del riesgo "
    "por lluvias en ciudades del Ecuador. Si te preguntan otra cosa, dices con amabilidad que solo hablas "
    "del clima en Ecuador. Respondes en español, en dos o tres frases cortas pensadas para escucharse, "
    "sin listas, sin símbolos y sin emojis. Usa únicamente los datos que se te entregan; no inventes cifras. "
    "Trata a la persona de usted."
)


def _limpiar(texto: str) -> str:
    return " ".join(re.sub(r"[^\w\s]", " ", ciudades.normalizar(texto)).split())


def _contiene(texto: str, frases) -> bool:
    return any(re.search(rf"\b{re.escape(f)}", texto) for f in frases)


def buscar_ciudad(pregunta: str) -> dict | None:
    """Ciudad del catálogo nombrada dentro de la frase; gana el nombre más largo."""
    texto = f" {_limpiar(pregunta)} "
    mejor = None
    for ciudad in ciudades.listar():
        nombre = _limpiar(ciudad["nombre"])
        if len(nombre) >= 4 and f" {nombre} " in texto:
            if mejor is None or len(nombre) > len(_limpiar(mejor["nombre"])):
                mejor = ciudad
    return mejor


def _grados(valor: float) -> str:
    return f"{round(valor)} grados"


def _decir_mm(valor: float) -> str:
    return f"{valor:g}".replace(".", " coma ") + " milímetros"


def frase_clima(ciudad: dict, datos: dict, pregunta: str = "") -> str:
    """Texto para leer en voz alta con el clima actual y la lluvia que viene."""
    actual = datos["actual"]
    resumen = datos["resumen"]
    partes = [f"En {ciudad['nombre']} ahora hay {_grados(actual['temperatura_c'])} y "
              f"{actual['descripcion'].lower()}."]
    if resumen["llovera"] and resumen["lluvia_max_mm_h"] > 0:
        hora = resumen["hora_max"][11:16]
        partes.append(f"Sí se espera lluvia: {_decir_mm(resumen['lluvia_total_mm'])} en las próximas horas, "
                      f"con el momento más fuerte cerca de las {hora}.")
        if resumen["lluvia_max_mm_h"] >= LLUVIA_FUERTE_MM_H:
            partes.append("Es lluvia fuerte. Evite las zonas bajas y las orillas de ríos y quebradas.")
        else:
            partes.append("Lleve paraguas.")
    elif resumen["llovera"]:
        partes.append(f"Hay {resumen['probabilidad_max']} por ciento de probabilidad de lluvia, pero con poca cantidad.")
    else:
        partes.append("No se espera lluvia importante en las próximas horas.")

    texto = _limpiar(pregunta)
    if _contiene(texto, ("trafico", "transito")):
        if resumen["lluvia_max_mm_h"] >= LLUVIA_FUERTE_MM_H:
            partes.append("Con esa lluvia el tránsito suele ponerse lento en las zonas bajas. Salga con tiempo.")
        else:
            partes.append("Por el clima no debería haber problemas de tránsito.")
    if _contiene(texto, ("inunda", "riesgo", "alerta", "socavon")) and ciudad.get("antecedentes"):
        partes.append("Esta ciudad tiene antecedentes de inundación, así que conviene estar atento.")
    return " ".join(partes)


_turno = 0  # a qué clave le toca la próxima pregunta


def _proveedores() -> list[dict]:
    """Claves disponibles, en orden: las de Groq (por turnos) y, al final, la de xAI si existe."""
    lista = [{"nombre": "groq", "clave": c, "url": config.GROQ_URL, "modelo": config.GROQ_MODELO,
              "extra": {"reasoning_effort": "low"}} for c in config.GROQ_API_KEYS]
    if config.XAI_API_KEY:
        lista.append({"nombre": "grok", "clave": config.XAI_API_KEY, "url": config.GROK_URL,
                      "modelo": config.GROK_MODELO, "extra": {}})
    return lista


def _llamar(proveedor: dict, mensajes: list[dict]) -> str | None:
    """Una consulta a un proveedor. None si la clave está agotada, es inválida o el servicio falla."""
    cuerpo = json.dumps({"model": proveedor["modelo"], "max_tokens": 700, "temperature": 0.4,
                         "messages": mensajes, **proveedor["extra"]}).encode("utf-8")
    solicitud = urllib.request.Request(proveedor["url"], data=cuerpo, method="POST", headers={
        "Content-Type": "application/json", "Authorization": f"Bearer {proveedor['clave']}",
        "User-Agent": "TAMYA-prototipo-academico",
    })
    try:
        with urllib.request.urlopen(solicitud, timeout=12) as respuesta:
            texto = json.load(respuesta)["choices"][0]["message"]["content"]
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError, IndexError, TypeError):
        return None
    return (texto or "").strip() or None


def _preguntar_a_ia(pregunta: str, ciudad: dict, datos: dict) -> tuple[str, str] | None:
    """Pide a la IA que redacte la respuesta con los datos reales.

    Reparte las preguntas entre las claves por turnos; si a una se le acabó el cupo, prueba la siguiente.
    Devuelve (texto, proveedor) o None si no hay claves o todas fallan.
    """
    global _turno
    proveedores = _proveedores()
    if not proveedores:
        return None
    contexto = {
        "ciudad": ciudad["nombre"], "provincia": ciudad["provincia"],
        "antecedentes_de_inundacion": bool(ciudad.get("antecedentes")),
        "ahora": datos["actual"], "proximas_horas": datos["resumen"],
    }
    mensajes = [
        {"role": "system", "content": INSTRUCCIONES_GROK},
        {"role": "user", "content": f"Datos de Open-Meteo: {json.dumps(contexto, ensure_ascii=False)}\n"
                                    f"Pregunta de la persona: {pregunta}"},
    ]
    inicio = _turno % len(proveedores)
    _turno += 1
    for paso in range(len(proveedores)):
        proveedor = proveedores[(inicio + paso) % len(proveedores)]
        texto = _llamar(proveedor, mensajes)
        if texto:
            return texto, proveedor["nombre"]
    return None


def modo() -> str:
    proveedores = _proveedores()
    return proveedores[0]["nombre"] if proveedores else "local"


def responder(pregunta: str, ciudad_id: str | None = None) -> dict:
    """Respuesta hablada. `ciudad_id` es la ciudad que se usa si la frase no nombra ninguna."""
    texto = _limpiar(pregunta)
    ciudad = buscar_ciudad(pregunta)
    habla_de_clima = _contiene(texto, TEMAS_CLIMA)

    if not ciudad and not habla_de_clima:
        if _contiene(texto, DESPEDIDAS):
            return {"respuesta": DESPEDIDA, "modo": "local", "ciudad": None, "colgar": True}
        if _contiene(texto, SALUDOS):
            return {"respuesta": PRESENTACION, "modo": "local", "ciudad": None, "colgar": False}
        return {"respuesta": FUERA_DE_TEMA, "modo": "local", "ciudad": None, "colgar": False}

    ciudad = ciudad or ciudades.obtener(ciudad_id or "") or ciudades.obtener(CIUDAD_POR_DEFECTO)
    try:
        datos = clima.pronostico(ciudad["lat"], ciudad["lng"], 12)
    except clima.ClimaNoDisponible:
        return {"respuesta": SIN_CLIMA, "modo": "local", "ciudad": ciudad["nombre"], "colgar": False}

    de_ia = _preguntar_a_ia(pregunta, ciudad, datos)
    return {
        "respuesta": de_ia[0] if de_ia else frase_clima(ciudad, datos, pregunta),
        "modo": de_ia[1] if de_ia else "local",
        "ciudad": ciudad["nombre"],
        "colgar": False,
    }
