"""Fotografías de los incidentes: validación y archivos en disco.

Responsable: Coordinación y GIS.
El panel envía la imagen como data URL ya reducida. Aquí se comprueba que sea de verdad
una imagen JPEG, PNG o WebP, se limita el tamaño y se guarda con un nombre al azar junto
a la base de datos, en una carpeta que no se sube al repositorio.
"""
import base64
import binascii
import re
import uuid
from pathlib import Path

from .. import config

TAMANO_MAXIMO = 2 * 1024 * 1024  # 2 MB ya decodificados
_PREFIJO = re.compile(r"^data:image/(jpeg|png|webp);base64,", re.IGNORECASE)
_FIRMAS = {
    "jpg": lambda b: b[:3] == b"\xff\xd8\xff",
    "png": lambda b: b[:8] == b"\x89PNG\r\n\x1a\n",
    "webp": lambda b: b[:4] == b"RIFF" and b[8:12] == b"WEBP",
}
_MIME = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
_NOMBRE = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")


class FotoNoValida(ValueError):
    pass


def carpeta() -> Path:
    return config.DB_PATH.parent / "fotos_incidentes"


def guardar(data_url: str) -> str:
    """Valida la imagen, la guarda y devuelve el nombre del archivo."""
    coincidencia = _PREFIJO.match(data_url)
    if not coincidencia:
        raise FotoNoValida("La fotografía debe ser una imagen JPEG, PNG o WebP")
    extension = {"jpeg": "jpg"}.get(coincidencia.group(1).lower(), coincidencia.group(1).lower())
    try:
        contenido = base64.b64decode(data_url[coincidencia.end():], validate=True)
    except (binascii.Error, ValueError):
        raise FotoNoValida("La fotografía está dañada")
    if len(contenido) > TAMANO_MAXIMO:
        raise FotoNoValida("La fotografía pesa más de 2 MB")
    if not _FIRMAS[extension](contenido):
        raise FotoNoValida("El archivo no es una imagen válida")
    nombre = f"{uuid.uuid4().hex}.{extension}"
    carpeta().mkdir(parents=True, exist_ok=True)
    (carpeta() / nombre).write_bytes(contenido)
    return nombre


def ruta(nombre: str) -> Path | None:
    """Ruta del archivo si el nombre es de los que genera `guardar` y el archivo existe."""
    if not _NOMBRE.match(nombre or ""):
        return None
    archivo = carpeta() / nombre
    return archivo if archivo.is_file() else None


def tipo_mime(nombre: str) -> str:
    return _MIME.get(nombre.rsplit(".", 1)[-1], "application/octet-stream")


def borrar(nombre: str) -> None:
    archivo = ruta(nombre)
    if archivo:
        archivo.unlink(missing_ok=True)
