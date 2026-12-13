// Configuración: preferencias guardadas en este navegador y estado del sistema
// Responsable: Frontend y UX
// No hay cuentas de usuario: cada navegador recuerda sus propias preferencias en localStorage.
import { api } from "./api.js";
import { escuchar } from "./estado.js";
import { ponerTema } from "./tema.js";
import { $, $$, aviso, confirmar, escaparHTML, numero } from "./ui.js";

const CLAVE = "tamya-config";
const POR_DEFECTO = { escenario: "", lluvia: "", base: "satelite", riesgos: true, nubes: false };
let preferencias = { ...POR_DEFECTO };

function leer() {
  try {
    return { ...POR_DEFECTO, ...JSON.parse(localStorage.getItem(CLAVE) ?? "{}") };
  } catch {
    return { ...POR_DEFECTO };
  }
}

function guardar(cambios) {
  Object.assign(preferencias, cambios);
  try {
    localStorage.setItem(CLAVE, JSON.stringify(preferencias));
  } catch { /* sin almacenamiento: dura hasta recargar */ }
}

const temaGuardado = () => {
  try { return localStorage.getItem("tamya-tema") ?? "claro"; } catch { return "claro"; }
};

// ---------------------------------------------------------------- aplicar al abrir
export function escenarioInicial(escenarios) {
  return escenarios.some((e) => e.id === preferencias.escenario) ? preferencias.escenario : escenarios[0].id;
}

// Deja el mapa de Inicio con las capas elegidas (usa los mismos botones que la persona)
export function aplicarPreferencias() {
  if (preferencias.base !== "satelite") $(`[data-base="${preferencias.base}"]`)?.click();
  const riesgos = $("#chip-riesgos");
  if ((riesgos.getAttribute("aria-pressed") === "true") !== preferencias.riesgos) riesgos.click();
  const nubes = $("#chip-nubes");
  if ((nubes.getAttribute("aria-pressed") === "true") !== preferencias.nubes) nubes.click();
}

