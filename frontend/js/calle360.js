// Recorrido a pie por una calle inundada, con vista de 360° · Responsable: Coordinación y GIS
// Calle ilustrativa generada por computadora a escala real (1 unidad = 1 metro): no es una foto del lugar.
// El agua sube hasta la lámina que la simulación calcula para el sector en el momento elegido.
import * as THREE from "../vendor/three/three.module.min.js";
import { NIVELES, TIPOS_INCIDENTE } from "./config.js";
import { escuchar, estado } from "./estado.js";
import { enlaceStreetView } from "./ruta.js";
import { $, aviso, formatoTiempo, numero } from "./ui.js";

const LARGO = 170;          // metros de calle
const ANCHO_VIA = 9;
const ANCHO_VEREDA = 2.4;
const ALTO_OJOS = 1.6;
const GOTAS = 1600;
const COLORES_CASA = ["#e8d9c3", "#d9c2a7", "#c9d6df", "#e3c9c0", "#cfdcc4", "#f0e6d2", "#bfc9d4", "#e0b89a"];
const COLORES_AUTO = ["#c0392b", "#2c6fbb", "#f2f2f2", "#3a3f47", "#d9a521", "#7f8c8d"];
const MOVIMIENTO_REDUCIDO = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let renderer = null;
let escena;
let camara;
let mundo = null;
let agua;
let lluvia;
let luzSol;
let luzCielo;
let sectorId = null;
let abierto = false;
let cuadro = null;
let aguaActual = 0;
let aguaObjetivo = 0;
let intensidad = 0;
const mirada = { giro: 0, inclinacion: -0.04 };
const posicion = new THREE.Vector3(0.8, ALTO_OJOS, 30);
const teclas = new Set();
const colorCielo = new THREE.Color();
const COLOR_DESPEJADO = new THREE.Color("#a9c4de");
const COLOR_TORMENTA = new THREE.Color("#4d5a68");

function aleatorio(semilla) {
  let s = 7;
  for (const c of semilla) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function caja(ancho, alto, fondo, color, x, y, z, opciones = {}) {
  const malla = new THREE.Mesh(
    new THREE.BoxGeometry(ancho, alto, fondo),
    new THREE.MeshStandardMaterial({ color, roughness: opciones.rugosidad ?? 0.9, emissive: opciones.emisivo ?? "#000000", emissiveIntensity: opciones.brillo ?? 0 }),
  );
  malla.position.set(x, y + alto / 2, z);
  mundo.add(malla);
  return malla;
}

function casa(azar, lado, z, frente) {
  const alto = 3 + Math.floor(azar() * 3) * 2.8;
  const fondo = 9;
  const x = lado * (ANCHO_VIA / 2 + ANCHO_VEREDA + fondo / 2);
  const color = COLORES_CASA[Math.floor(azar() * COLORES_CASA.length)];
  caja(fondo, alto, frente - 0.4, color, x, 0, z);
  caja(fondo + 0.5, 0.25, frente, "#7a5a48", x, alto, z); // losa o alero
  const cara = lado * (ANCHO_VIA / 2 + ANCHO_VEREDA - 0.03);
  // Puerta y ventanas hacia la calle
  caja(0.08, 2.1, 1, "#5a3d2b", cara, 0, z - frente * 0.25);
  const pisos = Math.round(alto / 2.8);
  for (let piso = 0; piso < pisos; piso += 1) {
    for (const dz of [0.12, 0.34]) {
      if (piso === 0 && dz === 0.12) continue;
      caja(0.08, 1.1, 1.3, "#9fc3de", cara, 1 + piso * 2.8, z + frente * (dz - 0.05) , { rugosidad: 0.2, emisivo: "#33475a", brillo: 0.35 });
    }
  }
}

function auto(azar, x, z, giro) {
  const color = COLORES_AUTO[Math.floor(azar() * COLORES_AUTO.length)];
  const grupo = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.3 });
  const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 4.2), material);
  cuerpo.position.y = 0.6;
  const cabina = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.6, 2.2), new THREE.MeshStandardMaterial({ color: "#1f2a35", roughness: 0.2 }));
  cabina.position.set(0, 1.2, -0.2);
  grupo.add(cuerpo, cabina);
  for (const [dx, dz] of [[-0.85, 1.35], [0.85, 1.35], [-0.85, -1.35], [0.85, -1.35]]) {
    const rueda = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.25, 14), new THREE.MeshStandardMaterial({ color: "#111111" }));
    rueda.rotation.z = Math.PI / 2;
    rueda.position.set(dx, 0.32, dz);
    grupo.add(rueda);
  }
  grupo.position.set(x, 0, z);
  grupo.rotation.y = giro;
  mundo.add(grupo);
}

