// Ciudad a pie: edificios y calles reales en 3D, con una persona que camina, peatones, carros,
// buses y lluvia que inunda la calle · Responsable: Frontend y UX
// Los edificios y las calles salen de OpenStreetMap (consulta Overpass, sin clave) y el suelo
// es la imagen satelital de Esri. La altura usa los pisos anotados en OpenStreetMap; cuando no
// hay dato se asume una casa de uno o dos pisos. El agua es la lámina de la simulación.
import * as THREE from "../vendor/three/three.module.min.js";
import { GLTFLoader } from "../vendor/three/jsm/loaders/GLTFLoader.js";
import { clone as clonarConEsqueleto } from "../vendor/three/jsm/utils/SkeletonUtils.js";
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
const PAREDES = [
  0xf2e6c8, 0xbfe3d0, 0xf4d9a8, 0xcfe0ee, 0xf3c9b4, 0xe9e4d8, 0xd6e8b8, 0xf0d7df, 0xc8d6e6, 0xf7efc4,
];
const TECHOS = [0x8d4a3a, 0x6f7780, 0x9a5b45, 0x55606b, 0xa8674c];
const GIRO_MODELO = 0;      // giro para que el modelo mire hacia donde camina
const GRAVEDAD = 22, SALTO = 7.2;
const VEL_CAMINAR = 1.5, VEL_CORRER = 5.2;   // metros por segundo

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
const persona = { x: 0, y: 0, z: 0, piso: 0, vy: 0, giro: 0, inclinacion: 0, rumbo: 0, fase: 0, mov: 0, corre: 0, velocidad: 0 };
const camaraPie = { elevacion: 0.24, distancia: 5.2, primera: false, ritmo: 1 };
let personaje = null;      // figura que camina: modelo articulado o, si no carga, figura de piezas
let modeloPersona = null;  // modelo humano animado {escena, caminar, reposo, escala, base}
let cargaModelo = null;
const ALTURA_PERSONA = 1.72;
const CABELLOS = [0x0b0906, 0x24160c, 0x4a2c14, 0x15100c, 0x6b4a2a];
let vida = null;           // grupo con los peatones, los carros y los buses
let vias = [];             // tramos de calle dentro del barrio {puntos, tipo, ancho, carro}
let cruces = new Map();    // punto de calle -> vías que pasan por él
let agentes = [];          // peatones y vehículos en movimiento
let luzCielo = null, gotas = null;
const lluvia = { activa: false, fuerza: 0, subiendo: false, objetivo: 0, bajando: false };
const CIELO_SECO = new THREE.Color(0xbfdcf2), CIELO_LLUVIA = new THREE.Color(0x7f8b97);
const SUELO_SECO = new THREE.Color(0xffffff), SUELO_MOJADO = new THREE.Color(0x8f98a3);
const ROPA = [0xd9463e, 0xf2b632, 0x3fa46a, 0x8a5cd6, 0xf28a3c, 0xe8e8e8, 0x2f6fd0, 0xd65c9a, 0x3bb7b0];
const PANTALONES = [0x1f2f52, 0x3a3a3a, 0x5a4632, 0x2c4a3a, 0x6b7280, 0xe6c9d8, 0xd9d2c0];
const PIELES = [0x7a4526, 0x9c6238, 0xb9794a, 0x5e3620, 0xc98a5e];
const CARROS = [0xf2c230, 0xd8dde3, 0xf2c230, 0x2b2f36, 0xb3261e, 0xf2c230, 0x1f5fbf, 0x8a8f96, 0xf2c230, 0xffffff, 0x2e7d4f];
const BUSES = [0x1976d2, 0x1976d2, 0xd32f2f, 0x1565c0, 0x2e9e5b];
let sol = null;
let modeloPalmera = null; // partes de la palmera modelada en Blender [{geometria, material}]
let cargaPalmera = null;
const modelosVehiculo = { carro: null, bus: null };   // partes de cada vehículo modelado en Blender
let cargaVehiculos = null;
const COLOR_TAXI = 0xf2c230;
const modelosCalle = { semaforo: null, poste: null };  // semáforo y poste de luz modelados en Blender
let cargaCalle = null;
let pasosCebra = [];       // pasos pintados {x, z, ux, uz, ancho, nodo}: (ux, uz) apunta hacia fuera del cruce
let semaforos = [];        // {x, z, ux, uz, ancho, nodo, grupo, estado}
let lucesSemaforo = null;  // mallas de las luces {r, a, v}
let focos = null, halos = null;
let ultimoSemaforo = 0;
const LUCES = {
  r: [new THREE.Color(0xff2a1f), new THREE.Color(0x3a0c0a)],
  a: [new THREE.Color(0xffc21a), new THREE.Color(0x3a2d08)],
  v: [new THREE.Color(0x2bea74), new THREE.Color(0x08301a)],
};
const FOCO_APAGADO = new THREE.Color(0x8b8f94), FOCO_ENCENDIDO = new THREE.Color(0xfff0c0);
let refugios = [];         // zonas seguras {x, z, nombre, motivo}
let flechaRefugio = null;  // flecha que flota sobre la persona y apunta al refugio más cercano
let refugioCerca = null;   // {refugio, distancia, aSalvo}
const ALTO_REFUGIO = 2.2;  // la plataforma queda por encima del nivel máximo de agua (2 m)
const RADIO_REFUGIO = 9, RADIO_SECO = 5.5;
const VERDE_REFUGIO = 0x21c46b;
const USOS_REFUGIO = {
  school: "Unidad educativa", college: "Instituto", university: "Universidad", hospital: "Hospital", clinic: "Centro de salud",
  place_of_worship: "Iglesia", townhall: "Municipio", community_centre: "Casa comunal", fire_station: "Bomberos",
  police: "Policía", public_building: "Edificio público", church: "Iglesia", cathedral: "Catedral", civic: "Edificio público",
  public: "Edificio público", government: "Edificio público", sports_centre: "Coliseo",
};
let minimapa = null;       // lienzo con las calles y los edificios vistos desde arriba
let ultimoMinimapa = 0;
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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  contenedor.appendChild(renderer.domElement);
  escena = new THREE.Scene();
  escena.background = new THREE.Color(0xbfdcf2);
  escena.fog = new THREE.Fog(0xbfdcf2, 900, 3400);
  camara = new THREE.PerspectiveCamera(62, 1, 0.3, 3000);
  camara.rotation.order = "YXZ";
  luzCielo = new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.05);
  escena.add(luzCielo);
  sol = new THREE.DirectionalLight(0xfff1d6, 1.55);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.15;
  escena.add(sol, sol.target);
  grupo = new THREE.Group();
  escena.add(grupo);
  // modelo humano animado (CC BY 4.0, ver assets/modelos/CREDITOS.md); si no carga se usan figuras de piezas
  cargaModelo = new GLTFLoader().loadAsync("assets/modelos/persona.glb").then((gltf) => {
    // la estatura se mide con el esqueleto: de los pies a la coronilla
    gltf.scene.updateMatrixWorld(true);
    let bajo = Infinity, alto = -Infinity;
    const punto = new THREE.Vector3();
    gltf.scene.traverse((o) => {
      if (!o.isBone) return;
      o.getWorldPosition(punto);
      if (punto.y < bajo) bajo = punto.y;
      if (punto.y > alto) alto = punto.y;
    });
    const escala = ALTURA_PERSONA / ((alto - bajo) * 1.04);
    const clip = (nombre) => gltf.animations.find((a) => a.name === nombre);
    modeloPersona = { escena: gltf.scene, caminar: clip("Walking"), reposo: clip("Idle"), escala, base: -bajo * escala };
    if (!modeloPersona.caminar || !modeloPersona.reposo) modeloPersona = null;
  }).catch(() => { modeloPersona = null; });
  cargaPalmera = new GLTFLoader().loadAsync("assets/modelos/palmera.glb").then((gltf) => {
    const partes = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geometria = o.geometry.clone();
      geometria.applyMatrix4(o.matrixWorld);
      partes.push({ geometria, material: new THREE.MeshLambertMaterial({ vertexColors: true, side: o.material.side }) });
    });
    modeloPalmera = partes.length ? partes : null;
  }).catch(() => { modeloPalmera = null; });
  // carro y bus modelados en Blender: cada parte conserva su material; la carrocería se pinta por vehículo
  const leerVehiculo = (clave) => new GLTFLoader().loadAsync(`assets/modelos/${clave}.glb`).then((gltf) => {
    const partes = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geometria = o.geometry.clone();
      geometria.applyMatrix4(o.matrixWorld);
      const nombre = o.material.name;
      const luz = ["LuzDelantera", "LuzTrasera", "Letrero"].includes(nombre);
      const material = luz ? new THREE.MeshBasicMaterial({ color: o.material.color })
        : new THREE.MeshLambertMaterial({ color: o.material.color });
      let letrero = false;
      for (let padre = o; padre; padre = padre.parent) if (padre.name.startsWith("letrero_taxi")) letrero = true;
      partes.push({ geometria, material, carroceria: nombre === "Carroceria", letrero, sombra: !luz });
    });
    modelosVehiculo[clave] = partes.length ? partes : null;
  }).catch(() => { modelosVehiculo[clave] = null; });
  cargaVehiculos = Promise.all([leerVehiculo("carro"), leerVehiculo("bus")]);
  const leerCalle = (clave) => new GLTFLoader().loadAsync(`assets/modelos/${clave}.glb`).then((gltf) => {
    const partes = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geometria = o.geometry.clone();
      geometria.applyMatrix4(o.matrixWorld);
      partes.push({ geometria, nombre: o.material.name, color: o.material.color.clone() });
    });
    modelosCalle[clave] = partes.length ? partes : null;
  }).catch(() => { modelosCalle[clave] = null; });
  cargaCalle = Promise.all([leerCalle("semaforo"), leerCalle("poste")]);
  vida = new THREE.Group();
  escena.add(vida);
  gotas = crearGotas();
  escena.add(gotas);
  flechaRefugio = crearFlechaRefugio();
  escena.add(flechaRefugio);
  conectarControles();
  new ResizeObserver(ajustarTamano).observe(contenedor);
  ajustarTamano();
}

