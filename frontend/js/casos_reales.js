// Casos reales en Ecuador: fotografías de incidentes que sí ocurrieron, con su autor y licencia.
// Son de consulta: no entran en la simulación ni cambian la vulnerabilidad de ningún sector.
// Las fotos están en assets/incidentes/ y sus créditos completos en assets/incidentes/CREDITOS.md.
import { $, escaparHTML } from "./ui.js";

const COMMONS = "https://commons.wikimedia.org/wiki/File:";
const CC_BY_SA_4 = { nombre: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/deed.es" };
const DOMINIO_PUBLICO = { nombre: "Dominio público", url: "" };
const COPERNICUS = { nombre: "Uso libre con atribución (Copernicus)", url: "" };

export const CASOS_REALES = [
  {
    id: "alausi-ladera",
    tipo: "Deslizamiento",
    titulo: "Deslizamiento de Alausí",
    lugar: "Alausí, Chimborazo",
    fecha: "26 de marzo de 2023",
    foto: "alausi-2023-ladera.jpg",
    alt: "Ladera desprendida sobre las casas de Alausí, con la tierra removida hasta el borde del barrio.",
    texto: "La noche del 26 de marzo de 2023 una ladera se desprendió sobre varios barrios de Alausí, después de semanas de lluvias. La tierra cubrió viviendas y un tramo de la Panamericana. La foto es del día siguiente.",
    autor: "Bolívar Parra / Presidencia de la República del Ecuador",
    licencia: DOMINIO_PUBLICO,
    fuente: COMMONS + "Deslave_de_Alaus%C3%AD.jpg",
  },
  {
    id: "alausi-panoramica",
    tipo: "Deslizamiento",
    titulo: "Alausí: la ladera completa",
    lugar: "Alausí, Chimborazo",
    fecha: "27 de marzo de 2023",
    foto: "alausi-2023-panoramica.jpg",
    alt: "Vista general de la montaña de Alausí con la franja de tierra desprendida que llega hasta la ciudad.",
    texto: "Vista general del mismo deslizamiento, tomada el 27 de marzo de 2023. Se aprecia el tamaño de la masa de tierra frente a la ciudad, que queda al pie de la ladera.",
    autor: "Bolívar Parra / Presidencia de la República del Ecuador",
    licencia: DOMINIO_PUBLICO,
    fuente: COMMONS + "Deslave_de_Alaus%C3%AD_2023.jpg",
  },
  {
    id: "alausi-junio",
    tipo: "Deslizamiento",
    titulo: "Alausí, tres meses después",
    lugar: "Alausí, Chimborazo",
    fecha: "15 de junio de 2023",
    foto: "alausi-2023-junio.jpg",
    alt: "Valle de Alausí en un día nublado; en la montaña del fondo se ve la cicatriz clara del deslizamiento.",
    texto: "En junio de 2023 la cicatriz del deslizamiento seguía a la vista sobre la ciudad, junto al trazado de la Panamericana.",
    autor: "Arabsalam",
    licencia: CC_BY_SA_4,
    fuente: COMMONS + "Panamericana_Alaus%C3%AD_Ecuador_1557.jpg",
  },
  {
    id: "zaruma-socavon",
    tipo: "Socavón",
    titulo: "Socavón en el centro de Zaruma",
    lugar: "Zaruma, El Oro",
    fecha: "Diciembre de 2021 · foto del 6 de enero de 2022",
    foto: "zaruma-2022-socavon.jpg",
    alt: "Calle del centro de Zaruma con una excavadora y obreros trabajando junto al hundimiento, entre casas patrimoniales.",
    texto: "En diciembre de 2021 el suelo se hundió en pleno centro de Zaruma. El Gobierno atribuyó el hundimiento a la minería ilegal bajo la ciudad. La foto muestra los trabajos en la zona en enero de 2022.",
    autor: "Eduardo Santillán / Presidencia de la República del Ecuador",
    licencia: DOMINIO_PUBLICO,
    fuente: COMMONS + "CANT%C3%93N_ZARUMA_-_SOCAV%C3%93N_Y_MINER%C3%8DA_ILEGAL.jpg",
  },
  {
    id: "puyo-calle",
    tipo: "Calle anegada",
    titulo: "Lluvias en el Puyo",
    lugar: "Puyo, Pastaza",
    fecha: "25 de junio de 2015",
    foto: "puyo-2015-calle.jpg",
    alt: "Calle empedrada del Puyo con el agua de lluvia corriendo y empozada a un costado.",
    texto: "Una calle del Puyo con el agua corriendo por la calzada después de la lluvia. Quien tomó la foto la describe así: «No existe alcantarillas».",
    autor: "Wendy Jimpikit",
    licencia: CC_BY_SA_4,
    fuente: COMMONS + "Las_lluvias_en_el_Puyo.JPG",
  },
  {
    id: "babahoyo-nino",
    tipo: "Inundación",
    titulo: "Babahoyo durante el fenómeno de El Niño",
    lugar: "Babahoyo, Los Ríos",
    fecha: "1980, según quien publicó la foto",
    foto: "babahoyo-el-nino.jpg",
    alt: "Fotografía antigua en blanco y negro: casas de caña y madera con el agua hasta media pared.",
    texto: "Casas de Babahoyo con el agua a media pared durante un fenómeno de El Niño. Es una fotografía antigua; el año es el que indica quien la publicó.",
    autor: "Etinar",
    licencia: CC_BY_SA_4,
    fuente: COMMONS + "Babahoyo_en_el_Fen%C3%B3meno_del_Ni%C3%B1o.jpg",
  },
  {
    id: "manabi-2025",
    tipo: "Inundación",
    titulo: "Inundaciones en Manabí vistas desde el satélite",
    lugar: "Rocafuerte, Charapotó y Crucita, Manabí",
    fecha: "24 de febrero a 2 de marzo de 2025",
    foto: "manabi-2025-copernicus.jpg",
    alt: "Imagen de satélite de la zona de Rocafuerte y Charapotó con las áreas inundadas marcadas en tonos de azul.",
    texto: "Desde enero de 2025 las lluvias afectaron a 23 de las 24 provincias y a cerca de 20.000 personas, y se declaró la emergencia en ocho provincias de la Costa. En azul, las zonas inundadas entre el 24 de febrero y el 2 de marzo.",
    autor: "Unión Europea, datos del Servicio de Gestión de Emergencias de Copernicus",
    licencia: COPERNICUS,
    fuente: COMMONS + "Flooding_in_Ecuador_(Copernicus_2025-03-04).png",
  },
  {
    id: "guayas-2026",
    tipo: "Inundación",
    titulo: "Desbordamiento del río Babahoyo",
    lugar: "Guayas y Los Ríos",
    fecha: "3 de marzo de 2026",
    foto: "guayas-los-rios-2026-copernicus.jpg",
    alt: "Imagen de radar de satélite con las zonas inundadas en rojo a los dos lados del río Babahoyo.",
    texto: "La lluvia intensa de la tarde del 3 de marzo de 2026 inundó las dos orillas del río Babahoyo, al noreste de Guayaquil, y afectó vías y barrios de Guayas y Los Ríos. En rojo, las zonas con agua.",
    autor: "Unión Europea, imágenes Copernicus Sentinel-1",
    licencia: COPERNICUS,
    fuente: COMMONS + "Flooding_in_the_Guayas_and_Los_R%C3%ADos_Provinces,_Ecuador_(Copernicus_2026-03-09).png",
  },
];

const RUTA = "assets/incidentes/";

function credito(c) {
  const licencia = c.licencia.url
    ? `<a href="${c.licencia.url}" target="_blank" rel="noopener">${escaparHTML(c.licencia.nombre)}</a>`
    : escaparHTML(c.licencia.nombre);
  return `Foto: ${escaparHTML(c.autor)} · ${licencia} · <a href="${c.fuente}" target="_blank" rel="noopener">Wikimedia Commons</a>`;
}

function tarjeta(c) {
  return `
    <article class="caso-real" role="listitem">
      <button class="caso-foto" data-caso="${c.id}" aria-label="Ampliar la foto: ${escaparHTML(c.titulo)}">
        <img src="${RUTA}${c.foto}" alt="${escaparHTML(c.alt)}" loading="lazy" width="1280" height="853">
        <span class="caso-tipo">${escaparHTML(c.tipo)}</span>
      </button>
      <div class="caso-cuerpo">
        <h4>${escaparHTML(c.titulo)}</h4>
        <p class="caso-dato">${escaparHTML(c.lugar)} · ${escaparHTML(c.fecha)}</p>
        <p class="caso-texto">${escaparHTML(c.texto)}</p>
        <p class="caso-credito">${credito(c)}</p>
      </div>
    </article>`;
}

function ampliar(c) {
  const dialogo = $("#dialogo-caso");
  $("#caso-ampliado-foto").src = RUTA + c.foto;
  $("#caso-ampliado-foto").alt = c.alt;
  $("#caso-ampliado-titulo").textContent = c.titulo;
  $("#caso-ampliado-dato").textContent = `${c.lugar} · ${c.fecha}`;
  $("#caso-ampliado-credito").innerHTML = credito(c);
  dialogo.showModal();
}

export function iniciarCasosReales() {
  const lista = $("#lista-casos-reales");
  if (!lista) return;
  lista.innerHTML = CASOS_REALES.map(tarjeta).join("");
  lista.addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-caso]");
    const caso = boton && CASOS_REALES.find((c) => c.id === boton.dataset.caso);
    if (caso) ampliar(caso);
  });
  const dialogo = $("#dialogo-caso");
  $("#caso-ampliado-cerrar").addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("click", (evento) => { if (evento.target === dialogo) dialogo.close(); });
}
