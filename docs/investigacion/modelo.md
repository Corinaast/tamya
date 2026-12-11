# Modelo hidrológico y de riesgo de TAMYA

**Autor:** Yeiko Vélez · Líder de backend y motor de simulación
**Fase 1 · Martes 8 de diciembre de 2026**

> Prototipo académico con datos demostrativos. El modelo es conceptual y
> didáctico: no pronostica el clima ni reemplaza estudios hidráulicos.

## 1. Qué tiene que resolver el modelo

TAMYA recibe una lluvia (intensidad en mm/h y duración en horas) y calcula,
cada 10 minutos, cuánta agua hay en el cauce y en cada sector. Con esos
valores obtiene un índice de riesgo de 0 a 100 por sector. La simulación
dura lo que dura la lluvia más 3 horas de recesión, para ver cómo baja el agua.

## 2. Conceptos investigados

**Intensidad de lluvia e hietograma.** La intensidad es cuánta lluvia cae por
unidad de tiempo (mm/h). El hietograma es la gráfica de esa intensidad en el
tiempo. TAMYA usa dos formas con el mismo volumen total: uniforme (la lluvia
cae igual todo el tiempo) y de pico (concentrada en un momento). A igual
volumen, la de pico es más peligrosa porque el agua llega más rápido de lo
que el drenaje puede evacuar. (Chow et al., 1988)

**Escorrentía y método racional.** No toda la lluvia se convierte en agua que
corre por la superficie: parte se infiltra. El coeficiente de escorrentía C
(entre 0 y 1) indica qué fracción corre. El método racional estima el caudal
pico como Q = C · i · A, con A el área. Un sector muy pavimentado tiene C alto
y uno con mucho suelo natural tiene C bajo. (Chow et al., 1988)

**Capacidad de drenaje.** Es cuánta agua por unidad de tiempo puede evacuar la
red de drenaje del sector. Mientras la escorrentía sea menor que el drenaje no
se acumula agua. Cuando la supera, el exceso se acumula en la superficie.

**Embalse lineal.** Representa un cauce como un depósito que se llena con la
lluvia de su cuenca y se vacía en proporción a lo que contiene: salida = R / K,
donde K es la constante de recesión en horas. Es muy simple, pero reproduce
bien que el río sube mientras llueve y baja lentamente después. (Chow et al.,
1988)

**Riesgo = amenaza, vulnerabilidad y exposición.** La amenaza es qué tan
fuerte es el fenómeno (cuánta agua). La vulnerabilidad es qué tan susceptible
es el sector a sufrir daño (población vulnerable, suelo, socavones). La
exposición es cuánto hay en juego (personas e infraestructura crítica). Un
fenómeno sin personas ni bienes expuestos no genera un desastre. (IPCC, 2012)

**Clasificación de lluvias.** Las instituciones meteorológicas del Ecuador,
como el INAMHI, clasifican la lluvia por su intensidad. Los presets de TAMYA
(moderada 12 mm/h, intensa 30 mm/h, extrema 60 mm/h) son valores didácticos
para que el equipo compare escenarios y **no** equivalen a esa clasificación
oficial. *(Pendiente: confirmar los umbrales oficiales del INAMHI y citarlos.)*

**Herramientas.** FastAPI recibe peticiones HTTP, Pydantic v2 valida los
parámetros (por ejemplo, rechaza una intensidad mayor a 150 mm/h) y el módulo
`sqlite3` de Python guarda el historial en un solo archivo local.

## 3. Fórmulas del modelo

Todo se calcula en pasos de Δt = 10 min = 1/6 h.

### 3.1 Cauce (embalse lineal)

```
R ← R + (i · Cb · h − R / K) · Δt
N = N0 + g · R
```

- `i`: intensidad de lluvia (mm/h)
- `Cb`: escorrentía de la cuenca
- `h`: multiplicador de humedad previa del suelo (suelo más húmedo, más agua corre)
- `K`: constante de recesión en horas
- `R`: volumen almacenado en el cauce
- `N`: nivel del cauce en metros, `N0` su nivel base y `g` un factor de conversión

**Interpretación:** en cada paso entra `i · Cb · h` y sale `R / K`. Mientras
llueve, la entrada supera la salida y el nivel sube. Cuando para la lluvia,
solo queda la salida y el cauce baja de forma gradual.

### 3.2 Lámina de agua local en cada sector

