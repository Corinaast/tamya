// Cliente de la API REST · Responsable: Frontend y UX
// Todas las llamadas al backend pasan por aquí, así se cambia la URL en un solo lugar.
import { API_BASE } from "./config.js";

async function solicitar(ruta, opciones = {}) {
  const respuesta = await fetch(API_BASE + ruta, {
    headers: { "Content-Type": "application/json" },
    ...opciones,
  });
  if (!respuesta.ok) {
    let detalle = `Error ${respuesta.status}`;
    try {
      const cuerpo = await respuesta.json();
      if (typeof cuerpo.detail === "string") detalle = cuerpo.detail;
      else if (Array.isArray(cuerpo.detail) && cuerpo.detail[0]?.msg) {
        detalle = cuerpo.detail[0].msg.replace(/^Value error, /, ""); // mensaje de validación de Pydantic
      } else detalle = "Datos no válidos";
    } catch {
      /* la respuesta no era JSON */
    }
    throw new Error(detalle);
  }
  return respuesta.status === 204 ? null : respuesta.json();
}

// Descarga un archivo generado por la API (PDF o Excel) y lo guarda con el nombre que indica el servidor
async function descargar(ruta, datos) {
  const respuesta = await fetch(API_BASE + ruta, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos),
  });
  if (!respuesta.ok) throw new Error(`Error ${respuesta.status}`);
  const nombre = /filename="([^"]+)"/.exec(respuesta.headers.get("Content-Disposition") ?? "")?.[1] ?? "tamya-reporte";
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(await respuesta.blob());
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 5000);
  return nombre;
}

const enviar = (metodo, datos) => ({ method: metodo, body: JSON.stringify(datos) });
const consulta = (parametros) => {
  const limpios = Object.entries(parametros).filter(([, v]) => v !== undefined && v !== null);
  return limpios.length ? "?" + new URLSearchParams(limpios).toString() : "";
};

export const api = {
  salud: () => solicitar("/api/salud"),
  info: () => solicitar("/api/sistema/info"),
  estadisticas: () => solicitar("/api/estadisticas/resumen"),

  escenarios: () => solicitar("/api/escenarios"),
  escenario: (id) => solicitar(`/api/escenarios/${encodeURIComponent(id)}`),

  presets: () => solicitar("/api/simulaciones/presets"),
  previsualizar: (p) => solicitar("/api/simulaciones/previsualizar", enviar("POST", p)),
  guardar: (p) => solicitar("/api/simulaciones", enviar("POST", p)),
  umbrales: (p) => solicitar("/api/simulaciones/umbrales", enviar("POST", p)),
  historial: (escenarioId) => solicitar("/api/simulaciones" + consulta({ escenario_id: escenarioId })),
  simulacion: (id) => solicitar(`/api/simulaciones/${id}`),
  eliminarSimulacion: (id) => solicitar(`/api/simulaciones/${id}`, { method: "DELETE" }),
  comparar: (a, b) => solicitar("/api/simulaciones/comparar" + consulta({ a, b })),

  alertas: (escenarioId) => solicitar("/api/alertas" + consulta({ escenario_id: escenarioId })),
  atenderAlerta: (id) => solicitar(`/api/alertas/${id}/atender`, { method: "PATCH" }),

  incidentes: (escenarioId) => solicitar("/api/incidentes" + consulta({ escenario_id: escenarioId })),
  crearIncidente: (datos) => solicitar("/api/incidentes", enviar("POST", datos)),
  eliminarIncidente: (id) => solicitar(`/api/incidentes/${id}`, { method: "DELETE" }),

  aguaPedidos: (escenarioId) => solicitar("/api/agua/pedidos" + consulta({ escenario_id: escenarioId })),
  aguaCrearPedido: (datos) => solicitar("/api/agua/pedidos", enviar("POST", datos)),
  aguaEliminarPedido: (id) => solicitar(`/api/agua/pedidos/${id}`, { method: "DELETE" }),
  aguaViajes: (escenarioId) => solicitar("/api/agua/viajes" + consulta({ escenario_id: escenarioId })),
  aguaGenerarViajes: (datos) => solicitar("/api/agua/viajes/generar", enviar("POST", datos)),
  aguaAvanzarViaje: (id, estado) => solicitar(`/api/agua/viajes/${id}/estado`, enviar("PATCH", { estado })),
  aguaResumen: (escenarioId) => solicitar("/api/agua/resumen" + consulta({ escenario_id: escenarioId })),
  aguaDemo: (escenarioId) => solicitar("/api/agua/demo", enviar("POST", { escenario_id: escenarioId })),
  aguaReiniciar: (escenarioId) => solicitar("/api/agua" + consulta({ escenario_id: escenarioId }), { method: "DELETE" }),

  asistenteInfo: () => solicitar("/api/asistente/info"),
  consultar: (datos) => solicitar("/api/asistente/consultar", enviar("POST", datos)),

  // Clima real (Open-Meteo) y fuentes oficiales
  fuentesClima: () => solicitar("/api/clima/fuentes"),
  pronostico: (escenarioId) => solicitar("/api/clima/pronostico" + consulta({ escenario_id: escenarioId })),
  pronosticoCiudad: (ciudadId) => solicitar("/api/clima/pronostico" + consulta({ ciudad_id: ciudadId })),
  diasLluviosos: (escenarioId) => solicitar("/api/clima/dias-lluviosos" + consulta({ escenario_id: escenarioId })),
  historicoDia: (escenarioId, fecha) => solicitar("/api/clima/historico" + consulta({ escenario_id: escenarioId, fecha })),

  // Ciudades del Ecuador con sus antecedentes de inundación
  ciudades: () => solicitar("/api/ciudades"),
  resumenCiudades: () => solicitar("/api/ciudades/resumen"),
  fuentesCiudades: () => solicitar("/api/ciudades/fuentes"),

  // Suscripciones a alertas por WhatsApp (por ciudad)
  suscripciones: (ciudadId) => solicitar("/api/suscripciones" + consulta({ ciudad_id: ciudadId })),
  suscripcionesPorCiudad: () => solicitar("/api/suscripciones/por-ciudad"),
  crearSuscripcion: (datos) => solicitar("/api/suscripciones", enviar("POST", datos)),
  eliminarSuscripcion: (id) => solicitar(`/api/suscripciones/${id}`, { method: "DELETE" }),
  enlacesWhatsApp: (datos) => solicitar("/api/suscripciones/enlaces", enviar("POST", datos)),
  enviosWhatsApp: () => solicitar("/api/suscripciones/envios"),
  registrarEnvioWhatsApp: (datos) => solicitar("/api/suscripciones/envios", enviar("POST", datos)),
  estadoBotWhatsApp: () => solicitar("/api/whatsapp/estado"),
  avisarConTamya: (datos) => solicitar("/api/whatsapp/avisar", enviar("POST", datos)),

  // Asistente de voz: solo clima en Ecuador
  consultarVoz: (datos) => solicitar("/api/voz/consultar", enviar("POST", datos)),
  vozInfo: () => solicitar("/api/voz/info"),

  // Informes descargables de la simulación actual
  reportePdf: (parametros) => descargar("/api/reportes/pdf", parametros),
  reporteExcel: (parametros) => descargar("/api/reportes/excel", parametros),
};
