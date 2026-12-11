"""Generación de alertas preventivas y críticas a partir de una simulación.

Responsable: Alertas, IA y Pruebas.

Reglas:
    índice >= 75  -> alerta crítica
    índice >= 50  -> alerta preventiva
    índice <  50  -> sin alerta (el sector queda en vigilancia normal)

Cada alerta trae además un aviso para la comunidad: un texto para leer en voz alta,
un mensaje listo para WhatsApp y los datos de una tarjeta imprimible. Todos dicen que
es una simulación con datos demostrativos, para que nadie lo confunda con un aviso oficial.

Además, aviso_ciudad junta en un solo mensaje todos los sectores en alerta de la ciudad,
que es lo que reciben las personas registradas en ella.
"""
import json
from functools import lru_cache

from .. import config

UMBRAL_PREVENTIVA = 50
UMBRAL_CRITICA = 75
EMERGENCIAS = "ECU 911"
PIE_AVISO = "Simulación de TAMYA, prototipo académico con datos demostrativos. No es un aviso oficial."


@lru_cache(maxsize=1)
def base_medidas() -> dict:
    with open(config.DATA_DIR / "medidas.json", encoding="utf-8") as archivo:
        return json.load(archivo)


def medidas_para(nivel: str, claves_factor: list[str], cantidad: int = 4) -> list[str]:
    """Combina medidas del nivel de riesgo con medidas de los factores dominantes."""
    base = base_medidas()
    medidas: list[str] = []
    for clave in claves_factor:
        medidas.extend(base["por_factor"].get(clave, [])[:1])
    medidas.extend(base["por_nivel"].get(nivel, []))
    sin_repetir = list(dict.fromkeys(medidas))
    return sin_repetir[:cantidad]


def tipo_alerta(indice: float) -> str | None:
    if indice >= UMBRAL_CRITICA:
        return "critica"
    if indice >= UMBRAL_PREVENTIVA:
        return "preventiva"
    return None


def formato_tiempo(minutos: int) -> str:
    horas, resto = divmod(int(minutos), 60)
    return f"{horas} h {resto:02d} min"


def tiempo_hablado(minutos: int) -> str:
    """Convierte minutos en una frase que se puede leer en voz alta: 230 -> "3 horas y 50 minutos"."""
    horas, resto = divmod(int(minutos), 60)
    partes = []
    if horas:
        partes.append(f"{horas} hora" if horas == 1 else f"{horas} horas")
    if resto:
        partes.append(f"{resto} minuto" if resto == 1 else f"{resto} minutos")
    return " y ".join(partes) if partes else "0 minutos"


def aviso_comunidad(sector: dict, tipo: str, medidas: list[str], escenario_nombre: str) -> dict:
    """Arma el aviso para el barrio: voz, mensaje de WhatsApp y tarjeta imprimible."""
    critica = tipo == "critica"
    titulo = "ALERTA CRÍTICA" if critica else "ALERTA PREVENTIVA"
    nombre = sector["nombre"]
    agua_cm = round(sector["profundidad_max_cm"])
    indice = round(sector["indice"])
    hora = formato_tiempo(sector["minuto_pico"])

    voz = (
        f"Atención. Simulación de TAMYA. {'Alerta crítica' if critica else 'Alerta preventiva'} en {nombre}. "
        f"Con la lluvia simulada, el agua podría llegar a {agua_cm} centímetros, "
        f"cerca de {tiempo_hablado(sector['minuto_pico'])} después de iniciada la lluvia. "
        f"Qué hacer: {medidas[0]} "
        f"Si está en peligro, llame al {EMERGENCIAS}. "
        "Este es un mensaje de prueba con datos demostrativos."
    )
    lineas = [
        "*TAMYA · SIMULACIÓN*",
        f"*{titulo} en {nombre}*",
        f"Escenario: {escenario_nombre}",
        f"Índice de riesgo: {indice}/100",
        f"Agua estimada: hasta {agua_cm} cm, cerca de {hora} después de iniciada la lluvia.",
        "",
        "*Qué hacer*",
        *[f"• {m}" for m in medidas],
        "",
        f"Emergencias: *{EMERGENCIAS}*",
        f"_{PIE_AVISO}_",
    ]
    return {
        "voz": voz,
        "whatsapp": "\n".join(lineas),
        "tarjeta": {
            "titulo": titulo,
            "sector": nombre,
            "escenario": escenario_nombre,
            "nivel": sector["nivel"],
            "indice": indice,
            "agua_cm": agua_cm,
            "hora_pico": hora,
            "medidas": medidas,
            "emergencias": EMERGENCIAS,
            "pie": PIE_AVISO,
        },
    }


