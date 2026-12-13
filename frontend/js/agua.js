// Agua segura: pedidos de agua de las familias y viajes compartidos de tanquero
// Responsable: Coordinación y GIS
import { api } from "./api.js";
import { NIVELES } from "./config.js";
import { escuchar, estado } from "./estado.js";
import { $, $$, aviso, conCarga, confirmar, escaparHTML, insigniaNivel, numero } from "./ui.js";

const ESTADOS = {
  pendiente: { etiqueta: "Pendiente", color: "#f2a900" },
  confirmado: { etiqueta: "Confirmado", color: "#2f6fdf" },
  en_camino: { etiqueta: "En camino", color: "#7a66e0" },
  entregado: { etiqueta: "Entregado", color: "#16a36a" },
};
const ACCION = { en_camino: "Salir a entregar", entregado: "Marcar entregado" };
const LITROS_PERSONA_DIA = 15;

let mapa = null;
let capaSectores = null;
let capaPedidos = null;
let marcador = null;      // punto elegido para el pedido nuevo
let ubicacion = null;
let pedidos = [];
let viajes = [];
let litrosTocados = false;

const dolares = (valor) => `$${numero(valor, 2)}`;
const insigniaEstado = (e) => `<span class="estado-agua estado-${e}">${ESTADOS[e]?.etiqueta ?? e}</span>`;
const sectores = () => estado.escenario?.sectores_geojson.features.map((f) => f.properties) ?? [];
const riesgoDe = (sectorId) => estado.resultado?.sectores.find((s) => (s.id ?? s.sector_id) === sectorId);

// Índice de riesgo de cada sector en la simulación que está en pantalla
function prioridades() {
  const mapaRiesgo = {};
  for (const s of estado.resultado?.sectores ?? []) mapaRiesgo[s.id ?? s.sector_id] = s.indice;
  return mapaRiesgo;
}

// ---------------------------------------------------------------- mapa
function crearMapa() {
  if (mapa || !window.L) return;
  mapa = L.map("agua-mapa", { zoomControl: true, attributionControl: true });
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19, className: "tiles-base",
    attribution: "Mapa &copy; Esri, HERE, Garmin y colaboradores de OpenStreetMap",
  }).addTo(mapa);
  capaSectores = L.geoJSON(null, {
    style: (f) => {
      const riesgo = riesgoDe(f.properties.id);
      const color = NIVELES[riesgo?.nivel]?.color ?? "#5b6c80";
      return { color, weight: 1.5, fillColor: color, fillOpacity: 0.16 };
    },
    onEachFeature: (f, capa) => capa.bindTooltip(() => {
      const riesgo = riesgoDe(f.properties.id);
      return `${escaparHTML(f.properties.nombre)}${riesgo ? ` · índice ${numero(riesgo.indice)}` : ""}`;
    }, { sticky: true }),
  }).addTo(mapa);
  capaPedidos = L.layerGroup().addTo(mapa);
  mapa.on("click", (e) => ponerUbicacion(e.latlng.lat, e.latlng.lng, true));
}

function pintarSectores() {
  if (!mapa || !estado.escenario) return;
  capaSectores.clearLayers();
  capaSectores.addData(estado.escenario.sectores_geojson);
}

function encuadrar() {
  if (!mapa || !estado.escenario) return;
  mapa.invalidateSize();
  const limites = capaSectores.getBounds();
  if (limites.isValid()) mapa.fitBounds(limites, { padding: [12, 12] });
  else mapa.setView(estado.escenario.centro, estado.escenario.zoom);
}

