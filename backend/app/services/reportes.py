"""Informes descargables de una simulación: PDF y Excel.

Responsable: Backend y Simulación.
El informe se arma con el mismo resultado que ve el panel: resumen, sectores, alertas,
series de tiempo e incidentes registrados. Todo se genera en memoria, sin archivos temporales.
"""
from datetime import datetime
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.graphics.shapes import Drawing, Polygon, PolyLine, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .. import config
from ..repos import incidentes as repo_incidentes
from ..schemas.incidente import TIPOS_INCIDENTE
from . import escenarios, fotos, orquestador

NIVELES = {
    "bajo": ("Bajo", "#16a36a"),
    "moderado": ("Moderado", "#fbb315"),
    "alto": ("Alto", "#f18a59"),
    "critico": ("Crítico", "#e84c4c"),
}
HUMEDAD = {"seco": "Seco", "normal": "Normal", "saturado": "Saturado"}
MARINO = "#0b1728"


def reunir(parametros: dict) -> dict:
    """Ejecuta la simulación y junta lo que necesitan los dos formatos."""
    resultado = orquestador.ejecutar(parametros)
    escenario = escenarios.detalle(escenarios.obtener(resultado["escenario_id"]))
    nombres = {f["properties"]["id"]: f["properties"]["nombre"]
               for f in escenario["sectores_geojson"]["features"]}
    incidentes = repo_incidentes.listar(escenario["id"])
    for inc in incidentes:
        inc["sector"] = nombres.get(inc["sector_id"], "Fuera de los sectores")
        inc["tipo_nombre"] = TIPOS_INCIDENTE.get(inc["tipo"], inc["tipo"])
    return {
        "resultado": resultado,
        "escenario": escenario,
        "incidentes": incidentes,
        "fotos": repo_incidentes.fotos(escenario["id"]),
        "generado": datetime.now().strftime("%d/%m/%Y %H:%M"),
    }


def _lluvia(p: dict) -> str:
    if p.get("origen_lluvia") in ("pronostico", "historico"):
        origen = "pronóstico real" if p["origen_lluvia"] == "pronostico" else "día real del archivo"
        return f"Lluvia de {origen} (Open-Meteo), {p['duracion_h']:g} h"
    return f"Lluvia simulada de {p['intensidad_mm_h']:g} mm/h durante {p['duracion_h']:g} h"


def _horas(minutos: float) -> str:
    return f"{int(minutos // 60)} h {int(minutos % 60):02d} min"


# ---------------------------------------------------------------- PDF
def _mapa(escenario: dict, niveles: dict, ancho: float, alto: float) -> Drawing:
    """Croquis de los sectores coloreados por nivel y del cauce."""
    sectores = escenario["sectores_geojson"]["features"]
    cauce = escenario["cauce_geojson"]["geometry"]["coordinates"]
    puntos = [p for f in sectores for p in f["geometry"]["coordinates"][0]] + list(cauce)
    min_x, max_x = min(p[0] for p in puntos), max(p[0] for p in puntos)
    min_y, max_y = min(p[1] for p in puntos), max(p[1] for p in puntos)
    margen = 10
    escala = min((ancho - 2 * margen) / (max_x - min_x), (alto - 2 * margen) / (max_y - min_y))
    dx = (ancho - (max_x - min_x) * escala) / 2
    dy = (alto - (max_y - min_y) * escala) / 2

    def xy(p):
        return dx + (p[0] - min_x) * escala, dy + (p[1] - min_y) * escala

    dibujo = Drawing(ancho, alto)
    dibujo.add(Rect(0, 0, ancho, alto, fillColor=colors.HexColor("#eef3f8"), strokeColor=colors.HexColor("#d5dee8")))
    for f in sectores:
        plano = [c for p in f["geometry"]["coordinates"][0] for c in xy(p)]
        color = colors.HexColor(NIVELES[niveles.get(f["properties"]["id"], "bajo")][1])
        dibujo.add(Polygon(plano, fillColor=color, fillOpacity=0.75, strokeColor=colors.white, strokeWidth=1))
    dibujo.add(PolyLine([c for p in cauce for c in xy(p)], strokeColor=colors.HexColor("#1e9bd1"), strokeWidth=2.5))
    for f in sectores:
        x, y = xy((f["properties"]["centroide"][1], f["properties"]["centroide"][0]))
        dibujo.add(String(x, y - 2, f["properties"]["nombre"][:30], fontSize=6, fontName="Helvetica", textAnchor="middle",
                          fillColor=colors.HexColor(MARINO)))
    return dibujo


