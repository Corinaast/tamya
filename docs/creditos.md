# Créditos, licencias e inspiración

TAMYA no copia código de ningún proyecto externo. Los repositorios siguientes se estudiaron como
referencia técnica y funcional; de cada uno se tomaron ideas que luego se implementaron desde cero.

| Proyecto | Licencia verificada | Qué se tomó como idea | Cómo se respeta |
|---|---|---|---|
| [ItziModel/itzi](https://github.com/ItziModel/itzi) | GPL-2.0 | Simulación dinámica con series de tiempo, interacción drenaje y desborde, balance de masa | Solo conceptos. Copiar su código obligaría a publicar TAMYA bajo GPL |
| [OpenSourceCollective/flood_risk](https://github.com/OpenSourceCollective/flood_risk) (Axum AI) | Sin archivo LICENSE | Índice compuesto 0 a 1 con pesos configurables, recálculo en vivo con controles | Sin licencia no hay permiso de reutilizar código, solo ideas |
| [gaur-avvv/Flood-Prediction-Early-Warning](https://github.com/gaur-avvv/Flood-Prediction-Early-Warning) (Bio-SentinelX) | MIT | API FastAPI, niveles de riesgo graduados, puntaje de preparación por zona, respaldo con datos sintéticos | Se podría reutilizar con atribución, pero se reescribió |
| [munazzaghazali7-hash/FloodSense](https://github.com/munazzaghazali7-hash/FloodSense) | Sin archivo LICENSE | Panel con Leaflet y Chart.js, motor de reglas reemplazable por aprendizaje automático | Solo ideas |
| [chandanvudala/FloodGuardian](https://github.com/chandanvudala/FloodGuardian) | Sin archivo LICENSE | Explicación de cada factor, mensajes de alerta en lenguaje sencillo sin alucinaciones, barra de escenarios | Solo ideas |
| [yashgamit20/edge-flood-early-warning-system](https://github.com/yashgamit20/edge-flood-early-warning-system) (EWS-001) | El README muestra MIT, pero el repositorio no incluye archivo LICENSE | Velocidad de subida del agua, humedad previa del suelo, estados de alerta | Solo ideas. Se reemplaza el hardware por simulación |

Licencias verificadas el 8 de diciembre de 2026 con la API de GitHub.

## Bibliotecas y datos

* Leaflet 1.9.4, licencia BSD-2-Clause. Se incluye en `frontend/vendor/leaflet`.
* Chart.js 4.4.4, licencia MIT. Se incluye en `frontend/vendor/chartjs`.
* Three.js r160, licencia MIT. Se incluye en `frontend/vendor/three`.
  Las tres bibliotecas van dentro del proyecto con su archivo de licencia para que el panel
  funcione sin internet.
* Fuente Inter 4, licencia SIL Open Font License 1.1. Se incluye en `frontend/vendor/inter`.
* Íconos de la interfaz dibujados con la geometría de Feather Icons, licencia MIT.
* Clima: Open-Meteo (<https://open-meteo.com>), datos con licencia CC BY 4.0. El pronóstico
  combina modelos meteorológicos y el histórico usa el reanálisis ERA5 de Copernicus. TAMYA cita
  la fuente en el panel y no presenta estos datos como oficiales.
* Fuentes oficiales enlazadas, sin copiar sus datos: INAMHI (servicios.inamhi.gob.ec y datos
  abiertos), Secretaría de Gestión de Riesgos (gestionderiesgos.gob.ec) y ECU 911.
* Ciudades: coordenadas y población de GeoNames (<https://download.geonames.org/export/dump/>),
  licencia CC BY 4.0, descargadas el 9 de diciembre de 2026.
* Antecedentes de inundación de las ciudades, copiados a mano y citados en el panel:
  * Secretaría Nacional de Gestión de Riesgos, SitRep No. 73, Lluvias del 29 de enero al 5 de
    mayo de 2024: inundaciones por provincia, cantones con COE activado y eventos de Chone,
    El Coca, Quito y Eloy Alfaro.
    <https://www.gestionderiesgos.gob.ec/wp-content/uploads/2024/05/SitRep-No-73-Lluvias-29012024-al-05052024.pdf>
  * Primicias, 18 de marzo de 2026, «Chone y Babahoyo, las poblaciones que históricamente siguen
    siendo las más afectadas por las lluvias», con datos de la SGR de 2016 a 2025.
    <https://www.primicias.ec/sociedad/chone-babahoyo-ecuador-lluvias-inundaciones-evolucion-historica-afectados-118295/>
  * Teleamazonas, 27 de mayo de 2026, «El Niño pone en alerta a Ecuador: 143 cantones y 491
    parroquias están en zonas vulnerables», con la lista de la SGR.
    <https://www.teleamazonas.com/actualidad/noticias/ecuador/nino-2026-parroquias-cantones-provincias-vulnerables-ecuador/>
* FastAPI, Pydantic y Uvicorn, licencias MIT y BSD.
* Teselas y datos de mapa © colaboradores de OpenStreetMap, licencia ODbL. Uso respetando la
  política de teselas de OpenStreetMap: tráfico bajo, atribución visible y sin descargas masivas.
