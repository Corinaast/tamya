// Suscripciones y envío asistido de alertas por WhatsApp · Responsable: Alertas, IA y Pruebas
//
// Cada persona se registra en su ciudad, cualquiera del Ecuador, y recibe un solo aviso con
// todos los sectores en alerta de esa ciudad: quien vive allí necesita saber dónde se inunda,
// no solo en su barrio. TAMYA no envía mensajes por su cuenta: arma un enlace de WhatsApp por
// persona y quien opera el sistema lo abre y pulsa Enviar. Los números se ven ocultos.
import { api } from "./api.js";
import { ANTECEDENTES } from "./config.js";
import { claveAntecedente, conAntecedentes, insigniaAntecedente, sinTildes } from "./ciudades.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, aviso, confirmar, escaparHTML } from "./ui.js";

let personasPorCiudad = {};
let ciudadElegidaPorUsuario = false;

const ciudadPorId = (id) => (estado.ciudades ?? []).find((c) => c.id === id);
const sectores = (n) => (n === 1 ? "1 sector en alerta" : `${n} sectores en alerta`);
const ciudadDelEscenario = () => (estado.ciudades ?? []).find((c) => c.escenario_id === estado.escenario?.id);

// ---------------------------------------------------------------- selector de ciudad
function llenarCiudades() {
  const selector = $("#suscripcion-ciudad");
  const anterior = selector.value;
  const texto = sinTildes($("#buscar-ciudad-suscripcion").value.trim());
  const solo = $("#suscripcion-solo-antecedentes").checked;
  const lista = (estado.ciudades ?? []).filter((c) =>
    (!solo || conAntecedentes(c)) && (!texto || sinTildes(`${c.nombre} ${c.canton} ${c.provincia}`).includes(texto)));

  const grupos = new Map();
  [...lista].sort((a, b) => a.provincia.localeCompare(b.provincia, "es") || a.nombre.localeCompare(b.nombre, "es"))
    .forEach((c) => (grupos.get(c.provincia) ?? grupos.set(c.provincia, []).get(c.provincia)).push(c));
  selector.innerHTML = [...grupos].map(([provincia, ciudades]) => `
    <optgroup label="${escaparHTML(provincia)}">
      ${ciudades.map((c) => {
        const clave = claveAntecedente(c);
        const nota = clave === "ninguno" ? "" : ` · ${ANTECEDENTES[clave].etiqueta}`;
        return `<option value="${escaparHTML(c.id)}">${clave === "ninguno" ? "" : "⚠ "}${escaparHTML(c.nombre)}${escaparHTML(nota)}</option>`;
      }).join("")}
    </optgroup>`).join("");

  if (lista.some((c) => c.id === anterior)) selector.value = anterior;
  else if (texto && lista.length) {
    // al escribir se elige el primer resultado, empezando por el que comienza igual
    const primero = lista.find((c) => sinTildes(c.nombre).startsWith(texto)) ?? lista[0];
    selector.value = primero.id;
  }
  describirElegida();
}

function describirElegida() {
  const ciudad = ciudadPorId($("#suscripcion-ciudad").value);
  const caja = $("#ciudad-elegida");
  if (!ciudad) {
    caja.textContent = $("#suscripcion-ciudad").options.length
      ? "Elija una ciudad de la lista. Las marcadas con ⚠ tienen antecedentes de inundación o de emergencia por lluvias."
      : "Ninguna ciudad coincide. Pruebe sin tildes o quite el filtro.";
    return;
  }
  const personas = personasPorCiudad[ciudad.id] ?? 0;
  caja.innerHTML = `<strong>${escaparHTML(ciudad.nombre)}</strong>, ${escaparHTML(ciudad.provincia)} ${insigniaAntecedente(ciudad)}
    · ${personas === 1 ? "1 persona registrada" : `${personas} personas registradas`}`;
}

function elegirCiudad(id) {
  $("#buscar-ciudad-suscripcion").value = "";
  $("#suscripcion-solo-antecedentes").checked = false;
  llenarCiudades();
  $("#suscripcion-ciudad").value = id;
  describirElegida();
}

