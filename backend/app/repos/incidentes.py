"""Persistencia de incidentes (socavones, hundimientos y similares).

Responsable: Coordinación y GIS.
"""
import sqlite3

from ..database import obtener_conexion
from ..services import escenarios


def sembrar_demostrativos(con: sqlite3.Connection) -> None:
    """Inserta los incidentes de ejemplo solo si la tabla está vacía."""
    if con.execute("SELECT COUNT(*) FROM incidentes").fetchone()[0] > 0:
        return
    filas = []
    for resumen in escenarios.listar():
        escenario = escenarios.obtener(resumen["id"])
        for inc in escenario["incidentes_demo"]:
            sector = escenarios.sector_en_punto(escenario, inc["lat"], inc["lng"])
            filas.append((escenario["id"], sector["id"] if sector else None, inc["tipo"],
                          inc["severidad"], inc["descripcion"], inc["lat"], inc["lng"],
                          "Datos demostrativos", 1))
    con.executemany(
        """INSERT INTO incidentes (escenario_id, sector_id, tipo, severidad, descripcion,
               lat, lng, reportado_por, es_demo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        filas,
    )


def _a_dict(fila: sqlite3.Row) -> dict:
    datos = dict(fila)
    datos["es_demo"] = bool(datos["es_demo"])
    foto = datos.pop("foto", None)
    datos["foto_url"] = f"/api/incidentes/{datos['id']}/foto" if foto else None
    return datos


def listar(escenario_id: str | None = None) -> list[dict]:
    consulta, argumentos = "SELECT * FROM incidentes", []
    if escenario_id:
        consulta += " WHERE escenario_id = ?"
        argumentos.append(escenario_id)
    consulta += " ORDER BY id DESC"
    with obtener_conexion() as con:
        return [_a_dict(f) for f in con.execute(consulta, argumentos).fetchall()]


def crear(datos: dict, sector_id: str | None, foto: str | None = None) -> dict:
    """`foto` es el nombre del archivo ya guardado, no la imagen."""
    with obtener_conexion() as con:
        cursor = con.execute(
            """INSERT INTO incidentes (escenario_id, sector_id, tipo, severidad, descripcion,
                   lat, lng, reportado_por, foto)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (datos["escenario_id"], sector_id, datos["tipo"], datos["severidad"],
             datos["descripcion"], datos["lat"], datos["lng"], datos["reportado_por"], foto),
        )
        fila = con.execute("SELECT * FROM incidentes WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return _a_dict(fila)


def archivo_foto(incidente_id: int) -> str | None:
    """Nombre del archivo de la fotografía, o None si el incidente no existe o no tiene."""
    with obtener_conexion() as con:
        fila = con.execute("SELECT foto FROM incidentes WHERE id = ?", (incidente_id,)).fetchone()
    return fila["foto"] if fila else None


def fotos(escenario_id: str) -> dict[int, str]:
    """Archivo de fotografía de cada incidente del escenario que tiene una."""
    with obtener_conexion() as con:
        filas = con.execute(
            "SELECT id, foto FROM incidentes WHERE escenario_id = ? AND foto IS NOT NULL", (escenario_id,)
        ).fetchall()
    return {f["id"]: f["foto"] for f in filas}


def eliminar(incidente_id: int) -> bool:
    with obtener_conexion() as con:
        return con.execute("DELETE FROM incidentes WHERE id = ?", (incidente_id,)).rowcount > 0


def contar_por_sector(escenario_id: str) -> dict[str, int]:
    """Cantidad de incidentes por sector. La usa el motor de riesgo como antecedente."""
    with obtener_conexion() as con:
        filas = con.execute(
            """SELECT sector_id, COUNT(*) AS total FROM incidentes
               WHERE escenario_id = ? AND sector_id IS NOT NULL GROUP BY sector_id""",
            (escenario_id,),
        ).fetchall()
    return {f["sector_id"]: f["total"] for f in filas}


def contar() -> int:
    with obtener_conexion() as con:
        return con.execute("SELECT COUNT(*) FROM incidentes").fetchone()[0]
