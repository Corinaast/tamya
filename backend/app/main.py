"""Punto de entrada de la API de TAMYA.

Responsable: Backend y Simulación.
Fase 0: versión mínima con el endpoint de salud. Los routers se agregan en la fase 3.
Ejecutar desde la carpeta backend:
    uvicorn app.main:app --reload
"""
from fastapi import FastAPI

app = FastAPI(
    title="TAMYA API",
    version="0.1.0",
    description="Territorio, Agua, Monitoreo y Alerta. Prototipo académico con datos demostrativos.",
)


@app.get("/api/salud", summary="Comprueba que la API responde")
def salud():
    return {"estado": "ok", "version": "0.1.0"}
