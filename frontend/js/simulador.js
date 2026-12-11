// Simulador interactivo, modo emergencia, bitácora y línea de tiempo · Responsable: Frontend y UX
import { api } from "./api.js";
import { NIVELES } from "./config.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, $$, aviso, conCarga, escaparHTML, formatoTiempo, numero } from "./ui.js";

let presets = {};
let temporizador = null;
let reproduccion = null;
let anterior = null; // resultado previo, para detectar cambios de nivel
let solicitudActual = 0;
const ORDEN = { bajo: 0, moderado: 1, alto: 2, critico: 3 };

// ---------------------------------------------------------------- controles
function leerControles() {
  const p = estado.parametros;
  p.intensidad_mm_h = Number($("#control-intensidad").value);
  p.duracion_h = Number($("#control-duracion").value);
  p.factor_drenaje = Number($("#control-drenaje").value) / 100;
  p.humedad_suelo = $("#control-humedad").value;
  p.patron = $("#control-patron").value;
}

// Al tocar un control se vuelve a la lluvia inventada: la serie real deja de usarse
function usarLluviaSimulada() {
  estado.parametros.origen_lluvia = "simulada";
  estado.parametros.lluvia_horaria_mm_h = null;
  estado.descripcionLluvia = null;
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
  $("#descripcion-preset").textContent = p.lluvia_horaria_mm_h
    ? "Lluvia real de Open-Meteo. Los controles muestran la hora más fuerte y cuántas horas dura la serie; al moverlos se vuelve a la lluvia simulada."
    : presets[p.tipo_lluvia]?.descripcion ?? "Lluvia personalizada.";
}

function actualizarSalidas() {
  $("#salida-intensidad").textContent = `${$("#control-intensidad").value} mm/h`;
  $("#salida-duracion").textContent = `${$("#control-duracion").value} h`;
  $("#salida-drenaje").textContent = `${$("#control-drenaje").value} %`;
}

function aplicarPreset(nombre) {
  const preset = presets[nombre];
  if (!preset) return;
  usarLluviaSimulada();
  Object.assign(estado.parametros, {
    tipo_lluvia: nombre,
    intensidad_mm_h: preset.intensidad_mm_h,
    duracion_h: preset.duracion_h,
  });
  escribirControles();
  registrarCambio(`Tipo de lluvia: ${nombre}`);
  simular();
}

function alCambiarControl() {
  leerControles();
  usarLluviaSimulada();
  estado.parametros.tipo_lluvia = "personalizada";
  $$("[data-preset]").forEach((b) => b.classList.remove("activo"));
  $("#descripcion-preset").textContent = "Lluvia personalizada.";
  actualizarSalidas();
  if (estado.modoEmergencia) {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      registrarCambio(descripcionParametros());
      simular();
    }, 250);
  }
}

function descripcionParametros() {
  const p = estado.parametros;
  return `Lluvia ${p.intensidad_mm_h} mm/h por ${p.duracion_h} h, drenaje ${Math.round(p.factor_drenaje * 100)} %, suelo ${p.humedad_suelo}`;
}

function accionEmergencia(accion) {
  const intensidad = $("#control-intensidad");
  const drenaje = $("#control-drenaje");
  const cambios = {
    "lluvia+": () => { intensidad.value = Math.min(150, Number(intensidad.value) + 10); },
    "lluvia-": () => { intensidad.value = Math.max(0, Number(intensidad.value) - 10); },
    "drenaje-": () => { drenaje.value = Math.max(10, Number(drenaje.value) - 20); },
    "drenaje+": () => { drenaje.value = Math.min(200, Number(drenaje.value) + 20); },
  };
  cambios[accion]?.();
  alCambiarControl();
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
  if (estado.modoEmergencia && anterior && anterior.escenario_id === resultado.escenario_id) {
    compararNiveles(anterior, resultado);
  }
  anterior = resultado;
  estado.resultado = resultado;
  emitir("resultado", resultado);
}

// ---------------------------------------------------------------- bitácora
function agregarBitacora(html) {
  const lista = $("#bitacora");
  lista.querySelector(".vacio")?.remove();
  const item = document.createElement("li");
  const hora = new Date().toLocaleTimeString("es-EC");
  item.innerHTML = `<span class="hora">${hora}</span>${html}`;
  lista.prepend(item);
}

function registrarCambio(texto) {
  if (estado.modoEmergencia) agregarBitacora(`<strong>Cambio:</strong> ${escaparHTML(texto)}`);
}

