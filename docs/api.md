# Contrato de la API de TAMYA

Responsable: Yeiko Vélez · Fase 6 (clima real, ciudades y suscripciones por ciudad agregados el 9 de diciembre)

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

Para simular con lluvia real se envía `lluvia_horaria_mm_h` (una intensidad por hora, hasta 24
valores) y `origen_lluvia` (`pronostico` o `historico`). Con esa serie la API calcula sola la
intensidad máxima y la duración, y el resultado guarda de dónde vino la lluvia.

```json
{"escenario_id": "sd-urbano", "origen_lluvia": "historico",
 "lluvia_horaria_mm_h": [3.0, 5.1, 16.1, 24.4, 22.1, 17.4, 11.7, 9.1]}
```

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

## Clima real

Datos de Open-Meteo (licencia CC BY 4.0) para la ubicación referencial del escenario o para
cualquier ciudad del catálogo. Cada ruta acepta `escenario_id` o `ciudad_id`. No son datos
oficiales del INAMHI. La API guarda cada consulta unos minutos para no repetirla.

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/clima/pronostico?escenario_id=sd-urbano` | Clima actual, lluvia de las próximas 24 horas y `serie_mm_h` lista para simular |
| GET | `/api/clima/dias-lluviosos?escenario_id=sd-urbano` | Días con más lluvia de los últimos dos años (reanálisis ERA5) |
| GET | `/api/clima/historico?escenario_id=sd-urbano&fecha=2026-10-19` | Lluvia hora por hora de un día pasado y `serie_mm_h` |
| GET | `/api/clima/pronostico?ciudad_id=chone-manabi` | Lo mismo para cualquier ciudad del Ecuador |
| GET | `/api/clima/fuentes` | Fuente de los datos y enlaces oficiales: INAMHI, SGR, Datos Abiertos y ECU 911 |

## Ciudades del Ecuador

Capitales de provincia y cabeceras cantonales de las 24 provincias (208 ciudades). Las coordenadas
vienen de GeoNames (CC BY 4.0) y los antecedentes de la Secretaría Nacional de Gestión de Riesgos.
El archivo `backend/app/data/ciudades.json` se genera con `scripts/generar_ciudades.py`.

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/ciudades?q=chone&provincia=Manabí&antecedentes=true` | Lista filtrada; primero las de inundación documentada |
| GET | `/api/ciudades/resumen` | Cuántas ciudades hay y cuántas tienen cada antecedente |
| GET | `/api/ciudades/provincias` | Provincias con sus ciudades y las inundaciones registradas en 2024 |
| GET | `/api/ciudades/fuentes` | Fuentes de los antecedentes y de las coordenadas, con enlace |
| GET | `/api/ciudades/{ciudad_id}` | Detalle de una ciudad |

Cada ciudad trae `antecedentes` con nivel `documentada` (inundación descrita por la fuente) o
`emergencia_2024` (activó su COE cantonal por lluvias), `susceptible_nino_2026` y, si existe,
el `escenario_id` del escenario demostrativo ubicado en ella. La simulación de un escenario
devuelve además `ciudad` y `aviso_ciudad`, un solo mensaje con todos los sectores en alerta.

## Suscripciones por WhatsApp

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/api/suscripciones?ciudad_id=chone-manabi` | Personas registradas, con el celular oculto (+593 99 *** 4567) |
| GET | `/api/suscripciones/por-ciudad` | Cuántas personas hay registradas en cada ciudad |
| POST | `/api/suscripciones` | Registra nombre, celular de Ecuador, ciudad y consentimiento |
| POST | `/api/suscripciones/enlaces` | Recibe `ciudad_id` y `mensaje`; arma un enlace wa.me por cada persona de esa ciudad |
| DELETE | `/api/suscripciones/{suscripcion_id}` | Da de baja una suscripción |

El celular se acepta como 0991234567, 991234567 o +593 99 123 4567 y se guarda como
593991234567. Sin consentimiento no se registra. Cada persona se registra en su ciudad y
recibe un solo aviso con todos los sectores en alerta, no solo el de su barrio. Las bases
creadas antes, con suscripciones por sector, se migran solas a la ciudad de su escenario.
El envío es asistido: quien opera TAMYA abre cada enlace y pulsa Enviar; el envío automático
necesita la API de WhatsApp Business.

## Códigos de respuesta

| Código | Cuándo |
|---|---|
| 200 | Consulta correcta |
| 201 | Se creó un registro |
| 204 | Se eliminó un registro |
| 404 | No existe el escenario, la simulación, la alerta o el incidente |
| 409 | El celular ya está registrado para ese sector |
| 422 | Los datos enviados no cumplen el contrato, por ejemplo un incidente fuera del área o un número que no es celular de Ecuador |
| 503 | Open-Meteo no respondió, por ejemplo sin internet; el simulador sigue funcionando con lluvia simulada |

## Reiniciar la base de datos

La base es el archivo `backend/tamya.db` y nunca se sube a GitHub.

1. Detenga la API con Ctrl + C en la terminal de uvicorn.
2. Borre el archivo con `rm backend/tamya.db` desde la raíz del proyecto.
3. Inicie de nuevo la API. Las tablas y los incidentes demostrativos se crean solos al arrancar.

Al eliminar una simulación se borran también sus alertas, porque la tabla de alertas usa borrado en cascada.
