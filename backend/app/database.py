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
    foto            TEXT,
    es_demo         INTEGER NOT NULL DEFAULT 0,
    creado_en       TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS suscripciones (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre          TEXT    NOT NULL,
    telefono        TEXT    NOT NULL,
    ciudad_id       TEXT    NOT NULL,
    consentimiento  INTEGER NOT NULL CHECK (consentimiento = 1),
    creada_en       TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (telefono, ciudad_id)
);

CREATE TABLE IF NOT EXISTS envios_whatsapp (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    suscripcion_id    INTEGER,
    nombre            TEXT    NOT NULL,
    telefono_mascara  TEXT    NOT NULL,
    ciudad_id         TEXT    NOT NULL,
    sectores          INTEGER NOT NULL DEFAULT 0,
    mensaje           TEXT    NOT NULL,
    enviado_en        TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS viajes_agua (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    escenario_id      TEXT    NOT NULL,
    sector_id         TEXT,
    sector_nombre     TEXT    NOT NULL,
    capacidad_litros  INTEGER NOT NULL CHECK (capacidad_litros > 0),
    litros_totales    INTEGER NOT NULL CHECK (litros_totales > 0),
    costo_centavos    INTEGER NOT NULL CHECK (costo_centavos >= 0),
    indice_riesgo     REAL    NOT NULL DEFAULT 0,
    estado            TEXT    NOT NULL DEFAULT 'confirmado'
                      CHECK (estado IN ('confirmado', 'en_camino', 'entregado')),
    creado_en         TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS pedidos_agua (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    escenario_id    TEXT    NOT NULL,
    sector_id       TEXT,
    nombre          TEXT    NOT NULL,
    direccion       TEXT    NOT NULL,
    lat             REAL    NOT NULL,
    lng             REAL    NOT NULL,
    litros          INTEGER NOT NULL CHECK (litros > 0),
    personas        INTEGER NOT NULL DEFAULT 1 CHECK (personas > 0),
    estado          TEXT    NOT NULL DEFAULT 'pendiente'
                    CHECK (estado IN ('pendiente', 'confirmado', 'en_camino', 'entregado')),
    viaje_id        INTEGER REFERENCES viajes_agua(id) ON DELETE SET NULL,
    costo_centavos  INTEGER,
    es_demo         INTEGER NOT NULL DEFAULT 0,
    creado_en       TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_resultados_simulacion ON resultados_sector(simulacion_id);
CREATE INDEX IF NOT EXISTS idx_alertas_simulacion   ON alertas(simulacion_id);
CREATE INDEX IF NOT EXISTS idx_incidentes_escenario ON incidentes(escenario_id);
CREATE INDEX IF NOT EXISTS idx_suscripciones_ciudad ON suscripciones(ciudad_id);
CREATE INDEX IF NOT EXISTS idx_envios_ciudad ON envios_whatsapp(ciudad_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_agua_escenario ON pedidos_agua(escenario_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_agua_viaje ON pedidos_agua(viaje_id);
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


# Las primeras versiones registraban a cada persona por sector. Ahora se registra por ciudad
# y recibe los avisos de todos los sectores; el sector de cada escenario pasa a su ciudad.
CIUDAD_DE_ESCENARIO = {
    "sd-urbano": "santo-domingo-santo-domingo-de-los-tsachilas",
    "costa-llanura": "babahoyo-los-rios",
    "andino-quebrada": "quito-pichincha",
}


def _migrar_suscripciones(conexion: sqlite3.Connection) -> None:
    columnas = {fila[1] for fila in conexion.execute("PRAGMA table_info(suscripciones)")}
    if "sector_id" not in columnas:
        return
    conexion.execute("ALTER TABLE suscripciones RENAME TO suscripciones_por_sector")
    conexion.execute("DROP INDEX IF EXISTS idx_suscripciones_sector")
    conexion.executescript(ESQUEMA)
    caso = " ".join(f"WHEN '{e}' THEN '{c}'" for e, c in CIUDAD_DE_ESCENARIO.items())
    conexion.execute(
        f"""INSERT OR IGNORE INTO suscripciones (nombre, telefono, ciudad_id, consentimiento, creada_en)
            SELECT nombre, telefono, CASE escenario_id {caso} ELSE escenario_id END, consentimiento, creada_en
            FROM suscripciones_por_sector ORDER BY id"""
    )
    conexion.execute("DROP TABLE suscripciones_por_sector")


def _migrar_incidentes(conexion: sqlite3.Connection) -> None:
    """Las bases anteriores no guardaban la fotografía del incidente."""
    columnas = {fila[1] for fila in conexion.execute("PRAGMA table_info(incidentes)")}
    if "foto" not in columnas:
        conexion.execute("ALTER TABLE incidentes ADD COLUMN foto TEXT")


def inicializar_bd() -> None:
    """Crea las tablas y carga los incidentes demostrativos la primera vez."""
    from .repos import incidentes as repo_incidentes  # import local para evitar ciclos

    config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with obtener_conexion() as conexion:
        conexion.executescript(ESQUEMA.split("CREATE INDEX")[0])
        _migrar_suscripciones(conexion)
        _migrar_incidentes(conexion)
        conexion.executescript(ESQUEMA)
        repo_incidentes.sembrar_demostrativos(conexion)
