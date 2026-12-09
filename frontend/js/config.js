// Configuración del frontend · Responsable: Frontend y UX

// Si la página se abre con Live Server (puerto 5500), la API está en el puerto 8000.
// Si la abre el propio FastAPI (http://127.0.0.1:8000), se usa la misma dirección.
export const API_BASE = ["5500", "5501"].includes(window.location.port)
  ? "http://127.0.0.1:8000"
  : "";

// Niveles de riesgo: el color nunca va solo, siempre con ícono y texto.
export const NIVELES = {
  bajo: { etiqueta: "Bajo", color: "#0aac23", icono: "●" },
  moderado: { etiqueta: "Moderado", color: "#fbb315", icono: "▲" },
  alto: { etiqueta: "Alto", color: "#f18a59", icono: "◆" },
  critico: { etiqueta: "Crítico", color: "#dc3c3d", icono: "■" },
};

// Colores de series para gráficos (validados para el fondo oscuro del panel).
export const SERIES = ["#338ced", "#00a888", "#9887ef", "#e24d8b"];

// Rampa secuencial de un solo tono para la lámina de agua (cm).
export const RAMPA_AGUA = [
  { desde: 60, color: "#173f8a", etiqueta: "Más de 60 cm" },
  { desde: 30, color: "#2c74d1", etiqueta: "30 a 60 cm" },
  { desde: 10, color: "#5fa8f5", etiqueta: "10 a 30 cm" },
  { desde: 1, color: "#a9d4ff", etiqueta: "1 a 10 cm" },
  { desde: 0, color: "#5b6b80", etiqueta: "Sin acumulación" },
];

export const TIPOS_INCIDENTE = {
  socavon: { etiqueta: "Socavón", letra: "S" },
  hundimiento: { etiqueta: "Hundimiento", letra: "H" },
  colapso_alcantarilla: { etiqueta: "Colapso de alcantarilla", letra: "C" },
  anegamiento: { etiqueta: "Calle anegada", letra: "A" },
  deslizamiento: { etiqueta: "Deslizamiento menor", letra: "D" },
};
