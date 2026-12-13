// Registro, listado y ficha de incidentes con fotografía · Responsable: Coordinación y GIS
import { api } from "./api.js";
import { API_BASE, TIPOS_INCIDENTE } from "./config.js";
import { emitir, escuchar, estado } from "./estado.js";
import { empezarReporte, obtenerMapa } from "./mapa.js";
import { $, aviso, confirmar, escaparHTML } from "./ui.js";

const SEVERIDADES = { grave: "Grave", moderada: "Moderada", leve: "Leve" };
const LADO_MAXIMO = 1280;   // la foto se reduce en el navegador antes de enviarla

let ubicacion = null;
let elegido = null;

export async function recargarIncidentes() {
  if (!estado.escenario) return;
  try {
    estado.incidentes = await api.incidentes(estado.escenario.id);
    emitir("incidentes", estado.incidentes);
    pintarLista();
  } catch (error) {
    aviso(`No se pudieron cargar los incidentes: ${error.message}`, "error");
  }
}

function nombreSector(id) {
  const feature = estado.escenario?.sectores_geojson.features.find((f) => f.properties.id === id);
  return feature ? feature.properties.nombre : "Fuera de los sectores";
}

const etiquetaTipo = (i) => TIPOS_INCIDENTE[i.tipo]?.etiqueta ?? i.tipo;
const insignia = (i) => `<span class="severidad severidad-${i.severidad}">${SEVERIDADES[i.severidad] ?? i.severidad}</span>`;

function miniatura(i, clase) {
  return i.foto_url
    ? `<img class="${clase}" src="${API_BASE}${i.foto_url}" alt="Fotografía del incidente" loading="lazy">`
    : `<span class="${clase} sin-foto" aria-hidden="true">${escaparHTML(TIPOS_INCIDENTE[i.tipo]?.letra ?? "?")}</span>`;
}

function filtrados() {
  const tipo = $("#filtro-incidente-tipo").value;
  const severidad = $("#filtro-incidente-severidad").value;
  const texto = $("#filtro-incidente-texto").value.trim().toLowerCase();
  return estado.incidentes.filter((i) => (!tipo || i.tipo === tipo)
    && (!severidad || i.severidad === severidad)
    && (!texto || `${i.descripcion} ${nombreSector(i.sector_id)} ${i.reportado_por}`.toLowerCase().includes(texto)));
}

function pintarLista() {
  const lista = filtrados();
  $("#conteo-incidentes").textContent = `${lista.length} de ${estado.incidentes.length}`;
  $("#total-reportes").textContent = `(${estado.incidentes.length})`;
  if (!lista.some((i) => i.id === elegido)) elegido = lista[0]?.id ?? null;
  $("#lista-incidentes").innerHTML = lista.length
    ? lista.map((i) => `
      <button class="tarjeta-incidente ${i.id === elegido ? "activa" : ""}" role="listitem" data-incidente="${i.id}">
        ${miniatura(i, "miniatura")}
        <span class="cuerpo">
          <strong>${escaparHTML(etiquetaTipo(i))}</strong>
          ${insignia(i)}
          <span class="dato"><svg class="icono"><use href="#i-pin"/></svg>${escaparHTML(nombreSector(i.sector_id))}</span>
          <span class="dato"><svg class="icono"><use href="#i-reloj"/></svg>${escaparHTML(i.creado_en.slice(0, 16))}</span>
        </span>
      </button>`).join("")
    : `<p class="vacio">No hay incidentes con esos filtros.</p>`;
  pintarDetalle();
}

function pintarDetalle() {
  const i = estado.incidentes.find((x) => x.id === elegido);
  const caja = $("#detalle-incidente");
  if (!i) {
    caja.innerHTML = `<p class="vacio">Elija un incidente de la lista para ver su ficha.</p>`;
    return;
  }
  caja.innerHTML = `
    <div class="panel-cabecera">
      <h2 class="panel-titulo">${escaparHTML(etiquetaTipo(i))}</h2>
      ${insignia(i)}
    </div>
    ${i.foto_url
    ? `<a href="${API_BASE}${i.foto_url}" target="_blank" rel="noopener"><img class="foto-incidente" src="${API_BASE}${i.foto_url}" alt="Fotografía del incidente"></a>`
    : `<div class="foto-incidente sin-foto"><svg class="icono"><use href="#i-camara"/></svg><span>Sin fotografía</span></div>`}
    <dl class="datos-clave">
      <div><dt>Sector</dt><dd>${escaparHTML(nombreSector(i.sector_id))}</dd></div>
      <div><dt>Fecha y hora</dt><dd>${escaparHTML(i.creado_en)}</dd></div>
      <div><dt>Coordenadas</dt><dd>${i.lat.toFixed(5)}, ${i.lng.toFixed(5)}</dd></div>
      <div><dt>Reportado por</dt><dd>${escaparHTML(i.reportado_por)}${i.es_demo ? " (registro demostrativo)" : ""}</dd></div>
    </dl>
    <p class="descripcion-incidente">${escaparHTML(i.descripcion)}</p>
    <div class="acciones">
      <button class="boton primario" data-ver-mapa><svg class="icono"><use href="#i-pin"/></svg> Ver en el mapa</button>
      <button class="boton" data-eliminar>Eliminar</button>
    </div>`;
}

