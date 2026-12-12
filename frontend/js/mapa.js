// Mapa interactivo con Leaflet y OpenStreetMap · Responsable: Coordinación y GIS
/* global L */
import { NIVELES, RAMPA_AGUA, TIPOS_INCIDENTE } from "./config.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, $$, colorTema, escaparHTML, formatoTiempo, insigniaNivel, numero } from "./ui.js";

let mapa;
let capaSectores = null;
let capaCauce = null;
const capaIncidentes = L.layerGroup();
let leyenda;
let capaActiva = "riesgo";
let modoRegistro = false;
let riesgosVisibles = true;
const bases = {};
let baseActual = "satelite";
let capaNubes = null;
let capaNombres = null;
const resultadosPorSector = {};

const ATRIBUCION = '&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const PREFIJOS = /^(barrio|sector|urbanización|cooperativa|lotización|ciudadela|recinto|conjunto|zona)\s+/i;

// Nombre corto para la etiqueta del mapa: "Cooperativa Nueva Esperanza" pasa a "Nueva Esperanza"
function nombreCorto(nombre) {
  return nombre.replace(PREFIJOS, "");
}

function colorAgua(cm) {
  return RAMPA_AGUA.find((r) => cm >= r.desde).color;
}

function estiloSector(feature) {
  const id = feature.properties.id;
  const r = resultadosPorSector[id];
  const seleccionado = id === estado.sectorSeleccionado;
  const base = { weight: seleccionado ? 3.5 : 1.5, color: seleccionado ? colorTema("--texto") : "#0b1a2b", fillOpacity: 0.55 };
  if (!r) return { ...base, fillColor: "#5b6b80", fillOpacity: 0.25 };
  if (capaActiva === "agua") {
    const serie = estado.resultado.series.profundidad_cm[id];
    return { ...base, fillColor: colorAgua(serie[estado.pasoActual] ?? 0), fillOpacity: 0.75 };
  }
  return { ...base, fillColor: NIVELES[r.nivel].color };
}

function contenidoPopup(propiedades) {
  const r = resultadosPorSector[propiedades.id];
  const cabecera = `<div class="popup-titulo">${escaparHTML(propiedades.nombre)}</div>`;
  if (!r) return `${cabecera}<div class="popup-datos">Ejecute una simulación para ver su riesgo.</div>`;
  const actual = estado.resultado.series.profundidad_cm[propiedades.id][estado.pasoActual] ?? 0;
  return `${cabecera}
    ${insigniaNivel(r.nivel)} <strong>${numero(r.indice, 1)}</strong>/100 · prioridad ${r.prioridad}
    <div class="popup-datos">
      Lámina máxima: ${numero(r.profundidad_max_cm)} cm a las ${formatoTiempo(r.minuto_pico)}<br>
      Lámina en el momento elegido: ${numero(actual, 1)} cm<br>
      Población: ${numero(propiedades.poblacion)} hab. · Incidentes: ${r.incidentes}<br>
      Drenaje de diseño: ${propiedades.capacidad_drenaje_mm_h} mm/h · Distancia al cauce: ${propiedades.distancia_cauce_m} m<br>
      Factor dominante: ${escaparHTML(r.factores_amenaza[0].nombre)}
    </div>
    <div class="popup-acciones">
      <button class="boton-mini" data-preguntar="${propiedades.id}">Preguntar a Tamya</button>
      <button class="boton-mini" data-ruta="${propiedades.id}">Ruta a lugar seguro</button>
      <button class="boton-mini" data-caminar-sector="${propiedades.id}">Caminar la calle 360°</button>
      <a class="boton-mini" target="_blank" rel="noopener" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${propiedades.centroide[0]},${propiedades.centroide[1]}">Street View real ↗</a>
    </div>`;
}

function dibujarEscenario(detalle) {
  Object.keys(resultadosPorSector).forEach((k) => delete resultadosPorSector[k]);
  capaSectores?.remove();
  capaCauce?.remove();

  capaCauce = L.geoJSON(detalle.cauce_geojson, {
    style: { color: "#25c4d8", weight: 5, opacity: 0.9 },
  }).bindTooltip(escaparHTML(detalle.cauce_geojson.properties.nombre), { sticky: true }).addTo(mapa);

  capaSectores = L.geoJSON(detalle.sectores_geojson, {
    style: estiloSector,
    onEachFeature: (feature, capa) => {
      capa.bindTooltip(escaparHTML(nombreCorto(feature.properties.nombre)), {
        permanent: true, direction: "center", className: "etiqueta-sector",
      });
      capa.bindPopup(() => contenidoPopup(feature.properties));
      capa.on("click", (evento) => {
        if (modoRegistro) {
          capa.closePopup();
          ubicarIncidente(evento.latlng);
          return;
        }
        estado.sectorSeleccionado = feature.properties.id;
        emitir("sector", feature.properties.id);
      });
    },
  });
  if (riesgosVisibles) capaSectores.addTo(mapa);
  else capaCauce.remove();

  if (riesgosVisibles) capaCauce.bringToFront();
  mapa.fitBounds(capaSectores.getBounds(), { padding: [20, 20] });
}

