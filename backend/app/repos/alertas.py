"""Persistencia de alertas.
Responsable: Alertas, IA y Pruebas.
"""
from ..database import obtener_conexion


def guardar(simulacion_id, escenario_id, alertas):
    with obtener_conexion() as con:
        con.executemany(
            """INSERT INTO alertas (simulacion_id, escenario_id, sector_id, sector_nombre,
                                    tipo, indice, mensaje)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            [(simulacion_id, escenario_id, a["sector_id"], a["sector_nombre"],
              a["tipo"], a["indice"], a["mensaje"]) for a in alertas],
        )
    return len(alertas)


def listar(escenario_id=None, solo_activas=True):
    """Primero las críticas."""
    consulta = "SELECT * FROM alertas WHERE 1 = 1"
    argumentos = []
    if escenario_id:
        consulta += " AND escenario_id = ?"
        argumentos.append(escenario_id)
    if solo_activas:
        consulta += " AND atendida = 0"
    consulta += " ORDER BY CASE tipo WHEN 'critica' THEN 0 ELSE 1 END, indice DESC, id DESC"
    with obtener_conexion() as con:
        return [{**dict(f), "atendida": bool(f["atendida"])} for f in con.execute(consulta, argumentos)]


def resumen():
    totales = {"preventiva": 0, "critica": 0}
    with obtener_conexion() as con:
        for fila in con.execute(
            "SELECT tipo, COUNT(*) AS total FROM alertas WHERE atendida = 0 GROUP BY tipo"
        ):
            totales[fila["tipo"]] = fila["total"]
    return totales


def atender(alerta_id):
    """Devuelve False si la alerta no existe."""
    with obtener_conexion() as con:
        cursor = con.execute("UPDATE alertas SET atendida = 1 WHERE id = ?", (alerta_id,))
        return cursor.rowcount > 0
