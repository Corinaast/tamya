// Ciudades del Ecuador con sus antecedentes de inundación · Responsable: Coordinación y GIS
//
// Muestra las capitales y cabeceras cantonales de las 24 provincias en un mapa y en una lista
// con filtros. Las ciudades con antecedentes se resaltan con color, ícono y texto. Al elegir una
// se ve su historial con fuentes, el pronóstico real de Open-Meteo y las acciones disponibles.
/* global L */
import { api } from "./api.js";
import { ANTECEDENTES } from "./config.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, escaparHTML, numero } from "./ui.js";

const ATRIBUCION = '&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const ECUADOR_CONTINENTAL = [[-5.05, -81.1], [1.45, -75.2]];
const PRIORIDAD = { ninguno: 0, susceptible: 1, emergencia_2024: 2, documentada: 3 };

let mapa = null;
let capa = null;
let fuentes = {};
let elegida = null;
let ultimoPronostico = null;
let personasPorCiudad = {};
const porId = new Map();

export const sinTildes = (texto) => String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function claveAntecedente(ciudad) {
  return ciudad.antecedentes?.nivel ?? (ciudad.susceptible_nino_2026 ? "susceptible" : "ninguno");
}

export const conAntecedentes = (ciudad) => claveAntecedente(ciudad) !== "ninguno";

export function insigniaAntecedente(ciudad) {
  const clave = claveAntecedente(ciudad);
  const a = ANTECEDENTES[clave];
  return `<span class="antecedente ${clave}">${a.icono} ${escaparHTML(a.etiqueta)}</span>`;
}

function filtradas() {
  const texto = sinTildes($("#buscar-ciudades").value.trim());
  const provincia = $("#filtro-provincia").value;
  const solo = $("#filtro-solo-antecedentes").checked;
  return (estado.ciudades ?? []).filter((c) =>
    (!provincia || c.provincia === provincia)
    && (!solo || conAntecedentes(c))
    && (!texto || sinTildes(`${c.nombre} ${c.canton} ${c.provincia}`).includes(texto)));
}

// ---------------------------------------------------------------- mapa
function crearMapa() {
  mapa = L.map("mapa-ciudades", { zoomControl: true, minZoom: 5 });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18, attribution: ATRIBUCION, className: "tiles-base",
  }).addTo(mapa);
  L.control.scale({ imperial: false }).addTo(mapa);
  const leyenda = L.control({ position: "bottomright" });
  leyenda.onAdd = () => {
    const caja = L.DomUtil.create("div", "leyenda-mapa");
    caja.innerHTML = "<strong>Antecedentes</strong><br>" + Object.values(ANTECEDENTES)
      .map((a) => `<i style="background:${a.color};border-radius:50%"></i>${a.icono} ${a.etiqueta}`).join("<br>");
    return caja;
  };
  leyenda.addTo(mapa);
  capa = L.layerGroup().addTo(mapa);
  mapa.fitBounds(ECUADOR_CONTINENTAL);
  dibujarMapa(filtradas());
  // el contenedor termina de medir su alto después de mostrarse la vista
  setTimeout(() => { mapa.invalidateSize(); if (!elegida) mapa.fitBounds(ECUADOR_CONTINENTAL); }, 80);
}

function dibujarMapa(lista) {
  if (!capa) return;
  capa.clearLayers();
  // las destacadas se dibujan al final para que queden encima
  [...lista].sort((a, b) => PRIORIDAD[claveAntecedente(a)] - PRIORIDAD[claveAntecedente(b)]).forEach((c) => {
    const clave = claveAntecedente(c);
    const a = ANTECEDENTES[clave];
    const marcador = L.circleMarker([c.lat, c.lng], {
      radius: (c.capital ? 3 : 0) + (clave === "ninguno" ? 4 : 6),
      color: c.id === elegida?.id ? "#0b1728" : "#ffffff",
      weight: c.id === elegida?.id ? 3 : 1.5,
      fillColor: a.color,
      fillOpacity: 0.92,
    });
    marcador.bindTooltip(`<strong>${escaparHTML(c.nombre)}</strong> · ${escaparHTML(c.provincia)}<br>${a.icono} ${escaparHTML(a.etiqueta)}`);
    marcador.on("click", () => elegir(c.id, false));
    marcador.addTo(capa);
  });
}

