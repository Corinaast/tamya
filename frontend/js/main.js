// Punto de entrada del panel · Responsable: Frontend y UX
// Fase 0: navegación entre pestañas. Las demás funciones se agregan en las fases siguientes.
const pestanas = document.querySelectorAll('.pestana');
const vistas = document.querySelectorAll('.vista');

pestanas.forEach((pestana) => {
  pestana.addEventListener('click', () => {
    pestanas.forEach((p) => p.classList.toggle('activa', p === pestana));
    vistas.forEach((vista) => { vista.hidden = vista.id !== pestana.dataset.vista; });
  });
});

console.log('TAMYA · esqueleto del panel listo');