// ---------------------------------------------------------------- personaje
// Figura sencilla hecha con piezas: se anima moviendo caderas, rodillas, hombros y codos
function crearPersonaje(colores = {}) {
  if (modeloPersona) return crearPersonaModelo(colores);
  const material = (color) => new THREE.MeshLambertMaterial({ color });
  const piel = material(colores.piel ?? 0xc58c62), camisa = material(colores.camisa ?? 0x2f9bdc);
  const pantalon = material(colores.pantalon ?? 0x1f2f52);
  const zapato = material(0xf4f4f4), pelo = material(colores.pelo ?? 0x1c1410);
  const pieza = (geometria, mat, x = 0, y = 0, z = 0) => {
    const malla = new THREE.Mesh(geometria, mat);
    malla.position.set(x, y, z);
    malla.castShadow = true;
    return malla;
  };
  const capsula = (radio, largo) => new THREE.CapsuleGeometry(radio, largo, 4, 10);
  const grupo = new THREE.Group();
  const cuerpo = new THREE.Group();
  grupo.add(cuerpo);

  const torso = pieza(capsula(0.2, 0.3), camisa, 0, 1.2, 0);
  torso.scale.set(1.08, 1, 0.66);
  const cadera = pieza(capsula(0.17, 0.1), pantalon, 0, 0.9, 0);
  cadera.scale.set(1.15, 1, 0.72);
  cadera.rotation.z = Math.PI / 2;
  const cuello = pieza(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), piel, 0, 1.5, 0);
  const cabeza = pieza(new THREE.SphereGeometry(0.125, 18, 14), piel, 0, 1.64, 0);
  cabeza.scale.set(0.94, 1.1, 1);
  const cabello = pieza(new THREE.SphereGeometry(0.133, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), pelo, 0, 1.655, -0.012);
  cabello.scale.set(0.96, 1.12, 1.04);
  cuerpo.add(torso, cadera, cuello, cabeza, cabello);

  const piernas = [], rodillas = [], brazos = [], codos = [];
  for (const lado of [-1, 1]) {
    const pierna = new THREE.Group();
    pierna.position.set(lado * 0.105, 0.9, 0);
    pierna.add(pieza(capsula(0.082, 0.3), pantalon, 0, -0.22, 0));
    const rodilla = new THREE.Group();
    rodilla.position.y = -0.44;
    rodilla.add(pieza(capsula(0.07, 0.3), pantalon, 0, -0.2, 0));
    const pie = pieza(new THREE.BoxGeometry(0.11, 0.075, 0.27), zapato, 0, -0.42, 0.055);
    rodilla.add(pie);
    pierna.add(rodilla);
    cuerpo.add(pierna);
    piernas.push(pierna); rodillas.push(rodilla);

    const brazo = new THREE.Group();
    brazo.position.set(lado * 0.285, 1.42, 0);
    brazo.rotation.z = lado * 0.07;
    brazo.add(pieza(capsula(0.062, 0.17), camisa, 0, -0.13, 0));
    const codo = new THREE.Group();
    codo.position.y = -0.29;
    codo.add(pieza(capsula(0.05, 0.19), piel, 0, -0.13, 0));
    codo.add(pieza(new THREE.SphereGeometry(0.058, 10, 8), piel, 0, -0.3, 0));
    brazo.add(codo);
    cuerpo.add(brazo);
    brazos.push(brazo); codos.push(codo);
  }
  return { grupo, cuerpo, piernas, rodillas, brazos, codos };
}

// Persona con esqueleto: una copia del modelo con sus animaciones de reposo y de caminar.
// A los peatones se les cambia el color de la camiseta, el short, el cabello y la piel.
function crearPersonaModelo(colores) {
  const grupo = new THREE.Group(), cuerpo = new THREE.Group();
  const interior = clonarConEsqueleto(modeloPersona.escena);
  interior.scale.multiplyScalar(modeloPersona.escala);
  interior.position.y = modeloPersona.base;
  interior.rotation.y = GIRO_MODELO;
  const cambios = colores.camisa ? { "T-shirt": colores.camisa, short: colores.pantalon, hair: colores.pelo, skin: colores.piel } : {};
  interior.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false;
    const tono = cambios[o.material.name];
    if (tono !== undefined) { o.material = o.material.clone(); o.material.color.setHex(tono); }
  });
  cuerpo.add(interior);
  grupo.add(cuerpo);
  const mezclador = new THREE.AnimationMixer(interior);
  const caminar = mezclador.clipAction(modeloPersona.caminar);
  const reposo = mezclador.clipAction(modeloPersona.reposo);
  caminar.timeScale = 0;          // el paso lo marca la distancia recorrida, no el reloj
  reposo.time = Math.random() * modeloPersona.reposo.duration;
  caminar.play();
  reposo.play();
  return { grupo, cuerpo, mezclador, caminar, reposo, duracion: modeloPersona.caminar.duration };
}

function animarPersonaje(dt) {
  if (!personaje) return;
  const figura = personaje.grupo;
  figura.visible = modo === "pie" && !camaraPie.primera;
  figura.position.set(persona.x, persona.y, persona.z);
  girarHacia(figura, persona.rumbo, dt * 12);
  moverFigura(personaje, persona, dt);
}

// Gira un objeto hacia un rumbo por el lado más corto
function girarHacia(objeto, rumbo, cuanto) {
  let diferencia = rumbo - objeto.rotation.y;
  diferencia = Math.atan2(Math.sin(diferencia), Math.cos(diferencia));
  objeto.rotation.y += diferencia * Math.min(1, cuanto);
}

