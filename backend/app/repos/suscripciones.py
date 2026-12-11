"""Persistencia de las suscripciones a alertas por WhatsApp.

Responsable: Alertas, IA y Pruebas.
"""
import sqlite3

from ..database import obtener_conexion
from ..schemas.suscripcion import enmascarar
from ..services import ciudades


class SuscripcionDuplicada(ValueError):
    pass


def _publica(fila: sqlite3.Row) -> dict:
    """Lo que se puede mostrar en pantalla: sin el número completo."""
    ciudad = ciudades.obtener(fila["ciudad_id"]) or {"nombre": fila["ciudad_id"], "provincia": ""}
    return {
        "id": fila["id"],
        "nombre": fila["nombre"],
        "telefono_mascara": enmascarar(fila["telefono"]),
        "ciudad_id": fila["ciudad_id"],
        "ciudad_nombre": ciudad["nombre"],
        "provincia": ciudad["provincia"],
        "creada_en": fila["creada_en"],
    }


def crear(datos: dict) -> dict:
    with obtener_conexion() as con:
        try:
            cursor = con.execute(
                """INSERT INTO suscripciones (nombre, telefono, ciudad_id, consentimiento)
                   VALUES (?, ?, ?, 1)""",
                (datos["nombre"], datos["telefono"], datos["ciudad_id"]),
            )
        except sqlite3.IntegrityError as error:
            raise SuscripcionDuplicada("Ese celular ya está registrado en esa ciudad") from error
        fila = con.execute("SELECT * FROM suscripciones WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return _publica(fila)


def listar(ciudad_id: str | None = None) -> list[dict]:
    consulta, argumentos = "SELECT * FROM suscripciones", []
    if ciudad_id:
        consulta += " WHERE ciudad_id = ?"
        argumentos.append(ciudad_id)
    consulta += " ORDER BY id DESC"
    with obtener_conexion() as con:
        return [_publica(f) for f in con.execute(consulta, argumentos).fetchall()]


def por_ciudad() -> dict[str, int]:
    """Cuántas personas hay registradas en cada ciudad."""
    with obtener_conexion() as con:
        filas = con.execute("SELECT ciudad_id, COUNT(*) AS total FROM suscripciones GROUP BY ciudad_id").fetchall()
    return {f["ciudad_id"]: f["total"] for f in filas}


def de_ciudad(ciudad_id: str) -> list[dict]:
    """Suscriptores de una ciudad, con el número completo (solo para armar enlaces)."""
    with obtener_conexion() as con:
        filas = con.execute("SELECT * FROM suscripciones WHERE ciudad_id = ? ORDER BY id", (ciudad_id,)).fetchall()
    return [dict(f) for f in filas]


def eliminar(suscripcion_id: int) -> bool:
    with obtener_conexion() as con:
        return con.execute("DELETE FROM suscripciones WHERE id = ?", (suscripcion_id,)).rowcount > 0
