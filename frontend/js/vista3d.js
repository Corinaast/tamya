// Vista 3D de los sectores y del agua acumulada · Responsable: Coordinación y GIS
//
// Cada sector se dibuja como un bloque a su altura relativa, con edificios según su densidad
// de población. El cauce y la lámina de agua de cada sector suben con la línea de tiempo.
// La altura del agua está exagerada para que se vea y los edificios son ilustrativos:
// los valores reales se leen en las etiquetas, en el mapa 2D y en los gráficos.
// Durante la reproducción cae lluvia con la intensidad de cada momento, el cielo se oscurece
// y con aguaceros fuertes aparecen relámpagos.
import * as THREE from "../vendor/three/three.module.min.js";
import { NIVELES, RAMPA_AGUA } from "./config.js";
import { emitir, escuchar, estado } from "./estado.js";
import { refrescarTamano } from "./mapa.js";
import { temaActual } from "./tema.js";
import { ESTADOS_TRANSITO, estadoTransito } from "./transito.js";
import { $, $$, aviso, escaparHTML, numero } from "./ui.js";

const METROS_POR_UNIDAD = 100;   // 1 unidad de la escena equivale a 100 m
const ALTO_BASE = 0.25;          // altura mínima de un sector
const ALTO_POR_ELEVACION = 1.4;  // cuánto sube un sector según su elevación relativa
const AGUA_POR_METRO = 0.95;     // exageración vertical de la lámina de agua
const ANCHO_CAUCE = 0.7;
const COLOR_SIN_DATOS = "#5b6b80";
const COLOR_NEUTRO = "#40556f";
const GOTAS = 2200;              // gotas de lluvia como máximo
const LLUVIA_MAXIMA = 80;        // mm/h con los que se ven todas las gotas
const ALTO_LLUVIA = 26;
const MOVIMIENTO_REDUCIDO = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const PALETAS = {
  claro: {
    fondo: "#dce7f1", tormenta: "#7d8fa3", terreno: "#c6d5e3", rejilla: "#a7bacd", rejillaSuave: "#bccbda",
    bordes: "#34495f", seleccion: "#0f2233", emisivo: "#1b2a3a", edificios: "#ffffff", suelo: "#9cb0c5", gotas: "#3f6b9e",
  },
  oscuro: {
    fondo: "#0b1a2b", tormenta: "#03070d", terreno: "#14283f", rejilla: "#22436b", rejillaSuave: "#1a3554",
    bordes: "#0b1a2b", seleccion: "#ffffff", emisivo: "#ffffff", edificios: "#dfe7f0", suelo: "#0b1a2b", gotas: "#a9cdf2",
  },
};
const paleta = () => PALETAS[temaActual()];
const PREFIJOS = /^(barrio|sector|urbanización|cooperativa|lotización|ciudadela|recinto|conjunto|zona)\s+/i;

let contenedor;
let capaEtiquetas;
let renderer = null;
let escena;
let camara;
let raiz = null;            // grupo con todo lo que depende del escenario
let sectores3d = [];        // { id, nombre, malla, agua, bordes, cima, ancla, etiqueta, aguaActual, aguaObjetivo }
let cauce3d = null;         // { malla, puntos, anchoActual, anchoObjetivo, altoActual, altoObjetivo }
let activo = false;
let girando = true;
let animacion = null;
let capa = "riesgo";
let lluvia3d = null;        // { lineas, posiciones, velocidades }
let intensidad = 0;         // mm/h en el momento elegido de la línea de tiempo
let destello = 0;           // brillo del relámpago, se apaga solo
let luzSol;
let luzCielo;
let autos3d = null;         // { malla, lista: [{ calle, t, sentido, rapidez }] }
let socavones3d = null;     // grupo con los socavones reportados
let proyectarActual = null;
const ANCHO_CALLE = 0.36;
const COLORES_AUTO = ["#d64541", "#2f6fdf", "#f4f4f4", "#2b3038", "#f2b631", "#8e9aa6"];
const TIPOS_HUNDIMIENTO = { socavon: 1, hundimiento: 0.8, colapso_alcantarilla: 0.65 };
const colorTemporal = new THREE.Color();
const orbita = { az: -0.55, el: 0.85, dist: 40, min: 10, max: 120, objetivo: new THREE.Vector3(0, 0.6, 0) };
const raycaster = new THREE.Raycaster();