// ---------------------------------------------------------------- lista y filtros
function pintarLista() {
  const lista = filtradas();
  $("#conteo-ciudades").textContent = `${lista.length} de ${estado.ciudades.length} ciudades`;
  $("#lista-ciudades").innerHTML = lista.length
    ? lista.map((c) => `
      <li><button type="button" class="item-ciudad" data-ciudad="${escaparHTML(c.id)}" aria-pressed="${c.id === elegida?.id}">
        <strong>${escaparHTML(c.nombre)}</strong>${insigniaAntecedente(c)}
        <span>${escaparHTML(c.canton !== c.nombre ? `Cantón ${c.canton} · ` : "")}${escaparHTML(c.provincia)}${c.escenario_id ? " · con escenario de simulación" : ""}</span>
      </button></li>`).join("")
    : `<li class="vacio">Ninguna ciudad coincide con la búsqueda. Pruebe sin tildes o quite el filtro de provincia.</li>`;
  dibujarMapa(lista);
}

// ---------------------------------------------------------------- ficha de la ciudad
function bloqueAntecedentes(c) {
  const lineas = c.antecedentes?.detalle ?? [];
  const citadas = [...(c.antecedentes?.fuentes ?? [])];
  if (c.susceptible_nino_2026 && !citadas.includes("sgr-nino-2026")) citadas.push("sgr-nino-2026");
  if (!citadas.includes("sgr-2024")) citadas.push("sgr-2024");
  const enlaces = citadas.map((id) => fuentes[id]).filter(Boolean)
    .map((f) => `<a href="${escaparHTML(f.url)}" target="_blank" rel="noopener noreferrer">${escaparHTML(f.institucion)}</a>`);
  return `
    <h4>Antecedentes <span class="etiqueta-dato referencia">Referencia</span></h4>
    <ul>
      ${lineas.map((l) => `<li>${escaparHTML(l)}</li>`).join("")
        || "<li>Las fuentes consultadas no registran una inundación en este cantón. Eso no quiere decir que no tenga riesgo.</li>"}
      ${c.susceptible_nino_2026 ? "<li>La SGR lo ubica entre los cantones más expuestos a El Niño 2026 por inundaciones y movimientos en masa.</li>" : ""}
      <li>La provincia de ${escaparHTML(c.provincia)} registró ${numero(c.inundaciones_provincia_2024)} inundaciones en la temporada de lluvias de 2024.</li>
    </ul>
    <p class="ficha-fuentes">Fuentes: ${enlaces.join(" · ")}</p>`;
}

function bloquePronostico(c, pronostico) {
  let cuerpo;
  if (!pronostico) cuerpo = `<p class="vacio">Consultando Open-Meteo…</p>`;
  else if (pronostico.error) cuerpo = `<p class="vacio">No se pudo consultar el clima real: ${escaparHTML(pronostico.error)}</p>`;
  else {
    const { actual, resumen } = pronostico;
    cuerpo = `
      <p class="clima-temperatura">${numero(actual.temperatura_c, 1)} °C</p>
      <p class="clima-descripcion">${escaparHTML(actual.descripcion)} · humedad ${actual.humedad_pct} %</p>
      <div class="clima-respuesta ${resumen.llovera ? "llovera" : ""}">
        <strong>${resumen.llovera ? "Se espera lluvia" : "Sin lluvia importante"}</strong>${escaparHTML(resumen.texto)}
      </div>
      <p class="fuente-datos">Open-Meteo (CC BY 4.0) en las coordenadas de ${escaparHTML(c.nombre)}. No es un dato oficial del INAMHI.</p>`;
  }
  return `<h4>Pronóstico 24 horas <span class="etiqueta-dato real">Dato real</span></h4>${cuerpo}`;
}

function bloqueAcciones(c) {
  const personas = personasPorCiudad[c.id] ?? 0;
  return `
    <h4>Avisos por WhatsApp</h4>
    <p>${personas === 1 ? "1 persona registrada" : `${numero(personas)} personas registradas`} en ${escaparHTML(c.nombre)}.
       Reciben un solo aviso con todos los sectores en alerta de la ciudad.</p>
    <div class="ficha-acciones">
      <button type="button" class="boton whatsapp" data-accion-ciudad="registrar">Registrar un celular aquí</button>
      ${c.escenario_id
        ? `<button type="button" class="boton primario" data-accion-ciudad="simular">Simular lluvia en ${escaparHTML(c.nombre)}</button>`
        : `<p class="ayuda">Esta ciudad aún no tiene sectores para simular. En la siguiente fase se cargarán sus barrios desde el catastro municipal.</p>`}
    </div>`;
}