function pintar() {
  capaSectores?.setStyle(estiloSector);
  actualizarLeyenda();
}

function actualizarLeyenda() {
  if (!leyenda) return;
  const caja = leyenda.getContainer();
  if (capaActiva === "agua") {
    caja.innerHTML = "<strong>Lámina de agua</strong><br>" + RAMPA_AGUA.map((r) =>
      `<i style="background:${r.color}"></i>${r.etiqueta}`).join("<br>");
  } else {
    caja.innerHTML = "<strong>Índice de riesgo</strong><br>" + Object.entries(NIVELES).map(([, n], i) =>
      `<i style="background:${n.color}"></i>${n.icono} ${n.etiqueta} (${[0, 25, 50, 75][i]}+)`).join("<br>");
  }
  caja.innerHTML += `<br><i style="background:#25c4d8;height:4px"></i>Cauce`;
}

function cambiarCapa(capa) {
  capaActiva = capa;
  $$("[data-capa]").forEach((b) => b.classList.toggle("activo", b.dataset.capa === capa));
  pintar();
}

function dibujarIncidentes(lista) {
  capaIncidentes.clearLayers();
  for (const inc of lista) {
    const tipo = TIPOS_INCIDENTE[inc.tipo] ?? { etiqueta: inc.tipo, letra: "?" };
    const icono = L.divIcon({
      className: "",
      html: `<div class="marcador-incidente ${inc.severidad}" title="${escaparHTML(tipo.etiqueta)}">${tipo.letra}</div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });
    L.marker([inc.lat, inc.lng], { icon: icono })
      .bindPopup(`<div class="popup-titulo">${escaparHTML(tipo.etiqueta)} · ${escaparHTML(inc.severidad)}</div>
        <div class="popup-datos">${escaparHTML(inc.descripcion)}<br>${escaparHTML(inc.reportado_por)} · ${escaparHTML(inc.creado_en)}
        ${inc.es_demo ? "<br><em>Registro demostrativo</em>" : ""}</div>`)
      .addTo(capaIncidentes);
  }
}

function alternarRegistro(activar = !modoRegistro) {
  modoRegistro = activar;
  $("#mapa").classList.toggle("modo-registro", modoRegistro);
  $("#boton-registrar-incidente").classList.toggle("activo", modoRegistro);
  $("#boton-registrar-incidente").textContent = modoRegistro ? "Haga clic en el mapa · Cancelar" : "+ Registrar incidente";
}

function ubicarIncidente(latlng) {
  alternarRegistro(false);
  emitir("incidente:ubicar", { lat: Number(latlng.lat.toFixed(6)), lng: Number(latlng.lng.toFixed(6)) });
}

export function iniciarMapa() {
  mapa = L.map("mapa", { zoomControl: false, preferCanvas: false }).setView([-0.254, -79.17], 13);
  L.control.zoom({ position: "topright", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(mapa);

  // Capas base sin clave: satélite (por defecto), calles y relieve. Con el tema oscuro,
  // css/componentes.css aplica un filtro nocturno solo a la capa de calles.
  const esri = "https://server.arcgisonline.com/ArcGIS/rest/services";
  bases.satelite = L.tileLayer(`${esri}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, {
    maxZoom: 19, attribution: "Imágenes &copy; Esri, Maxar, Earthstar Geographics",
  });
  bases.calles = L.tileLayer(`${esri}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`, {
    maxZoom: 19, className: "tiles-base",
    attribution: "Mapa &copy; Esri, HERE, Garmin y colaboradores de OpenStreetMap",
  });
  bases.relieve = L.tileLayer(`${esri}/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`, {
    maxZoom: 19, attribution: "Relieve &copy; Esri, USGS, NOAA y colaboradores de OpenStreetMap",
  });
  // Nombres de lugares y vías sobre la imagen satelital
  capaNombres = L.tileLayer(`${esri}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, {
    maxZoom: 19, pane: "overlayPane", opacity: 0.9,
  });
  bases.satelite.addTo(mapa);
  capaNombres.addTo(mapa);
  capaIncidentes.addTo(mapa);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(mapa);

  leyenda = L.control({ position: "bottomleft" });
  leyenda.onAdd = () => L.DomUtil.create("div", "leyenda-mapa");
  leyenda.addTo(mapa);
  actualizarLeyenda();

  mapa.on("click", (evento) => { if (modoRegistro) ubicarIncidente(evento.latlng); });
  mapa.on("popupopen", (evento) => {
    const caja = evento.popup.getElement();
    caja.querySelector("[data-ruta]")?.addEventListener("click", (e) => {
      mapa.closePopup();
      emitir("ruta:segura", e.target.dataset.ruta);
    });
    caja.querySelector("[data-caminar-sector]")?.addEventListener("click", (e) => {
      emitir("calle:abrir", e.target.dataset.caminarSector);
    });
    caja.querySelector("[data-preguntar]")?.addEventListener("click", (e) => {
      const id = e.target.dataset.preguntar;
      const nombre = resultadosPorSector[id]?.nombre ?? "este sector";
      estado.sectorSeleccionado = id;
      emitir("sector", id);
      emitir("preguntar", `¿Por qué ${nombre} tiene este nivel de riesgo?`);
    });
  });

  $$("[data-capa]").forEach((b) => b.addEventListener("click", () => cambiarCapa(b.dataset.capa)));
  $("#boton-registrar-incidente").addEventListener("click", () => alternarRegistro());

  escuchar("escenario", dibujarEscenario);
  escuchar("resultado", (resultado) => {
    resultado.sectores.forEach((s) => { resultadosPorSector[s.sector_id] = s; });
    pintar();
  });
  escuchar("paso", () => { if (capaActiva === "agua") pintar(); });
  escuchar("capa", cambiarCapa);
  escuchar("sector", pintar);
  escuchar("tema", pintar);
  escuchar("incidentes", dibujarIncidentes);

  // Leaflet necesita recalcular su tamaño si el contenedor cambia
  window.addEventListener("resize", () => mapa.invalidateSize());
  return mapa;
}

export function obtenerMapa() {
  return mapa;
}

// Reporte ciudadano: lleva al mapa y deja listo el clic para ubicar el problema
export function empezarReporte() {
  alternarRegistro(true);
}

// ---------------------------------------------------------------- capas del mapa de inicio
export function ponerBase(nombre) {
  if (!bases[nombre] || nombre === baseActual) return;
  bases[baseActual].remove();
  bases[nombre].addTo(mapa).bringToBack();
  baseActual = nombre;
  if (nombre === "satelite") capaNombres.addTo(mapa);
  else capaNombres.remove();
}

// Nubes reales: imagen del satélite NOAA-20 del día anterior, servida por NASA GIBS (sin clave).
export function alternarNubes(mostrar) {
  if (!capaNubes) {
    const ayer = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
    capaNubes = L.tileLayer(
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${ayer}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
      { maxNativeZoom: 9, maxZoom: 19, opacity: 0.62, className: "tiles-nubes", attribution: `Nubes del ${ayer}: NASA GIBS, satélite NOAA-20` },
    );
    capaNubes.fecha = ayer;
  }
  if (mostrar) capaNubes.addTo(mapa);
  else capaNubes.remove();
  return capaNubes.fecha;
}

export function alternarRiesgos(mostrar) {
  riesgosVisibles = mostrar;
  for (const capa of [capaSectores, capaCauce, capaIncidentes]) {
    if (!capa) continue;
    if (mostrar) capa.addTo(mapa);
    else capa.remove();
  }
  if (mostrar) capaCauce?.bringToFront();
  leyenda.getContainer().hidden = !mostrar;
}

export function centrarEscenario() {
  if (capaSectores) mapa.fitBounds(capaSectores.getBounds(), { padding: [20, 20] });
}

export function enfocarSector(id) {
  if (!capaSectores) return;
  capaSectores.eachLayer((capa) => {
    if (capa.feature.properties.id !== id) return;
    estado.sectorSeleccionado = id;
    emitir("sector", id);
    mapa.fitBounds(capa.getBounds(), { padding: [120, 120], maxZoom: 16 });
    capa.openPopup();
  });
}

export function refrescarTamano() {
  setTimeout(() => mapa?.invalidateSize(), 50);
}