// ---------------------------------------------------------------- utilidades
function nombreCorto(nombre) {
  return nombre.replace(PREFIJOS, "");
}

function colorAgua(cm) {
  return (RAMPA_AGUA.find((r) => cm >= r.desde) ?? RAMPA_AGUA.at(-1)).color;
}

// Generador pseudoaleatorio con semilla: los edificios quedan siempre en el mismo lugar.
function aleatorio(semilla) {
  let s = 0;
  for (const c of semilla) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function dentroDe(punto, poligono) {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, zi] = poligono[i];
    const [xj, zj] = poligono[j];
    if ((zi > punto[1]) !== (zj > punto[1]) && punto[0] < ((xj - xi) * (punto[1] - zi)) / (zj - zi) + xi) {
      dentro = !dentro;
    }
  }
  return dentro;
}

// Convierte [lng, lat] a coordenadas locales en unidades de la escena (x hacia el este, z hacia el sur).
function crearProyector(detalle) {
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const f of detalle.sectores_geojson.features) {
    for (const [lng, lat] of f.geometry.coordinates[0]) {
      minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng);
    }
  }
  const lat0 = (minLat + maxLat) / 2;
  const lng0 = (minLng + maxLng) / 2;
  const kx = (111320 * Math.cos((lat0 * Math.PI) / 180)) / METROS_POR_UNIDAD;
  const kz = 110574 / METROS_POR_UNIDAD;
  const proyectar = ([lng, lat]) => [(lng - lng0) * kx, (lat0 - lat) * kz];
  const ancho = (maxLng - minLng) * kx;
  const fondo = (maxLat - minLat) * kz;
  return { proyectar, ancho, fondo };
}

function liberar(objeto) {
  objeto?.traverse((o) => {
    o.geometry?.dispose();
    const materiales = Array.isArray(o.material) ? o.material : [o.material];
    materiales.forEach((m) => m?.dispose());
  });
}

// ---------------------------------------------------------------- calles, autos y socavones
// Dos calles en cruz por sector: salen del centro y llegan hasta el borde del polígono.
function trazarCalles(anillo, centro) {
  if (!dentroDe(centro, anillo)) return [];
  const calles = [];
  for (const [dx, dz] of [[1, 0], [0, 1]]) {
    const extremo = (signo) => {
      let d = 0;
      while (d < 30 && dentroDe([centro[0] + dx * (d + 0.06) * signo, centro[1] + dz * (d + 0.06) * signo], anillo)) d += 0.06;
      d = Math.max(d - 0.18, 0);
      return [centro[0] + dx * d * signo, centro[1] + dz * d * signo];
    };
    const a = extremo(-1);
    const b = extremo(1);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.9) calles.push({ a, b });
  }
  return calles;
}

function distanciaACalle(p, { a, b }) {
  const vx = b[0] - a[0];
  const vz = b[1] - a[1];
  const t = Math.min(Math.max(((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / (vx * vx + vz * vz), 0), 1);
  return Math.hypot(p[0] - (a[0] + vx * t), p[1] - (a[1] + vz * t));
}

function construirCallesYAutos(calles) {
  autos3d = null;
  if (!calles.length) return;
  const asfalto = new THREE.MeshStandardMaterial({ color: temaActual() === "oscuro" ? "#0a1320" : "#3b4450", roughness: 0.95, side: THREE.DoubleSide });
  const raya = new THREE.MeshBasicMaterial({ color: "#f2e9c4", side: THREE.DoubleSide });
  const lista = [];
  calles.forEach((calle, n) => {
    const puntos = [{ x: calle.a[0], z: calle.a[1] }, { x: calle.b[0], z: calle.b[1] }];
    const via = new THREE.Mesh(geometriaCinta(puntos, ANCHO_CALLE), asfalto);
    via.position.y = calle.y + 0.012;
    const eje = new THREE.Mesh(geometriaCinta(puntos, 0.02), raya);
    eje.position.y = calle.y + 0.016;
    raiz.add(via, eje);
    calle.largo = Math.hypot(calle.b[0] - calle.a[0], calle.b[1] - calle.a[1]);
    const azar = aleatorio(`autos${n}`);
    const cantidad = Math.max(2, Math.min(5, Math.round(calle.largo / 1.1)));
    for (let k = 0; k < cantidad; k += 1) {
      lista.push({ calle, t: azar(), sentido: k % 2 ? 1 : -1, rapidez: 0.012 + azar() * 0.01, color: COLORES_AUTO[Math.floor(azar() * COLORES_AUTO.length)] });
    }
  });
  const geometria = new THREE.BoxGeometry(0.3, 0.1, 0.13);
  geometria.translate(0, 0.05, 0);
  const malla = new THREE.InstancedMesh(geometria, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 }), lista.length);
  lista.forEach((auto, k) => malla.setColorAt(k, colorTemporal.set(auto.color)));
  malla.instanceColor.needsUpdate = true;
  malla.frustumCulled = false;
  raiz.add(malla);
  autos3d = { malla, lista };
  moverAutos(true);
}

