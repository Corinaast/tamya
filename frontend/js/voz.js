// Llamada de voz con Tamya (solo clima en Ecuador) · Responsable: Alertas, IA y Pruebas
// Pensada para personas con baja visión: se habla y se escucha, con letra grande en pantalla.
// Usa el reconocimiento y la síntesis de voz del navegador (Chrome y Edge). Donde no hay
// reconocimiento de voz, la pregunta se puede escribir y Tamya igual responde en voz alta.
import { api } from "./api.js";
import { estado } from "./estado.js";
import { $, escaparHTML } from "./ui.js";

const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
const sintesis = window.speechSynthesis;
const SALUDO = "Hola, soy Tamya. Dígame una ciudad del Ecuador y le cuento cómo está el clima.";

let enLlamada = false;
let microfonoActivo = true;
let reconocedor = null;
let hablando = false;
let reloj = null;
let segundos = 0;
let ciudadPanel = null;

function vozEspanol() {
  const voces = sintesis?.getVoices() ?? [];
  const preferidas = ["es-US", "es-MX", "es-419", "es-EC", "es-CO", "es-ES"];
  for (const idioma of preferidas) {
    const voz = voces.find((v) => v.lang.replace("_", "-") === idioma);
    if (voz) return voz;
  }
  return voces.find((v) => v.lang.startsWith("es")) ?? null;
}

function ponerEstado(clave, texto) {
  const caja = $("#llamada");
  caja.dataset.estado = clave;
  $("#llamada-estado").textContent = texto;
}

function anotar(quien, texto) {
  const guion = $("#llamada-guion");
  guion.insertAdjacentHTML("beforeend",
    `<p class="${quien}"><span>${quien === "tamya" ? "Tamya" : "Usted"}</span>${escaparHTML(texto)}</p>`);
  guion.scrollTop = guion.scrollHeight;
}

function decir(texto, alTerminar) {
  anotar("tamya", texto);
  if (!sintesis || !window.SpeechSynthesisUtterance) {
    alTerminar?.();
    return;
  }
  detenerEscucha();
  sintesis.cancel();
  const frase = new SpeechSynthesisUtterance(texto);
  const voz = vozEspanol();
  if (voz) frase.voice = voz;
  frase.lang = voz?.lang ?? "es-US";
  frase.rate = 0.98;
  hablando = true;
  ponerEstado("hablando", "Tamya está hablando…");
  let cerrado = false;
  const fin = () => {
    if (cerrado) return;
    cerrado = true;
    hablando = false;
    if (enLlamada) alTerminar?.();
  };
  frase.onend = fin;
  frase.onerror = fin;
  // Respaldo: algunos navegadores no avisan cuando terminan de hablar.
  setTimeout(fin, 2500 + texto.length * 90);
  sintesis.speak(frase);
}

function detenerEscucha() {
  try {
    reconocedor?.abort();
  } catch { /* ya estaba detenido */ }
}

function escuchar() {
  if (!enLlamada) return;
  if (!Reconocimiento || !microfonoActivo) {
    ponerEstado("espera", Reconocimiento ? "Micrófono en silencio. Escriba su pregunta o active el micrófono." : "Escriba su pregunta y pulse Enter.");
    return;
  }
  reconocedor = new Reconocimiento();
  reconocedor.lang = "es-EC";
  reconocedor.interimResults = true;
  reconocedor.maxAlternatives = 1;
  let final = "";
  reconocedor.onresult = (evento) => {
    let parcial = "";
    for (const r of evento.results) {
      if (r.isFinal) final += r[0].transcript;
      else parcial += r[0].transcript;
    }
    $("#llamada-estado").textContent = (final || parcial) ? `«${final || parcial}»` : "La escucho…";
  };
  reconocedor.onerror = (evento) => {
    if (evento.error === "not-allowed" || evento.error === "service-not-allowed") {
      microfonoActivo = false;
      pintarMicrofono();
      ponerEstado("espera", "El navegador no tiene permiso para usar el micrófono. Escriba su pregunta.");
    }
  };
  reconocedor.onend = () => {
    if (!enLlamada || hablando) return;
    if (final.trim()) preguntar(final.trim());
    else if (microfonoActivo) setTimeout(escuchar, 250); // sigue atenta, como en una llamada
  };
  ponerEstado("escuchando", "La escucho…");
  try {
    reconocedor.start();
  } catch { /* ya estaba escuchando */ }
}

async function preguntar(texto) {
  anotar("usted", texto);
  ponerEstado("pensando", "Consultando el clima…");
  try {
    const r = await api.consultarVoz({ pregunta: texto, ciudad_id: ciudadPanel });
    $("#llamada-modo").textContent = r.modo === "local" ? "Respuestas con datos de Open-Meteo" : "Respuestas con inteligencia artificial y datos de Open-Meteo";
    decir(r.respuesta, r.colgar ? colgar : escuchar);
  } catch (error) {
    decir("No pude conectarme con el servidor de TAMYA. Inténtelo de nuevo.", escuchar);
    console.error(error);
  }
}

function pintarMicrofono() {
  const boton = $("#llamada-microfono");
  boton.classList.toggle("apagado", !microfonoActivo);
  boton.setAttribute("aria-pressed", String(microfonoActivo));
  boton.querySelector("span").textContent = microfonoActivo ? "Silenciar" : "Activar micrófono";
}

async function llamar() {
  if (enLlamada) return;
  enLlamada = true;
  segundos = 0;
  microfonoActivo = Boolean(Reconocimiento);
  $("#llamada-guion").innerHTML = "";
  $("#llamada-tiempo").textContent = "00:00";
  $("#llamada").hidden = false;
  document.documentElement.classList.add("en-llamada");
  pintarMicrofono();
  $("#llamada-microfono").hidden = !Reconocimiento;
  ponerEstado("hablando", "Conectando…");
  reloj = setInterval(() => {
    segundos += 1;
    $("#llamada-tiempo").textContent =
      `${String(Math.floor(segundos / 60)).padStart(2, "0")}:${String(segundos % 60).padStart(2, "0")}`;
  }, 1000);
  ciudadPanel = (estado.ciudades ?? []).find((c) => c.escenario_id === estado.escenario?.id)?.id ?? null;
  decir(SALUDO, escuchar);
  $("#llamada-colgar").focus();
}

function colgar() {
  if (!enLlamada) return;
  enLlamada = false;
  hablando = false;
  clearInterval(reloj);
  detenerEscucha();
  sintesis?.cancel();
  $("#llamada").hidden = true;
  document.documentElement.classList.remove("en-llamada");
  $("#boton-flotante-voz").focus();
}

export function iniciarVoz() {
  sintesis?.getVoices(); // algunos navegadores cargan las voces al primer pedido
  $("#boton-flotante-voz").addEventListener("click", llamar);
  $("#llamada-colgar").addEventListener("click", colgar);
  $("#llamada-microfono").addEventListener("click", () => {
    microfonoActivo = !microfonoActivo;
    pintarMicrofono();
    if (microfonoActivo && !hablando) escuchar();
    else detenerEscucha();
  });
  $("#llamada-form").addEventListener("submit", (evento) => {
    evento.preventDefault();
    const campo = $("#llamada-texto");
    const texto = campo.value.trim();
    if (texto.length < 2) return;
    campo.value = "";
    detenerEscucha();
    sintesis?.cancel();
    hablando = false;
    preguntar(texto);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && enLlamada) colgar(); });
}
