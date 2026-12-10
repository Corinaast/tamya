"""Persistencia de alertas.
Responsable: Alertas, IA y Pruebas.
"""
from app.database import conexion


def guardar(con, simulacion_id, alertas):
    """Usa la conexión de quien llama para guardar todo en la misma transacción."""
    con.executemany(
        "INSERT INTO alertas (simulacion_id, sector_id, tipo, indice, mensaje) VALUES (?, ?, ?, ?, ?)",
        [(simulacion_id, a["sector_id"], a["tipo"], a["indice"], a["mensaje"]) for a in alertas],
    )
    return len(alertas)


def listar(solo_activas=False):
    consulta = "SELECT * FROM alertas"
    if solo_activas:
        consulta += " WHERE atendida = 0"
    consulta += " ORDER BY CASE tipo WHEN 'critica' THEN 0 ELSE 1 END, indice DESC, id DESC"
    with conexion() as con:
        return [{**dict(f), "atendida": bool(f["atendida"])} for f in con.execute(consulta)]


def resumen():
    totales = {"preventiva": 0, "critica": 0}
    with conexion() as con:
        for fila in con.execute(
            "SELECT tipo, COUNT(*) AS total FROM alertas WHERE atendida = 0 GROUP BY tipo"
        ):
            totales[fila["tipo"]] = fila["total"]
    return totales


def atender(alerta_id):
    """Devuelve False si la alerta no existe."""
    with conexion() as con:
        cursor = con.execute("UPDATE alertas SET atendida = 1 WHERE id = ?", (alerta_id,))
        return cursor.rowcount > 0