const matrizAuto = new THREE.Matrix4();
const giroAuto = new THREE.Quaternion();
const ejeVertical = new THREE.Vector3(0, 1, 0);
const posicionAuto = new THREE.Vector3();
const escalaAuto = new THREE.Vector3(1, 1, 1);

// Los autos frenan cuando la calle tiene agua: lento desde 10 cm y detenidos desde 30 cm.
function moverAutos(forzar = false) {
  if (!autos3d) return;
  autos3d.lista.forEach((auto, k) => {
    const { calle } = auto;
    const sector = sectores3d[calle.sector];
    const factor = MOVIMIENTO_REDUCIDO && !forzar ? 0 : ESTADOS_TRANSITO[estadoTransito(sector?.cm ?? 0)].velocidad;
    auto.t += (auto.sentido * auto.rapidez * factor) / calle.largo;
    if (auto.t > 1) { auto.t = 1; auto.sentido = -1; }
    if (auto.t < 0) { auto.t = 0; auto.sentido = 1; }
    const dx = (calle.b[0] - calle.a[0]) / calle.largo;
    const dz = (calle.b[1] - calle.a[1]) / calle.largo;
    const carril = 0.085 * auto.sentido;
    posicionAuto.set(
      calle.a[0] + (calle.b[0] - calle.a[0]) * auto.t - dz * carril,
      calle.y + 0.014 + Math.min(sector?.aguaActual ?? 0, 0.05) * 0.6, // con agua el auto queda medio flotando
      calle.a[1] + (calle.b[1] - calle.a[1]) * auto.t + dx * carril,
    );
    giroAuto.setFromAxisAngle(ejeVertical, Math.atan2(-dz, dx));
    matrizAuto.compose(posicionAuto, giroAuto, escalaAuto);
    autos3d.malla.setMatrixAt(k, matrizAuto);
  });
  autos3d.malla.instanceMatrix.needsUpdate = true;
}

// Socavones reportados: un hueco oscuro con borde de tierra y una señal naranja encima.
function construirSocavones() {
  if (!raiz || !proyectarActual) return;
  if (socavones3d) {
    raiz.remove(socavones3d);
    liberar(socavones3d);
  }
  socavones3d = new THREE.Group();
  raiz.add(socavones3d);
  const tamanos = { leve: 0.16, moderada: 0.22, grave: 0.3 };
  for (const inc of estado.incidentes) {
    const escala = TIPOS_HUNDIMIENTO[inc.tipo];
    if (!escala) continue;
    const [x, z] = proyectarActual([inc.lng, inc.lat]);
    const y = (sectores3d.find((s) => s.id === inc.sector_id)?.cima ?? 0) + 0.02;
    const radio = (tamanos[inc.severidad] ?? 0.22) * escala;
    const hueco = new THREE.Mesh(new THREE.CircleGeometry(radio, 24), new THREE.MeshBasicMaterial({ color: "#0a0705" }));
    hueco.rotation.x = -Math.PI / 2;
    hueco.position.set(x, y + 0.004, z);
    const borde = new THREE.Mesh(new THREE.TorusGeometry(radio * 1.08, radio * 0.2, 8, 20),
      new THREE.MeshStandardMaterial({ color: "#5a4533", roughness: 1 }));
    borde.rotation.x = -Math.PI / 2;
    borde.position.set(x, y, z);
    const senal = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 4),
      new THREE.MeshStandardMaterial({ color: "#ff6a13", emissive: "#a33c00", emissiveIntensity: 0.6 }));
    senal.rotation.x = Math.PI; // punta hacia abajo, como un marcador
    senal.position.set(x, y + 0.55, z);
    socavones3d.add(hueco, borde, senal);
  }
}

