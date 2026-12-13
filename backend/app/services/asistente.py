"""Asistente explicativo de riesgos de TAMYA.

Responsable: Alertas, IA y Pruebas.

Es un motor de reglas que arma la respuesta SOLO con los datos de la
simulación y la base de medidas. No necesita internet ni claves, y cada
respuesta indica sus fuentes para que se pueda comprobar.
"""
import unicodedata
from typing import Callable

from .. import config
from . import alertas as servicio_alertas
from . import escenarios, geo
from .riesgo import ETIQUETAS_NIVEL

INTENCIONES = [
    ("fuera_de_alcance", ["pronostico", "manana", "va a llover", "llovera", "clima de hoy",
                          "tiempo real", "datos reales", "ahora mismo"]),
    ("zona_segura", ["zona segura", "zonas seguras", "lugar seguro", "lugares seguros", "sitio seguro", "refugi",
                     "albergue", "resguard", "ponerme a salvo", "a salvo", "a donde ir", "adonde ir", "donde ir",
                     "a donde voy", "donde me", "evacu"]),
    ("umbral", ["umbral", "cuanta lluvia", "quiebre", "a partir de", "soporta", "aguanta"]),
    ("drenaje", ["drenaje", "alcantarill", "sumidero", "colector", "limpi", "obstru", "tapad"]),
    ("medidas", ["medida", "que hacer", "que debo", "recomend", "prevenir", "prevencion",
                 "accion", "deberia", "preparar"]),
    ("prioridad", ["priorid", "primero", "atender", "orden", "urgente", "zonas"]),
    ("factores", ["factor", "aumenta", "influye", "contribuy", "pesa", "variable"]),
    ("por_que", ["por que", "porque", "razon", "causa", "explica", "alerta"]),
    ("resumen", ["resumen", "situacion", "general", "como esta", "estado"]),
]
PALABRAS_GENERICAS = {"sector", "barrio", "zona", "urbanizacion", "cooperativa", "lotizacion",
                      "ciudadela", "recinto", "conjunto", "plaza", "nueva", "central", "centro"}
SUGERENCIAS_BASE = [
    "¿Por qué se generó la alerta?",
    "¿Qué factores aumentan el riesgo?",
    "¿Qué medidas preventivas se recomiendan?",
    "¿Dónde hay zonas seguras?",
    "¿Cuáles son las zonas prioritarias?",
    "¿Qué pasa si mejoramos el drenaje?",
    "¿Con cuánta lluvia llega a nivel crítico?",
]

Herramienta = Callable[[dict], object]