def aviso_ciudad(ciudad: dict, alertas: list[dict], escenario_nombre: str) -> dict | None:
    """Un solo mensaje para toda la ciudad con cada sector en alerta, del más grave al más leve."""
    if not alertas:
        return None
    criticas = sum(1 for a in alertas if a["tipo"] == "critica")
    peor = alertas[0]
    lineas = [
        "*TAMYA · SIMULACIÓN*",
        f"*Avisos para {ciudad['nombre']} ({ciudad['provincia']})*",
        f"Escenario: {escenario_nombre}, con sectores demostrativos",
        f"Sectores en alerta: {len(alertas)}" + (f", {criticas} en alerta crítica" if criticas else ""),
        "",
    ]
    for alerta in alertas:
        tarjeta = alerta["aviso"]["tarjeta"]
        estado = "ALERTA CRÍTICA" if alerta["tipo"] == "critica" else "alerta preventiva"
        lineas.append(f"• *{alerta['sector_nombre']}*: {estado}, índice {tarjeta['indice']}/100, "
                      f"agua hasta {tarjeta['agua_cm']} cm cerca de {tarjeta['hora_pico']}.")
    lineas += [
        "",
        "*Qué hacer*",
        *[f"• {m}" for m in peor["aviso"]["tarjeta"]["medidas"]],
        "",
        f"Emergencias: *{EMERGENCIAS}*",
        f"_{PIE_AVISO}_",
    ]
    return {
        "ciudad_id": ciudad["id"],
        "ciudad_nombre": ciudad["nombre"],
        "sectores": [a["sector_nombre"] for a in alertas],
        "whatsapp": "\n".join(lineas),
    }


def generar_alertas(resultado: dict) -> list[dict]:
    alertas = []
    for sector in resultado["sectores"]:
        tipo = tipo_alerta(sector["indice"])
        if tipo is None:
            continue
        factor = sector["factores_amenaza"][0]
        condicion = sector["factores_condicion"][0]
        medidas = medidas_para(sector["nivel"], [factor["clave"], condicion["clave"]], 3)
        medida = medidas[0]
        titulo = "ALERTA CRÍTICA" if tipo == "critica" else "Alerta preventiva"
        mensaje = (
            f"{titulo} en {sector['nombre']}: índice {sector['indice']:.0f}/100. "
            f"Lámina de agua estimada de {sector['profundidad_max_cm']:.0f} cm cerca de las "
            f"{formato_tiempo(sector['minuto_pico'])} de iniciada la lluvia. "
            f"Factor dominante: {factor['nombre'].lower()}. Medida sugerida: {medida}"
        )
        alertas.append({
            "sector_id": sector["sector_id"],
            "sector_nombre": sector["nombre"],
            "tipo": tipo,
            "indice": sector["indice"],
            "profundidad_max_cm": sector["profundidad_max_cm"],
            "mensaje": mensaje,
            "aviso": aviso_comunidad(sector, tipo, medidas, resultado.get("escenario_nombre", "")),
        })
    alertas.sort(key=lambda a: (a["tipo"] != "critica", -a["indice"]))
    return alertas
