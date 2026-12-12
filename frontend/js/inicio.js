// Controles flotantes del mapa de inicio · Responsable: Frontend y UX
// Capas (satélite, calles, relieve, nubes y riesgos), buscador, lluvia rápida,
// tarjeta con la alerta más grave y accesos a Street View.
import { emitir, escuchar, estado } from "./estado.js";
import { alternarNubes, alternarRiesgos, centrarEscenario, enfocarSector, obtenerMapa, ponerBase } from "./mapa.js";
import { enlaceStreetView } from "./ruta.js";
import { $, $$, aviso, escaparHTML, numero } from "./ui.js";

const sinTildes = (texto) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ---------------------------------------------------------------- capas
function iniciarCapas() {
  $$("[data-base]").forEach((boton) => boton.addEventListener("click", () => {
    ponerBase(boton.dataset.base);
    $$("[data-base]").forEach((b) => b.classList.toggle("activo", b === boton));
  }));
  const nubes = $("#chip-nubes");
  nubes.addEventListener("click", () => {
    const mostrar = !nubes.classList.contains("activo");
    const fecha = alternarNubes(mostrar);
    nubes.classList.toggle("activo", mostrar);
    nubes.setAttribute("aria-pressed", String(mostrar));
    if (mostrar) {
      aviso(`Nubes del ${fecha} vistas por el satélite NOAA-20 (NASA). Aléjese con el botón − para verlas mejor.`, "clima");
    }
  });
  const riesgos = $("#chip-riesgos");
  riesgos.addEventListener("click", () => {
    const mostrar = !riesgos.classList.contains("activo");
    alternarRiesgos(mostrar);
    riesgos.classList.toggle("activo", mostrar);
    riesgos.setAttribute("aria-pressed", String(mostrar));
  });
}

// ---------------------------------------------------------------- buscador
function buscar(texto) {
  const buscado = sinTildes(texto.trim());
  if (buscado.length < 2) return [];
  const sectores = (estado.escenario?.sectores_geojson.features ?? [])
    .filter((f) => sinTildes(f.properties.nombre).includes(buscado))
    .map((f) => ({ tipo: "sector", id: f.properties.id, nombre: f.properties.nombre, detalle: "Sector del escenario" }));
  const ciudades = (estado.ciudades ?? [])
    .filter((c) => sinTildes(c.nombre).includes(buscado))
    .sort((a, b) => sinTildes(a.nombre).indexOf(buscado) - sinTildes(b.nombre).indexOf(buscado))
    .map((c) => ({ tipo: "ciudad", id: c.id, nombre: c.nombre, detalle: c.escenario_id ? `${c.provincia} · con escenario de simulación` : c.provincia }));
  return [...sectores, ...ciudades].slice(0, 7);
}

function elegir(tipo, id) {
  if (tipo === "sector") {
    enfocarSector(id);
    return;
  }
  const ciudad = estado.ciudades.find((c) => c.id === id);
  if (ciudad.escenario_id && ciudad.escenario_id !== estado.escenario?.id) {
    const selector = $("#selector-escenario");
    selector.value = ciudad.escenario_id;
    selector.dispatchEvent(new Event("change"));
  } else if (ciudad.escenario_id) {
    centrarEscenario();
  } else {
    obtenerMapa().setView([ciudad.lat, ciudad.lng], 13);
    aviso(`${ciudad.nombre} no tiene escenario de simulación; se muestra solo el mapa.`);
  }
}