def _tabla(filas: list[list], anchos: list[float], estilos: list | None = None) -> Table:
    tabla = Table(filas, colWidths=anchos, repeatRows=1)
    tabla.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(MARINO)),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f7fa")]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#d5dee8")),
        ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        *(estilos or []),
    ]))
    return tabla


def pdf(datos: dict) -> bytes:
    r, escenario = datos["resultado"], datos["escenario"]
    resumen, p = r["resumen"], r["parametros"]
    base = getSampleStyleSheet()
    normal = ParagraphStyle("normal", parent=base["Normal"], fontSize=9, leading=12)
    chico = ParagraphStyle("chico", parent=normal, fontSize=7.5, leading=10, textColor=colors.HexColor("#44556b"))
    celda = ParagraphStyle("celda", parent=normal, fontSize=8, leading=10)
    titulo = ParagraphStyle("titulo", parent=base["Title"], fontSize=19, textColor=colors.HexColor(MARINO),
                            alignment=0, spaceAfter=2)
    seccion = ParagraphStyle("seccion", parent=base["Heading2"], fontSize=12, textColor=colors.HexColor(MARINO),
                             spaceBefore=12, spaceAfter=6)

    def pie(lienzo, documento):
        lienzo.saveState()
        lienzo.setFont("Helvetica", 7)
        lienzo.setFillColor(colors.HexColor("#5b6c80"))
        lienzo.drawString(2 * cm, 1.2 * cm, "TAMYA · Prototipo académico con datos demostrativos · Emergencias reales: ECU 911")
        lienzo.drawRightString(A4[0] - 2 * cm, 1.2 * cm, f"Página {documento.page}")
        lienzo.restoreState()

    salida = BytesIO()
    documento = SimpleDocTemplate(salida, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
                                  topMargin=1.8 * cm, bottomMargin=2 * cm,
                                  title=f"Reporte de riesgo · {escenario['nombre']}", author="TAMYA")
    ancho = A4[0] - 4 * cm
    nivel_max = NIVELES[resumen["nivel_max"]][0]
    historia = [
        Paragraph("TAMYA · Reporte de riesgo por lluvia", titulo),
        Paragraph(f"{escenario['nombre']} · {escenario['region']}", normal),
        Paragraph(f"Generado el {datos['generado']} · {_lluvia(p)} · drenaje al {p['factor_drenaje'] * 100:.0f} % · "
                  f"suelo {HUMEDAD.get(p['humedad_suelo'], p['humedad_suelo']).lower()}", chico),
        Spacer(1, 8),
        Paragraph("Resumen", seccion),
        _tabla([
            ["Índice máximo", "Sectores en alerta", "Población expuesta", "Nivel máximo del cauce", "Lluvia acumulada"],
            [f"{resumen['indice_max']:.0f} / 100 ({nivel_max})",
             f"{resumen['sectores_en_alerta']} de {resumen['total_sectores']}",
             f"{resumen['poblacion_expuesta']:,}".replace(",", ".") + " hab.",
             f"{resumen['nivel_cauce_max_m']:.2f} m".replace(".", ",") + (" (desborde)" if resumen["desborde"] else ""),
             f"{resumen['lluvia_acumulada_mm']:.0f} mm"],
        ], [ancho / 5] * 5, [("FONTSIZE", (0, 1), (-1, 1), 10), ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
                             ("ALIGN", (0, 0), (-1, -1), "CENTER")]),
        Spacer(1, 4),
        Paragraph(f"Sector más comprometido: <b>{resumen['sector_mas_critico']}</b>. El cauce se desborda a los "
                  f"{str(format(resumen['nivel_desborde_m'], '.2f')).replace('.', ',')} m y alcanza su máximo a las {_horas(resumen['minuto_pico_cauce'])} "
                  "de iniciada la lluvia.", normal),
        Paragraph("Mapa de riesgo", seccion),
        _mapa(escenario, {s["sector_id"]: s["nivel"] for s in r["sectores"]}, ancho, 7.2 * cm),
        Paragraph("Croquis de los sectores del escenario. Verde: bajo · amarillo: moderado · naranja: alto · "
                  "rojo: crítico · línea azul: cauce.", chico),
        Paragraph("Sectores por prioridad", seccion),
    ]

    filas = [["#", "Sector", "Nivel", "Índice", "Agua máx.", "Pico", "Población", "Incidentes"]]
    estilos = []
    for i, s in enumerate(sorted(r["sectores"], key=lambda x: x["prioridad"]), start=1):
        filas.append([s["prioridad"], s["nombre"], NIVELES[s["nivel"]][0], f"{s['indice']:.0f}",
                      f"{s['profundidad_max_cm']:.0f} cm", _horas(s["minuto_pico"]),
                      f"{s['poblacion']:,}".replace(",", "."), s["incidentes"]])
        estilos.append(("BACKGROUND", (2, i), (2, i), colors.HexColor(NIVELES[s["nivel"]][1])))
    proporciones = [0.05, 0.3, 0.12, 0.09, 0.12, 0.12, 0.1, 0.1]
    historia.append(_tabla(filas, [ancho * x for x in proporciones], estilos))

    historia.append(Paragraph("Alertas generadas", seccion))
    if r["alertas"]:
        for a in r["alertas"]:
            historia.append(Paragraph(f"<b>{'Crítica' if a['tipo'] == 'critica' else 'Preventiva'}</b> · {a['mensaje']}", normal))
            historia.append(Spacer(1, 3))
    else:
        historia.append(Paragraph("Con esta lluvia ningún sector llega al nivel de alerta.", normal))

    historia.append(Paragraph("Incidentes registrados", seccion))
    if datos["incidentes"]:
        filas = [["Fecha", "Tipo", "Severidad", "Sector", "Descripción", "Foto"]]
        for inc in datos["incidentes"][:25]:
            archivo = fotos.ruta(datos["fotos"].get(inc["id"], ""))
            imagen = ""
            if archivo and archivo.suffix in (".jpg", ".png"):
                try:
                    imagen = Image(str(archivo), width=2.2 * cm, height=1.6 * cm, kind="proportional")
                except Exception:  # una foto dañada no debe impedir el informe
                    imagen = ""
            filas.append([inc["creado_en"][:16], Paragraph(inc["tipo_nombre"], celda), inc["severidad"].capitalize(),
                          Paragraph(inc["sector"], celda),
                          Paragraph(inc["descripcion"] + (" (demostrativo)" if inc["es_demo"] else ""), celda), imagen])
        historia.append(_tabla(filas, [ancho * x for x in (0.14, 0.16, 0.1, 0.16, 0.3, 0.14)]))
        if len(datos["incidentes"]) > 25:
            historia.append(Paragraph(f"Se muestran 25 de {len(datos['incidentes'])} incidentes. La lista completa está en el Excel.", chico))
    else:
        historia.append(Paragraph("No hay incidentes registrados en este escenario.", normal))

    historia += [
        Paragraph("Alcance y fuentes", seccion),
        Paragraph(config.AVISO_DEMO, chico),
        Paragraph("Los sectores, el cauce y los incidentes demostrativos son datos de práctica en una ubicación "
                  "referencial. El índice de riesgo combina la amenaza (agua estimada, velocidad de ascenso y presión del "
                  "cauce) con las condiciones del sector (población, vulnerabilidad, suelo e incidentes).", chico),
    ]
    documento.build(historia, onFirstPage=pie, onLaterPages=pie)
    return salida.getvalue()


