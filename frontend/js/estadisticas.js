// Pantalla de estadísticas: dona de niveles, sectores críticos e información clave
// Responsable: Frontend y UX
/* global Chart */
import { api } from "./api.js";
import { NIVELES } from "./config.js";
import { escuchar, estado } from "./estado.js";
import { $, colorTema, escaparHTML, formatoTiempo, insigniaNivel, numero } from "./ui.js";

const ORDEN = ["critico", "alto", "moderado", "bajo"];
let dona = null;

function pintarDona(resultado) {
  const conteo = Object.fromEntries(ORDEN.map((n) => [n, 0]));
  resultado.sectores.forEach((s) => { conteo[s.nivel] += 1; });
  const total = resultado.sectores.length;
  const datos = ORDEN.map((n) => conteo[n]);
  if (!dona) {
    dona = new Chart($("#grafico-niveles"), {
      type: "doughnut",
      data: {
        labels: ORDEN.map((n) => NIVELES[n].etiqueta),
        datasets: [{ data: datos, backgroundColor: ORDEN.map((n) => NIVELES[n].color), borderWidth: 2 }],
      },
      options: { cutout: "62%", plugins: { legend: { display: false } } },
    });
  } else {
    dona.data.datasets[0].data = datos;
  }
  dona.data.datasets[0].borderColor = colorTema("--superficie");
  dona.update();
  $("#leyenda-niveles").innerHTML = ORDEN.map((n) => `
    <li><span>${insigniaNivel(n)}</span><strong>${conteo[n]}</strong>
      <em>${numero(total ? (conteo[n] / total) * 100 : 0)} %</em></li>`).join("");
}

function pintarCriticos(resultado) {
  const enAlerta = resultado.sectores.filter((s) => s.indice >= 50).sort((a, b) => b.indice - a.indice);
  $("#tabla-criticos tbody").innerHTML = enAlerta.length
    ? enAlerta.map((s) => `
      <tr>
        <td>${insigniaNivel(s.nivel)} ${escaparHTML(s.nombre)}</td>
        <td class="numero">${numero(s.indice)}</td>
        <td class="numero">${numero(s.profundidad_max_cm)} cm</td>
        <td class="numero">${formatoTiempo(s.minuto_pico)}</td>
      </tr>`).join("")
    : `<tr><td colspan="4" class="vacio">Ningún sector llega al nivel de alerta con esta lluvia.</td></tr>`;
}

function pintarClave(resultado) {
  const r = resultado.resumen;
  const nivel = NIVELES[r.nivel_max].etiqueta.toLowerCase();
  const partes = [
    `El riesgo máximo en ${escaparHTML(resultado.escenario_nombre)} es <strong>${nivel}</strong> (índice ${numero(r.indice_max)} de 100), con ${escaparHTML(r.sector_mas_critico)} como el sector más comprometido.`,
    r.sectores_en_alerta
      ? `Hay ${r.sectores_en_alerta} de ${r.total_sectores} sectores en alerta y ${numero(r.poblacion_expuesta)} habitantes expuestos.`
      : "Ningún sector llega al nivel de alerta.",
    r.desborde
      ? `El cauce se desborda: llega a ${numero(r.nivel_cauce_max_m, 2)} m a las ${formatoTiempo(r.minuto_pico_cauce)}.`
      : `El cauce no se desborda: sube hasta ${numero(r.nivel_cauce_max_m, 2)} m de los ${numero(r.nivel_desborde_m, 2)} m que soporta.`,
  ];
  $("#estadisticas-clave").innerHTML = partes.join(" ");
  const real = (resultado.parametros.origen_lluvia ?? "simulada") !== "simulada";
  $("#estadisticas-subtitulo").textContent =
    `${resultado.escenario_nombre} · ${real ? "lluvia real de Open-Meteo" : "lluvia simulada"} · datos demostrativos de los sectores.`;
}

async function pintarTotales() {
  try {
    const t = await api.estadisticas();
    $("#estadisticas-totales").innerHTML = `
      <div><dt>Simulaciones guardadas</dt><dd>${numero(t.simulaciones_total)}</dd></div>
      <div><dt>Incidentes registrados</dt><dd>${numero(t.incidentes_total)}</dd></div>`;
  } catch { /* los totales son un complemento */ }
}

export function iniciarEstadisticas() {
  escuchar("resultado", (resultado) => {
    pintarDona(resultado);
    pintarCriticos(resultado);
    pintarClave(resultado);
  });
  escuchar("tema", () => { if (dona && estado.resultado) pintarDona(estado.resultado); });
  escuchar("vista:mostrada", (id) => {
    if (id !== "vista-estadisticas") return;
    pintarTotales();
    requestAnimationFrame(() => { dona?.resize(); dona?.update("none"); });
  });
  escuchar("incidentes", pintarTotales);
  escuchar("historial", pintarTotales);
}