// Regla pintada en un poste: permite leer la altura del agua a simple vista.
function regla(x, z) {
  const lienzo = document.createElement("canvas");
  lienzo.width = 64;
  lienzo.height = 512;
  const c = lienzo.getContext("2d");
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 10; i += 1) {
    c.fillStyle = i % 2 ? "#ffffff" : "#d62828";
    c.fillRect(0, 512 - (i + 1) * 51.2, 22, 51.2);
  }
  c.fillStyle = "#111111";
  c.font = "bold 22px sans-serif";
  for (const [metros, texto] of [[0.5, "50"], [1, "100"], [1.5, "150"], [2, "200"]]) {
    c.fillText(texto, 25, 512 - metros * 204.8 + 8);
    c.fillRect(0, 512 - metros * 204.8 - 1.5, 26, 3);
  }
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  for (const giro of [0, Math.PI / 2]) {
    const tabla = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.5),
      new THREE.MeshBasicMaterial({ map: textura, side: THREE.DoubleSide }));
    tabla.position.set(x, 1.25, z);
    tabla.rotation.y = giro;
    mundo.add(tabla);
  }
}

function socavon(z) {
  const hueco = new THREE.Mesh(new THREE.CircleGeometry(2.6, 28), new THREE.MeshBasicMaterial({ color: "#0b0805" }));
  hueco.rotation.x = -Math.PI / 2;
  hueco.position.set(-1.4, 0.03, z);
  mundo.add(hueco);
  const borde = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.28, 8, 22), new THREE.MeshStandardMaterial({ color: "#4a3a2c", roughness: 1 }));
  borde.rotation.x = -Math.PI / 2;
  borde.position.set(-1.4, 0.02, z);
  mundo.add(borde);
  const azar = aleatorio(`socavon${z}`);
  for (let i = 0; i < 9; i += 1) { // trozos de asfalto levantado
    const a = azar() * Math.PI * 2;
    const trozo = caja(0.5 + azar() * 0.8, 0.14, 0.4 + azar() * 0.7, "#2d3238", -1.4 + Math.cos(a) * 3.1, 0.02, z + Math.sin(a) * 3.1);
    trozo.rotation.set(azar() * 0.5, azar() * 3, azar() * 0.4);
  }
  for (let i = 0; i < 6; i += 1) { // conos de seguridad
    const a = (i / 6) * Math.PI * 2;
    const cono = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 12), new THREE.MeshStandardMaterial({ color: "#ff6a13", emissive: "#7a2d00", emissiveIntensity: 0.4 }));
    cono.position.set(-1.4 + Math.cos(a) * 3.9, 0.35, z + Math.sin(a) * 3.9);
    mundo.add(cono);
  }
}

function liberar(objeto) {
  objeto?.traverse((o) => {
    o.geometry?.dispose();
    const materiales = Array.isArray(o.material) ? o.material : [o.material];
    materiales.forEach((m) => { m?.map?.dispose(); m?.dispose(); });
  });
}