// ---------------------------------------------------------------- personas registradas
async function recargar() {
  const cuerpo = $("#tabla-suscripciones tbody");
  try {
    const [lista, conteo] = await Promise.all([api.suscripciones(), api.suscripcionesPorCiudad()]);
    personasPorCiudad = conteo;
    totalConocido = Object.values(conteo).reduce((a, b) => a + b, 0);
    emitir("suscripciones:conteo", conteo);
    describirElegida();
    cuerpo.innerHTML = lista.length
      ? lista.map((s) => `
        <tr><td>${escaparHTML(s.nombre)}</td><td>${escaparHTML(s.telefono_mascara)}</td>
        <td>${escaparHTML(s.ciudad_nombre)}</td><td>${escaparHTML(s.provincia)}</td>
        <td>${escaparHTML(s.creada_en.slice(0, 16))}</td>
        <td><button class="boton-mini" data-baja="${s.id}" data-nombre="${escaparHTML(s.nombre)}">Dar de baja</button></td></tr>`).join("")
      : `<tr><td colspan="6" class="vacio">Todavía no hay personas registradas. Use el formulario para registrar la primera.</td></tr>`;
  } catch (error) {
    cuerpo.innerHTML = `<tr><td colspan="6" class="vacio">${escaparHTML(error.message)}</td></tr>`;
  }
}

// Las personas también se registran solas escribiéndole a Tamya: la tabla se refresca cuando cambia el total
let totalConocido = null;
async function recargarSiCambio() {
  if ($("#vista-whatsapp").hidden) return;
  try {
    const conteo = await api.suscripcionesPorCiudad();
    const total = Object.values(conteo).reduce((a, b) => a + b, 0);
    if (totalConocido !== null && total !== totalConocido) recargar();
    totalConocido = total;
  } catch { /* la API avisará en la siguiente acción */ }
}

async function registrar(evento) {
  evento.preventDefault();
  const formulario = evento.target;
  const datos = Object.fromEntries(new FormData(formulario));
  if (!datos.ciudad_id) {
    aviso("Elija la ciudad donde vive la persona.", "error");
    $("#buscar-ciudad-suscripcion").focus();
    return;
  }
  const boton = formulario.querySelector("[type=submit]");
  boton.classList.add("cargando");
  try {
    const creada = await api.crearSuscripcion({
      nombre: datos.nombre,
      telefono: datos.telefono,
      ciudad_id: datos.ciudad_id,
      consentimiento: datos.consentimiento === "on",
    });
    formulario.reset();
    elegirCiudad(creada.ciudad_id);
    aviso(`${creada.nombre} recibirá los avisos de ${creada.ciudad_nombre} en ${creada.telefono_mascara}.`);
    recargar();
  } catch (error) {
    aviso(`No se pudo registrar: ${error.message}`, "error");
  } finally {
    boton.classList.remove("cargando");
  }
}

// ---------------------------------------------------------------- envío del aviso de la ciudad
function describirEnvio() {
  const ciudad = estado.resultado?.ciudad;
  const avisoCiudad = estado.resultado?.aviso_ciudad;
  $("#ciudad-envio").innerHTML = ciudad
    ? `Ciudad de la simulación: <strong>${escaparHTML(ciudad.nombre)}</strong>, ${escaparHTML(ciudad.provincia)}
       · ${avisoCiudad ? sectores(avisoCiudad.sectores.length) : "ningún sector en alerta"}`
    : "";
}

// Un solo mensaje con todos los sectores en alerta, preparado para cada persona de la ciudad
async function prepararEnvios() {
  const lista = $("#lista-envios");
  const resultado = estado.resultado;
  const avisoCiudad = resultado?.aviso_ciudad;
  describirEnvio();
  $("#vista-previa-aviso").hidden = !avisoCiudad;
  if (!resultado) {
    lista.innerHTML = `<li class="vacio">Ejecute una simulación primero.</li>`;
    return;
  }
  if (!resultado.ciudad) {
    lista.innerHTML = `<li class="vacio">Este escenario no está ubicado en una ciudad del catálogo.</li>`;
    return;
  }
  if (!avisoCiudad) {
    lista.innerHTML = `<li class="vacio">La simulación actual no tiene sectores en alerta en ${escaparHTML(resultado.ciudad.nombre)}. No hace falta avisar.</li>`;
    return;
  }
  $("#vista-previa-aviso textarea").value = avisoCiudad.whatsapp;
  lista.innerHTML = `<li class="vacio">Preparando enlaces…</li>`;
  try {
    const envios = await api.enlacesWhatsApp({ ciudad_id: resultado.ciudad.id, mensaje: avisoCiudad.whatsapp });
    lista.innerHTML = envios.length
      ? envios.map((e) => `
        <li class="envio" data-suscripcion="${e.id}">
          <div><strong>${escaparHTML(e.nombre)}</strong>
          <span>${escaparHTML(e.telefono_mascara)} · ${escaparHTML(e.ciudad_nombre)}</span>
          <span class="estado-envio" hidden></span></div>
          <a class="boton whatsapp" href="${escaparHTML(e.enlace)}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
        </li>`).join("")
      : `<li class="vacio">Nadie está registrado en ${escaparHTML(resultado.ciudad.nombre)}. Registre un celular en esa ciudad para enviarle el aviso (${sectores(avisoCiudad.sectores.length)}).</li>`;
  } catch (error) {
    lista.innerHTML = `<li class="vacio">${escaparHTML(error.message)}</li>`;
  }
}