# ---------------------------------------------------------------- Excel
def _hoja(libro: Workbook, titulo: str, encabezados: list[str], filas: list[list], anchos: list[int]):
    hoja = libro.create_sheet(titulo)
    hoja.append(encabezados)
    for celda in hoja[1]:
        celda.font = Font(bold=True, color="FFFFFF")
        celda.fill = PatternFill("solid", fgColor="0B1728")
        celda.alignment = Alignment(vertical="center", wrap_text=True)
    for fila in filas:
        hoja.append(fila)
    for i, ancho in enumerate(anchos, start=1):
        hoja.column_dimensions[get_column_letter(i)].width = ancho
    hoja.freeze_panes = "A2"
    return hoja


def excel(datos: dict) -> bytes:
    r, escenario = datos["resultado"], datos["escenario"]
    resumen, p = r["resumen"], r["parametros"]
    libro = Workbook()
    hoja = libro.active
    hoja.title = "Resumen"
    hoja.append(["TAMYA · Reporte de riesgo por lluvia"])
    hoja["A1"].font = Font(bold=True, size=14)
    for etiqueta, valor in [
        ("Escenario", escenario["nombre"]),
        ("Región", escenario["region"]),
        ("Generado", datos["generado"]),
        ("Lluvia", _lluvia(p)),
        ("Drenaje (%)", round(p["factor_drenaje"] * 100)),
        ("Humedad del suelo", HUMEDAD.get(p["humedad_suelo"], p["humedad_suelo"])),
        ("Índice máximo (0 a 100)", resumen["indice_max"]),
        ("Nivel máximo", NIVELES[resumen["nivel_max"]][0]),
        ("Sector más comprometido", resumen["sector_mas_critico"]),
        ("Sectores en alerta", resumen["sectores_en_alerta"]),
        ("Total de sectores", resumen["total_sectores"]),
        ("Población expuesta (hab.)", resumen["poblacion_expuesta"]),
        ("Nivel máximo del cauce (m)", resumen["nivel_cauce_max_m"]),
        ("Nivel de desborde (m)", resumen["nivel_desborde_m"]),
        ("Hay desborde", "Sí" if resumen["desborde"] else "No"),
        ("Lluvia acumulada (mm)", resumen["lluvia_acumulada_mm"]),
        ("Aviso", config.AVISO_DEMO),
    ]:
        hoja.append([etiqueta, valor])
    for fila in hoja.iter_rows(min_row=2, max_col=1):
        fila[0].font = Font(bold=True)
    hoja.column_dimensions["A"].width = 30
    hoja.column_dimensions["B"].width = 70

    hoja = _hoja(libro, "Sectores",
                 ["Prioridad", "Sector", "Nivel", "Índice", "Agua máxima (cm)", "Minuto del pico",
                  "Velocidad máxima (cm/h)", "Población", "Incidentes"],
                 [[s["prioridad"], s["nombre"], NIVELES[s["nivel"]][0], s["indice"], s["profundidad_max_cm"],
                   s["minuto_pico"], s["velocidad_max_cm_h"], s["poblacion"], s["incidentes"]]
                  for s in sorted(r["sectores"], key=lambda x: x["prioridad"])],
                 [10, 32, 12, 9, 17, 16, 22, 12, 12])
    for fila, s in zip(hoja.iter_rows(min_row=2), sorted(r["sectores"], key=lambda x: x["prioridad"])):
        fila[2].fill = PatternFill("solid", fgColor=NIVELES[s["nivel"]][1].lstrip("#").upper())

    series = r["series"]
    ids = [s["sector_id"] for s in r["sectores"]]
    nombres = {s["sector_id"]: s["nombre"] for s in r["sectores"]}
    _hoja(libro, "Series de tiempo",
          ["Minuto", "Lluvia (mm/h)", "Nivel del cauce (m)"] + [f"Agua en {nombres[i]} (cm)" for i in ids],
          [[m, series["lluvia_mm_h"][k], series["nivel_cauce_m"][k]] + [series["profundidad_cm"][i][k] for i in ids]
           for k, m in enumerate(series["minutos"])],
          [9, 14, 19] + [24] * len(ids))

    _hoja(libro, "Alertas", ["Tipo", "Sector", "Índice", "Agua máxima (cm)", "Mensaje"],
          [["Crítica" if a["tipo"] == "critica" else "Preventiva", a["sector_nombre"], a["indice"],
            a["profundidad_max_cm"], a["mensaje"]] for a in r["alertas"]],
          [12, 30, 9, 17, 110])

    _hoja(libro, "Incidentes",
          ["ID", "Fecha", "Tipo", "Severidad", "Sector", "Descripción", "Latitud", "Longitud",
           "Reportado por", "Demostrativo", "Con fotografía"],
          [[i["id"], i["creado_en"], i["tipo_nombre"], i["severidad"].capitalize(), i["sector"], i["descripcion"],
            i["lat"], i["lng"], i["reportado_por"], "Sí" if i["es_demo"] else "No",
            "Sí" if i["id"] in datos["fotos"] else "No"] for i in datos["incidentes"]],
          [6, 19, 28, 12, 28, 60, 11, 11, 22, 14, 15])

    salida = BytesIO()
    libro.save(salida)
    return salida.getvalue()
