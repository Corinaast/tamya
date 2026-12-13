// Estado compartido y bus de eventos · Responsable: Frontend y UX
// Los módulos no se llaman entre sí directamente: publican y escuchan eventos.
//
// Eventos usados en TAMYA:
//   "escenario"        detalle del escenario cargado
//   "resultado"        nueva simulación (en vivo o guardada)
//   "parametros"       parámetros cargados desde el historial
//   "paso"             momento elegido en la línea de tiempo
//   "sector"           sector seleccionado (id)
//   "incidentes"       lista de incidentes actualizada
//   "historial"        el historial cambió (guardar o eliminar)
//   "resimular"        pedir una nueva simulación con los parámetros actuales
//   "preguntar"        enviar una pregunta al asistente
//   "capa"             cambiar la capa del mapa ("riesgo" o "agua")
//   "incidente:ubicar" el usuario hizo clic en el mapa para registrar un incidente
//   "tema"             cambió el tema ("claro" u "oscuro")
//   "vista"            pedir que se muestre una sección (id de la vista)
//   "whatsapp:enviar"  preparar el aviso de WhatsApp de la ciudad de la simulación
//   "ciudades"         catálogo de ciudades del Ecuador cargado
//   "ciudad:registrar" abrir el registro de WhatsApp con una ciudad elegida (id)
//   "suscripciones:conteo"  personas registradas por ciudad: {ciudad_id: total}
//   "tamya:dice"       Tamya escribe por su cuenta en el chat: texto o {texto, fuentes}
//   "lluvia:simulada"  dejar la lluvia real y volver a la lluvia simulada

export const estado = {
  escenario: null,
  ciudades: null,                // catálogo de /api/ciudades
  parametros: {
    escenario_id: null,
    tipo_lluvia: "intensa",
    intensidad_mm_h: 30,
    duracion_h: 3,
    factor_drenaje: 1,
    humedad_suelo: "normal",
    patron: "uniforme",
    origen_lluvia: "simulada",   // "pronostico" o "historico" cuando viene de Open-Meteo
    lluvia_horaria_mm_h: null,   // serie real por hora; null con lluvia simulada
  },
  descripcionLluvia: null,       // texto de la banda de origen cuando la lluvia es real
  resultado: null,
  incidentes: [],
  pasoActual: 0,
  sectorSeleccionado: null,
  modoEmergencia: false,
};

const oyentes = {};

export function escuchar(evento, funcion) {
  (oyentes[evento] ??= []).push(funcion);
}

export function emitir(evento, datos) {
  for (const funcion of oyentes[evento] ?? []) {
    try {
      funcion(datos);
    } catch (error) {
      console.error(`Error al atender el evento "${evento}":`, error);
    }
  }
}
