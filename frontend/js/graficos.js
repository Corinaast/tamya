// Gráficos estadísticos con Chart.js · Responsable: Frontend y UX
/* global Chart */
import { NIVELES } from "./config.js";
import { escuchar, estado } from "./estado.js";
import { colorTema, formatoTiempo, numero } from "./ui.js";

const graficos = {};

// Colores de las series según el tema (validados para fondo claro y para fondo oscuro)
export const serie = (i) => colorTema(`--serie-${i + 1}`);

export function aplicarTema() {
  Chart.defaults.color = colorTema("--texto-2");
  Chart.defaults.borderColor = colorTema("--rejilla");
  Chart.defaults.font.family = '"Segoe UI", system-ui, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.tooltip.backgroundColor = colorTema("--superficie");
  Chart.defaults.plugins.tooltip.titleColor = colorTema("--texto");
  Chart.defaults.plugins.tooltip.bodyColor = colorTema("--texto");
  Chart.defaults.plugins.tooltip.borderColor = colorTema("--borde");
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 10;
}

// Dibuja una línea vertical en el momento elegido en la línea de tiempo.
const marcadorTiempo = {
  id: "marcadorTiempo",
  afterDatasetsDraw(chart) {
    const x = chart.scales.x?.getPixelForValue(estado.pasoActual);
    if (x === undefined || Number.isNaN(x)) return;
    const { top, bottom } = chart.chartArea;
    const ctx = chart.ctx;
    ctx.save();
    ctx.strokeStyle = colorTema("--marcador-tiempo");
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    ctx.restore();
  },
};

const ejeTiempo = {
  ticks: { maxTicksLimit: 8, maxRotation: 0 },
  grid: { display: false },
  title: { display: true, text: "Tiempo desde el inicio de la lluvia" },
};

function crearGraficos() {
  graficos.agua = new Chart(document.getElementById("grafico-agua"), {
    type: "line",
    data: { labels: [], datasets: [] },
    options: {
      interaction: { mode: "index", intersect: false },
      scales: { x: ejeTiempo, y: { beginAtZero: true, title: { display: true, text: "cm" } } },
      plugins: {
        legend: { position: "bottom" },
        tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${numero(c.parsed.y, 1)} cm` } },
      },
    },
    plugins: [marcadorTiempo],
  });

  graficos.cauce = new Chart(document.getElementById("grafico-cauce"), {
    type: "line",
    data: { labels: [], datasets: [] },
    options: {
      interaction: { mode: "index", intersect: false },
      scales: { x: ejeTiempo, y: { beginAtZero: true, title: { display: true, text: "m" } } },
      plugins: {
        legend: { position: "bottom" },
        tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${numero(c.parsed.y, 2)} m` } },
      },
    },
    plugins: [marcadorTiempo],
  });

  graficos.lluvia = new Chart(document.getElementById("grafico-lluvia"), {
    type: "bar",
    data: { labels: [], datasets: [] },
    options: {
      scales: { x: ejeTiempo, y: { beginAtZero: true, title: { display: true, text: "mm/h" } } },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => ` ${numero(c.parsed.y, 1)} mm/h` } },
      },
    },
    plugins: [marcadorTiempo],
  });

  graficos.indice = new Chart(document.getElementById("grafico-indice"), {
    type: "bar",
    data: { labels: [], datasets: [] },
    options: {
      indexAxis: "y",
      scales: {
        x: { min: 0, max: 100, title: { display: true, text: "Índice de riesgo" } },
        y: { grid: { display: false } },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => {
              const s = c.chart.$sectores[c.dataIndex];
              return ` ${numero(s.indice, 1)} · nivel ${NIVELES[s.nivel].etiqueta}`;
            },
          },
        },
      },
    },
  });
}

function actualizar(resultado) {
  const etiquetas = resultado.series.minutos.map(formatoTiempo);
  const principales = resultado.sectores.slice(0, 4);

  graficos.agua.data.labels = etiquetas;
  graficos.agua.data.datasets = principales.map((s, i) => ({
    label: s.nombre,
    data: resultado.series.profundidad_cm[s.sector_id],
    borderColor: serie(i),
    backgroundColor: serie(i),
    borderWidth: 2,
    pointRadius: 0,
    pointHoverRadius: 5,
    tension: 0.25,
  }));

  graficos.cauce.data.labels = etiquetas;
  graficos.cauce.data.datasets = [
    {
      label: "Nivel del cauce",
      data: resultado.series.nivel_cauce_m,
      borderColor: serie(0),
      backgroundColor: `${serie(0)}26`,
      fill: true,
      borderWidth: 2,
      pointRadius: 0,
      tension: 0.25,
    },
    {
      label: "Nivel de desborde",
      data: etiquetas.map(() => resultado.resumen.nivel_desborde_m),
      borderColor: colorTema("--texto-3"),
      borderDash: [6, 5],
      borderWidth: 1.5,
      pointRadius: 0,
    },
  ];

  graficos.lluvia.data.labels = etiquetas;
  graficos.lluvia.data.datasets = [{
    label: "Lluvia",
    data: resultado.series.lluvia_mm_h,
    backgroundColor: (resultado.parametros.origen_lluvia ?? "simulada") === "simulada" ? serie(1) : serie(2),
    borderRadius: { topLeft: 4, topRight: 4 },
    borderSkipped: "bottom",
    categoryPercentage: 0.9,
    barPercentage: 0.9,
  }];

  const ordenados = [...resultado.sectores].sort((a, b) => b.indice - a.indice);
  graficos.indice.$sectores = ordenados;
  graficos.indice.data.labels = ordenados.map((s) => `${NIVELES[s.nivel].icono} ${s.nombre}`);
  graficos.indice.data.datasets = [{
    label: "Índice",
    data: ordenados.map((s) => s.indice),
    backgroundColor: ordenados.map((s) => NIVELES[s.nivel].color),
    borderRadius: { topRight: 4, bottomRight: 4 },
    borderSkipped: "left",
    barPercentage: 0.75,
  }];

  Object.values(graficos).forEach((g) => g.update("none"));
}

export function iniciarGraficos() {
  aplicarTema();
  crearGraficos();
  escuchar("resultado", actualizar);
  escuchar("paso", () => ["agua", "cauce", "lluvia"].forEach((k) => graficos[k].draw()));
  // Los gráficos viven en Estadísticas: mientras la sección está oculta miden cero y hay que reajustarlos al abrirla
  escuchar("vista:mostrada", (id) => {
    if (id !== "vista-estadisticas") return;
    requestAnimationFrame(() => Object.values(graficos).forEach((g) => { g.resize(); g.update("none"); }));
  });
  escuchar("tema", () => {
    aplicarTema();
    if (estado.resultado) actualizar(estado.resultado);
    else Object.values(graficos).forEach((g) => g.update("none"));
  });
}
