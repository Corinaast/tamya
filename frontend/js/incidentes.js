// Registro y listado de incidentes (socavones, hundimientos) · Responsable: Coordinación y GIS
import { api } from "./api.js";
import { TIPOS_INCIDENTE } from "./config.js";
import { emitir, escuchar, estado } from "./estado.js";
import { empezarReporte } from "./mapa.js";
import { $, aviso, confirmar, escaparHTML } from "./ui.js";

let ubicacion = null;

export async function recargarIncidentes() {
  if (!estado.escenario) return;
  try {
    estado.incidentes = await api.incidentes(estado.escenario.id);
    emitir("incidentes", estado.incidentes);
    renderTabla();
  } catch (error) {
    aviso(`No se pudieron cargar los incidentes: ${error.message}`, "error");
  }
}

function nombreSector(id) {
  const feature = estado.escenario?.sectores_geojson.features.find((f) => f.properties.id === id);
  return feature ? feature.properties.nombre : "Fuera de los sectores";
}

function renderTabla() {
  const cuerpo = $("#tabla-incidentes tbody");
  if (!estado.incidentes.length) {
    cuerpo.innerHTML = `<tr><td colspan="8" class="vacio">No hay incidentes en este escenario.</td></tr>`;
    return;
  }
  cuerpo.innerHTML = estado.incidentes.map((i) => `
    <tr>
      <td>${i.id}</td>
      <td>${escaparHTML(i.creado_en)}</td>
      <td>${escaparHTML(TIPOS_INCIDENTE[i.tipo]?.etiqueta ?? i.tipo)}</td>
      <td>${escaparHTML(i.severidad)}</td>
      <td>${escaparHTML(nombreSector(i.sector_id))}</td>
      <td>${escaparHTML(i.descripcion)}${i.es_demo ? " <em>(demo)</em>" : ""}</td>
      <td>${escaparHTML(i.reportado_por)}</td>
      <td><button class="boton-mini" data-eliminar="${i.id}">Eliminar</button></td>
    </tr>`).join("");
}

function abrirFormulario({ lat, lng }) {
  ubicacion = { lat, lng };
  const formulario = $("#form-incidente");
  formulario.reset();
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
    const creado = await api.crearIncidente(datos);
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

  $("#tabla-incidentes tbody").addEventListener("click", async (evento) => {
    const boton = evento.target.closest("[data-eliminar]");
    if (!boton || !(await confirmar("El incidente dejará de sumar vulnerabilidad a su sector.", { titulo: "¿Eliminar este incidente?" }))) return;
    try {
      await api.eliminarIncidente(boton.dataset.eliminar);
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
