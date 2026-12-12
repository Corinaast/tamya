// Capacitaciones: qué hacer antes, durante y después de la lluvia · Responsable: Frontend y UX
// Material demostrativo con recomendaciones generales de protección civil. Cada lección se puede
// escuchar en voz alta y marcar como completada; el avance se guarda en el navegador.
import { $, $$, escaparHTML } from "./ui.js";

const CLAVE = "tamya-capacitaciones";

const LECCIONES = [
  {
    id: "antes", icono: "i-reloj", titulo: "Antes de la lluvia", minutos: 3,
    resumen: "Lo que se prepara con calma es lo que salva tiempo cuando el agua sube.",
    pasos: [
      "Averigüe si su casa está en una zona baja, cerca de un río o de una quebrada.",
      "Limpie canales, sumideros y techos: la basura tapa el drenaje y el agua se queda en la calle.",
      "Acuerde con su familia un punto de encuentro en un lugar alto y la ruta para llegar.",
      "Guarde documentos y medicinas en una funda plástica, en un lugar alto.",
      "Regístrese en las alertas de Tamya por WhatsApp con el nombre de su ciudad.",
    ],
  },
  {
    id: "mochila", icono: "i-panel", titulo: "La mochila de emergencia", minutos: 2,
    resumen: "Una mochila lista junto a la puerta, para salir en menos de un minuto.",
    pasos: [
      "Agua para beber y alimentos que no necesiten cocina.",
      "Linterna, radio a pilas, pilas de repuesto y un silbato.",
      "Botiquín y las medicinas que alguien de la casa toma todos los días.",
      "Copias de cédulas y escrituras en una funda plástica.",
      "Cargador o batería para el teléfono, una muda de ropa y una cobija liviana.",
    ],
  },
  {
    id: "durante", icono: "i-lluvia", titulo: "Durante la lluvia fuerte", minutos: 3,
    resumen: "La regla es simple: lejos del agua que corre y hacia arriba.",
    pasos: [
      "No cruce calles, ríos ni quebradas con corriente: quince centímetros de agua en movimiento tumban a un adulto.",
      "No pase en auto por una calle inundada: con treinta centímetros un vehículo liviano empieza a flotar.",
      "Si el agua entra a la casa, corte la electricidad y el gas, y suba a un lugar alto.",
      "Aléjese de postes, cables caídos y muros que se estén humedeciendo.",
      "Si hay una emergencia real, llame al ECU 911.",
    ],
  },
  {
    id: "socavones", icono: "i-alerta", titulo: "Cómo reconocer un socavón", minutos: 2,
    resumen: "El suelo avisa antes de hundirse. Hay que saber mirar.",
    pasos: [
      "Grietas nuevas en la calzada o en la vereda, sobre todo en forma de círculo.",
      "Un tramo de calle que se hunde o donde el agua se queda girando o burbujea.",
      "Postes, árboles o muros que empiezan a inclinarse.",
      "Si ve una de esas señales, aléjese, no pase con vehículo y avise a los vecinos.",
      "Repórtelo en TAMYA con «Reportar un problema» y a las autoridades por el ECU 911.",
    ],
  },
  {
    id: "despues", icono: "i-revivir", titulo: "Después de la inundación", minutos: 2,
    resumen: "El peligro no termina cuando deja de llover.",
    pasos: [
      "Regrese a casa solo cuando las autoridades digan que es seguro.",
      "No toque cables ni aparatos eléctricos mojados.",
      "Hierva el agua antes de beberla y deseche los alimentos que se mojaron.",
      "Limpie y desinfecte pisos y paredes; use botas y guantes.",
      "Tome fotos de los daños: sirven para el reporte y para pedir ayuda.",
    ],
  },
  {
    id: "tamya", icono: "i-info", titulo: "Cómo leer una alerta de TAMYA", minutos: 2,
    resumen: "Cuatro niveles, cada uno con su color, su ícono y una acción.",
    pasos: [
      "Bajo, de cero a veinticuatro: siga con su día.",
      "Moderado, de veinticinco a cuarenta y nueve: esté atento al cielo y al teléfono.",
      "Alto, desde cincuenta: alerta preventiva. Prepare la mochila y revise su ruta.",
      "Crítico, desde setenta y cinco: alerta crítica. Vaya al lugar seguro sin esperar.",
      "En el mapa, toque su sector y use «Ruta a lugar seguro» para ver por dónde salir.",
    ],
  },
];

const PREGUNTAS = [
  { texto: "¿Cuánta agua en movimiento basta para tumbar a un adulto?", opciones: ["15 cm", "60 cm", "1 metro"], correcta: 0 },
  { texto: "El agua empieza a entrar a su casa. ¿Qué hace primero?", opciones: ["Sacar los muebles a la calle", "Cortar la electricidad y subir a un lugar alto", "Esperar a que deje de llover"], correcta: 1 },
  { texto: "Ve grietas en círculo en la calle y el suelo se hunde. ¿Qué es lo correcto?", opciones: ["Pasar rápido con el auto", "Acercarse a mirar", "Alejarse, avisar y reportarlo"], correcta: 2 },
  { texto: "En TAMYA, ¿desde qué índice hay alerta crítica?", opciones: ["25", "50", "75"], correcta: 2 },
  { texto: "¿Dónde se guardan los documentos de la familia?", opciones: ["En una funda plástica, en un lugar alto", "En el cajón de la cocina", "En el auto"], correcta: 0 },
];

