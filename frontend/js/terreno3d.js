// Terreno 3D con relieve real del Ecuador · Responsable: Frontend y UX
// La elevación sale de teselas abiertas (Terrain Tiles en AWS, basadas en SRTM) y la textura
// de las imágenes satelitales o del mapa de relieve de Esri. No necesita ninguna clave.
// Sobre el terreno se pintan los sectores del escenario con su nivel de riesgo simulado.
import * as THREE from "../vendor/three/three.module.min.js";
import { NIVELES } from "./config.js";
import { emitir, escuchar, estado } from "./estado.js";
import { $, $$, escaparHTML, numero } from "./ui.js";

const URL_ELEVACION = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const TEXTURAS = {
  satelite: `${ESRI}/World_Imagery/MapServer/tile`,
  relieve: `${ESRI}/World_Topo_Map/MapServer/tile`,
};

// Cada alcance usa 4 x 4 teselas del nivel indicado
const ALCANCES = {
  barrio: { z: 15, exageracion: 2 },
  ciudad: { z: 14, exageracion: 1.5 },
  canton: { z: 12, exageracion: 1.5 },
  provincia: { z: 10, exageracion: 2 },
  pais: { z: 8, exageracion: 4 },
};

const LUGARES = {
  cotopaxi: { nombre: "Volcán Cotopaxi", lat: -0.6838, lng: -78.4372, alcance: "canton" },
  chimborazo: { nombre: "Volcán Chimborazo", lat: -1.4692, lng: -78.8175, alcance: "canton" },
  quilotoa: { nombre: "Laguna del Quilotoa", lat: -0.8595, lng: -78.9035, alcance: "ciudad" },
  santodomingo: { nombre: "Santo Domingo · Parque Zaracay", lat: -0.2547, lng: -79.1688, alcance: "barrio" },
  guayaquil: { nombre: "Guayaquil · Malecón 2000", lat: -2.1949, lng: -79.8812, alcance: "barrio" },
  ecuador: { nombre: "Ecuador continental", lat: -1.6, lng: -78.6, alcance: "pais" },
};

const LADO = 4;            // teselas por lado
const TAMANO = 100;        // lado del terreno en unidades de la escena
const REJILLA = 256;       // segmentos de la malla
const PX_ELEV = 256 * LADO;
const PROFUNDIDAD = 4;    // grosor del bloque bajo el punto más bajo

let contenedor, renderer, escena, camara, malla, marcador, luzSol, pared, bordes;
let capaNubes, lienzoNubes, texturaNubes;
let nubesVisibles = false;
let lienzoBase, lienzoFinal, textura;
let alturas = null;        // Float32Array (REJILLA+1)^2 en metros
let actual = null;         // { nombre, lat, lng, alcance, z, x0, y0, metrosLado, hMin, hMax }
let texturaActiva = "satelite";
let riesgosVisibles = true;
let exageracion = 1.5;
let pedido = 0;
let listo = false;
let pendienteRender = false;
let ciudades = [];

// Cámara orbital
const orbita = { azimut: 0.6, polar: 1.0, distancia: 150, objetivo: new THREE.Vector3(0, 0, 0) };

// ---------------------------------------------------------------- geografía
const teselaX = (lng, z) => ((lng + 180) / 360) * 2 ** z;
const teselaY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
const lngDeTesela = (x, z) => (x / 2 ** z) * 360 - 180;
const latDeTesela = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

function cargarImagen(url) {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new Error("No se pudo descargar una tesela"));
    img.src = url;
  });
}

async function mosaico(lienzo, urlDe, z, x0, y0, lado, tolerante) {
  const ctx = lienzo.getContext("2d", { willReadFrequently: !tolerante });
  const paso = lienzo.width / lado;
  const tareas = [];
  for (let j = 0; j < lado; j++) {
    for (let i = 0; i < lado; i++) {
      tareas.push(
        cargarImagen(urlDe(z, x0 + i, y0 + j))
          .then((img) => ctx.drawImage(img, i * paso, j * paso, paso, paso))
          .catch((error) => { if (!tolerante) throw error; }),
      );
    }
  }
  await Promise.all(tareas);
}

