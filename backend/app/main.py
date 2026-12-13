"""Punto de entrada de la API de TAMYA.

Responsable: Backend y Simulación (la Coordinación revisa cada cambio).
Ejecutar desde la carpeta backend:
    uvicorn app.main:app --reload
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import config
from .database import inicializar_bd
from .routers import (agua, alertas, asistente, ciudades, clima, escenarios, incidentes, reportes, simulaciones, sistema,
                      suscripciones, voz, whatsapp)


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


@app.middleware("http")
async def revalidar_frontend(request, call_next):
    """Pide al navegador que revise si el frontend cambió; así nadie queda con un archivo viejo."""
    respuesta = await call_next(request)
    if not request.url.path.startswith("/api"):
        respuesta.headers["Cache-Control"] = "no-cache"
    return respuesta


for modulo in (sistema, escenarios, ciudades, simulaciones, alertas, incidentes, reportes, agua, asistente, clima, suscripciones, voz, whatsapp):
    app.include_router(modulo.router)

# El frontend se sirve desde la misma dirección: http://127.0.0.1:8000
if config.FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=config.FRONTEND_DIR, html=True), name="frontend")
