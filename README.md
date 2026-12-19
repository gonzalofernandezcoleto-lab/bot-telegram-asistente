# 🤖 Bot de Telegram: gastos y recordatorios

Tu asistente personal en Telegram. Le escribes como a un amigo y **apunta tus gastos** y **te avisa de lo que no quieres olvidar**. Todo se guarda en un **Google Sheets tuyo**. Funciona con Google Apps Script, así que es **gratis y no necesita servidor ni tener el PC encendido**.

## Qué entiende

| Le escribes | Hace |
|---|---|
| `gasto 5,50 comida mercadona` | Apunta 5,50 € en la categoría *comida* |
| `12 cine` | También vale sin la palabra "gasto": 12 € en *ocio* |
| `gasté 20 en zapatillas` | 20 € en *compras* |
| `ingreso 200 beca` | Apunta un ingreso |
| `resumen` | Gastos del mes por categoría, ingresos y balance |
| `deshacer` | Borra lo último que apuntaste |
| `recuérdame mañana a las 10 llamar al dentista` | Te escribe mañana a las 10:00 |
| `recuérdame en 2 horas sacar la ropa` | También vale "en 20 minutos", "en media hora" o "en 3 días" |
| `recuérdame el viernes 18:00 examen de mates` | Día de la semana con hora |
| `recuérdame pasado mañana a las 8 de la tarde cena` | Entiende "de la tarde" y "de la noche" |
| `recuérdame 25/12 comprar regalos` | Fecha concreta (a las 9:00 si no dices la hora) |
| `recordatorios` y `borrar 2` | Ver y borrar recordatorios pendientes |

Las categorías se reconocen solas (comida, restaurantes, transporte, ocio, compras, suscripciones, estudios, salud). Si escribes una palabra que no conoce, la usa como categoría.

## Seguridad

- **Solo te responde a ti**: la primera persona que escribe `/start` se queda como dueña del bot y el resto de mensajes se ignoran.
- La URL del bot lleva una **clave secreta**, así que nadie puede enviarle mensajes falsos haciéndose pasar por Telegram.
- El token del bot se guarda en las *Propiedades del script*, no en el código.

## Instalación (10 minutos)

1. **Crea el bot**: en Telegram, habla con **@BotFather** → `/newbot` → elige un nombre. Te da un **token**: guárdalo y no se lo pases a nadie.
2. **Crea un Google Sheets** (sheets.new) → **Extensiones → Apps Script**. Borra lo que haya, pega `Code.gs` y guarda.
3. En Apps Script, ve a **⚙️ Configuración del proyecto**:
   - Pon la **zona horaria** en *(GMT+01:00) Madrid*.
   - En **Propiedades del script**, añade `TOKEN` con el token del paso 1.
4. **Implementar → Nueva implementación → Aplicación web**. En "Ejecutar como" elige **Yo**, y en "Quién tiene acceso", **Cualquier usuario**. Copia la URL que termina en `/exec`.
5. Pega esa URL en `const URL_WEB = '...'` dentro del código, guarda, elige la función **`instalar`** y pulsa **Ejecutar**. Acepta los permisos.
6. En Telegram, abre tu bot y escribe **/start**. ¡Listo!

> Si cambias el código, vuelve a implementarlo con **Implementar → Gestionar implementaciones → Editar → Nueva versión**, para que la URL siga siendo la misma.

## Licencia

MIT
