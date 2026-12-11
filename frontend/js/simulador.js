// Simulador interactivo y línea de tiempo · Responsable: Frontend y UX
// El modo emergencia, la bitácora y la tabla de umbrales se agregan en la fase 5.
import { api } from "./api.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, $$, aviso, formatoTiempo, numero } from "./ui.js";

let presets = {};
let reproduccion = null;
let solicitudActual = 0;

// ---------------------------------------------------------------- controles
function leerControles() {
  const p = estado.parametros;
  p.intensidad_mm_h = Number($("#control-intensidad").value);
  p.duracion_h = Number($("#control-duracion").value);
  p.factor_drenaje = Number($("#control-drenaje").value) / 100;
  p.humedad_suelo = $("#control-humedad").value;
  p.patron = $("#control-patron").value;
}

function escribirControles() {
  const p = estado.parametros;
  $("#control-intensidad").value = p.intensidad_mm_h;
  $("#control-duracion").value = p.duracion_h;
  $("#control-drenaje").value = Math.round(p.factor_drenaje * 100);
  $("#control-humedad").value = p.humedad_suelo;
  $("#control-patron").value = p.patron;
  actualizarSalidas();
  $$("[data-preset]").forEach((b) => b.classList.toggle("activo", b.dataset.preset === p.tipo_lluvia));
  $("#descripcion-preset").textContent = presets[p.tipo_lluvia]?.descripcion ?? "Lluvia personalizada.";
}

function actualizarSalidas() {
  $("#salida-intensidad").textContent = `${$("#control-intensidad").value} mm/h`;
  $("#salida-duracion").textContent = `${$("#control-duracion").value} h`;
  $("#salida-drenaje").textContent = `${$("#control-drenaje").value} %`;
}

function aplicarPreset(nombre) {
  const preset = presets[nombre];
  if (!preset) return;
  Object.assign(estado.parametros, {
    tipo_lluvia: nombre,
    intensidad_mm_h: preset.intensidad_mm_h,
    duracion_h: preset.duracion_h,
  });
  escribirControles();
  simular();
}

function alCambiarControl() {
  leerControles();
  estado.parametros.tipo_lluvia = "personalizada";
  $$("[data-preset]").forEach((b) => b.classList.remove("activo"));
  $("#descripcion-preset").textContent = "Lluvia personalizada.";
  actualizarSalidas();
}

// ---------------------------------------------------------------- simulación
export async function simular() {
  if (!estado.parametros.escenario_id) return;
  const numeroSolicitud = ++solicitudActual;
  try {
    const resultado = await api.previsualizar(estado.parametros);
    if (numeroSolicitud !== solicitudActual) return; // llegó una respuesta más nueva
    publicar(resultado);
  } catch (error) {
    aviso(`No se pudo simular: ${error.message}`, "error");
  }
}

async function guardar() {
  leerControles();
  const etiqueta = $("#control-etiqueta").value.trim() || null;
  try {
    const resultado = await api.guardar({ ...estado.parametros, etiqueta });
    publicar(resultado);
    emitir("historial");
    $("#control-etiqueta").value = "";
    aviso(`Simulación #${resultado.id} guardada con ${resultado.alertas.length} alertas.`);
  } catch (error) {
    aviso(`No se pudo guardar: ${error.message}`, "error");
  }
}

function publicar(resultado) {
  estado.resultado = resultado;
  emitir("resultado", resultado);
}

// ---------------------------------------------------------------- línea de tiempo
function prepararLineaTiempo(resultado) {
  const minutos = resultado.series.minutos;
  const control = $("#control-tiempo");
  control.max = minutos.length - 1;
  // se ubica en el momento de mayor agua acumulada del escenario
  const totales = minutos.map((_, k) =>
    Object.values(resultado.series.profundidad_cm).reduce((suma, serie) => suma + serie[k], 0));
  const pico = totales.indexOf(Math.max(...totales));
  irAPaso(reproduccion ? Math.min(estado.pasoActual, minutos.length - 1) : pico);
}

function irAPaso(k) {
  const r = estado.resultado;
  if (!r) return;
  estado.pasoActual = k;
  $("#control-tiempo").value = k;
  $("#etiqueta-tiempo").textContent =
    `t = ${formatoTiempo(r.series.minutos[k])} · lluvia ${numero(r.series.lluvia_mm_h[k])} mm/h · ` +
    `cauce ${numero(r.series.nivel_cauce_m[k], 2)} m`;
  emitir("paso", k);
}

function alternarReproduccion() {
  const boton = $("#boton-reproducir");
  if (reproduccion) {
    clearInterval(reproduccion);
    reproduccion = null;
    boton.textContent = "▶";
    return;
  }
  if (!estado.resultado) return;
  emitir("capa", "agua"); // durante la reproducción se ve el nivel de agua
  if (estado.pasoActual >= Number($("#control-tiempo").max)) irAPaso(0);
  boton.textContent = "❚❚";
  reproduccion = setInterval(() => {
    const siguiente = estado.pasoActual + 1;
    if (siguiente > Number($("#control-tiempo").max)) {
      alternarReproduccion();
      return;
    }
    irAPaso(siguiente);
  }, 140);
}

// ---------------------------------------------------------------- inicio
export async function iniciarSimulador() {
  presets = await api.presets();
  escribirControles();

  $$("[data-preset]").forEach((b) => b.addEventListener("click", () => aplicarPreset(b.dataset.preset)));
  ["#control-intensidad", "#control-duracion", "#control-drenaje"].forEach((id) =>
    $(id).addEventListener("input", alCambiarControl));
  ["#control-humedad", "#control-patron"].forEach((id) => $(id).addEventListener("change", alCambiarControl));

  $("#boton-simular").addEventListener("click", () => { leerControles(); simular(); });
  $("#boton-guardar").addEventListener("click", guardar);
  $("#boton-reproducir").addEventListener("click", alternarReproduccion);
  $("#control-tiempo").addEventListener("input", (e) => irAPaso(Number(e.target.value)));

  escuchar("resultado", prepararLineaTiempo);
  escuchar("parametros", (p) => {
    Object.assign(estado.parametros, p);
    escribirControles();
  });
  escuchar("resimular", simular);
}
