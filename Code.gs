/**
 * Bot de Telegram para apuntar gastos y crear recordatorios. Guarda todo en Google Sheets.
 * Funciona con Google Apps Script: gratis y sin servidor. Instalación en el README.
 *
 * Ejemplos de mensajes:
 *   gasto 5,50 comida mercadona      → apunta un gasto
 *   12 cine                          → también vale sin la palabra "gasto"
 *   ingreso 200 beca                 → apunta un ingreso
 *   resumen                          → gastos del mes por categoría
 *   recuérdame mañana a las 10 llamar al dentista
 *   recuérdame en 2 horas sacar la ropa
 *   recuérdame el viernes 18:00 examen de mates
 *   recuérdame 25/12 comprar regalos
 *   recordatorios                    → lista los pendientes
 *   borrar 3                         → borra el recordatorio 3
 *   deshacer                         → borra el último gasto apuntado
 */

const ZONA = 'Europe/Madrid';
const CATEGORIAS = {
  comida: ['comida', 'super', 'supermercado', 'mercadona', 'lidl', 'carrefour', 'dia', 'aldi', 'compra'],
  restaurantes: ['restaurante', 'bar', 'cafe', 'café', 'cena', 'almuerzo', 'desayuno', 'glovo', 'burger', 'mcdonalds', 'pizza', 'kebab'],
  transporte: ['bus', 'metro', 'tren', 'renfe', 'gasolina', 'taxi', 'uber', 'cabify', 'parking', 'abono'],
  ocio: ['cine', 'fiesta', 'copas', 'concierto', 'juego', 'steam', 'entrada', 'discoteca'],
  compras: ['ropa', 'zapatillas', 'amazon', 'shein', 'zara', 'regalo'],
  suscripciones: ['netflix', 'spotify', 'hbo', 'disney', 'prime', 'icloud', 'suscripcion', 'suscripción'],
  estudios: ['libro', 'libros', 'apuntes', 'matricula', 'matrícula', 'academia', 'fotocopias', 'material'],
  salud: ['farmacia', 'medico', 'médico', 'dentista', 'gimnasio', 'gym']
};
const DIAS_SEMANA = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, miércoles: 3, jueves: 4, viernes: 5, sabado: 6, sábado: 6 };

// ======================= Telegram =======================
const prop = k => PropertiesService.getScriptProperties().getProperty(k);
function enviar(chatId, texto) {
  UrlFetchApp.fetch(`https://api.telegram.org/bot${prop('TOKEN')}/sendMessage`, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ chat_id: chatId, text: texto, parse_mode: 'HTML' })
  });
}
// Telegram llama aquí cada vez que le escribes al bot
function doPost(e) {
  try {
    const upd = JSON.parse(e.postData.contents), msg = upd.message;
    // la "clave secreta" del webhook impide que otra persona llame a esta URL haciéndose pasar por Telegram
    if ((e.parameter || {}).clave !== prop('CLAVE')) return ContentService.createTextOutput('no');
    if (!msg || !msg.text) return ContentService.createTextOutput('ok');
    const chat = String(msg.chat.id), duenio = prop('DUENIO');
    if (!duenio) {   // la primera persona que escribe se queda como dueña del bot
      PropertiesService.getScriptProperties().setProperty('DUENIO', chat);
      enviar(chat, '👋 ¡Hola! Este bot ya es tuyo: solo te responderá a ti.\n\n' + AYUDA);
      return ContentService.createTextOutput('ok');
    }
    if (chat !== duenio) return ContentService.createTextOutput('ok');   // ignora a desconocidos
    enviar(chat, responder(msg.text.trim()));
  } catch (err) { console.error(err); }
  return ContentService.createTextOutput('ok');
}

const AYUDA = `<b>Qué puedo hacer</b>
💸 <code>gasto 5,50 comida</code> o solo <code>12 cine</code>
💰 <code>ingreso 200 beca</code>
📊 <code>resumen</code> — gastos del mes
⏰ <code>recuérdame mañana a las 10 llamar al dentista</code>
⏰ <code>recuérdame en 2 horas sacar la ropa</code>
📋 <code>recordatorios</code> · <code>borrar 2</code> · <code>deshacer</code>`;