// ---------------------------------------------------------------- constancia de los avisos enviados
const horaDe = (fecha) => fecha.slice(11, 16);

async function cargarEnvios() {
  const caja = $("#chat-envios");
  try {
    const envios = await api.enviosWhatsApp();
    $("#resumen-envios").textContent = envios.length
      ? (envios.length === 1 ? "1 aviso enviado" : `${envios.length} avisos enviados`) : "";
    caja.innerHTML = envios.length
      ? [...envios].reverse().map((e) => `
        <article class="burbuja-whatsapp">
          <header>Para <strong>${escaparHTML(e.nombre)}</strong> · ${escaparHTML(e.telefono_mascara)} · ${escaparHTML(e.ciudad_nombre)}</header>
          <p>${escaparHTML(e.mensaje)}</p>
          <footer>${escaparHTML(e.enviado_en.slice(0, 10))} ${escaparHTML(horaDe(e.enviado_en))} <span class="doble-check" aria-label="Enviado">✓✓</span></footer>
        </article>`).join("")
      : `<p class="vacio">Todavía no se ha enviado ningún aviso. Simule, pulse «Preparar mensajes» y abra WhatsApp para una persona.</p>`;
    caja.scrollTop = caja.scrollHeight;
  } catch (error) {
    caja.innerHTML = `<p class="vacio">${escaparHTML(error.message)}</p>`;
  }
}

// Al abrir WhatsApp para una persona, Tamya deja constancia y lo cuenta en su chat
async function registrarEnvio(fila) {
  const avisoCiudad = estado.resultado?.aviso_ciudad;
  if (!avisoCiudad || fila.classList.contains("enviado")) return;
  fila.classList.add("enviado");
  try {
    const envio = await api.registrarEnvioWhatsApp({
      suscripcion_id: Number(fila.dataset.suscripcion),
      mensaje: avisoCiudad.whatsapp,
      sectores: avisoCiudad.sectores.length,
    });
    const marca = fila.querySelector(".estado-envio");
    marca.textContent = `✓✓ Enviado a las ${horaDe(envio.enviado_en)}`;
    marca.hidden = false;
    fila.querySelector("a").textContent = "Abrir de nuevo";
    aviso(`Aviso enviado a ${envio.nombre} por WhatsApp.`);
    emitir("tamya:dice", `Envié por WhatsApp el aviso de ${envio.ciudad_nombre} a ${envio.nombre} `
      + `(${envio.telefono_mascara}), con ${sectores(envio.sectores)}. Quedó registrado a las ${horaDe(envio.enviado_en)}.`);
    cargarEnvios();
  } catch (error) {
    fila.classList.remove("enviado");
    aviso(`No se pudo registrar el envío: ${error.message}`, "error");
  }
}

// ---------------------------------------------------------------- chatbot Tamya dentro de WhatsApp
let firmaBot = "";

