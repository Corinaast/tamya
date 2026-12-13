"""Persistencia de Agua segura: pedidos de agua y viajes de tanquero.

Responsable: Backend y Simulación. Los importes se guardan en centavos enteros.
"""
import random
import sqlite3

from ..database import obtener_conexion
from ..services import agua, escenarios


def _nombres_sector(escenario_id: str) -> dict[str, str]:
    escenario = escenarios.obtener(escenario_id)
    return {s["id"]: s["nombre"] for s in escenario["sectores"]} if escenario else {}


def _pedido(fila: sqlite3.Row, nombres: dict[str, str]) -> dict:
    datos = dict(fila)
    datos["es_demo"] = bool(datos["es_demo"])
    datos["sector_nombre"] = nombres.get(datos["sector_id"], "Fuera de los sectores")
    centavos = datos.pop("costo_centavos")
    datos["costo"] = None if centavos is None else centavos / 100
    return datos


def listar_pedidos(escenario_id: str, solo_pendientes: bool = False) -> list[dict]:
    consulta = "SELECT * FROM pedidos_agua WHERE escenario_id = ?"
    if solo_pendientes:
        consulta += " AND estado = 'pendiente'"
    nombres = _nombres_sector(escenario_id)
    with obtener_conexion() as con:
        filas = con.execute(consulta + " ORDER BY id DESC", (escenario_id,)).fetchall()
    return [_pedido(f, nombres) for f in filas]


def crear_pedido(datos: dict, sector_id: str | None, es_demo: bool = False) -> dict:
    with obtener_conexion() as con:
        cursor = con.execute(
            """INSERT INTO pedidos_agua (escenario_id, sector_id, nombre, direccion, lat, lng, litros, personas, es_demo)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (datos["escenario_id"], sector_id, datos["nombre"], datos["direccion"], datos["lat"],
             datos["lng"], datos["litros"], datos["personas"], int(es_demo)),
        )
        fila = con.execute("SELECT * FROM pedidos_agua WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return _pedido(fila, _nombres_sector(datos["escenario_id"]))


def eliminar_pedido(pedido_id: int) -> str:
    """Devuelve 'ok', 'no_existe' o 'asignado' (un pedido que ya va en un viaje no se borra)."""
    with obtener_conexion() as con:
        fila = con.execute("SELECT estado FROM pedidos_agua WHERE id = ?", (pedido_id,)).fetchone()
        if fila is None:
            return "no_existe"
        if fila["estado"] != "pendiente":
            return "asignado"
        con.execute("DELETE FROM pedidos_agua WHERE id = ?", (pedido_id,))
    return "ok"


def guardar_viajes(escenario_id: str, viajes: list[dict], capacidad_litros: int, costo_centavos: int) -> int:
    """Guarda los viajes armados y marca sus pedidos como confirmados con su parte del costo."""
    nombres = _nombres_sector(escenario_id)
    with obtener_conexion() as con:
        for viaje in viajes:
            cursor = con.execute(
                """INSERT INTO viajes_agua (escenario_id, sector_id, sector_nombre, capacidad_litros,
                       litros_totales, costo_centavos, indice_riesgo)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (escenario_id, viaje["sector_id"], nombres.get(viaje["sector_id"], "Fuera de los sectores"),
                 capacidad_litros, viaje["litros_totales"], costo_centavos, viaje["indice_riesgo"]),
            )
            partes = agua.repartir_costo(costo_centavos, viaje["pedidos"])
            con.executemany(
                "UPDATE pedidos_agua SET estado = 'confirmado', viaje_id = ?, costo_centavos = ? WHERE id = ?",
                [(cursor.lastrowid, partes[p["id"]], p["id"]) for p in viaje["pedidos"]],
            )
    return len(viajes)


def listar_viajes(escenario_id: str) -> list[dict]:
    """Viajes del escenario con sus pedidos; primero los que faltan por entregar y de mayor riesgo."""
    nombres = _nombres_sector(escenario_id)
    with obtener_conexion() as con:
        viajes = con.execute(
            """SELECT * FROM viajes_agua WHERE escenario_id = ?
               ORDER BY (estado = 'entregado'), indice_riesgo DESC, id""",
            (escenario_id,),
        ).fetchall()
        pedidos = con.execute(
            "SELECT * FROM pedidos_agua WHERE escenario_id = ? AND viaje_id IS NOT NULL ORDER BY litros DESC, id",
            (escenario_id,),
        ).fetchall()
    por_viaje: dict[int, list[dict]] = {}
    for fila in pedidos:
        por_viaje.setdefault(fila["viaje_id"], []).append(_pedido(fila, nombres))
    resultado = []
    for fila in viajes:
        viaje = dict(fila)
        viaje["costo"] = viaje.pop("costo_centavos") / 100
        viaje["pedidos"] = por_viaje.get(viaje["id"], [])
        viaje["ocupacion_pct"] = round(100 * viaje["litros_totales"] / viaje["capacidad_litros"])
        viaje["siguiente_estado"] = agua.SIGUIENTE_ESTADO.get(viaje["estado"])
        resultado.append(viaje)
    return resultado


