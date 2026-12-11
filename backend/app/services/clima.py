"""Clima real para proyectar los escenarios: pronóstico y días históricos.

Responsable: Backend y Simulación.

Fuente: Open-Meteo (https://open-meteo.com). Es libre, no pide clave y publica
sus datos con licencia CC BY 4.0.
* El pronóstico combina modelos meteorológicos globales y regionales.
* El histórico es el reanálisis ERA5 de Copernicus, con celdas de unos 25 km
  y un retraso de unos 5 días.

TAMYA no reemplaza al INAMHI ni a la Secretaría de Gestión de Riesgos. Toma la
lluvia real o pronosticada y proyecta qué pasaría en los escenarios
demostrativos si esa lluvia cayera sobre ellos.
"""
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

URL_PRONOSTICO = "https://api.open-meteo.com/v1/forecast"
URL_HISTORICO = "https://archive-api.open-meteo.com/v1/archive"
ZONA_HORARIA = "America/Guayaquil"
TIEMPO_ESPERA_S = 10
VIGENCIA_CACHE_S = {"pronostico": 600, "historico": 86_400}
RETRASO_HISTORICO_DIAS = 6
UMBRAL_PROBABILIDAD = 50  # % desde el que decimos que "probablemente llueva"
UMBRAL_LLUVIA_MM = 1.0

FUENTE = {
    "nombre": "Open-Meteo",
    "url": "https://open-meteo.com",
    "licencia": "CC BY 4.0",
    "nota": ("Pronóstico de modelos globales y reanálisis ERA5. No es un dato oficial del "
             "INAMHI ni de la Secretaría de Gestión de Riesgos."),
}

FUENTES_OFICIALES = [
    {"nombre": "INAMHI · Servicios y pronósticos",
     "url": "https://servicios.inamhi.gob.ec/",
     "uso": "Pronóstico oficial, estaciones y boletines meteorológicos e hidrológicos."},
    {"nombre": "INAMHI · Datos abiertos",
     "url": "https://datosabiertos.gob.ec/dataset/?organization=instituto-nacional-de-meteorologia-e-hidrologia-inamhi",
     "uso": "Series históricas descargables para calibrar los escenarios."},
    {"nombre": "SGR · Monitoreo de inundaciones",
     "url": "https://www.gestionderiesgos.gob.ec/monitoreo-de-inundaciones/",
     "uso": "Mapas de amenaza de inundación bajo pronóstico de precipitaciones."},
    {"nombre": "SGR · Información en línea",
     "url": "https://www.gestionderiesgos.gob.ec/informacion-de-gestion-de-riesgos-en-linea/",
     "uso": "Alertas vigentes, informes de situación y avisos a la población."},
    {"nombre": "Datos Abiertos Ecuador · Precipitación total mensual",
     "url": "https://www.datosabiertos.gob.ec/dataset/precipitacion-total-mensual",
     "uso": "Precipitación mensual por estación para validar el modelo."},
    {"nombre": "ECU 911",
     "url": "https://www.ecu911.gob.ec/",
     "uso": "Ante una emergencia real llame al 911."},
]

# Códigos meteorológicos WMO que usa Open-Meteo
CODIGOS_TIEMPO = {
    0: ("Despejado", "despejado"), 1: ("Mayormente despejado", "despejado"),
    2: ("Parcialmente nublado", "nublado"), 3: ("Nublado", "nublado"),
    45: ("Neblina", "neblina"), 48: ("Neblina con escarcha", "neblina"),
    51: ("Llovizna ligera", "llovizna"), 53: ("Llovizna", "llovizna"),
    55: ("Llovizna intensa", "llovizna"), 56: ("Llovizna helada", "llovizna"),
    57: ("Llovizna helada intensa", "llovizna"),
    61: ("Lluvia ligera", "lluvia"), 63: ("Lluvia moderada", "lluvia"),
    65: ("Lluvia fuerte", "lluvia"), 66: ("Lluvia helada", "lluvia"), 67: ("Lluvia helada fuerte", "lluvia"),
    71: ("Nevada ligera", "nieve"), 73: ("Nevada", "nieve"), 75: ("Nevada fuerte", "nieve"),
    77: ("Granos de nieve", "nieve"),
    80: ("Chubascos ligeros", "lluvia"), 81: ("Chubascos", "lluvia"), 82: ("Chubascos violentos", "tormenta"),
    85: ("Chubascos de nieve", "nieve"), 86: ("Chubascos de nieve fuertes", "nieve"),
    95: ("Tormenta eléctrica", "tormenta"), 96: ("Tormenta con granizo", "tormenta"),
    99: ("Tormenta con granizo fuerte", "tormenta"),
}


