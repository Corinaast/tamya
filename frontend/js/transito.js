// Tránsito afectado por la lluvia (estimación) · Responsable: Coordinación y GIS
// No usa datos de tránsito reales: lo deduce de la lámina de agua simulada en cada sector.
import { escuchar, estado } from "./estado.js";
import { $, escaparHTML, numero } from "./ui.js";

export const ESTADOS_TRANSITO = {
  cerrada: { etiqueta: "Vía cerrada", icono: "■", clase: "nivel-critico", velocidad: 0 },
  lento: { etiqueta: "Tránsito lento", icono: "◆", clase: "nivel-alto", velocidad: 0.3 },
  precaucion: { etiqueta: "Con precaución", icono: "▲", clase: "nivel-moderado", velocidad: 0.7 },
  normal: { etiqueta: "Normal", icono: "●", clase: "nivel-bajo", velocidad: 1 },
};

// Con 30 cm de agua un auto liviano pierde tracción; con 10 cm ya se circula despacio.
export function estadoTransito(cm) {
  if (cm >= 30) return "cerrada";
  if (cm >= 10) return "lento";
  if (cm >= 3) return "precaucion";
  return "normal";
}

function render() {
  const lista = $("#lista-transito");
  const r = estado.resultado;
  if (!r) {
    lista.innerHTML = `<li class="vacio">Ejecute una simulación.</li>`;
    return;
  }
  const filas = r.sectores
    .map((s) => ({ nombre: s.nombre, cm: r.series.profundidad_cm[s.sector_id]?.[estado.pasoActual] ?? 0 }))
    .map((s) => ({ ...s, clave: estadoTransito(s.cm) }))
    .filter((s) => s.clave !== "normal")
    .sort((a, b) => b.cm - a.cm);
  $("#resumen-transito").textContent = filas.length
    ? `${filas.filter((f) => f.clave === "cerrada").length} cerradas · ${filas.filter((f) => f.clave !== "cerrada").length} lentas`
    : "Sin problemas";
  lista.innerHTML = filas.length
    ? filas.map((f) => {
      const e = ESTADOS_TRANSITO[f.clave];
      return `<li><span class="nivel ${e.clase}">${e.icono} ${e.etiqueta}</span>
        <span class="transito-sector">${escaparHTML(f.nombre)}</span><span class="transito-cm">${numero(f.cm)} cm</span></li>`;
    }).join("")
    : `<li class="vacio">Tránsito normal: ninguna calle tiene agua acumulada en este momento.</li>`;
}

export function iniciarTransito() {
  escuchar("resultado", render);
  escuchar("paso", render);
  render();
}
