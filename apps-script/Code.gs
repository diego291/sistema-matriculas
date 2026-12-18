/**
 * API de la hoja de matrícula (Google Apps Script).
 * Se pega en la hoja de Google: Extensiones > Apps Script.
 * La web guarda y lee los registros por aquí. Cada fila = un estudiante.
 *
 * 1) Cambia TOKEN por un código largo que solo conozca tu equipo.
 * 2) Implementar > Nueva implementación > Aplicación web
 *    Ejecutar como: Yo  |  Quién tiene acceso: Cualquier persona
 * 3) Copia la URL (termina en /exec) y el TOKEN en Configuración de la web.
 */
const TOKEN = 'CAMBIA-ESTE-CODIGO';
const SHEET_NAME = 'Matrícula';
const FIXED = ['id', 'actualizado'];

function doGet() {
  return json_({ ok: true, mensaje: 'API de matrícula activa' });
}

function doPost(e) {
  let out;
  try {
    const body = JSON.parse(e.postData.contents);
    if (!body.token || body.token !== TOKEN) return json_({ ok: false, error: 'Código de acceso incorrecto' });
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      out = handle_(body);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    out = { ok: false, error: String(err) };
  }
  return json_(out);
}

function handle_(body) {
  const sheet = getSheet_();
  switch (body.action) {
    case 'init':        return init_(sheet, body.columns || []);
    case 'list':        return list_(sheet, body.since || '');
    case 'backup':      backupDiario(); return { ok: true, mensaje: 'Respaldo creado' };
    case 'upsertMany':  return upsertMany_(sheet, body.records || []);
    case 'deleteMany':  return deleteMany_(sheet, body.ids || []);
    default: return { ok: false, error: 'Acción desconocida' };
  }
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

function headers_(sheet) {
  const n = sheet.getLastColumn();
  if (n < 1) return [];
  return sheet.getRange(1, 1, 1, n).getValues()[0].map(String);
}

// Crea o completa la fila de encabezados: id, actualizado + columnas de la plantilla.
// Si ya están todas las columnas no toca nada (antes recorría y formateaba toda la hoja en cada llamada).
function init_(sheet, columns) {
  let h = headers_(sheet);
  if (h.length && columns.every(function (c) { return h.indexOf(c) >= 0; })) return { ok: true, columnas: h.length, sinCambios: true };
  if (!h.length) h = FIXED.slice();
  columns.forEach(function (c) { if (h.indexOf(c) < 0) h.push(c); });
  // Una hoja nueva trae solo 26 columnas: se agregan las que falten.
  if (h.length > sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), h.length - sheet.getMaxColumns());
  sheet.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#d9e2f3');
  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(2);
  // Texto plano para no perder ceros de NIE, DUI y teléfonos.
  sheet.getRange(2, 1, Math.max(sheet.getMaxRows() - 1, 1), h.length).setNumberFormat('@');
  return { ok: true, columnas: h.length };
}

// Sin `since`: devuelve todo. Con `since` (ISO): solo lo cambiado después, más la lista de todos los ids
// (así la web detecta lo que otros borraron sin bajar todo otra vez).
// Rápido: primero lee solo las columnas id y actualizado; después, únicamente las filas que cambiaron.
function list_(sheet, since) {
  const h = headers_(sheet);
  const last = sheet.getLastRow();
  if (!h.length || last < 2) return { ok: true, records: [], ids: [], incremental: true };
  const head = sheet.getRange(2, 1, last - 1, 2).getValues();
  const ids = [], want = [];
  head.forEach(function (r, i) {
    if (!r[0]) return;
    ids.push(String(r[0]));
    if (!since || String(r[1]) > since) want.push(i);
  });
  const records = [];
  function push_(r) {
    const data = {};
    for (let i = 2; i < h.length; i++) {
      const v = r[i];
      if (v !== '' && v !== null) data[h[i]] = String(v);
    }
    records.push({ id: String(r[0]), updated: String(r[1]), data: data });
  }
  if (!want.length) return { ok: true, records: records, ids: ids, incremental: true };
  if (!since || want.length > 40) {
    const rows = sheet.getRange(2, 1, last - 1, h.length).getValues();
    want.forEach(function (i) { push_(rows[i]); });
  } else {
    let a = 0;
    while (a < want.length) {                         // agrupa filas contiguas para leer por bloques
      let b = a;
      while (b + 1 < want.length && want[b + 1] === want[b] + 1) b++;
      sheet.getRange(want[a] + 2, 1, b - a + 1, h.length).getValues().forEach(push_);
      a = b + 1;
    }
  }
  return { ok: true, records: records, ids: ids, incremental: true };
}

