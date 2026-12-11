# Contrato de la API de TAMYA

Responsable: Yeiko Vélez · Fase 2

La API corre en http://127.0.0.1:8000 y su documentación interactiva está en /docs. Todas las rutas empiezan con /api y responden JSON.


## Sistema

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/salud` | Comprueba que la API responde |
| GET | `/api/sistema/info` | Datos del sistema y aviso de uso |
| GET | `/api/estadisticas/resumen` | Indicadores generales para el panel |

## Escenarios

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/escenarios` | Lista de escenarios disponibles |
| GET | `/api/escenarios/{escenario_id}` | Detalle del escenario con sectores y cauce en GeoJSON |

## Simulaciones

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/simulaciones/presets` | Tipos de lluvia predefinidos |
| POST | `/api/simulaciones/previsualizar` | Simula sin guardar (simulador en vivo) |
| POST | `/api/simulaciones` | Simula y guarda en el historial |
| GET | `/api/simulaciones` | Historial de simulaciones |
| POST | `/api/simulaciones/umbrales` | Lluvia mínima que lleva a cada sector a nivel Alto y Crítico |
| GET | `/api/simulaciones/comparar` | Compara dos simulaciones guardadas |
| GET | `/api/simulaciones/{simulacion_id}` | Resultado completo de una simulación guardada |
| DELETE | `/api/simulaciones/{simulacion_id}` | Elimina una simulación y sus alertas |

## Alertas

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/alertas` | Alertas registradas (por defecto solo las activas) |
| GET | `/api/alertas/resumen` | Conteo de alertas activas por tipo |
| PATCH | `/api/alertas/{alerta_id}/atender` | Marca una alerta como atendida |

## Incidentes

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/incidentes/tipos` | Catálogo de tipos de incidente |
| GET | `/api/incidentes` | Incidentes registrados |
| POST | `/api/incidentes` | Registra un incidente |
| DELETE | `/api/incidentes/{incidente_id}` | Elimina un incidente |

## Asistente

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/asistente/info` | Modo de funcionamiento y preguntas sugeridas |
| POST | `/api/asistente/consultar` | Pregunta al asistente |

## Códigos de respuesta

| Código | Cuándo |
|---|---|
| 200 | Consulta correcta |
| 201 | Se creó un registro |
| 204 | Se eliminó un registro |
| 404 | No existe el escenario, la simulación, la alerta o el incidente |
| 422 | Los datos enviados no cumplen el contrato, por ejemplo un incidente fuera del área |
