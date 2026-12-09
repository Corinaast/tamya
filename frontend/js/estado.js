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

export const estado = {
  escenario: null,
  parametros: {
    escenario_id: null,
    tipo_lluvia: "intensa",
    intensidad_mm_h: 30,
    duracion_h: 3,
    factor_drenaje: 1,
    humedad_suelo: "normal",
    patron: "uniforme",
  },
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