// Pose de una figura según su paso: fase del andar, cuánto se mueve, si corre y si está en el aire
function moverFigura(figura, paso, dt = 0.016) {
  if (figura.mezclador) {
    // el ciclo de caminar avanza con la distancia recorrida (los pies no patinan) y se mezcla
    // con la postura de reposo cuando la persona se detiene
    const vuelta = (paso.fase / (Math.PI * 2)) % 1;
    figura.caminar.time = (vuelta < 0 ? vuelta + 1 : vuelta) * figura.duracion;
    figura.caminar.setEffectiveWeight(paso.mov);
    figura.reposo.setEffectiveWeight(1 - paso.mov);
    figura.mezclador.update(dt);
    figura.cuerpo.rotation.x = 0.14 * paso.corre * paso.mov;
    return;
  }
  const { cuerpo, piernas, rodillas, brazos, codos } = figura;
  const m = paso.mov, c = paso.corre;
  const amplitud = (0.5 + 0.42 * c) * m;
  const vaiven = Math.sin(paso.fase) * amplitud;
  const enAire = paso.y > 0.02 ? 1 : 0;
  piernas[0].rotation.x = -vaiven - enAire * 0.35;
  piernas[1].rotation.x = vaiven + enAire * 0.25;
  rodillas[0].rotation.x = Math.max(0, Math.cos(paso.fase)) * amplitud * 1.35 + enAire * 0.7;
  rodillas[1].rotation.x = Math.max(0, -Math.cos(paso.fase)) * amplitud * 1.35 + enAire * 0.3;
  brazos[0].rotation.x = vaiven * 0.85 - enAire * 0.6;
  brazos[1].rotation.x = -vaiven * 0.85 - enAire * 0.6;
  const doblez = -(0.12 + 0.2 * m + 1.05 * c * m);
  codos[0].rotation.x = doblez;
  codos[1].rotation.x = doblez;
  const respiracion = Math.sin(performance.now() / 900) * 0.006 * (1 - m);
  cuerpo.position.y = Math.abs(Math.sin(paso.fase)) * (0.03 + 0.03 * c) * m + respiracion;
  cuerpo.rotation.x = (0.04 + 0.17 * c) * m;
  cuerpo.rotation.z = Math.sin(paso.fase) * 0.03 * m;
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
  refugios = [];
  refugioCerca = null;
  pasosCebra = [];
  semaforos = [];
  lucesSemaforo = focos = halos = null;
  agua = null;
  minimapa = null;
  vias = [];
  cruces = new Map();
  agentes = [];
  if (vida) {
    vida.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    vida.clear();
  }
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
  // dos vueltas por los servidores: a veces responden «ocupado» y al momento ya atienden
  for (const servidor of [...SERVIDORES, ...SERVIDORES]) {
    if (ultimoError) await new Promise((r) => setTimeout(r, 1200));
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

// Cada barrio descargado se guarda en el navegador: la segunda vez abre al instante y sin conexión
const ALMACEN = "tamya-ciudad-v1";
async function leerGuardado(clave) {
  try {
    const respuesta = await (await caches.open(ALMACEN)).match(`/ciudad-guardada/${clave}`);
    return respuesta ? await respuesta.json() : null;
  } catch { return null; }
}
async function guardarDescarga(clave, elementos) {
  try {
    const cuerpo = JSON.stringify(elementos.map((e) => ({ type: e.type, id: e.id, tags: e.tags, geometry: e.geometry })));
    await (await caches.open(ALMACEN)).put(`/ciudad-guardada/${clave}`, new Response(cuerpo, { headers: { "Content-Type": "application/json" } }));
  } catch { /* sin almacenamiento: se descarga cada vez */ }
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
  suelo.receiveShadow = true;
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

// Fachada: una ventana con marco, persiana y repisa por tramo de pared y por piso.
// El dibujo es en grises claros para que el color lo dé cada edificio.
function texturaVentanas() {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 128;
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#dcdcdc";            // cornisa entre pisos
  ctx.fillRect(0, 0, 128, 7);
  ctx.fillStyle = "#f3f3f3";
  ctx.fillRect(0, 7, 128, 2);
  ctx.fillStyle = "#fafafa";            // marco
  ctx.fillRect(34, 28, 60, 62);
  ctx.fillStyle = "#39485a";            // vidrio
  ctx.fillRect(39, 33, 50, 52);
  ctx.fillStyle = "#6f879e";            // reflejo
  ctx.fillRect(41, 35, 21, 48);
  ctx.fillStyle = "#fafafa";            // parteluz
  ctx.fillRect(62, 33, 4, 52);
  ctx.fillStyle = "#4d5d70";            // persiana
  for (let y = 37; y < 58; y += 5) ctx.fillRect(67, y, 21, 2);
  ctx.fillStyle = "#cfcfcf";            // repisa
  ctx.fillRect(30, 90, 68, 6);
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
    techo.setHex(TECHOS[(e.id >> 3) % TECHOS.length]);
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
    const uso = USOS_REFUGIO[e.tags.amenity] ?? USOS_REFUGIO[e.tags.building] ?? USOS_REFUGIO[e.tags.leisure] ?? null;
    huellas.push({ puntos, minX, maxX, minZ, maxZ, altura: Math.min(altura, 120), uso, nombre: e.tags.name ?? null });
  }
  if (!posiciones.length) return;
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
  geometria.setAttribute("normal", new THREE.Float32BufferAttribute(normales, 3));
  geometria.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
  geometria.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  const paredes = new THREE.Mesh(geometria, new THREE.MeshLambertMaterial({ vertexColors: true, map: texturaVentanas() }));
  paredes.castShadow = true;
  paredes.receiveShadow = true;
  grupo.add(paredes);
  const geoTechos = new THREE.BufferGeometry();
  geoTechos.setAttribute("position", new THREE.Float32BufferAttribute(techos, 3));
  geoTechos.setAttribute("normal", new THREE.Float32BufferAttribute(normalesTecho, 3));
  geoTechos.setAttribute("color", new THREE.Float32BufferAttribute(coloresTecho, 3));
  const mallaTechos = new THREE.Mesh(geoTechos, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mallaTechos.castShadow = true;
  grupo.add(mallaTechos);
}

// ---------------------------------------------------------------- palmeras y pasos cebra
// Palmeras a los dos lados de las avenidas (y, si hay pocas avenidas, de las calles de barrio)
function construirPalmeras() {
  if (!modeloPalmera) return;
  const sitios = [];
  const sembrar = (anchoMinimo, separacion) => {
    for (const v of vias) {
      if (!v.carro || v.ancho < anchoMinimo) continue;
      let falta = 5 + Math.random() * separacion;
      for (let i = 0; i < v.puntos.length - 1; i++) {
        const [x1, z1] = v.puntos[i], [x2, z2] = v.puntos[i + 1];
        const largo = Math.hypot(x2 - x1, z2 - z1);
        if (!largo) continue;
        const ux = (x2 - x1) / largo, uz = (z2 - z1) / largo;
        for (; falta < largo; falta += separacion * (0.85 + Math.random() * 0.3)) {
          for (const lado of [1, -1]) {
            const fuera = (v.ancho / 2 + 2.1) * lado;
            const x = x1 + ux * falta - uz * fuera, z = z1 + uz * falta + ux * fuera;
            if (!enSuelo(x, z) || dentroDeEdificio(x, z) || distanciaAVia(x, z) < 1.3) continue;
            if (refugios.some((r) => Math.hypot(r.x - x, r.z - z) < RADIO_REFUGIO + 2)) continue;
            if (sitios.some((s) => Math.hypot(s[0] - x, s[1] - z) < 7)) continue;
            if (pasosCebra.some((c) => Math.hypot(c.x - x, c.z - z) < c.ancho / 2 + 5)) continue;
            sitios.push([x, z]);
          }
        }
        falta -= largo;
      }
    }
  };
  sembrar(8, 22);
  if (sitios.length < 50) sembrar(6, 34);
  // con demasiadas se queda una muestra repartida
  const tope = 150;
  const elegidos = sitios.length > tope ? sitios.filter((_, n) => Math.floor((n * tope) / sitios.length) !== Math.floor(((n - 1) * tope) / sitios.length)) : sitios;
  if (!elegidos.length) return;
  const matriz = new THREE.Matrix4(), giro = new THREE.Quaternion(), arriba = new THREE.Vector3(0, 1, 0);
  const matrices = elegidos.map(([x, z]) => {
    const escala = 0.82 + Math.random() * 0.45;
    giro.setFromAxisAngle(arriba, Math.random() * Math.PI * 2);
    return matriz.compose(new THREE.Vector3(x, 0, z), giro, new THREE.Vector3(escala, escala * (0.92 + Math.random() * 0.2), escala)).clone();
  });
  for (const parte of modeloPalmera) {
    const palmeras = new THREE.InstancedMesh(parte.geometria.clone(), parte.material.clone(), matrices.length);
    matrices.forEach((m, n) => palmeras.setMatrixAt(n, m));
    palmeras.instanceMatrix.needsUpdate = true;
    palmeras.computeBoundingSphere();
    palmeras.castShadow = true;
    palmeras.name = "palmeras";
    grupo.add(palmeras);
  }
}

// Pasos cebra en las bocacalles: franjas blancas a lo ancho de cada calle que llega a un cruce
function construirCebras() {
  const nodos = new Map();
  vias.forEach((v, n) => {
    if (!v.carro) return;
    v.puntos.forEach((q, i) => {
      const clave = claveCruce(q);
      if (!nodos.has(clave)) nodos.set(clave, { q, brazos: [] });
      const nodo = nodos.get(clave);
      if (i > 0) nodo.brazos.push({ via: n, i, paso: -1 });
      if (i < v.puntos.length - 1) nodo.brazos.push({ via: n, i, paso: 1 });
    });
  });
  const posiciones = [], hechos = [], pintados = [];
  const FRANJA = 0.5, LARGO = 3;
  for (const { q, brazos } of nodos.values()) {
    if (brazos.length < 3 || hechos.length >= 160) continue;
    if (hechos.some((h) => Math.hypot(h[0] - q[0], h[1] - q[1]) < 16)) continue;
    hechos.push(q);
    const retiro = Math.max(...brazos.map((b) => vias[b.via].ancho)) / 2 + 1.6;
    for (const brazo of brazos) {
      const via = vias[brazo.via];
      if (via.ancho < 6) continue;
      // avanza por la calle hasta salir del cruce
      let resto = retiro, i = brazo.i, centro = null, ux = 0, uz = 0;
      while (i + brazo.paso >= 0 && i + brazo.paso < via.puntos.length) {
        const A = via.puntos[i], B = via.puntos[i + brazo.paso];
        const largo = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (largo > resto + LARGO) {
          ux = (B[0] - A[0]) / largo; uz = (B[1] - A[1]) / largo;
          centro = [A[0] + ux * (resto + LARGO / 2), A[1] + uz * (resto + LARGO / 2)];
          break;
        }
        resto -= largo;
        i += brazo.paso;
        if (resto < -LARGO) break;
      }
      if (!centro || !enSuelo(centro[0], centro[1])) continue;
      // en rotondas y cruces dobles no se enciman dos pasos
      if (pintados.some((c) => Math.hypot(c[0] - centro[0], c[1] - centro[1]) < 7)) continue;
      pintados.push(centro);
      pasosCebra.push({ x: centro[0], z: centro[1], ux, uz, ancho: via.ancho, nodo: hechos.length - 1 });
      const mitad = via.ancho / 2 - 0.35;
      for (let d = -mitad; d + FRANJA <= mitad; d += FRANJA * 2) {
        // cada franja va a lo largo de la calle; se reparten a lo ancho
        const esquina = (lado, largo) => [centro[0] - uz * lado + ux * largo, 0.115, centro[1] + ux * lado + uz * largo];
        const a = esquina(d, -LARGO / 2), b = esquina(d + FRANJA, -LARGO / 2);
        const c = esquina(d + FRANJA, LARGO / 2), e = esquina(d, LARGO / 2);
        posiciones.push(...a, ...b, ...c, ...a, ...c, ...e);
      }
    }
  }
  if (!posiciones.length) return;
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
  const normales = new Float32Array(posiciones.length);
  for (let n = 1; n < normales.length; n += 3) normales[n] = 1;
  geometria.setAttribute("normal", new THREE.BufferAttribute(normales, 3));
  const cebras = new THREE.Mesh(geometria, new THREE.MeshLambertMaterial({
    color: 0xf3f3ee, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  cebras.receiveShadow = true;
  cebras.name = "cebras";
  grupo.add(cebras);
}

// Semáforos en los cruces de las avenidas y postes de luz en todos los cruces con paso cebra
function construirMobiliario() {
  if (!pasosCebra.length) return;
  const matriz = new THREE.Matrix4(), giro = new THREE.Quaternion(), arriba = new THREE.Vector3(0, 1, 0), uno = new THREE.Vector3(1, 1, 1);
  const colocar = (x, z, angulo) => {
    giro.setFromAxisAngle(arriba, angulo);
    return matriz.compose(new THREE.Vector3(x, 0, z), giro, uno).clone();
  };
  const sembrar = (partes, matrices, material) => partes.map((parte) => {
    const malla = new THREE.InstancedMesh(parte.geometria.clone(), material(parte), matrices.length);
    matrices.forEach((m, n) => malla.setMatrixAt(n, m));
    malla.instanceMatrix.needsUpdate = true;
    malla.computeBoundingSphere();
    malla.userData.parte = parte.nombre;
    grupo.add(malla);
    return malla;
  });

  // semáforos: en los cruces donde llega una avenida, hasta 36 cruces
  if (modelosCalle.semaforo) {
    const conAvenida = [...new Set(pasosCebra.filter((p) => p.ancho >= 8).map((p) => p.nodo))].slice(0, 36);
    const matrices = [];
    for (const nodo of conAvenida) {
      const brazos = pasosCebra.filter((p) => p.nodo === nodo);
      const referencia = Math.atan2(brazos[0].ux, brazos[0].uz);
      for (const p of brazos) {
        // las calles casi paralelas a la primera comparten turno; las que la cruzan tienen el otro
        let dif = Math.abs(Math.atan2(p.ux, p.uz) - referencia) % Math.PI;
        if (dif > Math.PI / 2) dif = Math.PI - dif;
        // el poste va a la derecha de quien llega al cruce, con el brazo sobre su carril
        let fuera = p.ancho / 2 + 0.9;
        if (dentroDeEdificio(p.x + p.uz * fuera, p.z - p.ux * fuera)) fuera = p.ancho / 2 + 0.2;
        matrices.push(colocar(p.x + p.uz * fuera, p.z - p.ux * fuera, Math.atan2(p.ux, p.uz)));
        semaforos.push({ ...p, grupo: dif < Math.PI / 4 ? 0 : 1, estado: "r" });
      }
    }
    if (matrices.length) {
      const mallas = sembrar(modelosCalle.semaforo, matrices, (parte) => (parte.nombre.startsWith("Luz")
        ? new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })
        : new THREE.MeshLambertMaterial({ color: parte.color })));
      const luz = (nombre) => mallas.find((m) => m.userData.parte === nombre);
      lucesSemaforo = { r: luz("LuzRoja"), a: luz("LuzAmarilla"), v: luz("LuzVerde") };
      // solo el poste da sombra: las cajas y las luces son pequeñas
      mallas.forEach((m) => { m.castShadow = m.userData.parte === "Poste"; });
      ultimoSemaforo = 0;
    }
  }

  // postes de luz: al otro lado de la calle, con la luminaria sobre la calzada
  if (modelosCalle.poste) {
    const matrices = [], luces = [];
    for (const p of pasosCebra) {
      if (matrices.length >= 220) break;
      const fuera = p.ancho / 2 + 1.0;
      const x = p.x - p.uz * fuera + p.ux * 2.4, z = p.z + p.ux * fuera + p.uz * 2.4;
      if (!enSuelo(x, z) || dentroDeEdificio(x, z)) continue;
      matrices.push(colocar(x, z, Math.atan2(p.ux, p.uz) + Math.PI));
      luces.push([x + p.uz * 2.25, z - p.ux * 2.25]);
    }
    if (matrices.length) {
      const foco = new THREE.MeshBasicMaterial({ color: FOCO_APAGADO.clone(), fog: false });
      const mallas = sembrar(modelosCalle.poste, matrices, (parte) => (parte.nombre === "Foco" ? foco
        : new THREE.MeshLambertMaterial({ color: parte.color })));
      mallas.forEach((m) => { m.castShadow = m.userData.parte === "Poste"; });
      focos = foco;
      // charco de luz en el suelo bajo cada luminaria: se ve cuando oscurece con la lluvia
      const disco = new THREE.CircleGeometry(7.5, 28);
      disco.rotateX(-Math.PI / 2);
      halos = new THREE.InstancedMesh(disco, new THREE.MeshBasicMaterial({
        color: 0xffdf9a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      }), luces.length);
      luces.forEach(([x, z], n) => halos.setMatrixAt(n, matriz.makeTranslation(x, 0.14, z)));
      halos.instanceMatrix.needsUpdate = true;
      halos.computeBoundingSphere();
      halos.visible = false;
      grupo.add(halos);
    }
  }
}

// Turnos del semáforo: 10 s en verde, 3 s en amarillo y 13 s en rojo; cada cruce empieza en un momento distinto
function avanzarSemaforos(ahora) {
  if (!lucesSemaforo || ahora - ultimoSemaforo < 200) return;
  ultimoSemaforo = ahora;
  semaforos.forEach((s, n) => {
    const t = (ahora / 1000 + s.nodo * 7 + s.grupo * 13) % 26;
    s.estado = t < 10 ? "v" : t < 13 ? "a" : "r";
    for (const clave of ["r", "a", "v"]) lucesSemaforo[clave]?.setColorAt(n, LUCES[clave][s.estado === clave ? 0 : 1]);
  });
  for (const clave of ["r", "a", "v"]) {
    if (lucesSemaforo[clave]?.instanceColor) lucesSemaforo[clave].instanceColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- refugios
// Zonas seguras: junto a edificios de dos o más pisos (se prefieren escuelas, iglesias, hospitales y
// edificios públicos) se levanta una plataforma que queda seca aunque suba el agua.
function distanciaAVia(x, z) {
  let menor = Infinity;
  for (const v of vias) {
    if (!v.carro) continue;
    for (const q of v.puntos) {
      const d = Math.hypot(q[0] - x, q[1] - z) - v.ancho / 2;
      if (d < menor) menor = d;
    }
  }
  return menor;
}

function lugarLibre(h) {
  const cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2;
  const margen = RADIO_REFUGIO + 4;
  let mejor = null;
  for (let k = 0; k < 12; k++) {
    const ux = Math.cos((k * Math.PI) / 6), uz = Math.sin((k * Math.PI) / 6);
    for (let t = 4; t <= 70; t += 2) {
      const x = cx + ux * t, z = cz + uz * t;
      if (x < limites.oeste + margen || x > limites.este - margen || z < limites.norte + margen || z > limites.sur - margen) break;
      let libre = !dentroDeEdificio(x, z);
      for (let a = 0; libre && a < 8; a++) {
        libre = !dentroDeEdificio(x + Math.cos((a * Math.PI) / 4) * RADIO_SECO, z + Math.sin((a * Math.PI) / 4) * RADIO_SECO);
      }
      if (!libre) continue;
      // mejor fuera de la calzada, pero cerca de una calle para poder llegar
      const aVia = distanciaAVia(x, z);
      const puntaje = (aVia >= RADIO_REFUGIO - 2 ? 0 : 60) + Math.max(0, aVia - 25) + t * 0.5;
      if (!mejor || puntaje < mejor.puntaje) mejor = { x, z, puntaje };
      break;
    }
  }
  return mejor;
}

function texturaLetrero(titulo, detalle) {
  const lienzo = document.createElement("canvas");
  lienzo.width = 512; lienzo.height = 192;
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#0f8f4b";
  ctx.beginPath();
  ctx.roundRect(4, 4, 504, 184, 28);
  ctx.fill();
  ctx.lineWidth = 8; ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "800 74px Inter, Segoe UI, Arial, sans-serif";
  ctx.fillText(titulo, 256, 92);
  ctx.font = "600 34px Inter, Segoe UI, Arial, sans-serif";
  ctx.fillText(detalle.length > 26 ? `${detalle.slice(0, 25)}…` : detalle, 256, 150);
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

function construirRefugios() {
  refugios = [];
  const candidatos = huellas
    .map((h) => ({ h, area: (h.maxX - h.minX) * (h.maxZ - h.minZ) }))
    .filter(({ h, area }) => h.altura >= ALTO_PISO * 2 - 0.2 && area >= 120 && area <= 12000)
    .map(({ h, area }) => ({ h, puntaje: (h.uso ? 1000 : 0) + Math.min(h.altura, 30) * 10 + Math.sqrt(area) }))
    .sort((a, b) => b.puntaje - a.puntaje);
  for (const { h } of candidatos) {
    if (refugios.length >= 6) break;
    const cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2;
    if (refugios.some((r) => Math.hypot(r.cx - cx, r.cz - cz) < 170)) continue;
    const lugar = lugarLibre(h);
    if (!lugar) continue;
    const pisos = Math.max(2, Math.round(h.altura / ALTO_PISO));
    const nombre = h.nombre ?? h.uso ?? `Edificio de ${pisos} pisos`;
    refugios.push({ x: lugar.x, z: lugar.z, cx, cz, nombre, motivo: h.uso ? `${h.uso} de ${pisos} pisos` : `${pisos} pisos de altura`, huella: h });

    const plataforma = new THREE.Mesh(
      new THREE.CylinderGeometry(RADIO_SECO, RADIO_REFUGIO, ALTO_REFUGIO, 40),
      new THREE.MeshLambertMaterial({ color: VERDE_REFUGIO }),
    );
    plataforma.position.set(lugar.x, ALTO_REFUGIO / 2, lugar.z);
    plataforma.castShadow = plataforma.receiveShadow = true;
    grupo.add(plataforma);
    const borde = new THREE.Mesh(
      new THREE.RingGeometry(RADIO_SECO - 0.7, RADIO_SECO - 0.15, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    borde.rotation.x = -Math.PI / 2;
    borde.position.set(lugar.x, ALTO_REFUGIO + 0.03, lugar.z);
    grupo.add(borde);
    const faro = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 110, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x4dff9a, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    faro.position.set(lugar.x, ALTO_REFUGIO + 55, lugar.z);
    grupo.add(faro);
    const letrero = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaLetrero("REFUGIO", nombre), depthWrite: false, fog: false }));
    letrero.scale.set(13, 4.9, 1);
    letrero.position.set(lugar.x, ALTO_REFUGIO + 6.2, lugar.z);
    grupo.add(letrero);
    // techo del edificio seguro pintado de verde, para reconocerlo desde arriba
    const techo = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape(h.puntos.map(([x, z]) => new THREE.Vector2(x, -z)))),
      new THREE.MeshBasicMaterial({ color: VERDE_REFUGIO, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    );
    techo.rotation.x = -Math.PI / 2;
    techo.position.y = h.altura + 0.25;
    grupo.add(techo);
  }
}

// Altura del piso bajo un punto: 0 en la calle; sube por la rampa hasta lo alto del refugio
function alturaPiso(x, z) {
  for (const r of refugios) {
    const d = Math.hypot(r.x - x, r.z - z);
    if (d < RADIO_REFUGIO) return ALTO_REFUGIO * Math.min(1, (RADIO_REFUGIO - d) / (RADIO_REFUGIO - RADIO_SECO));
  }
  return 0;
}

function crearFlechaRefugio() {
  const forma = new THREE.Shape();
  forma.moveTo(0, 0.9); forma.lineTo(0.55, 0.1); forma.lineTo(0.2, 0.1); forma.lineTo(0.2, -0.7);
  forma.lineTo(-0.2, -0.7); forma.lineTo(-0.2, 0.1); forma.lineTo(-0.55, 0.1); forma.closePath();
  const geometria = new THREE.ShapeGeometry(forma);
  geometria.rotateX(Math.PI / 2);     // acostada, con la punta hacia +Z
  const flecha = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({ color: 0x35f08a, side: THREE.DoubleSide, fog: false }));
  flecha.visible = false;
  return flecha;
}

function seguirRefugio(ahora) {
  let mejor = null, distancia = Infinity;
  for (const r of refugios) {
    const d = Math.hypot(r.x - persona.x, r.z - persona.z);
    if (d < distancia) { distancia = d; mejor = r; }
  }
  const caja = $("#ciudad-refugio");
  const visible = modo === "pie" && !!mejor;
  caja.hidden = !visible;
  flechaRefugio.visible = false;
  if (!visible) { refugioCerca = null; return; }
  const aSalvo = distancia <= RADIO_SECO + 0.4;
  refugioCerca = { refugio: mejor, distancia, aSalvo };
  if (!aSalvo && !camaraPie.primera) {
    flechaRefugio.visible = true;
    flechaRefugio.position.set(persona.x, persona.y + 2.55 + Math.sin(ahora / 260) * 0.08, persona.z);
    flechaRefugio.rotation.y = Math.atan2(mejor.x - persona.x, mejor.z - persona.z);
  }
  const peligro = nivelAgua >= 0.25 || lluvia.activa;
  caja.classList.toggle("a-salvo", aSalvo);
  caja.classList.toggle("urgente", !aSalvo && peligro);
  $("#ciudad-refugio-titulo").textContent = aSalvo ? "A salvo en el refugio" : peligro ? "Vaya al refugio" : "Refugio más cercano";
  $("#ciudad-refugio-nombre").textContent = mejor.nombre;
  $("#ciudad-refugio-distancia").textContent = aSalvo
    ? `Aquí el agua no llega · ${mejor.motivo}`
    : `A ${numero(Math.round(Math.max(0, distancia - RADIO_SECO)))} m · siga la flecha verde`;
}

// Plano de las calles y los edificios para el minimapa
function construirMinimapa(calles, aMetros) {
  const lado = 1024;
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = lado;
  const ctx = lienzo.getContext("2d");
  const escala = lado / (limites.este - limites.oeste);
  const px = (x) => (x - limites.oeste) * escala, py = (z) => (z - limites.norte) * escala;
  ctx.fillStyle = "#16212e";
  ctx.fillRect(0, 0, lado, lado);
  ctx.fillStyle = "#2b3a4c";
  for (const h of huellas) {
    ctx.beginPath();
    h.puntos.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), py(z)) : ctx.moveTo(px(x), py(z))));
    ctx.closePath();
    ctx.fill();
  }
  ctx.lineCap = ctx.lineJoin = "round";
  for (const c of calles) {
    const ancho = ANCHOS[c.tags.highway] ?? 5;
    ctx.strokeStyle = ancho >= 9 ? "#f3d489" : "#e8eef5";
    ctx.lineWidth = Math.max(1.6, ancho * escala * 0.9);
    ctx.beginPath();
    c.geometry.forEach((q, i) => {
      const [x, z] = aMetros(q.lon, q.lat);
      if (i) ctx.lineTo(px(x), py(z)); else ctx.moveTo(px(x), py(z));
    });
    ctx.stroke();
  }
  for (const r of refugios) {
    ctx.fillStyle = "#21c46b";
    ctx.beginPath();
    r.huella.puntos.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), py(z)) : ctx.moveTo(px(x), py(z))));
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px(r.x), py(r.z), RADIO_REFUGIO * escala, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  }
  minimapa = { lienzo, escala };
}