async function cargarBot() {
  let bot;
  try {
    bot = await api.estadoBotWhatsApp();
  } catch {
    bot = { activo: false, conectado: false };
  }
  $("#boton-enviar-bot").disabled = !bot.conectado;
  const firma = `${bot.activo}|${bot.conectado}|${bot.numero}|${bot.qr}|${bot.codigo}`;
  if (firma === firmaBot) return; // nada cambió: no se redibuja
  const pasoAConectado = bot.conectado && firmaBot && !firmaBot.startsWith("true|true");
  firmaBot = firma;

  const panel = $("#panel-bot");
  const cuerpo = $("#bot-cuerpo");
  if (bot.conectado) {
    panel.dataset.estado = "conectado";
    $("#etiqueta-bot").textContent = "En línea";
    cuerpo.innerHTML = `
      <div class="bot-texto">
        <p><strong>Tamya está en WhatsApp como +${escaparHTML(bot.numero)}.</strong> Cualquier persona puede escribirle:
        abre el enlace o escanea el código, envía «Hola Tamya» y luego el nombre de su ciudad. Desde ese momento recibe
        las alertas en ese chat, como un contacto más.</p>
        <p class="bot-enlace"><a href="${escaparHTML(bot.enlace)}" target="_blank" rel="noopener noreferrer">${escaparHTML(bot.enlace)}</a>
        <button class="boton-mini" id="boton-copiar-enlace-bot">Copiar enlace</button></p>
        <p class="ayuda">Guarde el número en sus contactos con el nombre «Tamya». Puede escribirle ESTADO, MIS CIUDADES, BAJA o una pregunta.</p>
      </div>
      <figure class="bot-qr"><img src="${bot.qr_enlace}" alt="Código QR para escribirle a Tamya por WhatsApp" width="150" height="150"><figcaption>Escanee para escribirle</figcaption></figure>`;
    if (pasoAConectado) {
      aviso("Tamya ya está conectada a WhatsApp.");
      emitir("tamya:dice", `Ya estoy conectada a WhatsApp como +${bot.numero}. Quien me escriba «Hola Tamya» y su ciudad recibirá las alertas en su teléfono.`);
    }
  } else if (bot.activo && bot.qr) {
    panel.dataset.estado = "vincular";
    $("#etiqueta-bot").textContent = "Falta vincular";
    cuerpo.innerHTML = `
      <div class="bot-texto">
        <p><strong>Vincule el número que será Tamya.</strong> Use un chip o número aparte, no su WhatsApp personal.</p>
        <ol>
          <li>En ese teléfono abra WhatsApp y entre en <em>Dispositivos vinculados</em>.</li>
          <li>Pulse <em>Vincular un dispositivo</em> y escanee este código.</li>
          <li>En el perfil de ese WhatsApp ponga el nombre «Tamya».</li>
        </ol>
        ${bot.codigo ? `<p>Si no puede escanear: en <em>Vincular un dispositivo</em> elija <em>Vincular con el número de teléfono</em> y escriba este código: <strong class="codigo-bot">${escaparHTML(bot.codigo)}</strong></p>` : ""}
        <p class="ayuda">El código se renueva solo cada pocos segundos.</p>
      </div>
      <figure class="bot-qr"><img src="${bot.qr}" alt="Código QR para vincular el WhatsApp de Tamya" width="200" height="200"><figcaption>Código de vinculación</figcaption></figure>`;
  } else if (bot.activo) {
    panel.dataset.estado = "vincular";
    $("#etiqueta-bot").textContent = "Conectando";
    cuerpo.innerHTML = `<p class="subtitulo">El chatbot está encendido y se está conectando a WhatsApp…</p>`;
  } else {
    panel.dataset.estado = "apagado";
    $("#etiqueta-bot").textContent = "Apagado";
    cuerpo.innerHTML = `
      <div class="bot-texto">
        <p><strong>El chatbot de WhatsApp está apagado.</strong> Para encenderlo abra el archivo
        <code>INICIAR_TAMYA_WHATSAPP.bat</code> (o ejecute <code>scripts\\iniciar_whatsapp.ps1</code>) y deje esa ventana abierta.
        La primera vez aparecerá aquí un código QR para vincular el número que será Tamya.</p>
        <p class="ayuda">Mientras esté apagado puede seguir enviando los avisos a mano con «Preparar mensajes».</p>
      </div>`;
  }
}

