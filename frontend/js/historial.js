// Historial de simulaciones y comparación de escenarios · Responsable: Backend y Simulación
/* global Chart */
import { api } from "./api.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, aviso, colorTema, confirmar, escaparHTML, insigniaNivel, numero } from "./ui.js";

let lista = [];
let graficoComparacion;
let graficoHistorial;

function describir(s) {
  return `#${s.id}${s.etiqueta ? " · " + s.etiqueta : ""} (${s.tipo_lluvia}, ${numero(s.intensidad_mm_h)} mm/h)`;
}

export async function recargarHistorial() {
  if (!estado.escenario) return;
  try {
    lista = await api.historial(estado.escenario.id);
  } catch (error) {
    aviso(`No se pudo cargar el historial: ${error.message}`, "error");
    return;
  }
  const cuerpo = $("#tabla-historial tbody");
  cuerpo.innerHTML = lista.length ? lista.map((s) => `
    <tr>
      <td>${s.id}</td>
      <td>${escaparHTML(s.creada_en)}</td>
      <td>${escaparHTML(s.etiqueta ?? "")}</td>
      <td>${escaparHTML(s.tipo_lluvia)} · ${numero(s.intensidad_mm_h)} mm/h · ${numero(s.duracion_h, 1)} h</td>
      <td class="numero">${Math.round(s.factor_drenaje * 100)} %</td>
      <td>${insigniaNivel(s.nivel_max)} ${numero(s.indice_max, 1)}</td>
      <td class="numero">${s.sectores_en_alerta}</td>
      <td><button class="boton-mini" data-ver="${s.id}">Ver</button>
          <button class="boton-mini" data-borrar="${s.id}">Eliminar</button></td>
    </tr>`).join("")
    : `<tr><td colspan="8" class="vacio">Aún no hay simulaciones guardadas en este escenario.</td></tr>`;

  const opciones = lista.map((s) => `<option value="${s.id}">${escaparHTML(describir(s))}</option>`).join("");
  $("#comparar-a").innerHTML = opciones;
  $("#comparar-b").innerHTML = opciones;
  if (lista.length >= 2) {
    $("#comparar-a").value = lista[1].id;
    $("#comparar-b").value = lista[0].id;
  }
  dibujarHistorial();
}

function dibujarHistorial() {
  const cronologico = [...lista].reverse();
  graficoHistorial.data.labels = cronologico.map((s) => `#${s.id}`);
  graficoHistorial.data.datasets = [{
    label: "Índice máximo",
    data: cronologico.map((s) => s.indice_max),
    borderColor: colorTema("--serie-1"),
    backgroundColor: colorTema("--serie-1"),
    borderWidth: 2,
    pointRadius: 4,
    tension: 0.2,
  }];
  graficoHistorial.update();
}

async function verSimulacion(id) {
  try {
    const resultado = await api.simulacion(id);
    emitir("parametros", resultado.parametros);
    estado.resultado = resultado;
    emitir("resultado", resultado);
    document.querySelector('[data-vista="vista-panel"]').click();
    aviso(`Simulación #${id} cargada en el panel.`);
  } catch (error) {
    aviso(error.message, "error");
  }
}

async function comparar() {
  const a = $("#comparar-a").value;
  const b = $("#comparar-b").value;
  if (!a || !b || a === b) {
    aviso("Elija dos simulaciones distintas.", "error");
    return;
  }
  try {
    const c = await api.comparar(a, b);
    const d = c.diferencias;
    const signo = (v, decimales = 1) => (v > 0 ? "+" : "") + numero(v, decimales);
    $("#resumen-comparacion").textContent =
      `B frente a A: índice promedio ${signo(d.indice_promedio)} puntos, índice máximo ${signo(d.indice_max)}, ` +
      `sectores en alerta ${signo(d.sectores_en_alerta, 0)} y población expuesta ${signo(d.poblacion_expuesta, 0)}.`;
    graficoComparacion.data.labels = c.sectores.map((s) => s.nombre);
    graficoComparacion.data.datasets = [
      { label: `A · #${c.a.id}`, data: c.sectores.map((s) => s.indice_a), backgroundColor: colorTema("--serie-1"), borderRadius: 4 },
      { label: `B · #${c.b.id}`, data: c.sectores.map((s) => s.indice_b), backgroundColor: colorTema("--serie-3"), borderRadius: 4 },
    ];
    graficoComparacion.update();
  } catch (error) {
    aviso(error.message, "error");
  }
}

export function iniciarHistorial() {
  graficoComparacion = new Chart($("#grafico-comparacion"), {
    type: "bar",
    data: { labels: [], datasets: [] },
    options: {
      scales: { y: { min: 0, max: 100, title: { display: true, text: "Índice de riesgo" } }, x: { grid: { display: false } } },
      plugins: { legend: { position: "bottom" } },
      datasets: { bar: { categoryPercentage: 0.7, barPercentage: 0.9 } },
    },
  });
  graficoHistorial = new Chart($("#grafico-historial"), {
    type: "line",
    data: { labels: [], datasets: [] },
    options: {
      scales: { y: { min: 0, max: 100, title: { display: true, text: "Índice máximo" } }, x: { grid: { display: false } } },
      plugins: { legend: { display: false } },
    },
  });

  $("#tabla-historial tbody").addEventListener("click", async (evento) => {
    const ver = evento.target.closest("[data-ver]");
    const borrar = evento.target.closest("[data-borrar]");
    if (ver) verSimulacion(ver.dataset.ver);
    if (borrar && await confirmar(`Se borrará la simulación #${borrar.dataset.borrar} y sus alertas. No se puede deshacer.`, { titulo: "¿Eliminar la simulación?" })) {
      try {
        await api.eliminarSimulacion(borrar.dataset.borrar);
        emitir("historial");
      } catch (error) {
        aviso(error.message, "error");
      }
    }
  });
  $("#boton-comparar").addEventListener("click", comparar);
  $("#boton-recargar-historial").addEventListener("click", recargarHistorial);

  escuchar("escenario", recargarHistorial);
  escuchar("historial", recargarHistorial);
  escuchar("tema", () => {
    dibujarHistorial();
    graficoComparacion.data.datasets.forEach((d, i) => {
      d.backgroundColor = colorTema(i === 0 ? "--serie-1" : "--serie-3");
    });
    graficoComparacion.update("none");
  });
}
