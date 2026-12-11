"""Persistencia del historial de simulaciones.

Responsable: Backend y Simulación.
"""
import json

from ..database import obtener_conexion

COLUMNAS_RESUMEN = """id, escenario_id, etiqueta, tipo_lluvia, intensidad_mm_h, duracion_h,
    factor_drenaje, humedad_suelo, patron, indice_max, indice_promedio, nivel_max,
    sectores_en_alerta, poblacion_expuesta, creada_en"""


def guardar(resultado: dict, etiqueta: str | None) -> int:
    p, r = resultado["parametros"], resultado["resumen"]
    with obtener_conexion() as con:
        cursor = con.execute(
            """INSERT INTO simulaciones (escenario_id, etiqueta, tipo_lluvia, intensidad_mm_h,
                   duracion_h, factor_drenaje, humedad_suelo, patron, indice_max, indice_promedio,
                   nivel_max, sectores_en_alerta, poblacion_expuesta, resultado_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (resultado["escenario_id"], etiqueta, p["tipo_lluvia"], p["intensidad_mm_h"],
             p["duracion_h"], p["factor_drenaje"], p["humedad_suelo"], p["patron"],
             r["indice_max"], r["indice_promedio"], r["nivel_max"], r["sectores_en_alerta"],
             r["poblacion_expuesta"], "{}"),
        )
        simulacion_id = cursor.lastrowid
        resultado["id"] = simulacion_id
        resultado["etiqueta"] = etiqueta
        con.execute("UPDATE simulaciones SET resultado_json = ? WHERE id = ?",
                    (json.dumps(resultado, ensure_ascii=False), simulacion_id))
        con.executemany(
            """INSERT INTO resultados_sector (simulacion_id, sector_id, sector_nombre, indice,
                   nivel, profundidad_max_cm, amenaza, vulnerabilidad, exposicion)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [(simulacion_id, s["sector_id"], s["nombre"], s["indice"], s["nivel"],
              s["profundidad_max_cm"], s["amenaza"], s["vulnerabilidad"], s["exposicion"])
             for s in resultado["sectores"]],
        )
    return simulacion_id


def listar(escenario_id: str | None = None, limite: int = 50) -> list[dict]:
    consulta = f"SELECT {COLUMNAS_RESUMEN} FROM simulaciones"
    argumentos: list = []
    if escenario_id:
        consulta += " WHERE escenario_id = ?"
        argumentos.append(escenario_id)
    consulta += " ORDER BY id DESC LIMIT ?"
    argumentos.append(limite)
    with obtener_conexion() as con:
        return [dict(fila) for fila in con.execute(consulta, argumentos).fetchall()]


def obtener(simulacion_id: int) -> dict | None:
    with obtener_conexion() as con:
        fila = con.execute("SELECT resultado_json, creada_en FROM simulaciones WHERE id = ?",
                           (simulacion_id,)).fetchone()
    if fila is None:
        return None
    resultado = json.loads(fila["resultado_json"])
    resultado["creada_en"] = fila["creada_en"]
    return resultado


def eliminar(simulacion_id: int) -> bool:
    with obtener_conexion() as con:
        cursor = con.execute("DELETE FROM simulaciones WHERE id = ?", (simulacion_id,))
        return cursor.rowcount > 0


def contar() -> int:
    with obtener_conexion() as con:
        return con.execute("SELECT COUNT(*) FROM simulaciones").fetchone()[0]


def ultima() -> dict | None:
    with obtener_conexion() as con:
        fila = con.execute(f"SELECT {COLUMNAS_RESUMEN} FROM simulaciones ORDER BY id DESC LIMIT 1"
                           ).fetchone()
    return dict(fila) if fila else None
