// Clima real: pronóstico, días lluviosos y fuentes oficiales · Responsable: Coordinación y GIS
//
// Los datos vienen de Open-Meteo a través de la API de TAMYA (/api/clima). Con ellos se puede
// proyectar el pronóstico de las próximas 24 horas o revivir un día lluvioso real sobre el
// escenario. La banda de origen del panel dice siempre de dónde sale la lluvia que se ve.
/* global Chart */
import { api } from "./api.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, aviso, colorTema, escaparHTML, numero } from "./ui.js";

const ICONOS = {
  despejado: "i-sol", noche: "i-luna", nublado: "i-nube", neblina: "i-neblina",
  llovizna: "i-llovizna", lluvia: "i-lluvia", tormenta: "i-tormenta", nieve: "i-nieve",
};

let pronostico = null;          // última respuesta de /api/clima/pronostico
let diasCargados = null;        // id del escenario cuyos días lluviosos ya se mostraron
const avisados = new Set();     // escenarios cuyo pronóstico ya se avisó en esta sesión
const graficos = {};

const icono = (clave) => `<svg class="icono" aria-hidden="true"><use href="#${ICONOS[clave] ?? "i-nube"}"/></svg>`;
const hora = (iso) => iso.slice(11, 16);
const fechaLarga = (iso) => new Date(`${iso.slice(0, 10)}T12:00`)
  .toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" });

// ---------------------------------------------------------------- pronóstico
async function cargarPronostico() {
  if (!estado.escenario) return;
  const escenarioId = estado.escenario.id;
  try {
    const datos = await api.pronostico(escenarioId);
    if (estado.escenario?.id !== escenarioId) return; // cambiaron de escenario mientras tanto
    pronostico = datos;
    pintarChip();
    pintarActual();
    pintarGraficos();
    vigilar();
  } catch (error) {
    pronostico = null;
    const chip = $("#chip-clima");
    chip.classList.add("sin-datos");
    chip.innerHTML = `${icono("nublado")}<span class="chip-texto">Clima sin conexión</span>`;
    chip.title = error.message;
    $("#clima-actual").innerHTML =
      `<p class="vacio">No se pudo consultar el clima real: ${escaparHTML(error.message)}<br>` +
      `El simulador sigue funcionando con lluvia simulada.</p>`;
  }
}

function pintarChip() {
  const { actual, resumen } = pronostico;
  const chip = $("#chip-clima");
  chip.classList.remove("sin-datos");
  chip.innerHTML =
    `${icono(actual.icono)}<span class="chip-texto">${numero(actual.temperatura_c, 1)} °C ` +
    `<span class="chip-lluvia">· lluvia ${resumen.probabilidad_max} %</span></span>`;
  chip.title = `${actual.descripcion} ahora. Probabilidad máxima de lluvia en las próximas 24 horas: ` +
    `${resumen.probabilidad_max} %. Fuente: Open-Meteo.`;
}

function pintarActual() {
  const { actual, resumen, horas } = pronostico;
  $("#clima-actual").innerHTML = `
    <div class="clima-ahora">
      ${icono(actual.icono)}
      <div>
        <div class="clima-temperatura">${numero(actual.temperatura_c, 1)} °C</div>
        <div class="clima-descripcion">${escaparHTML(actual.descripcion)} · humedad ${actual.humedad_pct} %</div>
        <p class="fuente-datos">${escaparHTML(estado.escenario.region)} · dato de las ${hora(actual.hora)}</p>
      </div>
    </div>
    <div class="clima-respuesta ${resumen.llovera ? "llovera" : ""}">
      <strong>¿Va a llover? ${resumen.llovera ? "Sí, se espera lluvia." : "No se espera lluvia importante."}</strong>
      ${escaparHTML(resumen.texto)}
    </div>
    <dl class="clima-datos">
      <div><dt>Lluvia en ${horas.length} h</dt><dd>${numero(resumen.lluvia_total_mm, 1)} mm</dd></div>
      <div><dt>Hora más fuerte</dt><dd>${resumen.lluvia_max_mm_h > 0 ? `${hora(resumen.hora_max)} · ${numero(resumen.lluvia_max_mm_h, 1)} mm` : "Sin lluvia"}</dd></div>
      <div><dt>Temperatura</dt><dd>${numero(resumen.temp_min_c, 0)} a ${numero(resumen.temp_max_c, 0)} °C</dd></div>
    </dl>
    <button class="boton primario" id="boton-proyectar">Proyectar las próximas ${horas.length} horas en el escenario</button>
    <p class="fuente-datos">Pronóstico de modelos meteorológicos de Open-Meteo para la ubicación referencial del escenario. No es el pronóstico oficial del INAMHI.</p>`;
  $("#boton-proyectar").addEventListener("click", proyectarPronostico);
}

