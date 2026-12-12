<div align="center">

# 💧 TAMYA

### Territorio, Agua, Monitoreo y Alerta

*Tamya* significa «lluvia» en kichwa.

**Simula una tormenta sobre la ciudad, muestra qué barrios se inundan y avisa a la gente antes de que el agua llegue.**

[![Pruebas](https://github.com/Corinaast/tamya/actions/workflows/ci.yml/badge.svg)](https://github.com/Corinaast/tamya/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-3D-000000?logo=threedotjs&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-mapas-199900?logo=leaflet&logoColor=white)
![Licencia](https://img.shields.io/badge/licencia-MIT-22d3ee)

[**Ver la página del proyecto**](https://corinaast.github.io/tamya/) · [Cómo ejecutarlo](#puesta-en-marcha-en-windows) · [Equipo](#equipo)

<img src="docs/img/vista_3d.gif" alt="Vista 3D de TAMYA: llueve sobre los sectores, el cauce crece y el agua sube en cada barrio" width="640">

*Vista 3D: cuatro horas de lluvia extrema sobre Santo Domingo. El cauce se desborda y el agua sube barrio por barrio.*

</div>

> **Aviso:** prototipo académico con datos demostrativos. TAMYA no es un servicio oficial de
> predicción meteorológica ni de gestión de emergencias. Ante una emergencia real llame al **ECU 911**.

## Qué hace diferente a TAMYA

| | |
|---|---|
| 🌧️ **Predice por barrio** | Calcula cuánta agua se acumula en cada sector, no solo si va a llover. |
| 🧮 **Explica su índice** | Cada riesgo de 0 a 100 dice qué factor pesa más: agua, drenaje, población o socavones. |
| 📲 **Avisa a la gente** | Convierte la alerta en un mensaje de WhatsApp, una tarjeta imprimible y un aviso de voz. |
| 🛰️ **Usa clima real** | Proyecta el pronóstico de las próximas 24 horas de Open-Meteo sobre la ciudad. |
| 🗺️ **Cubre todo el país** | Incluye las 208 ciudades del Ecuador con sus antecedentes de inundación. |

## Cómo funciona, paso a paso

### 1. Se elige la lluvia

Tres botones (moderada, intensa y extrema) o controles finos de intensidad, duración, drenaje y
humedad del suelo. Al pulsar **Simular**, el motor calcula siete horas de evento en cerca de un
milisegundo y el panel muestra el resultado: índice máximo, sectores en alerta, población expuesta
y nivel del cauce.

<img src="docs/img/panel.png" alt="Panel de control de TAMYA con los indicadores, el simulador de lluvia, el mapa y las alertas" width="900">

### 2. Se ve cómo se inunda la ciudad

El mapa (Leaflet y OpenStreetMap) pinta cada sector según la lámina de agua. La línea de tiempo
permite avanzar minuto a minuto y ver en qué momento se desborda el cauce.

<div align="center">
<img src="docs/img/mapa_inundacion.gif" alt="Mapa 2D: los sectores se oscurecen a medida que sube el agua" width="560">
</div>

### 3. Se mira en 3D

La misma simulación en una maqueta con Three.js: llueve con la intensidad de cada momento, el
cielo se oscurece y el agua sube dentro de cada sector. Cada etiqueta muestra el índice y los
centímetros de agua. Se puede girar y acercar con el ratón.

### 4. Se entiende el porqué

Cuatro gráficos acompañan al mapa: el crecimiento del agua por sector, el nivel del cauce frente a
su punto de desborde, la lluvia del evento y el índice de riesgo de cada sector.

<img src="docs/img/graficos.png" alt="Gráficos de nivel de agua, cauce, lluvia e índice de riesgo" width="900">

El índice combina la amenaza (agua) con la condición del sector (vulnerabilidad y exposición).
Desde 50 se emite una alerta preventiva y desde 75 una alerta crítica.

### 5. Se avisa a la comunidad

Cada alerta se convierte en un aviso listo para usar: se puede escuchar en voz alta, enviar por
WhatsApp, copiar o imprimir como tarjeta. Incluye el agua esperada, la hora crítica y qué hacer.

<img src="docs/img/aviso.png" alt="Tarjeta de alerta crítica con las medidas recomendadas y los botones para escuchar, enviar, copiar e imprimir" width="900">

### 6. Llega por WhatsApp

Cada persona se registra en su ciudad y recibe un solo mensaje con todos los sectores en alerta.
El envío es asistido: TAMYA escribe el mensaje y quien opera el sistema pulsa enviar. Los números
se muestran siempre ocultos.

<img src="docs/img/whatsapp.png" alt="Registro de celulares por ciudad y envío del aviso por WhatsApp" width="900">

### 7. Se conecta con el clima real

Con datos de Open-Meteo, TAMYA dice si va a llover hoy, **proyecta el pronóstico de las próximas
24 horas** sobre los sectores o **revive un día lluvioso real** del pasado.

<img src="docs/img/clima.png" alt="Clima actual, lluvia por hora de las próximas 24 horas y temperatura" width="900">

### 8. Conoce las 208 ciudades del Ecuador

Capitales y cabeceras cantonales con sus antecedentes de inundación según la Secretaría de Gestión
de Riesgos: inundaciones documentadas, emergencias por lluvias de 2024 y cantones expuestos a El Niño.

<img src="docs/img/ciudades.png" alt="Mapa del Ecuador con las ciudades y sus antecedentes de inundación" width="900">

### 9. Responde preguntas

El asistente explica las alertas con los datos de la simulación y cita de dónde sale cada cifra.
Funciona con un motor de reglas propio, sin internet ni claves, y no inventa datos.

<img src="docs/img/asistente.png" alt="Chat del asistente explicando por qué se generó una alerta" width="900">

## Un ejemplo con números

Lluvia extrema de 60 mm/h durante 4 horas sobre el escenario urbano de Santo Domingo:

| Resultado | Valor |
|---|---|
| Sectores en alerta | 6 de 8 (2 en alerta crítica) |
| Sector más afectado | La Hondonada, índice 82 de 100 y 113 cm de agua |
| Nivel máximo del cauce | 4,53 m (se desborda a los 3,0 m) |
| Momento crítico | 3 h 50 min después de empezar a llover |
| Población en sectores con alerta | 31.700 habitantes |

Los sectores, las poblaciones y los parámetros son demostrativos.

## Equipo

| Integrante | Cargo |
|---|---|
| Corina Acosta | Coordinadora general y líder de GIS y mapas |
| Yeiko Vélez | Líder de backend y motor de simulación |
| Diego Montesdeoca | Líder de frontend y experiencia de usuario |
| Christopher Villareal | Líder de alertas, asistente inteligente y pruebas |

## Tecnologías

HTML5, CSS3 y JavaScript (módulos ES) · Leaflet + OpenStreetMap · Chart.js · Three.js ·
Python 3.12 + FastAPI · SQLite · pytest · GitHub Actions. Asistente explicativo con motor
de reglas propio, sin internet ni claves. Clima real con la API libre de Open-Meteo, sin clave.
Leaflet, Chart.js y Three.js vienen en `frontend/vendor`, así el panel abre sin internet; solo
los mosaicos del mapa y el clima real necesitan conexión.

Estilo institucional con la fuente Inter, azul marino y cian para las acciones. Tema claro,
oscuro o automático con el botón de sol y luna, y la elección se recuerda. Menú lateral que se
oculta con el botón de hamburguesa, mapa como protagonista con las alertas a la derecha, asistente
en un chat flotante y acceso directo a las alertas por WhatsApp. Funciona en computadora, tableta
y celular sin desplazamiento horizontal. Cada panel dice si muestra una simulación, una referencia
o un dato real.

## Puesta en marcha en Windows

Desde Git Bash:

```bash
git clone https://github.com/Corinaast/tamya.git
cd tamya
powershell -ExecutionPolicy Bypass -File scripts/instalar.ps1
powershell -ExecutionPolicy Bypass -File scripts/iniciar.ps1
```

* Panel: <http://127.0.0.1:8000>
* Documentación interactiva de la API: <http://127.0.0.1:8000/docs>
* Pruebas: `powershell -ExecutionPolicy Bypass -File scripts/pruebas.ps1`

## Datos reales y límites honestos

| Qué | Fuente | Límite |
|---|---|---|
| Pronóstico de 24 horas | Open-Meteo, modelos meteorológicos (CC BY 4.0) | No es el pronóstico oficial del INAMHI |
| Días lluviosos pasados | Reanálisis ERA5 de Copernicus vía Open-Meteo | Celdas de unos 25 km que suavizan los aguaceros cortos |
| Alertas oficiales | Enlaces al INAMHI, la SGR y el ECU 911 | INAMHI y SGR no publican una API abierta de alertas: integrarla es la siguiente fase |
| WhatsApp | Enlaces wa.me con el aviso escrito | El envío automático necesita la API de WhatsApp Business |
| Chatbot Tamya | Contacto de WhatsApp con Baileys (carpeta `whatsapp-bot`) | Registra a quien le escribe y le envía las alertas; ver `whatsapp-bot/README.md` |
| Llamada de voz | Voz del navegador + Open-Meteo; Grok opcional con `XAI_API_KEY` | Tamya habla solo del clima en ciudades del Ecuador, para personas con baja visión |
| Alarma en la aplicación | Web Audio y notificaciones del navegador | Suena y avisa cuando un sector entra en alerta crítica |
| Ruta a lugar seguro | OSRM sobre OpenStreetMap | Trazado a pie hacia el sector con menos agua (punto de encuentro demostrativo) |
| Calle 360° y tránsito | Three.js | Recorrido a pie por una calle ilustrativa inundada, autos que frenan con el agua y socavones en 3D |
| Capacitaciones | Lecciones con lectura en voz alta | Qué hacer antes, durante y después de la lluvia, con una prueba corta |
| Ciudades | GeoNames (CC BY 4.0) y antecedentes de la SGR, Primicias y Teleamazonas | Antecedentes copiados a mano de esas fuentes; solo tres ciudades tienen sectores para simular |
| Sectores | Escenarios demostrativos con ubicación referencial | Nombres, poblaciones y parámetros ficticios |

## Estructura

```
tamya/
├── backend/            API FastAPI, motor de simulación y pruebas
│   ├── app/
│   │   ├── data/       escenarios.json y ciudades.json (generados) y medidas.json
│   │   ├── repos/      acceso a SQLite por módulo
│   │   ├── routers/    endpoints REST
│   │   ├── schemas/    contratos Pydantic
│   │   └── services/   simulación, riesgo, alertas, asistente, GIS
│   └── tests/
├── frontend/           panel web (HTML, CSS y módulos JS)
├── scripts/            instalar, iniciar, pruebas y generadores de escenarios y ciudades
├── docs/               créditos, plan de pruebas, bitácoras y evidencias
└── .github/            integración continua y plantillas
```

## Licencia y créditos

Código bajo licencia MIT (ver `LICENSE`). Datos de mapas © colaboradores de OpenStreetMap.
Los proyectos que inspiraron el diseño se reconocen en `docs/creditos.md`.
