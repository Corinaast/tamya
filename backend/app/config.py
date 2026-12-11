"""Configuración central de TAMYA.
Responsable: Backend y Simulación.
"""
import os
from pathlib import Path

NOMBRE = "TAMYA"
VERSION = "0.1.0"
DESCRIPCION = "Territorio, Agua, Monitoreo y Alerta. Prototipo académico con datos demostrativos."
AVISO = (
    "Prototipo académico con datos demostrativos. No es un servicio oficial de "
    "predicción ni de emergencias. Ante una emergencia real llame al ECU 911."
)

# Rutas
CARPETA_APP = Path(__file__).resolve().parent
CARPETA_BACKEND = CARPETA_APP.parent
CARPETA_DATOS = CARPETA_APP / "data"
RUTA_BD = Path(os.getenv("TAMYA_DB", str(CARPETA_BACKEND / "tamya.db")))

# Tiempo de la simulación
PASO_MIN = 10        # un cálculo cada 10 minutos
RECESION_H = 3       # horas extra después de la lluvia

# Rangos que valida Pydantic
INTENSIDAD_MIN = 1
INTENSIDAD_MAX = 150
DURACION_MIN = 0.5
DURACION_MAX = 12
DRENAJE_MIN = 0.2
DRENAJE_MAX = 1.5

# Umbrales de alerta
UMBRAL_PREVENTIVA = 50
UMBRAL_CRITICA = 75

# Lluvias predefinidas (didácticas, no son la clasificación oficial)
PRESETS = [
    {"tipo_lluvia": "moderada", "intensidad_mm_h": 12, "duracion_h": 2},
    {"tipo_lluvia": "intensa", "intensidad_mm_h": 30, "duracion_h": 3},
    {"tipo_lluvia": "extrema", "intensidad_mm_h": 60, "duracion_h": 4},
]


def leer_origenes_cors():
    """Lee TAMYA_CORS del entorno, separado por comas."""
    texto = os.getenv(
        "TAMYA_CORS",
        "http://127.0.0.1:8000,http://localhost:8000,http://127.0.0.1:5500,http://localhost:5500",
    )
    origenes = []
    for origen in texto.split(","):
        origen = origen.strip()
        if origen != "":
            origenes.append(origen)
    return origenes


ORIGENES_CORS = leer_origenes_cors()