// ---------------------------------------------------------------- escena
function crearEscena() {
  contenedor = $("#terreno-lienzo");
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  contenedor.appendChild(renderer.domElement);

  escena = new THREE.Scene();
  camara = new THREE.PerspectiveCamera(42, 1, 0.5, 1200);
  escena.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.5));
  luzSol = new THREE.DirectionalLight(0xfff2dd, 1.6);
  luzSol.position.set(-80, 120, 60);
  escena.add(luzSol);

  lienzoBase = document.createElement("canvas");
  lienzoBase.width = lienzoBase.height = 2048;
  lienzoFinal = document.createElement("canvas");
  lienzoFinal.width = lienzoFinal.height = 2048;
  textura = new THREE.CanvasTexture(lienzoFinal);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const geometria = new THREE.PlaneGeometry(TAMANO, TAMANO, REJILLA, REJILLA);
  geometria.rotateX(-Math.PI / 2);
  malla = new THREE.Mesh(geometria, new THREE.MeshLambertMaterial({ map: textura }));
  malla.visible = false;
  escena.add(malla);

  // Paredes laterales: cierran el bloque de terreno desde el borde del relieve hasta la base
  const n = REJILLA + 1;
  bordes = [];
  for (let i = 0; i < n; i++) bordes.push(i);                         // norte
  for (let j = 0; j < n; j++) bordes.push(j * n + REJILLA);           // este
  for (let i = REJILLA; i >= 0; i--) bordes.push(REJILLA * n + i);    // sur
  for (let j = REJILLA; j >= 0; j--) bordes.push(j * n);              // oeste
  const indices = [];
  for (let k = 0; k < bordes.length - 1; k++) {
    if ((k + 1) % n === 0) continue;                                  // esquina: no unir lados
    const a = k * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geoPared = new THREE.BufferGeometry();
  geoPared.setAttribute("position", new THREE.BufferAttribute(new Float32Array(bordes.length * 6), 3));
  geoPared.setIndex(indices);
  pared = new THREE.Mesh(geoPared, new THREE.MeshLambertMaterial({ color: 0x4a3f35, side: THREE.DoubleSide }));
  pared.visible = false;
  escena.add(pared);

  // Capa de nubes: flota sobre el relieve con la imagen satelital del día anterior
  lienzoNubes = document.createElement("canvas");
  lienzoNubes.width = lienzoNubes.height = 512;
  texturaNubes = new THREE.CanvasTexture(lienzoNubes);
  texturaNubes.colorSpace = THREE.SRGBColorSpace;
  const geoNubes = new THREE.PlaneGeometry(TAMANO, TAMANO);
  geoNubes.rotateX(-Math.PI / 2);
  capaNubes = new THREE.Mesh(geoNubes, new THREE.MeshBasicMaterial({
    map: texturaNubes, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  }));
  capaNubes.visible = false;
  capaNubes.renderOrder = 2;
  escena.add(capaNubes);

  marcador = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 3.4, 20),
    new THREE.MeshBasicMaterial({ color: 0xe84c4c }),
  );
  marcador.rotation.x = Math.PI;
  marcador.visible = false;
  escena.add(marcador);

  pintarFondo();
  conectarControles();
  new ResizeObserver(ajustarTamano).observe(contenedor);
  ajustarTamano();
}

function pintarFondo() {
  const oscuro = document.documentElement.dataset.tema === "oscuro";
  escena.background = new THREE.Color(oscuro ? 0x0a1626 : 0xcfe3f5);
  escena.fog = new THREE.Fog(escena.background, 260, 620);
  pedirRender();
}

function ajustarTamano() {
  const ancho = contenedor.clientWidth;
  const alto = contenedor.clientHeight;
  if (!ancho || !alto) return;
  renderer.setSize(ancho, alto);
  camara.aspect = ancho / alto;
  camara.updateProjectionMatrix();
  pedirRender();
}