def avanzar_viaje(viaje_id: int, nuevo: str) -> str:
    """Devuelve 'ok', 'no_existe' o 'orden' si el cambio se salta un paso."""
    with obtener_conexion() as con:
        fila = con.execute("SELECT estado FROM viajes_agua WHERE id = ?", (viaje_id,)).fetchone()
        if fila is None:
            return "no_existe"
        if agua.SIGUIENTE_ESTADO.get(fila["estado"]) != nuevo:
            return "orden"
        con.execute("UPDATE viajes_agua SET estado = ? WHERE id = ?", (nuevo, viaje_id))
        con.execute("UPDATE pedidos_agua SET estado = ? WHERE viaje_id = ?", (nuevo, viaje_id))
    return "ok"


def resumen(escenario_id: str) -> dict:
    with obtener_conexion() as con:
        p = con.execute(
            """SELECT COUNT(*) AS pedidos, COALESCE(SUM(litros), 0) AS litros, COALESCE(SUM(personas), 0) AS personas,
                      COALESCE(SUM(estado = 'pendiente'), 0) AS pendientes,
                      COALESCE(SUM(CASE WHEN estado = 'pendiente' THEN litros END), 0) AS litros_pendientes,
                      COALESCE(SUM(estado = 'entregado'), 0) AS entregados,
                      COALESCE(SUM(CASE WHEN estado = 'entregado' THEN litros END), 0) AS litros_entregados
               FROM pedidos_agua WHERE escenario_id = ?""",
            (escenario_id,),
        ).fetchone()
        viajes = con.execute(
            """SELECT v.id, v.costo_centavos, v.estado, COUNT(q.id) AS hogares
               FROM viajes_agua v LEFT JOIN pedidos_agua q ON q.viaje_id = v.id
               WHERE v.escenario_id = ? GROUP BY v.id""",
            (escenario_id,),
        ).fetchall()
    ahorro = sum(agua.ahorro_centavos(v["hogares"], v["costo_centavos"]) for v in viajes)
    return {
        **dict(p),
        "viajes": len(viajes),
        "viajes_en_curso": sum(1 for v in viajes if v["estado"] != "entregado"),
        "hogares_en_viajes": sum(v["hogares"] for v in viajes),
        "ahorro_estimado": ahorro / 100,
        "litros_por_persona_dia": agua.LITROS_POR_PERSONA_DIA,
    }


def reiniciar(escenario_id: str) -> None:
    with obtener_conexion() as con:
        con.execute("DELETE FROM pedidos_agua WHERE escenario_id = ?", (escenario_id,))
        con.execute("DELETE FROM viajes_agua WHERE escenario_id = ?", (escenario_id,))


APELLIDOS_DEMO = ["Cedeño", "Zambrano", "Loor", "Vera", "Quiñónez", "Mendoza", "Intriago", "Moreira", "Aguilar",
                  "Bravo", "Chávez", "Macías", "Tapia", "Solórzano", "Andrade", "Pincay", "Delgado", "Párraga"]
REFERENCIAS_DEMO = ["junto a la tienda", "frente a la cancha", "casa esquinera", "detrás de la escuela",
                    "segunda cuadra", "al lado de la iglesia", "cerca del puente", "pasaje sin salida"]
# Un hogar suele pedir lo que cabe en su tanque o cisterna
TANQUES_DEMO = [250, 500, 500, 750, 1000, 1000, 1500, 2000]
HOGARES_DEMO_POR_SECTOR = 5


def sembrar_demostrativos(escenario_id: str) -> int:
    """Carga pedidos ficticios, cinco por sector, siempre los mismos para que la demostración se repita."""
    escenario = escenarios.obtener(escenario_id)
    azar = random.Random(f"agua-{escenario_id}")
    creados = 0
    for sector in escenario["sectores"]:
        lat0, lng0 = sector["centroide"]
        for _ in range(HOGARES_DEMO_POR_SECTOR):
            lat, lng = lat0 + azar.uniform(-0.0012, 0.0012), lng0 + azar.uniform(-0.0012, 0.0012)
            if escenarios.sector_en_punto(escenario, lat, lng) is None:
                lat, lng = lat0, lng0
            crear_pedido({
                "escenario_id": escenario_id,
                "nombre": "Familia " + " ".join(azar.sample(APELLIDOS_DEMO, 2)),
                "direccion": f"{azar.choice(REFERENCIAS_DEMO).capitalize()} (registro demostrativo)",
                "lat": round(lat, 6), "lng": round(lng, 6),
                "litros": azar.choice(TANQUES_DEMO), "personas": azar.randint(2, 7),
            }, sector["id"], es_demo=True)
            creados += 1
    return creados
