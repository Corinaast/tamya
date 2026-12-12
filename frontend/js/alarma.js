// Notificación con sonido de alarma dentro de la aplicación · Responsable: Alertas, IA y Pruebas
// Suena cuando un sector entra en alerta crítica. El sonido se genera en el navegador (Web Audio),
// sin archivos. El botón de la campana lo activa o lo silencia y la elección queda guardada.
import { emitir, escuchar } from "./estado.js";
import { $, escaparHTML, numero } from "./ui.js";

const CLAVE = "tamya-alarma";
let activa = true;
let audio = null;
let criticosPrevios = new Set();
let primerResultado = true;
let forzar = false;
let ocultar = null;

function leerPreferencia() {
  try {
    return localStorage.getItem(CLAVE) !== "silencio";
  } catch {
    return true;
  }
}

function contexto() {
  const Clase = window.AudioContext || window.webkitAudioContext;
  if (!Clase) return null;
  audio ??= new Clase();
  if (audio.state === "suspended") audio.resume().catch(() => {});
  return audio;
}

// Sirena de dos tonos: tres repeticiones de unos 0,9 s.
export function sonarAlarma() {
  const ctx = contexto();
  if (!ctx || ctx.state !== "running") return false;
  const salida = ctx.createGain();
  salida.gain.value = 0.16;
  salida.connect(ctx.destination);
  const inicio = ctx.currentTime + 0.02;
  for (let i = 0; i < 6; i += 1) {
    const oscilador = ctx.createOscillator();
    const volumen = ctx.createGain();
    const t = inicio + i * 0.45;
    oscilador.type = "square";
    oscilador.frequency.setValueAtTime(i % 2 ? 660 : 880, t);
    volumen.gain.setValueAtTime(0.0001, t);
    volumen.gain.exponentialRampToValueAtTime(1, t + 0.03);
    volumen.gain.setValueAtTime(1, t + 0.33);
    volumen.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    oscilador.connect(volumen).connect(salida);
    oscilador.start(t);
    oscilador.stop(t + 0.44);
  }
  return true;
}

function pintarBoton() {
  const boton = $("#boton-alarma");
  boton.classList.toggle("silenciada", !activa);
  boton.setAttribute("aria-pressed", String(activa));
  const texto = activa ? "Alarma sonora activada. Pulse para silenciar" : "Alarma silenciada. Pulse para activar";
  boton.setAttribute("aria-label", texto);
  boton.title = texto;
}

function cerrar() {
  $("#notificacion-alarma").hidden = true;
  clearTimeout(ocultar);
}

function mostrar(criticos) {
  const caja = $("#notificacion-alarma");
  const peor = criticos[0];
  const otros = criticos.length - 1;
  $("#alarma-titulo").textContent = criticos.length === 1 ? "Alerta crítica" : `Alerta crítica en ${criticos.length} sectores`;
  $("#alarma-texto").innerHTML =
    `<strong>${escaparHTML(peor.nombre)}</strong>: índice ${numero(peor.indice)}/100 y hasta ${numero(peor.profundidad_max_cm)} cm de agua` +
    (otros > 0 ? `, y ${otros} sector${otros > 1 ? "es" : ""} más.` : ".");
  caja.hidden = false;
  caja.classList.remove("entrando");
  void caja.offsetWidth; // reinicia la animación
  caja.classList.add("entrando");
  clearTimeout(ocultar);
  ocultar = setTimeout(cerrar, 15000);

  if (activa) {
    sonarAlarma();
    navigator.vibrate?.([300, 150, 300, 150, 300]);
    if (document.hidden && window.Notification?.permission === "granted") {
      new Notification("TAMYA · Alerta crítica", {
        body: `${peor.nombre}: hasta ${numero(peor.profundidad_max_cm)} cm de agua (simulación).`,
        icon: "assets/logo.svg",
      });
    }
  }
}

function revisar(resultado) {
  const criticos = resultado.sectores.filter((s) => s.nivel === "critico").sort((a, b) => b.indice - a.indice);
  const ids = new Set(criticos.map((s) => s.sector_id));
  const nuevos = criticos.filter((s) => !criticosPrevios.has(s.sector_id));
  const avisar = criticos.length && (forzar || (!primerResultado && nuevos.length));
  criticosPrevios = ids;
  primerResultado = false;
  forzar = false;
  if (avisar) mostrar(criticos);
  else if (!criticos.length) cerrar();
}

export function iniciarAlarma() {
  activa = leerPreferencia();
  pintarBoton();

  $("#boton-alarma").addEventListener("click", () => {
    activa = !activa;
    try {
      localStorage.setItem(CLAVE, activa ? "sonido" : "silencio");
    } catch { /* sin almacenamiento */ }
    pintarBoton();
    if (activa) {
      sonarAlarma(); // prueba corta para que la persona sepa cómo suena
      if (window.Notification?.permission === "default") Notification.requestPermission().catch(() => {});
    }
  });
  $("#alarma-cerrar").addEventListener("click", cerrar);
  $("#alarma-ver").addEventListener("click", () => {
    cerrar();
    emitir("vista", "vista-panel");
    $(".panel-alertas")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  // Los navegadores solo dejan sonar después de un gesto de la persona.
  document.addEventListener("pointerdown", contexto, { once: true });
  // Al pulsar «Simular» la alarma suena aunque los sectores críticos sean los mismos.
  $("#boton-simular").addEventListener("click", () => { contexto(); forzar = true; });
  $$presets().forEach((b) => b.addEventListener("click", () => { forzar = true; }));

  escuchar("escenario", () => { criticosPrevios = new Set(); primerResultado = true; cerrar(); });
  escuchar("resultado", revisar);
}

function $$presets() {
  return [...document.querySelectorAll("[data-preset]")];
}
