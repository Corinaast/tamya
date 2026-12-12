// Reportes: vista previa del informe y descarga en PDF o Excel · Responsable: Frontend y UX
import { api } from "./api.js";
import { API_BASE, NIVELES, TIPOS_INCIDENTE } from "./config.js";
import { escuchar, estado } from "./estado.js";
import { $, aviso, conCarga, escaparHTML, formatoTiempo, insigniaNivel, numero } from "./ui.js";

function textoLluvia(p) {
  const origen = p.origen_lluvia ?? "simulada";
  if (origen === "pronostico") return `Pronóstico real de Open-Meteo, ${numero(p.duracion_h)} h`;
  if (origen === "historico") return `Día real del archivo de Open-Meteo, ${numero(p.duracion_h)} h`;
  return `Simulada: ${numero(p.intensidad_mm_h)} mm/h durante ${numero(p.duracion_h, 1)} h`;
}

// Croquis de los sectores coloreados por nivel, igual al que lleva el PDF
function croquis(resultado) {
  const escenario = estado.escenario;
  const sectores = escenario.sectores_geojson.features;
  const cauce = escenario.cauce_geojson.geometry.coordinates;
  const puntos = [...sectores.flatMap((f) => f.geometry.coordinates[0]), ...cauce];
  const xs = puntos.map((p) => p[0]), ys = puntos.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const ancho = 600, alto = 260, margen = 14;
  const escala = Math.min((ancho - 2 * margen) / (maxX - minX), (alto - 2 * margen) / (maxY - minY));
  const dx = (ancho - (maxX - minX) * escala) / 2, dy = (alto - (maxY - minY) * escala) / 2;
  const xy = ([x, y]) => `${(dx + (x - minX) * escala).toFixed(1)},${(alto - dy - (y - minY) * escala).toFixed(1)}`;
  const niveles = Object.fromEntries(resultado.sectores.map((s) => [s.sector_id, s.nivel]));
  const poligonos = sectores.map((f) => {
    const [cx, cy] = xy([f.properties.centroide[1], f.properties.centroide[0]]).split(",");
    return `<polygon points="${f.geometry.coordinates[0].map(xy).join(" ")}" fill="${NIVELES[niveles[f.properties.id] ?? "bajo"].color}" fill-opacity="0.8" stroke="#fff" stroke-width="1.5"/>
      <text x="${cx}" y="${cy}" text-anchor="middle" font-size="7.5" fill="#0b1728">${escaparHTML(f.properties.nombre)}</text>`;
  }).join("");
  return `<svg class="croquis" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Croquis de los sectores por nivel de riesgo">
    <rect width="${ancho}" height="${alto}" fill="#eef3f8" rx="8"/>${poligonos}
    <polyline points="${cauce.map(xy).join(" ")}" fill="none" stroke="#1e9bd1" stroke-width="3" stroke-linecap="round"/></svg>`;
}

