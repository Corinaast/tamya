// Ciudad a pie: edificios y calles reales en 3D · Responsable: Frontend y UX
// Los edificios y las calles salen de OpenStreetMap (consulta Overpass, sin clave) y el suelo
// es la imagen satelital de Esri. La altura usa los pisos anotados en OpenStreetMap; cuando no
// hay dato se asume una casa de uno o dos pisos. El agua es la lámina de la simulación.
import * as THREE from "../vendor/three/three.module.min.js";
import { escuchar, estado } from "./estado.js";
import { lugarActual } from "./terreno3d.js";
import { $, $$, numero } from "./ui.js";

const SERVIDORES = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const IMAGENES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
const Z = 17;              // nivel de teselas del suelo: 4 x 4 teselas ≈ 1,2 km de lado
const LADO = 4;
const OJOS = 1.7;          // altura de la vista de una persona, en metros
const ALTO_PISO = 3.1;
const PAREDES = [0xe8dfd0, 0xd9c9b0, 0xcfd6dc, 0xe3c7b5, 0xc9d3c0, 0xe6e1d6, 0xd8b9a0];

let contenedor, renderer, escena, camara, grupo, agua;
let listo = false;
let cargado = null;        // lugar ya construido {lat, lng}
let pedido = 0;
let huellas = [];          // edificios para no atravesar paredes
let limites = null;        // {oeste, este, norte, sur} en metros locales
let modo = "aereo";
let nivelAgua = 0;         // metros
let ultimo = 0;
let animando = false;
const teclas = new Set();
const persona = { x: 0, z: 0, giro: 0, inclinacion: 0 };
const orbita = { azimut: 0.6, polar: 0.95, distancia: 520 };

const teselaX = (lng) => ((lng + 180) / 360) * 2 ** Z;
const teselaY = (lat) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z;
};
const lngDeTesela = (x) => (x / 2 ** Z) * 360 - 180;
const latDeTesela = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** Z))) * 180) / Math.PI;

function estadoCarga(texto, error = false) {
  const caja = $("#ciudad-estado");
  caja.hidden = !texto;
  caja.textContent = texto ?? "";
  caja.classList.toggle("error", error);
}

// ---------------------------------------------------------------- escena
function crearEscena() {
  contenedor = $("#ciudad-lienzo");
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  contenedor.appendChild(renderer.domElement);
  escena = new THREE.Scene();
  escena.background = new THREE.Color(0xbfdcf2);
  escena.fog = new THREE.Fog(0xbfdcf2, 900, 3400);
  camara = new THREE.PerspectiveCamera(62, 1, 0.3, 3000);
  camara.rotation.order = "YXZ";
  escena.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.6));
  const sol = new THREE.DirectionalLight(0xfff1d6, 1.9);
  sol.position.set(-300, 500, 200);
  escena.add(sol);
  grupo = new THREE.Group();
  escena.add(grupo);
  conectarControles();
  new ResizeObserver(ajustarTamano).observe(contenedor);
  ajustarTamano();
}

function ajustarTamano() {
  const ancho = contenedor.clientWidth, alto = contenedor.clientHeight;
  if (!ancho || !alto) return;
  renderer.setSize(ancho, alto);
  camara.aspect = ancho / alto;
  camara.updateProjectionMatrix();
}

function vaciar() {
  for (const hijo of [...grupo.children]) {
    grupo.remove(hijo);
    hijo.geometry?.dispose();
    hijo.material?.map?.dispose();
    hijo.material?.dispose();
  }
  huellas = [];
  agua = null;
}

// ---------------------------------------------------------------- datos
function cargarImagen(url) {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolver(img);
    img.onerror = rechazar;
    img.src = url;
  });
}