function construir(id) {
  if (mundo) {
    escena.remove(mundo);
    liberar(mundo);
  }
  mundo = new THREE.Group();
  escena.add(mundo);
  const azar = aleatorio(id);

  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: "#6f7b62", roughness: 1 }));
  suelo.rotation.x = -Math.PI / 2;
  suelo.position.y = -0.02;
  mundo.add(suelo);
  caja(ANCHO_VIA, 0.04, LARGO, "#33383f", 0, -0.02, 0, { rugosidad: 0.75 });      // calzada
  for (const lado of [-1, 1]) {
    caja(ANCHO_VEREDA, 0.18, LARGO, "#a9adb0", lado * (ANCHO_VIA / 2 + ANCHO_VEREDA / 2), 0, 0); // vereda
  }
  for (let z = -LARGO / 2 + 4; z < LARGO / 2; z += 8) caja(0.16, 0.012, 3, "#e9e3c8", 0, 0.02, z); // línea central

  // Casas a los dos lados, postes de luz y autos estacionados
  for (const lado of [-1, 1]) {
    let z = -LARGO / 2 + 6;
    while (z < LARGO / 2 - 6) {
      const frente = 7 + azar() * 5;
      casa(azar, lado, z + frente / 2, frente);
      z += frente + (azar() < 0.18 ? 4 : 0.3);
    }
    for (let p = -LARGO / 2 + 10; p < LARGO / 2; p += 26) {
      const x = lado * (ANCHO_VIA / 2 + 0.5);
      caja(0.16, 6, 0.16, "#59636e", x, 0, p + lado * 6);
      caja(1.3, 0.12, 0.3, "#59636e", x - lado * 0.6, 5.9, p + lado * 6);
      caja(0.5, 0.1, 0.26, "#fff3c4", x - lado * 1.1, 5.8, p + lado * 6, { emisivo: "#ffdf80", brillo: 1 });
    }
    for (let k = 0; k < 4; k += 1) {
      auto(azar, lado * (ANCHO_VIA / 2 - 1.1), -LARGO / 2 + 18 + k * 36 + azar() * 14, lado > 0 ? 0 : Math.PI);
    }
  }
  regla(ANCHO_VIA / 2 + 0.25, 22);
  regla(-ANCHO_VIA / 2 - 0.25, -8);

  const hundimientos = estado.incidentes.filter((i) => i.sector_id === id && ["socavon", "hundimiento", "colapso_alcantarilla"].includes(i.tipo));
  hundimientos.slice(0, 2).forEach((_, k) => socavon(4 - k * 38));
  $("#calle-incidente").hidden = !hundimientos.length;
  if (hundimientos.length) {
    $("#calle-incidente").textContent = `${TIPOS_INCIDENTE[hundimientos[0].tipo].etiqueta} reportado en este sector: está al frente, con conos.`;
  }

  // Agua: un plano con ondas suaves que sube hasta la lámina simulada
  agua = new THREE.Mesh(
    new THREE.PlaneGeometry(260, LARGO + 60, 60, 60),
    new THREE.MeshStandardMaterial({ color: "#9a8663", transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.25 }),
  );
  agua.rotation.x = -Math.PI / 2;
  agua.userData.base = agua.geometry.attributes.position.array.slice();
  mundo.add(agua);

  // Lluvia alrededor de la persona
  const puntos = new Float32Array(GOTAS * 6);
  for (let i = 0; i < GOTAS; i += 1) {
    const x = (Math.random() - 0.5) * 50;
    const y = Math.random() * 16;
    const z = (Math.random() - 0.5) * 50;
    puntos.set([x, y, z, x + 0.05, y + 0.55, z], i * 6);
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.BufferAttribute(puntos, 3));
  lluvia = new THREE.LineSegments(geometria, new THREE.LineBasicMaterial({ color: "#dbe7f3", transparent: true, opacity: 0.55 }));
  lluvia.frustumCulled = false;
  mundo.add(lluvia);
}

// ---------------------------------------------------------------- datos de la simulación
function alturaCuerpo(cm) {
  if (cm < 1) return "La calle está seca.";
  if (cm < 10) return "El agua cubre los zapatos.";
  if (cm < 25) return "El agua llega a los tobillos de un adulto.";
  if (cm < 55) return "El agua llega a la rodilla de un adulto.";
  if (cm < 100) return "El agua llega a la cintura de un adulto.";
  if (cm < 140) return "El agua llega al pecho de un adulto.";
  return "El agua pasa de los hombros de un adulto.";
}

function leerDatos() {
  const r = estado.resultado;
  if (!r || !sectorId) return;
  const k = estado.pasoActual;
  const cm = r.series.profundidad_cm[sectorId]?.[k] ?? 0;
  intensidad = r.series.lluvia_mm_h[k] ?? 0;
  aguaObjetivo = cm / 100;
  const sector = r.sectores.find((s) => s.sector_id === sectorId);
  const nivel = NIVELES[sector.nivel];
  $("#calle-titulo").textContent = sector.nombre;
  $("#calle-nivel").innerHTML = `<i style="background:${nivel.color}"></i>${nivel.icono} ${nivel.etiqueta} · ${numero(sector.indice)}/100`;
  $("#calle-agua").textContent = `${numero(cm)} cm`;
  $("#calle-cuerpo").textContent = alturaCuerpo(cm);
  $("#calle-momento").textContent = `t = ${formatoTiempo(r.series.minutos[k])} · lluvia ${numero(intensidad, 1)} mm/h`;
  const control = $("#calle-tiempo");
  control.max = r.series.minutos.length - 1;
  control.value = k;
}

