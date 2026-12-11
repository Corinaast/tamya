"""Contratos de datos de las suscripciones a alertas por WhatsApp.

Responsable: Alertas, IA y Pruebas.
Solo se aceptan celulares de Ecuador y siempre con consentimiento explícito.
Cada persona se registra en su ciudad y recibe los avisos de todos los sectores de esa ciudad,
porque quien vive allí necesita saber dónde se inunda aunque no sea su barrio.
"""
import re

from pydantic import BaseModel, Field, field_validator

PATRON_CELULAR_EC = re.compile(r"^5939\d{8}$")


def normalizar_celular(texto: str) -> str:
    """Convierte 099 123 4567, 991234567 o +593 99 123 4567 en 593991234567."""
    digitos = re.sub(r"\D", "", texto or "")
    if digitos.startswith("09") and len(digitos) == 10:
        digitos = "593" + digitos[1:]
    elif digitos.startswith("9") and len(digitos) == 9:
        digitos = "593" + digitos
    if not PATRON_CELULAR_EC.match(digitos):
        raise ValueError("Ingrese un celular de Ecuador, por ejemplo 0991234567")
    return digitos


def enmascarar(celular: str) -> str:
    """593991234567 -> +593 99 *** 4567, para no mostrar el número completo."""
    return f"+593 {celular[3:5]} *** {celular[-4:]}"


class SuscripcionCrear(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=60)
    telefono: str = Field(..., min_length=9, max_length=20, examples=["0991234567"])
    ciudad_id: str = Field(..., examples=["chone-manabi"])
    consentimiento: bool = Field(..., description="La persona aceptó recibir avisos de prueba por WhatsApp")

    @field_validator("nombre")
    @classmethod
    def limpiar_nombre(cls, valor: str) -> str:
        valor = " ".join(valor.split())
        if len(valor) < 2:
            raise ValueError("Escriba un nombre")
        return valor

    @field_validator("telefono")
    @classmethod
    def validar_telefono(cls, valor: str) -> str:
        return normalizar_celular(valor)

    @field_validator("consentimiento")
    @classmethod
    def exigir_consentimiento(cls, valor: bool) -> bool:
        if not valor:
            raise ValueError("Se necesita el consentimiento de la persona para registrarla")
        return valor


class Suscripcion(BaseModel):
    id: int
    nombre: str
    telefono_mascara: str
    ciudad_id: str
    ciudad_nombre: str
    provincia: str
    creada_en: str


class SolicitudEnlaces(BaseModel):
    ciudad_id: str
    mensaje: str = Field(..., min_length=1, max_length=3000,
                         description="Aviso de la ciudad con todos sus sectores en alerta")


class EnvioCrear(BaseModel):
    suscripcion_id: int
    mensaje: str = Field(..., min_length=1, max_length=3000)
    sectores: int = Field(0, ge=0, le=50, description="Sectores en alerta que incluye el aviso")


class Envio(BaseModel):
    id: int
    suscripcion_id: int | None
    nombre: str
    telefono_mascara: str
    ciudad_id: str
    ciudad_nombre: str
    sectores: int
    mensaje: str
    enviado_en: str