```
A ← máx(0, A + (i · C · h − D · F · (1 − bloqueo)) · Δt)
lámina = A · Fc / 10
Fc = 1 + 4 · (1 − elevación relativa) · planitud
```

- `C`: escorrentía del sector
- `D`: capacidad de drenaje del sector
- `F`: factor de drenaje del simulador (1 es normal, menos de 1 es drenaje obstruido)
- `bloqueo`: reducción del drenaje por remanso cuando el cauce desborda
- `Fc`: factor de acumulación. Los sectores bajos y planos acumulan más agua

**Interpretación:** `A` crece solo cuando la escorrentía `i · C · h` supera lo
que el drenaje evacua. El `máx(0, …)` impide que el agua acumulada sea negativa.

### 3.3 Aporte del desborde

```
aporte = desborde en m · 100 · 0,6 · e^(−d/250) · (0,4 + 0,6 · (1 − elevación relativa))
```

`d` es la distancia del sector al cauce en metros. Si el cauce desborda, los
sectores **cercanos y bajos** reciben más agua del río. La exponencial hace
que el efecto caiga rápido con la distancia.

### 3.4 Índice de Riesgo por Inundación (IRI)

```
IRI = 100 · A^0,75 · (0,45 + 0,55 · C)
C = 0,5 · V + 0,5 · E
```

Aquí `A` es la **amenaza**, `V` la vulnerabilidad y `E` la exposición, las tres
entre 0 y 1. (No confundir con la `A` de agua acumulada del punto 3.2.)

**Interpretación:** la amenaza manda, porque sin agua no hay inundación. El
exponente 0,75 hace que una amenaza moderada ya pese de forma notable. El
contexto `C` (vulnerabilidad y exposición) modula el resultado entre un 45 %
y un 100 %. Así, una misma cantidad de agua da un índice mayor en un sector
con más gente vulnerable que en uno despoblado.

## 4. Pesos del índice y por qué tienen ese valor

| Grupo | Factor | Peso | Cómo se normaliza | Por qué ese peso |
|---|---|---|---|---|
| Amenaza | Profundidad de agua estimada | 0,55 | (lámina / 35 cm)^0,85 | *(completar)* |
| Amenaza | Sobrecarga del drenaje | 0,20 | (escorrentía pico / drenaje − 1) / 1,5 | *(completar)* |
| Amenaza | Presión del cauce cercano | 0,25 | nivel máximo frente al desborde y cercanía | *(completar)* |
| Vulnerabilidad | Población vulnerable | 0,35 | porcentaje / 50 | *(completar)* |
| Vulnerabilidad | Susceptibilidad del suelo | 0,35 | valor del escenario de 0 a 1 | *(completar)* |
| Vulnerabilidad | Socavones e incidentes | 0,30 | incidentes / 3 | *(completar)* |
| Exposición | Densidad de población | 0,60 | densidad / densidad máxima del escenario | *(completar)* |
| Exposición | Infraestructura crítica | 0,40 | elementos / 3 | *(completar)* |

**Justificación propuesta** (ajústala con el equipo en la reunión):

- **Profundidad 0,55.** Es el efecto directo y visible de la inundación: la
  altura del agua determina si se puede caminar, si entra a las casas o si
  quedan atrapados vehículos. Por eso es el factor dominante de la amenaza.
- **Sobrecarga del drenaje 0,20.** Indica que la red no da abasto, pero es una
  causa de la profundidad y no el daño en sí, así que pesa menos.
- **Presión del cauce 0,25.** Un río cerca del desborde agrava la situación,
  pero solo afecta a los sectores próximos, por eso su peso es intermedio.
- **Población vulnerable 0,35 y suelo 0,35.** Son las dos condiciones de base
  que más determinan el daño, y se les da el mismo peso porque ninguna es
  claramente más importante que la otra.
- **Socavones 0,30.** Es un factor real pero puntual: depende de cuántos
  incidentes se hayan registrado (se satura en 3). Pesa un poco menos que
  los dos anteriores.
- **Densidad 0,60 e infraestructura crítica 0,40.** La cantidad de personas es
  la medida principal de exposición. La infraestructura crítica (hospitales,
  vías, escuelas) se suma porque su afectación multiplica las consecuencias.

Cada grupo suma 1,0 (0,55 + 0,20 + 0,25; 0,35 + 0,35 + 0,30; 0,60 + 0,40).
Los pesos son una decisión didáctica y no salen de un estudio estadístico.