async function pedirOverpass(sur, oeste, norte, este) {
  const caja = `(${sur},${oeste},${norte},${este})`;
  const consulta = `[out:json][timeout:25];(way["building"]${caja};way["highway"]${caja};);out geom;`;
  let ultimoError;
  for (const servidor of SERVIDORES) {
    try {
      const respuesta = await fetch(servidor, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(consulta),
      });
      if (!respuesta.ok) throw new Error(`Error ${respuesta.status}`);
      const datos = await respuesta.json();
      if (!Array.isArray(datos.elements)) throw new Error("Respuesta incompleta");
      return datos.elements;
    } catch (error) {
      ultimoError = error;
    }
  }
  throw ultimoError;
}

// ---------------------------------------------------------------- construcción
function construirSuelo(x0, y0, aMetros) {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 2048;
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#6f7f66";
  ctx.fillRect(0, 0, 2048, 2048);
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const paso = 2048 / (LADO * 2);
  for (let j = 0; j < LADO * 2; j++) {
    for (let i = 0; i < LADO * 2; i++) {
      cargarImagen(`${IMAGENES}/${Z + 1}/${y0 * 2 + j}/${x0 * 2 + i}`)
        .then((img) => { ctx.drawImage(img, i * paso, j * paso, paso, paso); textura.needsUpdate = true; })
        .catch(() => {});
    }
  }
  const [oeste, norte] = aMetros(lngDeTesela(x0), latDeTesela(y0));
  const [este, sur] = aMetros(lngDeTesela(x0 + LADO), latDeTesela(y0 + LADO));
  limites = { oeste, este, norte, sur };
  const geometria = new THREE.PlaneGeometry(este - oeste, sur - norte);
  geometria.rotateX(-Math.PI / 2);
  const suelo = new THREE.Mesh(geometria, new THREE.MeshLambertMaterial({ map: textura }));
  suelo.position.set((oeste + este) / 2, 0, (norte + sur) / 2);
  suelo.name = "suelo";
  grupo.add(suelo);

  const geoAgua = new THREE.PlaneGeometry(este - oeste, sur - norte);
  geoAgua.rotateX(-Math.PI / 2);
  agua = new THREE.Mesh(geoAgua, new THREE.MeshLambertMaterial({
    color: 0x6f6a55, transparent: true, opacity: 0.6, depthWrite: false,
  }));
  agua.position.set((oeste + este) / 2, 0, (norte + sur) / 2);
  agua.renderOrder = 3;
  grupo.add(agua);
  ponerAgua(nivelAgua);
}

// Fachada sencilla: una ventana por tramo de pared y por piso; el color lo da cada edificio
function texturaVentanas() {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 64;
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "#e9e9e9";
  ctx.fillRect(0, 0, 64, 3);
  ctx.fillStyle = "#5f7186";
  ctx.fillRect(18, 16, 28, 26);
  ctx.fillStyle = "#8fa6bd";
  ctx.fillRect(20, 18, 11, 22);
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
  textura.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return textura;
}