function iniciarBuscador() {
  const campo = $("#buscar-mapa");
  const lista = $("#resultados-mapa");
  const cerrar = () => { lista.hidden = true; };
  campo.addEventListener("input", () => {
    const resultados = buscar(campo.value);
    lista.hidden = campo.value.trim().length < 2;
    lista.innerHTML = resultados.length
      ? resultados.map((r) => `<li><button type="button" data-tipo="${r.tipo}" data-id="${escaparHTML(r.id)}">
          <strong>${escaparHTML(r.nombre)}</strong><span>${escaparHTML(r.detalle)}</span></button></li>`).join("")
      : `<li class="vacio">Sin resultados</li>`;
  });
  campo.addEventListener("keydown", (e) => {
    if (e.key === "Enter") lista.querySelector("button")?.click();
    if (e.key === "Escape") cerrar();
  });
  lista.addEventListener("click", (e) => {
    const boton = e.target.closest("button");
    if (!boton) return;
    elegir(boton.dataset.tipo, boton.dataset.id);
    campo.value = "";
    cerrar();
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".buscador-mapa")) cerrar(); });
}

// ---------------------------------------------------------------- lluvia rápida
function iniciarLluviaRapida() {
  $$("[data-lluvia]").forEach((boton) => boton.addEventListener("click", () => {
    $(`[data-preset="${boton.dataset.lluvia}"]`).click();
  }));
  const marcar = () => {
    const tipo = estado.parametros.lluvia_horaria_mm_h ? null : $("[data-preset].activo")?.dataset.preset;
    $$("[data-lluvia]").forEach((b) => b.classList.toggle("activo", b.dataset.lluvia === tipo));
  };
  escuchar("resultado", marcar);
}

// ---------------------------------------------------------------- tarjeta de alerta
let alertaActual = null;

function pintarAlerta(resultado) {
  const tarjeta = $("#tarjeta-alerta");
  const alerta = [...resultado.alertas].sort((a, b) => b.indice - a.indice)[0];
  if (!alerta) {
    tarjeta.hidden = true;
    alertaActual = null;
    return;
  }
  const sector = resultado.sectores.find((s) => s.sector_id === alerta.sector_id);
  const critica = alerta.tipo === "critica";
  if (alertaActual === `${alerta.sector_id}:${alerta.tipo}` && tarjeta.dataset.cerrada === "si") return;
  alertaActual = `${alerta.sector_id}:${alerta.tipo}`;
  tarjeta.dataset.cerrada = "no";
  tarjeta.dataset.tipo = alerta.tipo;
  tarjeta.dataset.sector = alerta.sector_id;
  $("#tarjeta-alerta-titulo").textContent = critica ? "Alerta crítica" : "Alerta preventiva";
  const otras = resultado.alertas.length - 1;
  $("#tarjeta-alerta-texto").textContent =
    `${sector.nombre}: índice ${numero(alerta.indice)}/100 y hasta ${numero(sector.profundidad_max_cm)} cm de agua` +
    (otras > 0 ? `. Hay ${otras} sector${otras > 1 ? "es" : ""} más en alerta.` : ".");
  tarjeta.hidden = false;
}

function iniciarTarjetaAlerta() {
  const tarjeta = $("#tarjeta-alerta");
  $("#tarjeta-alerta-cerrar").addEventListener("click", () => {
    tarjeta.hidden = true;
    tarjeta.dataset.cerrada = "si";
  });
  $("#tarjeta-alerta-ver").addEventListener("click", () => {
    if ($("#mapa").hidden) {
      estado.sectorSeleccionado = tarjeta.dataset.sector;
      emitir("sector", tarjeta.dataset.sector);
    } else {
      enfocarSector(tarjeta.dataset.sector);
    }
  });
  escuchar("resultado", pintarAlerta);
  escuchar("escenario", () => { tarjeta.hidden = true; alertaActual = null; });
}

export function iniciarInicio() {
  iniciarCapas();
  iniciarBuscador();
  iniciarLluviaRapida();
  iniciarTarjetaAlerta();
  $("#boton-centrar-mapa").addEventListener("click", centrarEscenario);
  $("#boton-streetview").addEventListener("click", () => {
    const centro = obtenerMapa().getCenter();
    window.open(enlaceStreetView(centro.lat.toFixed(6), centro.lng.toFixed(6)), "_blank", "noopener");
  });
}