function colocarCamara() {
  const { azimut, polar, distancia, objetivo } = orbita;
  camara.position.set(
    objetivo.x + distancia * Math.sin(polar) * Math.sin(azimut),
    objetivo.y + distancia * Math.cos(polar),
    objetivo.z + distancia * Math.sin(polar) * Math.cos(azimut),
  );
  camara.lookAt(objetivo);
  const aguja = $("#terreno-aguja");
  if (aguja) aguja.style.transform = `rotate(${(azimut * 180) / Math.PI}deg)`;
}

function pedirRender() {
  if (pendienteRender || !renderer) return;
  pendienteRender = true;
  requestAnimationFrame(() => {
    pendienteRender = false;
    if ($("#vista-terreno").hidden) return;
    colocarCamara();
    renderer.render(escena, camara);
  });
}

// ---------------------------------------------------------------- controles
function conectarControles() {
  const lienzo = renderer.domElement;
  const punteros = new Map();
  let separacion = 0;
  let movido = 0;

  lienzo.addEventListener("contextmenu", (e) => e.preventDefault());
  lienzo.addEventListener("pointerdown", (e) => {
    lienzo.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY, boton: e.button, mayus: e.shiftKey });
    movido = 0;
    if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      separacion = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  lienzo.addEventListener("pointermove", (e) => {
    const p = punteros.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    movido += Math.abs(dx) + Math.abs(dy);
    if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      const nueva = Math.hypot(a.x - b.x, a.y - b.y);
      if (separacion) acercar(separacion / nueva);
      separacion = nueva;
    } else if (p.boton === 2 || p.mayus) {
      desplazar(dx, dy);
    } else {
      orbita.azimut -= dx * 0.006;
      orbita.polar = Math.min(1.5, Math.max(0.12, orbita.polar - dy * 0.005));
    }
    pedirRender();
  });
  const soltar = (e) => {
    if (punteros.has(e.pointerId) && punteros.size === 1 && movido < 6 && e.type === "pointerup") medir(e);
    punteros.delete(e.pointerId);
    separacion = 0;
  };
  lienzo.addEventListener("pointerup", soltar);
  lienzo.addEventListener("pointercancel", soltar);
  lienzo.addEventListener("wheel", (e) => {
    e.preventDefault();
    acercar(e.deltaY > 0 ? 1.12 : 0.89);
  }, { passive: false });

  $("#terreno-acercar").addEventListener("click", () => acercar(0.8));
  $("#terreno-alejar").addEventListener("click", () => acercar(1.25));
  $("#terreno-reiniciar").addEventListener("click", () => { vistaInicial(); pedirRender(); });
  $("#terreno-girar-izq").addEventListener("click", () => { orbita.azimut -= 0.4; pedirRender(); });
  $("#terreno-girar-der").addEventListener("click", () => { orbita.azimut += 0.4; pedirRender(); });
}

function acercar(factor) {
  orbita.distancia = Math.min(330, Math.max(12, orbita.distancia * factor));
  pedirRender();
}

function desplazar(dx, dy) {
  const k = orbita.distancia * 0.0016;
  const cos = Math.cos(orbita.azimut);
  const sin = Math.sin(orbita.azimut);
  const limite = TAMANO / 2;
  orbita.objetivo.x = Math.min(limite, Math.max(-limite, orbita.objetivo.x - (dx * cos + dy * sin) * k));
  orbita.objetivo.z = Math.min(limite, Math.max(-limite, orbita.objetivo.z - (dy * cos - dx * sin) * k));
}

function vistaInicial() {
  orbita.azimut = 0.55;
  orbita.polar = 1.08;
  orbita.distancia = 118;
  orbita.objetivo.set(0, alturaEscena(0.5, 0.5) * 0.5, 0);
}