function upsertMany_(sheet, records) {
  if (!records.length) return { ok: true, guardados: 0 };
  // Asegura que existan todas las columnas que llegan.
  const need = {};
  records.forEach(function (rec) { Object.keys(rec.data || {}).forEach(function (k) { need[k] = true; }); });
  let h = headers_(sheet);
  const faltan = Object.keys(need).filter(function (k) { return h.indexOf(k) < 0; });
  if (!h.length || faltan.length) { init_(sheet, Object.keys(need)); h = headers_(sheet); }
  const last = sheet.getLastRow();
  const idRows = {};
  if (last >= 2) {
    sheet.getRange(2, 1, last - 1, 1).getValues().forEach(function (r, i) { if (r[0]) idRows[String(r[0])] = i + 2; });
  }
  const toAppend = [];
  records.forEach(function (rec) {
    const row = h.map(function (name, i) {
      if (i === 0) return rec.id;
      if (i === 1) return rec.updated || new Date().toISOString();
      const v = (rec.data || {})[name];
      return v === undefined || v === null ? '' : String(v);
    });
    const at = idRows[rec.id];
    if (at) {
      sheet.getRange(at, 1, 1, h.length).setNumberFormat('@').setValues([row]);
    } else {
      toAppend.push(row);
    }
  });
  if (toAppend.length) {
    const start = Math.max(sheet.getLastRow(), 1) + 1;
    const hastaFila = start + toAppend.length - 1;
    if (hastaFila > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), hastaFila - sheet.getMaxRows());
    sheet.getRange(start, 1, toAppend.length, h.length).setNumberFormat('@').setValues(toAppend);
  }
  return { ok: true, guardados: records.length };
}

function deleteMany_(sheet, ids) {
  const last = sheet.getLastRow();
  if (last < 2 || !ids.length) return { ok: true, borrados: 0 };
  const set = {};
  ids.forEach(function (i) { set[i] = true; });
  const col = sheet.getRange(2, 1, last - 1, 1).getValues();
  let borrados = 0;
  for (let i = col.length - 1; i >= 0; i--) {
    if (set[String(col[i][0])]) { sheet.deleteRow(i + 2); borrados++; }
  }
  return { ok: true, borrados: borrados };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}


// ---------- Respaldo diario ----------
// 1) Ejecuta UNA vez la función instalarRespaldo (menú Ejecutar) y acepta los permisos de Drive.
// 2) Desde entonces se guarda una copia cada noche en la carpeta «Respaldos matrícula» de tu Drive (se conservan 14).
function backupDiario() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const nombre = 'Respaldo matrícula ' + Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd HH-mm');
  const it = DriveApp.getFoldersByName('Respaldos matrícula');
  const carpeta = it.hasNext() ? it.next() : DriveApp.createFolder('Respaldos matrícula');
  DriveApp.getFileById(ss.getId()).makeCopy(nombre, carpeta);
  const archivos = [];
  const fs = carpeta.getFiles();
  while (fs.hasNext()) archivos.push(fs.next());
  archivos.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  archivos.slice(14).forEach(function (f) { f.setTrashed(true); });
}

function instalarRespaldo() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'backupDiario') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backupDiario').timeBased().everyDays(1).atHour(2).inTimezone('America/El_Salvador').create();
  backupDiario();
}