function compararNiveles(antes, despues) {
  const previos = Object.fromEntries(antes.sectores.map((s) => [s.sector_id, s]));
  let hubo = false;
  for (const s of despues.sectores) {
    const p = previos[s.sector_id];
    if (!p || p.nivel === s.nivel) continue;
    hubo = true;
    const sube = ORDEN[s.nivel] > ORDEN[p.nivel];
    agregarBitacora(
      `<span class="${sube ? "sube" : "baja"}">${sube ? "▲" : "▼"}</span> ${escaparHTML(s.nombre)} pasó de ` +
      `${NIVELES[p.nivel].etiqueta} a <strong>${NIVELES[s.nivel].etiqueta}</strong> ` +
      `(${numero(p.indice)} a ${numero(s.indice)})`);
  }
  if (!hubo) agregarBitacora("Sin cambios de nivel en los sectores.");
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

// ---------------------------------------------------------------- umbrales
async function calcularUmbrales() {
  const cuerpo = $("#tabla-umbrales tbody");
  cuerpo.innerHTML = `<tr><td colspan="3" class="vacio">Calculando...</td></tr>`;
  try {
    const filas = await api.umbrales(estado.parametros);
    const texto = (v) => (v === null ? "No llega (más de 150)" : `${v} mm/h`);
    cuerpo.innerHTML = filas.map((f) => `
      <tr><td>${escaparHTML(f.nombre)}</td>
      <td class="numero">${texto(f.umbral_alto_mm_h)}</td>
      <td class="numero">${texto(f.umbral_critico_mm_h)}</td></tr>`).join("");
  } catch (error) {
    cuerpo.innerHTML = `<tr><td colspan="3" class="vacio">${escaparHTML(error.message)}</td></tr>`;
  }
}

// ---------------------------------------------------------------- inicio
export async function iniciarSimulador() {
  presets = await api.presets();
  escribirControles();

  $$("[data-preset]").forEach((b) => b.addEventListener("click", () => aplicarPreset(b.dataset.preset)));
  ["#control-intensidad", "#control-duracion", "#control-drenaje"].forEach((id) =>
    $(id).addEventListener("input", alCambiarControl));
  ["#control-humedad", "#control-patron"].forEach((id) => $(id).addEventListener("change", alCambiarControl));

  $("#control-emergencia").addEventListener("change", (e) => {
    estado.modoEmergencia = e.target.checked;
    $("#panel-simulador").classList.toggle("emergencia-activa", estado.modoEmergencia);
    agregarBitacora(estado.modoEmergencia ? "<strong>Modo emergencia activado.</strong>" : "Modo emergencia desactivado.");
    if (estado.modoEmergencia) anterior = estado.resultado;
  });
  $("#acciones-emergencia").addEventListener("click", (e) => {
    const boton = e.target.closest("[data-accion]");
    if (boton) accionEmergencia(boton.dataset.accion);
  });

  $("#boton-simular").addEventListener("click", (e) => { leerControles(); conCarga(e.currentTarget, simular); });
  $("#boton-guardar").addEventListener("click", (e) => conCarga(e.currentTarget, guardar));
  $("#boton-umbrales").addEventListener("click", calcularUmbrales);
  $("#boton-limpiar-bitacora").addEventListener("click", () => {
    $("#bitacora").innerHTML = `<li class="vacio">Bitácora vacía.</li>`;
  });
  $("#boton-reproducir").addEventListener("click", alternarReproduccion);
  $("#control-tiempo").addEventListener("input", (e) => irAPaso(Number(e.target.value)));

  escuchar("resultado", prepararLineaTiempo);
  escuchar("parametros", (p) => {
    Object.assign(estado.parametros, p);
    // una simulación antigua del historial no trae estos campos
    estado.parametros.origen_lluvia = p.origen_lluvia ?? "simulada";
    estado.parametros.lluvia_horaria_mm_h = p.lluvia_horaria_mm_h ?? null;
    estado.descripcionLluvia = null; // quien emite lluvia real la describe después
    escribirControles();
  });
  escuchar("lluvia:simulada", () => aplicarPreset("intensa"));
  escuchar("escenario", () => {
    anterior = null;
    $("#tabla-umbrales tbody").innerHTML = `<tr><td colspan="3" class="vacio">Pulse «Calcular»</td></tr>`;
  });
  escuchar("resimular", simular);
}
