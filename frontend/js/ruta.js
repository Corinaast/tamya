// Ruta a un lugar seguro y enlace a la calle real en 360° · Responsable: Coordinación y GIS
// El destino es demostrativo: el sector con menos agua de la simulación. El trazado por calles
// lo calcula el servicio público de OSRM con datos de OpenStreetMap; si no responde, se dibuja en línea recta.
/* global L */
import { escuchar, estado } from "./estado.js";
import { obtenerMapa } from "./mapa.js";
import { aviso, escaparHTML, numero } from "./ui.js";
import { zonaSeguraCercana } from "./zonas.js";

const OSRM = "https://router.project-osrm.org/route/v1/foot";
const METROS_POR_MINUTO = 75; // paso normal de una persona
let capa = null;
let cartel = null;

export function enlaceStreetView(lat, lng) {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
}

function sector(id) {
  return estado.escenario?.sectores_geojson.features.find((f) => f.properties.id === id)?.properties;
}

// El lugar seguro: la zona segura más cercana; si con esa lluvia no hay ninguna, el sector con menos
// agua y, si empatan, el de menor índice de riesgo.
function destinoSeguro(origenId) {
  const cercana = zonaSeguraCercana(origenId);
  if (cercana) return cercana.sector;
  const candidatos = (estado.resultado?.sectores ?? []).filter((s) => s.sector_id !== origenId);
  candidatos.sort((a, b) => a.profundidad_max_cm - b.profundidad_max_cm || a.indice - b.indice);
  return candidatos[0] ?? null;
}

function distancia(a, b) {
  const R = 6371000;
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function trazadoPorCalles(a, b) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), 6000);
  try {
    const r = await fetch(`${OSRM}/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`, { signal: control.signal });
    const datos = await r.json();
    const ruta = datos.routes?.[0];
    if (!ruta) return null;
    return { puntos: ruta.geometry.coordinates.map(([lng, lat]) => [lat, lng]), metros: ruta.distance };
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

function marcador(latlng, clase, letra, titulo) {
  return L.marker(latlng, {
    icon: L.divIcon({ className: "", html: `<div class="marcador-ruta ${clase}">${letra}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }),
    title: titulo,
  });
}

export function quitarRuta() {
  capa?.remove();
  cartel?.remove();
  capa = null;
  cartel = null;
}

export async function trazarRuta(origenId) {
  const mapa = obtenerMapa();
  const origen = sector(origenId);
  if (!origen || !estado.resultado) {
    aviso("Ejecute una simulación y elija un sector para trazar la ruta.");
    return;
  }
  const seguro = destinoSeguro(origenId);
  const propio = estado.resultado.sectores.find((s) => s.sector_id === origenId);
  if (!seguro || (propio && propio.profundidad_max_cm <= seguro.profundidad_max_cm)) {
    aviso(`${origen.nombre} ya es el sector con menos agua: lo más seguro es quedarse en un lugar alto.`);
    return;
  }
  const destino = sector(seguro.sector_id);
  const a = origen.centroide;
  const b = destino.centroide;
  quitarRuta();
  const porCalles = await trazadoPorCalles(a, b);
  const puntos = porCalles?.puntos ?? [a, b];
  const metros = porCalles?.metros ?? distancia(a, b) * 1.3;

  capa = L.layerGroup([
    L.polyline(puntos, { color: "#ffffff", weight: 9, opacity: 0.95 }),
    L.polyline(puntos, { color: "#1a73e8", weight: 5, opacity: 1, dashArray: porCalles ? null : "8 10" }),
    marcador(a, "origen", "●", `Salida: ${origen.nombre}`),
    marcador(b, "destino", "✓", `Lugar seguro: ${destino.nombre}`),
  ]).addTo(mapa);
  mapa.fitBounds(L.latLngBounds(puntos), { padding: [50, 50] });

  cartel = L.control({ position: "bottomleft" });
  cartel.onAdd = () => {
    const caja = L.DomUtil.create("div", "cartel-ruta");
    caja.innerHTML = `
      <strong>Ruta a lugar seguro</strong>
      <span>De ${escaparHTML(origen.nombre)} a ${escaparHTML(destino.nombre)}</span>
      <span class="cartel-cifras">${numero(metros / 1000, 1)} km · ${numero(Math.max(metros / METROS_POR_MINUTO, 1))} min a pie</span>
      <span class="cartel-nota">${porCalles ? "Trazado por calles de OpenStreetMap" : "Trazado en línea recta (sin conexión al servicio de rutas)"} · punto de encuentro demostrativo</span>
      <button class="boton-mini" type="button">Quitar ruta</button>`;
    L.DomEvent.disableClickPropagation(caja);
    caja.querySelector("button").addEventListener("click", quitarRuta);
    return caja;
  };
  cartel.addTo(mapa);
}

export function iniciarRuta() {
  escuchar("ruta:segura", trazarRuta);
  escuchar("escenario", quitarRuta);
}
