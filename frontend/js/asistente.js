// Chat del asistente explicativo · Responsable: Alertas, IA y Pruebas
import { api } from "./api.js";
import { escuchar, estado } from "./estado.js";
import { $, aviso } from "./ui.js";

function agregarMensaje(texto, autor, fuentes = []) {
  const caja = document.createElement("div");
  caja.className = `mensaje ${autor}`;
  caja.textContent = texto; // textContent evita inyectar HTML
  if (fuentes.length) {
    const pie = document.createElement("div");
    pie.className = "fuentes";
    pie.textContent = "Datos usados: " + fuentes.join(" · ");
    caja.append(pie);
  }
  $("#chat").append(caja);
  $("#chat").scrollTop = $("#chat").scrollHeight;
  return caja;
}

function mostrarSugerencias(lista) {
  const contenedor = $("#sugerencias");
  contenedor.innerHTML = "";
  for (const pregunta of lista) {
    const boton = document.createElement("button");
    boton.className = "boton-mini";
    boton.type = "button";
    boton.textContent = pregunta;
    boton.addEventListener("click", () => preguntar(pregunta));
    contenedor.append(boton);
  }
}

export async function preguntar(pregunta) {
  const texto = pregunta.trim();
  if (!texto) return;
  if (!estado.resultado) {
    aviso("Primero ejecute una simulación.", "error");
    return;
  }
  agregarMensaje(texto, "usuario");
  const espera = agregarMensaje("Analizando los datos de la simulación...", "asistente");
  const consulta = {
    pregunta: texto,
    sector_id: estado.sectorSeleccionado,
    ...(estado.resultado.id
      ? { simulacion_id: estado.resultado.id }
      : { parametros: { ...estado.resultado.parametros, escenario_id: estado.resultado.escenario_id } }),
  };
  try {
    const r = await api.consultar(consulta);
    espera.remove();
    agregarMensaje(r.respuesta, "asistente", r.fuentes);
    $("#modo-asistente").textContent = `modo ${r.modo}`;
    mostrarSugerencias(r.sugerencias);
  } catch (error) {
    espera.textContent = `No pude responder: ${error.message}`;
  }
}

export async function iniciarAsistente() {
  try {
    const info = await api.asistenteInfo();
    $("#modo-asistente").textContent = `modo ${info.modo}`;
    mostrarSugerencias(info.sugerencias.slice(0, 4));
  } catch {
    mostrarSugerencias([]);
  }
  agregarMensaje(
    "Hola, soy el asistente de TAMYA. Explico las alertas y el riesgo de cada sector usando solo los datos " +
    "de la simulación, sea con lluvia simulada o con lluvia real de Open-Meteo. Los sectores son demostrativos " +
    "y no reemplazo los avisos oficiales del INAMHI ni de la SGR.", "asistente");

  $("#form-asistente").addEventListener("submit", (evento) => {
    evento.preventDefault();
    const campo = $("#pregunta");
    preguntar(campo.value);
    campo.value = "";
  });
  escuchar("preguntar", preguntar);
}