// ======================= Lógica (sin Telegram, se puede probar) =======================
function responder(texto) {
  const t = texto.replace(/^\//, '').trim(), bajo = quitarTildes(t.toLowerCase());
  if (/^(start|ayuda|help|\?)$/.test(bajo)) return AYUDA;
  if (/^resumen/.test(bajo)) return resumen();
  if (/^recordatorios?$/.test(bajo)) return listarRecordatorios();
  if (/^deshacer$/.test(bajo)) return deshacer();
  let m;
  if ((m = bajo.match(/^borrar (\d+)$/))) return borrarRecordatorio(+m[1]);
  if (/^recuerda(me)?\b/.test(bajo)) return crearRecordatorio(t.replace(/^\/?recu[eé]rda(me)?\s*/i, ''));
  // gasto / ingreso: "gasto 5,50 comida mercadona", "ingreso 20 bizum", "12 cine", "3.5€ cafe"
  if ((m = t.match(/^(?:(gasto|ingreso|gast[eé]|cobr[eé])\s+)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?)?\s*(.*)$/i))) {
    const tipo = /^(ingreso|cobr)/i.test(m[1] || '') ? 'Ingreso' : 'Gasto';
    const importe = parseFloat(m[2].replace(',', '.')), concepto = (m[3] || '').replace(/^(en|de|por|para)\s+/i, '').trim();
    if (!importe) return '🤔 El importe tiene que ser mayor que 0.';
    const cat = tipo === 'Ingreso' ? 'ingresos' : categoria(concepto);
    hoja('Movimientos', ['Fecha', 'Tipo', 'Importe', 'Categoría', 'Concepto']).appendRow([new Date(), tipo, tipo === 'Gasto' ? -importe : importe, cat, concepto]);
    const mes = totalesMes();
    return tipo === 'Gasto'
      ? `✅ Gasto de <b>${euros(importe)}</b> en <i>${cat}</i>.\nEste mes llevas ${euros(mes.gastos)} gastados.`
      : `✅ Ingreso de <b>${euros(importe)}</b> apuntado.`;
  }
  return '🤔 No te he entendido. Escribe <code>ayuda</code> para ver ejemplos.';
}

function categoria(concepto) {
  const palabras = quitarTildes(concepto.toLowerCase()).split(/\s+/);
  for (const [cat, claves] of Object.entries(CATEGORIAS))
    if (claves.some(k => palabras.includes(quitarTildes(k)))) return cat;
  return palabras[0] || 'otros';      // si no la conoce, usa la primera palabra como categoría
}

function totalesMes() {
  const ahora = new Date(), filas = hoja('Movimientos', ['Fecha', 'Tipo', 'Importe', 'Categoría', 'Concepto']).getDataRange().getValues().slice(1)
    .filter(r => r[0] instanceof Date && r[0].getMonth() === ahora.getMonth() && r[0].getFullYear() === ahora.getFullYear());
  const porCat = {}; let gastos = 0, ingresos = 0;
  filas.forEach(([, tipo, imp, cat]) => { if (tipo === 'Gasto') { gastos -= imp; porCat[cat] = (porCat[cat] || 0) - imp; } else ingresos += imp; });
  return { gastos, ingresos, porCat, n: filas.length };
}
function resumen() {
  const r = totalesMes();
  if (!r.n) return '📊 Aún no has apuntado nada este mes.';
  const filas = Object.entries(r.porCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `• ${c}: <b>${euros(v)}</b> (${Math.round(v / r.gastos * 100)} %)`).join('\n');
  return `📊 <b>Resumen de ${MESES[new Date().getMonth()]}</b>\n\n${filas}\n\n💸 Gastos: <b>${euros(r.gastos)}</b>\n💰 Ingresos: <b>${euros(r.ingresos)}</b>\n${r.ingresos - r.gastos >= 0 ? '🟢' : '🔴'} Balance: <b>${euros(r.ingresos - r.gastos)}</b>`;
}
function deshacer() {
  const h = hoja('Movimientos', ['Fecha', 'Tipo', 'Importe', 'Categoría', 'Concepto']), n = h.getLastRow();
  if (n < 2) return 'No hay nada que deshacer.';
  const [, tipo, imp, cat] = h.getRange(n, 1, 1, 5).getValues()[0]; h.deleteRow(n);
  return `↩️ Borrado: ${tipo.toLowerCase()} de ${euros(Math.abs(imp))} (${cat}).`;
}

