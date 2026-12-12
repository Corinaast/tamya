# Chatbot Tamya de WhatsApp

Tamya es un contacto de WhatsApp. Quien le escribe se registra en su ciudad y recibe en ese chat
las alertas de inundación que genera TAMYA, como un mensaje normal.

## Qué se necesita

- El panel de TAMYA encendido (`scripts\iniciar.ps1`).
- Node.js 20 o superior.
- Un número de WhatsApp aparte que hará de Tamya (un chip de sobra). No use su número personal.
- Que la computadora siga encendida y con internet: Tamya responde mientras este programa esté abierto.

## Encenderlo

1. Abra `INICIAR_TAMYA_WHATSAPP.bat` (o ejecute `scripts\iniciar_whatsapp.ps1`).
2. La primera vez aparece un código QR en la ventana y en el panel, en «Alertas por WhatsApp».
   En el teléfono que será Tamya abra WhatsApp, entre en *Dispositivos vinculados*, pulse
   *Vincular un dispositivo* y escanee el código.
3. En el perfil de ese WhatsApp ponga el nombre «Tamya» y una foto.

La vinculación se guarda en la carpeta `sesion`, así que las siguientes veces se conecta sola.
Esa carpeta equivale a la sesión de WhatsApp del número: no se comparte ni se sube al repositorio.

## Cómo se une una persona

El panel muestra el enlace `https://wa.me/<número de Tamya>?text=Hola%20Tamya` y su código QR.
La persona lo abre, envía «Hola Tamya» y después el nombre de su ciudad. Conviene que guarde
el número en sus contactos como «Tamya».

| La persona escribe | Tamya responde |
|---|---|
| Hola | Se presenta y pide la ciudad |
| Santo Domingo | La registra en esa ciudad |
| ESTADO | El último aviso enviado a su ciudad |
| MIS CIUDADES | Dónde está registrada |
| ¿Por qué hay alerta? | La explicación del asistente sobre la última simulación guardada |
| BAJA | La da de baja |

## Enviar una alerta

En el panel: simule, abra «Alertas por WhatsApp» y pulse **Enviar con Tamya**. El aviso llega al
WhatsApp de cada persona registrada en la ciudad del escenario y queda en «Conversación de Tamya».

## Límites

- Usa la misma conexión que WhatsApp Web mediante la biblioteca Baileys. No es la API oficial de
  WhatsApp Business, así que WhatsApp puede bloquear el número si detecta envíos masivos. Por eso
  Tamya solo escribe a quien le escribió primero y envía los avisos de uno en uno.
- Solo registra celulares de Ecuador.
- Es un prototipo académico: no reemplaza los avisos oficiales. Emergencias reales: ECU 911.

## Variables opcionales

- `TAMYA_API`: dirección del panel (por defecto `http://127.0.0.1:8000`).
- `TAMYA_BOT_PUERTO`: puerto local del chatbot (por defecto `8130`). Si lo cambia, ponga
  `TAMYA_BOT_URL` en el archivo `.env` del proyecto.