// ---------------------------------------------------------------- construcción de la escena
function geometriaCinta(puntos, ancho) {
  const posiciones = [];
  const indices = [];
  puntos.forEach((p, i) => {
    const a = puntos[Math.max(i - 1, 0)];
    const b = puntos[Math.min(i + 1, puntos.length - 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const largo = Math.hypot(dx, dz) || 1;
    const nx = (-dz / largo) * (ancho / 2);
    const nz = (dx / largo) * (ancho / 2);
    posiciones.push(p.x + nx, 0, p.z + nz, p.x - nx, 0, p.z - nz);
    if (i > 0) {
      const k = (i - 1) * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  });
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
  geometria.setIndex(indices);
  geometria.computeVertexNormals();
  return geometria;
}

function construirCauce(detalle, proyectar) {
  const crudos = detalle.cauce_geojson.geometry.coordinates.map(proyectar);
  const curva = new THREE.CatmullRomCurve3(crudos.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const puntos = curva.getPoints(Math.max(crudos.length * 10, 60));
  const material = new THREE.MeshStandardMaterial({
    color: "#25c4d8", emissive: "#0b5560", roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide,
  });
  const malla = new THREE.Mesh(geometriaCinta(puntos, ANCHO_CAUCE), material);
  malla.position.y = 0.06;
  raiz.add(malla);
  cauce3d = { malla, puntos, anchoActual: ANCHO_CAUCE, anchoObjetivo: ANCHO_CAUCE, altoActual: 0.06, altoObjetivo: 0.06 };
}

function construirEscena(detalle) {
  if (raiz) {
    escena.remove(raiz);
    liberar(raiz);
  }
  capaEtiquetas.innerHTML = "";
  raiz = new THREE.Group();
  sectores3d = [];
  cauce3d = null;
  lluvia3d = null;
  escena.add(raiz);

  const { proyectar, ancho, fondo } = crearProyector(detalle);
  proyectarActual = proyectar;
  socavones3d = null;
  const calles = [];
  const lado = Math.max(ancho, fondo);

  // Terreno y rejilla de referencia
  const terreno = new THREE.Mesh(
    new THREE.PlaneGeometry(ancho + 12, fondo + 12),
    new THREE.MeshStandardMaterial({ color: paleta().terreno, roughness: 1 }),
  );
  terreno.rotation.x = -Math.PI / 2;
  raiz.add(terreno);
  const rejilla = new THREE.GridHelper(lado + 12, Math.round((lado + 12) / 2), paleta().rejilla, paleta().rejillaSuave);
  rejilla.position.y = 0.005;
  raiz.add(rejilla);

  const densidades = detalle.sectores_geojson.features.map((f) =>
    f.properties.poblacion / Math.max(f.properties.area_km2, 0.01));
  const densidadMax = Math.max(...densidades);

  const edificios = [];
  detalle.sectores_geojson.features.forEach((feature, i) => {
    const p = feature.properties;
    const anillo = feature.geometry.coordinates[0].slice(0, -1).map(proyectar);
    const forma = new THREE.Shape(anillo.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometria = new THREE.ExtrudeGeometry(forma, { depth: 1, bevelEnabled: false });
    geometria.rotateX(-Math.PI / 2); // la forma queda acostada y el bloque crece hacia arriba
    const cima = ALTO_BASE + (p.elevacion_relativa ?? 0) * ALTO_POR_ELEVACION;

    const malla = new THREE.Mesh(geometria, new THREE.MeshStandardMaterial({ color: COLOR_SIN_DATOS, roughness: 0.85 }));
    malla.scale.y = cima;
    malla.userData.sectorId = p.id;
    raiz.add(malla);

    const bordes = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometria, 20),
      new THREE.LineBasicMaterial({ color: paleta().bordes }),
    );
    bordes.scale.y = cima;
    raiz.add(bordes);

    const agua = new THREE.Mesh(geometria, new THREE.MeshStandardMaterial({
      color: "#5fa8f5", transparent: true, opacity: 0.6, roughness: 0.2, depthWrite: false,
    }));
    agua.position.y = cima;
    agua.scale.y = 0.001;
    agua.visible = false;
    agua.renderOrder = 2;
    raiz.add(agua);

    // Edificios ilustrativos: más y más altos donde hay más densidad de población
    const centro = anillo.reduce((s, [x, z]) => [s[0] + x / anillo.length, s[1] + z / anillo.length], [0, 0]);
    const callesSector = trazarCalles(anillo, centro);
    callesSector.forEach((c) => calles.push({ ...c, y: cima, sector: i }));
    const rel = densidades[i] / densidadMax;
    const cantidad = Math.round(4 + 18 * rel);
    const azar = aleatorio(p.id);
    const xs = anillo.map((q) => q[0]);
    const zs = anillo.map((q) => q[1]);
    let intentos = 0;
    let puestos = 0;
    while (puestos < cantidad && intentos < cantidad * 30) {
      intentos += 1;
      const q = [
        Math.min(...xs) + azar() * (Math.max(...xs) - Math.min(...xs)),
        Math.min(...zs) + azar() * (Math.max(...zs) - Math.min(...zs)),
      ];
      const r = [centro[0] + (q[0] - centro[0]) * 0.78, centro[1] + (q[1] - centro[1]) * 0.78];
      if (!dentroDe(r, anillo)) continue;
      if (callesSector.some((c) => distanciaACalle(r, c) < 0.5)) continue; // no se construye sobre la calle
      const base = 0.3 + azar() * 0.35;
      const alto = 0.2 + azar() * (0.35 + 0.9 * rel);
      edificios.push({ x: r[0], z: r[1], y: cima, ancho: base, fondo: base * (0.7 + azar() * 0.6), alto, giro: azar() * Math.PI });
      puestos += 1;
    }

    const etiqueta = document.createElement("div");
    etiqueta.className = "etiqueta-3d";
    capaEtiquetas.append(etiqueta);

    sectores3d.push({
      id: p.id, nombre: p.nombre, malla, agua, bordes, cima,
      ancla: new THREE.Vector3(centro[0], cima, centro[1]),
      etiqueta, aguaActual: 0, aguaObjetivo: 0, cm: 0,
    });
  });

  if (edificios.length) {
    const geometria = new THREE.BoxGeometry(1, 1, 1);
    geometria.translate(0, 0.5, 0);
    const instancias = new THREE.InstancedMesh(
      geometria, new THREE.MeshStandardMaterial({ color: paleta().edificios, roughness: 0.9 }), edificios.length);
    const matriz = new THREE.Matrix4();
    const giro = new THREE.Quaternion();
    edificios.forEach((e, k) => {
      giro.setFromAxisAngle(new THREE.Vector3(0, 1, 0), e.giro);
      matriz.compose(new THREE.Vector3(e.x, e.y, e.z), giro, new THREE.Vector3(e.ancho, e.alto, e.fondo));
      instancias.setMatrixAt(k, matriz);
    });
    raiz.add(instancias);
  }

  construirCallesYAutos(calles);
  construirSocavones();
  construirCauce(detalle, proyectar);
  construirLluvia(ancho, fondo);

  orbita.dist = lado * 1.75;
  orbita.min = lado * 0.4;
  orbita.max = lado * 3;
  actualizarColores();
  actualizarAgua(true);
}

// ---------------------------------------------------------------- lluvia, cielo y relámpagos
function construirLluvia(ancho, fondo) {
  const posiciones = new Float32Array(GOTAS * 6);
  const velocidades = new Float32Array(GOTAS);
  const azar = aleatorio("lluvia");
  for (let i = 0; i < GOTAS; i += 1) {
    const x = (azar() - 0.5) * (ancho + 10);
    const y = azar() * ALTO_LLUVIA;
    const z = (azar() - 0.5) * (fondo + 10);
    posiciones.set([x, y, z, x + 0.1, y + 0.85, z], i * 6); // gota inclinada por el viento
    velocidades[i] = 0.5 + azar() * 0.4;
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.BufferAttribute(posiciones, 3));
  geometria.setDrawRange(0, 0);
  const lineas = new THREE.LineSegments(geometria, new THREE.LineBasicMaterial({
    color: paleta().gotas, transparent: true, opacity: 0.6, depthWrite: false,
  }));
  lineas.frustumCulled = false;
  raiz.add(lineas);
  lluvia3d = { lineas, posiciones, velocidades };
}

function moverLluvia() {
  if (!lluvia3d) return;
  const proporcion = Math.min(intensidad, LLUVIA_MAXIMA) / LLUVIA_MAXIMA;
  const visibles = intensidad > 0 ? Math.max(60, Math.round(GOTAS * proporcion)) : 0;
  lluvia3d.lineas.geometry.setDrawRange(0, visibles * 2);
  if (!visibles || MOVIMIENTO_REDUCIDO) return;
  const p = lluvia3d.posiciones;
  const rapidez = 0.7 + proporcion;
  for (let i = 0; i < visibles; i += 1) {
    const k = i * 6;
    const caida = lluvia3d.velocidades[i] * rapidez;
    p[k + 1] -= caida;
    p[k + 4] -= caida;
    if (p[k + 1] < 0) {
      p[k + 1] += ALTO_LLUVIA;
      p[k + 4] += ALTO_LLUVIA;
    }
  }
  lluvia3d.lineas.geometry.attributes.position.needsUpdate = true;
}

function actualizarCielo() {
  const pal = paleta();
  if (!MOVIMIENTO_REDUCIDO && intensidad >= 45 && destello < 0.05 && Math.random() < 0.004) destello = 1;
  destello *= 0.86;
  const nubes = Math.min(intensidad / 70, 1) * 0.6;
  escena.background.set(pal.fondo).lerp(colorTemporal.set(pal.tormenta), nubes);
  if (destello > 0.02) escena.background.lerp(colorTemporal.set("#ffffff"), destello * 0.45);
  escena.fog.color.copy(escena.background);
  luzSol.intensity = 1.8 * (1 - nubes * 0.55) + destello * 2.5;
  luzCielo.intensity = 1.6 * (1 - nubes * 0.35);
}

function leerIntensidad() {
  const r = estado.resultado;
  intensidad = r?.series.lluvia_mm_h[estado.pasoActual] ?? 0;
  const indicador = $("#lluvia-3d");
  indicador.hidden = !r;
  indicador.textContent = intensidad > 0
    ? `Lluvia en este momento: ${numero(intensidad, 1)} mm/h`
    : "Sin lluvia en este momento";
}

function aplicarTema() {
  if (!renderer) return;
  luzCielo.groundColor.set(paleta().suelo);
  if (estado.escenario) construirEscena(estado.escenario);
}

// ---------------------------------------------------------------- actualización con los datos
function resultadoDe(id) {
  return estado.resultado?.sectores.find((s) => s.sector_id === id);
}

function actualizarColores() {
  for (const s of sectores3d) {
    const r = resultadoDe(s.id);
    let color = COLOR_SIN_DATOS;
    if (r) color = capa === "agua" ? COLOR_NEUTRO : NIVELES[r.nivel].color;
    s.malla.material.color.set(color);
    const elegido = s.id === estado.sectorSeleccionado;
    s.malla.material.emissive.set(elegido ? paleta().emisivo : "#000000");
    s.malla.material.emissiveIntensity = elegido ? 0.18 : 0;
    s.bordes.material.color.set(elegido ? paleta().seleccion : paleta().bordes);
  }
  actualizarEtiquetas();
}

function actualizarAgua(inmediato = false) {
  const r = estado.resultado;
  const k = estado.pasoActual;
  for (const s of sectores3d) {
    const cm = r?.series.profundidad_cm[s.id]?.[k] ?? 0;
    s.cm = cm;
    s.aguaObjetivo = (cm / 100) * AGUA_POR_METRO;
    s.agua.material.color.set(capa === "agua" ? colorAgua(cm) : "#bfe3ff");
    s.agua.material.opacity = capa === "agua" ? 0.78 : 0.38;
    if (inmediato) s.aguaActual = s.aguaObjetivo;
  }
  if (cauce3d && r && estado.escenario) {
    const { nivel_base_m: base, nivel_desborde_m: desborde } = estado.escenario.cauce;
    const nivel = r.series.nivel_cauce_m[k] ?? base;
    cauce3d.altoObjetivo = 0.06 + Math.max(nivel - base, 0) * 0.12;
    cauce3d.anchoObjetivo = ANCHO_CAUCE + Math.min(Math.max(nivel - desborde, 0) * 0.9, 1.4);
    if (inmediato) {
      cauce3d.altoActual = cauce3d.altoObjetivo;
      cauce3d.anchoActual = cauce3d.anchoObjetivo;
      cauce3d.malla.position.y = cauce3d.altoActual;
      cauce3d.malla.geometry.dispose();
      cauce3d.malla.geometry = geometriaCinta(cauce3d.puntos, cauce3d.anchoActual);
    }
  }
  actualizarEtiquetas();
}

function actualizarEtiquetas() {
  for (const s of sectores3d) {
    const r = resultadoDe(s.id);
    if (!r) {
      s.etiqueta.innerHTML = `<b>${escaparHTML(nombreCorto(s.nombre))}</b>`;
      continue;
    }
    const n = NIVELES[r.nivel];
    s.etiqueta.innerHTML =
      `<b><i style="background:${n.color}"></i>${n.icono} ${escaparHTML(nombreCorto(s.nombre))}</b>` +
      `<span>${numero(r.indice)}/100 · agua ${numero(s.cm)} cm</span>`;
    s.etiqueta.classList.toggle("elegida", s.id === estado.sectorSeleccionado);
  }
}

// ---------------------------------------------------------------- cámara y dibujo
function ubicarCamara() {
  const { az, el, dist, objetivo } = orbita;
  camara.position.set(
    objetivo.x + dist * Math.cos(el) * Math.sin(az),
    objetivo.y + dist * Math.sin(el),
    objetivo.z + dist * Math.cos(el) * Math.cos(az),
  );
  camara.lookAt(objetivo);
}

function ubicarEtiquetas() {
  const ancho = contenedor.clientWidth;
  const alto = contenedor.clientHeight;
  const v = new THREE.Vector3();
  for (const s of sectores3d) {
    v.copy(s.ancla);
    v.y = s.cima + s.aguaActual + 0.25;
    v.project(camara);
    const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    s.etiqueta.style.display = visible ? "" : "none";
    if (visible) {
      s.etiqueta.style.left = `${((v.x + 1) / 2) * ancho}px`;
      s.etiqueta.style.top = `${((1 - v.y) / 2) * alto}px`;
    }
  }
}

function suavizar() {
  for (const s of sectores3d) {
    s.aguaActual += (s.aguaObjetivo - s.aguaActual) * 0.18;
    s.agua.visible = s.aguaActual > 0.01;
    s.agua.scale.y = Math.max(s.aguaActual, 0.001);
  }
  if (cauce3d) {
    cauce3d.altoActual += (cauce3d.altoObjetivo - cauce3d.altoActual) * 0.18;
    cauce3d.malla.position.y = cauce3d.altoActual;
    const nuevoAncho = cauce3d.anchoActual + (cauce3d.anchoObjetivo - cauce3d.anchoActual) * 0.18;
    if (Math.abs(nuevoAncho - cauce3d.anchoActual) > 0.002) {
      cauce3d.malla.geometry.dispose();
      cauce3d.malla.geometry = geometriaCinta(cauce3d.puntos, nuevoAncho);
    }
    cauce3d.anchoActual = nuevoAncho;
  }
}

function bucle() {
  if (!activo) {
    animacion = null;
    return;
  }
  if (girando) orbita.az += 0.0015;
  suavizar();
  moverAutos();
  moverLluvia();
  actualizarCielo();
  ubicarCamara();
  renderer.render(escena, camara);
  ubicarEtiquetas();
  animacion = requestAnimationFrame(bucle);
}

function ajustarTamano() {
  if (!renderer) return;
  const ancho = contenedor.clientWidth;
  const alto = contenedor.clientHeight;
  if (!ancho || !alto) return;
  renderer.setSize(ancho, alto, false);
  camara.aspect = ancho / alto;
  camara.updateProjectionMatrix();
}

// ---------------------------------------------------------------- interacción
function ponerGiro(valor) {
  girando = valor;
  const boton = $("#boton-girar-3d");
  boton.classList.toggle("activo", girando);
  boton.setAttribute("aria-pressed", String(girando));
}

function iniciarControles(lienzo) {
  let inicio = null;
  let ultimo = null;
  lienzo.addEventListener("pointerdown", (e) => {
    inicio = { x: e.clientX, y: e.clientY };
    ultimo = { ...inicio };
    lienzo.setPointerCapture(e.pointerId);
  });
  lienzo.addEventListener("pointermove", (e) => {
    if (!ultimo) return;
    const dx = e.clientX - ultimo.x;
    const dy = e.clientY - ultimo.y;
    ultimo = { x: e.clientX, y: e.clientY };
    if (Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 4) return;
    ponerGiro(false);
    orbita.az -= dx * 0.006;
    orbita.el = Math.min(Math.max(orbita.el + dy * 0.005, 0.2), 1.45);
  });
  lienzo.addEventListener("pointerup", (e) => {
    const fueClic = inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 4;
    inicio = null;
    ultimo = null;
    if (fueClic) elegirSector(e);
  });
  lienzo.addEventListener("wheel", (e) => {
    e.preventDefault();
    orbita.dist = Math.min(Math.max(orbita.dist * (e.deltaY > 0 ? 1.1 : 0.9), orbita.min), orbita.max);
  }, { passive: false });
}

function elegirSector(evento) {
  const caja = renderer.domElement.getBoundingClientRect();
  const puntero = new THREE.Vector2(
    ((evento.clientX - caja.left) / caja.width) * 2 - 1,
    -((evento.clientY - caja.top) / caja.height) * 2 + 1,
  );
  raycaster.setFromCamera(puntero, camara);
  const impacto = raycaster.intersectObjects(sectores3d.map((s) => s.malla))[0];
  if (!impacto) return;
  estado.sectorSeleccionado = impacto.object.userData.sectorId;
  emitir("sector", estado.sectorSeleccionado);
}

function crearRenderer() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    renderer = null;
    return false;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  contenedor.prepend(renderer.domElement);

  escena = new THREE.Scene();
  escena.background = new THREE.Color(paleta().fondo);
  escena.fog = new THREE.Fog(paleta().fondo, 70, 200);
  camara = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  luzCielo = new THREE.HemisphereLight("#cfe3ff", paleta().suelo, 1.6);
  escena.add(luzCielo);
  luzSol = new THREE.DirectionalLight("#ffffff", 1.8);
  luzSol.position.set(-30, 50, 25);
  escena.add(luzSol);

  iniciarControles(renderer.domElement);
  new ResizeObserver(ajustarTamano).observe(contenedor);
  if (estado.escenario) construirEscena(estado.escenario);
  return true;
}

// ---------------------------------------------------------------- cambio entre 2D y 3D
function mostrar(modo) {
  const en3d = modo === "3d";
  if (en3d && !renderer && !crearRenderer()) {
    aviso("Este navegador no puede mostrar gráficos 3D (WebGL). Se mantiene el mapa 2D.", "error");
    return;
  }
  activo = en3d;
  $$("[data-vista-mapa]").forEach((b) => b.classList.toggle("activo", b.dataset.vistaMapa === modo));
  $("#mapa").hidden = en3d;
  contenedor.hidden = !en3d;
  const registrar = $("#boton-registrar-incidente");
  registrar.disabled = en3d;
  registrar.title = en3d ? "Vuelva al mapa 2D para registrar incidentes" : "Haga clic en el mapa para ubicar el incidente";
  if (en3d) {
    ajustarTamano();
    leerIntensidad();
    actualizarAgua(true);
    if (!animacion) animacion = requestAnimationFrame(bucle);
  } else {
    refrescarTamano();
  }
}

export function iniciarVista3D() {
  contenedor = $("#vista-3d");
  capaEtiquetas = $(".etiquetas-3d", contenedor);

  $$("[data-vista-mapa]").forEach((b) => b.addEventListener("click", () => mostrar(b.dataset.vistaMapa)));
  $("#boton-girar-3d").addEventListener("click", () => ponerGiro(!girando));
  $$("[data-capa]").forEach((b) => b.addEventListener("click", () => {
    capa = b.dataset.capa;
    actualizarColores();
    actualizarAgua();
  }));

  escuchar("escenario", (detalle) => { if (renderer) construirEscena(detalle); });
  escuchar("resultado", () => {
    leerIntensidad();
    actualizarColores();
    actualizarAgua();
  });
  escuchar("paso", () => {
    leerIntensidad();
    actualizarAgua();
  });
  escuchar("incidentes", () => { if (renderer) construirSocavones(); });
  escuchar("tema", aplicarTema);
  escuchar("sector", actualizarColores);
  escuchar("capa", (nueva) => {
    capa = nueva;
    actualizarColores();
    actualizarAgua();
  });
}
