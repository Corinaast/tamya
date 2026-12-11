"""Motor de simulación hidrológica simplificado de TAMYA.

Responsable: Backend y Simulación.

Es un modelo conceptual con fines educativos (no es un modelo hidráulico 2D):
1. Hietograma: lluvia en mm/h para cada paso de 10 minutos. Puede ser
   inventada (intensidad, duración y patrón) o venir de datos reales por hora
   (pronóstico o histórico de Open-Meteo, ver clima.py).
2. Cauce: reservorio lineal. El nivel sube con la lluvia de la cuenca y baja
   con una constante de recesión K.
3. Sectores: balance de agua superficial. Escorrentía (lluvia x C x humedad)
   menos capacidad de drenaje. El excedente se acumula y se concentra según
   lo bajo y plano que sea el sector. Si el cauce se desborda, aporta agua a
   los sectores cercanos y además bloquea parte de su drenaje (remanso).
4. Riesgo: cada sector recibe un índice de 0 a 100 (ver riesgo.py).
"""
import math

from .. import config
from . import riesgo

PASO_MIN = 10
HORAS_RECESION = 3
DISTANCIA_INFLUENCIA_M = 250  # a esta distancia el efecto del cauce cae a ~37 %

PRESETS_LLUVIA = {
    "moderada": {"intensidad_mm_h": 12, "duracion_h": 2,
                 "descripcion": "Lluvia moderada y sostenida, típica de una tarde de invierno."},
    "intensa": {"intensidad_mm_h": 30, "duracion_h": 3,
                "descripcion": "Aguacero fuerte que supera el drenaje de los barrios bajos."},
    "extrema": {"intensidad_mm_h": 60, "duracion_h": 4,
                "descripcion": "Tormenta excepcional que pone a prueba toda la ciudad."},
}
MULTIPLICADOR_HUMEDAD = {"seca": 0.8, "normal": 1.0, "saturada": 1.25}


def hietograma(intensidad: float, duracion_h: float, patron: str, pasos: int, dt_h: float) -> list[float]:
    """Lluvia (mm/h) por paso. 'pico' es un triángulo con el mismo volumen total."""
    pasos_lluvia = max(1, round(duracion_h / dt_h))
    serie = []
    for k in range(pasos):
        if k >= pasos_lluvia:
            serie.append(0.0)
        elif patron == "pico":
            t = (k + 0.5) / pasos_lluvia
            pico = 2 * intensidad  # área del triángulo = intensidad x duración
            valor = pico * t / (1 / 3) if t <= 1 / 3 else pico * (1 - t) / (2 / 3)
            serie.append(round(valor, 2))
        else:
            serie.append(float(intensidad))
    return serie


def serie_horaria(lluvia_por_hora: list[float], pasos: int, dt_h: float) -> list[float]:
    """Reparte cada hora de lluvia real en pasos de 10 minutos con la misma intensidad."""
    pasos_hora = round(1 / dt_h)
    serie = [float(valor) for valor in lluvia_por_hora for _ in range(pasos_hora)]
    return (serie + [0.0] * pasos)[:pasos]


def factor_concentracion(sector: dict) -> float:
    """Los sectores bajos y planos reciben el agua de sus vecinos."""
    bajo = 1 - sector["elevacion_relativa"]
    pendiente = sector["pendiente_pct"]
    plano = 1.0 if pendiente < 3 else 0.6 if pendiente < 8 else 0.35
    return round(1 + 4 * bajo * plano, 2)


def _simular_cauce(cauce: dict, lluvia: list[float], humedad: float, dt_h: float) -> list[float]:
    almacenamiento = 0.0
    niveles = []
    for intensidad in lluvia:
        entrada = intensidad * cauce["coef_escorrentia_cuenca"] * humedad
        almacenamiento += (entrada - almacenamiento / cauce["constante_recesion_h"]) * dt_h
        almacenamiento = max(almacenamiento, 0.0)
        niveles.append(round(cauce["nivel_base_m"] + cauce["ganancia_m_por_mm"] * almacenamiento, 3))
    return niveles


def _simular_sector(sector, cauce, lluvia, niveles_cauce, humedad, factor_drenaje, dt_h):
    concentracion = factor_concentracion(sector)
    cercania = math.exp(-sector["distancia_cauce_m"] / DISTANCIA_INFLUENCIA_M)
    zona_baja = 0.4 + 0.6 * (1 - sector["elevacion_relativa"])
    drenaje_base = sector["capacidad_drenaje_mm_h"] * factor_drenaje

    acumulado_mm = 0.0
    escorrentia_pico = 0.0
    serie = []
    for k, intensidad in enumerate(lluvia):
        escorrentia = intensidad * sector["coef_escorrentia"] * humedad
        escorrentia_pico = max(escorrentia_pico, escorrentia)
        desborde_m = max(0.0, niveles_cauce[k] - cauce["nivel_desborde_m"])
        bloqueo = 0.5 * min(1.0, desborde_m) * cercania  # efecto remanso
        drenaje = drenaje_base * (1 - bloqueo)
        acumulado_mm = max(0.0, acumulado_mm + (escorrentia - drenaje) * dt_h)
        lamina_local_cm = acumulado_mm * concentracion / 10
        aporte_cauce_cm = desborde_m * 100 * 0.6 * cercania * zona_baja
        serie.append(round(lamina_local_cm + aporte_cauce_cm, 1))

    pasos_hora = round(1 / dt_h)
    velocidad = max(
        (serie[k] - serie[max(0, k - pasos_hora)] for k in range(len(serie))), default=0.0
    )
    profundidad_max = max(serie)
    return {
        "serie": serie,
        "profundidad_max_cm": profundidad_max,
        "minuto_pico": serie.index(profundidad_max) * PASO_MIN if profundidad_max > 0 else 0,
        "velocidad_max_cm_h": round(velocidad, 1),
        "sobrecarga": round(escorrentia_pico / max(drenaje_base, 0.1), 2),
        "presion_cauce": round(
            max(0.0, (max(niveles_cauce) / cauce["nivel_desborde_m"] - 0.6) / 0.4) * cercania, 3
        ),
        "factor_concentracion": concentracion,
    }