// ---------------------------------------------------------------- pestañas
function mostrarPestana(nombre) {
  $$("[data-pestana]").forEach((b) => {
    const activa = b.dataset.pestana === nombre;
    b.classList.toggle("activo", activa);
    b.setAttribute("aria-selected", String(activa));
  });
  $$("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== nombre; });
  if (nombre === "sistema") pintarSistema();
}

function pintarControles() {
  const tema = temaGuardado();
  $$("[data-tema-config]").forEach((b) => b.classList.toggle("activo", b.dataset.temaConfig === tema));
  $("#config-escenario").value = preferencias.escenario;
  $("#config-lluvia").value = preferencias.lluvia;
  $$('[name="config-base"]').forEach((r) => { r.checked = r.value === preferencias.base; });
  $("#config-riesgos").checked = preferencias.riesgos;
  $("#config-nubes").checked = preferencias.nubes;
  $("#config-alarma").checked = $("#boton-alarma").getAttribute("aria-pressed") === "true";
  pintarNotificaciones();
}

function pintarNotificaciones() {
  const permiso = window.Notification?.permission;
  const textos = {
    granted: "Permitidas: el navegador avisa de una alerta crítica aunque TAMYA esté en otra pestaña.",
    denied: "Bloqueadas en este navegador. Se cambian desde el candado de la barra de direcciones.",
    default: "Aún no se ha dado permiso.",
  };
  $("#config-notificaciones-estado").textContent = textos[permiso] ?? "Este navegador no admite notificaciones.";
  $("#config-notificaciones").hidden = permiso !== "default";
}

async function pintarSistema() {
  const caja = $("#config-sistema");
  const fila = (nombre, valor, ok) => `<div><dt>${nombre}</dt><dd>${ok === undefined ? "" : `<i class="punto ${ok ? "ok" : "mal"}"></i>`}${valor}</dd></div>`;
  caja.innerHTML = fila("Estado", "Consultando…");
  const [salud, info, bot, voz, totales] = await Promise.allSettled([
    api.salud(), api.info(), api.estadoBotWhatsApp(), api.vozInfo(), api.estadisticas(),
  ]);
  const valor = (r) => (r.status === "fulfilled" ? r.value : null);
  const s = valor(salud), i = valor(info), b = valor(bot), v = valor(voz), t = valor(totales);
  const modosVoz = { groq: "Con IA (Groq)", grok: "Con IA (xAI)", local: "Reglas locales, sin IA" };
  caja.innerHTML = [
    fila("Servidor", s ? "En línea" : "Sin conexión", Boolean(s)),
    fila("Versión", escaparHTML(s?.version ?? "—")),
    fila("Base de datos", t ? "Conectada (SQLite local)" : "Sin respuesta", Boolean(t)),
    fila("Simulaciones guardadas", t ? numero(t.simulaciones_total) : "—"),
    fila("Incidentes registrados", t ? numero(t.incidentes_total) : "—"),
    fila("Chatbot de WhatsApp", b?.conectado ? "Conectado" : "Apagado", Boolean(b?.conectado)),
    fila("Asistente de voz", escaparHTML(modosVoz[v?.modo] ?? v?.modo ?? "—")),
    fila("Asistente del panel", escaparHTML(i?.ia_modo ?? "—")),
    fila("Mapas y relieve", "Esri, NASA GIBS, Terrain Tiles y OpenStreetMap, sin clave"),
    fila("Clima real", "Open-Meteo, sin clave"),
  ].join("");
}

export function iniciarConfiguracion(escenarios) {
  $("#config-escenario").innerHTML = `<option value="">El primero de la lista</option>`
    + escenarios.map((e) => `<option value="${e.id}">${escaparHTML(e.nombre)}</option>`).join("");
  pintarControles();

  $$("[data-pestana]").forEach((b) => b.addEventListener("click", () => mostrarPestana(b.dataset.pestana)));
  $$("[data-tema-config]").forEach((b) => b.addEventListener("click", () => {
    ponerTema(b.dataset.temaConfig);
    pintarControles();
  }));
  $("#boton-tema").addEventListener("click", () => setTimeout(pintarControles));
  $("#boton-alarma").addEventListener("click", () => setTimeout(pintarControles));

  $("#config-escenario").addEventListener("change", (e) => {
    guardar({ escenario: e.target.value });
    aviso("Guardado. Se aplicará la próxima vez que abra TAMYA.");
  });
  $("#config-lluvia").addEventListener("change", (e) => {
    guardar({ lluvia: e.target.value });
    aviso("Guardado. Se aplicará la próxima vez que abra TAMYA.");
  });
  $$('[name="config-base"]').forEach((r) => r.addEventListener("change", () => {
    guardar({ base: r.value });
    $(`[data-base="${r.value}"]`)?.click();
  }));
  $("#config-riesgos").addEventListener("change", (e) => { guardar({ riesgos: e.target.checked }); aplicarPreferencias(); });
  $("#config-nubes").addEventListener("change", (e) => { guardar({ nubes: e.target.checked }); aplicarPreferencias(); });
  $("#config-alarma").addEventListener("change", (e) => {
    if (($("#boton-alarma").getAttribute("aria-pressed") === "true") !== e.target.checked) $("#boton-alarma").click();
  });
  $("#config-notificaciones").addEventListener("click", async () => {
    await window.Notification?.requestPermission().catch(() => {});
    pintarNotificaciones();
  });
  $("#config-actualizar").addEventListener("click", pintarSistema);
  $("#config-restablecer").addEventListener("click", async () => {
    if (!(await confirmar("Se borran el tema, la zona inicial, la lluvia inicial y las capas guardadas en este navegador. No se borra ningún dato del sistema.",
      { titulo: "¿Restablecer las preferencias?", accion: "Restablecer" }))) return;
    try { localStorage.removeItem(CLAVE); } catch { /* nada que borrar */ }
    preferencias = { ...POR_DEFECTO };
    ponerTema("claro");
    aplicarPreferencias();
    if ($("#chip-riesgos").getAttribute("aria-pressed") !== "true") $("#chip-riesgos").click();
    $('[data-base="satelite"]')?.click();
    pintarControles();
    aviso("Preferencias restablecidas.");
  });

  escuchar("vista:mostrada", (id) => {
    if (id !== "vista-configuracion") return;
    pintarControles();
    if (!$('[data-panel="sistema"]').hidden) pintarSistema();
  });
  api.info().then((info) => {
    $("#config-equipo tbody").innerHTML = info.equipo
      .map((m) => `<tr><td>${escaparHTML(m.nombre)}</td><td>${escaparHTML(m.cargo)}</td></tr>`).join("");
  }).catch(() => {});
}

// Lluvia con la que se hace la primera simulación (si la persona eligió una)
export function lluviaInicial() {
  return preferencias.lluvia;
}

preferencias = leer();
