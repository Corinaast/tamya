// Punto de entrada del frontend · Responsable: Frontend y UX (integración con Coordinación)
// Fase 5: se suma el asistente. La fase 6 cierra la integración.
import { api } from "./api.js";
import { iniciarAlertas } from "./alertas.js";
import { iniciarAsistente } from "./asistente.js";
import { emitir, estado } from "./estado.js";
import { iniciarGraficos } from "./graficos.js";
import { iniciarHistorial } from "./historial.js";
import { iniciarIncidentes } from "./incidentes.js";
import { iniciarMapa } from "./mapa.js";
import { iniciarSimulador, simular } from "./simulador.js";
import { $, $$, aviso, escaparHTML, iniciarUI } from "./ui.js";
import { iniciarVista3D } from "./vista3d.js";

function iniciarPestanas() {
  $$(".pestana").forEach((boton) => boton.addEventListener("click", () => {
    $$(".pestana").forEach((b) => b.classList.toggle("activa", b === boton));
    $$(".vista").forEach((v) => { v.hidden = v.id !== boton.dataset.vista; });
  }));
}

async function comprobarApi() {
  const indicador = $("#estado-api");
  try {
    await api.salud();
    indicador.className = "estado-api ok";
    indicador.textContent = "● API conectada";
    return true;
  } catch {
    indicador.className = "estado-api error";
    indicador.textContent = "● API sin conexión";
    aviso("No hay conexión con la API. Inicie la API con uvicorn y recargue la página.", "error");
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
  iniciarPestanas();
  iniciarUI();
  iniciarGraficos();
  iniciarMapa();
  iniciarVista3D();
  iniciarAlertas();
  iniciarIncidentes();
  iniciarHistorial();
  if (!(await comprobarApi())) return;

  await Promise.all([iniciarSimulador(), iniciarAsistente(), cargarInformacion()]);

  const escenarios = await api.escenarios();
  const selector = $("#selector-escenario");
  selector.innerHTML = escenarios
    .map((e) => `<option value="${e.id}">${escaparHTML(e.nombre)} · ${escaparHTML(e.region)}</option>`).join("");
  selector.addEventListener("change", () => cargarEscenario(selector.value));
  await cargarEscenario(escenarios[0].id);
}

iniciar();
