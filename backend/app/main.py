"""Punto de entrada de la API de TAMYA.

Responsable: Backend y Simulación (la Coordinación revisa cada cambio).
Ejecutar desde la carpeta backend:
    uvicorn app.main:app --reload
"""
from contextlib import asynccontextmanager
from importlib import import_module
from importlib.util import find_spec

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import config
from .database import inicializar_bd
from .routers import alertas, asistente, escenarios, incidentes, simulaciones, sistema


@asynccontextmanager
async def ciclo_de_vida(_app: FastAPI):
    inicializar_bd()  # crea las tablas al arrancar
    yield


app = FastAPI(
    title="TAMYA API",
    version=config.APP_VERSION,
    description=(f"{config.APP_NOMBRE_COMPLETO}. Simulación de inundaciones, índice de riesgo, "
                 f"alertas y asistente explicativo. {config.AVISO_DEMO}"),
    lifespan=ciclo_de_vida,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGENES,  # necesario solo si el frontend se abre con Live Server
    allow_methods=["*"],
    allow_headers=["*"],
)

for modulo in (sistema, escenarios, simulaciones, alertas, incidentes, asistente):
    app.include_router(modulo.router)

# Módulos adicionales de GIS (ciudades y clima): se incluyen si ya están en el repositorio
for nombre in ("ciudades", "clima"):
    ruta = f"{__package__}.routers.{nombre}"
    if find_spec(ruta):
        app.include_router(import_module(ruta).router)

# El frontend se sirve desde la misma dirección: http://127.0.0.1:8000
if config.FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=config.FRONTEND_DIR, html=True), name="frontend")
