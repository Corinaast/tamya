# Calibración del modelo de TAMYA

**Autor:** Yeiko Vélez · Líder de backend y motor de simulación
**Fase 5 · Miércoles 9 de diciembre de 2026**

> Prototipo académico con datos demostrativos. La calibración compara el motor
> con valores de referencia didácticos; no se ajustó con mediciones reales.

## 1. Qué se calibró y contra qué

Se ejecutaron las tres lluvias didácticas (moderada 12 mm/h por 2 h, intensa
30 mm/h por 3 h y extrema 60 mm/h por 4 h) sobre los tres escenarios, con
drenaje normal (1,0), humedad del suelo 0,5 y patrón uniforme. Los resultados
se compararon con la tabla de referencia del tutor (sección 3.7 de la guía).

## 2. Resultados frente a la referencia

[pegar aquí la tabla de la sección 1 de la salida]

**Lectura:** [Ej.: el índice máximo queda dentro de ±[X] puntos de la referencia
en los nueve casos; el nivel coincide en [n] de 9 y el conteo de sectores en
alerta en [n] de 9. Anotar los casos que no coinciden y su causa probable.]

## 3. Umbrales de quiebre

El sistema repite la simulación con intensidades de 2 a 150 mm/h, de 2 en 2, y
registra la primera con la que cada sector llega a Alto (índice ≥ 50) y a
Crítico (índice ≥ 75).

[pegar aquí las tablas de la sección 2 de la salida, una por escenario]

**Verificación de coherencia:** en los [n] sectores de los tres escenarios el
Crítico nunca aparece antes que el Alto. [Si hay None: ese sector no llega a
ese nivel ni con 150 mm/h.] El índice máximo no baja al subir la lluvia en
ningún escenario (sección 3 de la salida).

## 4. Análisis de sensibilidad de los pesos

Se multiplicó cada peso por 0,8 y por 1,2, se renormalizó su grupo para que
siguiera sumando 1 y se repitió la lluvia intensa.

[pegar aquí las tablas de la sección 5 de la salida]

**Conclusiones** *(confirmar con los datos)*:
- *Los factores más sensibles son [...]: al moverlos un 20 % cambian [el índice
  en X puntos / el conteo de sectores en alerta].*
- *Los menos sensibles son [...]; su peso puede discutirse sin alterar los resultados.*
- *El sector de mayor riesgo [cambia / no cambia] ante estas variaciones, por lo
  que la priorización de zonas es [robusta / sensible].*

## 5. Rendimiento

Una simulación tarda unos [X] ms y el barrido completo de umbrales unos [Y] ms
(referencia: 2 ms y 80 ms), suficiente para recalcular en vivo en el modo emergencia.

## 6. Límites de la calibración

- Los pesos y los umbrales son decisiones didácticas, no salen de datos observados.
- Algunos detalles del modelo no estaban definidos en la guía y se fijaron con
  supuestos documentados en `simulador.py` (conversión de la humedad en
  multiplicador, bloqueo del drenaje por remanso y presión del cauce).
- No hay mediciones reales con las que validar el modelo, por lo que el índice
  sirve para comparar escenarios entre sí y no como pronóstico.
- Ante una emergencia real: ECU 911.