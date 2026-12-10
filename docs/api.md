# Contrato de la API de TAMYA

Responsable: Yeiko Vélez · Versión del contrato: 0.1
Todas las rutas empiezan con `/api` y usan JSON. La documentación interactiva
está en `/docs`. Prototipo académico con datos demostrativos.

## Convenciones

| Código | Cuándo |
|---|---|
| 200 | Consulta u operación correcta |
| 201 | Recurso creado (simulación o incidente) |
| 204 | Eliminado correctamente, sin cuerpo |
| 404 | No existe lo pedido. Cuerpo: `{"detail": "mensaje"}` |
| 422 | Datos inválidos (por ejemplo, intensidad mayor a 150) |

Niveles: `bajo`, `moderado`, `alto`, `critico`. Alertas: `preventiva` (desde 50)
y `critica` (desde 75). Tiempo: un valor cada 10 minutos.

## Parámetros de simulación

| Campo | Tipo | Rango o valores | Por defecto |
|---|---|---|---|
| escenario_id | texto | id de `escenarios.json` | obligatorio |
| tipo_lluvia | texto | moderada, intensa, extrema, personalizada | personalizada |
| intensidad_mm_h | número | 1 a 150 | obligatorio |
| duracion_h | número | 0,5 a 12 | obligatorio |
| factor_drenaje | número | 0,2 a 1,5 (1 = normal, menos = obstruido) | 1,0 |
| humedad_suelo | número | 0 a 1 (0 seco, 1 saturado) | 0,5 |
| patron | texto | uniforme, pico | uniforme |
| etiqueta | texto | hasta 80 caracteres | vacío |

## Endpoints

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| GET | /api/salud | | `{"estado":"ok","version":"0.1.0"}` |
| GET | /api/sistema/info | | nombre, versión, aviso y equipo |
| GET | /api/estadisticas/resumen | | totales de simulaciones, alertas activas e incidentes |
| GET | /api/escenarios | | lista de escenarios (id, nombre, descripción, nº de sectores) |
| GET | /api/escenarios/{id} | | sectores y cauce en GeoJSON · 404 si no existe |
| GET | /api/simulaciones/presets | | moderada 12 mm/h·2 h, intensa 30·3, extrema 60·4 |
| POST | /api/simulaciones/previsualizar | Parámetros | ResultadoSimulacion · no guarda |
| POST | /api/simulaciones | Parámetros | 201 SimulacionGuardada · guarda y registra alertas |
| POST | /api/simulaciones/umbrales | Parámetros | lista de UmbralSector · barrido de 2 a 150 mm/h |
| GET | /api/simulaciones | `?escenario_id=` opcional | lista de ItemHistorial, la más reciente primero |
| GET | /api/simulaciones/comparar | `?a=&b=` | Comparacion · 404 si falta alguna · 422 si son de escenarios distintos |
| GET | /api/simulaciones/{id} | | ResultadoSimulacion · 404 |
| DELETE | /api/simulaciones/{id} | | 204 · borra resultados y alertas en cascada |
| GET | /api/alertas | `?solo_activas=` | alertas, primero las críticas |
| GET | /api/alertas/resumen | | `{"preventivas":n,"criticas":n}` de las activas |
| PATCH | /api/alertas/{id}/atender | | alerta con `atendida: true` · 404 |
| GET | /api/incidentes/tipos | | catálogo de tipos |
| GET | /api/incidentes | `?escenario_id=` | lista de incidentes |
| POST | /api/incidentes | tipo, severidad, descripción, lat, lng, escenario_id | 201 · el sector se asigna por ubicación · 422 si cae fuera del área |
| DELETE | /api/incidentes/{id} | | 204 · 404 |
| GET | /api/asistente/info | | modo (local o claude) y sugerencias |
| POST | /api/asistente/consultar | pregunta + simulacion_id o parámetros | respuesta, fuentes y sugerencias |

## Forma del resultado de una simulación

Los valores son de ejemplo y no son una medición.

```json
{
  "parametros": {
    "escenario_id": "sd-urbano", "tipo_lluvia": "intensa",
    "intensidad_mm_h": 30, "duracion_h": 3, "factor_drenaje": 1.0,
    "humedad_suelo": 0.5, "patron": "uniforme", "etiqueta": null
  },
  "resumen": {
    "indice_max": 56.6, "nivel_max": "alto", "sector_indice_max": "La Hondonada",
    "sectores_en_alerta": 1, "total_sectores": 8, "poblacion_expuesta": 3200,
    "nivel_cauce_max_m": 2.4, "hay_desborde": false, "lluvia_acumulada_mm": 90
  },
  "serie": {
    "minutos": [0, 10, 20],
    "lluvia_mm_h": [30, 30, 30],
    "nivel_cauce_m": [1.0, 1.1, 1.2]
  },
  "sectores": [
    {
      "sector_id": "s1", "nombre": "La Hondonada", "indice": 56.6, "nivel": "alto",
      "profundidad_max_cm": 20.0, "minuto_pico": 180,
      "amenaza": 0.7, "vulnerabilidad": 0.6, "exposicion": 0.5,
      "factor_dominante": "Profundidad de agua estimada",
      "aportes_pct": {"Profundidad de agua estimada": 48.0, "Sobrecarga del drenaje": 20.0},
      "lamina_cm": [0.0, 1.5, 3.1]
    }
  ],
  "alertas": [
    {
      "sector_id": "s1", "sector_nombre": "La Hondonada", "tipo": "preventiva",
      "indice": 56.6, "mensaje": "Riesgo alto por acumulación de agua",
      "medida": "Despejar sumideros y preparar rutas de evacuación"
    }
  ]
}
```

- `serie.minutos`, `serie.lluvia_mm_h` y `serie.nivel_cauce_m` tienen la misma longitud.
- `lamina_cm` de cada sector tiene también esa longitud, y el mapa lo usa para la reproducción temporal.
- `aportes_pct` suma 100 por sector y alimenta el desglose del índice y al asistente.

## Base de datos

SQLite, archivo `backend/tamya.db` (no se sube a GitHub). Tablas: `simulaciones`,
`resultados_sector`, `alertas` e `incidentes`. Las tablas hijas usan claves
foráneas con `ON DELETE CASCADE`. Para reiniciar la base: detener la API y
borrar `tamya.db`; se vuelve a crear al iniciar.