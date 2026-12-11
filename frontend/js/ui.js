// Utilidades de interfaz, indicadores y tabla de prioridades · Responsable: Frontend y UX
import { NIVELES } from "./config.js";
import { emitir, escuchar, estado } from "./estado.js";

export const $ = (selector, raiz = document) => raiz.querySelector(selector);
export const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];

export function escaparHTML(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

// Lee un color del tema activo (variables de css/variables.css)
export function colorTema(variable) {
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
}

export function numero(valor, decimales = 0) {
  return Number(valor).toLocaleString("es-EC", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

export function formatoTiempo(minutos) {
  const h = Math.floor(minutos / 60);
  const m = String(Math.round(minutos % 60)).padStart(2, "0");
  return `${h} h ${m} min`;
}

export function insigniaNivel(nivel) {
  const n = NIVELES[nivel] ?? NIVELES.bajo;
  return `<span class="nivel nivel-${nivel}">${n.icono} ${n.etiqueta}</span>`;
}

// Diálogo de confirmación accesible antes de borrar algo. Devuelve true si la persona acepta.
export function confirmar(texto, { titulo = "¿Confirmar?", accion = "Eliminar" } = {}) {
  const dialogo = $("#dialogo-confirmar");
  $("#confirmar-titulo").textContent = titulo;
  $("#confirmar-texto").textContent = texto;
  $("#confirmar-aceptar").textContent = accion;
  dialogo.returnValue = "";
  dialogo.showModal();
  return new Promise((resolver) => {
    dialogo.addEventListener("close", () => resolver(dialogo.returnValue === "si"), { once: true });
  });
}

// Muestra un indicador de carga en un botón mientras dura la tarea
export async function conCarga(boton, tarea) {
  boton.classList.add("cargando");
  boton.setAttribute("aria-busy", "true");
  try {
    return await tarea();
  } finally {
    boton.classList.remove("cargando");
    boton.removeAttribute("aria-busy");
  }
}

export function aviso(texto, tipo = "info") {
  const caja = document.createElement("div");
  caja.className = `aviso-flotante ${tipo}`;
  caja.textContent = texto;
  $("#avisos").append(caja);
  setTimeout(() => caja.remove(), 4500);
}

function ponerKpi(id, valor, detalleHTML) {
  $(`#${id} .kpi-valor`).textContent = valor;
  $(`#${id} .kpi-detalle`).innerHTML = detalleHTML;
}

export function actualizarKpis(resultado) {
  const r = resultado.resumen;
  ponerKpi("kpi-indice", numero(r.indice_max), `${insigniaNivel(r.nivel_max)} ${escaparHTML(r.sector_mas_critico)}`);
  ponerKpi("kpi-alerta", `${r.sectores_en_alerta} / ${r.total_sectores}`, "Sectores con índice de 50 o más");
  ponerKpi("kpi-poblacion", numero(r.poblacion_expuesta), "Habitantes en sectores con alerta");
  const desborde = r.desborde
    ? `<span class="nivel nivel-critico">■ Desborde</span> a las ${formatoTiempo(r.minuto_pico_cauce)}`
    : `Desborde a ${numero(r.nivel_desborde_m, 2)} m`;
  ponerKpi("kpi-cauce", `${numero(r.nivel_cauce_max_m, 2)} m`, desborde);
  const p = resultado.parametros;
  const real = (p.origen_lluvia ?? "simulada") !== "simulada";
  const etiqueta = $("#etiqueta-dato-lluvia");
  etiqueta.className = `etiqueta-dato ${real ? "real" : ""}`;
  etiqueta.textContent = real ? "Dato real · Open-Meteo" : "Simulación";
  ponerKpi("kpi-lluvia", `${numero(r.lluvia_acumulada_mm)} mm`, real
    ? `Datos reales: ${numero(p.duracion_h)} h, máximo ${numero(p.intensidad_mm_h, 1)} mm/h`
    : `${numero(p.intensidad_mm_h)} mm/h durante ${numero(p.duracion_h, 1)} h`);
}

export function renderPrioridades(resultado) {
  const cuerpo = $("#tabla-prioridades tbody");
  cuerpo.innerHTML = resultado.sectores.map((s) => `
    <tr data-sector="${s.sector_id}" class="${s.sector_id === estado.sectorSeleccionado ? "seleccionada" : ""}">
      <td>${s.prioridad}</td>
      <td>${escaparHTML(s.nombre)}</td>
      <td>${insigniaNivel(s.nivel)}</td>
      <td class="numero">${numero(s.indice, 1)}</td>
      <td class="numero">${numero(s.profundidad_max_cm)} cm</td>
      <td class="numero">${numero(s.poblacion)}</td>
      <td>${escaparHTML(s.factores_amenaza[0].nombre)}</td>
    </tr>`).join("");
}

export function iniciarUI() {
  escuchar("resultado", (resultado) => {
    actualizarKpis(resultado);
    renderPrioridades(resultado);
  });
  escuchar("sector", (id) => {
    $$("#tabla-prioridades tbody tr").forEach((fila) =>
      fila.classList.toggle("seleccionada", fila.dataset.sector === id));
  });
  $("#tabla-prioridades tbody").addEventListener("click", (evento) => {
    const fila = evento.target.closest("tr[data-sector]");
    if (fila) {
      estado.sectorSeleccionado = fila.dataset.sector;
      emitir("sector", fila.dataset.sector);
    }
  });
}
