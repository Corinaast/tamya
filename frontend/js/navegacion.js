// Menú lateral (hamburguesa), secciones y botones flotantes · Responsable: Frontend y UX
import { emitir, escuchar } from "./estado.js";
import { refrescarTamano } from "./mapa.js";
import { $, $$ } from "./ui.js";

const raiz = document.documentElement;
const esMovil = () => window.matchMedia("(max-width: 860px)").matches;

// ---------------------------------------------------------------- menú lateral
function menuVisible() {
  return esMovil() ? raiz.classList.contains("menu-abierto") : !raiz.classList.contains("menu-colapsado");
}

function alternarMenu(forzar) {
  const mostrar = forzar ?? !menuVisible();
  if (esMovil()) {
    raiz.classList.toggle("menu-abierto", mostrar);
  } else {
    raiz.classList.toggle("menu-colapsado", !mostrar);
    try {
      localStorage.setItem("tamya-menu", mostrar ? "abierto" : "colapsado");
    } catch {
      /* sin almacenamiento */
    }
    setTimeout(() => { refrescarTamano(); window.dispatchEvent(new Event("resize")); }, 220);
  }
  $("#boton-menu").setAttribute("aria-expanded", String(mostrar));
}

// ---------------------------------------------------------------- secciones
export function irAVista(id) {
  if (!document.getElementById(id)) return;
  $$(".nav-item").forEach((b) => {
    const activa = b.dataset.vista === id;
    b.classList.toggle("activa", activa);
    if (activa) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $$(".vista").forEach((v) => { v.hidden = v.id !== id; });
  if (id === "vista-panel") refrescarTamano();
  if (esMovil()) alternarMenu(false);
  window.scrollTo({ top: 0 });
  emitir("vista:mostrada", id);
}

// ---------------------------------------------------------------- chat flotante
function alternarChat(forzar) {
  const panel = $("#chat-flotante");
  const abrir = forzar ?? panel.hidden;
  panel.hidden = !abrir;
  raiz.classList.toggle("chat-abierto", abrir);
  $("#boton-flotante-chat").setAttribute("aria-expanded", String(abrir));
  if (abrir) {
    $("#punto-chat").hidden = true;
    $("#pregunta").focus();
  }
}

export function iniciarNavegacion() {
  $("#boton-menu").setAttribute("aria-expanded", String(menuVisible()));
  $("#boton-menu").addEventListener("click", () => alternarMenu());
  $("#fondo-menu").addEventListener("click", () => alternarMenu(false));
  $$(".nav-item").forEach((b) => b.addEventListener("click", () => irAVista(b.dataset.vista)));
  $$("[data-ir]").forEach((b) => b.addEventListener("click", () => irAVista(b.dataset.ir)));

  $("#boton-flotante-chat").addEventListener("click", () => alternarChat());
  $("#boton-cerrar-chat").addEventListener("click", () => alternarChat(false));
  $("#boton-flotante-whatsapp").addEventListener("click", () => {
    irAVista("vista-whatsapp");
    $("#suscripcion-nombre").focus();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#chat-flotante").hidden) alternarChat(false);
  });

  escuchar("vista", irAVista);
  escuchar("preguntar", () => alternarChat(true));
  escuchar("resultado", (r) => {
    // un punto rojo en el botón del asistente cuando hay alertas que explicar
    if ($("#chat-flotante").hidden) $("#punto-chat").hidden = !r.alertas.length;
    const contador = $("#contador-alertas");
    contador.hidden = !r.alertas.length;
    contador.textContent = r.alertas.length;
  });
}
