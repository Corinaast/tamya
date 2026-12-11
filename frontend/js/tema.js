// Tema claro, oscuro o automático con el botón de sol y luna · Responsable: Frontend y UX
// "auto" sigue la preferencia del sistema operativo y cambia solo si el sistema cambia.
// La elección se guarda en el navegador (localStorage) y se aplica antes de dibujar la página.
import { emitir } from "./estado.js";
import { $ } from "./ui.js";

const CLAVE = "tamya-tema";
const ORDEN = ["claro", "oscuro", "auto"];
const NOMBRES = { claro: "claro", oscuro: "oscuro", auto: "automático (sigue al sistema)" };
const ICONOS = { claro: "#i-sol", oscuro: "#i-luna", auto: "#i-auto" };
const sistemaOscuro = window.matchMedia("(prefers-color-scheme: dark)");

let eleccion = "claro";

function leerEleccion() {
  try {
    const guardada = localStorage.getItem(CLAVE);
    return ORDEN.includes(guardada) ? guardada : "claro";
  } catch {
    return "claro";
  }
}

export function temaActual() {
  return document.documentElement.dataset.tema === "oscuro" ? "oscuro" : "claro";
}

function aplicar() {
  const oscuro = eleccion === "oscuro" || (eleccion === "auto" && sistemaOscuro.matches);
  const antes = temaActual();
  if (oscuro) document.documentElement.dataset.tema = "oscuro";
  else delete document.documentElement.dataset.tema;
  pintarBoton();
  if (temaActual() !== antes) emitir("tema", temaActual());
}

function pintarBoton() {
  const boton = $("#boton-tema");
  const siguiente = ORDEN[(ORDEN.indexOf(eleccion) + 1) % ORDEN.length];
  boton.querySelector("use").setAttribute("href", ICONOS[eleccion]);
  boton.setAttribute("aria-label", `Tema ${NOMBRES[eleccion]}. Pulse para cambiar a ${NOMBRES[siguiente]}`);
  boton.title = `Tema ${NOMBRES[eleccion]} · siguiente: ${NOMBRES[siguiente]}`;
}

export function ponerTema(tema) {
  eleccion = ORDEN.includes(tema) ? tema : "claro";
  try {
    localStorage.setItem(CLAVE, eleccion);
  } catch {
    /* el navegador no deja guardar: el tema dura hasta recargar */
  }
  aplicar();
}

export function iniciarTema() {
  eleccion = leerEleccion();
  aplicar();
  $("#boton-tema").addEventListener("click", () => ponerTema(ORDEN[(ORDEN.indexOf(eleccion) + 1) % ORDEN.length]));
  sistemaOscuro.addEventListener("change", () => { if (eleccion === "auto") aplicar(); });
}
