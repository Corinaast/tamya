# Cómo trabajamos en TAMYA

## Ramas
* `main`: versión estable que se presenta. Solo recibe cambios desde `develop` al cerrar una fase.
* `develop`: integración del equipo.
* `feature/<modulo>-<tarea>`: una rama por tarea. Ejemplo: `feature/mapa-capa-agua`.

## Flujo diario
```powershell
git switch develop
git pull
git switch -c feature/<modulo>-<tarea>
# ...trabajar...
git add <archivos>
git commit -m "feat(mapa): capa de nivel de agua por tiempo"
git push -u origin feature/<modulo>-<tarea>
```
Luego abra un Pull Request hacia `develop`. Otro integrante lo revisa y la Coordinación lo fusiona
cuando las pruebas de GitHub Actions están en verde.

## Mensajes de commit
`tipo(módulo): descripción` con tipo `feat`, `fix`, `docs`, `test`, `style` o `refactor`.

## Reglas
1. Cada integrante modifica solo los archivos de su módulo. Si necesita un cambio en otro módulo,
   abre un issue y lo coordina con su responsable.
2. Nunca suba `.env`, `.venv` ni la base `tamya.db`.
3. Antes de un Pull Request ejecute `scripts\pruebas.ps1` y revise la consola del navegador (F12).