def simular(escenario: dict, parametros: dict, incidentes_por_sector: dict | None = None) -> dict:
    """Ejecuta la simulación completa de un escenario y devuelve un diccionario serializable."""
    incidentes_por_sector = incidentes_por_sector or {}
    dt_h = PASO_MIN / 60
    pasos = int(math.ceil((parametros["duracion_h"] + HORAS_RECESION) / dt_h)) + 1
    humedad = MULTIPLICADOR_HUMEDAD[parametros["humedad_suelo"]]
    cauce = escenario["cauce"]

    serie_real = parametros.get("lluvia_horaria_mm_h")
    if serie_real:
        lluvia = serie_horaria(serie_real, pasos, dt_h)
    else:
        lluvia = hietograma(parametros["intensidad_mm_h"], parametros["duracion_h"],
                            parametros["patron"], pasos, dt_h)
    niveles_cauce = _simular_cauce(cauce, lluvia, humedad, dt_h)
    densidad_max = max(s["poblacion"] / max(s["area_km2"], 0.01) for s in escenario["sectores"])

    sectores, series = [], {}
    for sector in escenario["sectores"]:
        hidro = _simular_sector(sector, cauce, lluvia, niveles_cauce, humedad,
                                parametros["factor_drenaje"], dt_h)
        incidentes = incidentes_por_sector.get(sector["id"], 0)
        evaluacion = riesgo.evaluar_sector(sector, hidro["profundidad_max_cm"], hidro["sobrecarga"],
                                           hidro["presion_cauce"], incidentes, densidad_max)
        series[sector["id"]] = hidro.pop("serie")
        sectores.append({
            "sector_id": sector["id"],
            "nombre": sector["nombre"],
            "poblacion": sector["poblacion"],
            "incidentes": incidentes,
            "centroide": sector["centroide"],
            **hidro,
            **evaluacion,
        })

    sectores.sort(key=lambda s: (s["indice"], s["poblacion"]), reverse=True)
    for posicion, s in enumerate(sectores, start=1):
        s["prioridad"] = posicion

    en_alerta = [s for s in sectores if s["indice"] >= 50]
    nivel_max_cauce = max(niveles_cauce)
    resumen = {
        "indice_max": sectores[0]["indice"],
        "indice_promedio": round(sum(s["indice"] for s in sectores) / len(sectores), 1),
        "nivel_max": sectores[0]["nivel"],
        "sector_mas_critico": sectores[0]["nombre"],
        "sectores_en_alerta": len(en_alerta),
        "total_sectores": len(sectores),
        "poblacion_expuesta": sum(s["poblacion"] for s in en_alerta),
        "nivel_cauce_max_m": round(nivel_max_cauce, 2),
        "nivel_desborde_m": cauce["nivel_desborde_m"],
        "desborde": nivel_max_cauce > cauce["nivel_desborde_m"],
        "minuto_pico_cauce": niveles_cauce.index(nivel_max_cauce) * PASO_MIN,
        "lluvia_acumulada_mm": round(sum(lluvia) * dt_h, 1),
    }
    return {
        "id": None,
        "escenario_id": escenario["id"],
        "escenario_nombre": escenario["nombre"],
        "parametros": {
            **{k: parametros[k] for k in ("tipo_lluvia", "intensidad_mm_h", "duracion_h",
                                          "factor_drenaje", "humedad_suelo", "patron")},
            "origen_lluvia": parametros.get("origen_lluvia", "simulada"),
            "lluvia_horaria_mm_h": serie_real or None,
        },
        "resumen": resumen,
        "sectores": sectores,
        "series": {
            "paso_min": PASO_MIN,
            "minutos": [k * PASO_MIN for k in range(pasos)],
            "lluvia_mm_h": lluvia,
            "nivel_cauce_m": niveles_cauce,
            "profundidad_cm": series,
        },
        "alertas": [],
        "aviso": config.AVISO_DEMO,
    }


def calcular_umbrales(escenario: dict, parametros: dict, incidentes_por_sector: dict | None = None,
                      maximo: int = 150, paso: int = 2) -> list[dict]:
    """Lluvia mínima (mm/h) con la que cada sector llega a nivel Alto y a nivel Crítico,
    manteniendo la duración, el drenaje y la humedad actuales."""
    umbrales = {s["id"]: {"sector_id": s["id"], "nombre": s["nombre"],
                          "umbral_alto_mm_h": None, "umbral_critico_mm_h": None}
                for s in escenario["sectores"]}
    for intensidad in range(paso, maximo + 1, paso):
        prueba = {**parametros, "intensidad_mm_h": intensidad, "tipo_lluvia": "personalizada",
                  "lluvia_horaria_mm_h": None}
        for s in simular(escenario, prueba, incidentes_por_sector)["sectores"]:
            fila = umbrales[s["sector_id"]]
            if fila["umbral_alto_mm_h"] is None and s["indice"] >= 50:
                fila["umbral_alto_mm_h"] = intensidad
            if fila["umbral_critico_mm_h"] is None and s["indice"] >= 75:
                fila["umbral_critico_mm_h"] = intensidad
        if all(f["umbral_critico_mm_h"] is not None for f in umbrales.values()):
            break
    return sorted(umbrales.values(),
                  key=lambda f: (f["umbral_alto_mm_h"] or 999, f["umbral_critico_mm_h"] or 999))