## 5. Niveles de riesgo y alertas

| Nivel | Índice | Señal | Alerta |
|---|---|---|---|
| Bajo | 0 a 24,9 | ● verde | Ninguna |
| Moderado | 25 a 49,9 | ▲ amarillo | Ninguna, solo seguimiento |
| Alto | 50 a 74,9 | ◆ naranja | Preventiva |
| Crítico | 75 a 100 | ■ rojo | Crítica |

El color nunca va solo: cada nivel tiene ícono y nombre, para que lo entienda
una persona con daltonismo o quien imprima el reporte en blanco y negro.

## 6. Cálculo a mano de un paso de 10 minutos

> Los valores son **de práctica**, inventados para entender la mecánica. No
> corresponden a ningún escenario real de `escenarios.json`.

**Datos:** i = 30 mm/h, C = 0,7, h = 1,0, D = 12, F = 1, bloqueo = 0,
Δt = 1/6 h, A inicial = 0.

**Paso 1.**
- Escorrentía = i · C · h = 30 · 0,7 · 1,0 = **21**
- Drenaje efectivo = D · F · (1 − bloqueo) = 12 · 1 · 1 = **12**
- Diferencia = 21 − 12 = 9, positiva
- A = máx(0, 0 + 9 · 1/6) = **1,5**

**Paso 2** (misma lluvia): A = 1,5 + 9 · 1/6 = **3,0**. El agua sigue subiendo
mientras la escorrentía supere al drenaje.

**Lámina:** con elevación relativa 0,5 y planitud 0,75,
Fc = 1 + 4 · 0,5 · 0,75 = 2,5. Entonces lámina = 1,5 · 2,5 / 10 = **0,375**
en el paso 1.

**Comprobación clave (drenaje fuerte):** con D = 25, el drenaje efectivo es 25
y la diferencia es 21 − 25 = −4. Entonces A = máx(0, 0 − 4/6) = **0**. La
lámina solo sube cuando la escorrentía supera al drenaje, y el `máx(0, …)`
evita valores negativos.

**Cauce (un paso):** con Cb = 0,6, K = 2 h, R = 0:
- Paso 1: R = 0 + (30 · 0,6 · 1 − 0/2) · 1/6 = **3,0**
- Paso 2: R = 3,0 + (18 − 3,0/2) · 1/6 = 3,0 + 2,75 = **5,75**

R sube, pero cada vez más despacio, porque la salida R / K crece a medida que
se llena el cauce.

## 7. Resultados de referencia (meta de la fase 3)

Valores del índice máximo con las lluvias didácticas, según la calibración del tutor:

| Escenario | Moderada 12 mm/h · 2 h | Intensa 30 mm/h · 3 h | Extrema 60 mm/h · 4 h |
|---|---|---|---|
| Ciudad ribereña (Santo Domingo) | 1,7 · Bajo | 56,6 · Alto | 82,1 · Crítico |
| Llanura costera (Los Ríos) | 11,6 · Bajo | 72,6 · Alto | 82,5 · Crítico |
| Ladera andina (Pichincha) | 0,0 · Bajo | 49,5 · Moderado | 82,2 · Crítico |

Si el motor del equipo da valores muy distintos, alguna fórmula no coincide.
En La Hondonada con lluvia intensa se espera una lámina de unos 20 cm.

## 8. Límites del modelo

- Es un modelo **conceptual**, no hidráulico. No resuelve el flujo del agua
  por calles ni por terreno.
- Usa **datos demostrativos** y sectores ficticios con ubicación referencial.
- **No pronostica**: no sabe si lloverá mañana. Solo simula lo que el usuario configura.
- Los pesos y los umbrales son **decisiones didácticas**, no calibraciones con
  mediciones reales.
- No es un servicio oficial de alerta. Ante una emergencia real: **ECU 911**.

## 9. Referencias

Chow, V. T., Maidment, D. R., & Mays, L. W. (1988). *Applied hydrology*. McGraw-Hill.

IPCC. (2012). *Managing the risks of extreme events and disasters to advance climate change adaptation* (SREX). Cambridge University Press.

FastAPI. (s. f.). *FastAPI documentation*. https://fastapi.tiangolo.com

Pydantic. (s. f.). *Pydantic documentation*. https://docs.pydantic.dev

SQLite. (s. f.). *SQLite documentation*. https://www.sqlite.org/docs.html