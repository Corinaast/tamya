"""Configuración central de TAMYA.

Responsable: Backend y Simulación.
Lee las variables del archivo .env que está en la raíz del proyecto.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent  # tamya/backend
RAIZ_PROYECTO = BACKEND_DIR.parent                     # tamya/
load_dotenv(RAIZ_PROYECTO / ".env")

APP_NOMBRE = "TAMYA"
APP_NOMBRE_COMPLETO = "Sistema de Territorio, Agua, Monitoreo y Alerta"
APP_VERSION = "0.1.0"
AVISO_DEMO = (
    "Prototipo académico con datos demostrativos. TAMYA no es un servicio oficial "
    "de predicción meteorológica ni de gestión de emergencias. Ante una emergencia "
    "real comuníquese con el ECU 911."
)

DB_PATH = Path(os.getenv("TAMYA_DB_PATH", str(BACKEND_DIR / "tamya.db")))
DATA_DIR = Path(__file__).resolve().parent / "data"
FRONTEND_DIR = RAIZ_PROYECTO / "frontend"

# Asistente: motor de reglas local, funciona sin internet ni claves.
IA_MODO = "local"

CORS_ORIGENES = [
    origen.strip()
    for origen in os.getenv(
        "TAMYA_CORS", "http://127.0.0.1:5500,http://localhost:5500"
    ).split(",")
    if origen.strip()
]
