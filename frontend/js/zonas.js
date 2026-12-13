// Notificaciones de zonas seguras dentro de la aplicación y en el chat de Tamya
// Responsable: Coordinación y GIS
// Zona segura: sector que en la simulación queda en nivel Bajo y con menos de 10 cm de agua.
// Es la misma regla que usa el asistente (backend/app/services/asistente.py).
import { emitir, escuchar, estado } from "./estado.js";
import { $, escaparHTML, numero } from "./ui.js";

const LAMINA_SEGURA_CM = 10;
const METROS_POR_MINUTO = 75;   // paso normal de una persona
let alertaPrevia = "";
let primerResultado = true;
let ocultar = null;
let origenRuta = null;

function metros(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function zonasSeguras(resultado = estado.resultado) {
  return (resultado?.sectores ?? [])
    .filter((s) => s.nivel === "bajo" && s.profundidad_max_cm < LAMINA_SEGURA_CM)
    .sort((a, b) => a.profundidad_max_cm - b.profundidad_max_cm || a.indice - b.indice);
}

// La zona segura más cercana a un sector: {sector, metros, minutos} o null si no hay ninguna
export function zonaSeguraCercana(origenId, resultado = estado.resultado) {
  const origen = resultado?.sectores.find((s) => s.sector_id === origenId);
  if (!origen) return null;
  let mejor = null;
  for (const s of zonasSeguras(resultado)) {
    if (s.sector_id === origenId) continue;
    const d = metros(origen.centroide, s.centroide);
    if (!mejor || d < mejor.metros) mejor = { sector: s, metros: d };
  }
  return mejor && { ...mejor, minutos: Math.max(1, Math.round(mejor.metros / METROS_POR_MINUTO)) };
}

const redondo = (m) => numero(Math.round(m / 10) * 10);

function cerrar() {
  $("#notificacion-zonas").hidden = true;
  clearTimeout(ocultar);
}

function notificar(resultado, enAlerta) {
  const seguras = zonasSeguras(resultado);
  const peor = enAlerta[0];
  const cercana = zonaSeguraCercana(peor.sector_id, resultado);
  const caja = $("#notificacion-zonas");
  const otros = enAlerta.length - 1;
  const quienes = `${peor.nombre}${otros > 0 ? ` y ${otros} sector${otros > 1 ? "es" : ""} más` : ""}`;
  let texto, paraChat;
  caja.classList.toggle("sin-zonas", !cercana);
  if (cercana) {
    $("#zonas-titulo").textContent = seguras.length === 1 ? "Hay 1 zona segura" : `Hay ${seguras.length} zonas seguras`;
    texto = `<strong>${escaparHTML(quienes)}</strong> en alerta. La zona segura más cercana a ${escaparHTML(peor.nombre)} es `
      + `<strong>${escaparHTML(cercana.sector.nombre)}</strong>, a unos ${redondo(cercana.metros)} m (${cercana.minutos} min a pie).`;
    paraChat = `Aviso de zonas seguras: ${quienes} en alerta con esta lluvia.\n`
      + seguras.slice(0, 4).map((s) => `• ${s.nombre}: ${numero(s.profundidad_max_cm)} cm de agua, índice ${numero(s.indice)}/100.`).join("\n")
      + `\nDesde ${peor.nombre} la más cercana es ${cercana.sector.nombre}, a unos ${redondo(cercana.metros)} m, cerca de ${cercana.minutos} min a pie. `
      + "Son sectores de la simulación, no albergues oficiales.";
  } else {
    const menos = [...resultado.sectores].sort((a, b) => a.profundidad_max_cm - b.profundidad_max_cm)[0];
    $("#zonas-titulo").textContent = "Sin zonas seguras con esta lluvia";
    texto = `<strong>${escaparHTML(quienes)}</strong> en alerta y ningún sector queda seco. El que menos agua recibe es `
      + `<strong>${escaparHTML(menos.nombre)}</strong> (${numero(menos.profundidad_max_cm)} cm). Suba a un lugar alto.`;
    paraChat = `Aviso de zonas seguras: ${quienes} en alerta y ningún sector queda como zona segura con esta lluvia. `
      + `El que menos agua recibe es ${menos.nombre} (${numero(menos.profundidad_max_cm)} cm). Suba a la planta alta o a un lugar elevado `
      + "y no cruce calles con corriente. Emergencias reales: ECU 911.";
  }
  $("#zonas-texto").innerHTML = texto;
  $("#zonas-ruta").hidden = !cercana;
  origenRuta = peor.sector_id;
  caja.hidden = false;
  caja.classList.remove("entrando");
  void caja.offsetWidth; // reinicia la animación
  caja.classList.add("entrando");
  clearTimeout(ocultar);
  ocultar = setTimeout(cerrar, 20000);
  emitir("tamya:dice", { texto: paraChat, fuentes: ["Simulación en pantalla", "Regla de zona segura: nivel Bajo y menos de 10 cm"] });
  if (document.hidden && window.Notification?.permission === "granted") {
    new Notification("TAMYA · Zonas seguras", { body: $("#zonas-texto").textContent, icon: "assets/logo.svg" });
  }
}

function revisar(resultado) {
  const enAlerta = resultado.sectores.filter((s) => s.indice >= 50).sort((a, b) => b.indice - a.indice);
  const firma = enAlerta.map((s) => s.sector_id).sort().join(",");
  const cambio = firma !== alertaPrevia;
  alertaPrevia = firma;
  // no se avisa al abrir la aplicación ni al cambiar de escenario, solo cuando una lluvia cambia las alertas
  if (primerResultado) { primerResultado = false; return; }
  if (!enAlerta.length) { cerrar(); return; }
  if (cambio) notificar(resultado, enAlerta);
}

export function iniciarZonas() {
  $("#zonas-cerrar").addEventListener("click", cerrar);
  $("#zonas-ruta").addEventListener("click", () => {
    cerrar();
    emitir("vista", "vista-panel");
    document.querySelector('[data-vista-mapa="2d"]')?.click();
    setTimeout(() => {
      emitir("ruta:segura", origenRuta);
      $("#mapa").scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
  });
  $("#zonas-preguntar").addEventListener("click", () => {
    cerrar();
    if ($("#chat-flotante").hidden) $("#boton-flotante-chat").click();
    emitir("preguntar", "¿Dónde hay zonas seguras?");
  });
  escuchar("escenario", () => { alertaPrevia = ""; primerResultado = true; cerrar(); });
  escuchar("resultado", revisar);
}
