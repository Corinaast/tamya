# TAMYA · Territorio, Agua, Monitoreo y Alerta

> *Tamya* significa «lluvia» en kichwa.

Prototipo universitario de **simulación de inundaciones, evaluación de riesgo y alerta temprana**,
100 % software. Simula lluvias moderadas, intensas y extremas sobre escenarios urbanos
demostrativos, estima el crecimiento del agua en cada sector, calcula un índice de riesgo
explicable, genera alertas preventivas y críticas, registra socavones e incidentes y ofrece un
asistente que explica sus resultados sin inventar datos. Además muestra los sectores en una vista 3D
con lluvia animada y prepara avisos para la comunidad: voz, mensaje para WhatsApp y tarjeta imprimible.

Con datos reales de clima (Open-Meteo) puede **proyectar el pronóstico de las próximas 24 horas** o
**revivir un día lluvioso real** sobre el escenario. Incluye las **208 ciudades del Ecuador**
(capitales y cabeceras cantonales) con sus antecedentes de inundación según la Secretaría de
Gestión de Riesgos. Cada persona se registra en su ciudad y recibe por WhatsApp un solo aviso con
todos los sectores en alerta, con envío asistido: TAMYA arma el mensaje y quien opera el sistema
lo envía.

> **Aviso:** prototipo académico con datos demostrativos. TAMYA no es un servicio oficial de
> predicción meteorológica ni de gestión de emergencias. Ante una emergencia real llame al **ECU 911**.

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