// ======================= Recordatorios =======================
function crearRecordatorio(texto) {
  const r = entenderFecha(texto);
  if (!r) return '🤔 No entiendo cuándo. Prueba: <code>recuérdame mañana a las 10 …</code>, <code>en 2 horas …</code>, <code>el viernes 18:00 …</code> o <code>25/12 …</code>';
  if (r.cuando <= new Date()) return '⏪ Esa hora ya ha pasado.';
  if (!r.resto) return '🤔 ¿Qué te recuerdo? Ejemplo: <code>recuérdame mañana a las 10 llamar al dentista</code>';
  hoja('Recordatorios', ['Cuándo', 'Texto', 'Enviado']).appendRow([r.cuando, r.resto, '']);
  return `⏰ Vale, te lo recuerdo el <b>${fechaBonita(r.cuando)}</b>:\n${r.resto}`;
}
/** Entiende: "en 20 minutos", "en 2 horas", "en 3 dias", "hoy/mañana/pasado mañana [a las] 10[:30]",
 *  "el lunes [a las 18]", "25/12[/2026] [18:00]". Si no hay hora: 9:00 (o 1 h desde ahora si es hoy). */
function entenderFecha(texto) {
  let t = texto.trim(), bajo = quitarTildes(t.toLowerCase()), d = ahora(), m, usado = '', conHora = false;
  if ((m = bajo.match(/^en (\d+|un|una|media) (minutos?|min|horas?|h|dias?)\b/))) {
    const n = { un: 1, una: 1, media: 0.5 }[m[1]] ?? +m[1], u = m[2][0];
    d = new Date(d.getTime() + n * (u === 'm' ? 60e3 : u === 'h' ? 3600e3 : 86400e3));
    return { cuando: d, resto: limpiar(t.slice(m[0].length)) };
  }
  if ((m = bajo.match(/^(hoy|pasado manana|manana)\b/))) { d.setDate(d.getDate() + { hoy: 0, manana: 1, 'pasado manana': 2 }[m[1]]); usado = m[0]; }
  else if ((m = bajo.match(/^(?:el )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/))) {
    let dif = (DIAS_SEMANA[m[1]] - d.getDay() + 7) % 7; if (dif === 0) dif = 7; d.setDate(d.getDate() + dif); usado = m[0];
  } else if ((m = bajo.match(/^(?:el )?(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/))) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : d.getFullYear();
    d = new Date(y, +m[2] - 1, +m[1], 9, 0); if (!m[3] && d < ahora()) d.setFullYear(y + 1); usado = m[0];
  } else if (!/^(?:a las |a la )?\d{1,2}(:\d{2})?\b/.test(bajo)) return null;
  let resto = bajo.slice(usado.length).trim(), restoOrig = t.slice(t.length - resto.length);
  if ((m = resto.match(/^(?:a las |a la |sobre las )?(\d{1,2})(?:[:.h](\d{2}))?\s*(?:h\b|horas\b)?(?:\s*(de la (manana|tarde|noche)))?/)) && (m[0].includes('a l') || m[0].includes(':') || m[0].includes('.') || usado)) {
    let h = +m[1]; const min = +(m[2] || 0);
    if (m[4] && m[4] !== 'manana' && h < 12) h += 12;
    if (h < 24 && min < 60) { d.setHours(h, min, 0, 0); conHora = true; restoOrig = restoOrig.slice(m[0].length); }
  }
  if (!conHora) { if (usado.startsWith('hoy')) d = new Date(ahora().getTime() + 3600e3); else d.setHours(9, 0, 0, 0); }
  if (!usado && d <= ahora()) d.setDate(d.getDate() + 1);   // "a las 8" cuando ya pasaron las 8 → mañana
  return { cuando: d, resto: limpiar(restoOrig) };
}
const limpiar = s => s.replace(/^\s*(que|de|para|:|,|-)\s+/i, '').trim();
function listarRecordatorios() {
  const filas = pendientes();
  if (!filas.length) return '📋 No tienes recordatorios pendientes.';
  return '📋 <b>Recordatorios</b>\n\n' + filas.map((f, i) => `${i + 1}. ${Utilities.formatDate(f.cuando, ZONA, 'dd/MM HH:mm')} — ${f.texto}`).join('\n') + '\n\nPara borrar uno: <code>borrar 2</code>';
}
function pendientes() {
  return hoja('Recordatorios', ['Cuándo', 'Texto', 'Enviado']).getDataRange().getValues().slice(1)
    .map((r, i) => ({ fila: i + 2, cuando: r[0], texto: r[1], enviado: r[2] })).filter(r => !r.enviado && r.cuando instanceof Date)
    .sort((a, b) => a.cuando - b.cuando);
}
function borrarRecordatorio(n) {
  const p = pendientes()[n - 1]; if (!p) return 'No existe ese número. Escribe <code>recordatorios</code> para ver la lista.';
  hoja('Recordatorios', ['Cuándo', 'Texto', 'Enviado']).getRange(p.fila, 3).setValue('Borrado');
  return `🗑️ Borrado: ${p.texto}`;
}
// Se ejecuta sola cada minuto (activador creado en instalar)
function revisarRecordatorios() {
  const duenio = prop('DUENIO'); if (!duenio) return;
  const h = hoja('Recordatorios', ['Cuándo', 'Texto', 'Enviado']), ya = ahora();
  pendientes().filter(p => p.cuando <= ya).forEach(p => { enviar(duenio, `⏰ <b>Recordatorio</b>\n${p.texto}`); h.getRange(p.fila, 3).setValue(new Date()); });
}