function pintarMinimapa(ahora) {
  if (!minimapa || modo !== "pie" || ahora - ultimoMinimapa < 90) return;
  ultimoMinimapa = ahora;
  const destino = $("#ciudad-minimapa");
  const ctx = destino.getContext("2d");
  const lado = destino.width, radio = 120 * minimapa.escala;   // 120 m alrededor
  const cx = (persona.x - limites.oeste) * minimapa.escala, cy = (persona.z - limites.norte) * minimapa.escala;
  ctx.save();
  ctx.clearRect(0, 0, lado, lado);
  ctx.beginPath();
  ctx.arc(lado / 2, lado / 2, lado / 2 - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#16212e";
  ctx.fillRect(0, 0, lado, lado);
  ctx.drawImage(minimapa.lienzo, cx - radio, cy - radio, radio * 2, radio * 2, 0, 0, lado, lado);
  const porMetro = lado / 240;
  let cercanos = 0;
  for (const a of agentes) {
    const mx = lado / 2 + (a.x - persona.x) * porMetro, my = lado / 2 + (a.z - persona.z) * porMetro;
    if (mx < 0 || my < 0 || mx > lado || my > lado) continue;
    cercanos++;
    ctx.fillStyle = a.tipo === "peaton" ? "#7fd3ff" : a.tipo === "bus" ? "#ff9f43" : "#ffe066";
    ctx.beginPath();
    ctx.arc(mx, my, a.tipo === "peaton" ? 2 : a.tipo === "bus" ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  destino.dataset.cercanos = cercanos;
  if (refugioCerca && !refugioCerca.aSalvo) {
    const r = refugioCerca.refugio;
    const dx = (r.x - persona.x) * porMetro, dy = (r.z - persona.z) * porMetro;
    const largo = Math.hypot(dx, dy), tope = lado / 2 - 13;
    if (largo > tope) {
      ctx.save();
      ctx.translate(lado / 2 + (dx / largo) * tope, lado / 2 + (dy / largo) * tope);
      ctx.rotate(Math.atan2(dy, dx) + Math.PI / 2);
      ctx.fillStyle = "#35f08a"; ctx.strokeStyle = "#0b1728"; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.lineTo(7, 6); ctx.lineTo(-7, 6);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.translate(lado / 2, lado / 2);
  ctx.rotate(Math.atan2(Math.sin(persona.rumbo), -Math.cos(persona.rumbo)));
  ctx.fillStyle = "#ff5a4d";
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

const ANCHOS = {
  motorway: 12, trunk: 11, primary: 10, secondary: 9, tertiary: 8, residential: 6.5,
  unclassified: 6, living_street: 5, service: 4, pedestrian: 4, footway: 1.8, path: 1.5, steps: 1.5, cycleway: 2,
};

const PARA_CARROS = new Set([
  "motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street",
  "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
]);
const claveCruce = (q) => `${Math.round(q[0])},${Math.round(q[1])}`;

const enSuelo = (x, z) => x > limites.oeste && x < limites.este && z > limites.norte && z < limites.sur;

function construirCalles(calles, aMetros) {
  const posiciones = [], rayas = [];
  for (const c of calles) {
    const mitad = (ANCHOS[c.tags.highway] ?? 5) / 2;
    const p = c.geometry.map((q) => aMetros(q.lon, q.lat));
    // tramos seguidos dentro del barrio: por ellos circulan los peatones y los vehículos
    let tramo = [];
    const cerrar = () => {
      if (tramo.length > 1) vias.push({ puntos: tramo, tipo: c.tags.highway, ancho: mitad * 2, carro: PARA_CARROS.has(c.tags.highway) });
      tramo = [];
    };
    for (const q of p) { if (enSuelo(q[0], q[1])) tramo.push(q); else cerrar(); }
    cerrar();
    for (let i = 0; i < p.length - 1; i++) {
      const [x1, z1] = p[i], [x2, z2] = p[i + 1];
      const largo = Math.hypot(x2 - x1, z2 - z1);
      if (!largo || !enSuelo(x1, z1) || !enSuelo(x2, z2)) continue;
      const nx = (-(z2 - z1) / largo) * mitad, nz = ((x2 - x1) / largo) * mitad;
      const y = 0.07;
      // raya discontinua al centro de las calles con dos carriles
      if (mitad >= 3 && PARA_CARROS.has(c.tags.highway)) {
        const ux = (x2 - x1) / largo, uz = (z2 - z1) / largo, rx = -uz * 0.07, rz = ux * 0.07;
        for (let d = 2; d + 3 < largo; d += 8) {
          const ax = x1 + ux * d, az = z1 + uz * d, bx = ax + ux * 3, bz = az + uz * 3;
          rayas.push(ax + rx, 0.1, az + rz, ax - rx, 0.1, az - rz, bx + rx, 0.1, bz + rz,
            ax - rx, 0.1, az - rz, bx - rx, 0.1, bz - rz, bx + rx, 0.1, bz + rz);
        }
      }
      posiciones.push(
        x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz, x2 + nx, y, z2 + nz,
        x1 - nx, y, z1 - nz, x2 - nx, y, z2 - nz, x2 + nx, y, z2 + nz,
      );
    }
  }
  if (!posiciones.length) return;
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
  const mallaCalles = new THREE.Mesh(geometria, new THREE.MeshLambertMaterial({
    color: 0x4a515b, transparent: true, opacity: 0.78, side: THREE.DoubleSide,
  }));
  geometria.computeVertexNormals();
  mallaCalles.receiveShadow = true;
  grupo.add(mallaCalles);
  if (rayas.length) {
    const geoRayas = new THREE.BufferGeometry();
    geoRayas.setAttribute("position", new THREE.Float32BufferAttribute(rayas, 3));
    grupo.add(new THREE.Mesh(geoRayas, new THREE.MeshBasicMaterial({ color: 0xf1e6b0, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })));
  }
}

// ---------------------------------------------------------------- vida de la calle
// Silueta lateral extruida a lo ancho: da forma de carro o de bus en lugar de una caja
function perfilExtruido(puntos, ancho) {
  const forma = new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y)));
  const geometria = new THREE.ExtrudeGeometry(forma, { depth: ancho, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  geometria.translate(0, 0, -ancho / 2);
  geometria.rotateY(-Math.PI / 2);
  return geometria;
}

function crearVehiculo(bus) {
  const g = new THREE.Group();
  const lista = bus ? BUSES : CARROS;
  const color = lista[Math.floor(Math.random() * lista.length)];
  const modelo = modelosVehiculo[bus ? "bus" : "carro"];
  if (modelo) {
    // los amarillos son taxis y llevan el letrero en el techo
    const pintura = new THREE.MeshLambertMaterial({ color });
    for (const parte of modelo) {
      if (parte.letrero && color !== COLOR_TAXI) continue;
      const malla = new THREE.Mesh(parte.geometria, parte.carroceria ? pintura : parte.material);
      malla.castShadow = parte.sombra;
      g.add(malla);
    }
    return g;
  }
  const pieza = (geometria, tono, x = 0, y = 0, z = 0, basico = false) => {
    const malla = new THREE.Mesh(geometria, basico ? new THREE.MeshBasicMaterial({ color: tono }) : new THREE.MeshLambertMaterial({ color: tono }));
    malla.position.set(x, y, z);
    malla.castShadow = !basico;
    g.add(malla);
    return malla;
  };
  const largo = bus ? 10.6 : 4.3, ancho = bus ? 2.5 : 1.76, m = largo / 2;
  if (bus) {
    pieza(perfilExtruido([[-m, 0.45], [m, 0.45], [m, 1.5], [m - 0.25, 3.0], [m - 0.6, 3.12], [-m + 0.2, 3.12], [-m, 2.95]], ancho), color);
    pieza(perfilExtruido([[-m + 0.5, 1.7], [m - 0.75, 1.7], [m - 0.3, 2.72], [-m + 0.5, 2.72]], ancho + 0.14), 0x16202b);
    pieza(new THREE.BoxGeometry(ancho + 0.16, 0.16, largo * 0.9), 0xf4f4f4, 0, 1.36, 0);
    pieza(new THREE.BoxGeometry(ancho * 0.8, 0.1, largo * 0.8), 0xe9e9e9, 0, 3.22, 0);
  } else {
    pieza(perfilExtruido([
      [-m, 0.34], [m, 0.34], [m, 0.72], [m - 0.3, 0.86], [0.95, 0.96], [0.42, 1.4], [-1.0, 1.44], [-1.62, 1.02], [-m, 0.94],
    ], ancho), color);
    pieza(perfilExtruido([[0.84, 1.0], [0.4, 1.34], [-0.96, 1.38], [-1.46, 1.04]], ancho + 0.13), 0x16202b);
  }
  const radio = bus ? 0.5 : 0.33;
  const llanta = new THREE.CylinderGeometry(radio, radio, 0.26, 16);
  llanta.rotateZ(Math.PI / 2);
  const aro = new THREE.CylinderGeometry(radio * 0.55, radio * 0.55, 0.28, 12);
  aro.rotateZ(Math.PI / 2);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      pieza(llanta, 0x15171a, x * (ancho / 2 - 0.02), radio, z * largo * 0.31);
      pieza(aro, 0xb9bec5, x * (ancho / 2), radio, z * largo * 0.31);
    }
    const alto = bus ? 0.95 : 0.62;
    pieza(new THREE.BoxGeometry(0.36, 0.15, 0.08), 0xfff3b8, x * ancho * 0.33, alto, m + 0.03, true);
    pieza(new THREE.BoxGeometry(0.36, 0.13, 0.08), 0xd9342b, x * ancho * 0.33, alto + 0.1, -m - 0.03, true);
  }
  return g;
}

function ponerEnVia(agente, lista) {
  const via = lista[Math.floor(Math.random() * lista.length)];
  agente.via = via;
  agente.i = Math.floor(Math.random() * (vias[via].puntos.length - 1));
  agente.sentido = 1;
  agente.t = Math.random();
}

// Reparte peatones, carros y buses por las calles descargadas
function poblar() {
  cruces = new Map();
  vias.forEach((v, n) => v.puntos.forEach((q, i) => {
    const clave = claveCruce(q);
    if (!cruces.has(clave)) cruces.set(clave, []);
    cruces.get(clave).push({ via: n, i });
  }));
  const indices = vias.map((_, n) => n);
  const deCarro = indices.filter((n) => vias[n].carro);
  const anchas = deCarro.filter((n) => vias[n].ancho >= 8);
  const dePeaton = indices.filter((n) => !/^(motorway|trunk)/.test(vias[n].tipo));
  const azar = (lista) => lista[Math.floor(Math.random() * lista.length)];
  const crear = (tipo, lista, extra) => {
    if (!lista.length) return;
    const agente = { tipo, ...extra };
    ponerEnVia(agente, lista);
    vida.add(agente.grupo);
    agentes.push(agente);
  };
  for (let n = 0; n < Math.min(20, deCarro.length * 2); n++) {
    crear("carro", deCarro, { grupo: crearVehiculo(false), rapidez: 6.5 + Math.random() * 3.5, paso: 0 });
  }
  for (let n = 0; n < Math.min(4, deCarro.length); n++) {
    crear("bus", anchas.length ? anchas : deCarro, { grupo: crearVehiculo(true), rapidez: 5.5 + Math.random() * 1.5, paso: 0 });
  }
  for (let n = 0; n < Math.min(30, dePeaton.length * 2); n++) {
    const figura = crearPersonaje({
      camisa: azar(ROPA), pantalon: azar(PANTALONES), piel: azar(PIELES), pelo: azar(CABELLOS),
    });
    figura.grupo.scale.setScalar(0.92 + Math.random() * 0.14);
    crear("peaton", dePeaton, {
      grupo: figura.grupo, figura, rapidez: 1.1 + Math.random() * 0.5,
      paso: { fase: Math.random() * 6, mov: 1, corre: 0, y: 0 }, acera: Math.random() < 0.5 ? 1 : -1,
    });
  }
  for (const a of agentes) colocarAgente(a, 1);
}

// Al llegar a un punto de la calle: seguir, doblar en el cruce o dar la vuelta si no hay salida
function elegirSiguiente(a) {
  const puntos = vias[a.via].puntos;
  const sigue = a.i + a.sentido >= 0 && a.i + a.sentido < puntos.length;
  const opciones = [];
  for (const c of cruces.get(claveCruce(puntos[a.i])) ?? []) {
    if (c.via === a.via) continue;
    const otra = vias[c.via];
    if (a.tipo !== "peaton" && !otra.carro) continue;
    if (a.tipo === "peaton" && /^(motorway|trunk)/.test(otra.tipo)) continue;
    for (const sentido of [1, -1]) {
      if (c.i + sentido >= 0 && c.i + sentido < otra.puntos.length) opciones.push({ via: c.via, i: c.i, sentido });
    }
  }
  if (sigue && (!opciones.length || Math.random() < 0.62)) return;
  if (opciones.length) Object.assign(a, opciones[Math.floor(Math.random() * opciones.length)]);
  else a.sentido = -a.sentido;
}

function colocarAgente(a, giro) {
  const puntos = vias[a.via].puntos;
  const A = puntos[a.i], B = puntos[a.i + a.sentido];
  const largo = Math.hypot(B[0] - A[0], B[1] - A[1]) || 0.01;
  const ux = (B[0] - A[0]) / largo, uz = (B[1] - A[1]) / largo;
  const ancho = vias[a.via].ancho;
  // los vehículos van por su carril derecho; los peatones, por el borde de la calle
  const lado = a.tipo === "peaton" ? a.acera * (ancho > 3 ? ancho / 2 + 0.5 : 0.4) : Math.min(ancho / 4, 2.2);
  a.x = A[0] + (B[0] - A[0]) * a.t - uz * lado;
  a.z = A[1] + (B[1] - A[1]) * a.t + ux * lado;
  a.ux = ux; a.uz = uz;
  a.grupo.position.set(a.x, 0, a.z);
  // a pie solo se dibuja lo cercano; desde arriba, todo
  a.grupo.visible = modo !== "pie" || Math.hypot(a.x - persona.x, a.z - persona.z) < 280;
  girarHacia(a.grupo, Math.atan2(ux, uz), giro);
}

// Mantiene la calle con vida cerca de la persona: quien se aleja demasiado reaparece en una
// calle cercana, fuera de la vista inmediata
let ultimoReparto = 0;
function acercarAgentes(ahora) {
  if (modo !== "pie" || ahora - ultimoReparto < 1500) return;
  ultimoReparto = ahora;
  const cerca = (n) => vias[n].puntos.some((q) => {
    const d = Math.hypot(q[0] - persona.x, q[1] - persona.z);
    return d > 45 && d < 230;
  });
  let deCarro = null, dePeaton = null;
  for (const a of agentes) {
    if (Math.hypot(a.x - persona.x, a.z - persona.z) < 300) continue;
    if (!deCarro) {
      const candidatas = vias.map((_, n) => n).filter(cerca);
      deCarro = candidatas.filter((n) => vias[n].carro);
      dePeaton = candidatas.filter((n) => !/^(motorway|trunk)/.test(vias[n].tipo));
    }
    const lista = a.tipo === "peaton" ? dePeaton : deCarro;
    if (!lista.length) continue;
    ponerEnVia(a, lista);
    colocarAgente(a, 1);
  }
}

function moverAgentes(dt) {
  if (!agentes.length) return;
  acercarAgentes(performance.now());
  // el agua frena a todos: con 15 cm los carros van lentos y con 40 cm se quedan varados
  const frenoCarro = nivelAgua < 0.15 ? 1 : nivelAgua < 0.4 ? 0.35 : 0;
  const frenoPeaton = Math.max(0.25, 1 - nivelAgua / 1.3);
  for (const a of agentes) {
    let rapidez = a.rapidez * (a.tipo === "peaton" ? frenoPeaton : frenoCarro);
    if (a.tipo !== "peaton" && rapidez > 0) {
      // frena si tiene delante a la persona o a otro vehículo
      const obstaculos = modo === "pie" ? [persona, ...agentes] : agentes;
      for (const o of obstaculos) {
        if (o === a || o.tipo === "peaton") continue;
        const dx = o.x - a.x, dz = o.z - a.z;
        const distancia = Math.hypot(dx, dz);
        const margen = a.tipo === "bus" ? 14 : 9;
        if (distancia < margen && distancia > 0.01 && (dx * a.ux + dz * a.uz) / distancia > 0.75) {
          if (o === persona || o.ux * a.ux + o.uz * a.uz > 0.3) { rapidez = 0; break; }
        }
      }
    }
    if (a.tipo !== "peaton" && rapidez > 0) {
      // se detiene antes del paso cebra si su semáforo está en rojo (o en amarillo y aún no llega)
      const [cerca, lejos] = a.tipo === "bus" ? [7.5, 12] : [4.2, 8];
      for (const s of semaforos) {
        if (s.estado === "v" || a.ux * s.ux + a.uz * s.uz > -0.6) continue;
        const dx = s.x - a.x, dz = s.z - a.z;
        const delante = dx * a.ux + dz * a.uz;
        if (delante < cerca || delante > lejos || Math.abs(dz * a.ux - dx * a.uz) > s.ancho / 2 + 0.5) continue;
        if (s.estado === "r" || delante > cerca + 1.5) { rapidez = 0; break; }
      }
    }
    let resto = rapidez * dt;
    for (let k = 0; k < 4 && resto > 0; k++) {
      const puntos = vias[a.via].puntos;
      const A = puntos[a.i], B = puntos[a.i + a.sentido];
      const largo = Math.hypot(B[0] - A[0], B[1] - A[1]) || 0.01;
      const falta = (1 - a.t) * largo;
      if (resto < falta) { a.t += resto / largo; resto = 0; }
      else { resto -= falta; a.i += a.sentido; a.t = 0; elegirSiguiente(a); }
    }
    colocarAgente(a, dt * (a.tipo === "peaton" ? 8 : 5));
    if (a.tipo === "peaton") {
      a.paso.fase += rapidez * dt * (Math.PI * 2) / 1.45;
      if (a.grupo.visible) moverFigura(a.figura, a.paso, dt);
    }
  }
}

// ---------------------------------------------------------------- lluvia
function crearGotas() {
  const cantidad = 1800, posiciones = new Float32Array(cantidad * 6);
  for (let n = 0; n < cantidad; n++) {
    const x = (Math.random() - 0.5) * 70, y = Math.random() * 45, z = (Math.random() - 0.5) * 70;
    posiciones.set([x, y, z, x + 0.12, y - 1.1, z], n * 6);
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.BufferAttribute(posiciones, 3));
  const lineas = new THREE.LineSegments(geometria, new THREE.LineBasicMaterial({
    color: 0xdfeaf5, transparent: true, opacity: 0, depthWrite: false,
  }));
  lineas.frustumCulled = false;
  lineas.visible = false;
  lineas.renderOrder = 4;
  return lineas;
}

function empezarLluvia() {
  const lugar = lugarActual();
  const sector = lugar ? aguaDeLaSimulacion(lugar) : null;
  ponerAgua(0);
  lluvia.activa = true;
  lluvia.subiendo = true;
  lluvia.bajando = false;
  // sube hasta la lámina de la simulación; sin sector cercano se usa una crecida de práctica de 60 cm
  lluvia.objetivo = Math.max(0.3, sector ? sector.profundidad_max_cm / 100 : 0.6);
  lluvia.origen = sector ? `la simulación de ${sector.nombre}` : "una crecida de práctica";
  marcarLluvia();
}

function pararLluvia() {
  lluvia.activa = false;
  lluvia.subiendo = false;
  lluvia.bajando = true;
  marcarLluvia();
}

function marcarLluvia() {
  const boton = $("#ciudad-llover");
  boton.textContent = lluvia.activa ? "Detener la lluvia" : "Simular lluvia";
  boton.classList.toggle("activo", lluvia.activa);
  $("#ciudad-lluvia-estado").textContent = lluvia.activa
    ? `Llueve: el agua sube hasta ${numero(Math.round(lluvia.objetivo * 100))} cm, según ${lluvia.origen}.`
    : lluvia.bajando ? "Dejó de llover: el agua baja poco a poco." : "";
}

function avanzarLluvia(dt) {
  lluvia.fuerza += ((lluvia.activa ? 1 : 0) - lluvia.fuerza) * Math.min(1, dt * 0.9);
  const f = lluvia.fuerza;
  gotas.visible = f > 0.02;
  if (gotas.visible) {
    gotas.material.opacity = 0.55 * f;
    gotas.position.set(camara.position.x, Math.max(0, camara.position.y - 18), camara.position.z);
    const pos = gotas.geometry.attributes.position.array;
    const caida = 38 * dt;
    for (let n = 0; n < pos.length; n += 6) {
      pos[n + 1] -= caida; pos[n + 4] -= caida;
      if (pos[n + 4] < 0) { pos[n + 1] += 45; pos[n + 4] += 45; }
    }
    gotas.geometry.attributes.position.needsUpdate = true;
  }
  // cielo, niebla, luz y suelo mojado
  escena.background.copy(CIELO_SECO).lerp(CIELO_LLUVIA, f);
  escena.fog.color.copy(escena.background);
  escena.fog.near = 900 - 650 * f;
  escena.fog.far = 3400 - 2300 * f;
  luzCielo.intensity = 1.05 - 0.3 * f;
  // con el cielo oscuro se encienden los postes de luz
  if (focos) {
    focos.color.copy(FOCO_APAGADO).lerp(FOCO_ENCENDIDO, f);
    halos.visible = f > 0.05;
    halos.material.opacity = 0.2 * f;
  }
  sol.intensity = 1.55 - 1.05 * f;
  const suelo = grupo.getObjectByName("suelo");
  if (suelo) suelo.material.color.copy(SUELO_SECO).lerp(SUELO_MOJADO, f);
  // el agua sube mientras llueve (unos 50 segundos hasta el máximo) y baja cuando para
  if (lluvia.subiendo && f > 0.5) {
    const nuevo = Math.min(lluvia.objetivo, nivelAgua + (lluvia.objetivo / 50) * dt);
    ponerAgua(nuevo, true);
    if (nuevo >= lluvia.objetivo) lluvia.subiendo = false;
  } else if (lluvia.bajando) {
    const nuevo = Math.max(0, nivelAgua - 0.04 * dt);
    ponerAgua(nuevo, true);
    if (nuevo <= 0) { lluvia.bajando = false; marcarLluvia(); }
  }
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

function ponerAgua(metros, automatico = false) {
  nivelAgua = metros;
  if (!automatico) { lluvia.subiendo = false; lluvia.bajando = false; }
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
  await Promise.all([cargaModelo, cargaPalmera, cargaVehiculos, cargaCalle]);
  if (numero_pedido !== pedido) return;
  if (!personaje) {
    personaje = crearPersonaje();
    personaje.grupo.visible = false;
    escena.add(personaje.grupo);
  }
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

  $("#ciudad-reintentar").hidden = true;
  try {
    const clave = `${Z}-${x0}-${y0}`;
    let validos = await leerGuardado(clave);
    if (!validos) {
      const elementos = await pedirOverpass(
        latDeTesela(y0 + LADO), lngDeTesela(x0), latDeTesela(y0), lngDeTesela(x0 + LADO),
      );
      validos = elementos.filter((e) => e.type === "way" && e.tags && Array.isArray(e.geometry));
      if (validos.length) guardarDescarga(clave, validos);
    }
    if (numero_pedido !== pedido) return;
    const edificios = validos.filter((e) => e.tags.building);
    const calles = validos.filter((e) => e.tags.highway);
    construirCalles(calles, aMetros);
    construirEdificios(edificios, aMetros);
    construirRefugios();
    construirCebras();
    construirMobiliario();
    construirPalmeras();
    construirMinimapa(calles, aMetros);
    poblar();
    cargado = { lat: lugar.lat, lng: lugar.lng };
    $("#ciudad-conteo").textContent = `${numero(huellas.length)} edificios · ${numero(calles.length)} tramos de calle · ${refugios.length} ${refugios.length === 1 ? "refugio" : "refugios"}`;
    estadoCarga(huellas.length < 5
      ? "OpenStreetMap casi no tiene edificios dibujados aquí. Pruebe con el centro de otra ciudad."
      : null, huellas.length < 5);
    const sector = aguaDeLaSimulacion(lugar);
    $("#ciudad-agua-origen").textContent = sector
      ? `Simulación: ${sector.nombre}, hasta ${numero(sector.profundidad_max_cm)} cm`
      : "Mueva el control para probar un nivel de agua";
    ponerAgua(sector ? sector.profundidad_max_cm / 100 : 0);
    // se empieza ya caminando, en la calle libre más cercana al centro
    if (huellas.length >= 5) {
      // punto de calle más cercano al centro, mirando a lo largo de la calle
      let inicio = [0, 0], siguiente = null, menor = Infinity;
      for (const v of vias) {
        if (!v.carro) continue;
        v.puntos.forEach((q, i) => {
          const d = Math.hypot(q[0], q[1]);
          if (d < menor) { menor = d; inicio = q; siguiente = v.puntos[i + 1] ?? v.puntos[i - 1]; }
        });
      }
      persona.rumbo = siguiente ? Math.atan2(siguiente[0] - inicio[0], siguiente[1] - inicio[1]) : Math.PI + 0.6;
      persona.giro = persona.rumbo + Math.PI;
      bajarA(inicio[0], inicio[1]);
      ultimoReparto = 0;
    }
  } catch {
    if (numero_pedido !== pedido) return;
    $("#ciudad-conteo").textContent = "Edificios sin descargar";
    estadoCarga("El servidor de OpenStreetMap está ocupado y no entregó los edificios. Puede caminar sobre la imagen satelital y pulsar «Reintentar».", true);
    $("#ciudad-reintentar").hidden = false;
    persona.giro = 0.6; persona.rumbo = Math.PI + 0.6;
    bajarA(0, 0);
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
        persona.x = px; persona.z = pz; persona.y = persona.piso = alturaPiso(px, pz); persona.vy = 0; persona.inclinacion = 0;
        modo = "pie";
        marcarModo();
        return;
      }
    }
  }
}

function marcarModo() {
  $$("[data-modo-ciudad]").forEach((b) => b.classList.toggle("activo", b.dataset.modoCiudad === modo));
  const pie = modo === "pie";
  $("#ciudad-mando").hidden = !pie;
  $("#ciudad-teclas").hidden = !pie;
  $("#ciudad-velocidad").hidden = !pie;
  $("#ciudad-minimapa").hidden = !pie;
  $("#ciudad-ayuda").hidden = pie;
  $("#ciudad-ayuda").textContent = "Arrastre para girar y use la rueda para acercar. Toque una calle para bajar a caminar.";
  ajustarSombras();
}

// La sombra del sol se concentra alrededor de la persona al caminar y cubre el barrio desde arriba
function ajustarSombras() {
  if (!sol) return;
  const medio = modo === "pie" ? 75 : 700;
  const c = sol.shadow.camera;
  c.left = -medio; c.right = medio; c.top = medio; c.bottom = -medio;
  c.near = 1; c.far = 1400;
  c.updateProjectionMatrix();
}

const tiene = (...t) => t.some((k) => teclas.has(k));

function avanzar(dt) {
  if (modo !== "pie") return;
  if (tiene("arrowleft", "girar-izq")) persona.giro += 1.8 * dt;
  if (tiene("arrowright", "girar-der")) persona.giro -= 1.8 * dt;
  let adelante = 0, lado = 0;
  if (tiene("w", "arrowup", "adelante")) adelante += 1;
  if (tiene("s", "arrowdown", "atras")) adelante -= 1;
  if (tiene("a")) lado -= 1;
  if (tiene("d")) lado += 1;

  // salto
  const piso = alturaPiso(persona.x, persona.z);
  persona.piso = piso;
  if (tiene(" ", "saltar") && persona.y <= piso + 0.01) persona.vy = SALTO;
  if (persona.vy > 0 || persona.y > piso + 0.35) {
    persona.vy -= GRAVEDAD * dt;
    persona.y = Math.max(piso, persona.y + persona.vy * dt);
    if (persona.y === piso) persona.vy = 0;
  } else {
    persona.vy = 0;
    persona.y += (piso - persona.y) * Math.min(1, dt * 14);   // sube o baja la rampa del refugio
  }

  const seMueve = adelante !== 0 || lado !== 0;
  const corriendo = seMueve && tiene("shift", "correr");
  // el agua frena: con el agua a la cintura casi no se avanza
  const freno = Math.max(0.22, 1 - Math.max(0, nivelAgua - piso) / 1.3);
  const rapidez = seMueve ? (corriendo ? VEL_CORRER : VEL_CAMINAR) * camaraPie.ritmo * freno : 0;
  let recorrido = 0;
  if (seMueve) {
    const norma = Math.hypot(adelante, lado);
    const sen = Math.sin(persona.giro), cos = Math.cos(persona.giro);
    const ux = (-sen * adelante + cos * lado) / norma, uz = (-cos * adelante - sen * lado) / norma;
    persona.rumbo = Math.atan2(ux, uz);
    const dx = ux * rapidez * dt, dz = uz * rapidez * dt;
    const libre = (x, z) => x > limites.oeste + 2 && x < limites.este - 2 && z > limites.norte + 2 && z < limites.sur - 2
      && !dentroDeEdificio(x, z);
    const x0 = persona.x, z0 = persona.z;
    if (libre(persona.x + dx, persona.z)) persona.x += dx;
    if (libre(persona.x, persona.z + dz)) persona.z += dz;
    recorrido = Math.hypot(persona.x - x0, persona.z - z0);
  }
  const suave = Math.min(1, dt * 9);
  persona.mov += ((recorrido > 0 ? 1 : 0) - persona.mov) * suave;
  persona.corre += ((corriendo ? 1 : 0) - persona.corre) * suave;
  persona.fase += recorrido * (Math.PI * 2) / (1.45 + 1.5 * persona.corre);
  persona.velocidad += ((dt > 0 ? recorrido / dt : 0) - persona.velocidad) * Math.min(1, dt * 6);
}

function pintarVelocidad() {
  if (modo !== "pie") return;
  const kmh = persona.velocidad * 3.6;
  $("#ciudad-kmh").textContent = numero(Math.round(kmh));
  const cm = Math.max(0, nivelAgua - (persona.piso ?? 0)) * 100;
  $("#ciudad-andar").textContent = persona.y - (persona.piso ?? 0) > 0.3 ? "Saltando"
    : refugioCerca?.aSalvo && nivelAgua > 0.05 ? "En seco, sobre el agua"
    : kmh < 0.4 ? "De pie"
      : cm >= 10 ? (cm < 25 ? "Con agua en los tobillos" : cm < 55 ? "Con agua a la rodilla" : "Con agua a la cintura")
        : persona.corre > 0.5 ? "Corriendo" : "Caminando";
}

// Altura del edificio que ocupa un punto, o 0 si es calle
function alturaEdificio(x, z) {
  for (const h of huellas) {
    if (x < h.minX || x > h.maxX || z < h.minZ || z > h.maxZ) continue;
    let dentro = false;
    const p = h.puntos;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > z) !== (p[j][1] > z)
        && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) dentro = !dentro;
    }
    if (dentro) return h.altura;
  }
  return 0;
}