function pintar() {
  const r = estado.resultado;
  if (!r || !estado.escenario) return;
  const resumen = r.resumen;
  $("#reporte-contenido").innerHTML = `
    <div><dt>Escenario</dt><dd>${escaparHTML(r.escenario_nombre)}</dd></div>
    <div><dt>Lluvia</dt><dd>${escaparHTML(textoLluvia(r.parametros))}</dd></div>
    <div><dt>Sectores</dt><dd>${resumen.total_sectores}</dd></div>
    <div><dt>Alertas</dt><dd>${r.alertas.length}</dd></div>
    <div><dt>Incidentes</dt><dd>${estado.incidentes.length}</dd></div>`;

  const sectores = [...r.sectores].sort((a, b) => a.prioridad - b.prioridad);
  const conFoto = estado.incidentes.filter((i) => i.foto_url).slice(0, 6);
  $("#reporte-previa").innerHTML = `
    <header class="reporte-encabezado">
      <div><strong>TAMYA</strong><span>Territorio, Agua, Monitoreo y Alerta</span></div>
      <div><h3>Reporte de riesgo por lluvia</h3><span>${escaparHTML(r.escenario_nombre)}</span></div>
      <div><span>Generado el</span><strong>${new Date().toLocaleString("es-EC", { dateStyle: "short", timeStyle: "short" })}</strong></div>
    </header>
    <p class="reporte-linea">${escaparHTML(estado.escenario.region)} · ${escaparHTML(textoLluvia(r.parametros))}</p>
    <div class="reporte-kpis">
      <div><span>Índice máximo</span><strong>${numero(resumen.indice_max)} / 100</strong>${insigniaNivel(resumen.nivel_max)}</div>
      <div><span>Sectores en alerta</span><strong>${resumen.sectores_en_alerta} de ${resumen.total_sectores}</strong></div>
      <div><span>Población expuesta</span><strong>${numero(resumen.poblacion_expuesta)}</strong></div>
      <div><span>Nivel del cauce</span><strong>${numero(resumen.nivel_cauce_max_m, 2)} m</strong>${resumen.desborde ? '<span class="nivel nivel-critico">■ Desborde</span>' : ""}</div>
      <div><span>Lluvia acumulada</span><strong>${numero(resumen.lluvia_acumulada_mm)} mm</strong></div>
    </div>
    <h4>Mapa de riesgo</h4>
    ${croquis(r)}
    <h4>Sectores por prioridad</h4>
    <table class="tabla">
      <thead><tr><th>#</th><th>Sector</th><th>Nivel</th><th>Índice</th><th>Agua máx.</th><th>Pico</th><th>Población</th></tr></thead>
      <tbody>${sectores.map((s) => `<tr><td>${s.prioridad}</td><td>${escaparHTML(s.nombre)}</td><td>${insigniaNivel(s.nivel)}</td>
        <td class="numero">${numero(s.indice)}</td><td class="numero">${numero(s.profundidad_max_cm)} cm</td>
        <td class="numero">${formatoTiempo(s.minuto_pico)}</td><td class="numero">${numero(s.poblacion)}</td></tr>`).join("")}</tbody>
    </table>
    <h4>Alertas generadas</h4>
    ${r.alertas.length
    ? `<ul class="reporte-alertas">${r.alertas.map((a) => `<li class="${a.tipo}">${escaparHTML(a.mensaje)}</li>`).join("")}</ul>`
    : "<p>Con esta lluvia ningún sector llega al nivel de alerta.</p>"}
    <h4>Incidentes registrados (${estado.incidentes.length})</h4>
    ${conFoto.length ? `<div class="reporte-fotos">${conFoto.map((i) => `<figure><img src="${API_BASE}${i.foto_url}" alt="Fotografía del incidente"><figcaption>${escaparHTML(TIPOS_INCIDENTE[i.tipo]?.etiqueta ?? i.tipo)}</figcaption></figure>`).join("")}</div>` : ""}
    <ul class="reporte-incidentes">${estado.incidentes.slice(0, 8).map((i) => `<li><strong>${escaparHTML(TIPOS_INCIDENTE[i.tipo]?.etiqueta ?? i.tipo)}</strong> · ${escaparHTML(i.severidad)} · ${escaparHTML(i.descripcion)}</li>`).join("") || "<li>No hay incidentes registrados en este escenario.</li>"}</ul>
    <p class="reporte-pie">Prototipo académico con datos demostrativos. TAMYA no es un servicio oficial de predicción ni de emergencias. Emergencias reales: ECU 911.</p>`;
}

async function descargar(boton, tarea, formato) {
  if (!estado.resultado) return;
  await conCarga(boton, async () => {
    try {
      const nombre = await tarea(estado.parametros);
      aviso(`${formato} descargado: ${nombre}`);
    } catch (error) {
      aviso(`No se pudo generar el ${formato}: ${error.message}`, "error");
    }
  });
}

export function iniciarReportes() {
  escuchar("resultado", pintar);
  escuchar("incidentes", pintar);
  $("#reporte-pdf").addEventListener("click", (e) => descargar(e.currentTarget, api.reportePdf, "PDF"));
  $("#reporte-excel").addEventListener("click", (e) => descargar(e.currentTarget, api.reporteExcel, "Excel"));
  $("#reporte-imprimir").addEventListener("click", () => {
    document.documentElement.classList.add("imprimir-reporte");
    window.addEventListener("afterprint", () => document.documentElement.classList.remove("imprimir-reporte"), { once: true });
    window.print();
  });
}
