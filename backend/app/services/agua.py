"""Agua segura: reglas para agrupar pedidos de agua en viajes de tanquero.

Responsable: Backend y Simulación.
Después de una inundación el agua de la red suele cortarse o contaminarse. Las familias piden
litros y esta lógica arma viajes compartidos: junta pedidos del mismo sector que estén cerca
entre sí y quepan en el tanquero, atiende primero a los sectores con mayor índice de riesgo y
reparte el costo del viaje en proporción a los litros de cada familia.
"""
from . import geo

# Mínimo de agua por persona y día en una emergencia (Manual Esfera, norma de abastecimiento)
LITROS_POR_PERSONA_DIA = 15
ESTADOS_VIAJE = ("confirmado", "en_camino", "entregado")
SIGUIENTE_ESTADO = {"confirmado": "en_camino", "en_camino": "entregado"}


def litros_sugeridos(personas: int, dias: int = 3) -> int:
    """Litros que necesita un hogar para beber, cocinar e higiene básica durante unos días."""
    return max(1, personas) * LITROS_POR_PERSONA_DIA * max(1, dias)


def agrupar(pedidos: list[dict], capacidad_litros: int, radio_m: float = 1000,
            prioridades: dict[str, float] | None = None) -> tuple[list[dict], list[dict]]:
    """Arma los viajes con una regla voraz y devuelve (viajes, pedidos sin asignar).

    Orden de atención: primero el sector con mayor índice de riesgo; dentro de él, el pedido más
    grande y, si empatan, el más antiguo. Cada pedido entra en el primer viaje de su sector donde
    cabe y queda a no más de `radio_m` de todos los que ya están en ese viaje; si no hay, abre
    uno nuevo. Es rápida y fácil de explicar, pero no garantiza el mínimo de viajes posible.
    """
    prioridades = prioridades or {}
    indice = lambda p: float(prioridades.get(p.get("sector_id") or "", 0.0))
    ordenados = sorted(pedidos, key=lambda p: (-indice(p), -p["litros"], p["id"]))
    viajes: list[dict] = []
    sin_asignar: list[dict] = []
    for pedido in ordenados:
        if pedido["litros"] > capacidad_litros:
            sin_asignar.append({"id": pedido["id"], "motivo": "El pedido supera la capacidad del tanquero"})
            continue
        destino = next(
            (v for v in viajes
             if v["sector_id"] == pedido.get("sector_id")
             and v["litros_totales"] + pedido["litros"] <= capacidad_litros
             and all(geo.distancia_m(m["lat"], m["lng"], pedido["lat"], pedido["lng"]) <= radio_m
                     for m in v["pedidos"])),
            None,
        )
        if destino is None:
            destino = {"sector_id": pedido.get("sector_id"), "indice_riesgo": indice(pedido),
                       "pedidos": [], "litros_totales": 0}
            viajes.append(destino)
        destino["pedidos"].append(pedido)
        destino["litros_totales"] += pedido["litros"]
    return viajes, sin_asignar


def repartir_costo(total_centavos: int, pedidos: list[dict]) -> dict[int, int]:
    """Parte el costo del viaje en proporción a los litros, en centavos enteros.

    Usa el método de los mayores residuos para que las partes sumen exactamente el total:
    cada familia paga la parte entera que le toca y los centavos sobrantes van, de uno en uno,
    a quienes tenían el residuo más alto.
    """
    litros = sum(p["litros"] for p in pedidos)
    if total_centavos < 0 or litros <= 0:
        raise ValueError("Se necesita un costo no negativo y al menos un litro pedido")
    partes = {p["id"]: (total_centavos * p["litros"]) // litros for p in pedidos}
    residuos = sorted(pedidos, key=lambda p: (-((total_centavos * p["litros"]) % litros), p["id"]))
    for pedido in residuos[: total_centavos - sum(partes.values())]:
        partes[pedido["id"]] += 1
    return partes


def ahorro_centavos(hogares: int, costo_viaje_centavos: int) -> int:
    """Diferencia frente a que cada hogar contrate su propio viaje al mismo precio.

    Es una comparación hipotética para mostrar la ventaja de compartir, no una tarifa oficial.
    """
    return max(0, hogares - 1) * costo_viaje_centavos