function pintarFicha(c, pronostico) {
  ultimoPronostico = pronostico;
  $("#ficha-ciudad").innerHTML = `
    <div class="ficha-cabecera">
      <h3>${escaparHTML(c.nombre)}</h3>
      <span class="ficha-provincia">${escaparHTML(c.canton !== c.nombre ? `Cantón ${c.canton}, ` : "")}${escaparHTML(c.provincia)}${c.capital ? " · capital de provincia" : ""}</span>
      ${insigniaAntecedente(c)}
      ${c.poblacion ? `<span class="insignia">${numero(c.poblacion)} habitantes según GeoNames</span>` : ""}
    </div>
    <div class="ficha-columnas">
      <div>${bloqueAntecedentes(c)}</div>
      <div>${bloquePronostico(c, pronostico)}</div>
      <div>${bloqueAcciones(c)}</div>
    </div>`;
}

async function elegir(id, mover = true) {
  const c = porId.get(id);
  if (!c) return;
  elegida = c;
  document.querySelectorAll(".item-ciudad").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ciudad === id)));
  dibujarMapa(filtradas());
  if (mover && mapa) mapa.flyTo([c.lat, c.lng], 9, { duration: 0.6 });
  pintarFicha(c, null);
  try {
    const pronostico = await api.pronosticoCiudad(id);
    if (elegida?.id === id) pintarFicha(c, pronostico);
  } catch (error) {
    if (elegida?.id === id) pintarFicha(c, { error: error.message });
  }
}

async function cargar() {
  try {
    const [ciudades, resumen, datosFuentes] = await Promise.all([api.ciudades(), api.resumenCiudades(), api.fuentesCiudades()]);
    estado.ciudades = ciudades;
    fuentes = datosFuentes;
    ciudades.forEach((c) => porId.set(c.id, c));
    Object.entries(resumen).forEach(([clave, valor]) => {
      const celda = document.querySelector(`[data-resumen="${clave}"]`);
      if (celda) celda.textContent = numero(valor);
    });
    const provincias = [...new Set(ciudades.map((c) => c.provincia))].sort((a, b) => a.localeCompare(b, "es"));
    $("#filtro-provincia").innerHTML += provincias.map((p) => `<option>${escaparHTML(p)}</option>`).join("");
    $("#fuentes-ciudades").innerHTML = "Fuentes: " + Object.values(fuentes)
      .map((f) => `<a href="${escaparHTML(f.url)}" target="_blank" rel="noopener noreferrer">${escaparHTML(f.institucion)}</a>`).join(" · ");
    pintarLista();
    if (!$("#vista-ciudades").hidden && !mapa) crearMapa();
    emitir("ciudades", ciudades);
  } catch (error) {
    $("#lista-ciudades").innerHTML = `<li class="vacio">No se pudo cargar el catálogo de ciudades: ${escaparHTML(error.message)}</li>`;
  }
}

export function iniciarCiudades() {
  ["#buscar-ciudades", "#filtro-provincia", "#filtro-solo-antecedentes"].forEach((selector) =>
    $(selector).addEventListener("input", pintarLista));
  $("#lista-ciudades").addEventListener("click", (e) => {
    const boton = e.target.closest("[data-ciudad]");
    if (boton) elegir(boton.dataset.ciudad);
  });
  $("#ficha-ciudad").addEventListener("click", (e) => {
    const accion = e.target.closest("[data-accion-ciudad]")?.dataset.accionCiudad;
    if (!accion || !elegida) return;
    if (accion === "registrar") emitir("ciudad:registrar", elegida.id);
    if (accion === "simular") {
      const selector = $("#selector-escenario");
      selector.value = elegida.escenario_id;
      selector.dispatchEvent(new Event("change"));
      emitir("vista", "vista-panel");
    }
  });
  escuchar("vista:mostrada", (id) => {
    if (id !== "vista-ciudades" || !estado.ciudades) return;
    if (!mapa) crearMapa();
    else setTimeout(() => mapa.invalidateSize(), 50);
  });
  escuchar("suscripciones:conteo", (conteo) => {
    personasPorCiudad = conteo;
    if (elegida) pintarFicha(elegida, ultimoPronostico);
  });
  escuchar("tema", () => mapa && dibujarMapa(filtradas()));
  window.addEventListener("resize", () => mapa?.invalidateSize());
  return cargar();
}