// ---------------------------------------------------------------- dibujo
function mover() {
  const paso = (teclas.has("correr") ? 0.16 : 0.09) * (aguaActual > 0.4 ? 0.5 : 1); // con agua se camina más lento
  const adelante = (teclas.has("w") || teclas.has("arrowup") ? 1 : 0) - (teclas.has("s") || teclas.has("arrowdown") ? 1 : 0);
  const costado = (teclas.has("d") ? 1 : 0) - (teclas.has("a") ? 1 : 0);
  mirada.giro += ((teclas.has("arrowleft") ? 1 : 0) - (teclas.has("arrowright") ? 1 : 0)) * 0.03;
  if (adelante || costado) {
    posicion.x += (-Math.sin(mirada.giro) * adelante + Math.cos(mirada.giro) * costado) * paso;
    posicion.z += (-Math.cos(mirada.giro) * adelante - Math.sin(mirada.giro) * costado) * paso;
    const limite = ANCHO_VIA / 2 + ANCHO_VEREDA - 0.5;
    posicion.x = Math.min(Math.max(posicion.x, -limite), limite);
    posicion.z = Math.min(Math.max(posicion.z, -LARGO / 2 + 8), LARGO / 2 - 8);
  }
  const balanceo = adelante || costado ? Math.sin(performance.now() / 130) * 0.035 : 0;
  // Si el agua pasa de la altura de los ojos, la cámara queda apenas por encima
  camara.position.set(posicion.x, Math.max(ALTO_OJOS, aguaActual + 0.3) + balanceo, posicion.z);
  camara.rotation.set(mirada.inclinacion, mirada.giro, 0, "YXZ");
}

function animarAgua(t) {
  aguaActual += (aguaObjetivo - aguaActual) * 0.06;
  agua.visible = aguaActual > 0.005;
  agua.position.y = aguaActual;
  if (!agua.visible || MOVIMIENTO_REDUCIDO) return;
  const p = agua.geometry.attributes.position;
  const base = agua.userData.base;
  for (let i = 0; i < p.count; i += 1) {
    const x = base[i * 3];
    const y = base[i * 3 + 1];
    p.array[i * 3 + 2] = Math.sin(x * 0.35 + t * 1.6) * 0.03 + Math.cos(y * 0.28 + t * 1.2) * 0.03;
  }
  p.needsUpdate = true;
}

function animarLluvia() {
  const proporcion = Math.min(intensidad, 80) / 80;
  const visibles = intensidad > 0 ? Math.max(120, Math.round(GOTAS * proporcion)) : 0;
  lluvia.geometry.setDrawRange(0, visibles * 2);
  lluvia.position.set(posicion.x, 0, posicion.z);
  if (visibles && !MOVIMIENTO_REDUCIDO) {
    const p = lluvia.geometry.attributes.position.array;
    for (let i = 0; i < visibles; i += 1) {
      const k = i * 6;
      p[k + 1] -= 0.55;
      p[k + 4] -= 0.55;
      if (p[k + 1] < 0) { p[k + 1] += 16; p[k + 4] += 16; }
    }
    lluvia.geometry.attributes.position.needsUpdate = true;
  }
  const nubes = Math.min(intensidad / 60, 1);
  colorCielo.copy(COLOR_DESPEJADO).lerp(COLOR_TORMENTA, nubes);
  escena.background.copy(colorCielo);
  escena.fog.color.copy(colorCielo);
  escena.fog.far = 150 - nubes * 85;
  luzSol.intensity = 2 - nubes * 1.3;
  luzCielo.intensity = 1.5 - nubes * 0.5;
}

function bucle(ahora) {
  if (!abierto) {
    cuadro = null;
    return;
  }
  mover();
  animarAgua(ahora / 1000);
  animarLluvia();
  renderer.render(escena, camara);
  cuadro = requestAnimationFrame(bucle);
}

function ajustar() {
  const lienzo = renderer.domElement;
  const ancho = lienzo.parentElement.clientWidth;
  const alto = lienzo.parentElement.clientHeight;
  if (!ancho || !alto) return;
  renderer.setSize(ancho, alto, false);
  camara.aspect = ancho / alto;
  camara.updateProjectionMatrix();
}