function colocarCamara() {
  if (modo === "pie" && camaraPie.primera) {
    camara.position.set(persona.x, Math.max(OJOS, nivelAgua + 0.35) + persona.y, persona.z);
    camara.rotation.set(persona.inclinacion, persona.giro, 0);
  } else if (modo === "pie") {
    // cámara detrás de la persona; si una pared se interpone, se acerca
    const e = camaraPie.elevacion;
    const dirX = Math.sin(persona.giro) * Math.cos(e), dirY = Math.sin(e), dirZ = Math.cos(persona.giro) * Math.cos(e);
    const ox = persona.x, oy = persona.y + 1.45, oz = persona.z;
    let distancia = camaraPie.distancia;
    for (let d = 0.6; d <= camaraPie.distancia; d += 0.4) {
      if (alturaEdificio(ox + dirX * d, oz + dirZ * d) > oy + dirY * d) { distancia = Math.max(0.6, d - 0.5); break; }
    }
    camara.position.set(ox + dirX * distancia, Math.max(0.35, oy + dirY * distancia), oz + dirZ * distancia);
    camara.lookAt(ox, oy, oz);
  } else {
    const { azimut, polar, distancia } = orbita;
    camara.position.set(
      distancia * Math.sin(polar) * Math.sin(azimut), distancia * Math.cos(polar),
      distancia * Math.sin(polar) * Math.cos(azimut),
    );
    camara.lookAt(0, 0, 0);
  }
  const cx = modo === "pie" ? persona.x : 0, cz = modo === "pie" ? persona.z : 0;
  sol.target.position.set(cx, 0, cz);
  sol.position.set(cx - 260, 520, cz + 190);
}