function vigilar() {
  // Vigilancia: si el pronóstico real trae lluvia, TAMYA lo dice apenas se abre el escenario
  const id = estado.escenario.id;
  if (avisados.has(id) || !pronostico.resumen.llovera) return;
  avisados.add(id);
  aviso(`Pronóstico real para ${estado.escenario.region}: ${pronostico.resumen.texto} ` +
        "Use «Proyectar» en Clima y pronóstico para ver su efecto en los sectores.", "clima");
}

// ---------------------------------------------------------------- usar la lluvia real en el simulador
function usarLluviaReal(serie, origen, descripcion) {
  emitir("parametros", {
    ...estado.parametros,
    tipo_lluvia: "personalizada",
    patron: "uniforme",
    intensidad_mm_h: Math.max(...serie),
    duracion_h: serie.length,
    origen_lluvia: origen,
    lluvia_horaria_mm_h: serie,
  });
  estado.descripcionLluvia = descripcion;
  emitir("vista", "vista-panel");
  emitir("resimular");
}

function proyectarPronostico() {
  if (!pronostico) return;
  const { horas, resumen, serie_mm_h: serie } = pronostico;
  const desde = `${hora(horas[0].hora)} del ${horas[0].hora.slice(8, 10)}/${horas[0].hora.slice(5, 7)}`;
  usarLluviaReal(serie, "pronostico",
    `Pronóstico de Open-Meteo desde las ${desde}: ${numero(resumen.lluvia_total_mm, 1)} mm en ` +
    `${horas.length} horas, hora más fuerte con ${numero(resumen.lluvia_max_mm_h, 1)} mm.`);
  if (resumen.lluvia_total_mm < 0.5) {
    aviso("El pronóstico casi no trae lluvia: la proyección muestra el escenario sin agua acumulada.", "clima");
  }
}

async function revivirDia(fecha) {
  try {
    const datos = await api.historicoDia(estado.escenario.id, fecha);
    usarLluviaReal(datos.serie_mm_h, "historico",
      `Lluvia real del ${fechaLarga(fecha)} según el reanálisis ERA5 de Open-Meteo: ` +
      `${numero(datos.lluvia_total_mm, 1)} mm en el día, hora más fuerte con ${numero(datos.lluvia_max_mm_h, 1)} mm.`);
  } catch (error) {
    aviso(`No se pudo traer ese día: ${error.message}`, "error");
  }
}

// ---------------------------------------------------------------- días lluviosos y fuentes
async function cargarDias() {
  if (!estado.escenario || diasCargados === estado.escenario.id) return;
  const contenedor = $("#dias-lluviosos");
  contenedor.innerHTML = `<p class="vacio">Buscando los días más lluviosos…</p>`;
  try {
    const datos = await api.diasLluviosos(estado.escenario.id);
    diasCargados = estado.escenario.id;
    const maximo = Math.max(...datos.dias.map((d) => d.lluvia_mm), 1);
    contenedor.innerHTML = datos.dias.map((d) => `
      <button class="dia-lluvioso" data-fecha="${d.fecha}">
        <strong>${fechaLarga(d.fecha)}</strong><span>${numero(d.lluvia_mm, 1)} mm</span>
        <span class="barra-dia"><i style="width:${(d.lluvia_mm / maximo) * 100}%"></i></span>
      </button>`).join("") || `<p class="vacio">No hay días con lluvia en el periodo.</p>`;
  } catch (error) {
    contenedor.innerHTML = `<p class="vacio">${escaparHTML(error.message)}</p>`;
  }
}

async function cargarFuentes() {
  try {
    const { datos, oficiales } = await api.fuentesClima();
    $("#fuentes-oficiales").innerHTML = oficiales.map((f) => `
      <li><a href="${escaparHTML(f.url)}" target="_blank" rel="noopener noreferrer">${escaparHTML(f.nombre)}</a>
      <p>${escaparHTML(f.uso)}</p></li>`).join("");
    $("#fuente-clima").textContent = `Datos de clima: ${datos.nombre} (${datos.licencia}). ${datos.nota}`;
  } catch {
    $("#fuentes-oficiales").innerHTML = `<li class="vacio">Sin conexión con la API.</li>`;
  }
}