let completadas = new Set();
let leyendo = null;

function cargar() {
  try {
    completadas = new Set(JSON.parse(localStorage.getItem(CLAVE) ?? "[]"));
  } catch {
    completadas = new Set();
  }
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify([...completadas]));
  } catch { /* sin almacenamiento */ }
}

function pintarAvance() {
  const total = LECCIONES.length;
  const hechas = LECCIONES.filter((l) => completadas.has(l.id)).length;
  $("#avance-capacitaciones").textContent = `${hechas} de ${total} lecciones completadas`;
  $("#barra-capacitaciones").style.width = `${(hechas / total) * 100}%`;
}

function renderLecciones() {
  $("#lista-capacitaciones").innerHTML = LECCIONES.map((l, i) => `
    <article class="panel leccion ${completadas.has(l.id) ? "completada" : ""}" data-leccion="${l.id}">
      <div class="leccion-cabecera">
        <span class="leccion-icono"><svg class="icono"><use href="#${l.icono}"/></svg></span>
        <div>
          <h3>${i + 1}. ${escaparHTML(l.titulo)}</h3>
          <span class="ayuda">${l.minutos} min · ${l.pasos.length} pasos</span>
        </div>
        <span class="leccion-sello" ${completadas.has(l.id) ? "" : "hidden"}>✓ Completada</span>
      </div>
      <p class="leccion-resumen">${escaparHTML(l.resumen)}</p>
      <ol class="leccion-pasos">${l.pasos.map((p) => `<li>${escaparHTML(p)}</li>`).join("")}</ol>
      <div class="leccion-acciones">
        <button class="boton-mini" data-escuchar="${l.id}">▶ Escuchar</button>
        <button class="boton-mini" data-completar="${l.id}">${completadas.has(l.id) ? "Marcar como pendiente" : "Marcar como completada"}</button>
      </div>
    </article>`).join("");
  pintarAvance();
}

function escucharLeccion(id, boton) {
  const sintesis = window.speechSynthesis;
  if (!sintesis) return;
  const mismo = leyendo === id;
  sintesis.cancel();
  $$("[data-escuchar]").forEach((b) => { b.textContent = "▶ Escuchar"; });
  leyendo = null;
  if (mismo) return;
  const l = LECCIONES.find((x) => x.id === id);
  const frase = new SpeechSynthesisUtterance(`${l.titulo}. ${l.resumen} ${l.pasos.join(" ")}`);
  const voz = sintesis.getVoices().find((v) => v.lang.startsWith("es"));
  if (voz) frase.voice = voz;
  frase.lang = voz?.lang ?? "es-US";
  frase.onend = () => { boton.textContent = "▶ Escuchar"; leyendo = null; };
  leyendo = id;
  boton.textContent = "■ Detener";
  sintesis.speak(frase);
}

function renderPrueba() {
  $("#prueba-capacitaciones").innerHTML = PREGUNTAS.map((p, i) => `
    <fieldset class="pregunta" data-pregunta="${i}">
      <legend>${i + 1}. ${escaparHTML(p.texto)}</legend>
      ${p.opciones.map((o, k) => `<label><input type="radio" name="pregunta-${i}" value="${k}"> ${escaparHTML(o)}</label>`).join("")}
    </fieldset>`).join("") +
    `<div class="leccion-acciones"><button class="boton primario" type="submit">Revisar respuestas</button>
     <strong id="nota-capacitaciones" aria-live="polite"></strong></div>`;
}

function revisarPrueba(evento) {
  evento.preventDefault();
  let aciertos = 0;
  PREGUNTAS.forEach((p, i) => {
    const caja = $(`[data-pregunta="${i}"]`);
    const elegida = caja.querySelector("input:checked");
    const bien = elegida && Number(elegida.value) === p.correcta;
    if (bien) aciertos += 1;
    caja.classList.toggle("bien", Boolean(bien));
    caja.classList.toggle("mal", !bien);
  });
  $("#nota-capacitaciones").textContent = aciertos === PREGUNTAS.length
    ? `${aciertos} de ${PREGUNTAS.length}: está listo para la temporada de lluvias.`
    : `${aciertos} de ${PREGUNTAS.length}: repase las lecciones marcadas en rojo e inténtelo otra vez.`;
}

export function iniciarCapacitaciones() {
  cargar();
  renderLecciones();
  renderPrueba();
  $("#lista-capacitaciones").addEventListener("click", (evento) => {
    const escuchar = evento.target.closest("[data-escuchar]");
    const completar = evento.target.closest("[data-completar]");
    if (escuchar) escucharLeccion(escuchar.dataset.escuchar, escuchar);
    if (completar) {
      const id = completar.dataset.completar;
      if (completadas.has(id)) completadas.delete(id);
      else completadas.add(id);
      guardar();
      renderLecciones();
    }
  });
  $("#prueba-capacitaciones").addEventListener("submit", revisarPrueba);
}
