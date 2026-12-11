// Panel de alertas preventivas y críticas · Responsable: Alertas, IA y Pruebas
import { api } from "./api.js";
import { abrirAviso } from "./aviso.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, $$, aviso, escaparHTML, numero } from "./ui.js";

let vista = "actual"; // "actual" o "registradas"

function tarjeta(alerta, conBoton) {
  const titulo = alerta.tipo === "critica" ? "■ Alerta crítica" : "◆ Alerta preventiva";
  const clase = alerta.tipo === "critica" ? "nivel-critico" : "nivel-alto";
  return `
    <li class="alerta ${alerta.tipo}" data-sector="${alerta.sector_id}">
      <div class="alerta-cabecera">
        <span class="nivel ${clase}">${titulo}</span>
        <strong>${numero(alerta.indice)}/100</strong>
      </div>
      <div>${escaparHTML(alerta.mensaje)}</div>
      ${alerta.aviso ? `<button class="boton-mini boton-aviso" data-aviso="${alerta.sector_id}">Avisar a la comunidad</button>` : ""}
      ${conBoton ? `<button class="boton-mini" data-atender="${alerta.id}">Marcar atendida · #${alerta.id}</button>` : ""}
    </li>`;
}

function renderActual() {
  const lista = $("#lista-alertas");
  const alertas = estado.resultado?.alertas ?? [];
  if (!estado.resultado) {
    lista.innerHTML = `<li class="vacio">Ejecute una simulación.</li>`;
  } else if (!alertas.length) {
    lista.innerHTML = `<li class="vacio">Sin alertas: ningún sector alcanza un índice de 50.</li>`;
  } else {
    lista.innerHTML = alertas.map((a) => tarjeta(a, false)).join("");
  }
}

async function renderRegistradas() {
  const lista = $("#lista-alertas");
  try {
    const alertas = await api.alertas(estado.escenario?.id);
    lista.innerHTML = alertas.length
      ? alertas.map((a) => tarjeta(a, true)).join("")
      : `<li class="vacio">No hay alertas activas registradas. Guarde una simulación para registrarlas.</li>`;
  } catch (error) {
    lista.innerHTML = `<li class="vacio">${escaparHTML(error.message)}</li>`;
  }
}

function render() {
  return vista === "actual" ? renderActual() : renderRegistradas();
}

export function iniciarAlertas() {
  $$("[data-alertas]").forEach((boton) => boton.addEventListener("click", () => {
    vista = boton.dataset.alertas;
    $$("[data-alertas]").forEach((b) => b.classList.toggle("activo", b === boton));
    render();
  }));

  $("#lista-alertas").addEventListener("click", async (evento) => {
    const botonAviso = evento.target.closest("[data-aviso]");
    if (botonAviso) {
      abrirAviso(estado.resultado?.alertas.find((a) => a.sector_id === botonAviso.dataset.aviso));
      return;
    }
    const atender = evento.target.closest("[data-atender]");
    if (atender) {
      try {
        await api.atenderAlerta(atender.dataset.atender);
        aviso(`Alerta #${atender.dataset.atender} marcada como atendida.`);
        renderRegistradas();
      } catch (error) {
        aviso(error.message, "error");
      }
      return;
    }
    const item = evento.target.closest("[data-sector]");
    if (item) {
      estado.sectorSeleccionado = item.dataset.sector;
      emitir("sector", item.dataset.sector);
    }
  });

  escuchar("resultado", () => { if (vista === "actual") renderActual(); });
  escuchar("historial", () => { if (vista === "registradas") renderRegistradas(); });
  escuchar("escenario", render);
}
