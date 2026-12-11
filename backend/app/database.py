"""Conexión a SQLite y esquema de las cuatro tablas.
Responsable: Backend y Simulación.
Aquí solo vive el esquema. Las consultas SQL van únicamente en app/repos/.
"""
import sqlite3
from contextlib import contextmanager

from app import config

ESQUEMA = """
CREATE TABLE IF NOT EXISTS simulaciones (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    escenario_id        TEXT    NOT NULL,
    etiqueta            TEXT,
    tipo_lluvia         TEXT    NOT NULL,
    intensidad_mm_h     REAL    NOT NULL,
    duracion_h          REAL    NOT NULL,
    factor_drenaje      REAL    NOT NULL,
    humedad_suelo       REAL    NOT NULL,
    patron              TEXT    NOT NULL,
    indice_max          REAL    NOT NULL,
    nivel_max           TEXT    NOT NULL,
    sectores_en_alerta  INTEGER NOT NULL,
    poblacion_expuesta  INTEGER NOT NULL,
    resultado_json      TEXT    NOT NULL,
    creada_en           TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS resultados_sector (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    simulacion_id       INTEGER NOT NULL REFERENCES simulaciones(id) ON DELETE CASCADE,
    sector_id           TEXT    NOT NULL,
    indice              REAL    NOT NULL,
    nivel               TEXT    NOT NULL,
    profundidad_max_cm  REAL    NOT NULL,
    amenaza             REAL    NOT NULL,
    vulnerabilidad      REAL    NOT NULL,
    exposicion          REAL    NOT NULL
);

CREATE TABLE IF NOT EXISTS alertas (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    simulacion_id       INTEGER NOT NULL REFERENCES simulaciones(id) ON DELETE CASCADE,
    sector_id           TEXT    NOT NULL,
    tipo                TEXT    NOT NULL CHECK (tipo IN ('preventiva', 'critica')),
    indice              REAL    NOT NULL,
    mensaje             TEXT    NOT NULL,
    atendida            INTEGER NOT NULL DEFAULT 0 CHECK (atendida IN (0, 1)),
    creada_en           TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS incidentes (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    escenario_id        TEXT    NOT NULL,
    sector_id           TEXT    NOT NULL,
    tipo                TEXT    NOT NULL,
    severidad           TEXT    NOT NULL CHECK (severidad IN ('leve', 'moderada', 'grave')),
    descripcion         TEXT,
    lat                 REAL    NOT NULL,
    lng                 REAL    NOT NULL,
    es_demo             INTEGER NOT NULL DEFAULT 0 CHECK (es_demo IN (0, 1)),
    creada_en           TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_resultados_simulacion ON resultados_sector(simulacion_id);
CREATE INDEX IF NOT EXISTS idx_alertas_simulacion ON alertas(simulacion_id);
CREATE INDEX IF NOT EXISTS idx_incidentes_escenario ON incidentes(escenario_id);
"""


@contextmanager
def conexion(ruta=None):
    """Abre una conexión, confirma al terminar y la cierra siempre.

    Si algo falla, deshace los cambios. Activa las claves foráneas porque
    SQLite las trae apagadas, y sin ellas el borrado en cascada no funciona.
    """
    if ruta is None:
        ruta = config.RUTA_BD
    con = sqlite3.connect(str(ruta))
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    try:
        yield con
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def inicializar_bd(ruta=None):
    """Crea las tablas si todavía no existen."""
    with conexion(ruta) as con:
        con.executescript(ESQUEMA)