// ======================= Utilidades =======================
function hoja(nombre, cab) {
  const ss = SpreadsheetApp.getActiveSpreadsheet(); let h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.appendRow(cab); h.setFrozenRows(1); }
  return h;
}
const ahora = () => new Date();
const euros = n => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',') + ' €';
const quitarTildes = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fechaBonita = d => `${NOMBRES_DIA[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]} a las ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// ======================= Instalación =======================
/** 1) En Configuración del proyecto → Propiedades del script, añade TOKEN con el token de @BotFather.
 *  2) Implementa como Aplicación web (acceso: Cualquier usuario) y copia la URL /exec.
 *  3) Pega la URL en URL_WEB de abajo y ejecuta instalar(). */
const URL_WEB = '';
function instalar() {
  if (!prop('TOKEN')) throw new Error('Falta la propiedad TOKEN (Configuración del proyecto → Propiedades del script).');
  if (!URL_WEB) throw new Error('Pega primero la URL de la aplicación web en URL_WEB.');
  hoja('Movimientos', ['Fecha', 'Tipo', 'Importe', 'Categoría', 'Concepto']); hoja('Recordatorios', ['Cuándo', 'Texto', 'Enviado']);
  const clave = prop('CLAVE') || Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('CLAVE', clave);
  const r = UrlFetchApp.fetch(`https://api.telegram.org/bot${prop('TOKEN')}/setWebhook?url=${encodeURIComponent(URL_WEB + '?clave=' + clave)}`, { muteHttpExceptions: true });
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'revisarRecordatorios').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('revisarRecordatorios').timeBased().everyMinutes(1).create();
  console.log('Telegram dice: ' + r.getContentText() + '\nAhora escribe /start a tu bot desde Telegram.');
}