// ---------------------------------------------------------------- banda de origen en el panel
function pintarBanda(resultado) {
  const origen = resultado.parametros.origen_lluvia ?? "simulada";
  const banda = $("#banda-origen");
  banda.dataset.origen = origen;
  const textos = {
    simulada: ["i-controles", "Lluvia simulada",
      "Ajuste la intensidad y la duración con los controles, o use el clima real desde «Clima y pronóstico».",
      "Usar clima real"],
    pronostico: ["i-lluvia", "Proyección con el pronóstico real de las próximas horas",
      "Lluvia pronosticada por Open-Meteo aplicada al escenario demostrativo.", "Volver a lluvia simulada"],
    historico: ["i-revivir", "Reproducción de un día de lluvia real",
      "Lluvia medida por el reanálisis ERA5 aplicada al escenario demostrativo.", "Volver a lluvia simulada"],
  };
  const [simbolo, titulo, detalle, boton] = textos[origen] ?? textos.simulada;
  banda.querySelector("use").setAttribute("href", `#${simbolo}`);
  $("#origen-titulo").textContent = titulo;
  $("#origen-detalle").textContent = origen === "simulada" ? detalle : (estado.descripcionLluvia ?? detalle);
  const accion = $("#boton-origen");
  accion.textContent = boton;
  accion.dataset.accionOrigen = origen === "simulada" ? "clima" : "simulada";
}

// ---------------------------------------------------------------- gráficos del pronóstico
function crearGraficos() {
  const ejeHoras = { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } };
  graficos.lluvia = new Chart($("#grafico-clima-lluvia"), {
    type: "bar",
    data: { labels: [], datasets: [] },
    options: {
      scales: { x: ejeHoras, y: { beginAtZero: true, suggestedMax: 2, title: { display: true, text: "mm" } } },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (c) => `${pronostico.horas[c[0].dataIndex].hora.slice(11, 16)} · ${pronostico.horas[c[0].dataIndex].descripcion}`,
            label: (c) => ` ${numero(c.parsed.y, 1)} mm · probabilidad ${pronostico.horas[c.dataIndex].probabilidad} %`,
          },
        },
      },
    },
  });
  graficos.temperatura = new Chart($("#grafico-clima-temperatura"), {
    type: "line",
    data: { labels: [], datasets: [] },
    options: {
      interaction: { mode: "index", intersect: false },
      scales: { x: ejeHoras, y: { title: { display: true, text: "°C" } } },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => ` ${numero(c.parsed.y, 1)} °C` } },
      },
    },
  });
}

function pintarGraficos() {
  if (!pronostico) return;
  const etiquetas = pronostico.horas.map((h) => `${h.hora.slice(11, 13)} h`);
  graficos.lluvia.data.labels = etiquetas;
  graficos.lluvia.data.datasets = [{
    label: "Lluvia",
    data: pronostico.horas.map((h) => h.lluvia_mm),
    backgroundColor: colorTema("--serie-1"),
    borderRadius: { topLeft: 4, topRight: 4 },
    borderSkipped: "bottom",
    categoryPercentage: 0.9,
    barPercentage: 0.9,
  }];
  graficos.temperatura.data.labels = etiquetas;
  graficos.temperatura.data.datasets = [{
    label: "Temperatura",
    data: pronostico.horas.map((h) => h.temperatura_c),
    borderColor: colorTema("--serie-4"),
    backgroundColor: colorTema("--serie-4"),
    borderWidth: 2,
    pointRadius: 0,
    pointHoverRadius: 5,
    tension: 0.3,
  }];
  Object.values(graficos).forEach((g) => g.update("none"));
}

// ---------------------------------------------------------------- inicio
export function iniciarClima() {
  crearGraficos();
  cargarFuentes();

  $("#chip-clima").addEventListener("click", () => emitir("vista", "vista-clima"));
  $("#boton-recargar-clima").addEventListener("click", () => {
    diasCargados = null;
    cargarPronostico();
    cargarDias();
  });
  $("#dias-lluviosos").addEventListener("click", (e) => {
    const boton = e.target.closest("[data-fecha]");
    if (boton) revivirDia(boton.dataset.fecha);
  });
  $("#boton-origen").addEventListener("click", (e) => {
    if (e.currentTarget.dataset.accionOrigen === "clima") emitir("vista", "vista-clima");
    else emitir("lluvia:simulada");
  });

  escuchar("escenario", () => {
    pronostico = null;
    diasCargados = null;
    cargarPronostico();
    if (!$("#vista-clima").hidden) cargarDias();
  });
  escuchar("vista:mostrada", (id) => { if (id === "vista-clima") cargarDias(); });
  escuchar("resultado", pintarBanda);
  escuchar("tema", pintarGraficos);
}
