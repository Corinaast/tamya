# Investigación GIS

Responsable: Corina Acosta · Fase 1

Este documento reúne lo que investigué antes de dibujar el primer sector de TAMYA. Mi tarea en el equipo es la parte geográfica, así que necesitaba entender cuatro cosas antes de escribir código. Quería saber en qué formato se guarda un barrio, con qué herramienta se lo muestra en un mapa, con qué cálculo se decide a qué barrio pertenece un punto y cómo se inundan de verdad los lugares que iba a imitar.

## 1. GeoJSON

GeoJSON es un formato de texto para describir lugares, y su norma vigente es el RFC 7946 (Butler et al., 2016). De esa norma me quedé con tres piezas. Un Polygon es una geometría hecha de anillos lineales, donde cada anillo es una línea cerrada de cuatro posiciones o más cuya primera y última posición son idénticas. Un Feature envuelve una geometría y le agrega propiedades, que en mi caso serían el nombre del barrio, su población o su drenaje. Una FeatureCollection es la lista que agrupa varios Feature, de modo que un escenario completo de TAMYA cabe en una sola colección con un Feature por sector (Butler et al., 2016).

Lo que más me costó fue el orden de las coordenadas. La norma dice que los dos primeros elementos de una posición son "longitude and latitude, or easting and northing, precisely in that order" (Butler et al., 2016, sección 3.1.1). Yo estaba acostumbrada a decir primero la latitud, como en cualquier aplicación de mapas del celular. La explicación que encontré es que GeoJSON trata la posición como un par x, y, y la longitud es la x porque mide el desplazamiento horizontal. Con Santo Domingo el riesgo se ve claro. El centro de mi escenario está en la latitud -0,254 y la longitud -79,170, así que en GeoJSON se escribe primero -79.170 y después -0.254. Si invierto el par, el valor -79,170 queda como latitud y el punto termina cerca del polo sur, lejos de cualquier barrio.

De ahí salió una decisión práctica. Leaflet recibe las coordenadas como latitud y longitud, al revés que GeoJSON, por lo que en los datos internos de TAMYA guardo cada vértice como latitud y longitud, y dejo la conversión al orden de la norma para el momento en que haya que exportar.

## 2. Leaflet y OpenStreetMap

Elegí Leaflet porque es una biblioteca de JavaScript que funciona sin claves ni cuentas, y su documentación describe la capa de teselas como la que se usa "to load and display tile layers on the map" (Leaflet, s. f., sección TileLayer). Sobre esa base pienso apilar cinco capas. Abajo queda el mapa base con las teselas de OpenStreetMap. Encima van los sectores, dibujados como polígonos que cambian de color según el índice de riesgo. El cauce es una línea que acompaña al río o a la quebrada. Los incidentes aparecen como marcadores que el usuario coloca con un clic, y cierra la pila una leyenda fija en una esquina, que explica los cuatro colores.

Las teselas de OpenStreetMap son gratuitas, pero tienen condiciones, y las leí completas en la política de uso de la OpenStreetMap Foundation (OSMF, s. f.). La atribución debe verse sobre el mapa, con un texto como "© OpenStreetMap contributors", y no puede esconderse detrás de un botón. La aplicación tiene que identificarse. Está prohibido descargar teselas en bloque u ofrecer funciones de precarga, y la misma página aclara que "offline use is not permitted on tile.openstreetmap.org" (OSMF, s. f., sección Requirements). El servicio tampoco promete disponibilidad, porque el acceso puede retirarse en cualquier momento.

Esa última condición cambia el diseño del proyecto. TAMYA no puede depender del mapa base para funcionar, de modo que los sectores, el cauce y los incidentes se dibujan con datos propios y siguen visibles aunque las teselas no carguen. El fondo de calles es una ayuda para ubicarse, y el cálculo vive en otra parte.

## 3. Algoritmos

El primer cálculo que necesito responde una pregunta sencilla. Cuando alguien registra un socavón con un clic, tengo que saber en qué sector cayó. Para eso estudié el método de trazado de rayos. Desde el punto se lanza una línea horizontal hacia la derecha y se cuenta cuántas veces cruza los bordes del polígono. Un número impar de cruces significa que el punto está dentro, y un número par, que está fuera. Lo comprobé a mano con un cuadrado de vértices (0, 0), (4, 0), (4, 4) y (0, 4). Desde el punto (2, 2) el rayo cruza solo el borde derecho, un cruce, y el punto está dentro. Desde (5, 2) no toca nada. Si parto de (-1, 2), en cambio, el rayo atraviesa los dos bordes verticales, y con dos cruces el punto también queda fuera. La regla funciona igual con los polígonos irregulares de un barrio, que es lo que me interesa.

El segundo cálculo es la distancia de haversine, que mide en metros la separación entre dos puntos dados en latitud y longitud siguiendo la curvatura de la Tierra. La necesito porque restar coordenadas no da metros. En el registro de incidentes servirá para saber qué tan cerca está un reporte del cauce o de otro reporte anterior, y para ofrecer el sector más cercano cuando un clic cae fuera de todos los polígonos. Estas dos explicaciones son mías, armadas a partir de ejemplos que resolví en papel, y no las tomo de una fuente que pueda citar.

## 4. Cómo se inundan los escenarios