function crear() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    renderer = null;
    return false;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  $("#calle-lienzo").prepend(renderer.domElement);
  escena = new THREE.Scene();
  escena.background = new THREE.Color("#a9c4de");
  escena.fog = new THREE.Fog("#a9c4de", 12, 150);
  camara = new THREE.PerspectiveCamera(72, 1, 0.05, 400);
  luzCielo = new THREE.HemisphereLight("#dfeaf5", "#6b6455", 1.5);
  luzSol = new THREE.DirectionalLight("#ffffff", 2);
  luzSol.position.set(30, 60, 20);
  escena.add(luzCielo, luzSol);

  const lienzo = renderer.domElement;
  let ultimo = null;
  lienzo.addEventListener("pointerdown", (e) => { ultimo = { x: e.clientX, y: e.clientY }; lienzo.setPointerCapture(e.pointerId); });
  lienzo.addEventListener("pointermove", (e) => {
    if (!ultimo) return;
    mirada.giro += (e.clientX - ultimo.x) * 0.005;
    mirada.inclinacion = Math.min(Math.max(mirada.inclinacion + (e.clientY - ultimo.y) * 0.004, -1.2), 1.2);
    ultimo = { x: e.clientX, y: e.clientY };
  });
  lienzo.addEventListener("pointerup", () => { ultimo = null; });
  new ResizeObserver(ajustar).observe($("#calle-lienzo"));
  return true;
}

// ---------------------------------------------------------------- abrir y cerrar
export function abrirCalle(id) {
  const elegido = id ?? estado.sectorSeleccionado
    ?? [...(estado.resultado?.sectores ?? [])].sort((a, b) => b.profundidad_max_cm - a.profundidad_max_cm)[0]?.sector_id;
  if (!estado.resultado || !elegido) {
    aviso("Ejecute una simulación para recorrer la calle.");
    return;
  }
  if (!renderer && !crear()) {
    aviso("Este navegador no puede mostrar gráficos 3D (WebGL).", "error");
    return;
  }
  sectorId = elegido;
  $("#calle-360").hidden = false;
  document.documentElement.classList.add("calle-abierta");
  construir(sectorId);
  posicion.set(0.8, ALTO_OJOS, 30);
  mirada.giro = 0;
  mirada.inclinacion = -0.04;
  leerDatos();
  aguaActual = aguaObjetivo;
  const centro = estado.escenario.sectores_geojson.features.find((f) => f.properties.id === sectorId)?.properties.centroide;
  if (centro) $("#calle-real").href = enlaceStreetView(centro[0], centro[1]);
  abierto = true;
  ajustar();
  if (!cuadro) cuadro = requestAnimationFrame(bucle);
  $("#calle-cerrar").focus();
}

function cerrar() {
  abierto = false;
  teclas.clear();
  $("#calle-360").hidden = true;
  document.documentElement.classList.remove("calle-abierta");
}

export function iniciarCalle360() {
  $("#calle-cerrar").addEventListener("click", cerrar);
  $("#boton-caminar-3d").addEventListener("click", () => abrirCalle());
  $("#calle-tiempo").addEventListener("input", (e) => {
    const control = $("#control-tiempo");
    control.value = e.target.value;
    control.dispatchEvent(new Event("input"));
  });
  document.addEventListener("keydown", (e) => {
    if (!abierto) return;
    if (e.key === "Escape") { cerrar(); return; }
    const tecla = e.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(tecla)) {
      teclas.add(tecla);
      e.preventDefault();
    }
    if (e.key === "Shift") teclas.add("correr");
  });
  document.addEventListener("keyup", (e) => {
    teclas.delete(e.key.toLowerCase());
    if (e.key === "Shift") teclas.delete("correr");
  });
  // Botones en pantalla para teléfonos y para quien no usa el teclado
  document.querySelectorAll("[data-caminar]").forEach((boton) => {
    const tecla = boton.dataset.caminar;
    const soltar = () => teclas.delete(tecla);
    boton.addEventListener("pointerdown", (e) => { e.preventDefault(); teclas.add(tecla); });
    boton.addEventListener("pointerup", soltar);
    boton.addEventListener("pointerleave", soltar);
    boton.addEventListener("pointercancel", soltar);
  });
  escuchar("calle:abrir", abrirCalle);
  escuchar("paso", () => { if (abierto) leerDatos(); });
  escuchar("resultado", () => { if (abierto) leerDatos(); });
}
