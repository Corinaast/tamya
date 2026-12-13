// Chat de Tamya, el asistente explicativo · Responsable: Alertas, IA y Pruebas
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

const PREGUNTA_ENVIOS = /whatsapp|avisos? enviad|mensajes? enviad|se envi[oó]|enviaste|a qui[eé]n/i;

// Tamya responde con la constancia guardada, sin inventar envíos
async function contarEnvios(texto) {
  agregarMensaje(texto, "usuario");
  try {
    const envios = await api.enviosWhatsApp();
    if (!envios.length) {
      agregarMensaje("Todavía no he enviado ningún aviso por WhatsApp. Simule una lluvia, entre a «Alertas por WhatsApp», "
        + "pulse «Preparar mensajes» y abra WhatsApp para una persona registrada.", "asistente");
      return;
    }
    const lineas = envios.slice(0, 5).map((e) =>
      `• ${e.enviado_en.slice(0, 16)} · ${e.nombre} (${e.telefono_mascara}), ${e.ciudad_nombre}, `
      + `${e.sectores === 1 ? "1 sector en alerta" : `${e.sectores} sectores en alerta`}`);
    agregarMensaje(`He enviado ${envios.length === 1 ? "1 aviso" : `${envios.length} avisos`} por WhatsApp. `
      + `Los más recientes:\n${lineas.join("\n")}`, "asistente", ["Registro de avisos enviados"]);
  } catch (error) {
    agregarMensaje(`No pude revisar los avisos enviados: ${error.message}`, "asistente");
  }
}

export async function preguntar(pregunta) {
  const texto = pregunta.trim();
  if (!texto) return;
  if (PREGUNTA_ENVIOS.test(texto)) return contarEnvios(texto);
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
    "Hola, soy Tamya. Explico las alertas y el riesgo de cada sector usando solo los datos " +
    "de la simulación, sea con lluvia simulada o con lluvia real de Open-Meteo. Los sectores son demostrativos " +
    "y no reemplazo los avisos oficiales del INAMHI ni de la SGR. También le aviso dónde hay zonas seguras cuando una lluvia deja sectores en alerta y le cuento qué avisos envié por WhatsApp.", "asistente");

  $("#form-asistente").addEventListener("submit", (evento) => {
    evento.preventDefault();
    const campo = $("#pregunta");
    preguntar(campo.value);
    campo.value = "";
  });
  escuchar("preguntar", preguntar);
  escuchar("tamya:dice", (dato) => {
    const { texto, fuentes } = typeof dato === "string" ? { texto: dato, fuentes: ["Registro de avisos enviados"] } : dato;
    agregarMensaje(texto, "asistente", fuentes);
    if ($("#chat-flotante").hidden) $("#punto-chat").hidden = false;
  });
}
