// Aviso a la comunidad: voz, mensaje para WhatsApp y tarjeta imprimible · Responsable: Alertas, IA y Pruebas
//
// El texto lo arma el backend (services/alertas.py) para que la voz, el mensaje y la tarjeta
// digan lo mismo. Aquí solo se muestra, se lee en voz alta con las voces del sistema
// (funciona sin internet), se copia o se imprime. Todo indica que es una simulación.
import { NIVELES } from "./config.js";
import { emitir } from "./estado.js";
import { $, aviso as avisoFlotante, escaparHTML } from "./ui.js";

let dialogo = null;
let actual = null;
let voz = null;

// ---------------------------------------------------------------- voz
const PREFERENCIA_IDIOMAS = ["es-ec", "es-419", "es-us", "es-mx", "es-co", "es-es"];

function elegirVoz() {
  if (!("speechSynthesis" in window)) return null;
  const voces = speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("es"));
  for (const idioma of PREFERENCIA_IDIOMAS) {
    const encontrada = voces.find((v) => v.lang.toLowerCase().replace("_", "-") === idioma);
    if (encontrada) return encontrada;
  }
  return voces[0] ?? null;
}

function ponerBotonVoz(hablando) {
  const boton = $("[data-accion-aviso='voz']", dialogo);
  boton.textContent = hablando ? "■ Detener" : "▶ Escuchar aviso";
  boton.setAttribute("aria-pressed", String(hablando));
}

function hablar() {
  if (!("speechSynthesis" in window)) {
    avisoFlotante("Este navegador no puede leer en voz alta. Use el mensaje escrito.", "error");
    return;
  }
  if (speechSynthesis.speaking) {
    speechSynthesis.cancel();
    ponerBotonVoz(false);
    return;
  }
  voz ??= elegirVoz();
  const frase = new SpeechSynthesisUtterance(actual.aviso.voz);
  frase.lang = voz?.lang ?? "es-ES";
  if (voz) frase.voice = voz;
  frase.rate = 0.95;
  frase.onstart = () => ponerBotonVoz(true);
  frase.onend = () => ponerBotonVoz(false);
  frase.onerror = () => ponerBotonVoz(false);
  speechSynthesis.speak(frase);
  ponerBotonVoz(true);
}

// ---------------------------------------------------------------- copiar e imprimir
async function copiar() {
  const texto = actual.aviso.whatsapp;
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const campo = $(".mensaje-whatsapp", dialogo);
    campo.select();
    document.execCommand("copy");
  }
  avisoFlotante("Mensaje copiado. Péguelo en WhatsApp: el formato en negrita se mantiene.");
}

function imprimir() {
  const hoja = document.createElement("div");
  hoja.id = "impresion-aviso";
  hoja.innerHTML = tarjetaHTML(actual.aviso.tarjeta, actual.tipo);
  document.body.append(hoja);
  const limpiar = () => {
    hoja.remove();
    window.removeEventListener("afterprint", limpiar);
  };
  window.addEventListener("afterprint", limpiar);
  window.print();
}

// ---------------------------------------------------------------- tarjeta
function tarjetaHTML(t, tipo) {
  const nivel = NIVELES[t.nivel] ?? NIVELES.alto;
  return `
    <article class="tarjeta-aviso ${tipo}">
      <header class="tarjeta-cabecera">
        <p class="tarjeta-sello">TAMYA · Simulación</p>
        <p class="tarjeta-titulo">${nivel.icono} ${escaparHTML(t.titulo)}</p>
      </header>
      <div class="tarjeta-cuerpo">
        <p class="tarjeta-sector">${escaparHTML(t.sector)}</p>
        <p class="tarjeta-escenario">${escaparHTML(t.escenario)}</p>
        <div class="tarjeta-datos">
          <div><span>Índice de riesgo</span><strong>${t.indice}/100</strong></div>
          <div><span>Agua estimada</span><strong>hasta ${t.agua_cm} cm</strong></div>
          <div><span>Momento más crítico</span><strong>${escaparHTML(t.hora_pico)}</strong></div>
        </div>
        <p class="tarjeta-subtitulo">Qué hacer</p>
        <ol>${t.medidas.map((m) => `<li>${escaparHTML(m)}</li>`).join("")}</ol>
        <p class="tarjeta-emergencia">Emergencias: <strong>${escaparHTML(t.emergencias)}</strong></p>
        <p class="tarjeta-pie">${escaparHTML(t.pie)} El momento se cuenta desde que empieza la lluvia.</p>
      </div>
    </article>`;
}

function crearDialogo() {
  dialogo = document.createElement("dialog");
  dialogo.id = "dialogo-aviso";
  dialogo.className = "dialogo dialogo-aviso";
  dialogo.setAttribute("aria-labelledby", "aviso-titulo");
  dialogo.innerHTML = `
    <form method="dialog">
      <h2 class="panel-titulo" id="aviso-titulo">Avisar a la comunidad</h2>
      <p class="ayuda">Así le llegaría el aviso al barrio. Puede escucharlo, enviarlo por WhatsApp a las personas registradas del sector, copiarlo o imprimir la tarjeta.</p>
      <div class="vista-tarjeta"></div>
      <label class="control-select">Mensaje para WhatsApp
        <textarea class="mensaje-whatsapp" rows="7" readonly></textarea>
      </label>
      <div class="acciones acciones-aviso">
        <button type="button" class="boton primario" data-accion-aviso="voz" aria-pressed="false">▶ Escuchar aviso</button>
        <button type="button" class="boton whatsapp" data-accion-aviso="whatsapp">Enviar por WhatsApp</button>
        <button type="button" class="boton" data-accion-aviso="copiar">Copiar mensaje</button>
        <button type="button" class="boton" data-accion-aviso="imprimir">Imprimir tarjeta</button>
        <button class="boton" value="cerrar">Cerrar</button>
      </div>
    </form>`;
  document.body.append(dialogo);

  dialogo.addEventListener("click", (evento) => {
    const accion = evento.target.closest("[data-accion-aviso]")?.dataset.accionAviso;
    if (accion === "voz") hablar();
    if (accion === "copiar") copiar();
    if (accion === "imprimir") imprimir();
    if (accion === "whatsapp") {
      dialogo.close();
      emitir("whatsapp:enviar", actual);
    }
  });
  dialogo.addEventListener("close", () => {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    ponerBotonVoz(false);
  });
  if ("speechSynthesis" in window) {
    speechSynthesis.addEventListener?.("voiceschanged", () => { voz = elegirVoz(); });
  }
}

export function abrirAviso(alerta) {
  if (!alerta?.aviso) {
    avisoFlotante("Esta alerta no tiene aviso para la comunidad. Ejecute la simulación otra vez.", "error");
    return;
  }
  if (!dialogo) crearDialogo();
  actual = alerta;
  $(".vista-tarjeta", dialogo).innerHTML = tarjetaHTML(alerta.aviso.tarjeta, alerta.tipo);
  $(".mensaje-whatsapp", dialogo).value = alerta.aviso.whatsapp;
  ponerBotonVoz(false);
  dialogo.showModal();
}