function construirEdificios(edificios, aMetros) {
  const posiciones = [], normales = [], colores = [], uvs = [];
  const techos = [], normalesTecho = [], coloresTecho = [];
  const color = new THREE.Color(), techo = new THREE.Color();
  for (const e of edificios) {
    const puntos = e.geometry.map((p) => aMetros(p.lon, p.lat));
    if (puntos.length > 1) {
      const [a, b] = [puntos[0], puntos[puntos.length - 1]];
      if (a[0] === b[0] && a[1] === b[1]) puntos.pop();
    }
    if (puntos.length < 3) continue;
    const pisos = Number.parseFloat(e.tags["building:levels"]);
    const altura = Number.parseFloat(e.tags.height)
      || (Number.isFinite(pisos) && pisos > 0 ? pisos : 1 + (e.id % 2)) * ALTO_PISO;
    const forma = new THREE.Shape(puntos.map(([x, z]) => new THREE.Vector2(x, -z)));
    let geometria;
    try {
      geometria = new THREE.ExtrudeGeometry(forma, { depth: Math.min(altura, 120), bevelEnabled: false });
    } catch { continue; }
    geometria.rotateX(-Math.PI / 2);
    const pos = geometria.attributes.position.array;
    const nor = geometria.attributes.normal.array;
    const uv = geometria.attributes.uv.array;
    color.setHex(PAREDES[e.id % PAREDES.length]);
    techo.copy(color).multiplyScalar(0.62);
    // las caras se separan por triángulos: paredes con ventanas, techos lisos
    for (let i = 0; i < pos.length; i += 9) {
      const esTecho = Math.abs(nor[i + 1]) > 0.9;
      for (let k = i; k < i + 9; k += 3) {
        if (esTecho) {
          techos.push(pos[k], pos[k + 1], pos[k + 2]);
          normalesTecho.push(nor[k], nor[k + 1], nor[k + 2]);
          coloresTecho.push(techo.r, techo.g, techo.b);
        } else {
          posiciones.push(pos[k], pos[k + 1], pos[k + 2]);
          normales.push(nor[k], nor[k + 1], nor[k + 2]);
          colores.push(color.r, color.g, color.b);
          uvs.push(uv[(k / 3) * 2] / 3.4, uv[(k / 3) * 2 + 1] / ALTO_PISO);
        }
      }
    }
    geometria.dispose();
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of puntos) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    huellas.push({ puntos, minX, maxX, minZ, maxZ });
  }
  if (!posiciones.length) return;
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
  geometria.setAttribute("normal", new THREE.Float32BufferAttribute(normales, 3));
  geometria.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
  geometria.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  grupo.add(new THREE.Mesh(geometria, new THREE.MeshLambertMaterial({ vertexColors: true, map: texturaVentanas() })));
  const geoTechos = new THREE.BufferGeometry();
  geoTechos.setAttribute("position", new THREE.Float32BufferAttribute(techos, 3));
  geoTechos.setAttribute("normal", new THREE.Float32BufferAttribute(normalesTecho, 3));
  geoTechos.setAttribute("color", new THREE.Float32BufferAttribute(coloresTecho, 3));
  grupo.add(new THREE.Mesh(geoTechos, new THREE.MeshLambertMaterial({ vertexColors: true })));
}

const ANCHOS = {
  motorway: 12, trunk: 11, primary: 10, secondary: 9, tertiary: 8, residential: 6.5,
  unclassified: 6, living_street: 5, service: 4, pedestrian: 4, footway: 1.8, path: 1.5, steps: 1.5, cycleway: 2,
};

const enSuelo = (x, z) => x > limites.oeste && x < limites.este && z > limites.norte && z < limites.sur;

function construirCalles(calles, aMetros) {
  const posiciones = [];
  for (const c of calles) {
    const mitad = (ANCHOS[c.tags.highway] ?? 5) / 2;
    const p = c.geometry.map((q) => aMetros(q.lon, q.lat));
    for (let i = 0; i < p.length - 1; i++) {
      const [x1, z1] = p[i], [x2, z2] = p[i + 1];
      const largo = Math.hypot(x2 - x1, z2 - z1);
      if (!largo || !enSuelo(x1, z1) || !enSuelo(x2, z2)) continue;
      const nx = (-(z2 - z1) / largo) * mitad, nz = ((x2 - x1) / largo) * mitad;
      const y = 0.07;
      posiciones.push(
        x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz, x2 + nx, y, z2 + nz,
        x1 - nx, y, z1 - nz, x2 - nx, y, z2 - nz, x2 + nx, y, z2 + nz,
      );
    }
  }
  if (!posiciones.length) return;
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
  grupo.add(new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({
    color: 0x3d434c, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
  })));
}

// ---------------------------------------------------------------- agua de la simulación
function aguaDeLaSimulacion(lugar) {
  const sectores = estado.resultado?.sectores ?? [];
  let mejor = null, distancia = Infinity;
  for (const s of sectores) {
    const d = Math.hypot((s.centroide[0] - lugar.lat) * 110540, (s.centroide[1] - lugar.lng) * 111320);
    if (d < distancia) { distancia = d; mejor = s; }
  }
  return mejor && distancia < 1500 ? mejor : null;
}