function verEnMapa(i) {
  emitir("vista", "vista-panel");
  document.querySelector('[data-vista-mapa="2d"]').click();
  setTimeout(() => {
    obtenerMapa().setView([i.lat, i.lng], 17);
    $("#mapa").scrollIntoView({ behavior: "smooth", block: "center" });
  }, 150);
}

// ---------------------------------------------------------------- fotografía
function reducirFoto(archivo) {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.round(img.width * escala);
      lienzo.height = Math.round(img.height * escala);
      lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
      URL.revokeObjectURL(url);
      resolver(lienzo.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rechazar(new Error("No se pudo leer la fotografía")); };
    img.src = url;
  });
}

function abrirFormulario({ lat, lng }) {
  ubicacion = { lat, lng };
  $("#form-incidente").reset();
  $("#incidente-foto-previa").hidden = true;
  $("#incidente-ubicacion").textContent =
    `Ubicación: ${lat}, ${lng} · Escenario: ${estado.escenario.nombre}`;
  $("#dialogo-incidente").showModal();
}

async function guardar(datosFormulario) {
  const datos = {
    escenario_id: estado.escenario.id,
    tipo: datosFormulario.get("tipo"),
    severidad: datosFormulario.get("severidad"),
    descripcion: datosFormulario.get("descripcion").trim(),
    reportado_por: datosFormulario.get("reportado_por").trim() || "Anónimo",
    ...ubicacion,
  };
  try {
    const archivo = datosFormulario.get("foto");
    if (archivo && archivo.size) datos.foto = await reducirFoto(archivo);
    const creado = await api.crearIncidente(datos);
    elegido = creado.id;
    $("#reportes-escenario").open = true;   // el reporte nuevo queda a la vista
    aviso(`Incidente #${creado.id} registrado en ${nombreSector(creado.sector_id)}.`);
    await recargarIncidentes();
    emitir("resimular"); // la vulnerabilidad del sector cambió
  } catch (error) {
    aviso(`No se pudo registrar: ${error.message}`, "error");
  }
}

export function iniciarIncidentes() {
  const dialogo = $("#dialogo-incidente");
  dialogo.addEventListener("close", () => {
    if (dialogo.returnValue === "guardar") guardar(new FormData($("#form-incidente")));
  });
  $("#incidente-foto").addEventListener("change", (e) => {
    const archivo = e.target.files[0];
    const previa = $("#incidente-foto-previa");
    previa.hidden = !archivo;
    if (archivo) previa.src = URL.createObjectURL(archivo);
  });

  $("#filtro-incidente-tipo").insertAdjacentHTML("beforeend", Object.entries(TIPOS_INCIDENTE)
    .map(([clave, t]) => `<option value="${clave}">${escaparHTML(t.etiqueta)}</option>`).join(""));
  ["#filtro-incidente-tipo", "#filtro-incidente-severidad", "#filtro-incidente-texto"]
    .forEach((id) => $(id).addEventListener("input", pintarLista));

  $("#lista-incidentes").addEventListener("click", (evento) => {
    const tarjeta = evento.target.closest("[data-incidente]");
    if (!tarjeta) return;
    elegido = Number(tarjeta.dataset.incidente);
    pintarLista();
  });

  $("#detalle-incidente").addEventListener("click", async (evento) => {
    const incidente = estado.incidentes.find((x) => x.id === elegido);
    if (!incidente) return;
    if (evento.target.closest("[data-ver-mapa]")) { verEnMapa(incidente); return; }
    if (!evento.target.closest("[data-eliminar]")) return;
    if (!(await confirmar("El incidente dejará de sumar vulnerabilidad a su sector y se borrará su fotografía.", { titulo: "¿Eliminar este incidente?" }))) return;
    try {
      await api.eliminarIncidente(incidente.id);
      await recargarIncidentes();
      emitir("resimular");
    } catch (error) {
      aviso(error.message, "error");
    }
  });

  $("#boton-reportar").addEventListener("click", () => {
    emitir("vista", "vista-panel");
    document.querySelector('[data-vista-mapa="2d"]').click();
    empezarReporte();
    aviso("Toque en el mapa el lugar exacto del problema.");
    $("#mapa").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  escuchar("incidente:ubicar", abrirFormulario);
  escuchar("escenario", recargarIncidentes);
}
