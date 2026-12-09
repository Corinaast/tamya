// Punto de entrada del frontend · Responsable: Frontend y UX (integración con Coordinación)
// Fase 3: conexión con la API, información del sistema y escenarios. Los módulos visuales llegan en la fase 4.
import { api } from "./api.js";
import { emitir, estado } from "./estado.js";
import { $, $$, aviso, escaparHTML, iniciarUI } from "./ui.js";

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
  } catch (error) {
    aviso(`No se pudo cargar el escenario: ${error.message}`, "error");
  }
}

async function iniciar() {
  iniciarPestanas();
  iniciarUI();
  if (!(await comprobarApi())) return;

  await cargarInformacion();

  const escenarios = await api.escenarios();
  const selector = $("#selector-escenario");
  selector.innerHTML = escenarios
    .map((e) => `<option value="${e.id}">${escaparHTML(e.nombre)} · ${escaparHTML(e.region)}</option>`).join("");
  selector.addEventListener("change", () => cargarEscenario(selector.value));
  await cargarEscenario(escenarios[0].id);
}

iniciar();