function ponerAgua(metros) {
  nivelAgua = metros;
  if (agua) {
    agua.visible = metros > 0.005;
    agua.position.y = metros;
  }
  const cm = Math.round(metros * 100);
  $("#ciudad-agua").value = cm;
  $("#ciudad-agua-valor").textContent = `${numero(cm)} cm`;
  $("#ciudad-agua-altura").textContent = cm <= 0 ? "Calle seca"
    : cm < 10 ? "Moja los zapatos" : cm < 25 ? "Llega a los tobillos" : cm < 55 ? "Llega a la rodilla"
      : cm < 100 ? "Llega a la cintura" : cm < 140 ? "Llega al pecho" : "Cubre a una persona";
}

// ---------------------------------------------------------------- carga
async function construir(lugar) {
  if (!listo) { crearEscena(); listo = true; }
  const numero_pedido = ++pedido;
  estadoCarga(`Descargando edificios y calles de ${lugar.nombre}…`);
  $("#ciudad-nombre").textContent = lugar.nombre;
  $("#ciudad-conteo").textContent = "Cargando…";

  const metrosLng = 111320 * Math.cos((lugar.lat * Math.PI) / 180);
  const aMetros = (lng, lat) => [(lng - lugar.lng) * metrosLng, -(lat - lugar.lat) * 110540];
  const x0 = Math.round(teselaX(lugar.lng)) - LADO / 2;
  const y0 = Math.round(teselaY(lugar.lat)) - LADO / 2;

  vaciar();
  construirSuelo(x0, y0, aMetros);
  modo = "aereo";
  marcarModo();
  iniciarAnimacion();

  try {
    const elementos = await pedirOverpass(
      latDeTesela(y0 + LADO), lngDeTesela(x0), latDeTesela(y0), lngDeTesela(x0 + LADO),
    );
    if (numero_pedido !== pedido) return;
    const validos = elementos.filter((e) => e.type === "way" && e.tags && Array.isArray(e.geometry));
    const edificios = validos.filter((e) => e.tags.building);
    const calles = validos.filter((e) => e.tags.highway);
    construirCalles(calles, aMetros);
    construirEdificios(edificios, aMetros);
    cargado = { lat: lugar.lat, lng: lugar.lng };
    $("#ciudad-conteo").textContent = `${numero(huellas.length)} edificios · ${numero(calles.length)} tramos de calle`;
    estadoCarga(huellas.length < 5
      ? "OpenStreetMap casi no tiene edificios dibujados aquí. Pruebe con el centro de otra ciudad."
      : null, huellas.length < 5);
    const sector = aguaDeLaSimulacion(lugar);
    $("#ciudad-agua-origen").textContent = sector
      ? `Simulación: ${sector.nombre}, hasta ${numero(sector.profundidad_max_cm)} cm`
      : "Mueva el control para probar un nivel de agua";
    ponerAgua(sector ? sector.profundidad_max_cm / 100 : 0);
  } catch {
    if (numero_pedido !== pedido) return;
    $("#ciudad-conteo").textContent = "Sin datos";
    estadoCarga("No se pudieron descargar los edificios. El servidor de OpenStreetMap puede estar ocupado; intente de nuevo en un momento.", true);
  }
}

// ---------------------------------------------------------------- movimiento
function dentroDeEdificio(x, z) {
  for (const h of huellas) {
    if (x < h.minX || x > h.maxX || z < h.minZ || z > h.maxZ) continue;
    let dentro = false;
    const p = h.puntos;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > z) !== (p[j][1] > z)
        && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) dentro = !dentro;
    }
    if (dentro) return true;
  }
  return false;
}

function bajarA(x, z) {
  // si el punto cae dentro de un edificio, busca el lugar libre más cercano
  for (let radio = 0; radio <= 60; radio += 4) {
    for (let k = 0; k < 8; k++) {
      const px = x + Math.cos((k * Math.PI) / 4) * radio, pz = z + Math.sin((k * Math.PI) / 4) * radio;
      if (!dentroDeEdificio(px, pz)) {
        persona.x = px; persona.z = pz; persona.inclinacion = 0;
        modo = "pie";
        marcarModo();
        return;
      }
    }
  }
}