class ClimaNoDisponible(RuntimeError):
    """Open-Meteo no respondió (sin internet, servicio caído o parámetros inválidos)."""


_cache: dict[str, tuple[float, dict]] = {}


def _descargar(url: str, parametros: dict, tipo: str) -> dict:
    """Descarga JSON de Open-Meteo y lo guarda en memoria unos minutos."""
    direccion = f"{url}?{urllib.parse.urlencode(parametros)}"
    ahora = time.monotonic()
    guardado = _cache.get(direccion)
    if guardado and ahora - guardado[0] < VIGENCIA_CACHE_S[tipo]:
        return guardado[1]
    solicitud = urllib.request.Request(direccion, headers={"User-Agent": "TAMYA-prototipo-academico"})
    try:
        with urllib.request.urlopen(solicitud, timeout=TIEMPO_ESPERA_S) as respuesta:
            datos = json.load(respuesta)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
        raise ClimaNoDisponible("No se pudo consultar Open-Meteo. Revise la conexión a internet.") from error
    if datos.get("error"):
        raise ClimaNoDisponible(f"Open-Meteo rechazó la consulta: {datos.get('reason', 'sin detalle')}")
    _cache[direccion] = (ahora, datos)
    return datos


def describir_codigo(codigo: int | None, es_de_dia: bool = True) -> dict:
    descripcion, icono = CODIGOS_TIEMPO.get(codigo, ("Sin dato", "nublado"))
    if icono == "despejado" and not es_de_dia:
        icono = "noche"
    return {"codigo": codigo, "descripcion": descripcion, "icono": icono}


def _numero(valor, decimales: int = 1) -> float:
    return round(float(valor or 0), decimales)


def _coma(valor: float) -> str:
    """Decimal con coma, como se escribe en Ecuador: 24.4 pasa a 24,4."""
    return f"{valor:g}".replace(".", ",")


def pronostico(lat: float, lng: float, horas: int = 24) -> dict:
    """Clima actual y lluvia hora por hora desde la hora en curso."""
    datos = _descargar(URL_PRONOSTICO, {
        "latitude": lat, "longitude": lng, "timezone": ZONA_HORARIA, "forecast_days": 3,
        "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code,is_day",
        "hourly": "precipitation,precipitation_probability,temperature_2m,weather_code",
    }, "pronostico")
    actual = datos["current"]
    hora_actual = actual["time"][:13]  # "2026-12-09T22"
    tabla = datos["hourly"]
    inicio = next((i for i, t in enumerate(tabla["time"]) if t[:13] >= hora_actual), 0)
    filas = []
    for i in range(inicio, min(inicio + horas, len(tabla["time"]))):
        filas.append({
            "hora": tabla["time"][i],
            "lluvia_mm": _numero(tabla["precipitation"][i]),
            "probabilidad": int(tabla["precipitation_probability"][i] or 0),
            "temperatura_c": _numero(tabla["temperature_2m"][i]),
            **describir_codigo(tabla["weather_code"][i]),
        })
    return {
        "fuente": FUENTE,
        "ubicacion": {"lat": lat, "lng": lng},
        "actual": {
            "hora": actual["time"],
            "temperatura_c": _numero(actual["temperature_2m"]),
            "humedad_pct": int(actual.get("relative_humidity_2m") or 0),
            "lluvia_mm": _numero(actual["precipitation"], 2),
            **describir_codigo(actual["weather_code"], bool(actual.get("is_day", 1))),
        },
        "horas": filas,
        "resumen": resumir_pronostico(filas),
    }


