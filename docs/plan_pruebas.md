# Plan de pruebas de TAMYA

Responsable: Christopher Villarreal (Alertas, IA y Pruebas).

## 1. Pruebas automáticas (pytest)
| Archivo | Responsable | Qué verifica |
|---|---|---|
| tests/test_simulador.py | Yeiko | Volumen del hietograma, niveles, monotonía, drenaje, rangos, socavones, umbrales |
| tests/test_geo_incidentes.py | Corina | Punto en polígono, distancias, GeoJSON, registro y rechazo de incidentes |
| tests/test_alertas_asistente.py | Christopher | Reglas de alerta, intenciones, respuestas con datos, flujo completo de la API |
| tests/test_avisos.py | Christopher | Aviso a la comunidad: voz, WhatsApp y tarjeta dicen que es simulación y citan al ECU 911; el aviso de ciudad junta todos los sectores en alerta |
| tests/test_clima.py | Yeiko | Pronóstico y días lluviosos sin internet (datos fijos), serie real por hora en el simulador y pronóstico de cualquier ciudad |
| tests/test_suscripciones.py | Christopher | Celulares de Ecuador, consentimiento, número oculto, registro por ciudad, duplicados, enlaces para toda la ciudad y migración de la tabla antigua |
| tests/test_ciudades.py | Corina | Catálogo de 24 provincias, búsqueda sin tildes, antecedentes con fuente y ciudad de cada escenario |

Comando: `scripts\pruebas.ps1`. Resultado esperado: 86 pruebas aprobadas.

## 2. Pruebas manuales del panel (casos)
| ID | Caso | Pasos | Resultado esperado | ¿Pasó? |
|---|---|---|---|---|
| CP-01 | Carga inicial | Abrir http://127.0.0.1:8000 | API conectada, mapa con 8 sectores, KPIs llenos | |
| CP-02 | Lluvia extrema | Pulsar «Extrema» | Al menos un sector Crítico y alerta crítica en el panel | |
| CP-03 | Modo emergencia | Activar el modo y pulsar «Lluvia +10» tres veces | La bitácora registra los sectores que suben de nivel | |
| CP-04 | Drenaje | Pulsar «Obstruir drenaje» | El índice de los sectores bajos aumenta | |
| CP-05 | Guardar | Escribir etiqueta y «Guardar en historial» | Aviso con número de simulación y alertas registradas | |
| CP-06 | Comparar | Guardar dos simulaciones y comparar en Historial | Gráfico A frente a B y resumen de diferencias | |
| CP-07 | Incidente | «+ Registrar incidente», clic en un sector, guardar | Marcador nuevo y aumento de vulnerabilidad del sector | |
| CP-08 | Incidente fuera | Registrar lejos de los sectores | Mensaje «fuera del área del escenario» | |
| CP-09 | Asistente | Preguntar «¿Por qué se generó la alerta?» | Respuesta con índice, factores y fuentes | |
| CP-10 | Fuera de alcance | Preguntar «¿Va a llover mañana?» | Aclara que no pronostica, remite a «Clima y pronóstico», al INAMHI y al ECU 911 | |
| CP-11 | Línea de tiempo | Pulsar ▶ | El mapa cambia a nivel de agua y avanza en el tiempo | |
| CP-12 | Umbrales | Pulsar «Calcular» | Tabla con lluvia mínima para Alto y Crítico | |
| CP-13 | Escenarios | Cambiar a «Ladera andina» | Mapa, gráficos y alertas cambian de escenario | |
| CP-14 | Sin API | Detener uvicorn y recargar | Indicador rojo y aviso para iniciar la API | |
| CP-15 | Tema | Pulsar el botón de sol, luego el de luna y recargar | Claro, oscuro y automático en ese orden; el oscuro cambia también gráficos, mapa y 3D; la elección se mantiene al recargar | |
| CP-16 | Menú | Pulsar la hamburguesa | El menú lateral queda solo con íconos; en celular se abre y se cierra encima | |
| CP-17 | Pronóstico | Abrir «Clima y pronóstico» y pulsar «Proyectar» | Banda azul «Proyección con el pronóstico real» y KPIs con la lluvia de Open-Meteo | |
| CP-18 | Día real | Elegir el día más lluvioso de la lista | Banda morada con la fecha y la lluvia del día | |
| CP-19 | Volver | Pulsar «Volver a lluvia simulada» | Banda gris y preset «Intensa» | |
| CP-20 | Sin internet | Desconectar la red y recargar | El panel abre; el chip dice «Clima sin conexión» y el simulador sigue | |
| CP-21 | Suscripción | Buscar «chone», registrar 0991234567 con consentimiento | Aparece como +593 99 *** 4567 en Chone, Manabí | |
| CP-22 | Número inválido | Registrar 022345678 | Mensaje «Ingrese un celular de Ecuador» | |
| CP-23 | Envío asistido | Registrar un celular en Santo Domingo, lluvia extrema y «Preparar mensajes» | Un solo mensaje con los 6 sectores en alerta y «Abrir WhatsApp» para cada persona de la ciudad | |
| CP-24 | Lluvia en 3D | Vista 3D y ▶ | Cae lluvia según la intensidad de cada momento y el cielo se oscurece | |
| CP-25 | Ciudades | Abrir «Ciudades del Ecuador» y marcar «Solo ciudades con antecedentes» | Mapa y lista solo con ciudades resaltadas; primero las de inundación documentada | |
| CP-26 | Ficha de ciudad | Elegir Chone | Antecedentes con fuentes enlazadas, pronóstico real de Open-Meteo y botón para registrar un celular | |
| CP-27 | Simular desde una ciudad | Elegir Babahoyo y pulsar «Simular lluvia en Babahoyo» | El panel cambia al escenario de llanura costera | |
| CP-28 | Confirmación | Pulsar «Dar de baja» y luego «Cancelar» | Aparece un diálogo; al cancelar la persona sigue registrada | |
| CP-29 | Celular | Abrir el panel con 390 píxeles de ancho | Sin barra de desplazamiento horizontal; el menú se abre encima con la hamburguesa | |

## 3. Registro de errores
Cada error se reporta como issue con la plantilla «Reporte de error» y se enlaza al PR que lo corrige.
