// Chatbot Tamya de WhatsApp · Responsable: Alertas, IA y Pruebas
//
// Este programa mantiene abierta la sesión de WhatsApp del número que hace de Tamya, igual que
// WhatsApp Web: se vincula una sola vez escaneando un código QR. Hace dos cosas:
//   1. Cuando alguien le escribe a Tamya, pasa el mensaje a la API de TAMYA y envía la respuesta.
//   2. Cuando el panel pide avisar de una alerta, envía el mensaje a cada persona.
// La conversación se decide en el backend (app/services/chat_whatsapp.py); aquí solo se transporta.
import http from "node:http";
import { appendFile, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import makeWASocket, { Browsers, DisconnectReason, fetchLatestBaileysVersion, useMultiFileAuthState } from "baileys";
import pino from "pino";
import QRCode from "qrcode";

const API = (process.env.TAMYA_API ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const PUERTO = Number(process.env.TAMYA_BOT_PUERTO ?? 8130);
const CARPETA_SESION = path.join(path.dirname(fileURLToPath(import.meta.url)), "sesion");
const PAUSA_ENTRE_ENVIOS_MS = 1500; // para no escribir a muchas personas de golpe
const SALUDO = "Hola Tamya";

const CARPETA = path.dirname(CARPETA_SESION);
const estado = { conectado: false, numero: null, qr: null, codigo: null };

// Deja en registro.log lo que pasa con la conexión, para poder revisar si algo falla
function anotar(texto) {
  console.log(`[Tamya] ${texto}`);
  appendFile(path.join(CARPETA, "registro.log"), `${new Date().toISOString()} ${texto}\n`).catch(() => {});
}

// Si existe numero.txt con el celular de Tamya, además del QR se ofrece un código de 8 caracteres
async function numeroParaCodigo() {
  try {
    const digitos = (await readFile(path.join(CARPETA, "numero.txt"), "utf8")).replace(/\D/g, "");
    return /^\d{10,15}$/.test(digitos) ? digitos : null;
  } catch {
    return null;
  }
}
const vistos = new Set();
const arranque = Date.now() / 1000;
let socket = null;
let cola = Promise.resolve();

const soloNumero = (jid) => jid.split("@")[0].split(":")[0];
const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

// Envía de uno en uno, con una pausa entre mensajes
function enviarEnCola(jid, texto) {
  const turno = cola.then(async () => {
    if (!estado.conectado) throw new Error("Tamya no está conectada a WhatsApp");
    await socket.sendMessage(jid, { text: texto });
    await esperar(PAUSA_ENTRE_ENVIOS_MS);
  });
  cola = turno.catch(() => {});
  return turno;
}

// WhatsApp a veces identifica a la persona con un código interno en lugar del número
async function telefonoDe(clave) {
  for (const jid of [clave.remoteJid, clave.remoteJidAlt]) {
    if (jid?.endsWith("@s.whatsapp.net")) return soloNumero(jid);
  }
  if (clave.remoteJid?.endsWith("@lid")) {
    try {
      const jid = await socket.signalRepository.lidMapping.getPNForLID(clave.remoteJid);
      if (jid) return soloNumero(jid);
    } catch { /* se avisa abajo */ }
  }
  return null;
}

function textoDe(mensaje) {
  const m = mensaje.message?.ephemeralMessage?.message ?? mensaje.message;
  return m?.conversation ?? m?.extendedTextMessage?.text ?? m?.imageMessage?.caption ?? null;
}

async function atender(mensaje) {
  const clave = mensaje.key;
  const chat = clave.remoteJid ?? "";
  const esPersona = chat.endsWith("@s.whatsapp.net") || chat.endsWith("@lid");
  if (clave.fromMe || !esPersona || vistos.has(clave.id)) return;
  if (Number(mensaje.messageTimestamp ?? 0) < arranque - 60) return; // no contesta mensajes viejos
  vistos.add(clave.id);
  if (vistos.size > 2000) vistos.clear();

  const texto = textoDe(mensaje);
  if (texto === null) return;
  const telefono = await telefonoDe(clave);
  if (!telefono) {
    await enviarEnCola(chat, "Hola, soy *Tamya*. No pude leer su número. Guarde este contacto, escríbame otra vez y lo registro.");
    return;
  }
  try {
    const respuesta = await fetch(`${API}/api/whatsapp/entrante`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telefono, nombre: (mensaje.pushName ?? "").slice(0, 120), texto: texto.slice(0, 2000) }),
    });
    if (!respuesta.ok) throw new Error(`La API respondió ${respuesta.status}`);
    for (const parte of (await respuesta.json()).respuestas) await enviarEnCola(chat, parte);
    console.log(`[Tamya] Respondí a ${telefono.slice(0, 5)}*****${telefono.slice(-2)}`);
  } catch (error) {
    console.error(`[Tamya] No pude consultar la API de TAMYA (${error.message}). ¿Está encendido el panel?`);
    await enviarEnCola(chat, "Soy *Tamya*. En este momento el sistema está apagado. Intente en unos minutos, por favor.");
  }
}