async function enviarConTamya() {
  const resultado = estado.resultado;
  const avisoCiudad = resultado?.aviso_ciudad;
  if (!resultado) return aviso("Ejecute una simulación primero.", "error");
  if (!resultado.ciudad || !avisoCiudad) {
    return aviso("La simulación actual no tiene sectores en alerta. No hace falta avisar.", "error");
  }
  const acepta = await confirmar(
    `Tamya escribirá por WhatsApp a todas las personas registradas en ${resultado.ciudad.nombre} (${sectores(avisoCiudad.sectores.length)}).`,
    { titulo: "¿Enviar el aviso por WhatsApp?", accion: "Enviar con Tamya" });
  if (!acepta) return;
  const boton = $("#boton-enviar-bot");
  boton.classList.add("cargando");
  try {
    const { enviados, fallidos } = await api.avisarConTamya({
      ciudad_id: resultado.ciudad.id, mensaje: avisoCiudad.whatsapp, sectores: avisoCiudad.sectores.length,
    });
    if (!enviados.length && !fallidos.length) {
      aviso(`Nadie está registrado en ${resultado.ciudad.nombre}. Comparta el enlace de Tamya para que se registren.`, "error");
      return;
    }
    const personas = enviados.length === 1 ? "1 persona" : `${enviados.length} personas`;
    if (enviados.length) {
      aviso(`Tamya envió el aviso por WhatsApp a ${personas}.`);
      emitir("tamya:dice", `Envié por WhatsApp el aviso de ${resultado.ciudad.nombre} a ${personas}: `
        + `${enviados.map((e) => e.nombre).join(", ")}. Incluye ${sectores(avisoCiudad.sectores.length)}.`);
    }
    if (fallidos.length) {
      aviso(`No se pudo enviar a ${fallidos.map((f) => `${f.nombre} (${f.motivo})`).join("; ")}.`, "error");
    }
    cargarEnvios();
  } catch (error) {
    aviso(`Tamya no pudo enviar el aviso: ${error.message}`, "error");
  } finally {
    boton.classList.remove("cargando");
  }
}

export function iniciarSuscripciones() {
  $("#boton-enviar-bot").addEventListener("click", enviarConTamya);
  $("#bot-cuerpo").addEventListener("click", async (e) => {
    if (e.target.id !== "boton-copiar-enlace-bot") return;
    const enlace = $("#bot-cuerpo .bot-enlace a").href;
    try {
      await navigator.clipboard.writeText(enlace);
      aviso("Enlace de Tamya copiado. Péguelo en el grupo del barrio.");
    } catch {
      aviso(enlace);
    }
  });
  cargarBot();
  setInterval(() => { cargarBot(); recargarSiCambio(); }, 5000);
  $("#form-suscripcion").addEventListener("submit", registrar);
  $("#buscar-ciudad-suscripcion").addEventListener("input", () => { ciudadElegidaPorUsuario = true; llenarCiudades(); });
  $("#suscripcion-solo-antecedentes").addEventListener("change", llenarCiudades);
  $("#suscripcion-ciudad").addEventListener("change", () => { ciudadElegidaPorUsuario = true; describirElegida(); });
  $("#tabla-suscripciones tbody").addEventListener("click", async (e) => {
    const boton = e.target.closest("[data-baja]");
    if (!boton) return;
    const acepta = await confirmar(`${boton.dataset.nombre} dejará de recibir los avisos de TAMYA por WhatsApp.`,
      { titulo: "¿Dar de baja a esta persona?", accion: "Dar de baja" });
    if (!acepta) return;
    try {
      await api.eliminarSuscripcion(boton.dataset.baja);
      aviso("La persona fue dada de baja.");
      recargar();
    } catch (error) {
      aviso(error.message, "error");
    }
  });
  $("#boton-preparar-envios").addEventListener("click", prepararEnvios);
  $("#lista-envios").addEventListener("click", (e) => {
    const fila = e.target.closest(".envio a")?.closest(".envio");
    if (fila) registrarEnvio(fila);
  });

  escuchar("ciudades", () => {
    llenarCiudades();
    const propia = ciudadDelEscenario();
    if (propia && !ciudadElegidaPorUsuario) elegirCiudad(propia.id);
  });
  escuchar("escenario", () => {
    const propia = ciudadDelEscenario();
    if (propia && !ciudadElegidaPorUsuario && estado.ciudades) elegirCiudad(propia.id);
    $("#vista-previa-aviso").hidden = true;
    $("#lista-envios").innerHTML = `<li class="vacio">Pulse «Preparar mensajes» después de simular.</li>`;
  });
  escuchar("resultado", describirEnvio);
  escuchar("ciudad:registrar", (id) => {
    ciudadElegidaPorUsuario = true;
    emitir("vista", "vista-whatsapp");
    elegirCiudad(id);
    $("#suscripcion-nombre").focus();
  });
  escuchar("whatsapp:enviar", () => {
    emitir("vista", "vista-whatsapp");
    prepararEnvios();
  });
  recargar();
  cargarEnvios();
}