def resumir_pronostico(filas: list[dict]) -> dict:
    """Responde en palabras simples si va a llover en las próximas horas."""
    if not filas:
        return {"llovera": False, "lluvia_total_mm": 0, "lluvia_max_mm_h": 0, "hora_max": None,
                "probabilidad_max": 0, "temp_min_c": None, "temp_max_c": None,
                "texto": "Open-Meteo no devolvió horas de pronóstico."}
    total = round(sum(f["lluvia_mm"] for f in filas), 1)
    pico = max(filas, key=lambda f: f["lluvia_mm"])
    probabilidad = max(f["probabilidad"] for f in filas)
    temperaturas = [f["temperatura_c"] for f in filas]
    llovera = probabilidad >= UMBRAL_PROBABILIDAD or total >= UMBRAL_LLUVIA_MM
    horas = len(filas)
    if llovera and pico["lluvia_mm"] > 0:
        texto = (f"Sí, probablemente llueva. Se esperan {_coma(total)} mm en las próximas {horas} horas; "
                 f"la hora más fuerte sería las {pico['hora'][11:16]} con {_coma(pico['lluvia_mm'])} mm.")
    elif llovera:
        texto = f"Hay {probabilidad} % de probabilidad de lluvia, aunque con poca cantidad."
    else:
        texto = f"No se espera lluvia importante en las próximas {horas} horas."
    return {
        "llovera": llovera,
        "lluvia_total_mm": total,
        "lluvia_max_mm_h": pico["lluvia_mm"],
        "hora_max": pico["hora"],
        "probabilidad_max": probabilidad,
        "temp_min_c": min(temperaturas),
        "temp_max_c": max(temperaturas),
        "texto": texto,
    }


def _rango_historico(anios: int) -> tuple[date, date]:
    fin = date.today() - timedelta(days=RETRASO_HISTORICO_DIAS)
    return fin - timedelta(days=365 * anios), fin


def dias_lluviosos(lat: float, lng: float, anios: int = 2, limite: int = 6) -> dict:
    """Los días con más lluvia acumulada en el periodo, de mayor a menor."""
    inicio, fin = _rango_historico(anios)
    datos = _descargar(URL_HISTORICO, {
        "latitude": lat, "longitude": lng, "timezone": ZONA_HORARIA,
        "start_date": inicio.isoformat(), "end_date": fin.isoformat(), "daily": "precipitation_sum",
    }, "historico")
    pares = [(f, v) for f, v in zip(datos["daily"]["time"], datos["daily"]["precipitation_sum"]) if v]
    pares.sort(key=lambda p: p[1], reverse=True)
    return {
        "fuente": FUENTE,
        "desde": inicio.isoformat(),
        "hasta": fin.isoformat(),
        "dias": [{"fecha": f, "lluvia_mm": _numero(v)} for f, v in pares[:limite]],
    }


def historico_dia(lat: float, lng: float, fecha: date) -> dict:
    """Lluvia hora por hora de un día pasado, lista para reproducirla en el simulador."""
    limite = date.today() - timedelta(days=RETRASO_HISTORICO_DIAS)
    if fecha > limite or fecha < date(1950, 1, 1):
        raise ValueError(f"La fecha debe estar entre 1950-01-01 y {limite.isoformat()}")
    datos = _descargar(URL_HISTORICO, {
        "latitude": lat, "longitude": lng, "timezone": ZONA_HORARIA,
        "start_date": fecha.isoformat(), "end_date": fecha.isoformat(), "hourly": "precipitation",
    }, "historico")
    serie = [_numero(v) for v in datos["hourly"]["precipitation"]][:24]
    return {
        "fuente": FUENTE,
        "fecha": fecha.isoformat(),
        "horas": [{"hora": t, "lluvia_mm": v} for t, v in zip(datos["hourly"]["time"], serie)],
        "lluvia_total_mm": round(sum(serie), 1),
        "lluvia_max_mm_h": max(serie, default=0),
    }


def recortar_serie(serie: list[float]) -> list[float]:
    """Quita las horas secas del final para que la simulación termine antes."""
    ultima = max((i for i, v in enumerate(serie) if v > 0), default=0)
    return serie[: ultima + 1] or [0.0]
