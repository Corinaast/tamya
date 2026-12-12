"""Pruebas de los informes descargables y de las fotografías de incidentes.
Responsable: Alertas, IA y Pruebas.
"""
import base64
from io import BytesIO

from openpyxl import load_workbook

from app.services import fotos

# PNG válido de 1 x 1 píxel
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)
FOTO = "data:image/png;base64," + base64.b64encode(PNG).decode()
INCIDENTE = {"escenario_id": "sd-urbano", "tipo": "socavon", "severidad": "grave",
             "descripcion": "Socavón frente a la escuela", "lat": -0.2493, "lng": -79.1705}


def test_reporte_pdf(cliente, parametros_intensa):
    r = cliente.post("/api/reportes/pdf", json=parametros_intensa)
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert "attachment" in r.headers["content-disposition"] and ".pdf" in r.headers["content-disposition"]
    assert r.content[:5] == b"%PDF-" and len(r.content) > 3000


def test_reporte_excel_tiene_las_hojas_y_los_sectores(cliente, parametros_intensa):
    r = cliente.post("/api/reportes/excel", json=parametros_intensa)
    assert r.status_code == 200
    libro = load_workbook(BytesIO(r.content))
    assert libro.sheetnames == ["Resumen", "Sectores", "Series de tiempo", "Alertas", "Incidentes"]
    assert libro["Sectores"].max_row == 9          # encabezado y ocho sectores
    assert libro["Series de tiempo"].max_row == 38  # encabezado y 37 pasos de 10 minutos
    assert libro["Sectores"]["A2"].value == 1      # ordenado por prioridad


def test_reporte_de_escenario_inexistente(cliente, parametros_intensa):
    datos = {**parametros_intensa, "escenario_id": "no-existe"}
    assert cliente.post("/api/reportes/pdf", json=datos).status_code == 404
    assert cliente.post("/api/reportes/excel", json=datos).status_code == 404


def test_incidente_con_foto_se_guarda_se_sirve_y_se_borra(cliente):
    r = cliente.post("/api/incidentes", json={**INCIDENTE, "foto": FOTO})
    assert r.status_code == 201
    creado = r.json()
    assert creado["foto_url"] == f"/api/incidentes/{creado['id']}/foto"
    assert "foto" not in creado

    foto = cliente.get(creado["foto_url"])
    assert foto.status_code == 200
    assert foto.headers["content-type"] == "image/png"
    assert foto.content == PNG
    assert len(list(fotos.carpeta().iterdir())) == 1

    assert cliente.delete(f"/api/incidentes/{creado['id']}").status_code == 204
    assert list(fotos.carpeta().iterdir()) == []
    assert cliente.get(creado["foto_url"]).status_code == 404


def test_incidente_sin_foto(cliente):
    creado = cliente.post("/api/incidentes", json=INCIDENTE).json()
    assert creado["foto_url"] is None
    assert cliente.get(f"/api/incidentes/{creado['id']}/foto").status_code == 404


def test_foto_que_no_es_imagen_se_rechaza(cliente):
    falsa = "data:image/png;base64," + base64.b64encode(b"<script>alert(1)</script>").decode()
    assert cliente.post("/api/incidentes", json={**INCIDENTE, "foto": falsa}).status_code == 422
    otro_tipo = "data:text/html;base64," + base64.b64encode(PNG).decode()
    assert cliente.post("/api/incidentes", json={**INCIDENTE, "foto": otro_tipo}).status_code == 422
    assert not fotos.carpeta().exists() or list(fotos.carpeta().iterdir()) == []


def test_el_reporte_incluye_el_incidente_con_foto(cliente, parametros_intensa):
    cliente.post("/api/incidentes", json={**INCIDENTE, "foto": FOTO})
    assert cliente.post("/api/reportes/pdf", json=parametros_intensa).content[:5] == b"%PDF-"
    libro = load_workbook(BytesIO(cliente.post("/api/reportes/excel", json=parametros_intensa).content))
    filas = list(libro["Incidentes"].iter_rows(min_row=2, values_only=True))
    assert any(f[5] == INCIDENTE["descripcion"] and f[10] == "Sí" for f in filas)