function cuadro(ahora) {
  if ($("#vista-terreno").hidden || $("#ciudad-escena").hidden) { animando = false; return; }
  const dt = Math.min(0.1, (ahora - ultimo) / 1000);
  ultimo = ahora;
  avanzar(dt);
  animarPersonaje(dt);
  moverAgentes(dt);
  colocarCamara();
  avanzarLluvia(dt);
  avanzarSemaforos(ahora);
  renderer.render(escena, camara);
  seguirRefugio(ahora);
  pintarMinimapa(ahora);
  pintarVelocidad();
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
    if (modo === "pie" && camaraPie.primera) {
      persona.giro += dx * 0.004;
      persona.inclinacion = Math.max(-1.1, Math.min(1.1, persona.inclinacion + dy * 0.004));
    } else if (modo === "pie") {
      persona.giro -= dx * 0.005;
      camaraPie.elevacion = Math.max(0.02, Math.min(1.25, camaraPie.elevacion + dy * 0.004));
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
        persona.rumbo = persona.giro + Math.PI;
        bajarA(toque.point.x, toque.point.z);
      }
    }
    arrastre = null;
  });
  lienzo.addEventListener("pointercancel", () => { arrastre = null; });
  lienzo.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    if (modo === "aereo") orbita.distancia = Math.max(60, Math.min(1100, orbita.distancia * factor));
    else camaraPie.distancia = Math.max(2.2, Math.min(16, camaraPie.distancia * factor));
  }, { passive: false });

  const escribiendo = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== "range";
  window.addEventListener("keydown", (e) => {
    if (!animando || modo !== "pie" || escribiendo(e)) return;
    const tecla = (e.key ?? "").toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", "shift", " "].includes(tecla)) {
      teclas.add(tecla);
      if (tecla.startsWith("arrow") || tecla === " ") e.preventDefault();
    } else if (tecla === "c" && !e.repeat) {
      camaraPie.primera = !camaraPie.primera;
    } else if (tecla === "l" && !e.repeat) {
      if (lluvia.activa) pararLluvia(); else empezarLluvia();
    } else if ((tecla === "+" || tecla === "-") && !e.repeat) {
      cambiarRitmo(tecla === "+" ? 1 : -1);
    }
  });
  window.addEventListener("keyup", (e) => teclas.delete((e.key ?? "").toLowerCase()));
  window.addEventListener("blur", () => teclas.clear());

  $$("[data-andar]").forEach((b) => {
    const soltar = () => teclas.delete(b.dataset.andar);
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); teclas.add(b.dataset.andar); });
    b.addEventListener("pointerup", soltar);
    b.addEventListener("pointerleave", soltar);
    b.addEventListener("pointercancel", soltar);
  });
}

function cambiarRitmo(paso) {
  camaraPie.ritmo = Math.max(1, Math.min(4, camaraPie.ritmo + paso));
  $("#ciudad-ritmo").textContent = `×${camaraPie.ritmo}`;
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
  $$("[data-ritmo]").forEach((b) => b.addEventListener("click", () => cambiarRitmo(Number(b.dataset.ritmo))));
  $("#ciudad-camara").addEventListener("click", () => { camaraPie.primera = !camaraPie.primera; });
  $("#ciudad-reintentar").addEventListener("click", () => { cargado = null; abrir(); });
  $("#ciudad-llover").addEventListener("click", () => { if (lluvia.activa) pararLluvia(); else empezarLluvia(); });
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