Los tres escenarios de TAMYA son ficticios, pero quise que cada uno imitara una forma real de inundarse en el Ecuador. La Tabla 1 resume lo que encontré, y los párrafos siguientes lo comentan.

Tabla 1. Comportamiento real que imita cada escenario

| Escenario | Qué pasa en la realidad | Fuente consultada |
|---|---|---|
| Ciudad ribereña, Santo Domingo | Con lluvias fuertes, los ríos urbanos Pove y Code se salen de su cauce y el agua sube en las zonas bajas de la ciudad | KCH FM (2025) |
| Llanura costera, Los Ríos | Varios ríos se desbordan a la vez y el agua se queda sobre un terreno plano. En noviembre de 2026 había cuatro ríos desbordados en cinco puntos de Babahoyo | Sánchez González (2026) |
| Ladera andina, Pichincha | Una lluvia de más de 75 litros por metro cuadrado represó la quebrada El Tejado y el lodo bajó por La Gasca | Mantilla y Carrera (2022) |

En Santo Domingo el problema nace dentro de la ciudad. Los vecinos citados por KCH FM (2025) contaron que los ríos Pove y Code "se salieron de su caudal" y que el agua subió en las zonas bajas (párr. 3). Por eso mi escenario urbano tiene un cauce que atraviesa los barrios y sectores bajos pegados a la orilla.

En Los Ríos la inundación es de otro tipo, más lenta y más extensa. Según el corte de la Secretaría de Gestión de Riesgos que recoge Sánchez González (2026), los ríos San Pablo, Chilintomo, Babahoyo y La Clementina permanecían desbordados en cinco puntos del cantón Babahoyo. El escenario de llanura responde a esa imagen con pendientes mínimas y un río que tarda en bajar.

La ladera andina es el caso más violento. El 31 de enero de 2022 la lluvia sobre Quito "sobrepasó los 75 litros por metro cuadrado", el depósito de la quebrada El Tejado se represó y el material descendió hacia La Gasca (Mantilla y Carrera, 2022, párr. 2). Mi tercer escenario copia esa lógica con una quebrada corta, pendientes fuertes y un pico de agua que llega pronto.

## 5. Criterios para dibujar los sectores ficticios

Dibujé ocho sectores para el escenario de Santo Domingo y seis para cada uno de los otros dos. Santo Domingo tiene más porque quería mezclar en una misma ciudad barrios de orilla, una zona comercial, una hondonada y lomas, y con menos piezas esa variedad no se nota. Cada sector representa un barrio tipo y no un barrio real, y su nombre lo dice. Ribera Norte es el barrio pegado al río, La Hondonada es la parte baja donde se junta el agua y El Mirador es la loma que casi no se moja.

Cada sector lleva los datos que el motor de Yeiko necesita para calcular. La elevación relativa va de 0 a 1 y dice qué tan bajo está el barrio frente a sus vecinos. Con la pendiente, en porcentaje, sé si el agua corre o se queda. El drenaje se anota en milímetros por hora, que es la lluvia que aguanta el alcantarillado antes de saturarse. La población y su porcentaje vulnerable me dicen a cuánta gente alcanza una alerta. Quedan dos datos más, la susceptibilidad del suelo, que recoge si el terreno es relleno o firme, y la infraestructura crítica, donde anoto si hay una escuela, un mercado o un centro de salud dentro del polígono.

Seguí tres reglas al dibujar. Los polígonos de un escenario no se superponen, porque un punto debe pertenecer a un solo sector. Ningún valor sale de una medición oficial, y por eso cada escenario lleva la marca de demostrativo y una ubicación referencial. La tercera regla es que los valores tienen que ser coherentes entre sí, de modo que un sector alto no puede tener a la vez la peor pendiente y el peor drenaje sin una razón que lo explique.

## Reflexión personal

Empecé esta fase creyendo que la parte geográfica consistía en poner un mapa bonito. Terminé con la idea contraria. El mapa es lo último, y lo primero es decidir qué representa cada polígono y con qué datos se lo describe, porque de eso depende todo lo que el equipo calcule después. También aprendí a desconfiar de mis costumbres, y el orden de la longitud y la latitud me lo enseñó con un punto perdido en el polo sur.

## Referencias

Butler, H., Daly, M., Doyle, A., Gillies, S., Hagen, S. y Schaub, T. (2016). *The GeoJSON format* (RFC 7946). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc7946

KCH FM. (2025, 18 de abril). *Barrios inundados y evacuaciones por fuertes lluvias en Santo Domingo*. https://kchcomunicacion.com/?p=194716

Leaflet. (s. f.). *Documentation*. Recuperado el 11 de diciembre de 2026, de https://leafletjs.com/reference.html

Mantilla, I. y Carrera, M. (2022, 1 de febrero). El represamiento de la quebrada El Tejado provocó el aluvión. *El Comercio*. https://www.elcomercio.com/actualidad/quito/represamiento-quebrada-aluvion-lagasca-alcalde/

OpenStreetMap Foundation. (s. f.). *Tile usage policy*. Recuperado el 11 de diciembre de 2026, de https://operations.osmfoundation.org/policies/tiles/

Sánchez González, M. (2026, 26 de noviembre). Babahoyo concentra cinco desbordamientos y enfrenta inundaciones por El Niño. *El Comercio*. https://www.elcomercio.com/actualidad/ecuador/babahoyo-desbordamientos-inundaciones-lluvias-el-nino/
