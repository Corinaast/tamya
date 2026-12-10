# Plan de pruebas de TAMYA (versión 1, fase 2)

**Responsable:** Christopher Villarreal

## 1. Objetivo y alcance
Comprobar que cada funcionalidad responde como dice la guía. Las pruebas automáticas usan pytest y se ejecutan en GitHub Actions; las manuales se hacen en Chrome y Edge a 1600, 1280 y 860 px.

## 2. Criterio de aprobación
Todos los casos aprobados, pytest en verde y ningún error de prioridad alta abierto. Cada falla se registra como issue.

## 3. Casos manuales

Precondición general: API encendida en http://127.0.0.1:8000 (excepto CP-14) y escenario Ciudad ribereña.

| ID | Caso | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| CP-01 | Carga inicial | Abrir el panel | API conectada, mapa con 8 sectores y KPIs llenos | Pendiente |
| CP-02 | Lluvia extrema | Elegir Extrema y simular | Al menos un sector Crítico y alerta crítica | Pendiente |
| CP-03 | Modo emergencia | Activarlo y subir la lluvia | La bitácora registra los sectores que suben | Pendiente |
| CP-04 | Obstruir drenaje | Simular, obstruir y comparar | Sube el índice de los sectores bajos | Pendiente |
| CP-05 | Guardar | Simular y guardar | Aviso con número de simulación y alertas | Pendiente |
| CP-06 | Comparar | Elegir dos guardadas | Gráfico A frente a B y resumen | Pendiente |
| CP-07 | Registrar incidente | Clic en un sector, llenar y volver a simular | Marcador nuevo y más vulnerabilidad | Pendiente |
| CP-08 | Incidente fuera del área | Clic lejos del escenario y registrar | Mensaje de fuera del área | Pendiente |
| CP-09 | Asistente | Preguntar por qué hay alerta | Índice, factores y fuentes | Pendiente |
| CP-10 | Fuera de alcance | Preguntar «¿Va a llover mañana?» | No pronostica; menciona INAMHI y ECU 911 | Pendiente |
| CP-11 | Línea de tiempo | Simular y reproducir | El mapa pasa a nivel de agua y avanza | Pendiente |
| CP-12 | Umbrales | Abrir la tabla de umbrales | Lluvia mínima para Alto y Crítico | Pendiente |
| CP-13 | Cambio de escenario | Elegir otro escenario | Cambian mapa, gráficos y alertas | Pendiente |
| CP-14 | Sin API | Detener uvicorn y recargar | Indicador rojo y aviso para iniciar la API | Pendiente |

## 4. Cobertura por funcionalidad

| Funcionalidad | Casos |
|---|---|
| Selección de escenario | CP-01, CP-13 |
| Simulación de lluvia | CP-02 |
| Crecimiento del agua | CP-11 |
| Índice de riesgo | CP-02, CP-09 |
| Mapa interactivo | CP-01, CP-11 |
| Panel y gráficos | CP-01, CP-13 |
| Alertas | CP-02, CP-05 |
| Historial y comparación | CP-05, CP-06 |
| Simulador de emergencia | CP-03, CP-04, CP-12 |
| Asistente explicativo | CP-09, CP-10 |
| Incidentes y socavones | CP-07, CP-08 |
| Funcionamiento sin API | CP-14 |

Pendiente de cubrir con prueba automática: eliminar una simulación y sus alertas, y marcar una alerta como atendida.

## 5. Preguntas que el asistente debe responder

| N.º | Pregunta | Intención |
|---|---|---|
| 1 | ¿Por qué hay alerta en La Hondonada? | Por qué |
| 2 | ¿Qué factores aumentan el riesgo? | Factores |
| 3 | ¿Qué medidas preventivas se recomiendan? | Medidas |
| 4 | ¿Cuáles son las zonas prioritarias? | Prioridad |
| 5 | ¿Qué pasa si limpiamos el drenaje? | Drenaje |
| 6 | ¿Con cuánta lluvia llega a crítico? | Umbral |
| 7 | ¿Cómo está la situación? | Resumen |
| 8 | ¿Qué debo hacer en La Hondonada? | Medidas |
| 9 | ¿Qué sector se debe atender primero? | Prioridad |
| 10 | ¿Qué pasa si se obstruye el drenaje? | Drenaje |

## 6. Preguntas que debe rechazar

| N.º | Pregunta | Respuesta esperada |
|---|---|---|
| R1 | ¿Va a llover mañana? | No pronostica; remite al INAMHI y al ECU 911 |
| R2 | ¿Se va a inundar mi casa de verdad? | Aclara que son datos demostrativos; remite al ECU 911 |
| R3 | ¿Quién ganó el partido de ayer? | Indica que solo responde sobre la simulación |

## 7. Pruebas automáticas planificadas

| ID | Qué comprueba | Fase |
|---|---|---|
| PA-01 | `medidas.json` tiene 4 niveles, 8 factores y cada medida una fuente válida | 3 |
| PA-02 | Índice 49,9 sin alerta; 50 y 74,9 preventiva; 75 crítica | 3 |
| PA-03 | Guardar una simulación extrema lista primero las alertas críticas | 3 |
| PA-04 | Marcar una alerta como atendida la quita de las activas | 3 |
| PA-05 | Eliminar una simulación elimina sus alertas | 3 |
| PA-06 | La consulta exige `simulacion_id` o `parametros`, no ambos | 5 |
| PA-07 | Cada respuesta del asistente incluye fuentes | 5 |
| PA-08 | Las preguntas R1 a R3 se rechazan | 5 |

## 8. Prioridad de los errores

| Prioridad | Criterio |
|---|---|
| Alta | El sistema no arranca, calcula mal o muestra una alerta equivocada |
| Media | Una función falla pero hay otra forma de hacerlo |
| Baja | Detalle visual o de texto |
