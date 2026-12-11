"""Acceso a la base de datos SQLite de TAMYA.

Responsable: Backend y Simulación.
Se usa el módulo estándar sqlite3 para que todo el equipo vea el SQL real.
"""
import sqlite3
from contextlib import contextmanager

from . import config

ESQUEMA = """
CREATE TABLE IF NOT EXISTS simulaciones (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    escenario_id        TEXT    NOT NULL,
    etiqueta            TEXT,
    tipo_lluvia         TEXT    NOT NULL,
    intensidad_mm_h     REAL    NOT NULL,
    duracion_h          REAL    NOT NULL,
    factor_drenaje      REAL    NOT NULL,
    humedad_suelo       TEXT    NOT NULL,
    patron              TEXT    NOT NULL,
    indice_max          REAL    NOT NULL,
    indice_promedio     REAL    NOT NULL,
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
    sector_nombre       TEXT    NOT NULL,
    indice              REAL    NOT NULL,
    nivel               TEXT    NOT NULL,
    profundidad_max_cm  REAL    NOT NULL,
    amenaza             REAL    NOT NULL,
    vulnerabilidad      REAL    NOT NULL,
    exposicion          REAL    NOT NULL
);

CREATE TABLE IF NOT EXISTS alertas (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    simulacion_id   INTEGER NOT NULL REFERENCES simulaciones(id) ON DELETE CASCADE,
    escenario_id    TEXT    NOT NULL,
    sector_id       TEXT    NOT NULL,
    sector_nombre   TEXT    NOT NULL,
    tipo            TEXT    NOT NULL CHECK (tipo IN ('preventiva', 'critica')),
    indice          REAL    NOT NULL,
    mensaje         TEXT    NOT NULL,
    atendida        INTEGER NOT NULL DEFAULT 0,
    creada_en       TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS incidentes (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    escenario_id    TEXT    NOT NULL,
    sector_id       TEXT,
    tipo            TEXT    NOT NULL,
    severidad       TEXT    NOT NULL CHECK (severidad IN ('leve', 'moderada', 'grave')),
    descripcion     TEXT    NOT NULL,
    lat             REAL    NOT NULL,
    lng             REAL    NOT NULL,
    reportado_por   TEXT    NOT NULL DEFAULT 'Anónimo',
    es_demo         INTEGER NOT NULL DEFAULT 0,
    creado_en       TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_resultados_simulacion ON resultados_sector(simulacion_id);
CREATE INDEX IF NOT EXISTS idx_alertas_simulacion   ON alertas(simulacion_id);
CREATE INDEX IF NOT EXISTS idx_incidentes_escenario ON incidentes(escenario_id);
"""


def conectar() -> sqlite3.Connection:
    conexion = sqlite3.connect(config.DB_PATH)
    conexion.row_factory = sqlite3.Row  # permite leer columnas por nombre
    conexion.execute("PRAGMA foreign_keys = ON")
    return conexion


@contextmanager
def obtener_conexion():
    """Abre una conexión, confirma los cambios si todo sale bien y siempre la cierra."""
    conexion = conectar()
    try:
        yield conexion
        conexion.commit()
    except Exception:
        conexion.rollback()
        raise
    finally:
        conexion.close()


def inicializar_bd() -> None:
    """Crea las tablas y carga los incidentes demostrativos la primera vez."""
    from .repos import incidentes as repo_incidentes  # import local para evitar ciclos

    config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with obtener_conexion() as conexion:
        conexion.executescript(ESQUEMA)
        repo_incidentes.sembrar_demostrativos(conexion)
