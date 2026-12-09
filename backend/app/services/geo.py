"""Funciones geográficas básicas de TAMYA.

Responsable: Coordinación y GIS.
Los polígonos se guardan como listas de [lat, lng].
"""
import math

RADIO_TIERRA_M = 6_371_000


def punto_en_poligono(lat: float, lng: float, poligono: list[list[float]]) -> bool:
    """Algoritmo de lanzamiento de rayos (ray casting)."""
    dentro = False
    j = len(poligono) - 1
    for i in range(len(poligono)):
        lat_i, lng_i = poligono[i]
        lat_j, lng_j = poligono[j]
        cruza = (lng_i > lng) != (lng_j > lng)
        if cruza:
            lat_corte = (lat_j - lat_i) * (lng - lng_i) / (lng_j - lng_i) + lat_i
            if lat < lat_corte:
                dentro = not dentro
        j = i
    return dentro


def distancia_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Distancia entre dos puntos con la fórmula del haversine."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    d_lat = p2 - p1
    d_lng = math.radians(lng2 - lng1)
    a = math.sin(d_lat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(d_lng / 2) ** 2
    return 2 * RADIO_TIERRA_M * math.asin(math.sqrt(a))


def caja_envolvente(puntos: list[list[float]], margen: float = 0.0) -> tuple[float, float, float, float]:
    """Devuelve (lat_min, lng_min, lat_max, lng_max) con un margen opcional en grados."""
    lats = [p[0] for p in puntos]
    lngs = [p[1] for p in puntos]
    return (min(lats) - margen, min(lngs) - margen, max(lats) + margen, max(lngs) + margen)


def dentro_de_caja(lat: float, lng: float, caja: tuple[float, float, float, float]) -> bool:
    lat_min, lng_min, lat_max, lng_max = caja
    return lat_min <= lat <= lat_max and lng_min <= lng <= lng_max