// ---------------------------------------------------------------- relieve
function alturaEn(u, v) {
  // u, v de 0 a 1 (oeste→este, norte→sur). Interpolación bilineal en metros.
  const n = REJILLA + 1;
  const x = Math.min(REJILLA, Math.max(0, u * REJILLA));
  const y = Math.min(REJILLA, Math.max(0, v * REJILLA));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(REJILLA, x0 + 1), y1 = Math.min(REJILLA, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const a = alturas[y0 * n + x0], b = alturas[y0 * n + x1];
  const c = alturas[y1 * n + x0], d = alturas[y1 * n + x1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

const metrosPorUnidad = () => actual.metrosLado / TAMANO;
const alturaEscena = (u, v) => (alturas && actual
  ? ((alturaEn(u, v) - actual.hMin) / metrosPorUnidad()) * exageracion : 0);

function pendienteEn(u, v) {
  const d = 1 / REJILLA;
  const celda = actual.metrosLado / REJILLA;
  const dx = (alturaEn(u + d, v) - alturaEn(u - d, v)) / (2 * celda);
  const dy = (alturaEn(u, v + d) - alturaEn(u, v - d)) / (2 * celda);
  return Math.hypot(dx, dy) * 100;
}

function aplicarRelieve() {
  const posiciones = malla.geometry.attributes.position;
  const n = REJILLA + 1;
  const k = exageracion / metrosPorUnidad();
  for (let i = 0; i < n * n; i++) posiciones.setY(i, (alturas[i] - actual.hMin) * k);
  posiciones.needsUpdate = true;
  malla.geometry.computeVertexNormals();
  malla.geometry.computeBoundingSphere();

  const lados = pared.geometry.attributes.position;
  bordes.forEach((indice, k) => {
    const x = posiciones.getX(indice), z = posiciones.getZ(indice);
    lados.setXYZ(k * 2, x, posiciones.getY(indice), z);
    lados.setXYZ(k * 2 + 1, x, -PROFUNDIDAD, z);
  });
  lados.needsUpdate = true;
  pared.geometry.computeVertexNormals();
  pared.geometry.computeBoundingSphere();
  pared.visible = true;
  if (marcador.visible) marcador.position.y = alturaEscena(marcador.userData.u, marcador.userData.v) + 1.7;
}

// ---------------------------------------------------------------- textura y riesgos
function aPixel(lng, lat) {
  const escala = lienzoFinal.width / LADO;
  return [(teselaX(lng, actual.z) - actual.x0) * escala, (teselaY(lat, actual.z) - actual.y0) * escala];
}

function componerTextura() {
  const ctx = lienzoFinal.getContext("2d");
  ctx.drawImage(lienzoBase, 0, 0);
  let visibles = 0;
  const escenario = estado.escenario;
  if (riesgosVisibles && escenario && actual && actual.z >= 12) {
    const niveles = {};
    (estado.resultado?.sectores ?? []).forEach((s) => { niveles[s.sector_id] = s.nivel; });
    const dentro = ([x, y]) => x > 0 && y > 0 && x < lienzoFinal.width && y < lienzoFinal.height;

    const cauce = escenario.cauce_geojson?.geometry?.coordinates ?? [];
    if (cauce.length) {
      ctx.beginPath();
      cauce.forEach(([lng, lat], i) => {
        const [x, y] = aPixel(lng, lat);
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.lineWidth = Math.max(3, lienzoFinal.width / 260);
      ctx.strokeStyle = "rgba(60, 200, 235, 0.95)";
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    for (const f of escenario.sectores_geojson.features) {
      const anillo = f.geometry.coordinates[0].map(([lng, lat]) => aPixel(lng, lat));
      if (!anillo.some(dentro)) continue;
      visibles++;
      const color = NIVELES[niveles[f.properties.id] ?? "bajo"]?.color ?? "#16a36a";
      ctx.beginPath();
      anillo.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(2, lienzoFinal.width / 500);
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  textura.needsUpdate = true;
  $("#terreno-leyenda").hidden = !(riesgosVisibles && visibles);
  pedirRender();
}

async function cargarTextura(numero_pedido) {
  const z = Math.min(actual.z + 1, 17);
  const lado = LADO * 2;
  const temporal = document.createElement("canvas");
  temporal.width = temporal.height = lienzoBase.width;
  const base = TEXTURAS[texturaActiva];
  await mosaico(temporal, (zz, x, y) => `${base}/${zz}/${y}/${x}`, z, actual.x0 * 2, actual.y0 * 2, lado, true);
  if (numero_pedido !== pedido) return;
  lienzoBase.getContext("2d").drawImage(temporal, 0, 0);
  componerTextura();
}

// ---------------------------------------------------------------- nubes
// NASA GIBS publica la imagen diaria del satélite NOAA-20 hasta el nivel 9 de teselas.
// De la foto se conserva solo lo blanco (las nubes); el resto queda transparente.
async function cargarNubes(numero_pedido) {
  const zc = Math.min(actual.z, 9);
  const escala = 2 ** (actual.z - zc);
  const xIni = actual.x0 / escala, yIni = actual.y0 / escala, lado = LADO / escala;
  const temporal = document.createElement("canvas");
  temporal.width = temporal.height = lienzoNubes.width;
  const ctx = temporal.getContext("2d", { willReadFrequently: true });
  const px = temporal.width / lado;
  let fecha = null;
  for (const dias of [1, 2, 3]) {
    const dia = new Date(Date.now() - dias * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const base = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${dia}/GoogleMapsCompatible_Level9`;
    try {
      const tareas = [];
      for (let y = Math.floor(yIni); y < yIni + lado; y++) {
        for (let x = Math.floor(xIni); x < xIni + lado; x++) {
          tareas.push(cargarImagen(`${base}/${zc}/${y}/${x}.jpg`)
            .then((img) => ctx.drawImage(img, (x - xIni) * px, (y - yIni) * px, px, px)));
        }
      }
      await Promise.all(tareas);
      fecha = dia;
      break;
    } catch { /* ese día aún no está publicado: se prueba el anterior */ }
  }
  if (numero_pedido !== pedido || !fecha) return fecha;
  const imagen = ctx.getImageData(0, 0, temporal.width, temporal.height);
  const d = imagen.data;
  for (let i = 0; i < d.length; i += 4) {
    const claro = Math.min(d[i], d[i + 1], d[i + 2]);
    d[i] = d[i + 1] = d[i + 2] = 255;
    d[i + 3] = Math.max(0, Math.min(1, (claro - 135) / 80)) * 235;
  }
  lienzoNubes.getContext("2d").putImageData(imagen, 0, 0);
  texturaNubes.needsUpdate = true;
  return fecha;
}

async function actualizarNubes() {
  const etiqueta = $("#terreno-nubes-fecha");
  if (!nubesVisibles || !actual) {
    if (capaNubes) capaNubes.visible = false;
    etiqueta.hidden = true;
    pedirRender();
    return;
  }
  const numero_pedido = pedido;
  const fecha = await cargarNubes(numero_pedido);
  if (numero_pedido !== pedido) return;
  capaNubes.visible = Boolean(fecha);
  capaNubes.position.y = ((actual.hMax - actual.hMin) / metrosPorUnidad()) * exageracion + 7;
  etiqueta.hidden = false;
  etiqueta.textContent = fecha
    ? `Nubes del ${fecha} · NASA GIBS, satélite NOAA-20`
    : "No se pudo descargar la imagen de nubes.";
  pedirRender();
}

// ---------------------------------------------------------------- carga de un lugar
function estadoCarga(texto, error = false) {
  const caja = $("#terreno-estado");
  caja.hidden = !texto;
  caja.textContent = texto ?? "";
  caja.classList.toggle("error", error);
}

async function mostrar({ nombre, lat, lng, alcance }) {
  if (!listo) { crearEscena(); listo = true; }
  const numero_pedido = ++pedido;
  const { z } = ALCANCES[alcance];
  const x0 = Math.round(teselaX(lng, z)) - LADO / 2;
  const y0 = Math.round(teselaY(lat, z)) - LADO / 2;
  estadoCarga(`Descargando el relieve de ${nombre}…`);
  $$("[data-alcance]").forEach((b) => b.classList.toggle("activo", b.dataset.alcance === alcance));

  try {
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = PX_ELEV;
    await mosaico(lienzo, (zz, x, y) => `${URL_ELEVACION}/${zz}/${x}/${y}.png`, z, x0, y0, LADO, false);
    if (numero_pedido !== pedido) return;

    const datos = lienzo.getContext("2d").getImageData(0, 0, PX_ELEV, PX_ELEV).data;
    const n = REJILLA + 1;
    const nuevas = new Float32Array(n * n);
    let hMin = Infinity, hMax = -Infinity;
    for (let j = 0; j < n; j++) {
      const py = Math.min(PX_ELEV - 1, Math.round((j / REJILLA) * (PX_ELEV - 1)));
      for (let i = 0; i < n; i++) {
        const px = Math.min(PX_ELEV - 1, Math.round((i / REJILLA) * (PX_ELEV - 1)));
        const k = (py * PX_ELEV + px) * 4;
        const h = Math.max(0, datos[k] * 256 + datos[k + 1] + datos[k + 2] / 256 - 32768);
        nuevas[j * n + i] = h;
        if (h < hMin) hMin = h;
        if (h > hMax) hMax = h;
      }
    }
    const latCentro = latDeTesela(y0 + LADO / 2, z);
    const metrosLado = (40075016.686 * Math.cos((latCentro * Math.PI) / 180) * LADO) / 2 ** z;
    alturas = nuevas;
    actual = { nombre, lat, lng, alcance, z, x0, y0, metrosLado, hMin, hMax };
    exageracion = ALCANCES[alcance].exageracion;
    $("#terreno-exageracion").value = exageracion;
    $("#terreno-exageracion-valor").textContent = `× ${numero(exageracion, 1)}`;

    marcador.visible = false;
    malla.visible = true;
    aplicarRelieve();
    vistaInicial();
    lienzoBase.getContext("2d").fillStyle = "#5d7a5a";
    lienzoBase.getContext("2d").fillRect(0, 0, lienzoBase.width, lienzoBase.height);
    componerTextura();
    pintarFicha();
    estadoCarga("Cargando las imágenes…");
    capaNubes.visible = false;
    await cargarTextura(numero_pedido);
    if (numero_pedido === pedido) { estadoCarga(null); actualizarNubes(); emitir("terreno:lugar", lugarActual()); }
  } catch {
    if (numero_pedido !== pedido) return;
    estadoCarga("No se pudo descargar el relieve. Revise la conexión a internet e intente de nuevo.", true);
  }
}

function pintarFicha(punto) {
  const u = punto?.u ?? (teselaX(actual.lng, actual.z) - actual.x0) / LADO;
  const v = punto?.v ?? (teselaY(actual.lat, actual.z) - actual.y0) / LADO;
  const lng = lngDeTesela(actual.x0 + u * LADO, actual.z);
  const lat = latDeTesela(actual.y0 + v * LADO, actual.z);
  $("#terreno-nombre").textContent = actual.nombre;
  $("#terreno-punto").textContent = punto ? "Punto elegido" : "Centro de la vista";
  $("#terreno-altitud").textContent = `${numero(alturaEn(u, v))} m s. n. m.`;
  $("#terreno-pendiente").textContent = `${numero(pendienteEn(u, v))} %`;
  $("#terreno-coordenadas").textContent = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  $("#terreno-rango").textContent = `${numero(actual.hMin)} a ${numero(actual.hMax)} m`;
  $("#terreno-ancho").textContent = actual.metrosLado >= 10000
    ? `${numero(actual.metrosLado / 1000)} km de lado`
    : `${numero(actual.metrosLado / 1000, 1)} km de lado`;
}

function medir(evento) {
  if (!alturas) return;
  const caja = renderer.domElement.getBoundingClientRect();
  const puntero = new THREE.Vector2(
    ((evento.clientX - caja.left) / caja.width) * 2 - 1,
    -((evento.clientY - caja.top) / caja.height) * 2 + 1,
  );
  const rayo = new THREE.Raycaster();
  rayo.setFromCamera(puntero, camara);
  const toque = rayo.intersectObject(malla)[0];
  if (!toque) return;
  const u = toque.point.x / TAMANO + 0.5;
  const v = toque.point.z / TAMANO + 0.5;
  marcador.userData = { u, v };
  marcador.position.set(toque.point.x, alturaEscena(u, v) + 1.7, toque.point.z);
  marcador.visible = true;
  pintarFicha({ u, v });
  pedirRender();
}

// ---------------------------------------------------------------- lugares
function lugarDelEscenario() {
  const e = estado.escenario;
  if (!e) return null;
  return { nombre: e.nombre.split("·")[0].trim(), lat: e.centro[0], lng: e.centro[1], alcance: "barrio" };
}

function buscarCiudad(texto) {
  const limpio = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const q = limpio(texto);
  if (!q) return null;
  return ciudades.find((c) => limpio(`${c.nombre}, ${c.provincia}`) === q)
    ?? ciudades.find((c) => limpio(c.nombre) === q)
    ?? ciudades.find((c) => limpio(c.nombre).startsWith(q));
}

// Lugar que se está viendo (o el del escenario si aún no se abrió el terreno)
export function lugarActual() {
  const l = actual ?? lugarDelEscenario();
  return l ? { nombre: l.nombre, lat: l.lat, lng: l.lng } : null;
}

export function iniciarTerreno3D() {
  escuchar("ciudades", (lista) => {
    ciudades = lista;
    $("#terreno-ciudades").innerHTML = lista
      .map((c) => `<option value="${escaparHTML(`${c.nombre}, ${c.provincia}`)}"></option>`).join("");
  });
  escuchar("vista:mostrada", (id) => {
    if (id !== "vista-terreno") return;
    if (!actual) {
      const lugar = lugarDelEscenario();
      if (lugar) mostrar(lugar);
    } else {
      ajustarTamano();
    }
  });
  escuchar("escenario", () => {
    if (!listo || $("#vista-terreno").hidden) { actual = null; return; }
    mostrar(lugarDelEscenario());
  });
  escuchar("resultado", () => { if (listo && actual) componerTextura(); });
  escuchar("tema", () => { if (listo) pintarFondo(); });

  $("#terreno-buscar").addEventListener("submit", (e) => {
    e.preventDefault();
    const campo = $("#terreno-ciudad");
    const ciudad = buscarCiudad(campo.value);
    if (!ciudad) {
      estadoCarga("No se encontró esa ciudad. Elija una de la lista.", true);
      return;
    }
    campo.value = `${ciudad.nombre}, ${ciudad.provincia}`;
    mostrar({ nombre: ciudad.nombre, lat: ciudad.lat, lng: ciudad.lng, alcance: "ciudad" });
  });
  $$("[data-lugar]").forEach((b) => b.addEventListener("click", () => {
    const lugar = b.dataset.lugar === "escenario" ? lugarDelEscenario() : LUGARES[b.dataset.lugar];
    if (lugar) mostrar(lugar);
  }));
  $$("[data-alcance]").forEach((b) => b.addEventListener("click", () => {
    if (actual) mostrar({ ...actual, alcance: b.dataset.alcance });
  }));
  $$("[data-textura]").forEach((b) => b.addEventListener("click", () => {
    if (!actual || texturaActiva === b.dataset.textura) return;
    texturaActiva = b.dataset.textura;
    $$("[data-textura]").forEach((x) => x.classList.toggle("activo", x === b));
    const numero_pedido = ++pedido;
    estadoCarga("Cargando las imágenes…");
    cargarTextura(numero_pedido).then(() => { if (numero_pedido === pedido) estadoCarga(null); });
  }));
  $("#terreno-riesgos").addEventListener("click", (e) => {
    riesgosVisibles = !riesgosVisibles;
    e.currentTarget.classList.toggle("activo", riesgosVisibles);
    e.currentTarget.setAttribute("aria-pressed", String(riesgosVisibles));
    if (actual) componerTextura();
  });
  $("#terreno-exageracion").addEventListener("input", (e) => {
    exageracion = Number(e.target.value);
    $("#terreno-exageracion-valor").textContent = `× ${numero(exageracion, 1)}`;
    if (actual) {
      aplicarRelieve();
      capaNubes.position.y = ((actual.hMax - actual.hMin) / metrosPorUnidad()) * exageracion + 7;
      pedirRender();
    }
  });
  $("#terreno-nubes").addEventListener("click", (e) => {
    nubesVisibles = !nubesVisibles;
    e.currentTarget.classList.toggle("activo", nubesVisibles);
    e.currentTarget.setAttribute("aria-pressed", String(nubesVisibles));
    if (listo) actualizarNubes();
  });
}
