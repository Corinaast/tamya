# Investigación: alertas, asistente y pruebas

**Responsable:** Christopher Villarreal · **Fase 1** · TAMYA
**Fecha de consulta de las fuentes:** 9 de diciembre de 2026

## 1. Cómo redactar una alerta clara y accionable

El Protocolo de Alerta Común (CAP 1.2, estándar de OASIS) describe una alerta por el tipo de evento, su urgencia, severidad y certeza, el área afectada, las instrucciones para el público y quién la emite [4]. La instrucción debe decir qué acción de protección tomar [5].

TAMYA no implementa CAP; toma esas ideas para sus mensajes:

| Pregunta | Dato en TAMYA |
|---|---|
| ¿Qué pasa? | Alerta preventiva o crítica de inundación (simulada) |
| ¿Dónde? | Nombre del sector |
| ¿Qué tan grave? | Índice de 0 a 100 y nivel |
| ¿Por qué? | Factor dominante |
| ¿Qué hacer? | Una o dos medidas de `medidas.json` |
| ¿Quién avisa? | Prototipo académico; ante una emergencia real, ECU 911 |

Ejemplo (valores ilustrativos):

> ■ CRÍTICA (simulación) · La Hondonada · índice 82. Factor principal: profundidad del agua. Vaya a un terreno más alto y no cruce zonas inundadas. Emergencias reales: ECU 911.

Criterios: frases cortas, verbo de acción, sin tecnicismos y nivel siempre con ícono y nombre, no solo color.

| Nivel | Índice | Alerta |
|---|---|---|
| ● Bajo | 0 a 24,9 | Ninguna |
| ▲ Moderado | 25 a 49,9 | Ninguna, solo seguimiento |
| ◆ Alto | 50 a 74,9 | Preventiva |
| ■ Crítico | 75 a 100 | Crítica |

## 2. Medidas preventivas

Están en `backend/app/data/medidas.json`, por nivel y por factor. Cada una tiene un campo `fuente`. Las marcadas `EQUIPO` son propuestas propias, no recomendaciones oficiales. La asignación de cada medida oficial a un nivel o factor también es criterio del equipo.

## 3. Por qué el asistente no debe inventar datos

En gestión de riesgos, un número o una instrucción falsa puede llevar a una mala decisión o quitar credibilidad al sistema. Un modelo de lenguaje puede generar texto convincente pero incorrecto.

El motor de reglas lo evita así:

1. Normaliza la pregunta (minúsculas, sin tildes ni signos).
2. Detecta la intención con palabras clave.
3. Toma los números solo del resultado de la simulación y las medidas solo de `medidas.json`.
4. Responde con una plantilla e indica sus fuentes.
5. Si no reconoce la intención o falta un dato, lo dice.

Límite: las reglas entienden menos formas de preguntar que un modelo de lenguaje.

## 4. Intenciones del asistente

| Intención | Palabras clave propuestas | Datos que usa |
|---|---|---|
| Por qué | por qué, causa, razón | Índice, lámina, pico, factor dominante |
| Factores | factores, aumenta | Aporte porcentual de cada factor |
| Medidas | medidas, qué hacer, prevenir | `medidas.json` |
| Prioridad | prioridad, prioritarias, primero | Sectores por índice y población |
| Drenaje | drenaje, limpiamos, alcantarilla | Nueva simulación con otro factor |
| Umbral | cuánta lluvia, umbral | Barrido de 2 a 150 mm/h |
| Resumen | situación, resumen, cómo está | Resumen de la simulación |
| Fuera de alcance | mañana, pronóstico, va a llover | Aclara que no pronostica |

El orden importa: primero se revisa fuera de alcance y luego las intenciones específicas.

## 5. API de Claude como modo opcional

- Se usa el SDK oficial de Python (`anthropic`), con la llamada `client.messages.create` [6].
- La clave va en la variable `ANTHROPIC_API_KEY`, guardada en `.env`, que nunca se sube [6].
- Errores a capturar: `anthropic.APIConnectionError` (sin conexión o tiempo agotado) y `anthropic.APIStatusError` (respuesta de error) [6].
- Diseño de TAMYA: Claude solo reescribe el borrador ya verificado. Ante cualquier error se devuelve el borrador local.
- Propuesta para la fase 5: si la reescritura trae un número que no está en el borrador, descartarla.

## 6. Tipos de prueba

| Tipo | Qué comprueba | Ejemplo en TAMYA |
|---|---|---|
| Unitaria | Una función aislada | Índice 50 genera alerta preventiva |
| Integración | Varias partes juntas | Guardar una simulación registra alertas |
| Extremo a extremo | El flujo del usuario | Simular, guardar y comparar |
| Manual | Lo visual y la experiencia | Colores e íconos del mapa |
| Regresión | Que lo corregido no se rompa | Repetir pytest en cada Pull Request |

Un caso de prueba tiene identificador, precondición, pasos, resultado esperado, resultado obtenido y estado.

Valores límite de las alertas: 49,9 (sin alerta), 50 (preventiva), 74,9 (preventiva) y 75 (crítica).

## Fuentes

1. Secretaría de Gestión de Riesgos. Recomendaciones ante pronóstico de incremento de lluvias (2023). https://www.gestionderiesgos.gob.ec/de-acuerdo-a-la-informacion-de-la-direccion-de-monitoreo-de-eventos-adversos-de-la-sgr-existen-192-cantones-con-pronostico-de-afectacion-por-inundacion-alta-mientras-que-153-cantones-tendrian-prono/
2. Secretaría de Gestión de Riesgos. Campaña de prevención ante inundaciones en Los Ríos. https://www.gestionderiesgos.gob.ec/campana-de-prevencion-ante-inundaciones-inicio-en-los-rios/
3. Secretaría de Gestión de Riesgos. Acciones de prevención ante inundaciones en Puerto Francisco de Orellana. https://www.gestionderiesgos.gob.ec/acciones-de-prevencion-ante-inundaciones-en-puerto-francisco-de-orellana/
4. Open Data Institute. Common Alerting Protocol. https://theodi.org/standards-hub/data-standards/common-alerting-protocol-cap/
5. OASIS. Example Practices: CAP Elements 1.0. https://docs.oasis-open.org/emergency-adopt/cap-elements/v1.0/cnprd01/cap-elements-v1.0-cnprd01.html
6. Claude Platform Docs. Python SDK. https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python