function marcarModo() {
  $$("[data-modo-ciudad]").forEach((b) => b.classList.toggle("activo", b.dataset.modoCiudad === modo));
  $("#ciudad-mando").hidden = modo !== "pie";
  $("#ciudad-ayuda").textContent = modo === "pie"
    ? "Camine con las flechas o W A S D. Arrastre para mirar alrededor."
    : "Arrastre para girar y use la rueda para acercar. Toque una calle para bajar a caminar.";
}

function avanzar(dt) {
  if (modo !== "pie") return;
  const tiene = (...t) => t.some((k) => teclas.has(k));
  if (tiene("arrowleft", "girar-izq")) persona.giro += 1.6 * dt;
  if (tiene("arrowright", "girar-der")) persona.giro -= 1.6 * dt;
  let adelante = 0, lado = 0;
  if (tiene("w", "arrowup", "adelante")) adelante += 1;
  if (tiene("s", "arrowdown", "atras")) adelante -= 1;
  if (tiene("a")) lado -= 1;
  if (tiene("d")) lado += 1;
  if (!adelante && !lado) return;
  const paso = (teclas.has("shift") ? 16 : 6) * dt;
  const sen = Math.sin(persona.giro), cos = Math.cos(persona.giro);
  const dx = (-sen * adelante + cos * lado) * paso;
  const dz = (-cos * adelante - sen * lado) * paso;
  const dentro = (x, z) => x > limites.oeste + 2 && x < limites.este - 2 && z > limites.norte + 2 && z < limites.sur - 2;
  if (dentro(persona.x + dx, persona.z) && !dentroDeEdificio(persona.x + dx, persona.z)) persona.x += dx;
  if (dentro(persona.x, persona.z + dz) && !dentroDeEdificio(persona.x, persona.z + dz)) persona.z += dz;
}

function colocarCamara() {
  if (modo === "pie") {
    camara.position.set(persona.x, Math.max(OJOS, nivelAgua + 0.35), persona.z);
    camara.rotation.set(persona.inclinacion, persona.giro, 0);
  } else {
    const { azimut, polar, distancia } = orbita;
    camara.position.set(
      distancia * Math.sin(polar) * Math.sin(azimut), distancia * Math.cos(polar),
      distancia * Math.sin(polar) * Math.cos(azimut),
    );
    camara.lookAt(0, 0, 0);
  }
}

function cuadro(ahora) {
  if ($("#vista-terreno").hidden || $("#ciudad-escena").hidden) { animando = false; return; }
  const dt = Math.min(0.1, (ahora - ultimo) / 1000);
  ultimo = ahora;
  avanzar(dt);
  colocarCamara();
  renderer.render(escena, camara);
  requestAnimationFrame(cuadro);
}

function iniciarAnimacion() {
  if (animando || !listo) return;
  animando = true;
  ultimo = performance.now();
  ajustarTamano();
  requestAnimationFrame(cuadro);
}

