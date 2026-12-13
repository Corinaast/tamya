// Punto de entrada del frontend · Responsable: Frontend y UX (integración con Coordinación)
import { api } from "./api.js";
import { iniciarAlarma } from "./alarma.js";
import { iniciarAlertas } from "./alertas.js";
import { iniciarAsistente } from "./asistente.js";
import { iniciarCalle360 } from "./calle360.js";
import { iniciarCapacitaciones } from "./capacitaciones.js";
import { iniciarCiudad3D } from "./ciudad3d.js";
import { iniciarCiudades } from "./ciudades.js";
import { iniciarClima } from "./clima.js";
import { aplicarPreferencias, escenarioInicial, iniciarConfiguracion, lluviaInicial } from "./configuracion.js";
import { emitir, estado } from "./estado.js";
import { iniciarEstadisticas } from "./estadisticas.js";
import { iniciarGraficos } from "./graficos.js";
import { iniciarHistorial } from "./historial.js";
import { iniciarCasosReales } from "./casos_reales.js";
import { iniciarIncidentes } from "./incidentes.js";
import { iniciarInicio } from "./inicio.js";
import { iniciarMapa } from "./mapa.js";
import { iniciarNavegacion } from "./navegacion.js";
import { iniciarReportes } from "./reportes.js";
import { iniciarRuta } from "./ruta.js";
import { iniciarSimulador, simular } from "./simulador.js";
import { iniciarSuscripciones } from "./suscripciones.js";
import { iniciarTema } from "./tema.js";
import { iniciarTerreno3D } from "./terreno3d.js";
import { iniciarTransito } from "./transito.js";
import { $, aviso, escaparHTML, iniciarUI } from "./ui.js";
import { iniciarVista3D } from "./vista3d.js";
import { iniciarVoz } from "./voz.js";
import { iniciarZonas } from "./zonas.js";

async function comprobarApi() {
  const indicador = $("#estado-api");
  try {
    await api.salud();
    indicador.className = "estado-api ok";
    indicador.textContent = "Conectado";
    return true;
  } catch {
    indicador.className = "estado-api error";
    indicador.textContent = "Sin conexión";
    aviso("No hay conexión con la API. Ejecute scripts/iniciar.ps1 y recargue la página.", "error");
    return false;
  }
}

async function cargarInformacion() {
  const info = await api.info();
  $("#texto-aviso").textContent = info.aviso;
  $("#lista-equipo").innerHTML = info.equipo
    .map((m) => `<li>${escaparHTML(m.nombre)}<span>${escaparHTML(m.cargo)}</span></li>`).join("");
}

async function cargarEscenario(id) {
  try {
    estado.escenario = await api.escenario(id);
    estado.parametros.escenario_id = id;
    estado.resultado = null;
    estado.sectorSeleccionado = null;
    emitir("escenario", estado.escenario);
    await simular();
  } catch (error) {
    aviso(`No se pudo cargar el escenario: ${error.message}`, "error");
  }
}

async function iniciar() {
  iniciarTema();
  iniciarNavegacion();
  iniciarUI();
  iniciarGraficos();
  iniciarMapa();
  iniciarVista3D();
  iniciarAlertas();
  iniciarIncidentes();
  iniciarCasosReales();
  iniciarHistorial();
  iniciarClima();
  iniciarSuscripciones();
  iniciarInicio();
  iniciarRuta();
  iniciarTransito();
  iniciarAlarma();
  iniciarCalle360();
  iniciarCapacitaciones();
  iniciarVoz();
  iniciarTerreno3D();
  iniciarCiudad3D();
  iniciarEstadisticas();
  iniciarReportes();
  iniciarZonas();
  if (!(await comprobarApi())) return;

  await Promise.all([iniciarSimulador(), iniciarAsistente(), cargarInformacion(), iniciarCiudades()]);

  const escenarios = await api.escenarios();
  const selector = $("#selector-escenario");
  selector.innerHTML = escenarios
    .map((e) => `<option value="${e.id}">${escaparHTML(e.nombre)} · ${escaparHTML(e.region)}</option>`).join("");
  selector.addEventListener("change", () => cargarEscenario(selector.value));
  iniciarConfiguracion(escenarios);
  const inicial = escenarioInicial(escenarios);
  selector.value = inicial;
  aplicarPreferencias();
  await cargarEscenario(inicial);
  const lluvia = lluviaInicial();
  if (lluvia && lluvia !== "intensa") document.querySelector(`[data-preset="${lluvia}"]`)?.click();
}

iniciar();
