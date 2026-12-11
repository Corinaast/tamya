"""Índice de Riesgo por Inundación (IRI) de TAMYA, explicable factor por factor.

Responsable: Backend y Simulación.

    IRI = 100 * A^0.75 * (0.45 + 0.55 * C)

A = amenaza (0 a 1): qué tan fuerte golpea el agua al sector.
C = condición del sector (0 a 1): promedio de vulnerabilidad y exposición.
Los pesos son didácticos y deben justificarse en la defensa del proyecto.
"""

NIVELES = [(75, "critico"), (50, "alto"), (25, "moderado"), (0, "bajo")]
ETIQUETAS_NIVEL = {"bajo": "Bajo", "moderado": "Moderado", "alto": "Alto", "critico": "Crítico"}
ORDEN_NIVEL = {"bajo": 0, "moderado": 1, "alto": 2, "critico": 3}

PESOS_AMENAZA = {"profundidad": 0.55, "sobrecarga": 0.20, "cauce": 0.25}
PESOS_VULNERABILIDAD = {"poblacion_vulnerable": 0.35, "suelo": 0.35, "socavones": 0.30}
PESOS_EXPOSICION = {"densidad": 0.60, "infraestructura": 0.40}

NOMBRES_FACTOR = {
    "profundidad": "Profundidad de agua estimada",
    "sobrecarga": "Sobrecarga del drenaje",
    "cauce": "Presión del cauce cercano",
    "poblacion_vulnerable": "Población vulnerable",
    "suelo": "Susceptibilidad del suelo",
    "socavones": "Antecedentes de socavones e incidentes",
    "densidad": "Densidad de población",
    "infraestructura": "Infraestructura crítica expuesta",
}

PROFUNDIDAD_REFERENCIA_CM = 35  # con esta lámina la componente de profundidad llega a 1


def _limitar(valor: float, minimo: float = 0.0, maximo: float = 1.0) -> float:
    return max(minimo, min(maximo, valor))


def clasificar(indice: float) -> str:
    for umbral, nivel in NIVELES:
        if indice >= umbral:
            return nivel
    return "bajo"


def _desglose(pesos: dict, valores: dict) -> list[dict]:
    """Calcula cuánto aporta cada factor dentro de su grupo, en porcentaje."""
    aportes = {clave: pesos[clave] * valores[clave] for clave in pesos}
    total = sum(aportes.values())
    filas = [
        {
            "clave": clave,
            "nombre": NOMBRES_FACTOR[clave],
            "valor": round(valores[clave], 3),
            "peso": pesos[clave],
            "aporte_pct": round(100 * aportes[clave] / total, 1) if total > 0 else 0.0,
        }
        for clave in pesos
    ]
    return sorted(filas, key=lambda f: f["aporte_pct"], reverse=True)


def evaluar_sector(
    sector: dict,
    profundidad_max_cm: float,
    sobrecarga: float,
    presion_cauce: float,
    incidentes: int,
    densidad_max: float,
) -> dict:
    """Devuelve el índice, el nivel y el desglose de factores de un sector."""
    # 1. Amenaza
    a = {
        "profundidad": _limitar((profundidad_max_cm / PROFUNDIDAD_REFERENCIA_CM) ** 0.85),
        "sobrecarga": _limitar((sobrecarga - 1.0) / 1.5),
        "cauce": _limitar(presion_cauce),
    }
    amenaza = sum(PESOS_AMENAZA[k] * a[k] for k in PESOS_AMENAZA)

    # 2. Vulnerabilidad
    v = {
        "poblacion_vulnerable": _limitar(sector["poblacion_vulnerable_pct"] / 50),
        "suelo": _limitar(sector["susceptibilidad_suelo"]),
        "socavones": _limitar(incidentes / 3),
    }
    vulnerabilidad = sum(PESOS_VULNERABILIDAD[k] * v[k] for k in PESOS_VULNERABILIDAD)

    # 3. Exposición
    densidad = sector["poblacion"] / max(sector["area_km2"], 0.01)
    e = {
        "densidad": _limitar(densidad / densidad_max) if densidad_max > 0 else 0.0,
        "infraestructura": _limitar(len(sector["infraestructura_critica"]) / 3),
    }
    exposicion = sum(PESOS_EXPOSICION[k] * e[k] for k in PESOS_EXPOSICION)

    condicion = 0.5 * vulnerabilidad + 0.5 * exposicion
    indice = round(100 * (amenaza ** 0.75) * (0.45 + 0.55 * condicion), 1)

    pesos_condicion = {
        **{k: 0.5 * p for k, p in PESOS_VULNERABILIDAD.items()},
        **{k: 0.5 * p for k, p in PESOS_EXPOSICION.items()},
    }
    return {
        "indice": indice,
        "nivel": clasificar(indice),
        "amenaza": round(amenaza, 3),
        "vulnerabilidad": round(vulnerabilidad, 3),
        "exposicion": round(exposicion, 3),
        "condicion": round(condicion, 3),
        "factores_amenaza": _desglose(PESOS_AMENAZA, a),
        "factores_condicion": _desglose(pesos_condicion, {**v, **e}),
    }