def normalizar(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFD", texto.lower())
    return "".join(c for c in sin_tildes if unicodedata.category(c) != "Mn")


def detectar_intencion(pregunta: str) -> str:
    texto = normalizar(pregunta)
    for intencion, claves in INTENCIONES:
        if any(clave in texto for clave in claves):
            return intencion
    return "resumen"


def detectar_sector(pregunta: str, sectores: list[dict]) -> dict | None:
    texto = normalizar(pregunta)
    for sector in sectores:
        nombre = normalizar(sector["nombre"])
        if nombre in texto:
            return sector
        palabras = [p for p in nombre.split() if len(p) >= 5 and p not in PALABRAS_GENERICAS]
        if any(p in texto for p in palabras):
            return sector
    return None


def n(valor: float, decimales: int = 0) -> str:
    """Número con formato de Ecuador: punto para miles y coma para decimales."""
    texto = f"{valor:,.{decimales}f}"
    return texto.replace(",", "§").replace(".", ",").replace("§", ".")


def ng(valor: float) -> str:
    """Número sin decimales innecesarios: 3 queda 3 y 2.5 queda 2,5."""
    return n(valor, 0 if float(valor).is_integer() else 1)


def _nivel(sector: dict) -> str:
    return ETIQUETAS_NIVEL[sector["nivel"]]


def _tiempo(minutos: int) -> str:
    return servicio_alertas.formato_tiempo(minutos)


def _describir_factor(clave: str, s: dict, base: dict, r: dict) -> str:
    p, res = r["parametros"], r["resumen"]
    descripciones = {
        "profundidad": f"lámina máxima de {n(s['profundidad_max_cm'])} cm",
        "sobrecarga": (f"la escorrentía pico equivale a {n(s['sobrecarga'], 1)} veces la capacidad "
                       f"del drenaje ({n(base['capacidad_drenaje_mm_h'] * p['factor_drenaje'])} mm/h "
                       f"con el ajuste actual)"),
        "cauce": (f"el cauce llegó a {n(res['nivel_cauce_max_m'], 2)} m frente a {n(res['nivel_desborde_m'], 2)} m "
                  f"de desborde y el sector está a {n(base['distancia_cauce_m'])} m"),
        "poblacion_vulnerable": f"{base['poblacion_vulnerable_pct']} % de población vulnerable",
        "suelo": f"susceptibilidad del suelo de {n(base['susceptibilidad_suelo'], 2)} sobre 1",
        "socavones": f"{s['incidentes']} incidentes registrados en el sector",
        "densidad": f"{n(base['poblacion'])} habitantes en {n(base['area_km2'], 2)} km²",
        "infraestructura": ("infraestructura crítica: " + ", ".join(base["infraestructura_critica"])
                            if base["infraestructura_critica"] else "sin infraestructura crítica registrada"),
    }
    return descripciones[clave]


def _describir_lluvia(p: dict) -> str:
    origen = p.get("origen_lluvia", "simulada")
    if origen == "simulada":
        return f"lluvia {p['tipo_lluvia']} de {n(p['intensidad_mm_h'])} mm/h durante {ng(p['duracion_h'])} h"
    fuente = "pronosticada para las próximas horas" if origen == "pronostico" else "real de un día pasado"
    return (f"lluvia {fuente} según Open-Meteo, {ng(p['duracion_h'])} h con un máximo de "
            f"{n(p['intensidad_mm_h'], 1)} mm/h")


# ---------------------------------------------------------------- respuestas
def _resp_resumen(r: dict, s: dict, base: dict, h: dict) -> str:
    p, res = r["parametros"], r["resumen"]
    cauce = ("el cauce SE DESBORDA" if res["desborde"] else "el cauce no llega a desbordarse")
    return (
        f"Escenario {r['escenario_nombre']} con {_describir_lluvia(p)}, "
        f"drenaje al {n(p['factor_drenaje'] * 100)} % y suelo {p['humedad_suelo']}.\n"
        f"• Índice máximo: {n(res['indice_max'])}/100 en {res['sector_mas_critico']} "
        f"(nivel {ETIQUETAS_NIVEL[res['nivel_max']]}).\n"
        f"• Sectores en alerta: {res['sectores_en_alerta']} de {res['total_sectores']}, con "
        f"{n(res['poblacion_expuesta'])} habitantes expuestos.\n" +
        f"• Lluvia acumulada: {n(res['lluvia_acumulada_mm'])} mm y {cauce} "
        f"(máximo {n(res['nivel_cauce_max_m'], 2)} m frente a {n(res['nivel_desborde_m'], 2)} m)."
    )


def _resp_por_que(r: dict, s: dict, base: dict, h: dict) -> str:
    tipo = servicio_alertas.tipo_alerta(s["indice"])
    if tipo:
        motivo = f"por eso se generó una alerta {'crítica' if tipo == 'critica' else 'preventiva'}"
    else:
        motivo = "por debajo de 50, así que no se generó alerta para este sector"
    fa, fc = s["factores_amenaza"][0], s["factores_condicion"][0]
    lineas = [
        f"{s['nombre']} obtiene un índice de {n(s['indice'])}/100, nivel {_nivel(s)}, {motivo}.",
        f"El índice combina la amenaza del agua (A = {n(s['amenaza'], 2)}) con la condición del "
        f"sector (C = {n(s['condicion'], 2)}, promedio de vulnerabilidad y exposición).",
        f"• Lámina máxima estimada de {n(s['profundidad_max_cm'])} cm cerca de las "
        f"{_tiempo(s['minuto_pico'])}, con una subida de hasta {n(s['velocidad_max_cm_h'])} cm por hora.",
    ]
    if s["sobrecarga"] > 1:
        lineas.append(f"• La escorrentía pico supera {n(s['sobrecarga'], 1)} veces la capacidad de drenaje.")
    else:
        lineas.append("• El drenaje alcanza a evacuar la escorrentía local del sector.")
    lineas.append(f"• En la amenaza pesa más: {fa['nombre'].lower()} ({n(fa['aporte_pct'])} %), "
                  f"es decir, {_describir_factor(fa['clave'], s, base, r)}.")
    lineas.append(f"• En la condición del sector pesa más: {fc['nombre'].lower()} "
                  f"({n(fc['aporte_pct'])} %), es decir, {_describir_factor(fc['clave'], s, base, r)}.")
    return "\n".join(lineas)


def _resp_factores(r: dict, s: dict, base: dict, h: dict) -> str:
    lineas = [f"Factores que explican el índice de {s['nombre']} ({n(s['indice'])}/100):",
              "Amenaza del agua:"]
    for f in s["factores_amenaza"]:
        if f["aporte_pct"] > 0:
            lineas.append(f"• {f['nombre']} aporta {n(f['aporte_pct'])} %: "
                          f"{_describir_factor(f['clave'], s, base, r)}.")
    lineas.append("Condición del sector:")
    for f in s["factores_condicion"][:3]:
        lineas.append(f"• {f['nombre']} aporta {n(f['aporte_pct'])} %: "
                      f"{_describir_factor(f['clave'], s, base, r)}.")
    lineas.append("Los porcentajes muestran el peso relativo de cada factor dentro de su grupo.")
    return "\n".join(lineas)


def _resp_medidas(r: dict, s: dict, base: dict, h: dict) -> str:
    claves = [s["factores_amenaza"][0]["clave"], s["factores_condicion"][0]["clave"]]
    medidas = servicio_alertas.medidas_para(s["nivel"], claves, 5)
    lineas = [f"Medidas preventivas sugeridas para {s['nombre']} (nivel {_nivel(s)}), elegidas "
              f"según sus factores dominantes:"]
    lineas += [f"• {m}" for m in medidas]
    lineas.append(servicio_alertas.base_medidas()["aviso"])
    return "\n".join(lineas)


def _resp_prioridad(r: dict, s: dict, base: dict, h: dict) -> str:
    lineas = ["Orden de atención sugerido según el índice y la población de cada sector:"]
    for x in r["sectores"][:4]:
        lineas.append(f"{x['prioridad']}. {x['nombre']}: índice {n(x['indice'])} ({_nivel(x)}), "
                      f"{n(x['poblacion'])} habitantes, lámina de {n(x['profundidad_max_cm'])} cm.")
    en_alerta = r["resumen"]["sectores_en_alerta"]
    lineas.append(f"Hay {en_alerta} sectores con índice de 50 o más." if en_alerta
                  else "Ningún sector alcanza el nivel Alto con estos parámetros.")
    return "\n".join(lineas)


# Zona segura: sector que queda en nivel Bajo y con menos de 10 cm de agua en la simulación
LAMINA_SEGURA_CM = 10
METROS_POR_MINUTO = 75   # paso normal de una persona


def zonas_seguras(resultado: dict) -> list[dict]:
    """Sectores seguros de la simulación, del que tiene menos agua al que tiene más."""
    seguros = [x for x in resultado["sectores"]
               if x["nivel"] == "bajo" and x["profundidad_max_cm"] < LAMINA_SEGURA_CM]
    return sorted(seguros, key=lambda x: (x["profundidad_max_cm"], x["indice"]))


def zona_segura_cercana(sector: dict, seguros: list[dict]) -> tuple[dict, float] | None:
    """La zona segura más cercana a un sector y la distancia en metros entre sus centros."""
    otros = [x for x in seguros if x["sector_id"] != sector["sector_id"]]
    if not otros:
        return None
    distancia = lambda x: geo.distancia_m(*sector["centroide"], *x["centroide"])
    mejor = min(otros, key=distancia)
    return mejor, distancia(mejor)


def _resp_zona_segura(r: dict, s: dict, base: dict, h: dict) -> str:
    seguros = zonas_seguras(r)
    if not seguros:
        menos = min(r["sectores"], key=lambda x: (x["profundidad_max_cm"], x["indice"]))
        return (
            "Con esta lluvia ningún sector queda como zona segura: todos superan los 10 cm de agua o el nivel Bajo.\n"
            f"• El que menos agua recibe es {menos['nombre']}: {n(menos['profundidad_max_cm'])} cm e índice "
            f"{n(menos['indice'])} ({_nivel(menos)}).\n"
            "• Si el agua ya entró, suba a la planta alta o a un lugar elevado y no cruce calles con corriente.\n"
            "Ante una emergencia real llame al ECU 911."
        )
    lineas = [f"Zonas seguras en esta simulación ({len(seguros)} de {len(r['sectores'])} sectores, "
              f"nivel Bajo y menos de {LAMINA_SEGURA_CM} cm de agua):"]
    for x in seguros[:4]:
        lineas.append(f"• {x['nombre']}: {n(x['profundidad_max_cm'])} cm de agua, índice {n(x['indice'])}/100.")
    if s["sector_id"] in {x["sector_id"] for x in seguros}:
        lineas.append(f"{s['nombre']} ya es una zona segura: lo mejor es quedarse ahí, en un lugar alto.")
    else:
        mejor, metros = zona_segura_cercana(s, seguros)
        minutos = max(1, round(metros / METROS_POR_MINUTO))
        lineas.append(f"Desde {s['nombre']} (nivel {_nivel(s)}, {n(s['profundidad_max_cm'])} cm) la más cercana es "
                      f"{mejor['nombre']}, a unos {n(round(metros, -1))} m, cerca de {minutos} min a pie.")
        lineas.append("En el mapa, toque su sector y use «Ruta a lugar seguro» para ver por dónde salir.")
    lineas.append("Son sectores de la simulación, no albergues oficiales. Siga las indicaciones de la SGR y del ECU 911.")
    return "\n".join(lineas)


def _resp_drenaje(r: dict, s: dict, base: dict, h: dict, pregunta: str) -> str:
    p = r["parametros"]
    empeora = any(c in normalizar(pregunta) for c in ("obstru", "tapad", "reduc", "empeor", "baja"))
    actual = p["factor_drenaje"]
    if empeora:
        nuevo, verbo = round(max(0.1, actual * 0.7), 2), "se obstruye"
    elif actual < 1.0:
        nuevo, verbo = 1.0, "se limpia"
    else:
        nuevo, verbo = round(min(2.0, actual * 1.3), 2), "se amplía"
    alterno = h["simular"]({**p, "escenario_id": r["escenario_id"], "factor_drenaje": nuevo})
    s2 = next(x for x in alterno["sectores"] if x["sector_id"] == s["sector_id"])
    return (
        f"Prueba hipotética: si el drenaje {verbo} y pasa del {n(actual * 100)} % al "
        f"{n(nuevo * 100)} % de su capacidad de diseño, con la misma lluvia:\n"
        f"• {s['nombre']}: el índice pasa de {n(s['indice'])} ({_nivel(s)}) a {n(s2['indice'])} "
        f"({_nivel(s2)}) y la lámina de {n(s['profundidad_max_cm'])} cm a {n(s2['profundidad_max_cm'])} cm.\n"
        f"• Sectores en alerta en todo el escenario: de {r['resumen']['sectores_en_alerta']} a "
        f"{alterno['resumen']['sectores_en_alerta']}.\n"
        f"El drenaje no controla el desborde del cauce, por eso los sectores ribereños pueden "
        f"mantener un índice alto aunque el drenaje mejore."
    )


def _resp_umbral(r: dict, s: dict, base: dict, h: dict) -> str:
    p = r["parametros"]
    filas = h["umbrales"]({**p, "escenario_id": r["escenario_id"]})
    fila = next(f for f in filas if f["sector_id"] == s["sector_id"])

    def texto(valor):
        return f"desde {valor} mm/h" if valor is not None else "no se alcanza ni con 150 mm/h"

    return (
        f"Umbrales de quiebre de {s['nombre']} manteniendo {ng(p['duracion_h'])} h de lluvia, drenaje al "
        f"{n(p['factor_drenaje'] * 100)} % y suelo {p['humedad_suelo']}:\n"
        f"• Nivel Alto (alerta preventiva): {texto(fila['umbral_alto_mm_h'])}.\n"
        f"• Nivel Crítico (alerta crítica): {texto(fila['umbral_critico_mm_h'])}.\n"
        f"La simulación actual usa {n(p['intensidad_mm_h'])} mm/h."
    )


def _resp_fuera_de_alcance(r: dict, s: dict, base: dict, h: dict) -> str:
    return (
        "El asistente no pronostica el clima ni conoce el estado actual de ningún río. Para ver la "
        "lluvia esperada abra «Clima y pronóstico»: muestra el pronóstico de Open-Meteo para la zona y "
        "permite proyectarlo sobre el escenario. Para pronósticos oficiales consulte al INAMHI y, "
        "ante una emergencia, llame al ECU 911.\n"
        "Sí puedo explicar los resultados de la simulación cargada, sus factores y sus medidas."
    )


RESPUESTAS = {
    "resumen": _resp_resumen, "por_que": _resp_por_que, "factores": _resp_factores,
    "medidas": _resp_medidas, "prioridad": _resp_prioridad, "umbral": _resp_umbral,
    "zona_segura": _resp_zona_segura,
    "fuera_de_alcance": _resp_fuera_de_alcance,
}


def responder(pregunta: str, resultado: dict, herramientas: dict[str, Herramienta],
              sector_id: str | None = None) -> dict:
    escenario = escenarios.obtener(resultado["escenario_id"])
    intencion = detectar_intencion(pregunta)
    sector = detectar_sector(pregunta, resultado["sectores"])
    if sector is None and sector_id:
        sector = next((x for x in resultado["sectores"] if x["sector_id"] == sector_id), None)
    if sector is None:
        sector = resultado["sectores"][0]  # el de mayor prioridad
    base = next(x for x in escenario["sectores"] if x["id"] == sector["sector_id"])

    if intencion == "drenaje":
        borrador = _resp_drenaje(resultado, sector, base, herramientas, pregunta)
    else:
        borrador = RESPUESTAS[intencion](resultado, sector, base, herramientas)

    origen = (f"Simulación #{resultado['id']} guardada en el historial" if resultado.get("id")
              else "Simulación en vivo (no guardada)")
    fuentes = [
        origen,
        f"Escenario {resultado['escenario_nombre']} (datos demostrativos)",
        f"Sector {sector['nombre']}: índice {n(sector['indice'])}, lámina {n(sector['profundidad_max_cm'])} cm",
        "Base de medidas preventivas de TAMYA (medidas.json)",
    ]

    respuesta = borrador
    modo = config.IA_MODO

    sugerencias = [q for q in SUGERENCIAS_BASE if normalizar(q) != normalizar(pregunta)][:4]
    return {
        "respuesta": respuesta,
        "intencion": intencion,
        "modo": modo,
        "sector_id": sector["sector_id"],
        "fuentes": fuentes,
        "sugerencias": sugerencias,
    }