function pintarPedidosEnMapa() {
  if (!mapa) return;
  capaPedidos.clearLayers();
  for (const p of pedidos) {
    L.circleMarker([p.lat, p.lng], {
      radius: Math.max(5, Math.min(12, 4 + p.litros / 80)),
      color: "#ffffff", weight: 1.5, fillColor: ESTADOS[p.estado]?.color ?? "#5b6c80", fillOpacity: 0.95,
    }).bindPopup(`<strong>${escaparHTML(p.nombre)}</strong><br>${numero(p.litros)} litros · ${ESTADOS[p.estado]?.etiqueta ?? p.estado}`
      + `<br>${escaparHTML(p.sector_nombre)}${p.viaje_id ? ` · viaje #${p.viaje_id}` : ""}`).addTo(capaPedidos);
  }
}

function ponerUbicacion(lat, lng, desdeMapa = false) {
  ubicacion = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  if (mapa) {
    if (!marcador) marcador = L.marker([lat, lng], { title: "Lugar de entrega" }).addTo(mapa);
    else marcador.setLatLng([lat, lng]);
  }
  $("#agua-ubicacion").textContent = desdeMapa
    ? `Lugar de entrega marcado en el mapa (${ubicacion.lat.toFixed(4)}, ${ubicacion.lng.toFixed(4)}).`
    : "Se usará el centro del sector. Toque el mapa para marcar la casa exacta.";
}

// ---------------------------------------------------------------- pintado
function pintarResumen(r) {
  const poner = (id, valor, detalle) => {
    $(`#${id} .kpi-valor`).textContent = valor;
    $(`#${id} .kpi-detalle`).textContent = detalle;
  };
  poner("agua-kpi-pendientes", numero(r.pendientes), `${numero(r.litros_pendientes)} litros por asignar`);
  poner("agua-kpi-litros", numero(r.litros), `Para ${numero(r.personas)} personas en ${numero(r.pedidos)} hogares`);
  poner("agua-kpi-viajes", numero(r.viajes), `${numero(r.viajes_en_curso)} por entregar · ${numero(r.litros_entregados)} litros entregados`);
  poner("agua-kpi-ahorro", dolares(r.ahorro_estimado), "Frente a un viaje por hogar al mismo precio");
}

function pintarPedidos() {
  $("#agua-conteo-pedidos").textContent = pedidos.length ? `${pedidos.length} en total` : "";
  $("#agua-lista-pedidos").innerHTML = pedidos.length
    ? pedidos.map((p) => `
      <article class="pedido-agua" role="listitem">
        <div class="pedido-cabecera">
          <strong>${escaparHTML(p.nombre)}</strong>
          ${insigniaEstado(p.estado)}
        </div>
        <p class="pedido-dato"><svg class="icono"><use href="#i-pin"/></svg>${escaparHTML(p.sector_nombre)} · ${escaparHTML(p.direccion)}</p>
        <p class="pedido-dato">${numero(p.litros)} litros para ${numero(p.personas)} ${p.personas === 1 ? "persona" : "personas"}${
  p.costo === null ? "" : ` · paga <strong>${dolares(p.costo)}</strong> en el viaje #${p.viaje_id}`}</p>
        ${p.estado === "pendiente" ? `<button class="enlace-quitar" data-quitar-pedido="${p.id}">Quitar pedido</button>` : ""}
      </article>`).join("")
    : `<p class="vacio">Todavía no hay pedidos en este escenario. Registre uno o cargue los de ejemplo.</p>`;
}

function pintarViajes() {
  const pendientes = pedidos.filter((p) => p.estado === "pendiente");
  $("#agua-pendientes-texto").textContent = pendientes.length
    ? `${pendientes.length} ${pendientes.length === 1 ? "pedido pendiente" : "pedidos pendientes"} · ${numero(pendientes.reduce((t, p) => t + p.litros, 0))} litros`
    : "No hay pedidos pendientes por agrupar.";
  $("#agua-agrupar").disabled = !pendientes.length;
  $("#agua-prioridad").textContent = estado.resultado
    ? "Los sectores con mayor índice de riesgo en la simulación de Inicio se atienden primero."
    : "Sin simulación en pantalla: se atiende primero el pedido más grande.";
  $("#agua-lista-viajes").innerHTML = viajes.length
    ? viajes.map((v, posicion) => {
      const riesgo = riesgoDe(v.sector_id);
      return `
      <article class="viaje-agua ${v.estado === "entregado" ? "terminado" : ""}">
        <div class="viaje-cabecera">
          <span class="viaje-orden" title="Orden de atención">${posicion + 1}</span>
          <div>
            <strong>${escaparHTML(v.sector_nombre)}</strong>
            <span class="pedido-dato">Viaje #${v.id} · índice de riesgo ${numero(v.indice_riesgo)} ${riesgo ? insigniaNivel(riesgo.nivel) : ""}</span>
          </div>
          ${insigniaEstado(v.estado)}
        </div>
        <div class="barra-carga" role="img" aria-label="Tanquero al ${v.ocupacion_pct} por ciento">
          <span style="width:${Math.min(100, v.ocupacion_pct)}%"></span>
        </div>
        <p class="pedido-dato">${numero(v.litros_totales)} de ${numero(v.capacidad_litros)} litros (${v.ocupacion_pct} %) · ${v.pedidos.length} ${v.pedidos.length === 1 ? "hogar" : "hogares"} · costo del viaje ${dolares(v.costo)}</p>
        <table class="tabla-reparto">
          <thead><tr><th>Hogar</th><th class="numero">Litros</th><th class="numero">Paga</th></tr></thead>
          <tbody>${v.pedidos.map((p) => `<tr><td>${escaparHTML(p.nombre)}</td><td class="numero">${numero(p.litros)}</td><td class="numero">${dolares(p.costo ?? 0)}</td></tr>`).join("")}</tbody>
        </table>
        ${v.siguiente_estado ? `<button class="boton primario" data-avanzar="${v.id}" data-estado="${v.siguiente_estado}">${ACCION[v.siguiente_estado]}</button>` : ""}
      </article>`;
    }).join("")
    : `<p class="vacio">Aún no hay viajes. Indique la capacidad del tanquero y pulse «Agrupar pedidos en viajes».</p>`;
}

export async function recargarAgua() {
  if (!estado.escenario) return;
  const id = estado.escenario.id;
  try {
    const [listaPedidos, listaViajes, resumen] = await Promise.all([api.aguaPedidos(id), api.aguaViajes(id), api.aguaResumen(id)]);
    if (estado.escenario.id !== id) return;
    pedidos = listaPedidos;
    viajes = listaViajes;
    pintarResumen(resumen);
    pintarPedidos();
    pintarViajes();
    pintarPedidosEnMapa();
  } catch (error) {
    aviso(`No se pudo cargar Agua segura: ${error.message}`, "error");
  }
}

// ---------------------------------------------------------------- formulario
function sugerirLitros() {
  if (litrosTocados) return;
  const personas = Math.max(1, Number($("#agua-personas").value) || 1);
  const dias = Number($("#agua-dias").value) || 3;
  $("#agua-litros").value = personas * dias * LITROS_PERSONA_DIA;
}

function cargarSectores() {
  const selector = $("#agua-sector");
  selector.innerHTML = sectores().map((s) => `<option value="${escaparHTML(s.id)}">${escaparHTML(s.nombre)}</option>`).join("");
  elegirSector();
}

function elegirSector() {
  const sector = sectores().find((s) => s.id === $("#agua-sector").value);
  if (sector) ponerUbicacion(sector.centroide[0], sector.centroide[1]);
}

async function registrar(evento) {
  evento.preventDefault();
  if (!estado.escenario || !ubicacion) return;
  const formulario = evento.currentTarget;
  const datos = new FormData(formulario);
  try {
    const creado = await conCarga($("#agua-enviar"), () => api.aguaCrearPedido({
      escenario_id: estado.escenario.id,
      nombre: datos.get("nombre").trim(),
      direccion: datos.get("direccion").trim(),
      personas: Number(datos.get("personas")),
      litros: Number(datos.get("litros")),
      ...ubicacion,
    }));
    aviso(`Pedido de ${numero(creado.litros)} litros registrado en ${creado.sector_nombre}.`);
    formulario.reset();
    litrosTocados = false;
    sugerirLitros();
    elegirSector();
    await recargarAgua();
  } catch (error) {
    aviso(`No se pudo registrar el pedido: ${error.message}`, "error");
  }
}

async function agrupar() {
  try {
    const r = await conCarga($("#agua-agrupar"), () => api.aguaGenerarViajes({
      escenario_id: estado.escenario.id,
      capacidad_litros: Number($("#agua-capacidad").value),
      costo_viaje: Number($("#agua-costo").value),
      radio_m: Number($("#agua-radio").value),
      prioridades: prioridades(),
    }));
    const fuera = r.sin_asignar.length ? ` ${r.sin_asignar.length} no caben en el tanquero y siguen pendientes.` : "";
    aviso(`${r.viajes_creados} ${r.viajes_creados === 1 ? "viaje armado" : "viajes armados"} con ${r.pedidos_asignados} pedidos.${fuera}`,
      r.sin_asignar.length ? "error" : undefined);
    await recargarAgua();
  } catch (error) {
    aviso(`No se pudieron agrupar los pedidos: ${error.message}`, "error");
  }
}

function mostrarRol(rol) {
  $$("[data-agua-rol]").forEach((b) => {
    const activo = b.dataset.aguaRol === rol;
    b.classList.toggle("activo", activo);
    b.setAttribute("aria-selected", String(activo));
  });
  $$("[data-agua-panel]").forEach((p) => { p.hidden = p.dataset.aguaPanel !== rol; });
}

export function iniciarAgua() {
  $$("[data-agua-rol]").forEach((b) => b.addEventListener("click", () => mostrarRol(b.dataset.aguaRol)));
  $("#form-agua").addEventListener("submit", registrar);
  $("#agua-sector").addEventListener("change", elegirSector);
  $("#agua-personas").addEventListener("input", sugerirLitros);
  $("#agua-dias").addEventListener("change", sugerirLitros);
  $("#agua-litros").addEventListener("input", () => { litrosTocados = true; });
  $("#agua-agrupar").addEventListener("click", agrupar);

  $("#agua-demo").addEventListener("click", async (e) => {
    try {
      const r = await conCarga(e.currentTarget, () => api.aguaDemo(estado.escenario.id));
      aviso(`${r.pedidos_creados} pedidos de ejemplo cargados.`);
      await recargarAgua();
    } catch (error) {
      aviso(error.message, "error");
    }
  });

  $("#agua-reiniciar").addEventListener("click", async () => {
    if (!(await confirmar("Se borrarán todos los pedidos y viajes de agua de este escenario.", { titulo: "¿Empezar de nuevo?", accion: "Borrar todo" }))) return;
    try {
      await api.aguaReiniciar(estado.escenario.id);
      await recargarAgua();
    } catch (error) {
      aviso(error.message, "error");
    }
  });

  $("#agua-lista-pedidos").addEventListener("click", async (evento) => {
    const boton = evento.target.closest("[data-quitar-pedido]");
    if (!boton) return;
    try {
      await api.aguaEliminarPedido(Number(boton.dataset.quitarPedido));
      await recargarAgua();
    } catch (error) {
      aviso(error.message, "error");
    }
  });

  $("#agua-lista-viajes").addEventListener("click", async (evento) => {
    const boton = evento.target.closest("[data-avanzar]");
    if (!boton) return;
    try {
      await conCarga(boton, () => api.aguaAvanzarViaje(Number(boton.dataset.avanzar), boton.dataset.estado));
      await recargarAgua();
    } catch (error) {
      aviso(error.message, "error");
    }
  });

  escuchar("escenario", () => {
    cargarSectores();
    pintarSectores();
    if (!$("#vista-agua").hidden) encuadrar();
    recargarAgua();
  });
  escuchar("resultado", () => {
    capaSectores?.setStyle(capaSectores.options.style);
    pintarViajes();
  });
  escuchar("vista:mostrada", (id) => {
    if (id !== "vista-agua") return;
    crearMapa();
    pintarSectores();
    if (ubicacion) ponerUbicacion(ubicacion.lat, ubicacion.lng, !$("#agua-ubicacion").textContent.startsWith("Se usará"));
    pintarPedidosEnMapa();
    setTimeout(encuadrar, 60);
    recargarAgua();
  });
  sugerirLitros();
}