async function conectar() {
  const { state, saveCreds } = await useMultiFileAuthState(CARPETA_SESION);
  let version;
  try { ({ version } = await fetchLatestBaileysVersion()); } catch { /* usa la versión incluida */ }
  socket = makeWASocket({
    auth: state,
    version,
    logger: pino({ level: "silent" }),
    browser: Browsers.windows("Chrome"), // WhatsApp solo acepta vincular navegadores conocidos
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });
  socket.ev.on("creds.update", saveCreds);
  socket.ev.on("messages.upsert", ({ messages, type }) => {
    if (type !== "notify") return;
    for (const mensaje of messages) atender(mensaje).catch((error) => console.error("[Tamya]", error.message));
  });
  socket.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      estado.qr = qr;
      const numero = await numeroParaCodigo();
      if (numero && !estado.codigo) {
        try {
          const codigo = await socket.requestPairingCode(numero);
          estado.codigo = `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
          anotar(`Código para vincular con el número: ${estado.codigo}`);
        } catch (error) {
          anotar(`No se pudo pedir el código de vinculación: ${error.message}`);
        }
      }
      console.log("\n[Tamya] Escanee este código con el teléfono que será Tamya");
      console.log("        (WhatsApp > Dispositivos vinculados > Vincular un dispositivo).");
      console.log("        También aparece en el panel, en «Alertas por WhatsApp».\n");
      console.log(await QRCode.toString(qr, { type: "terminal", small: true }));
    }
    if (connection === "open") {
      Object.assign(estado, { conectado: true, numero: soloNumero(socket.user.id), qr: null, codigo: null });
      anotar(`Conectada a WhatsApp como +${estado.numero.slice(0, 5)}*****${estado.numero.slice(-2)}`);
      console.log(`[Tamya] Enlace para escribirle: ${enlace()}`);
    }
    if (connection === "close") {
      Object.assign(estado, { conectado: false, qr: null, codigo: null });
      const codigo = lastDisconnect?.error?.output?.statusCode;
      anotar(`Conexión cerrada (código ${codigo ?? "sin código"}: ${lastDisconnect?.error?.message ?? ""})`);
      if (codigo === DisconnectReason.loggedOut) {
        console.log("[Tamya] La sesión se cerró desde el teléfono. Hay que vincular de nuevo.");
        estado.numero = null;
        await rm(CARPETA_SESION, { recursive: true, force: true });
      }
      setTimeout(() => conectar().catch(reintentar), 2000);
    }
  });
}

function reintentar(error) {
  console.error(`[Tamya] Sin conexión con WhatsApp (${error.message}). Reintento en 10 s.`);
  setTimeout(() => conectar().catch(reintentar), 10000);
}

const enlace = () => (estado.numero ? `https://wa.me/${estado.numero}?text=${encodeURIComponent(SALUDO)}` : null);

// ---------------------------------------------------------------- servicio local para el panel
function responder(res, codigo, datos) {
  res.writeHead(codigo, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(datos));
}

async function cuerpoJSON(req) {
  let texto = "";
  for await (const trozo of req) {
    texto += trozo;
    if (texto.length > 20000) throw new Error("Mensaje demasiado largo");
  }
  return JSON.parse(texto || "{}");
}

http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/estado") {
      const url = enlace();
      return responder(res, 200, {
        conectado: estado.conectado,
        numero: estado.numero,
        qr: estado.qr ? await QRCode.toDataURL(estado.qr, { margin: 1, width: 280 }) : null,
        codigo: estado.codigo,
        enlace: url,
        qr_enlace: url ? await QRCode.toDataURL(url, { margin: 1, width: 220 }) : null,
      });
    }
    if (req.method === "POST" && req.url === "/enviar") {
      const { telefono, mensaje } = await cuerpoJSON(req);
      if (!/^\d{8,15}$/.test(telefono ?? "") || typeof mensaje !== "string" || !mensaje.trim()) {
        return responder(res, 400, { error: "Faltan el teléfono o el mensaje" });
      }
      if (!estado.conectado) return responder(res, 503, { error: "Tamya no está conectada a WhatsApp" });
      const [cuenta] = (await socket.onWhatsApp(telefono)) ?? [];
      if (!cuenta?.exists) return responder(res, 404, { error: "Ese número no tiene WhatsApp" });
      await enviarEnCola(cuenta.jid, mensaje);
      return responder(res, 200, { enviado: true });
    }
    responder(res, 404, { error: "Ruta desconocida" });
  } catch (error) {
    responder(res, 500, { error: error.message });
  }
}).listen(PUERTO, "127.0.0.1", () => {
  console.log(`[Tamya] Chatbot encendido. Panel de TAMYA: ${API} · servicio local en el puerto ${PUERTO}`);
});

conectar().catch(reintentar);

// Un fallo inesperado se anota y el chatbot sigue encendido
process.on("unhandledRejection", (error) => anotar(`Fallo no controlado: ${error?.message ?? error}`));
process.on("uncaughtException", (error) => anotar(`Fallo no controlado: ${error?.message ?? error}`));