function conectarControles() {
  const lienzo = renderer.domElement;
  let arrastre = null, movido = 0;
  lienzo.addEventListener("pointerdown", (e) => {
    lienzo.setPointerCapture(e.pointerId);
    arrastre = { x: e.clientX, y: e.clientY };
    movido = 0;
  });
  lienzo.addEventListener("pointermove", (e) => {
    if (!arrastre) return;
    const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
    arrastre = { x: e.clientX, y: e.clientY };
    movido += Math.abs(dx) + Math.abs(dy);
    if (modo === "pie") {
      persona.giro += dx * 0.004;
      persona.inclinacion = Math.max(-1.1, Math.min(1.1, persona.inclinacion + dy * 0.004));
    } else {
      orbita.azimut -= dx * 0.006;
      orbita.polar = Math.max(0.15, Math.min(1.45, orbita.polar - dy * 0.005));
    }
  });
  lienzo.addEventListener("pointerup", (e) => {
    if (arrastre && movido < 6 && modo === "aereo") {
      const caja = lienzo.getBoundingClientRect();
      const rayo = new THREE.Raycaster();
      rayo.setFromCamera(new THREE.Vector2(
        ((e.clientX - caja.left) / caja.width) * 2 - 1, -((e.clientY - caja.top) / caja.height) * 2 + 1,
      ), camara);
      const suelo = grupo.getObjectByName("suelo");
      const toque = suelo && rayo.intersectObject(suelo)[0];
      if (toque) {
        persona.giro = Math.atan2(camara.position.x - toque.point.x, camara.position.z - toque.point.z);
        bajarA(toque.point.x, toque.point.z);
      }
    }
    arrastre = null;
  });
  lienzo.addEventListener("pointercancel", () => { arrastre = null; });
  lienzo.addEventListener("wheel", (e) => {
    if (modo !== "aereo") return;
    e.preventDefault();
    orbita.distancia = Math.max(60, Math.min(1100, orbita.distancia * (e.deltaY > 0 ? 1.12 : 0.89)));
  }, { passive: false });

  const escribiendo = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== "range";
  window.addEventListener("keydown", (e) => {
    if (!animando || modo !== "pie" || escribiendo(e)) return;
    const tecla = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", "shift"].includes(tecla)) {
      teclas.add(tecla);
      if (tecla.startsWith("arrow")) e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => teclas.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => teclas.clear());

  $$("[data-andar]").forEach((b) => {
    const soltar = () => teclas.delete(b.dataset.andar);
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); teclas.add(b.dataset.andar); });
    b.addEventListener("pointerup", soltar);
    b.addEventListener("pointerleave", soltar);
    b.addEventListener("pointercancel", soltar);
  });
}

// ---------------------------------------------------------------- inicio
function abrir() {
  const lugar = lugarActual();
  if (!lugar) return;
  if (!cargado || Math.abs(cargado.lat - lugar.lat) > 1e-6 || Math.abs(cargado.lng - lugar.lng) > 1e-6) construir(lugar);
  else iniciarAnimacion();
}

function cambiarSeccion(nombre) {
  $$("[data-seccion3d]").forEach((b) => b.classList.toggle("activo", b.dataset.seccion3d === nombre));
  const ciudad = nombre === "ciudad";
  $("#ciudad-escena").hidden = !ciudad;
  $("#terreno-escena").hidden = ciudad;
  $$(".solo-terreno").forEach((el) => { el.hidden = ciudad; });
  $$(".solo-ciudad").forEach((el) => { el.hidden = !ciudad; });
  if (ciudad) abrir();
  else window.dispatchEvent(new Event("resize"));
}

export function iniciarCiudad3D() {
  $$("[data-seccion3d]").forEach((b) => b.addEventListener("click", () => cambiarSeccion(b.dataset.seccion3d)));
  $$("[data-modo-ciudad]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.modoCiudad === "pie") bajarA(persona.x, persona.z);
    else { modo = "aereo"; marcarModo(); }
  }));
  $("#ciudad-agua").addEventListener("input", (e) => ponerAgua(Number(e.target.value) / 100));
  escuchar("vista:mostrada", (id) => {
    if (id === "vista-terreno" && !$("#ciudad-escena").hidden) abrir();
  });
  escuchar("terreno:lugar", () => { if (!$("#ciudad-escena").hidden) abrir(); });
  escuchar("resultado", () => {
    const lugar = lugarActual();
    const sector = cargado && lugar ? aguaDeLaSimulacion(lugar) : null;
    if (!sector) return;
    $("#ciudad-agua-origen").textContent = `Simulación: ${sector.nombre}, hasta ${numero(sector.profundidad_max_cm)} cm`;
    ponerAgua(sector.profundidad_max_cm / 100);
  });
}
