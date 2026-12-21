/* Matrícula SIGES + Pacamara · app web sin servidor propio.
   Datos: navegador (localStorage) + hoja de Google (Apps Script) si está configurada. */
(async () => {
  'use strict';
  const S = window.SCHEMA;
  const APP = window.APP_CONFIG || {};
  const COLS = S.columns;
  const BYKEY = Object.fromEntries(COLS.map(c => [c.key, c]));
  const STEPS = S.groups.filter(g => !g.startsWith('Interno'));
  const OBS = 'Matrícula - Observaciones';
  const EDBY = 'Matrícula - Última edición por';
  const V = { tipo: 'Matrícula - Tipo de ingreso', origen: 'Matrícula - Origen', siges: 'Matrícula - Estado SIGES', docs: 'Matrícula - Documentos físicos', fecha: 'Matrícula - Fecha verificación', por: 'Matrícula - Verificado por' };
  const DOCS_OK = 'Verificado completo', DOCS_FALTA = 'Verificado con faltantes';
  const isVerified = d => d[V.docs] === DOCS_OK || d[V.docs] === DOCS_FALTA;
  const DOCS = [['Matrícula - Doc Partida', 'Partida de nacimiento'], ['Matrícula - Doc DUI responsable', 'DUI del responsable'], ['Matrícula - Doc Foto', 'Foto'], ['Matrícula - Doc Certificado', 'Certificado de promoción'], ['Matrícula - Doc Conducta', 'Constancia de conducta'], ['Matrícula - Doc NIE', 'NIE (copia)']];
  const docsMissing = d => DOCS.filter(([k]) => d[k] === 'Falta').map(x => x[1]);
  const docsPending = d => DOCS.filter(([k]) => !d[k]).length;
  const OBS_DOCS = 'Docs faltantes: ';
  /** Mantiene en Observaciones una línea con los documentos marcados como «Falta». */
  function syncObsDocs(d) {
    const miss = docsMissing(d);
    const lines = String(d[OBS] || '').split('\n').filter(l => !l.startsWith(OBS_DOCS));
    if (miss.length) lines.push(OBS_DOCS + miss.join(', '));
    const v = lines.join('\n').trim();
    if (v) d[OBS] = v; else delete d[OBS];
    if (ui.obsTa && ui.obsTa.isConnected) ui.obsTa.value = d[OBS] || '';
  }
  const DOC_CHIPS = ['Falta partida de nacimiento', 'Falta DUI del responsable', 'Falta foto', 'Falta certificado de promoción', 'Falta NIE', 'Falta constancia de conducta'];
  const LS = { rec: 'matricula.records.v1', cfg: 'matricula.config.v1', q: 'matricula.queue.v1' };

  // ---------- utilidades ----------
  const $ = (s, el = document) => el.querySelector(s);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  }
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('No se pudo guardar en el navegador: ' + e.message); } };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));
  const now = () => new Date().toISOString();
  const trim = v => (v == null ? '' : String(v).trim());
  let toastT;
  function toast(msg, ms = 3200) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms); }

  // ---------- estado ----------
  let records = [];   // se carga al arrancar (IndexedDB; localStorage solo como respaldo)
  let cfg = Object.assign({ url: '', token: '', defaults: {} }, load(LS.cfg, {}));
  if (!cfg.url && APP.url) cfg.url = APP.url;
  // Enlace de acceso: https://…/#k=CODIGO guarda el código en este navegador y lo quita de la barra de direcciones.
  (function readKeyFromLink() {
    const m = location.hash.match(/[#&]k=([^&]+)/);
    if (!m) return;
    cfg.token = decodeURIComponent(m[1]);
    store(LS.cfg, cfg);
    history.replaceState(null, '', location.pathname + location.search);
    setTimeout(() => toast('Código de acceso guardado en este navegador.'), 300);
  })();
  let queue = Object.assign({ up: [], del: [] }, load(LS.q, {}));
  const ui = { mod: '', status: '', autoPrev: { Est: '', Resp: '' }, view: 'list', id: null, step: 0, sys: 'all', onlyMissing: false, search: '', f: { ciclo: new Set(), grado: new Set(), sec: new Set() }, openMs: '', solo: load('matricula.solo.v1', true) };
  // Los alumnos se guardan en IndexedDB (localStorage solo admite ~5 MB y ya no alcanzaba para todos los alumnos).
  const recDb = () => new Promise((res, rej) => { try { const r = indexedDB.open('matriculas-rec', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
  let recIdb = true, recWarned = false;
  async function recLoad() { const db = await recDb(); return await new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get('records'); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); }
  async function recPut(arr) { const db = await recDb(); await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(arr, 'records'); tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); }); }
  function saveRecordsNow() {
    if (!recIdb) return store(LS.rec, records);
    recPut(records)
      .catch(e => { if (!recWarned) { recWarned = true; toast('No se pudo guardar en el navegador: ' + (e && e.message || e), 6000); } });
  }
  const saveRecords = debounce(saveRecordsNow, 200);
  const saveQueue = () => store(LS.q, queue);
  const saveCfg = () => store(LS.cfg, cfg);

  // ---------- valores por defecto ----------
  const BASE_DEFAULTS = {
    'Est - Nacionalidad': 'Salvadoreña', 'Est - Naturalizado': 'No', 'Est - Estado familiar': 'Soltero', 'Est - Etnia': 'No Aplica',
    'Est - Estado persona': 'Vive', 'Est - Tipo teléfono': 'Movil', 'Est - Tiene discapacidad': 'No', 'Est - Embarazo': 'No',
    'Est - Tiene hijos': 'No', 'Est - Retornado': 'No', 'Est - Trabaja': 'No',
    'Resp - Es familiar': 'Sí', 'Resp - Estado persona': 'Vive', 'Resp - Tipo teléfono': 'Movil', 'Resp - Nacionalidad': 'Salvadoreña',
    'Resp - Naturalizado': 'No', 'Resp - Etnia': 'No Aplica', 'Resp - Tiene discapacidad': 'No',
    'Ingreso - Provisional': 'No', 'Ingreso - Año lectivo': String(new Date().getFullYear() + 1),
  };
  // Valores fijos (siempre iguales, no editables): la Sede del centro.
  const FIXED = Object.assign({}, APP.fixed || {});
  const BLOCK_KEYS = ['Ingreso - Nivel', 'Ingreso - Ciclo', 'Ingreso - Modalidad educativa', 'Ingreso - Modalidad atención', 'Ingreso - Opción', 'Ingreso - Grado', 'Ingreso - Sección', 'Ingreso - Año lectivo'];
  const blockData = () => { if (cfg.block && normSecMedia(cfg.block)) saveCfg(); return Object.assign({}, cfg.block || {}); };
  const blockLabel = () => { const b = cfg.block || {}; return b['Ingreso - Grado'] ? [b['Ingreso - Grado'], b['Ingreso - Sección']].filter(Boolean).join(' · ') : ''; };
  /** Si la lista está filtrada a un solo ciclo, grado o sección, el alumno nuevo nace con ese valor (para que no desaparezca del filtro). */
  const filterData = () => {
    const one = set => (set && set.size === 1 && ![...set][0].startsWith('(')) ? [...set][0] : '';
    const f = ui.f || {}, out = {};
    const c = one(f.ciclo), g = one(f.grado), sc = one(f.sec);
    if (!c && !g && !sc) return out;
    // se toma de un alumno ya matriculado en ese grado, para que nivel, ciclo, modalidades y año concuerden y la lista desplegable los acepte
    const tpl = records.find(r => (!c || trim(r.data['Ingreso - Ciclo']) === c) && (!g || trim(r.data['Ingreso - Grado']) === g) && (!sc || trim(r.data['Ingreso - Sección']) === sc) && trim(r.data['Ingreso - Grado']));
    if (tpl) BLOCK_KEYS.forEach(k => { if (k !== 'Ingreso - Sección' && trim(tpl.data[k])) out[k] = tpl.data[k]; });
    if (c) out['Ingreso - Ciclo'] = c; if (g) out['Ingreso - Grado'] = g; if (sc) out['Ingreso - Sección'] = sc;
    fillCascade(out);
    return out;
  };
  /** Si hay grado pero faltan nivel, ciclo o modalidades (vienen de Pacamara), los completa para que las listas desplegables lo muestren. Devuelve true si cambió algo. */
  function fillCascade(d) {
    const g = trim(d['Ingreso - Grado']); if (!g || !window.CASCADE || !CASCADE.pathFor) return false;
    if (CASCADE.ORDER.slice(0, 4).every(k => trim(d[k]))) return false;
    const p = CASCADE.pathFor(g, trim(d['Ingreso - Ciclo'])) || CASCADE.pathFor(g); if (!p) return false;
    let ch = false; for (const k in p) if (!trim(d[k])) { d[k] = p[k]; ch = true; }
    return ch;
  }
  const newData = () => Object.assign({}, BASE_DEFAULTS, APP.defaults || {}, cfg.defaults, blockData(), FIXED);
  /** Pone los valores fijos en el registro; devuelve true si cambió algo. */
  const MAIL = 'Est - Correo electrónico';
  const mailOf = nie => /^\d{5,}$/.test(trim(nie)) ? trim(nie) + '@clases.edu.sv' : '';
  const OPC = 'Ingreso - Opción', OPC_DEF = 'SALUD Y BIENESTAR SOCIAL';   // SIGES pide la «Opción» a los de bachillerato técnico
  const FECHA_ING = 'Ingreso - Fecha de ingreso', FECHA_DEF = '01/01/2027';   // fecha de ingreso de la matrícula 2027
  const fillFecha = d => { if (!trim(d[FECHA_ING])) { d[FECHA_ING] = FECHA_DEF; return true; } return false; };
  const fillOpc = d => {   // técnico: Opción por defecto; cualquier otra modalidad: sin Opción
    if (/tecnic/.test(norm(d['Ingreso - Modalidad educativa']))) { if (!trim(d[OPC])) { d[OPC] = OPC_DEF; return true; } return false; }
    if (trim(d[OPC])) { d[OPC] = ''; return true; } return false;
  };
  // Bachillerato (Educación Media): las secciones de SIGES son «Jornada»; «Matutino/Vespertino» es un error de captura y se corrige solo
  const normSecMedia = d => { if (trim(d['Ingreso - Nivel']) !== 'Educación Media') return false; const m = /^([A-Z]) - (Matutino|Vespertino)$/.exec(trim(d['Ingreso - Sección'])); if (!m) return false; d['Ingreso - Sección'] = m[1] + ' - Jornada'; return true; };
  if (cfg.block && normSecMedia(cfg.block)) saveCfg();
  const syncOpc = (root, d) => { const s = root && root.querySelector && root.querySelector('[data-key="Ingreso - Opción"] select'); if (s) s.value = d[OPC] || ''; };
  function applyFixed(rec) {
    let ch = false;
    for (const k in FIXED) if (rec.data[k] !== FIXED[k]) { rec.data[k] = FIXED[k]; ch = true; }
    if (trim(rec.data[OTRA]) && trim(rec.data[CARG.siges])) { rec.data[CARG.siges] = ''; ch = true; }   // con matrícula en otra escuela no se puede matricular en SIGES (Pacamara sí)
    if (fillOpc(rec.data)) ch = true;
    if (normSecMedia(rec.data)) ch = true;
    if (fillFecha(rec.data)) ch = true;
    return ch;
  }

  // Una sola vez por navegador: a los alumnos que solo les falta departamento y municipio de nacimiento del responsable se les pone SAN SALVADOR / SAN SALVADOR.
  function fillRespNacOnce() {
    if (load('matricula.respnac.v1', false)) return 0;
    const DK = 'Resp - Departamento nacimiento', MK = 'Resp - Municipio nacimiento';
    let n = 0;
    for (const r of records) {
      if (!enTrabajo(r.data)) continue;
      const m = missingOf(r);
      if (!m.length || m.some(x => x.key !== DK && x.key !== MK)) continue;
      if (!trim(r.data[DK])) r.data[DK] = 'SAN SALVADOR';
      if (!trim(r.data[MK])) r.data[MK] = 'SAN SALVADOR';
      r.updated = now(); _mo.delete(r.id); if (!queue.up.includes(r.id)) queue.up.push(r.id); n++;
    }
    if (n) { saveRecords(); saveQueue(); }
    store('matricula.respnac.v1', true);
    return n;
  }

  // ---------- reglas ----------
  const SHOW_IF = {
    'Est - Partida año': d => d['Est - Presenta partida'] === 'Sí',
    'Est - Partida número': d => d['Est - Presenta partida'] === 'Sí',
    'Est - Partida folio': d => d['Est - Presenta partida'] === 'Sí',
    'Est - Partida libro': d => d['Est - Presenta partida'] === 'Sí',
    'Est - Partida complemento': d => d['Est - Presenta partida'] === 'Sí',
    'Est - Partida departamento': d => d['Est - Presenta partida'] === 'Sí',
    'Est - Partida municipio': d => d['Est - Presenta partida'] === 'Sí',
    'Est - Fecha probable parto': d => d['Est - Embarazo'] === 'Sí',
    'Resp - Fecha probable parto': d => d['Resp - Embarazo'] === 'Sí',
    'Est - Medicamentos': d => d['Est - Toma medicamento permanente'] === 'Sí',
    'Est - Compañía de internet': d => d['Est - Internet residencial'] === 'Sí',
    'Est - Ocupación': d => d['Est - Trabaja'] === 'Sí',
    'Ingreso - Opción': d => /tecnic/.test(norm(d['Ingreso - Modalidad educativa'])),   // solo bachillerato técnico
  };
  const visible = (c, d) => !SHOW_IF[c.key] || SHOW_IF[c.key](d);
  const sysVisible = c => ui.sys === 'all' || c.system === 'Ambos' || c.system === 'Interno' || c.system === ui.sys;
  const EST_IDS = ['Est - NIE', 'Est - NUI', 'Est - DUI', 'Est - Otra identificación'];
  const NAME_RE = /(Primer|Segundo|Tercer) (nombre|apellido)|Nombre en partida/;
  const isUpper = c => c.kind === 'text' && NAME_RE.test(c.key);

  const autoName = (p, d) => ['Primer nombre', 'Segundo nombre', 'Tercer nombre', 'Primer apellido', 'Segundo apellido', 'Tercer apellido']
    .map(n => trim(d[p + ' - ' + n])).filter(Boolean).join(' ');
  const listName = (d, p = 'Est') => {
    const ap = [d[p + ' - Primer apellido'], d[p + ' - Segundo apellido'], d[p + ' - Tercer apellido']].map(trim).filter(Boolean).join(' ');
    const no = [d[p + ' - Primer nombre'], d[p + ' - Segundo nombre'], d[p + ' - Tercer nombre']].map(trim).filter(Boolean).join(' ');
    return ap || no ? (ap + (ap && no ? ', ' : '') + no) : '(sin nombre)';
  };
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const byName = (a, b) => norm(listName(a.data)).localeCompare(norm(listName(b.data)), 'es');
  const SINNIE = 'Matrícula - Sin NIE';
  const CHG = 'Matrícula - Cambios';
  const chgParse = rec => { try { const a = JSON.parse(rec.data[CHG] || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const SKIPCHG = /Nombre en partida/;
  /** Anota qué campos se editaron en esta ficha: valor de antes, hora y quién. */
  function trackChanges(rec) {
    const sn = ui.snap; if (!sn || sn.id !== rec.id) return;
    const d = rec.data, log = chgParse(rec); let ch = false;
    for (const c of COLS) {
      if (c.system === 'Interno' || SKIPCHG.test(c.key)) continue;
      const k = c.key, cur = trim(d[k]), was = trim(sn.d[k]), i = log.findIndex(x => x.k === k);
      if (i < 0) { if (cur !== was) { log.push({ k, a: was, v: cur, t: new Date().toISOString(), by: cfg.operator || 'Sin nombre' }); ch = true; } }
      else if (cur !== log[i].v) {
        if (cur === trim(log[i].a)) log.splice(i, 1); else { log[i].v = cur; log[i].t = new Date().toISOString(); log[i].by = cfg.operator || 'Sin nombre'; }
        ch = true;
      }
    }
    if (ch) { const out = log.slice(-60); if (out.length) d[CHG] = JSON.stringify(out); else delete d[CHG]; }
  }
  const chgTime = iso => { const t = new Date(iso); if (isNaN(t)) return ''; const hm = t.toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit', hour12: false }); return t.toDateString() === new Date().toDateString() ? 'hoy ' + hm : t.toLocaleDateString('es-SV', { day: '2-digit', month: '2-digit' }) + ' ' + hm; };
  const CARG = { siges: 'Matrícula - Cargado SIGES', pac: 'Matrícula - Cargado Pacamara' };
  const modOf = d => { const m = norm(d['Ingreso - Modalidad educativa']); return /tecnic/.test(m) ? 'Técnico' : /general/.test(m) ? 'General' : ''; };   // bachillerato general o técnico
  const HUELLA = 'Matrícula - Huella al cargar';   // huella de los datos en el momento de cargar: si cambian después, se avisa
  const hashOf = d => { let x = 0x811c9dc5; for (const c of COLS) { if (c.system === 'Interno') continue; const v = trim(d[c.key]); if (!v) continue; const s = c.key + '=' + v + '|'; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } } return x.toString(36); };
  const hmem = new Map();   // huella de partida (de esta sesión) para los cargados que aún no la tienen guardada
  const hbase = rec => { if (!hmem.has(rec.id)) hmem.set(rec.id, hashOf(rec.data)); };
  // Pase de Noveno a Primer Año de bachillerato: un clic fija General o Técnico y rellena el resto (sección A - Jornada)
  const esPrimerBach = d => (trim(d['Ingreso - Nivel']) === 'Educación Media' && trim(d['Ingreso - Grado']) === 'Primer Año') || trim(d['Ingreso - Grado']) === 'Noveno Grado';   // incluye a los de Noveno que pasan a bachillerato
  function setBach(rec, tipo) {
    const d = rec.data; if (modOf(d) === tipo) return;
    Object.assign(d, { 'Ingreso - Nivel': 'Educación Media', 'Ingreso - Ciclo': 'Media - Único', 'Ingreso - Modalidad educativa': tipo === 'Técnico' ? 'Bachillerato Técnico Vocacional' : 'Bachillerato General',
      'Ingreso - Modalidad atención': 'Regular', 'Ingreso - Grado': 'Primer Año', 'Ingreso - Año lectivo': '2027', 'Ingreso - Sección': 'A - Jornada' });
    d['Ingreso - Opción'] = tipo === 'Técnico' ? 'SALUD Y BIENESTAR SOCIAL' : '';
    fillFecha(d); touch(rec);
    toast(tipo === 'Técnico' ? 'Bachillerato Técnico Vocacional · Salud y Bienestar Social · Primer Año A.' : 'Bachillerato General · Primer Año A.');
  }
  const OTRA = 'Matrícula - Otra escuela';   // fecha · quién marcó que el alumno tiene matrícula abierta en otra escuela
  /* ESTADO DE CARGA */
  const bothLoaded = d => !!trim(d[CARG.pac]) && (!!trim(d[CARG.siges]) || !!trim(d[OTRA]));   // con otra escuela solo se exige Pacamara
  const cambioTrasCarga = r => { const d = r.data; if (!bothLoaded(d)) return false; const base = trim(d[HUELLA]) || hmem.get(r.id); return !!base && base !== hashOf(d); };
  const nuevoPorCargar = r => r.data[V.tipo] === 'Nuevo ingreso' && !bothLoaded(r.data);
  const sellar = d => { if (bothLoaded(d)) d[HUELLA] = hashOf(d); else delete d[HUELLA]; };   // al marcar/desmarcar carga: huella de los datos de ese momento
  function ackCambios(rec) { const who = operator(); if (!who) return false; rec.data[HUELLA] = hashOf(rec.data); hmem.set(rec.id, rec.data[HUELLA]); touch(rec); toast('Listo: se tomaron los datos actuales como ya cargados.'); return true; }
   // fecha · quién marcó que el alumno tiene matrícula abierta en otra escuela
  const inSiges = d => d[V.siges] === 'Matrícula abierta en SIGES' || !!trim(d[CARG.siges]);
  const inPaca = d => !!trim(d[CARG.pac]);   // matriculado en Pacamara = marcado como cargado (la sección actual de 2026 no cuenta)
  // ---------- base de consulta (alumnos de Pacamara que aún no se matriculan) ----------
  const ORIGEN_BASE = 'Base Pacamara';
  let baseList = [];
  const baseIndex = b => { b._k = norm([b.data['Est - Primer apellido'], b.data['Est - Segundo apellido'], b.data['Est - Tercer apellido'], b.data['Est - Primer nombre'], b.data['Est - Segundo nombre'], b.data['Est - Tercer nombre']].join(' ').replace(/\s+/g, ' ')); b._n = trim(b.data['Est - NIE']).replace(/\D/g, ''); return b; };
  const idbOpen = () => new Promise((res, rej) => { try { const r = indexedDB.open('matriculas-base', 1); r.onupgradeneeded = () => r.result.createObjectStore('b', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
  async function baseLoad() {
    try { const db = await idbOpen(); const got = await new Promise(res => { const q = db.transaction('b').objectStore('b').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); }); if (!baseList.length) { baseList = got; baseList.forEach(baseIndex); renderSoft(); } } catch (e) { /* sin base local */ }
  }
  async function baseSave() {
    try { const db = await idbOpen(); const tx = db.transaction('b', 'readwrite'); const st = tx.objectStore('b'); st.clear(); baseList.forEach(b => st.put({ id: b.id, updated: b.updated, data: b.data })); } catch (e) { /* sin IndexedDB: la base se vuelve a bajar al sincronizar */ }
  }
  function baseFind(q, max = 12) {
    q = trim(q); if (!q) return [];
    const digits = q.replace(/[\s-]/g, '');
    if (/^\d{4,}$/.test(digits)) return baseList.filter(b => b._n && b._n.startsWith(digits)).slice(0, max);
    const toks = norm(q).split(' ').filter(Boolean);
    return baseList.filter(b => toks.every(t => b._k.includes(t))).slice(0, max);
  }
  /** Convierte un alumno de la base en una matrícula (con el bloque activo, si lo hay). */
  function promote(b, extra) {
    baseList = baseList.filter(x => x.id !== b.id); baseSave();
    const d = Object.assign({}, newData(), b.data, filterData(), blockData(), FIXED, { 'Matrícula - Origen': 'Pacamara', 'Matrícula - Tipo de ingreso': 'Reingreso', 'Matrícula - Documentos físicos': 'Pendiente' }, extra || {});
    const rec = { id: b.id, updated: now(), data: d };
    records.push(rec); touch(rec); return rec;
  }
  const fullName = (d, p = 'Est') => autoName(p, d) || '(sin nombre)';

  function errorOf(c, v) {
    v = trim(v);
    if (!v) return '';
    if (c.kind === 'dui' && !/^\d{9}$/.test(v)) return 'El DUI lleva 9 dígitos, sin guion';
    if (c.kind === 'tel' && !/^\d{8}$/.test(v)) return 'El teléfono lleva 8 dígitos';
    if (c.kind === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return 'Correo no válido';
    if (c.kind === 'date') {
      const m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (!m) return 'Fecha no válida';
      const dt = new Date(+m[3], +m[2] - 1, +m[1]);
      if (dt.getMonth() !== +m[2] - 1 || dt.getDate() !== +m[1]) return 'Fecha no válida';
      if (c.key.endsWith('Fecha nacimiento') && dt > new Date()) return 'La fecha no puede ser futura';
    }
    if (c.kind === 'num' && (isNaN(+v) || +v < 0)) return 'Número no válido';
    return '';
  }

  const RESP_OTROID = ['Resp - NIE', 'Resp - NUI', 'Resp - Otra identificación'];
  const _mo = new Map();
  function missingOf(rec) {
    const k = (ui.full ? '1' : '0') + rec.updated, c = _mo.get(rec.id);
    if (c && c.k === k) return c.v;
    const v = missingCompute(rec); _mo.set(rec.id, { k, v }); return v;
  }
  function missingCompute(rec) {
    const d = rec.data, out = [];
    // Nuevo ingreso (registro rápido): solo se pide nombre, apellido y grado; el resto se carga en SIGES y Pacamara.
    if (false) {   // (ya no hay ficha rápida aparte para nuevo ingreso: se llena todo en la misma ficha)
      ['Est - Primer nombre', 'Est - Primer apellido', 'Est - Correo electrónico', 'Resp - Teléfono 1', 'Resp - Correo electrónico', 'Ingreso - Grado'].forEach(k => { if (!trim(d[k])) out.push({ group: k.startsWith('Est') ? STEPS[0] : k.startsWith('Resp') ? 'Responsable · Contacto y dirección' : 'Datos de ingreso', label: k, key: k }); });
      return out;
    }
    if (!EST_IDS.some(k => trim(d[k])) && d[SINNIE] !== 'Sí') out.push({ group: STEPS[0], label: 'Identificación del estudiante (NIE, NUI, DUI u otra)', key: EST_IDS[0] });
    for (const c of COLS) {
      if (!c.req || !visible(c, d)) continue;
      if (c.key === 'Est - NIE' && d[SINNIE] === 'Sí') continue;
      if (c.key === 'Resp - DUI' && RESP_OTROID.some(k => trim(d[k]))) continue;   // responsable sin DUI (p. ej. extranjero): basta NIE, NUI u otra identificación
      if (!trim(d[c.key]) && !(c.key === MAIL && mailOf(d['Est - NIE']))) out.push({ group: c.group, label: c.key, key: c.key });   // el correo se completa solo con NIE@clases.edu.sv
    }
    // Sin NIE/NUI/DUI SIGES no trae nada del registro: ahí sí pide zona, departamento y municipio de residencia (con NIE los trae él).
    if (!EST_IDS.some(k => trim(d[k]))) for (const k of ['Est - Zona', 'Est - Departamento residencia', 'Est - Municipio residencia']) if (!trim(d[k]) && !out.some(o => o.key === k)) out.push({ group: BYKEY[k].group, label: k, key: k });
    for (const c of COLS) if (errorOf(c, d[c.key])) out.push({ group: c.group, label: c.key + ' (formato)', key: c.key });
    return out;
  }
  const secOf = d => [trim(d['Ingreso - Grado']), trim(d['Ingreso - Sección'])].filter(Boolean).join(' ') || trim(d['Ingreso - Sección actual (referencia)']);

  // ---------- almacenamiento / sincronización ----------
  const rec$ = id => records.find(r => r.id === id);
  function touch(rec) {
    fillOpc(rec.data);
    fillFecha(rec.data);
    { const d = rec.data; if (!trim(d[HUELLA]) && hmem.has(rec.id) && trim(d[CARG.pac]) && (trim(d[CARG.siges]) || trim(d[OTRA]))) d[HUELLA] = hmem.get(rec.id); }   // primera edición de un cargado sin huella: se guarda la de antes de editar
    rec.updated = now(); _mo.delete(rec.id); paintRailSoon();
    rec.data[EDBY] = cfg.operator || 'Sin nombre';
    trackChanges(rec);
    saveRecords();
    if (!queue.up.includes(rec.id)) { queue.up.push(rec.id); saveQueue(); }
    flushSoon();
  }
  function setStatus(kind, text) {
    const el = $('#syncStatus');
    el.className = 'pill pill-' + kind;
    el.textContent = text;
  }
  const configured = () => !!(cfg.url && cfg.token);
  const pendingCount = () => queue.up.length + queue.del.length;
  function refreshStatus() {
    if (!configured()) return setStatus('off', 'Solo local');
    setStatus(pendingCount() ? 'busy' : 'ok', pendingCount() ? `Pendiente (${pendingCount()})` : 'Sincronizado');
  }

  async function api(action, payload = {}) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 45000);
    try {
      const res = await fetch(cfg.url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal,
        body: JSON.stringify(Object.assign({ token: cfg.token, action }, payload)),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Error de la hoja');
      return json;
    } finally { clearTimeout(t); }
  }

  let flushing = false;
  async function flush() {
    if (!configured() || flushing || !pendingCount()) return refreshStatus();
    flushing = true; setStatus('busy', 'Guardando…');
    try {
      if (queue.del.length) { const ids = queue.del.slice(); await api('deleteMany', { ids }); queue.del = queue.del.filter(i => !ids.includes(i)); saveQueue(); }
      while (queue.up.length) {
        const ids = queue.up.slice(0, 40);
        const recs = ids.map(rec$).filter(Boolean).map(r => ({ id: r.id, updated: r.updated, data: r.data }));
        if (recs.length) await api('upsertMany', { records: recs });
        ids.map(rec$).filter(Boolean).forEach(r => { r.s = 1; });
        queue.up = queue.up.filter(i => !ids.includes(i)); saveQueue();
      }
      refreshStatus();
    } catch (e) {
      setStatus('bad', 'Sin conexión: se guardará luego');
      console.warn(e);
    } finally { flushing = false; }
  }
  const flushSoon = debounce(flush, 600);

  // ---------- avisos de edición cruzada (bloqueos suaves) ----------
  let locks = {};            // recId -> { by, at }
  let lockTimer = null, lockId = null;
  const LOCK_MS = 150000;
  const lockOf = id => { const l = locks[id]; return l && l.by !== cfg.operator && Date.now() - l.at < LOCK_MS ? l : null; };
  function lockCall(action, payload) {
    if (!configured() || !cfg.url) return Promise.resolve();
    return api(action, payload).catch(() => {});
  }
  function lockBeat() {
    if (!lockId || !cfg.operator) return;
    if (lockOf(lockId)) return; // otra persona ya lo tiene: no le quitamos el aviso
    lockCall('upsertMany', { records: [{ id: 'lock-' + lockId, updated: now(), data: { 'Matrícula - Origen': ORIGEN_BASE, 'Matrícula - Observaciones': cfg.operator + '|' + Date.now() } }] });
  }
  async function acquireLock(id) {
    releaseLock(); lockId = id;
    lockTimer = setInterval(() => { lockBeat(); paintLockBar(); }, 60000);
    if (configured() && cfg.incr) { while (pulling) await new Promise(r => setTimeout(r, 200)); await pull(false, true); } // primero mira si alguien más lo tiene
    if (lockId === id) { lockBeat(); paintLockBar(); }
  }
  function releaseLock() {
    if (lockTimer) clearInterval(lockTimer); lockTimer = null;
    if (lockId) { const id = lockId; const mine = !lockOf(id) && (!locks[id] || locks[id].by === cfg.operator); lockId = null; if (mine) lockCall('deleteMany', { ids: ['lock-' + id] }); }
  }
  window.addEventListener('beforeunload', () => {
    if (lockId && configured()) { try { fetch(cfg.url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: cfg.token, action: 'deleteMany', ids: ['lock-' + lockId] }) }); } catch (e) { /* nada */ } }
  });
  function paintLockBar() {
    const el = $('#lockBar'); if (!el) return;
    const l = ui.id && lockOf(ui.id);
    el.hidden = !l;
    if (l) el.textContent = `⚠ ${l.by} tiene abierto a este alumno ahora mismo. Si los dos guardan, gana el último cambio. Coordínense antes de editar.`;
  }

  // ---------- sincronización incremental ----------
  let pulling = false, initDone = false, pullMs = 2000, lastPull = 0;
  const shiftIso = (iso, ms) => { const t = Date.parse(iso); return isNaN(t) ? '' : new Date(t + ms).toISOString(); };
  async function pull(showToast, silent) {
    if (!configured()) { if (showToast) toast('Configura la hoja de Google primero (Configuración).'); return; }
    if (pulling) return; pulling = true; const t0 = Date.now();
    if (!silent) setStatus('busy', 'Sincronizando…');
    try {
      if (!initDone) { const sig = COLS.length + ':' + COLS.map(c => c.key).join('|').length + ':' + COLS[COLS.length - 1].key; if (cfg.initSig !== sig) { await api('init', { columns: COLS.map(c => c.key) }); cfg.initSig = sig; saveCfg(); } initDone = true; }   // «init» recorre toda la hoja: solo se pide si cambió el esquema
      const stale = !cfg.lastFull || Date.now() - cfg.lastFull > (showToast ? 15 : 60) * 60000;
      const since = cfg.incr && cfg.since && !stale ? shiftIso(cfg.since, -5 * 60000) : '';
      const res = await api('list', since ? { since } : {});
      const remote = res.records || [];
      const full = !(res.incremental && since);          // `remote` trae todos los registros
      cfg.incr = !!res.incremental;
      const serverIds = res.ids ? new Set(res.ids) : new Set(remote.map(r => r.id));
      const qdel = new Set(queue.del), local = new Map(records.map(r => [r.id, r]));
      let added = 0, updated = 0, gone = 0, maxUpd = full ? '' : (cfg.since || '');
      let opsRemote = null, baseDirty = false, openChanged = false;
      const baseNew = new Map(), lockNew = {};
      for (const rr of remote) {
        if ((rr.updated || '') > maxUpd) maxUpd = rr.updated;
        if (rr.id === OPS_ID) { opsRemote = String((rr.data || {})['Matrícula - Observaciones'] || '').split('|').map(trim).filter(Boolean); continue; }
        if (rr.id.startsWith('lock-')) { const [by, at] = String((rr.data || {})['Matrícula - Observaciones'] || '').split('|'); if (by) lockNew[rr.id.slice(5)] = { by, at: +at || 0 }; continue; }
        if (qdel.has(rr.id)) continue;
        const isBase = rr.data && rr.data['Matrícula - Origen'] === ORIGEN_BASE;
        const lr = local.get(rr.id);
        if (isBase && !lr) { baseNew.set(rr.id, baseIndex({ id: rr.id, updated: rr.updated, data: rr.data })); continue; }
        if (!lr) { records.push({ id: rr.id, updated: rr.updated, data: rr.data, s: 1 }); added++; }
        else if ((rr.updated || '') > (lr.updated || '') && !queue.up.includes(rr.id)) {
          Object.keys(lr.data).forEach(k => delete lr.data[k]); Object.assign(lr.data, rr.data); lr.updated = rr.updated; updated++;
          if (ui.view === 'form' && ui.id === rr.id) openChanged = true;
        }
      }
      // bloqueos: en completo se reemplazan; en incremental se mezclan y se quitan los borrados
      locks = full ? lockNew : Object.assign(locks, lockNew);
      Object.keys(locks).forEach(k => { if (!serverIds.has('lock-' + k)) delete locks[k]; });
      // base de consulta
      const recIds = new Set(records.map(r => r.id));
      if (full) { baseList = [...baseNew.values()].filter(b => !recIds.has(b.id)); baseDirty = true; }
      else {
        const m = new Map(baseList.map(b => [b.id, b])); baseNew.forEach((b, id) => { m.set(id, b); baseDirty = true; });
        const keep = [...m.values()].filter(b => serverIds.has(b.id) && !recIds.has(b.id));
        if (keep.length !== baseList.length || baseDirty) baseDirty = true;
        baseList = keep;
      }
      // borrados por otras personas / registros locales sin subir
      for (const lr of records.slice()) {
        if (serverIds.has(lr.id)) { lr.s = 1; continue; }
        if (lr.s && !queue.up.includes(lr.id)) { records = records.filter(x => x.id !== lr.id); gone++; if (ui.id === lr.id) { ui.view = 'list'; ui.id = null; } }
        else if (!queue.up.includes(lr.id)) queue.up.push(lr.id);
      }
      for (const lr of records) if (applyFixed(lr)) { lr.updated = now(); if (!queue.up.includes(lr.id)) queue.up.push(lr.id); }
      const nRN = fillRespNacOnce(); if (nRN) toast(`Departamento y municipio de nacimiento del responsable: SAN SALVADOR en ${nRN} alumnos que solo les faltaba eso.`, 7000);
      if (baseDirty) baseSave();
      if (opsRemote) { cfg.operators = [...new Set([...(cfg.operators || []), ...opsRemote])]; if (operators().some(n => !opsRemote.includes(n))) pushOperators(); }
      else if (full) pushOperators();
      if (maxUpd) cfg.since = maxUpd; if (full) cfg.lastFull = Date.now(); saveCfg();
      saveQueue(); saveRecordsNow();
      await flush();
      baselineAll(); renderSoft(); paintLockBar();
      if (openChanged) toast('⚠ Otra persona modificó a este alumno. Vuelve a abrir la ficha para ver sus cambios.', 6000);
      if (showToast) toast(`Sincronizado: ${added} nuevos, ${updated} actualizados${gone ? ', ' + gone + ' borrados por otros' : ''}. Base de consulta: ${baseList.length} alumnos.`);
    } catch (e) {
      if (!silent) setStatus('bad', 'No se pudo conectar');
      if (showToast) toast('No se pudo conectar: ' + e.message, 6000);
    } finally { pulling = false; pullMs = Date.now() - t0; lastPull = Date.now(); refreshStatus(); }
  }

  // ---------- modal ----------
  function openModal(title, body) { $('#modalTitle').textContent = title; const b = $('#modalBody'); b.replaceChildren(body); $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; $('.modal-card').classList.remove('wide'); }
  $('#modalClose').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

  // ---------- campos ----------
  const toISO = v => { const m = trim(v).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
  const fromISO = v => { const m = trim(v).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const maskDui = v => v.replace(/\D/g, '').slice(0, 9);

  /** Rellena un <select> en cascada con las opciones válidas; conserva `val` si sigue siendo válido (o si es un dato viejo). */
  function fillCasc(sel, key, data, val) {
    const opts = CASCADE.options(key, data);
    sel.replaceChildren(h('option', { value: '' }, opts.length ? '— elegir —' : '— primero elige lo anterior —'), ...opts.map(o => h('option', { value: o }, o)));
    if (val && !opts.includes(val) && !opts.length) { /* padre sin elegir: no se mantiene valor */ val = ''; }
    sel.value = val || '';
    if (val && sel.value !== val) { sel.append(h('option', { value: val }, val + ' (revisar)')); sel.value = val; }
    else if (!val && opts.length === 1) sel.value = opts[0];
    return sel.value;
  }
  /** Tras cambiar un campo en cascada, recalcula los siguientes (se vacían si ya no son válidos). */
  function cascadeFrom(key, data, root) {
    const i = CASCADE.ORDER.indexOf(key);
    for (const k of CASCADE.ORDER.slice(i + 1)) {
      if (k === CASCADE.K.anio || k === CASCADE.K.sec) continue; // año y sección no dependen del resto
      const sel = root && root.querySelector(`[data-key="${CSS.escape(k)}"] select`);
      const cur = data[k] || '';
      const opts = CASCADE.options(k, data);
      const keep = opts.includes(cur) ? cur : '';
      if (sel) data[k] = fillCasc(sel, k, data, keep);
      else data[k] = keep || (opts.length === 1 ? opts[0] : '');
    }
  }

  /** Crea un campo. `data` es el objeto que se edita; `after(c)` se llama tras cada cambio. */
  function field(c, data, after) {
    const val = data[c.key] ?? '';
    let input;
    const id = 'f-' + c.key.replace(/\W+/g, '_');
    const casc = window.CASCADE && CASCADE.has(c.key);
    const fixedVal = FIXED[c.key];
    if (fixedVal) {
      input = h('input', { id, type: 'text', readOnly: true, class: 'fixed' }); input.value = fixedVal; data[c.key] = fixedVal;
    } else if (casc) {
      input = h('select', { id }); const got = fillCasc(input, c.key, data, val); if (got !== val) data[c.key] = got;
    } else if (c.kind === 'list') {
      input = h('select', { id }, h('option', { value: '' }, '— elegir —'), S.catalogs[c.catalog].map(o => h('option', { value: o }, o)));
      input.value = val;
      if (val && input.value !== val) { input.append(h('option', { value: val }, val)); input.value = val; }
    } else if (c.kind === 'long') {
      input = h('textarea', { id, rows: 2 }); input.value = val;
    } else if (c.kind === 'date') {
      input = h('input', { id, type: 'date' }); input.value = toISO(val);
    } else if (c.kind === 'num') {
      input = h('input', { id, type: 'number', min: 0, step: 'any', inputmode: 'decimal' }); input.value = val;
    } else {
      input = h('input', { id, type: c.kind === 'email' ? 'email' : 'text', autocomplete: 'off' });
      if (c.kind === 'tel') { input.inputMode = 'numeric'; input.maxLength = 8; }
      if (c.kind === 'id') input.inputMode = 'numeric';
      if (c.kind === 'dui') { input.inputMode = 'numeric'; input.maxLength = 9; input.placeholder = '#########'; }
      if (c.kind === 'date') input.placeholder = 'dd/mm/aaaa';
      if (isUpper(c)) input.classList.add('upper');
      input.value = val;
    }
    const err = h('div', { class: 'err' });
    const wrap = h('div', { class: 'field' + (c.kind === 'long' ? ' wide' : ''), 'data-key': c.key });
    const badge = h('span', { class: 'badge b-' + c.system, title: [c.siges && 'SIGES: ' + c.siges, c.pac && 'Pacamara: ' + c.pac].filter(Boolean).join('\n') }, c.system === 'Ambos' ? 'AMBOS' : c.system.toUpperCase());
    wrap.append(h('label', { for: id }, c.label, c.req ? h('span', { class: 'req', title: 'Obligatorio en ' + c.req }, '*') : null, badge), input);
    if (c.note) wrap.append(h('div', { class: 'hint' }, c.note));
    wrap.append(err);

    const commit = () => {
      let v = input.value;
      if (c.kind === 'date') v = fromISO(v);
      else if (c.kind === 'dui') { v = maskDui(v); input.value = v; }
      else if (c.kind === 'tel' || c.kind === 'id') { v = v.replace(/[^\d-]/g, ''); if (c.kind === 'tel') v = v.replace(/\D/g, ''); input.value = v; }
      else if (isUpper(c)) v = v.toUpperCase();
      else if (c.kind === 'email') { v = v.trim().toLowerCase(); if (input.value !== v) { const p = input.selectionStart; input.value = v; try { input.setSelectionRange(p, p); } catch (e) {} } }   // SIGES rechaza correos con mayúsculas
      data[c.key] = v.trim ? (c.kind === 'long' || c.kind === 'text' || c.kind === 'email' ? v : v.trim()) : v;
      const e = errorOf(c, data[c.key]);
      err.textContent = e; wrap.classList.toggle('invalid', !!e);
      wrap.classList.remove('missing');
      if (casc) cascadeFrom(c.key, data, (wrap.closest && wrap.closest('[data-casc-root]')) || wrap.parentNode);
      after && after(c, wrap);
    };
    input.addEventListener(c.kind === 'list' || c.kind === 'date' || casc ? 'change' : 'input', commit);
    input.addEventListener('blur', () => { if (isUpper(c) || c.kind === 'text') { input.value = input.value.replace(/\s+/g, ' ').trim(); commit(); } });
    const e0 = errorOf(c, val);
    if (e0) { err.textContent = e0; wrap.classList.add('invalid'); }
    return wrap;
  }

  // ---------- vista: lista ----------
  function render() {
    refreshStatus(); paintBadge(); paintOp();
    const view = $('#view');
    if (ui.view === 'form' && rec$(ui.id)) {
      const form = formView(rec$(ui.id));
      view.replaceChildren(wide() && ui.rail !== false ? h('div', { class: 'split' }, railEl(), h('div', { class: 'split-main' }, form)) : form);
    } else view.replaceChildren(listView());
    paintLockBar(); fixTopH();
  }
  function fixTopH() { const t = document.querySelector('.top'); if (t) document.documentElement.style.setProperty('--topH', t.offsetHeight + 'px'); }
  window.addEventListener('resize', () => fixTopH());

  // ---------- lista lateral junto a la ficha ----------
  const wide = () => window.matchMedia('(min-width: 1100px)').matches;
  const RAIL_MAX = 120;
  function railRows() {
    let rows = (ui.visible || []).filter(r => rec$(r.id));
    if (ui.id && !rows.some(r => r.id === ui.id)) { const c = rec$(ui.id); if (c) rows = [c, ...rows]; }
    return rows;
  }
  function railEl() { const el = h('aside', { id: 'rail', class: 'rail' }); fillRail(el); return el; }
  function paintRail() { const el = $('#rail'); if (el) fillRail(el); }
  let railT = null;
  function paintRailSoon() { if (ui.view !== 'form') return; clearTimeout(railT); railT = setTimeout(paintRail, 400); }
  function fillRail(el) {
    const all = railRows(), idx = Math.max(0, all.findIndex(r => r.id === ui.id));
    const from = Math.max(0, Math.min(idx - 40, all.length - RAIL_MAX)), part = all.slice(from, from + RAIL_MAX);
    const go = i => { const r = all[i]; if (r) openRec(r.id); };
    const F = ui.f, bits = [...F.grado, ...F.sec].slice(0, 4).join(' · ') || (blockLabel() || 'Todos los estudiantes');
    el.replaceChildren(
      h('div', { class: 'rail-head' }, h('b', {}, bits), h('span', { class: 'note' }, `${idx + 1} de ${all.length}`)),
      h('div', { class: 'rail-nav' },
        h('button', { class: 'btn ghost small', type: 'button', disabled: idx <= 0, onclick: () => go(idx - 1) }, '◀ Anterior'),
        h('button', { class: 'btn ghost small', type: 'button', disabled: idx >= all.length - 1, onclick: () => go(idx + 1) }, 'Siguiente ▶'),
        h('button', { class: 'btn ghost small', type: 'button', title: 'Ocultar esta lista', onclick: () => { ui.rail = false; render(); } }, '✕')),
      h('div', { class: 'rail-list' }, from > 0 ? h('div', { class: 'note rail-more' }, `… ${from} antes (usa «Anterior» o filtra)`) : null,
        ...part.map(r => {
          const m = missingOf(r).length, dm = docsMissing(r.data).length, pend = !isVerified(r.data);
          const t = m ? ['bad', `Falta ${m}`] : dm ? ['warn', `Docs ${dm}`] : pend ? ['warn', 'Por verificar'] : ['ok', 'Al día'];
          return h('button', { type: 'button', class: 'rail-item' + (r.id === ui.id ? ' cur' : ''), onclick: () => { if (r.id !== ui.id) openRec(r.id); } },
            h('span', {}, listName(r.data) || '(sin nombre)', lockOf(r.id) ? h('span', { class: 'tag bad' }, '✎') : null), h('span', { class: 'pill2 ' + t[0] }, t[1]));
        }),
        from + RAIL_MAX < all.length ? h('div', { class: 'note rail-more' }, `… ${all.length - from - RAIL_MAX} más (usa «Siguiente» o filtra)`) : null));
    const cur = el.querySelector('.rail-item.cur'); if (cur) setTimeout(() => cur.scrollIntoView({ block: 'nearest' }), 0);
  }

  /** Re-dibuja sin molestar: en una ficha abierta no toca nada (no pierde lo que se está escribiendo ni el scroll); en la lista conserva scroll y cursor. */
  function renderSoft() {
    if (ui.view === 'form') { refreshStatus(); paintBadge(); return; }
    const y = window.scrollY, ae = document.activeElement;
    if (ae && ae.closest && ae.closest('.xrow')) { refreshStatus(); paintBadge(); return; }   // escribiendo en el panel de un alumno: no repintar la lista
    const isSearch = ae && ae.matches && ae.matches('input[type=search]:not(.ms-q)'); const pos = isSearch ? ae.selectionStart : 0;
    render(); window.scrollTo(0, y);
    if (isSearch) { const q = $('input[type=search]'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }
  }

  const today = () => { const t = new Date(); return `${String(t.getDate()).padStart(2, '0')}/${String(t.getMonth() + 1).padStart(2, '0')}/${t.getFullYear()}`; };
  // ---------- quién digita ----------
  const operators = () => [...new Set([...(APP.operators || []), ...(cfg.operators || [])])].sort((x, y) => x.localeCompare(y, 'es'));
  const OPS_ID = 'cfg-digitadores';
  async function pushOperators() {
    if (!configured()) return;
    try { await api('upsertMany', { records: [{ id: OPS_ID, updated: now(), data: { 'Matrícula - Origen': 'Config', 'Matrícula - Observaciones': operators().join('|') } }] }); } catch (e) { /* se reintenta al sincronizar */ }
  }
  function paintOp() { const el = $('#opName'); if (el) el.textContent = cfg.operator ? cfg.operator.split(' ').slice(0, 2).join(' ') : 'Elegir'; }
  function openOperator() {
    const sel = h('select', {});
    const fill = v => { sel.replaceChildren(h('option', { value: '' }, '— elige quién digita —'), ...operators().map(n => h('option', { value: n }, n))); sel.value = v || ''; };
    fill(cfg.operator);
    const nuevo = h('input', { type: 'text', placeholder: 'Nombre completo de otra persona', autocomplete: 'off' });
    const addBtn = h('button', { class: 'btn ghost', type: 'button', onclick: () => {
      const n = trim(nuevo.value).replace(/\s+/g, ' '); if (!n) return;
      cfg.operators = [...new Set([...(cfg.operators || []), n])]; saveCfg(); nuevo.value = ''; fill(n); pushOperators(); toast('Agregado a la lista: ' + n);
    } }, '+ Agregar a la lista');
    const body = h('div', {},
      h('p', { class: 'note' }, 'Elige quién está digitando. Queda registrado en cada cambio y solo te lo pedimos una vez en este equipo. Si no estás en la lista, agrégate.'),
      h('div', { class: 'field wide' }, h('label', {}, 'Quien digita'), sel),
      h('div', { class: 'field wide', style: 'margin-top:12px' }, h('label', {}, 'Agregar otra persona'), h('div', { style: 'display:flex;gap:8px' }, nuevo, addBtn)),
      h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: () => {
        if (!sel.value) return toast('Elige un nombre de la lista.');
        cfg.operator = sel.value; saveCfg(); closeModal(); paintOp(); render(); toast('Digitando: ' + cfg.operator);
      } }, 'Continuar')));
    nuevo.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); } });
    openModal('¿Quién digita?', body);
  }
  function operator() { if (!cfg.operator) { openOperator(); return ''; } return cfg.operator; }
  // ---------- novedades y aviso de nueva versión ----------
  const VER = window.APP_VERSION || '0';
  function paintNews() { const el = $('#newsBadge'); if (el) el.hidden = cfg.seenNews === VER || VER === '0'; }
  function openNews() {
    const body = h('div', { class: 'news' }, (window.APP_CHANGELOG || []).map(n => h('div', { class: 'news-i' },
      h('div', { class: 'note' }, n.fecha), h('b', {}, n.titulo), h('ul', {}, n.items.map(t => h('li', {}, t))))));
    openModal('Novedades del sistema', body);
    cfg.seenNews = VER; saveCfg(); paintNews();
  }
  let updShown = false;
  function showUpdate(j) {
    if (updShown) return; updShown = true;
    const bar = $('#updateBar');
    bar.replaceChildren(h('span', {}, '🔔 Hay una nueva versión del sistema' + (j.nota ? ': ' + j.nota : '') + '. Recarga para usarla.'),
      h('button', { class: 'btn small', onclick: () => { location.href = location.pathname + '?r=' + encodeURIComponent(j.v) + location.hash; } }, 'Recargar ahora'),
      h('button', { class: 'btn ghost small', title: 'Avisar de nuevo en unos minutos', onclick: () => { bar.hidden = true; setTimeout(() => { updShown = false; checkVersion(); }, 5 * 60000); } }, 'Más tarde'));
    bar.hidden = false;
  }
  async function checkVersion() {
    if (VER === '0') return;
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      if (j && j.v && j.v !== VER) showUpdate(j);
    } catch (e) { /* sin conexión: se revisa luego */ }
  }

  // ---------- actividad reciente ----------
  const parseTs = t => { const x = Date.parse(t || ''); return isNaN(x) ? 0 : x; };
  const ago = t => {
    const m = Math.round((Date.now() - parseTs(t)) / 60000);
    if (m < 1) return 'ahora'; if (m < 60) return `hace ${m} min`; if (m < 1440) return `hace ${Math.round(m / 60)} h`;
    return new Date(parseTs(t)).toLocaleString('es-SV', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  };
  const recent = () => records.filter(r => r.data[EDBY]).sort((a, b) => parseTs(b.updated) - parseTs(a.updated));
  function paintBadge() {
    const seen = cfg.seenAt || 0;
    const n = recent().filter(r => parseTs(r.updated) > seen && (r.data[EDBY] !== cfg.operator || !cfg.operator)).length;
    const el = $('#actBadge'); if (!el) return;
    el.textContent = n > 99 ? '99+' : String(n); el.hidden = !n;
  }
  function openActivity() {
    const list = recent().slice(0, 80), seen = cfg.seenAt || 0;
    const kind = r => r.data[V.fecha] && r.data[V.por] === r.data[EDBY] && Math.abs(parseTs(r.updated) - parseDate(r.data[V.fecha])) < 864e5 * 1.5 && isVerified(r.data) ? ['ok', 'Verificó'] : r.data[V.tipo] === 'Nuevo ingreso' ? ['new', 'Nuevo ingreso'] : ['', 'Editó'];
    const body = list.length ? h('div', { class: 'act' }, list.map(r => {
      const [cls, verb] = kind(r);
      return h('div', { class: 'act-row' + (parseTs(r.updated) > seen ? ' fresh' : ''), onclick: () => { closeModal(); openRec(r.id); } },
        h('div', { class: 'act-t' }, ago(r.updated)),
        h('div', { class: 'act-m' }, h('b', {}, fullName(r.data) || '(sin nombre)'), h('span', { class: 'tag ' + cls }, verb), h('div', { class: 'note' }, [r.data[EDBY], [trim(r.data['Ingreso - Grado']), trim(r.data['Ingreso - Sección'])].filter(Boolean).join(' ')].filter(Boolean).join(' · '))));
    })) : h('p', {}, 'Todavía no hay cambios hechos desde la web. Aquí aparecerán las matrículas que el equipo edite, verifique o agregue.');
    openModal('Últimas actualizaciones', body);
    cfg.seenAt = Date.now(); saveCfg(); paintBadge();
  }
  const parseDate = f => { const m = trim(f).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : 0; };
  /** Marca / quita «matrícula abierta en otra escuela» (queda fecha y quién). */
  function toggleOtra(rec) {
    const d = rec.data, on = trim(d[OTRA]);
    let quito = false;
    if (!on) { const who = operator(); if (!who) return false; d[OTRA] = `${today()} · ${who}`; if (trim(d[CARG.siges])) { d[CARG.siges] = ''; quito = true; } } else d[OTRA] = '';
    if (!trim(d[HUELLA]) && bothLoaded(d)) hbase(rec);
    touch(rec); toast(on ? 'Se quitó la marca de otra escuela.' : '🏫 Marcado: matrícula abierta en otra escuela. En SIGES no se matricula; en Pacamara sí.' + (quito ? ' Se quitó su marca de «cargado en SIGES».' : ''), on ? 3200 : 5500); return true;
  }

  function setVerified(rec, estado) {
    const who = operator(); if (!who) return false;
    rec.data[V.docs] = estado; rec.data[V.fecha] = today(); rec.data[V.por] = who; touch(rec); return true;
  }
  function printSheet(rows) {
    if (!rows.length) return toast('No hay estudiantes en el filtro actual.');
    const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const titulo = ['Ciclo', 'Grado', 'Sección'].map((n, i) => { const k = ['ciclo', 'grado', 'sec'][i]; return ui.f[k].size ? `${n}: ${[...ui.f[k]].join(', ')}` : ''; }).filter(Boolean).join(' · ') || 'Todos los estudiantes';
    const chk = ['Partida', 'DUI resp.', 'Foto', 'Certif.', 'Conducta', 'NIE ok'];
    const body = rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(listName(r.data))}</td><td>${esc(r.data['Est - NIE'])}</td><td>${esc(r.data['Ingreso - Grado'])} ${esc(r.data['Ingreso - Sección'])}</td><td>${esc(trim(r.data['Resp - Primer nombre']) ? fullName(r.data, 'Resp') : '')}</td><td>${esc(r.data['Resp - DUI'])}</td>${chk.map(() => '<td class="c">☐</td>').join('')}<td>${esc([inSiges(r.data) ? 'SIGES ✓' : 'SIGES ✗', inPaca(r.data) ? 'Pacamara ✓' : 'Pacamara ✗'].join(' · '))}</td><td></td></tr>`).join('');
    const w = window.open('', '_blank');
    if (!w) return toast('El navegador bloqueó la ventana. Permite ventanas emergentes para imprimir.');
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Hoja de verificación</title><style>body{font:12px Arial;margin:14px}h1{font-size:16px;margin:0}p{margin:2px 0 8px;color:#444}table{border-collapse:collapse;width:100%}td,th{border:1px solid #888;padding:3px 5px}th{background:#eee;font-size:11px}td.c{text-align:center;width:42px}@media print{.np{display:none}}</style>
<button class="np" onclick="print()">Imprimir</button><h1>Hoja de verificación de matrícula 2027 · 11674 Complejo Educativo Dr. Humberto Romero Alvergue</h1><p>${esc(titulo)} · ${rows.length} estudiantes · ${today()}</p>
<table><thead><tr><th>#</th><th>Estudiante</th><th>NIE</th><th>Grado / sección</th><th>Responsable</th><th>DUI resp.</th>${chk.map(c => `<th>${c}</th>`).join('')}<th>SIGES · Pacamara</th><th>Notas</th></tr></thead><tbody>${body}</tbody></table>`);
    w.document.close();
  }

  // ---------- ayuda para cargar en SIGES / Pacamara ----------
  function copyText(t) {
    const fb = () => { const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = t; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { /* nada */ } ta.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).catch(fb); else fb();
  }
  /** Valor tal como lo pide cada sistema. */
  function forSystem(c, v, sys) {
    v = trim(v); if (!v) return '';
    if (sys === 'pac') {
      if (c.kind === 'dui') { const n = v.replace(/\D/g, ''); return n.length === 9 ? n.slice(0, 8) + '-' + n[8] : v; }
      if (c.kind === 'date') return toISO(v) || v;
      if (c.catalog) { const e = S.equiv.find(x => x[0] === c.catalog && x[1] === v); if (e) return e[2]; }
    }
    return v;
  }
  function openLoader(rec, sys0) {
    let sys = sys0 || 'siges'; const d = rec.data;
    const body = h('div', { class: 'loader' });
    const paint = () => {
      const name = sys === 'siges' ? 'SIGES' : 'Pacamara', mark = sys === 'siges' ? CARG.siges : CARG.pac;
      const cols = COLS.filter(c => c.system !== 'Interno' && (c.system === 'Ambos' || c.system === (sys === 'siges' ? 'SIGES' : 'Pacamara')) && trim(sys === 'siges' ? c.siges : c.pac));
      const tabs = h('div', { class: 'seg' }, [['siges', 'SIGES'], ['pac', 'Pacamara']].map(([k, t]) => h('button', { type: 'button', class: 'segb' + (sys === k ? ' on ok' : ''), onclick: () => { sys = k; paint(); } }, t + (trim(d[k === 'siges' ? CARG.siges : CARG.pac]) ? ' ✔' : ''))));
      const done = trim(d[mark]);
      const bar = h('div', { class: 'loadbar' }, tabs, h('button', { class: 'btn ghost small', type: 'button', title: 'Copia los datos de este alumno para el script de autollenado', onclick: () => { copyText(JSON.stringify(scriptPayload([rec], sys))); toast('Datos copiados para el script.'); } }, 'Copiar para el script'),
        sys === 'siges' && trim(d[OTRA]) ? h('span', { class: 'tag otra' }, '🏫 En SIGES no se puede: tiene matrícula abierta en otra escuela') : done ? h('span', { class: 'tag ok' }, 'Cargado: ' + done) : h('span', { class: 'tag bad' }, 'Falta cargar'),
        sys === 'siges' && trim(d[OTRA]) ? null : h('button', { class: 'btn' + (done ? ' ghost' : ''), type: 'button', onclick: () => {
          const who = operator(); if (!who) return;
          d[mark] = done ? '' : `${today()} · ${who}`; sellar(d); if (d[HUELLA]) hmem.set(rec.id, d[HUELLA]); touch(rec); paint(); renderSoft();
          toast(done ? 'Marca quitada.' : `Marcado como cargado en ${name}.`);
        } }, done ? 'Quitar marca' : `✔ Ya lo cargué en ${name}`));
      const groups = new Map();
      cols.forEach(c => { if (!groups.has(c.group)) groups.set(c.group, []); groups.get(c.group).push(c); });
      const parts = [...groups.entries()].filter(([g]) => STEPS.includes(g)).map(([g, list]) => {
        const rows = list.map(c => {
          const v = forSystem(c, d[c.key], sys), fname = sys === 'siges' ? c.siges : c.pac;
          return h('div', { class: 'lrow' + (v ? '' : ' vac') },
            h('span', { class: 'lname' }, fname, c.req ? h('b', { title: 'Obligatorio: ' + c.req }, ' *') : null),
            h('span', { class: 'lval' }, v || '— vacío —'),
            v ? h('button', { class: 'btn ghost small', type: 'button', onclick: e => { copyText(v); e.target.textContent = '✔'; setTimeout(() => (e.target.textContent = 'Copiar'), 900); } }, 'Copiar') : h('span'));
        });
        const all = list.map(c => [sys === 'siges' ? c.siges : c.pac, forSystem(c, d[c.key], sys)]).filter(x => x[1]).map(x => x.join(': ')).join('\n');
        return h('div', { class: 'lgroup' }, h('div', { class: 'lhead' }, h('b', {}, g), h('button', { class: 'btn ghost small', type: 'button', onclick: () => { copyText(all); toast('Paso copiado como lista.'); } }, 'Copiar paso')), ...rows);
      });
      body.replaceChildren(bar, h('p', { class: 'note' }, `Abre ${name} y copia cada dato en el mismo orden. Los datos van como ese sistema los pide${sys === 'pac' ? ' (sexo y listas con sus nombres de Pacamara, DUI con guion, fecha AAAA-MM-DD)' : ' (fecha dd/mm/aaaa, DUI sin guion)'}. El NIE y el DUI los escribes tú en el sistema.`), ...parts);
    };
    paint();
    openModal('Cargar en SIGES / Pacamara · ' + listName(d), body);
  }

  // ---------- datos para el script de autollenado ----------
  function scriptPayload(list, sys) {
    return {
      v: 1, sistema: sys, creado: new Date().toISOString(),
      alumnos: list.map(r => {
        const dd = Object.assign({}, r.data); if (!trim(dd[MAIL]) && mailOf(dd['Est - NIE'])) dd[MAIL] = mailOf(dd['Est - NIE']);
        return {
          id: r.id, nombre: listName(r.data) || '(sin nombre)', completo: !missingOf(r).length,
          grupo: (dd['Ingreso - Grado'] && dd['Ingreso - Sección']) ? [dd['Ingreso - Año lectivo'], dd['Ingreso - Grado'], dd['Ingreso - Sección']].join('|') : '',
          items: COLS.filter(c => c.system !== 'Interno' && (c.system === 'Ambos' || c.system === (sys === 'siges' ? 'SIGES' : 'Pacamara')) && trim(sys === 'siges' ? c.siges : c.pac) && trim(dd[c.key]))
            .map(c => ({ key: c.key, scope: c.key.split(' - ')[0], name: String(sys === 'siges' ? c.siges : c.pac).replace(/\*$/, '').trim(), value: c.kind === 'email' ? String(forSystem(c, dd[c.key], sys)).trim().toLowerCase() : forSystem(c, dd[c.key], sys), kind: c.kind }))
        };
      })
    };
  }
  function openScriptData(rows) {
    let sys = 'siges', onlyOk = true;
    const box = h('div', {});
    const paint = () => {
      const list = onlyOk ? rows.filter(r => !missingOf(r).length) : rows;
      const json = JSON.stringify(scriptPayload(list, sys));
      const rd = (v, t) => { const i = h('input', { type: 'radio', name: 'sysd' }); i.checked = sys === v; i.addEventListener('change', () => { sys = v; paint(); }); return h('label', { style: 'margin-right:14px' }, i, ' ' + t); };
      const ck = h('input', { type: 'checkbox' }); ck.checked = onlyOk; ck.addEventListener('change', () => { onlyOk = ck.checked; paint(); });
      box.replaceChildren(
        h('p', { class: 'note' }, 'Prepara los datos del filtro actual para el script de autollenado. El script rellena el formulario pero nunca guarda: tú revisas y guardas.'),
        h('div', { style: 'margin:8px 0' }, rd('siges', 'Para SIGES'), rd('pac', 'Para Pacamara')),
        h('label', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:8px' }, ck, `Solo alumnos con obligatorios completos (${rows.filter(r => !missingOf(r).length).length} de ${rows.length})`),
        h('div', { class: 'note' }, `${list.length} alumnos · ${Math.round(json.length / 1024)} KB`),
        h('div', { style: 'margin:10px 0;display:flex;gap:8px;flex-wrap:wrap' },
          h('button', { class: 'btn', disabled: !list.length, onclick: () => { copyText(json); toast('Datos copiados. Pégalos en el script.'); } }, 'Copiar datos'),
          h('a', { class: 'btn ghost', href: 'autollenado.js?v=' + (window.APP_VERSION || ''), download: 'autollenado.js' }, 'Descargar el script')),
        h('ol', { class: 'note', style: 'padding-left:18px' },
          h('li', {}, 'Abre el formulario del alumno en SIGES o Pacamara.'),
          h('li', {}, 'Pega el script en la consola del navegador (F12) o instálalo en Tampermonkey.'),
          h('li', {}, 'Pega los datos que copiaste, elige al alumno y toca «Rellenar». Revisa los avisos y guarda tú.')));
    };
    paint(); openModal('Datos para el script de autollenado', box);
  }

  function printDocs(rows) {
    if (!rows.length) return toast('No hay alumnos en el filtro actual.');
    const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const sym = v => v === 'Recibido' ? '✔' : v === 'Falta' ? '✗' : v === 'No aplica' ? 'N/A' : '☐';
    const groups = new Map();
    rows.forEach(r => { const g = secOf(r.data) || 'Sin grado'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
    const heads = ['Partida', 'DUI resp.', 'Foto', 'Certificado', 'Conducta', 'NIE'].map(t => `<th class="c">${t}</th>`).join('');
    const body = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'es')).map(g => `<h2>${esc(g)} <small>(${groups.get(g).length})</small></h2><table><thead><tr><th>#</th><th>Estudiante</th>${heads}</tr></thead><tbody>${groups.get(g).sort((a, b) => byName(a, b)).map((r, i) => `<tr><td>${i + 1}</td><td>${esc(listName(r.data))}</td>${DOCS.map(([k]) => `<td class="c">${sym(r.data[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('');
    const w = window.open('', '_blank');
    if (!w) return toast('El navegador bloqueó la ventana. Permite ventanas emergentes para imprimir.');
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Checklist de documentos</title><style>body{font:12px Arial;margin:14px}h1{font-size:16px;margin:0 0 4px}h2{font-size:14px;margin:14px 0 4px}small{color:#666;font-weight:normal}table{border-collapse:collapse;width:100%}td,th{border:1px solid #888;padding:3px 5px}th{background:#eee;font-size:11px;text-align:left}td.c,th.c{text-align:center;width:62px}@media print{.np{display:none}h2{break-after:avoid}}</style><button class="np" onclick="print()">Imprimir</button><h1>Checklist de documentos · matrícula 2027 · 11674 Complejo Educativo Dr. Humberto Romero Alvergue</h1><p>${rows.length} estudiantes · ${today()} · ✔ recibido · ✗ falta · ☐ sin revisar · N/A no aplica</p>${body}`);
    w.document.close();
  }

  function printMissing(rows) {
    const list = rows.filter(r => docsMissing(r.data).length || /falta/i.test(r.data[OBS] || ''));
    if (!list.length) return toast('Nadie en el filtro actual tiene documentos marcados como faltantes.');
    const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const groups = new Map();
    list.forEach(r => { const g = secOf(r.data) || 'Sin grado'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
    const body = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'es')).map(g => `<h2>${esc(g)} <small>(${groups.get(g).length})</small></h2><table><thead><tr><th>#</th><th>Estudiante</th><th>Responsable</th><th>Teléfono</th><th>Documentos que faltan</th><th>Entregado</th></tr></thead><tbody>${groups.get(g).sort((a, b) => byName(a, b)).map((r, i) => `<tr><td>${i + 1}</td><td>${esc(listName(r.data))}</td><td>${esc(trim(r.data['Resp - Primer nombre']) ? fullName(r.data, 'Resp') : '')}</td><td>${esc(r.data['Resp - Teléfono 1'])}</td><td>${esc(docsMissing(r.data).join(', ') || trim(r.data[OBS]).replace(/\n/g, ' '))}</td><td class="c">☐</td></tr>`).join('')}</tbody></table>`).join('');
    const w = window.open('', '_blank');
    if (!w) return toast('El navegador bloqueó la ventana. Permite ventanas emergentes para imprimir.');
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Documentos faltantes</title><style>body{font:12px Arial;margin:14px}h1{font-size:16px;margin:0 0 4px}h2{font-size:14px;margin:14px 0 4px}small{color:#666;font-weight:normal}table{border-collapse:collapse;width:100%}td,th{border:1px solid #888;padding:3px 5px}th{background:#eee;font-size:11px;text-align:left}td.c{text-align:center;width:50px}@media print{.np{display:none}h2{break-after:avoid}}</style>
<button class="np" onclick="print()">Imprimir</button><h1>Documentos faltantes · matrícula 2027 · 11674 Complejo Educativo Dr. Humberto Romero Alvergue</h1><p>${list.length} estudiantes · ${today()}</p>${body}`);
    w.document.close();
  }

  function openBlock(rows) {
    const b = Object.assign({ 'Ingreso - Año lectivo': String(new Date().getFullYear() + 1) }, cfg.block || {});
    const keys = ['Ingreso - Nivel', 'Ingreso - Ciclo', 'Ingreso - Modalidad educativa', 'Ingreso - Modalidad atención', 'Ingreso - Opción', 'Ingreso - Grado', 'Ingreso - Año lectivo', 'Ingreso - Sección'];
    normSecMedia(b); fillOpc(b);
    const grid = h('div', { class: 'grid' }, keys.map(k => field(BYKEY[k], b, () => { fillOpc(b); syncOpc(grid, b); const o = grid.querySelector('[data-key="Ingreso - Opción"]'); if (o) o.hidden = !visible(BYKEY[k0], b); })));
    const k0 = 'Ingreso - Opción';
    { const o = grid.querySelector('[data-key="Ingreso - Opción"]'); if (o) o.hidden = !visible(BYKEY[k0], b); }
    const need = () => !b['Ingreso - Grado'] ? (toast('Elige al menos hasta el grado.'), false) : true;
    const n = rows ? rows.length : 0;
    const body = h('div', {},
      h('p', { class: 'note' }, 'Elige el grado y la sección que estás matriculando. Quedan fijos: cada alumno nuevo, o pasado desde la base, entra ya con estos datos.'),
      grid,
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', onclick: () => { if (!need()) return; cfg.block = Object.assign({}, b); saveCfg(); closeModal(); render(); toast('Bloque guardado: ' + blockLabel()); } }, 'Guardar bloque'),
        n ? h('button', { class: 'btn ghost', title: 'Escribe grado y sección en los estudiantes que ves ahora en la lista', onclick: () => {
          if (!need()) return;
          if (!confirm(`¿Asignar ${[b['Ingreso - Grado'], b['Ingreso - Sección']].filter(Boolean).join(' · ')} a los ${n} estudiantes que ves en la lista? Se cambia su nivel, ciclo, grado y sección.`)) return;
          rows.forEach(r => { BLOCK_KEYS.forEach(k => { if (b[k]) r.data[k] = b[k]; }); touch(r); });
          cfg.block = Object.assign({}, b); saveCfg(); closeModal(); render(); toast(`Asignado a ${n} estudiantes.`);
        } }, `Guardar y asignar a los ${n} de la lista`) : null,
        cfg.block ? h('button', { class: 'btn ghost', onclick: () => { cfg.block = null; saveCfg(); closeModal(); render(); } }, 'Quitar bloque') : null));
    openModal('Bloque de matrícula', body);
  }

  function listView() {
    const total = records.length;
    const GORD = ['Lactancia', 'Inicial', 'Parvularia 4', 'Parvularia 5', 'Parvularia 6', 'Primer Grado', 'Segundo Grado', 'Tercer Grado', 'Cuarto Grado', 'Quinto Grado', 'Sexto Grado', 'Séptimo Grado', 'Octavo Grado', 'Noveno Grado', 'Primer Año', 'Segundo Año', 'Tercer Año'];
    const gIdx = x => { const i = GORD.findIndex(g => x.startsWith(g)); return i < 0 ? 99 : i; };
    const cicloOf = d => trim(d['Ingreso - Ciclo']) || '(sin ciclo)';
    const gradoOf = d => trim(d['Ingreso - Grado']) || '(sin grado)';
    const seccOf = d => trim(d['Ingreso - Sección']) || '(sin sección)';
    const byGrade = (x, y) => gIdx(x) - gIdx(y) || x.localeCompare(y, 'es');
    const F = ui.f;
    const pass = (d, skip) => (skip === 'ciclo' || !F.ciclo.size || F.ciclo.has(cicloOf(d))) && (skip === 'grado' || !F.grado.size || F.grado.has(gradoOf(d))) && (skip === 'sec' || !F.sec.size || F.sec.has(seccOf(d))) && (!ui.mod || modOf(d) === ui.mod);
    // Las opciones de cada lista se calculan con lo elegido en las otras dos (y se cuentan estudiantes)
    const optsOf = (fn, skip, sorter) => {
      const m = new Map();
      records.forEach(r => { if (pass(r.data, skip)) { const v = fn(r.data); m.set(v, (m.get(v) || 0) + 1); } });
      F[skip].forEach(v => { if (!m.has(v)) m.set(v, 0); });
      return [...m.entries()].sort((x, y) => sorter(x[0], y[0]));
    };
    const ciclos = optsOf(d => cicloOf(d), 'ciclo', byGrade);
    const grados = optsOf(d => gradoOf(d), 'grado', byGrade);
    const secs = optsOf(d => seccOf(d), 'sec', (x, y) => x.localeCompare(y, 'es'));
    const nieCount = new Map(); records.forEach(r => { const n = trim(r.data['Est - NIE']); if (n) nieCount.set(n, (nieCount.get(n) || 0) + 1); });
    const dupNie = new Set([...nieCount].filter(([, c]) => c > 1).map(([n]) => n));
    const q = norm(ui.search);   // sin tildes ni mayúsculas: «sofia» encuentra «Sofía»
    const rows = records.filter(r => {
      if (!pass(r.data)) return false;
      if (ui.solo && missingOf(r).length) return false;   // modo «solo completados»: los incompletos no se muestran
      if (ui.status === 'obs' && !trim(r.data[OBS])) return false;
      if (ui.status === 'ok' && missingOf(r).length) return false;
      if (ui.status === 'falta' && !missingOf(r).length) return false;
      if (ui.status === 'm_falta' && inSiges(r.data) && inPaca(r.data)) return false;
      if (ui.status === 'cambio' && !cambioTrasCarga(r)) return false;
      if (ui.status === 'nuevop' && !nuevoPorCargar(r)) return false;
      if (ui.status === 'cargado' && !bothLoaded(r.data)) return false;
      if (ui.status === 'c_sg' && (trim(r.data[CARG.siges]) || trim(r.data[OTRA]))) return false;
      if (ui.status === 'c_pa' && trim(r.data[CARG.pac])) return false;
      if (ui.status === 'dfalta' && !docsMissing(r.data).length) return false;
      if (ui.status === 'dsin' && !docsPending(r.data)) return false;
      if (ui.status === 'vpend' && isVerified(r.data)) return false;
      if (ui.status === 'vpend_sg' && (!inSiges(r.data) || isVerified(r.data))) return false;
      if (ui.status === 'vok' && r.data[V.docs] !== DOCS_OK) return false;
      if (ui.status === 'vfalta' && r.data[V.docs] !== DOCS_FALTA) return false;
      if (ui.status === 'm_amb' && !(inSiges(r.data) && inPaca(r.data))) return false;
      if (ui.status === 'm_alg' && !(inSiges(r.data) || inPaca(r.data))) return false;
      if (ui.status === 'm_sg' && !(inSiges(r.data) && !inPaca(r.data))) return false;
      if (ui.status === 'm_pa' && !(inPaca(r.data) && !inSiges(r.data))) return false;
      if (ui.status === 'm_no' && (inSiges(r.data) || inPaca(r.data))) return false;
      if (ui.status === 'otra' && !trim(r.data[OTRA])) return false;
      if (ui.status === 'nuevo' && r.data[V.tipo] !== 'Nuevo ingreso') return false;
      if (ui.status === 'dup' && !dupNie.has(trim(r.data['Est - NIE']))) return false;
      if (!q) return true;
      return norm([fullName(r.data), r.data['Est - NIE'], r.data['Resp - DUI'], fullName(r.data, 'Resp'), r.data[OBS]].join(' ')).includes(q);
    }).sort(byName);

    const nOcultos = ui.solo ? records.filter(r => enTrabajo(r.data) && missingOf(r).length).length : 0;
    const soloBtn = h('button', { class: 'btn small' + (ui.solo ? '' : ' ghost'), title: ui.solo ? 'Ahora solo ves a los alumnos con todos los datos obligatorios llenos (también en «Revisar y exportar» y al descargar el CSV). Toca para ver a todos.' : 'Ver solo a los alumnos con todos los datos obligatorios llenos', onclick: () => { ui.solo = !ui.solo; ui.gOk = null; store('matricula.solo.v1', ui.solo); render(); } },
      ui.solo ? `✔ Solo completados (${nOcultos} ocultos)` : 'Ver solo completados');
    const search = h('input', { type: 'search', placeholder: 'Buscar nombre, NIE o DUI…', value: ui.search });
    let searchT = null;
    search.addEventListener('input', () => { ui.search = search.value; clearTimeout(searchT); searchT = setTimeout(() => { const pos = search.selectionStart; render(); const s = $('input[type=search]'); s.focus(); s.setSelectionRange(pos, pos); }, 220); });
    const multi = (key, title, opts) => {
      const sel = F[key];
      const det = h('details', { class: 'ms' + (sel.size ? ' on' : '') });
      det.open = ui.openMs === key;
      det.addEventListener('toggle', () => { if (det.open) ui.openMs = key; else if (ui.openMs === key) ui.openMs = ''; });
      const redo = () => { ui.openMs = key; render(); };
      const box = h('input', { type: 'search', class: 'ms-q', placeholder: 'Buscar…', autocomplete: 'off' });
      const items = opts.map(([v, n]) => {
        const cb = h('input', { type: 'checkbox' }); cb.checked = sel.has(v);
        cb.addEventListener('change', () => { cb.checked ? sel.add(v) : sel.delete(v); redo(); });
        const l = h('label', { class: 'ms-opt' + (sel.has(v) ? ' sel' : '') + (n ? '' : ' zero'), 'data-t': norm(v) }, cb, h('span', {}, v), h('em', {}, String(n)));
        return l;
      });
      box.addEventListener('input', () => { const t = norm(box.value); items.forEach(l => { l.hidden = !!t && !l.dataset.t.includes(t); }); });
      const all = h('button', { type: 'button', class: 'ms-all', onclick: e => { e.preventDefault(); items.forEach((l, i) => { if (!l.hidden) sel.add(opts[i][0]); }); redo(); } }, 'Marcar todos');
      const none = h('button', { type: 'button', class: 'ms-all', onclick: e => { e.preventDefault(); sel.clear(); redo(); } }, 'Quitar');
      const label = `${title}${sel.size ? ' · ' + (sel.size === 1 ? [...sel][0] : sel.size + ' elegidos') : ''} ▾`;
      det.append(h('summary', {}, label, sel.size ? h('span', { class: 'ms-n' }, String(sel.size)) : null),
        h('div', { class: 'ms-pop' }, opts.length > 6 ? box : null, h('div', { class: 'ms-bar' }, all, none), ...items));
      return det;
    };
    const cicSel = multi('ciclo', 'Ciclo', ciclos), graSel = multi('grado', 'Grado', grados), secSel = multi('sec', 'Sección', secs);
    const STATES = [['', 'Todos los estados'], ['vpend_sg', 'Matriculados en SIGES: documentos por verificar'], ['vpend', 'Físico: por verificar (todos)'], ['c_sg', 'Falta marcar cargado en SIGES'], ['c_pa', 'Falta marcar cargado en Pacamara'], ['m_falta', 'Falta en SIGES o en Pacamara'], ['dfalta', 'Documentos: con faltantes'], ['dsin', 'Documentos: sin revisar'], ['vok', 'Físico: verificados completos'], ['vfalta', 'Físico: verificados con faltantes'], ['m_amb', 'Matriculados en SIGES y Pacamara'], ['m_alg', 'Matriculados en alguno de los dos'], ['m_sg', 'Solo en SIGES'], ['m_pa', 'Solo en Pacamara'], ['m_no', 'En ninguno de los dos'], ['otra', 'Matrícula abierta en otra escuela'], ['cambio', 'Cambiaron después de cargar'], ['nuevop', 'Nuevos por cargar'], ['cargado', 'Matrícula cargada (verde)'], ['nuevo', 'Nuevos ingresos'], ['dup', 'NIE repetido'], ['obs', 'Con observaciones'], ['falta', 'Con datos faltantes'], ['ok', 'Completados (obligatorios llenos)']];
    const stName = v => (STATES.find(x => x[0] === v) || [])[1] || '';
    const estSel = (() => {
      const det = h('details', { class: 'ms' + (ui.status ? ' on' : '') }); det.open = ui.openMs === 'estado';
      det.addEventListener('toggle', () => { if (det.open) ui.openMs = 'estado'; else if (ui.openMs === 'estado') ui.openMs = ''; });
      det.append(h('summary', {}, 'Estado' + (ui.status ? ' · ' + stName(ui.status) : '') + ' ▾'),
        h('div', { class: 'ms-pop' }, ...STATES.map(([v, t]) => { const rd = h('input', { type: 'radio', name: 'est' }); rd.checked = ui.status === v; rd.addEventListener('change', () => { ui.status = v; ui.openMs = ''; render(); }); return h('label', { class: 'ms-opt' + (ui.status === v ? ' sel' : '') }, rd, h('span', {}, t)); })));
      return det;
    })();
    const anyF = F.ciclo.size || F.grado.size || F.sec.size || ui.status || ui.mod;
    const chipsRow = anyF ? h('div', { class: 'fchips' }, [...['ciclo', 'grado', 'sec'].flatMap(k => [...F[k]].map(v =>
      h('button', { class: 'fchip', title: 'Quitar este filtro', onclick: () => { F[k].delete(v); render(); } }, (k === 'sec' ? 'Sección ' : '') + v, ' ✕'))),
      ui.status ? h('button', { class: 'fchip', title: 'Quitar este filtro', onclick: () => { ui.status = ''; render(); } }, stName(ui.status), ' ✕') : null,
      ui.mod ? h('button', { class: 'fchip', title: 'Quitar este filtro', onclick: () => { ui.mod = ''; render(); } }, 'Bachillerato ' + ui.mod, ' ✕') : null]) : null;
    const clr = anyF ? h('button', { class: 'linkbtn', onclick: () => { F.ciclo.clear(); F.grado.clear(); F.sec.clear(); ui.status = ''; ui.mod = ''; render(); } }, 'Quitar filtros') : null;
    // paginación: solo se dibujan las primeras filas (la lista completa sigue en el filtro, impresión y exportación)
    const limKey = JSON.stringify([[...F.ciclo], [...F.grado], [...F.sec], ui.status, ui.search, ui.mod]);
    if (ui.limKey !== limKey) { ui.limKey = limKey; ui.limit = 100; }

    ui.visible = rows;
    const baseHits = trim(ui.search).length >= 3 ? baseFind(ui.search) : [];
    const baseBox = baseHits.length ? h('div', { class: 'basebox' },
      h('h3', {}, `En la base de Pacamara (aún no matriculados): ${baseHits.length}${baseHits.length >= 12 ? '+' : ''}`),
      h('p', { class: 'note' }, cfg.block && blockLabel() ? `Al pulsar «Matricular» se pasa a ${blockLabel()} con todos sus datos ya cargados.` : 'Al pulsar «Matricular» se abre su ficha con todos sus datos ya cargados. Define un bloque de matrícula para que también se llene el grado y la sección.'),
      ...baseHits.map(b => h('div', { class: 'brow' },
        h('div', {}, h('b', {}, listName(b.data)), h('div', { class: 'note' }, [b._n && 'NIE ' + b._n, b.data['Est - Fecha nacimiento'], b.data['Matrícula - Estado SIGES'] === 'Matrícula abierta en SIGES' ? 'Abierta en SIGES' : ''].filter(Boolean).join(' · '))),
        h('button', { class: 'btn small', onclick: () => { const r = promote(b); if (cfg.block && blockLabel()) { ui.search = ''; toast(`${listName(r.data)} matriculado en ${blockLabel()}.`); render(); } else openRec(r.id); } }, 'Matricular')))) : null;
    const blockBar = h('div', { class: 'blockbar' + (blockLabel() ? ' on' : '') },
      blockLabel() ? [h('span', {}, '📌 Matriculando en: '), h('b', {}, blockLabel()), h('span', { class: 'note' }, ` · ${(cfg.block['Ingreso - Ciclo'] || '')} · ${cfg.block['Ingreso - Modalidad atención'] || ''} · ${cfg.block['Ingreso - Año lectivo'] || ''}`),
        h('span', { class: 'sp' }), h('button', { class: 'btn small', onclick: () => openBlock(rows) }, 'Cambiar / aplicar'), h('button', { class: 'btn ghost small', onclick: () => { cfg.block = null; saveCfg(); render(); } }, 'Quitar')]
        : [h('span', {}, '📌 Sin bloque de matrícula. Elige grado y sección una sola vez y todos los que matricules se llenan solos.'), h('span', { class: 'sp' }), h('button', { class: 'btn small', onclick: () => openBlock(rows) }, 'Definir bloque')]);
    function avance() {
      const m = new Map();
      records.forEach(r => { const g = gradoOf(r.data); const e = m.get(g) || { t: 0, v: 0 }; e.t++; if (isVerified(r.data)) e.v++; m.set(g, e); });
      const list = [...m.entries()].sort((a, b) => byGrade(a[0], b[0]));
      const det = h('details', { class: 'avance' }, h('summary', {}, 'Avance de verificación por grado'),
        h('div', { class: 'avgrid' }, list.map(([g, e]) => h('div', { class: 'avrow', onclick: () => { F.grado.clear(); F.grado.add(g); ui.mod = ''; render(); } },
          h('span', {}, g), h('div', { class: 'bar' }, h('i', { style: `width:${e.t ? Math.round(100 * e.v / e.t) : 0}%` })), h('em', {}, `${e.v}/${e.t}`)))));
      det.open = !!ui.avOpen; det.addEventListener('toggle', () => { ui.avOpen = det.open; });
      return det;
    }
    // ----- carga en ambos sistemas: marcar lo descargado y ver el avance por sección -----
    function cargaGroups() {
      const m = new Map();
      records.forEach(r => {
        const d = r.data; if (!enTrabajo(d)) return;
        const g = gradoOf(d), sc = seccOf(d), mo = modOf(d), k = g + '\u0001' + sc + '\u0001' + mo, e = m.get(k) || { g, s: sc, mod: mo, comp: 0, carg: 0, inc: 0, pend: [], otra: 0, otraC: 0 };
        const otra = !!trim(d[OTRA]);
        if (otra) e.otra++;                                    // en otra escuela: no se matriculan en SIGES (Pacamara sí)
        if (bothLoaded(d)) { e.comp++; if (otra) e.otraC++; else e.carg++; }   // otraC = en otra escuela y ya cargados en Pacamara (solo les falta SIGES, que no se puede)
        else if (!missingOf(r).length) { e.comp++; e.pend.push(r); } else e.inc++;
        m.set(k, e);
      });
      return [...m.values()].sort((a, b) => byGrade(a.g, b.g) || (a.mod || '').localeCompare(b.mod || '', 'es') || a.s.localeCompare(b.s, 'es'));
    }
    function marcarCargados(list) {
      const who = operator(); if (!who) return false;
      const st = `${today()} · ${who}`;
      list.forEach(r => { const d = r.data; if (!trim(d[CARG.siges]) && !trim(d[OTRA])) d[CARG.siges] = st; if (!trim(d[CARG.pac])) d[CARG.pac] = st; sellar(d); hmem.set(r.id, d[HUELLA] || ''); touch(r); });   // con otra escuela solo Pacamara
      return true;
    }
    const ORD = { Primer: '1°', Segundo: '2°', Tercer: '3°', Cuarto: '4°', Quinto: '5°', Sexto: '6°', Séptimo: '7°', Octavo: '8°', Noveno: '9°' };
    const shortG = g => g.replace(/^(\S+) Grado$/, (m, o) => (ORD[o] || o) + ' grado').replace(/^(\S+) Año$/, (m, o) => (ORD[o] || o) + ' año').replace('Parvularia ', 'Parv. ');
    function cargaPanel() {
      const nN = records.filter(r => enTrabajo(r.data) && nuevoPorCargar(r)).length, nC = records.filter(r => enTrabajo(r.data) && cambioTrasCarga(r)).length;
      const gs = cargaGroups(), tot = gs.reduce((a, e) => a + e.carg + e.otraC, 0), totc = gs.reduce((a, e) => a + e.comp, 0), totO = gs.reduce((a, e) => a + e.otra, 0);
      const det = h('details', { class: 'avance cargapan' }, h('summary', {}, `Cargados en SIGES y Pacamara por sección · ${tot} de ${totc} completos`, totO ? h('span', { class: 'pill-o', title: 'Alumnos pendientes de cargar porque ya tienen matrícula abierta en otra escuela' }, `🏫 ${totO} en otra escuela`) : null,
        nN ? h('span', { class: 'pill-n', title: 'Nuevos ingresos registrados que todavía no se cargan. Toca para ver la lista.', onclick: e => { e.preventDefault(); ui.status = 'nuevop'; render(); } }, `🆕 ${nN} nuevos por cargar`) : null,
        nC ? h('span', { class: 'pill-c', title: 'Alumnos ya cargados que cambiaron después. Toca para ver la lista.', onclick: e => { e.preventDefault(); ui.status = 'cambio'; render(); } }, `✎ ${nC} con cambios`) : null),
        h('div', { class: 'cgrid' }, gs.map(e => {
          const falta = e.comp - e.carg - e.otraC;            // completos que sí faltan por cargar
          const st = e.comp && e.carg === e.comp ? 'ok' : e.comp && e.otraC && falta <= 0 ? 'otra' : e.carg || e.otraC ? 'part' : 'none';
          const bar = e.comp && e.otraC ? h('div', { class: 'cbar' }, h('i', { class: 'g', style: `width:${e.carg / e.comp * 100}%` }), h('i', { class: 'p', style: `width:${e.otraC / e.comp * 100}%` }), h('i', { class: 'f', style: `width:${Math.max(falta, 0) / e.comp * 100}%` })) : null;
          const txt = st === 'ok' ? `✔ ${e.carg} cargados` : st === 'otra' ? `✔ ${e.carg} cargados · 🏫 ${e.otraC}` : `${e.carg + e.otraC}/${e.comp} cargados`;
          return h('button', { type: 'button', class: 'ctile ' + st + (e.otra && st !== 'otra' ? ' tiene-o' : ''), title: `${e.carg} cargados en ambos de ${e.comp} con datos completos${e.inc ? ' · ' + e.inc + ' aún incompletos' : ''}${e.otra ? ' · ' + e.otra + ' pendiente(s) por matrícula en otra escuela' : ''}. Toca para filtrar la lista.`,
            onclick: () => { F.grado.clear(); F.sec.clear(); F.grado.add(e.g); F.sec.add(e.s); ui.mod = e.mod || ''; render(); } },
            h('b', {}, `${shortG(e.g)} ${e.s.split(' - ')[0]}${/Vesp/.test(e.s) ? ' (V)' : ''}`, e.mod ? h('span', { class: 'cmod ' + (e.mod === 'Técnico' ? 'tec' : 'gen') }, e.mod === 'Técnico' ? 'Técnico' : 'General') : null), h('span', {}, txt, e.inc ? h('small', {}, ` · ${e.inc} sin completar`) : null),
            e.otra ? h('span', { class: 'o' }, `🏫 ${e.otra} en otra escuela`) : null, bar);
        })),
        h('p', { class: 'note' }, 'Verde: todos los alumnos completos de esa sección ya están cargados en ambos sistemas. Lila discontinuo: todo lo demás está cargado y solo quedan alumnos con matrícula en otra escuela (esos van solo en Pacamara). Amarillo: faltan por cargar (borde lila si además hay alumnos de otra escuela). Gris: todavía ninguno. Barra: verde cargados · lila otra escuela · rayado lo que falta.'));
      det.open = ui.cgOpen == null ? true : ui.cgOpen; det.addEventListener('toggle', () => { ui.cgOpen = det.open; });
      return det;
    }
    function openCargados() {
      const body = h('div', {}), pick = new Set();
      const byId = new Map(records.map(r => [r.id, r]));
      const done = n => { closeModal(); render(); toast(`Marcados ${n} alumnos como cargados en SIGES y Pacamara.`, 5000); };
      const paint = () => {
        const gs = cargaGroups().filter(e => e.pend.length), last = load('matricula.lastexp.v1', null);
        const lastRecs = last ? last.ids.map(id => byId.get(id)).filter(Boolean) : [], okSet = last && last.ok ? new Set(last.ok) : null;
        const lastPend = lastRecs.filter(r => enTrabajo(r.data) && (okSet ? okSet.has(r.id) : !missingOf(r).length) && !bothLoaded(r.data));   // los que iban completos cuando lo descargaste
        const when = last ? new Date(last.at).toLocaleString('es-SV', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
        const box1 = h('div', { class: 'cg-box' }, h('b', {}, 'Último CSV que descargaste'),
          last ? h('p', { class: 'note' }, `${when} · ${lastRecs.length} alumnos en el archivo, de ellos ${lastPend.length} iban completos y sin marcar. Los que iban incompletos no se tocan.`) : h('p', { class: 'note' }, 'Todavía no has descargado un CSV desde este navegador.'),
          h('button', { class: 'btn', disabled: !lastPend.length, onclick: () => { if (marcarCargados(lastPend)) done(lastPend.length); } }, `✔ Marcar esos ${lastPend.length} como cargados en SIGES y Pacamara`));
        const rows = gs.map(e => { const k = e.g + '\u0001' + e.s, cb = h('input', { type: 'checkbox' }); cb.checked = pick.has(k); cb.addEventListener('change', () => { cb.checked ? pick.add(k) : pick.delete(k); paint(); });
          return h('label', { class: 'cg-row' }, cb, h('span', {}, `${e.g} · ${e.s}`), h('em', {}, `${e.pend.length} completos sin marcar`)); });
        const sel = gs.filter(e => pick.has(e.g + '\u0001' + e.s)), n = sel.reduce((a, e) => a + e.pend.length, 0);
        const box2 = h('div', { class: 'cg-box' }, h('b', {}, 'O elegir por sección'), h('p', { class: 'note' }, 'Solo se marcan los alumnos con todos los datos obligatorios llenos.'),
          rows.length ? rows : h('p', { class: 'note' }, 'No hay alumnos completos pendientes de marcar.'),
          h('button', { class: 'btn', disabled: !n, onclick: () => { const list = sel.flatMap(e => e.pend); if (marcarCargados(list)) done(list.length); } }, `✔ Marcar ${n} de las secciones elegidas`));
        body.replaceChildren(h('p', { class: 'note' }, 'Se marca como cargado en SIGES y en Pacamara con tu nombre y la fecha de hoy; las secciones cambian de color en el panel de indicadores. Si te equivocas, quita la marca en «Cargar a SIGES / Pacamara» del alumno.'), box1, box2);
      };
      paint(); openModal('Marcar como cargados en SIGES y Pacamara', body);
    }
    function rowMenu(ev, r) {
      ev.stopPropagation(); const had = document.querySelector('.rmenu'); document.querySelectorAll('.rmenu').forEach(m => m.remove()); if (had && had._for === r.id) return;
      const rc = ev.currentTarget.getBoundingClientRect();
      const m = h('div', { class: 'rmenu' },
        h('button', { onclick: () => { m.remove(); openLoader(r); } }, 'Cargar a SIGES / Pacamara'),
        h('button', { onclick: () => { m.remove(); dupRec(r.id); } }, 'Duplicar (mismo responsable y domicilio)'),
        h('button', { class: 'danger', onclick: () => { m.remove(); delRec(r.id); } }, 'Borrar'));
      m._for = r.id; document.body.append(m);
      m.style.top = Math.min(rc.bottom + 4, window.innerHeight - m.offsetHeight - 8) + 'px'; m.style.left = Math.max(8, rc.right - m.offsetWidth) + 'px';
      const close = e => { if (e && e.type === 'click' && m.contains(e.target)) return; if (e && e.type === 'keydown' && e.key !== 'Escape') return; m.remove(); document.removeEventListener('click', close, true); document.removeEventListener('keydown', close, true); window.removeEventListener('scroll', close, true); };
      setTimeout(() => { document.addEventListener('click', close, true); document.addEventListener('keydown', close, true); window.addEventListener('scroll', close, true); });
    }
    // ----- panel que se despliega al tocar al alumno: solo los obligatorios que le faltan -----
    const ADDR_PAIRS = [['Zona', 'Zona'], ['Departamento residencia', 'Departamento'], ['Municipio residencia', 'Municipio'], ['Distrito', 'Distrito'], ['Cantón', 'Cantón'], ['Caserío', 'Caserío'], ['Tipo calle', 'Tipo calle'], ['Dirección', 'Dirección']];
    function shortcutFor(d, k) {
      const have = x => trim(d[x]);
      const mk = (label, run) => ({ label, run });
      if (k === 'Resp - Teléfono 1' && have('Est - Teléfono 1')) return mk('Usar el del estudiante', () => { d[k] = d['Est - Teléfono 1']; });
      if (k === 'Est - Teléfono 1' && have('Resp - Teléfono 1')) return mk('Usar el del responsable', () => { d[k] = d['Resp - Teléfono 1']; });
      const mail = x => have(x) && !/@clases\.edu\.sv$/i.test(trim(d[x]));
      if (k === 'Resp - Correo electrónico' && mail('Est - Correo electrónico')) return mk('Usar el del estudiante', () => { d[k] = trim(d['Est - Correo electrónico']).toLowerCase(); });
      if (k === 'Est - Correo electrónico' && mail('Resp - Correo electrónico')) return mk('Usar el del responsable', () => { d[k] = trim(d['Resp - Correo electrónico']).toLowerCase(); });
      const i = ADDR_PAIRS.findIndex(([e, r]) => k === 'Est - ' + e || k === 'Resp - ' + r);
      if (i >= 0) {
        const toEst = k.startsWith('Est'), src = toEst ? 'Resp - ' + ADDR_PAIRS[i][1] : 'Est - ' + ADDR_PAIRS[i][0];
        if (have(src)) return mk(toEst ? 'Copiar del responsable' : 'Copiar del estudiante', () => { ADDR_PAIRS.forEach(([e, r]) => { const from = toEst ? 'Resp - ' + r : 'Est - ' + e, to = toEst ? 'Est - ' + e : 'Resp - ' + r; if (have(from) && !have(to)) d[to] = d[from]; }); });
      }
      const bl = blockData();
      if (k.startsWith('Ingreso - ') && trim(bl[k])) return mk('Usar el bloque', () => { Object.keys(bl).forEach(x => { if (x.startsWith('Ingreso - ') && trim(bl[x]) && !have(x)) d[x] = bl[x]; }); });
      return null;
    }
    const FLUSH = new Map();
    function xTr(r, list, tr, reopen) {
      const d = r.data, miss = missingOf(r);
      let keys = [...new Set(miss.map(m => m.key))];
      if (window.CASCADE) {   // grado y sección dependen de nivel, ciclo, modalidad y atención: si alguno está vacío se muestra también
        const first = Math.min(...keys.map(k => CASCADE.ORDER.indexOf(k)).filter(i => i >= 0), 99);
        if (first < 99) CASCADE.ORDER.slice(0, first).forEach(k => { if (!trim(d[k]) && !keys.includes(k)) keys.push(k); });
        keys.sort((x, y) => { const a = CASCADE.ORDER.indexOf(x), b = CASCADE.ORDER.indexOf(y); return (a < 0 || b < 0) ? 0 : a - b; });
      }
      keys = keys.filter(k => BYKEY[k] && !FIXED[k]);
      const td = h('td', { colspan: 3 }), row = h('tr', { class: 'xrow' }, td); row._id = r.id;
      const title = h('b', {}), wraps = {};
      const paintTitle = () => { const n = missingOf(r).length; title.textContent = n ? `Faltan ${n} datos obligatorios` : '✔ Datos completos'; };
      const saveNow = () => { clearTimeout(FLUSH.get(r.id)); if (FLUSH.has(r.id)) { FLUSH.delete(r.id); touch(r); const nt = rowTr(r, list); const cur = tbodyOf(row).querySelector(`tr.row[data-id="${r.id}"]`); if (cur) { nt.classList.add('sel'); cur.replaceWith(nt); } paintTitle(); } };
      const after = c => { if (wraps[c.key]) wraps[c.key].classList.toggle('done', !!trim(d[c.key])); clearTimeout(FLUSH.get(r.id)); FLUSH.set(r.id, setTimeout(saveNow, 600)); };
      const next = () => {
        saveNow(); const i = list.findIndex(x => x.id === r.id), n = list[i + 1]; ui.exp = n ? n.id : null; const y = window.scrollY; render();
        const el = n && document.querySelector(`tr.row[data-id="${n.id}"]`); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); else window.scrollTo(0, y);
      };
      const GROUPS = [['Datos de ingreso', k => k.startsWith('Ingreso')], ['Estudiante', k => k.startsWith('Est')], ['Responsable', k => k.startsWith('Resp')], ['Matrícula', () => true]];
      const used = new Set(), blocks = [];
      GROUPS.forEach(([t, f]) => {
        const ks = keys.filter(k => !used.has(k) && f(k)); ks.forEach(k => used.add(k)); if (!ks.length) return;
        const grid = h('div', { class: 'xgrid', 'data-casc-root': '' });
        ks.forEach(k => {
          const w = h('div', { class: 'xf' }); wraps[k] = w;
          w.append(field(BYKEY[k], d, after));
          const sc = shortcutFor(d, k);
          if (sc) w.append(h('button', { type: 'button', class: 'linkbtn xs', onclick: e => { e.stopPropagation(); sc.run(); clearTimeout(FLUSH.get(r.id)); FLUSH.set(r.id, 1); saveNow(); const nx = xTr(r, list, tr); row.replaceWith(nx); const f = nx.querySelector('input,select'); if (f) f.focus(); } }, sc.label));
          if (trim(d[k])) w.classList.add('done');
          grid.append(w);
        });
        blocks.push(h('div', { class: 'xg' }, h('div', { class: 'xt' }, t), grid));
      });
      paintTitle();
      td.append(h('div', { class: 'xp', onclick: e => e.stopPropagation(), onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); next(); } } },
        h('div', { class: 'xh' }, title, h('span', { class: 'note' }, ' · se guardan solos al escribir'), h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn ghost small', onclick: () => { saveNow(); ui.exp = null; row.remove(); tr.classList.remove('sel'); } }, 'Cerrar ▲')),
        blocks.length ? blocks : h('div', { class: 'note' }, 'Este alumno no tiene campos obligatorios pendientes.'),
        h('div', { class: 'xa' }, h('button', { type: 'button', class: 'btn', onclick: next }, 'Guardar y siguiente alumno →'), h('button', { type: 'button', class: 'btn ghost', onclick: () => { saveNow(); openRec(r.id); } }, 'Abrir ficha completa'), h('span', { class: 'sp' }), h('span', { class: 'note' }, 'Tab pasa al siguiente campo · Ctrl+Enter guarda y baja al siguiente'))));
      return row;
    }
    const tbodyOf = el => el.closest('tbody');
    function rowTr(r, list) {
        const d = r.data, miss = missingOf(r), ver = isVerified(d), fal = docsMissing(d).length, nie = trim(d['Est - NIE']);
        const sub = [nie ? nie : 'Sin NIE', trim(d['Ingreso - Grado']) || null, trim(d['Ingreso - Sección']) || trim(d['Ingreso - Sección actual (referencia)']) || null, null].filter(Boolean).join(' · ');
        const rdui = trim(d['Resp - DUI']), rotro = trim(d['Resp - Otra identificación']), rdoc = rdui || trim(d['Resp - NUI']) || trim(d['Resp - NIE']) || rotro;
        const sub2 = trim(d['Resp - Primer nombre']) ? ['Resp.: ' + fullName(d, 'Resp'), (rdui ? 'DUI ' : rdoc ? (rotro && rdoc === rotro ? 'Otra id. ' : 'Doc. ') : '') + (rdoc || 'Sin DUI')].join(' · ') : 'Sin responsable · Sin DUI';
        const cam = cambioTrasCarga(r), nuevoP = nuevoPorCargar(r), carg = bothLoaded(d);
        const tr = h('tr', { class: 'row' + (trim(d[OTRA]) ? ' otra-row' : '') + (carg && !cam ? ' cargado-row' : '') + (cam ? ' cambio-row' : '') + (nuevoP && !trim(d[OTRA]) ? ' nuevo-row' : ''), 'data-id': r.id, onclick: () => toggleX(tr, r, list) },
          h('td', { class: 'c1' },
            h('div', { class: 'nm' }, listName(d), d[V.tipo] === 'Nuevo ingreso' ? h('span', { class: 'tag new' }, 'Nuevo') : null, lockOf(r.id) ? h('span', { class: 'tag bad', title: lockOf(r.id).by + ' lo tiene abierto ahora' }, '✎ ' + lockOf(r.id).by.split(' ')[0]) : null, dupNie.has(nie) ? h('span', { class: 'tag bad', title: 'Otro registro tiene este mismo NIE' }, 'NIE repetido') : null),
            h('div', { class: 'sub' }, sub, esPrimerBach(d) && modOf(d) ? h('span', { class: 'cmod ' + (modOf(d) === 'Técnico' ? 'tec' : 'gen'), title: trim(d['Ingreso - Opción']) || 'Bachillerato General' }, modOf(d) === 'Técnico' ? 'Técnico · ' + (trim(d['Ingreso - Opción']) || '') : 'General') : null), h('div', { class: 'sub' }, sub2)),
          h('td', { class: 'est' },
            h('div', { class: 'mat' },
              h('span', { class: 'pill ' + (trim(d[OTRA]) ? 'na' : inSiges(d) ? 'on' : 'off'), title: trim(d[OTRA]) ? 'No aplica: tiene matrícula abierta en otra escuela, en SIGES no se matricula' : inSiges(d) ? 'Con matrícula abierta en SIGES' : 'No aparece con matrícula abierta en SIGES' }, trim(d[OTRA]) ? 'SIGES 🏫' : 'SIGES'),
              h('span', { class: 'pill ' + (inPaca(d) ? 'on' : 'off'), title: inPaca(d) ? 'Matrícula 2027 cargada en Pacamara' : 'Aún sin matricular en Pacamara' + (trim(d['Ingreso - Sección actual (referencia)']) ? ' (su sección actual: ' + d['Ingreso - Sección actual (referencia)'] + ')' : '') }, 'Pacamara')),
            h('div', { class: 'l2' },
              miss.length ? h('span', { class: 'tag bad', title: miss.slice(0, 12).map(m => m.label).join('\n') }, `Faltan ${miss.length} datos`) : h('span', { class: 'tag ok', title: 'Todos los campos obligatorios de SIGES y Pacamara están llenos' }, '✔ Datos completos'),
              ver ? h('span', { class: 'tag ' + (d[V.docs] === DOCS_OK ? 'ok' : 'bad'), title: `${d[V.docs]}\n${d[V.fecha] || ''} ${d[V.por] || ''}` }, d[V.docs] === DOCS_OK ? '✔ Expediente completo' : '✔ Expediente con faltantes') : h('span', { class: 'tag sin', title: 'Todavía no se ha revisado el expediente físico de este alumno. No significa que falten documentos.' }, 'Sin revisar'),
              fal ? h('span', { class: 'tag bad', title: docsMissing(d).join('\n') }, `Faltan ${fal} documentos`) : null,
              cam ? h('span', { class: 'tag cambio', title: 'Cambió después de cargarlo. Actualiza esos cambios en SIGES/Pacamara y pulsa «Ya lo actualicé».' }, '✎ Cambió después de cargar') : carg ? h('span', { class: 'tag cargado', title: 'Matrícula cargada' }, '✔ Matrícula cargada') : null,
              nuevoP ? h('span', { class: 'tag nuevop', title: 'Nuevo ingreso registrado y todavía sin cargar' }, '🆕 Nuevo · por cargar') : null,
              trim(d[OTRA]) ? h('span', { class: 'tag otra', title: 'Matrícula abierta en otra escuela\nMarcado: ' + trim(d[OTRA]) }, '🏫 Matrícula abierta en otra escuela') : null,
              trim(d[OBS]) ? h('span', { class: 'tag bad', title: trim(d[OBS]) }, '📝 Observaciones') : null)),
          h('td', { class: 'actions' },
            esPrimerBach(d) ? h('span', { class: 'seg' + (modOf(d) === 'Técnico' ? ' tec' : modOf(d) ? ' gen' : ''), title: 'Bachillerato al que pasa (viene de Noveno): fija modalidad, opción, Primer Año y sección A' },
              ['General', 'Técnico'].map(m => h('button', { type: 'button', class: modOf(d) === m ? 'on' : '', onclick: e => { e.stopPropagation(); setBach(r, m); render(); } }, m))) : null,
            h('button', { class: 'btn small', title: 'Abrir la ficha completa del alumno', onclick: e => { e.stopPropagation(); openRec(r.id); } }, 'Abrir ficha'),
            h('button', { class: 'btn small' + (trim(d[OTRA]) ? ' otra-on' : ' ghost'), title: trim(d[OTRA]) ? 'Marcado como matrícula abierta en otra escuela (' + trim(d[OTRA]) + '). Toca para quitar la marca.' : 'Marcar que este alumno tiene matrícula abierta en otra escuela', onclick: e => { e.stopPropagation(); if (toggleOtra(r)) render(); } }, trim(d[OTRA]) ? '🏫 Otra escuela ✔' : '🏫 Otra escuela'),
            cam ? h('button', { class: 'btn small cambio-on', title: 'Ya actualicé en SIGES/Pacamara los cambios de este alumno', onclick: e => { e.stopPropagation(); if (ackCambios(r)) render(); } }, '✔ Ya lo actualicé') : null,
            ver ? null : h('button', { class: 'btn ghost small', title: 'Marcar que el expediente físico coincide', onclick: e => { e.stopPropagation(); if (setVerified(r, DOCS_OK)) render(); } }, 'Verificar'),
            h('button', { class: 'btn ghost small', title: 'Cargar, duplicar o borrar', 'aria-label': 'Más acciones', onclick: e => rowMenu(e, r) }, '⋯')));
      return tr;
    }
    function toggleX(tr, r, list) {
      const was = tr.nextElementSibling && tr.nextElementSibling.classList.contains('xrow') && tr.nextElementSibling._id === r.id;
      document.querySelectorAll('tr.xrow').forEach(x => { x.remove(); }); document.querySelectorAll('tr.row.sel').forEach(x => x.classList.remove('sel'));
      if (was) { ui.exp = null; return; }
      ui.exp = r.id; tr.classList.add('sel'); const x = xTr(r, list, tr); tr.after(x);
      const f = x.querySelector('input,select'); if (f) f.focus({ preventScroll: true });
      x.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    const mkTable = (list) => {
      const shown = list.slice(0, ui.limit), body = h('tbody', {});
      shown.forEach(r => { const tr = rowTr(r, shown); body.append(tr); if (ui.exp === r.id) { tr.classList.add('sel'); body.append(xTr(r, shown, tr)); } });
      return h('table', { class: 'lst' }, h('colgroup', {}, h('col', {}), h('col', { style: 'width:270px' }), h('col', { style: 'width:480px' })), h('thead', {}, h('tr', {}, ['Estudiante', 'Estado', ''].map(t => h('th', {}, t)))), body);
    };

    // ---------- checklist de documentos: casillas directo en la lista ----------
    const DSHORT = ['Partida', 'DUI resp.', 'Foto', 'Certificado', 'Conducta', 'NIE'];
    const DSYM = { 'Recibido': ['✔', 'ok'], 'Falta': ['✗', 'bad'], 'No aplica': ['N/A', 'na'], '': ['·', ''] };
    const DNEXT = { '': 'Recibido', 'Recibido': 'Falta', 'Falta': 'No aplica', 'No aplica': '' };
    function docsTable(list) {
      const sumEl = r => { const m = docsMissing(r.data).length, p = docsPending(r.data); return m ? h('span', { class: 'pill2 bad' }, `Faltan ${m}`) : p ? h('span', { class: 'pill2 warn' }, `${p} sin revisar`) : h('span', { class: 'pill2 ok' }, 'Completo'); };
      const ths = DOCS.map(([k, t], i) => h('th', { class: 'dkh', title: t }, DSHORT[i], h('small', {}, '')));
      const paintHead = () => ths.forEach((th, i) => { th.querySelector('small').textContent = `${list.filter(r => r.data[DOCS[i][0]] === 'Recibido').length}/${list.length}`; });
      const body = list.slice(0, ui.limit).map(r => {
        const tr = h('tr', { class: 'row dkrow' });
        const sumTd = h('td', {}, sumEl(r));
        const cells = DOCS.map(([k, t]) => {
          const b = h('button', { type: 'button', class: 'dk', title: `${t}: toca para cambiar (vacío → recibido → falta → no aplica)` });
          const paint = () => { const [sym, cls] = DSYM[r.data[k] || '']; b.textContent = sym; b.className = 'dk ' + cls; b.setAttribute('aria-label', `${t}: ${r.data[k] || 'sin revisar'}`); };
          b.addEventListener('click', () => { r.data[k] = DNEXT[r.data[k] || '']; syncObsDocs(r.data); touch(r); paint(); sumTd.replaceChildren(sumEl(r)); paintHead(); });
          paint(); b._paint = paint; return h('td', { class: 'dkc' }, b);
        });
        const all = h('button', { type: 'button', class: 'btn ghost small', title: 'Marcar todos como recibidos (menos los que no aplican)', onclick: () => { DOCS.forEach(([k]) => { if (r.data[k] !== 'No aplica') r.data[k] = 'Recibido'; }); syncObsDocs(r.data); touch(r); cells.forEach(td => td.firstChild._paint()); sumTd.replaceChildren(sumEl(r)); paintHead(); } }, 'Todos ✔');
        tr.append(h('td', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); openRec(r.id); } }, listName(r.data) || '(sin nombre)')), h('td', {}, secOf(r.data) || '—'), ...cells, sumTd, h('td', {}, all));
        return tr;
      });
      const t = h('table', { class: 'dktable' }, h('thead', {}, h('tr', {}, h('th', {}, 'Estudiante'), h('th', {}, 'Sección'), ...ths, h('th', {}, 'Resumen'), h('th', {}, ''))), h('tbody', {}, body));
      paintHead(); return t;
    }
    const moreBtns = (n) => n > ui.limit ? h('div', { class: 'more' }, h('button', { class: 'btn', onclick: () => { ui.limit += 100; const y = window.scrollY; render(); window.scrollTo(0, y); } }, `Mostrar 100 más (quedan ${n - ui.limit})`), ' ', h('button', { class: 'btn ghost', onclick: () => { ui.limit = rows.length; const y = window.scrollY; render(); window.scrollTo(0, y); } }, 'Mostrar todos')) : null;
    const group = (key, title, cls, list, openDef) => {
      const det = h('details', { class: 'grp ' + cls }, h('summary', {}, h('span', { class: 'grp-t' }, title), h('span', { class: 'grp-n' }, String(list.length))),
        list.length ? h('div', { class: 'table-wrap' }, mkTable(list), moreBtns(list.length)) : h('div', { class: 'grp-empty' }, cls === 'ok' ? 'Aún no hay alumnos completados en este filtro.' : 'No quedan pendientes en este filtro.'));
      det.open = ui[key] == null ? openDef : ui[key]; det.addEventListener('toggle', () => { ui[key] = det.open; });
      return det;
    };
    const pendRows = ui.listMode === 'docs' ? [] : rows.filter(r => missingOf(r).length), okRows = ui.listMode === 'docs' ? [] : rows.filter(r => !missingOf(r).length);
    const table = ui.listMode === 'docs' ? docsTable(rows) : h('div', { class: 'grps' }, ui.solo ? null : group('gPend', 'Pendientes de completar', 'pend', pendRows, true), group('gOk', 'Completados', 'ok', okRows, !!ui.solo));

    let nVer = 0, nVerSg = 0, nDocs = 0, nFalta = 0, nNuevo = 0, nOk = 0, nObs = 0, nAmb = 0, nNin = 0;
    for (const r of records) {
      const d = r.data, a = inSiges(d), p = inPaca(d);
      if (!isVerified(d)) { nVer++; if (a) nVerSg++; } if (docsMissing(d).length) nDocs++; if (!(a && p)) nFalta++; if (d[V.tipo] === 'Nuevo ingreso') nNuevo++;
      if (!missingOf(r).length) nOk++; if (trim(d[OBS])) nObs++; if (a && p) nAmb++; if (!a && !p) nNin++;
    }
    const kpi = (n, t, st, cls) => h('button', { type: 'button', class: 'kpi' + (cls ? ' ' + cls : '') + (st && ui.status === st ? ' on' : ''), title: st ? 'Filtrar la lista' : 'Quitar el filtro de estado', onclick: () => { ui.status = ui.status === st ? '' : st; render(); } }, h('b', {}, String(n)), h('span', {}, t));
    const more = h('details', { class: 'avance' }, h('summary', {}, 'Más indicadores'),
      h('div', { class: 'stats' }, [[nOk, 'Datos completos'], [total - nOk, 'Con datos faltantes'], [nObs, 'Con observaciones'], [nVer, 'Sin verificar en físico (todos)'], [total - nVer, 'Verificados en físico'], [nAmb, 'En SIGES y Pacamara'], [nNin, 'En ninguno']].map(([n, t]) => h('div', { class: 'stat' }, h('b', {}, String(n)), h('span', {}, t)))));
    return h('div', {},
      h('div', { class: 'kpis' }, kpi(total, 'Estudiantes', ''), kpi(nVerSg, 'Ya en SIGES: verificar documentos', 'vpend_sg', 'ok'), kpi(nDocs, 'Con documentos faltantes', 'dfalta', 'warn'), kpi(nFalta, 'Por cargar en SIGES o Pacamara', 'm_falta', 'warn'), kpi(nNuevo, 'Nuevos ingresos', 'nuevo')),
      more, cargaPanel(), avance(),
      h('div', { class: 'fbar' }, search, cicSel, graSel, secSel, estSel, soloBtn, clr, h('span', { class: 'fcount' }, `${rows.length} de ${total} estudiantes · expedientes revisados ${rows.filter(r => isVerified(r.data)).length} de ${rows.length}`)),
      chipsRow,
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn ghost', title: 'Imprime la lista del filtro actual con casillas para comparar con los expedientes', onclick: () => printSheet(rows) }, '🖨 Hoja de verificación'),
        h('button', { class: 'btn' + (ui.listMode === 'docs' ? '' : ' ghost'), title: 'Casillas de documentos por alumno, directo en la lista', onclick: () => { ui.listMode = ui.listMode === 'docs' ? '' : 'docs'; render(); } }, ui.listMode === 'docs' ? '☰ Volver a la tabla' : '☑ Checklist de documentos'),
        h('button', { class: 'btn', title: 'Dar como cargados en SIGES y Pacamara a los completos que descargaste', onclick: openCargados }, '✔ Marcar cargados'),
        h('button', { class: 'btn ghost', title: 'Copia los datos del filtro actual para el script que rellena SIGES y Pacamara', onclick: () => openScriptData(rows) }, '⚙ Datos para el script'),
        ui.listMode === 'docs' ? h('button', { class: 'btn ghost', title: 'Imprime este checklist con el estado de cada documento', onclick: () => printDocs(rows) }, '🖨 Imprimir checklist') : null,
        h('button', { class: 'btn ghost', title: 'Imprime quiénes deben documentos, por grado y sección, con teléfono del responsable', onclick: () => printMissing(rows) }, '🖨 Documentos faltantes'),
        h('span', { class: 'sp' }),
        h('button', { class: 'btn', title: 'Alumno nuevo: se llena en la misma ficha con todos los obligatorios', onclick: askNewRec }, '+ Nuevo estudiante')),
      blockBar,
      baseBox,
      rows.length ? (ui.listMode === 'docs' ? h('div', { class: 'table-wrap' }, table, moreBtns(rows.length)) : table)
        : h('div', { class: 'table-wrap empty' }, total ? 'Sin resultados en la lista de matrícula.' : 'Aún no hay estudiantes. Pulsa «Nuevo estudiante» o importa un CSV.'));
  }

  function newRec(extra, useFilter) {
    const r = { id: uid(), updated: now(), data: Object.assign(newData(), { [V.tipo]: 'Nuevo ingreso', [V.origen]: 'Nuevo ingreso', [V.docs]: 'Pendiente' }, useFilter ? filterData() : {}, blockData(), extra || {}) };
    records.push(r); touch(r);
    openRec(r.id, true);
  }
  /** «+ Nuevo estudiante»: si la lista está filtrada a un grado o sección, pregunta si se matricula ahí y, si sí, llena esos datos. */
  function askNewRec() {
    const fd = filterData(), g = fd['Ingreso - Grado'], sc = fd['Ingreso - Sección'];
    if (!g && !sc) return newRec();
    const lbl = [g, sc].filter(Boolean).join(' · ');
    const go = use => { closeModal(); newRec(null, use); };
    const body = h('div', {},
      h('p', {}, '¿Quieres matricular a este alumno en ', h('b', {}, lbl), '?'),
      h('p', { class: 'note' }, 'Si dices que sí, se llenan solos el nivel, ciclo, modalidades, grado, año lectivo y sección que corresponden.'),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' },
        h('button', { class: 'btn', type: 'button', onclick: () => go(true) }, `Sí, matricular en ${lbl}`),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => go(false) }, 'No, lo elijo después')));
    openModal('Nuevo estudiante', body);
  }
  function dupRec(id) {
    const src = rec$(id); if (!src) return;
    const drop = /^Est - (Primer nombre|Segundo nombre|Tercer nombre|Nombre en partida nacimiento|NIE|NUI|DUI|Otra identificación|Fecha nacimiento|Sexo|Correo electrónico|Presenta partida|Partida .*|Embarazo|Fecha probable parto)$/;
    const d = Object.assign({}, src.data);
    for (const k of Object.keys(d)) if (drop.test(k)) delete d[k];
    delete d[OBS];
    const r = { id: uid(), updated: now(), data: Object.assign(newData(), d, FIXED) };
    records.push(r); touch(r); openRec(r.id, true);
    toast('Duplicado: se copiaron apellidos, responsable, domicilio y datos del hogar.');
  }
  function delRec(id) {
    const r = rec$(id); if (!r) return;
    if (!confirm(`¿Borrar a ${fullName(r.data)}? Esto también lo quita de la hoja de Google.`)) return;
    records = records.filter(x => x.id !== id);
    queue.up = queue.up.filter(i => i !== id);
    if (!queue.del.includes(id)) queue.del.push(id);
    saveQueue(); saveRecordsNow(); flushSoon(); render();
  }
  function openRec(id, fresh) { ui.view = 'form'; ui.id = id; ui.step = 0; ui.full = false; ui.acc = null; ui.snap = null; ui.snapFor = fresh ? null : id; render(); window.scrollTo(0, 0); acquireLock(id); }

  // ---------- vista: formulario ----------
  function formView(rec) {
    const d = rec.data;
    const group = STEPS[ui.step];
    const stepCols = () => COLS.filter(c => c.group === group);
    const savedEl = h('span', { class: 'saved' }, 'Guardado');
    const nameEl = h('h1', {}, fullName(d));

    const navEl = h('div', { class: 'side' });
    const panel = h('div', { class: 'panel' });
    const main = panel;

    function paintNav() {
      const miss = missingOf(rec);
      const byG = {}; miss.forEach(m => (byG[m.group] = (byG[m.group] || 0) + 1));
      const children = [];
      let lastTop = '';
      STEPS.forEach((g, i) => {
        const top = g.split(' · ')[0];
        if (top !== lastTop) { children.push(h('h3', {}, top)); lastTop = top; }
        const n = byG[g] || 0;
        children.push(h('button', { class: 'step' + (i === ui.step ? ' active' : ''), onclick: () => { ui.step = i; render(); window.scrollTo(0, 0); } },
          h('span', {}, g.split(' · ')[1] || g), h('span', { class: 'n' + (n ? '' : ' done') }, n ? String(n) : '✓')));
      });
      children.push(h('h3', {}, 'Mostrar campos de'));
      children.push(h('div', { class: 'chips' }, [['all', 'Todos'], ['SIGES', 'SIGES'], ['Pacamara', 'Pacamara']].map(([k, t]) =>
        h('button', { class: 'chip' + (ui.sys === k ? ' on' : ''), onclick: () => { ui.sys = k; render(); } }, t))));
      const cb = h('input', { type: 'checkbox' }); cb.checked = ui.onlyMissing;
      cb.addEventListener('change', () => { ui.onlyMissing = cb.checked; render(); });
      children.push(h('label', { class: 'chk' }, cb, 'Solo lo que falta'));
      children.push(h('div', { class: 'note', style: 'margin:8px 4px 0' }, miss.length ? `Faltan ${miss.length} datos obligatorios o por corregir.` : 'Todos los obligatorios están completos.'));
      navEl.replaceChildren(...children);
    }

    const quick = false;   // una sola ficha para todos
    const matchEl = h('div', { class: 'matchbox' });
    function loadFromBase(b) {
      const keep = {};
      Object.keys(d).forEach(k => { if (/^(Ingreso|Matrícula) - /.test(k) && trim(d[k])) keep[k] = d[k]; });
      Object.assign(d, b.data, keep, FIXED, { 'Matrícula - Origen': 'Pacamara', 'Matrícula - Tipo de ingreso': 'Reingreso', 'Matrícula - Estado SIGES': b.data['Matrícula - Estado SIGES'] || '', 'Matrícula - Documentos físicos': keep['Matrícula - Documentos físicos'] || 'Pendiente' });
      baseList = baseList.filter(x => x.id !== b.id); baseSave();
      if (!queue.del.includes(b.id)) queue.del.push(b.id);
      touch(rec); render(); toast('Datos cargados desde la base de Pacamara. Revisa y completa lo que falte.');
    }
    function suggest(c) {
      if (!(c.key === 'Est - NIE' || /^Est - (Primer|Segundo) (nombre|apellido)$/.test(c.key))) return;
      if (d['Matrícula - Origen'] && d['Matrícula - Origen'] !== 'Nuevo ingreso') { matchEl.replaceChildren(); return; }
      let found = [];
      const nie = trim(d['Est - NIE']).replace(/\D/g, '');
      if (nie.length >= 5) found = baseList.filter(b => b._n === nie);
      if (!found.length && trim(d['Est - Primer apellido']) && trim(d['Est - Primer nombre'])) {
        const toks = norm([d['Est - Primer nombre'], d['Est - Segundo nombre'], d['Est - Primer apellido'], d['Est - Segundo apellido']].map(trim).filter(Boolean).join(' ')).split(' ').filter(Boolean);
        found = baseList.filter(b => toks.every(t => b._k.includes(t))).slice(0, 4);
      }
      matchEl.replaceChildren(...found.map(b => h('div', { class: 'match' },
        h('div', {}, h('b', {}, '¿Es este alumno? '), listName(b.data), h('span', { class: 'note' }, ' · ' + [b._n && 'NIE ' + b._n, b.data['Est - Fecha nacimiento']].filter(Boolean).join(' · ')), h('div', { class: 'note' }, 'Ya está en la base de Pacamara. Puedes cargar todos sus datos.')),
        h('button', { class: 'btn small', onclick: () => loadFromBase(b) }, 'Cargar sus datos'))));
    }
    const markNoNie = () => { const el = $('#view').querySelector('[data-key="Est - NIE"]'); if (el) el.classList.toggle('nonie', d[SINNIE] === 'Sí'); };
    setTimeout(markNoNie, 0);
    const sinNieBox = (cb) => {
      const i = h('input', { type: 'checkbox' }); i.checked = d[SINNIE] === 'Sí';
      i.addEventListener('change', () => { if (i.checked) d[SINNIE] = 'Sí'; else delete d[SINNIE]; touch(rec); savedEl.textContent = 'Guardado'; markNoNie(); if (cb) cb(); else paintNav(); });
      return h('label', { class: 'sinnie', title: 'Para nuevo ingreso sin NIE todavía: deja de pedirse la identificación y el alumno puede quedar completado.' }, i, ' Nuevo ingreso: aún no tiene NIE');
    };
    if (!trim(d[MAIL]) && mailOf(d['Est - NIE'])) d[MAIL] = mailOf(d['Est - NIE']);   // solo en pantalla; se guarda cuando se edita
    fillCascade(d);   // solo en pantalla; se guarda cuando se edita
    if (ui.snapFor === rec.id) { ui.snap = { id: rec.id, d: Object.assign({}, d) }; ui.snapFor = null; }
    let prevNie = trim(d['Est - NIE']);
    const after = (c) => {
      suggest(c);
      if (c.key === 'Est - NIE') {
        const nm = mailOf(d['Est - NIE']);
        if (nm && (!trim(d[MAIL]) || d[MAIL] === mailOf(prevNie))) {
          d[MAIL] = nm; const mi = $('#view').querySelector(`[data-key="${CSS.escape(MAIL)}"] input`); if (mi) mi.value = nm;
        }
        prevNie = trim(d['Est - NIE']);
      }
      // nombre en partida automático
      const m = c.key.match(/^(Est|Resp) - (Primer|Segundo|Tercer) (nombre|apellido)$/);
      if (m) {
        const pk = m[1] + ' - Nombre en partida nacimiento';
        const target = main.querySelector(`[data-key="${CSS.escape(pk)}"] input`);
        const was = d[pk] || '';
        if (!was || was === ui.autoPrev[m[1]]) {
          d[pk] = autoName(m[1], d); if (target) target.value = d[pk];
        }
        ui.autoPrev[m[1]] = autoName(m[1], d);
      }
      if (c.key === 'Resp - DUI') checkDuiReuse();
      // visibilidad condicional
      stepCols().forEach(cc => { const el = main.querySelector(`[data-key="${CSS.escape(cc.key)}"]`); if (el) el.hidden = !visible(cc, d); });
      nameEl.textContent = fullName(d);
      touch(rec); syncOpc(main, d); savedEl.textContent = 'Guardado'; paintNav();
    };

    function paintMain() {
      const cols = stepCols().filter(c => sysVisible(c));
      const miss = new Set(missingOf(rec).map(m => m.key));
      const fields = cols.filter(c => !ui.onlyMissing || miss.has(c.key)).map(c => {
        const f = field(c, d, after);
        f.hidden = !visible(c, d);
        if (miss.has(c.key) && c.req && !trim(d[c.key])) f.classList.add('missing');
        return f;
      });
      const tools = [];
      if (group === 'Responsable · Identificación') tools.push(h('button', { class: 'btn ghost', onclick: pickResp }, 'Usar un responsable ya registrado'));
      if (group === 'Responsable · Contacto y dirección') tools.push(h('button', { class: 'btn ghost', onclick: () => copyAddress('Est', 'Resp') }, 'Copiar dirección del estudiante'), h('button', { class: 'btn ghost', onclick: () => pickAddress('Resp') }, 'Copiar de otro alumno'));
      if (group === 'Estudiante · Dirección') tools.push(h('button', { class: 'btn ghost', onclick: () => copyAddress('Resp', 'Est') }, 'Copiar dirección del responsable'), h('button', { class: 'btn ghost', onclick: () => pickAddress('Est') }, 'Copiar de otro alumno (hermano o vecino)'));
      if (group === 'Estudiante · Identificación') tools.push(h('span', { class: 'note' }, 'SIGES exige al menos una identificación del estudiante.'), sinNieBox());
      const lead = { 'Datos de ingreso': 'Estos campos se pueden fijar para todos en Configuración.' }[group] || '';
      panel.replaceChildren(...[
        h('h2', {}, group),
        lead ? h('p', { class: 'lead' }, lead) : null,
        tools.length ? h('div', { class: 'tools' }, tools) : null,
        fields.length ? h('div', { class: 'grid' }, fields) : h('p', { class: 'note' }, ui.onlyMissing ? 'Aquí no falta nada.' : 'No hay campos de este sistema en esta sección.'),
        h('div', { class: 'nav-bottom' },
          h('button', { class: 'btn ghost', disabled: ui.step === 0, onclick: () => { ui.step--; render(); window.scrollTo(0, 0); } }, '← Anterior'),
          ui.step < STEPS.length - 1
            ? h('button', { class: 'btn', onclick: () => { ui.step++; render(); window.scrollTo(0, 0); } }, 'Siguiente →')
            : h('button', { class: 'btn', onclick: backToList }, 'Terminar')),
      ].filter(Boolean));
    }

    let rapidEl = null;
    function checkDuiReuse() {
      const dui = trim(d['Resp - DUI']);
      panel.querySelectorAll('.banner').forEach(b => b.remove()); if (rapidEl) rapidEl.querySelectorAll('.banner').forEach(b => b.remove());
      if (!/^\d{9}$/.test(dui)) return;
      const other = records.find(r => r.id !== rec.id && trim(r.data['Resp - DUI']) === dui && trim(r.data['Resp - Primer nombre']));
      if (!other || trim(d['Resp - Primer nombre'])) return;
      const box = (rapidEl || main).querySelector('[data-key="Resp - DUI"]');
      if (box) box.append(h('div', { class: 'banner' }, `Este DUI ya está registrado: ${fullName(other.data, 'Resp')}.`,
        h('button', { class: 'btn small', onclick: () => { applyResp(other); } }, 'Copiar sus datos')));
    }
    function applyResp(src) {
      for (const k of Object.keys(src.data)) if (k.startsWith('Resp - ')) d[k] = src.data[k];
      touch(rec); closeModal(); render(); toast('Datos del responsable copiados.');
    }
    function pickResp() {
      const seen = new Map();
      records.forEach(r => { if (r.id !== rec.id && trim(r.data['Resp - Primer nombre'])) { const k = trim(r.data['Resp - DUI']) || fullName(r.data, 'Resp'); if (!seen.has(k)) seen.set(k, r); } });
      const list = h('div', { class: 'list-pick' });
      const filt = h('input', { type: 'search', placeholder: 'Buscar responsable…' });
      const paint = () => {
        const q = norm(filt.value);
        const items = [...seen.values()].filter(r => !q || norm(fullName(r.data, 'Resp') + ' ' + (r.data['Resp - DUI'] || '')).includes(q));
        list.replaceChildren(...(items.length ? items.map(r => h('button', { onclick: () => applyResp(r) }, fullName(r.data, 'Resp'), ' ', h('small', {}, r.data['Resp - DUI'] || 'sin DUI'))) : [h('div', { class: 'empty' }, 'Sin responsables registrados todavía.')]));
      };
      filt.addEventListener('input', paint); paint();
      openModal('Elegir responsable', h('div', {}, filt, list));
    }
    const ADDR = [['Zona', 'Zona'], ['Departamento residencia', 'Departamento'], ['Municipio residencia', 'Municipio'], ['Distrito', 'Distrito'], ['Cantón', 'Cantón'], ['Caserío', 'Caserío'], ['Tipo calle', 'Tipo calle'], ['Dirección', 'Dirección']];
    const addrKey = (pre, i) => pre === 'Est' ? 'Est - ' + ADDR[i][0] : 'Resp - ' + ADDR[i][1];
    /** Copia la dirección de `srcData` (prefijo `from`) a esta ficha (prefijo `to`). Solo pasa lo que tenga dato. */
    function putAddress(srcData, from, to) {
      let n = 0; ADDR.forEach((_, i) => { const v = srcData[addrKey(from, i)]; if (trim(v)) { d[addrKey(to, i)] = v; n++; } });
      return n;
    }
    function copyAddress(from, to) {
      if (!ADDR.some((_, i) => trim(d[addrKey(from, i)]))) return toast(`${from === 'Est' ? 'El estudiante' : 'El responsable'} no tiene dirección escrita todavía.`);
      if (ADDR.some((_, i) => trim(d[addrKey(to, i)]) && trim(d[addrKey(to, i)]) !== trim(d[addrKey(from, i)])) && !confirm(`${to === 'Est' ? 'El estudiante' : 'El responsable'} ya tiene dirección. ¿Reemplazarla con la ${from === 'Est' ? 'del estudiante' : 'del responsable'}?`)) return;
      putAddress(d, from, to); touch(rec); render(); toast('Dirección copiada.');
    }
    /** Copia la dirección de otro alumno (hermano, vecino) para no volver a escribirla. */
    function pickAddress(to) {
      const respKey = trim(d['Resp - DUI']) || (trim(d['Resp - Primer nombre']) ? fullName(d, 'Resp') : '');
      const ap = norm(trim(d['Est - Primer apellido']));
      const txt = r => [r.data['Est - Cantón'], r.data['Est - Caserío'], r.data['Est - Dirección']].map(trim).filter(Boolean).join(', ');
      const cand = records.filter(r => r.id !== rec.id && (trim(r.data['Est - Dirección']) || trim(r.data['Est - Cantón']) || trim(r.data['Est - Caserío'])))
        .map(r => ({ r, sib: (respKey && (trim(r.data['Resp - DUI']) === respKey || fullName(r.data, 'Resp') === respKey)) ? 2 : (ap && norm(trim(r.data['Est - Primer apellido'])) === ap ? 1 : 0), t: txt(r) }));
      const both = h('input', { type: 'checkbox' }); both.checked = to === 'Est' && !!trim(d['Resp - Primer nombre']);
      const list = h('div', { class: 'list-pick' });
      const filt = h('input', { type: 'search', placeholder: 'Buscar por nombre o por lugar (cantón, caserío, calle)…' });
      const paint = () => {
        const q = norm(filt.value);
        const items = cand.filter(c => !q || norm(listName(c.r.data) + ' ' + c.t).includes(q)).sort((x, y) => y.sib - x.sib || byName(x.r, y.r)).slice(0, 40);
        list.replaceChildren(...(items.length ? items.map(c => h('button', { onclick: () => {
          putAddress(c.r.data, 'Est', to); if (to === 'Est' && both.checked) putAddress(c.r.data, 'Est', 'Resp');
          touch(rec); closeModal(); render(); toast(`Dirección copiada de ${listName(c.r.data)}.`);
        } }, listName(c.r.data), c.sib ? h('span', { class: 'tag ok' }, c.sib === 2 ? 'mismo responsable' : 'mismo apellido') : null, ' ', h('small', {}, c.t))) : [h('div', { class: 'empty' }, 'No hay alumnos con dirección escrita que coincidan.')]));
      };
      filt.addEventListener('input', paint); paint();
      openModal('Copiar la dirección de otro alumno', h('div', {}, filt,
        to === 'Est' ? h('label', { class: 'note', style: 'display:flex;gap:8px;align-items:center;margin:8px 0' }, both, 'Copiarla también al responsable') : null, list));
    }
    function backToList() { releaseLock(); ui.view = 'list'; ui.id = null; ui.snap = null; render(); }
    ui.ctrlEnter = () => {
      if (!$('#modal').hidden) return;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      setTimeout(() => {
        touch(rec); savedEl.textContent = 'Guardado';
        const miss = missingOf(rec);
        if (!miss.length) { finishToList('✔ Matrícula completada: ' + (listName(d) || 'alumno') + '. Guardado.'); return; }
        toast(`Faltan ${miss.length} obligatorios. Primero: ${miss[0].label.replace(/^(Est|Resp|Ingreso) - /, '')}`, 5000);
        const el = $('#view').querySelector('.missing:not([hidden]) input, .missing:not([hidden]) select, .missing:not([hidden]) textarea');
        if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
      }, 60);
    };
    function finishToList(msg) { backToList(); window.scrollTo({ top: 0 }); toast(msg, 4500); }

    function obsBox() {
      const c = BYKEY[OBS];
      const f = field(c, d, after);
      const ta = f.querySelector('textarea'); ta.rows = 3; ta.placeholder = 'Documentos que faltan, acuerdos con la familia, avisos…'; ui.obsTa = ta;
      const docs = h('div', { class: 'docs' });
      const paintDocs = () => {
        docs.replaceChildren(...DOCS.map(([k, t]) => h('div', { class: 'docrow' }, h('span', {}, t),
          h('span', { class: 'seg' }, ['Recibido', 'Falta', 'No aplica'].map(v => h('button', { type: 'button', class: 'segb ' + (d[k] === v ? 'on ' + (v === 'Falta' ? 'bad' : v === 'Recibido' ? 'ok' : 'na') : ''), onclick: () => {
            d[k] = d[k] === v ? '' : v; syncObsDocs(d); touch(rec); savedEl.textContent = 'Guardado'; paintDocs(); if (ui.valPaint) ui.valPaint();
          } }, v))))),
          h('div', { class: 'docbtns' },
            h('button', { class: 'btn ghost small', type: 'button', onclick: () => { DOCS.forEach(([k]) => { d[k] = 'Recibido'; }); syncObsDocs(d); touch(rec); savedEl.textContent = 'Guardado'; paintDocs(); if (ui.valPaint) ui.valPaint(); } }, 'Todos recibidos'),
            h('span', { class: 'hint' }, docsMissing(d).length ? 'Faltan: ' + docsMissing(d).join(', ') : docsPending(d) ? `${docsPending(d)} sin revisar` : 'Documentos al día')));
      };
      ui.docsPaint = paintDocs; paintDocs();
      return h('div', { class: 'obs' }, h('h3', {}, 'Documentos y observaciones de esta matrícula'), docs, f);
    }

    function valBox() {
      const nuevo = d[V.tipo] === 'Nuevo ingreso';
      const box = h('div', { class: 'obs val' });
      const det = h('details', { class: 'valmore' }, h('summary', {}, 'Más detalles (tipo de ingreso, origen, estado SIGES…)'), h('div', { class: 'valgrid' }));
      const fillDet = () => det.querySelector('.valgrid').replaceChildren(...[V.tipo, V.origen, V.siges, V.docs, V.fecha, V.por].map(k => field(BYKEY[k], d, () => { touch(rec); savedEl.textContent = 'Guardado'; paint(); })));
      const save = () => { touch(rec); savedEl.textContent = 'Guardado'; paint(); };
      const cambioBtn = () => cambioTrasCarga(rec) ? h('button', { class: 'btn cambio-on', type: 'button', title: 'Este alumno cambió después de cargarlo en SIGES/Pacamara. Pulsa cuando ya actualizaste esos cambios allá.', onclick: () => { if (ackCambios(rec)) { savedEl.textContent = 'Guardado'; paint(); } } }, '✎ Cambió después de cargar · ya lo actualicé') : null;
      const otraBtn = () => { const on = trim(d[OTRA]); return h('button', { class: 'btn' + (on ? ' otra-on' : ' ghost'), type: 'button', title: on ? 'Marcado: ' + on + '. Toca para quitar la marca.' : 'Marcar que tiene matrícula abierta en otra escuela', onclick: () => { if (toggleOtra(rec)) { savedEl.textContent = 'Guardado'; paint(); } } }, on ? '🏫 Otra escuela ✔' : '🏫 Otra escuela'); };
      const cargaBtn = (mark, name) => { const on = trim(d[mark]); return h('button', { class: 'btn' + (on ? '' : ' ghost'), type: 'button', title: on || '', onclick: () => { const who = operator(); if (!who) return; d[mark] = on ? '' : `${today()} · ${who}`; sellar(d); if (d[HUELLA]) hmem.set(rec.id, d[HUELLA]); save(); if (!on && bothLoaded(d)) finishToList('✔ Matrícula completada: ' + (listName(d) || 'alumno') + (trim(d[OTRA]) ? '. Cargado en Pacamara (en SIGES no aplica: otra escuela).' : '. Cargado en SIGES y Pacamara.')); } }, on ? `✔ Cargado en ${name}` : `Marcar cargado en ${name}`); };
      function paint() {
        const body = [];
        if (nuevo) {
          const dm = docsMissing(d), dp = docsPending(d);
          body.push(h('h3', {}, 'Nuevo ingreso · seguimiento'),
            h('div', { class: 'valrow' }, h('span', {}, 'Documentos'), dm.length ? h('span', { class: 'pill2 bad' }, 'Faltan: ' + dm.join(', ')) : dp ? h('span', { class: 'pill2 warn' }, dp + ' sin revisar') : h('span', { class: 'pill2 ok' }, 'Completos')),
            h('div', { class: 'valbtns' }, trim(d[OTRA]) ? h('button', { class: 'btn ghost', type: 'button', disabled: true, title: 'Tiene matrícula abierta en otra escuela: en SIGES no se puede matricular' }, 'SIGES: no aplica (otra escuela)') : cargaBtn(CARG.siges, 'SIGES'), cargaBtn(CARG.pac, 'Pacamara'), otraBtn(), cambioBtn(),
              h('button', { class: 'btn ghost', type: 'button', onclick: () => openLoader(rec) }, '📋 Ver datos para cargar')),
            h('div', { class: 'hint' }, 'Sus datos se cargan directo en SIGES y Pacamara; aquí solo llevas el control de documentos y de la carga.'));
        } else {
          const ok = d[V.docs] === DOCS_OK, falta = d[V.docs] === DOCS_FALTA;
          const mark = (estado) => h('button', { class: 'btn' + (estado === DOCS_OK ? '' : ' ghost'), type: 'button', onclick: () => {
            if (estado === DOCS_OK) { DOCS.forEach(([k]) => { if (!d[k]) d[k] = 'Recibido'; }); syncObsDocs(d); }
            if (setVerified(rec, estado)) { if (estado === DOCS_OK) finishToList('✔ Matrícula completada: ' + (listName(d) || 'alumno') + '. Guardado.'); else { paint(); if (ui.docsPaint) ui.docsPaint(); toast('Marcado: ' + estado); } } } }, estado === DOCS_OK ? '✔ Expediente completo y coincide' : '✔ Verificado, faltan documentos');
          body.push(h('h3', {}, 'Verificación contra expediente'),
            h('div', { class: 'valrow' }, h('span', {}, 'Estado'),
              ok || falta ? h('span', { class: 'pill2 ' + (ok ? 'ok' : 'warn') }, `${ok ? 'Verificado completo' : 'Verificado con faltantes'} · ${d[V.fecha] || ''} · ${d[V.por] || ''}`) : h('span', { class: 'pill2 warn' }, 'Pendiente de verificar')),
            h('div', { class: 'valbtns' }, mark(DOCS_OK), mark(DOCS_FALTA), otraBtn(), cambioBtn(),
              ok || falta ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { d[V.docs] = 'Pendiente'; d[V.fecha] = ''; d[V.por] = ''; save(); } }, 'Quitar verificación') : null),
            h('div', { class: 'hint' }, 'Compara lo digital con el expediente. Lo que falte, márcalo arriba en Documentos. Al verificar se guarda tu nombre y la fecha.'));
        }
        const dupN = trim(d['Est - NIE']) && records.some(x => x.id !== rec.id && trim(x.data['Est - NIE']) === trim(d['Est - NIE']));
        box.replaceChildren(...[...body, dupN ? h('div', { class: 'warn' }, '⚠ Hay otro registro con este mismo NIE. Revisa que no esté duplicado.') : null, det].filter(Boolean));
        fillDet();
      }
      ui.valPaint = paint; paint();
      return box;
    }

    /** Llenado rápido: una sola página con lo obligatorio de SIGES y Pacamara. */
    function rapidPanel() {
      if (!ui.acc || ui.acc.id !== rec.id) ui.acc = { id: rec.id, open: {}, more: {}, shown: new Set() };
      const A = ui.acc;
      const SECS = [
        { k: 'est', title: 'Estudiante', groups: ['Estudiante · Identificación', 'Estudiante · Datos personales'] },
        { k: 'resp', title: 'Responsable', groups: ['Responsable · Identificación', 'Responsable · Datos personales', 'Responsable · Otros datos'] },
        { k: 'dir', title: 'Contacto y dirección', groups: ['Estudiante · Dirección', 'Responsable · Contacto y dirección'] },
        { k: 'hog', title: 'Datos del hogar', groups: ['Estudiante · Otros datos'] },
        { k: 'ing', title: 'Grado y sección', groups: ['Datos de ingreso'] }];
      const els = new Map(), home = new Map(); // home: clave -> { main, extra }
      const toolsOf = {
        est: () => [sinNieBox(() => paintState())],
        resp: () => [h('button', { class: 'btn ghost small', type: 'button', onclick: pickResp }, 'Usar un responsable ya registrado')],
        dir: () => [h('button', { class: 'btn ghost small', type: 'button', onclick: () => copyAddress('Resp', 'Est') }, 'Copiar dirección del responsable al estudiante'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => copyAddress('Est', 'Resp') }, 'Copiar dirección del estudiante al responsable'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => pickAddress('Est') }, 'Copiar de otro alumno')]
      };
      const idEst = () => { for (const [k, t] of [['Est - NIE', 'NIE'], ['Est - NUI', 'NUI'], ['Est - DUI', 'DUI'], ['Est - Otra identificación', 'Id']]) if (trim(d[k])) return `${t} ${trim(d[k])}`; return d[SINNIE] === 'Sí' ? 'sin NIE aún' : 'sin identificación'; };
      const whoEst = () => `${fullName(d) || '(sin nombre)'} · ${idEst()}`;
      const whoResp = () => `${fullName(d, 'Resp') || '(sin responsable)'} · ${trim(d['Resp - DUI']) ? 'DUI ' + trim(d['Resp - DUI']) : RESP_OTROID.some(k => trim(d[k])) ? 'sin DUI (otra identificación)' : 'sin DUI'}`;
      const WHO = { est: () => 'Alumno: ' + whoEst(), hog: () => 'Alumno: ' + whoEst(), ing: () => 'Alumno: ' + whoEst(), resp: () => 'Responsable: ' + whoResp(), dir: () => `Alumno: ${fullName(d) || '(sin nombre)'}  ·  Responsable: ${fullName(d, 'Resp') || '(sin responsable)'}` };
      const status = h('span', {});
      const missSet = () => new Set(missingOf(rec).map(m => m.key));
      const secEls = [];
      const miss0 = missSet(), hasId0 = EST_IDS.some(k => trim(d[k])) || d[SINNIE] === 'Sí', chg0 = new Set(chgParse(rec).map(x => x.k));
      for (const S of SECS) {
        const cols = COLS.filter(c => S.groups.includes(c.group) && c.system !== 'Interno' && sysVisible(c));
        const prim = cols.some(c => miss0.has(c.key) || chg0.has(c.key) || A.shown.has(c.key));   // si no hay faltantes ni editados, se muestran los obligatorios ya llenos
        const main = h('div', { class: 'grid' }), extra = h('div', { class: 'grid' });
        const moreBtn = h('button', { class: 'linkbtn', type: 'button' });
        const det = h('details', { class: 'acc' });
        const pill = h('span', { class: 'pill2' }), ico = h('span', { class: 'acc-i' }), who = h('span', { class: 'acc-who' });
        for (const c of cols) {
          const f = field(c, d, afterRapid); f.hidden = !visible(c, d); els.set(c.key, f);
          const isShown = miss0.has(c.key) || chg0.has(c.key) || A.shown.has(c.key) || (!prim && (!!c.req || c.key === 'Ingreso - Grado' || c.key === 'Ingreso - Sección')) || (S.k === 'est' && EST_IDS.includes(c.key) && !hasId0);
          if (isShown) A.shown.add(c.key);
          (isShown ? main : extra).append(f); home.set(c.key, { main, extra, S: S.k });
        }
        const paintMore = () => { const n = extra.querySelectorAll('.field:not([hidden])').length; moreBtn.textContent = (A.more[S.k] ? 'Ocultar' : 'Ver') + ` los demás campos (${n})`; moreBtn.hidden = !n; extra.hidden = !A.more[S.k]; };
        moreBtn.onclick = () => { A.more[S.k] = !A.more[S.k]; paintMore(); };
        const keys = cols.map(c => c.key);
        const paintSec = (ed) => {
          const m = missSet(), n = keys.filter(k => m.has(k)).length;
          pill.className = 'pill2 ' + (n ? 'bad' : 'ok'); pill.textContent = (n ? `Falta${n > 1 ? 'n' : ''} ${n}` : 'Completo') + (ed ? ` · ${ed} editado${ed > 1 ? 's' : ''}` : ''); ico.textContent = n ? '⚠' : '✔'; ico.className = 'acc-i ' + (n ? 'bad' : 'ok');
          who.textContent = WHO[S.k] ? WHO[S.k]() : ''; paintMore();
        };
        det.open = A.open[S.k] != null ? A.open[S.k] : keys.some(k => miss0.has(k));
        A.open[S.k] = det.open; det.addEventListener('toggle', () => { A.open[S.k] = det.open; });
        det.append(h('summary', {}, ico, h('b', {}, S.title), who, pill),
          ...[toolsOf[S.k] ? h('div', { class: 'rapid-tools acc-tools' }, toolsOf[S.k]()) : null, main, h('div', { class: 'acc-more' }, moreBtn), extra].filter(Boolean));
        secEls.push({ det, keys, paintSec, S, main, extra });
      }
      function paintState() {
        const m = missSet(), n = m.size;
        status.className = 'pill2 ' + (n ? 'bad' : 'ok'); status.textContent = n ? `Faltan ${n} obligatorios` : 'Obligatorios completos';
        const log = chgParse(rec), lg = new Map(log.map(x => [x.k, x]));
        els.forEach((el, k) => {
          el.hidden = !visible(BYKEY[k], d);
          const e = lg.get(k);
          el.classList.toggle('missing', m.has(k) && !!BYKEY[k].req && !trim(d[k]));
          el.classList.toggle('edited', !!e);
          let note = el.querySelector(':scope > .chg'); if (note) note.remove();
          if (e) el.append(h('div', { class: 'chg' }, '✔ editado · antes: ', h('s', {}, e.a || 'vacío'), ` · ${chgTime(e.t)} · ${String(e.by || '').split(' ')[0]}`));
          if ((m.has(k) || e) && !A.shown.has(k)) { A.shown.add(k); const hm = home.get(k); if (hm) hm.main.append(el); }
        });
        secEls.forEach(x => { const n = x.keys.filter(k => lg.has(k)).length; x.paintSec(n); });
        paintSummary(log);
        if (barN) barN.textContent = n ? `Faltan ${n} obligatorios` : 'Todo completo';
      }
      function nextPending() {
        const list = [...wrap.querySelectorAll('.field.missing:not([hidden])')];
        if (!list.length) return toast('No falta ningún obligatorio.');
        const cur = document.activeElement && document.activeElement.closest ? document.activeElement.closest('.field') : null;
        const idx = cur ? list.indexOf(cur) : -1;
        const el = list[(idx + 1) % list.length];
        const det = el.closest('details'); if (det && !det.open) det.open = true;
        const inp = el.querySelector('input, select, textarea'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (inp) inp.focus({ preventScroll: true });
      }
      function afterRapid(c) { after(c); paintState(); }
      let barN = null;
      const sumBox = h('div', { class: 'sumbox' });
      function paintSummary(log) {
        sumBox.hidden = !log.length;
        if (!log.length) return;
        const lab = k => (k.startsWith('Resp') ? 'Responsable' : 'Estudiante') + ' · ' + (BYKEY[k] ? BYKEY[k].label : k);
        sumBox.replaceChildren(
          h('div', { class: 'sum-h' }, h('b', {}, `Lo que editaste en esta ficha (${log.length})`), h('span', { class: 'sp' }),
            h('button', { class: 'linkbtn', type: 'button', title: 'Quita las marcas de «editado» (los datos no se tocan)', onclick: () => { delete d[CHG]; ui.snap = ui.snap && { id: rec.id, d: Object.assign({}, d) }; touch(rec); paintState(); } }, 'Limpiar marcas')),
          ...log.slice().reverse().map(e => h('div', { class: 'sum-r' },
            h('span', { class: 'k' }, lab(e.k)), h('span', { class: 'a' }, e.a || 'vacío', ' →'), h('b', { class: 'v' }, e.v || 'vacío'),
            h('span', { class: 'when' }, `${chgTime(e.t)} · ${String(e.by || '').split(' ')[0]}`),
            h('button', { class: 'linkbtn', type: 'button', onclick: () => { d[e.k] = e.a; touch(rec); render(); toast('Cambio deshecho: ' + lab(e.k)); } }, 'Deshacer'))));
      }
      const wrap = h('div', {},
        h('div', { class: 'rapid-bar' }, h('b', {}, 'Llenado rápido'), status, h('span', { class: 'sp' }),
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => { ui.full = true; render(); } }, 'Ficha completa por pasos')),
        sumBox,
        ...secEls.map(x => x.det),
        obsBox(),
        h('div', { class: 'acc-bar' },
          h('button', { class: 'btn ghost', type: 'button', onclick: nextPending }, 'Siguiente pendiente'),
          barN = h('span', { class: 'note' }), h('span', { class: 'sp' }),
          h('button', { class: 'btn', type: 'button', title: 'Atajo: Ctrl + Enter', onclick: () => ui.ctrlEnter && ui.ctrlEnter() }, 'Completar ', h('kbd', {}, 'Ctrl+Enter'))));
      rapidEl = wrap; paintState();
      return wrap;
    }
    function quickPanel() {
      const keys = ['Est - Primer nombre', 'Est - Segundo nombre', 'Est - Primer apellido', 'Est - Segundo apellido', 'Est - NIE', 'Est - Fecha nacimiento', 'Est - Sexo', 'Est - Correo electrónico',
        'Resp - Primer nombre', 'Resp - Primer apellido', 'Resp - Teléfono 1', 'Resp - Correo electrónico',
        'Ingreso - Nivel', 'Ingreso - Ciclo', 'Ingreso - Modalidad educativa', 'Ingreso - Modalidad atención', 'Ingreso - Grado', 'Ingreso - Año lectivo', 'Ingreso - Sección'];
      const wrap = h('div', {});
      const mk = (title, from, to) => h('div', { class: 'panel qk' }, h('h3', {}, title), h('div', { class: 'grid' }, keys.slice(from, to).map(k => { const f = field(BYKEY[k], d, after); f.hidden = false; return f; })));
      wrap.append(
        mk('Nuevo ingreso · datos del alumno', 0, 8),
        mk('Responsable (solo para ubicarlo)', 8, 12),
        mk('Grado y sección a los que ingresa', 12, 19),
        h('div', { class: 'note', style: 'margin:6px 2px 10px' }, 'Aquí solo registras que es nuevo ingreso. El resto de sus datos los cargarás directo en SIGES y Pacamara. ',
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => { ui.full = true; render(); } }, 'Abrir ficha completa (opcional)')),
        obsBox());
      return wrap;
    }

    paintNav(); paintMain();
    ui.autoPrev = { Est: autoName('Est', d), Resp: autoName('Resp', d) };
    return h('div', {},
      h('div', { class: 'form-head' },
        h('div', {}, nameEl, h('div', { class: 'who' }, [secOf(d), d['Est - NIE'] && 'NIE ' + d['Est - NIE']].filter(Boolean).join(' · ') || 'Nuevo registro')),
        h('div', { class: 'tools' }, savedEl,
          h('button', { class: 'btn ghost', title: 'Datos en el orden de SIGES y Pacamara, con botón copiar', onclick: () => openLoader(rec) }, '📋 Cargar en SIGES / Pacamara'),
          wide() && ui.rail === false ? h('button', { class: 'btn ghost', title: 'Mostrar la lista de alumnos a un lado', onclick: () => { ui.rail = true; render(); } }, '☰ Mostrar lista') : null,
          !quick && ui.full ? h('button', { class: 'btn ghost', title: 'Una sola página con lo obligatorio', onclick: () => { ui.full = false; render(); } }, '⚡ Llenado rápido') : null,
          h('button', { class: 'btn ghost', onclick: backToList }, '← Lista'),
          h('button', { class: 'btn', onclick: () => { backToList(); askNewRec(); } }, 'Guardar y nuevo'))),
      h('div', { id: 'lockBar', class: 'warn', hidden: true }),
      matchEl,
      quick ? quickPanel() : !ui.full ? rapidPanel() : h('div', {}, obsBox(), h('div', { class: 'layout' }, navEl, panel)),
      valBox());
  }

  // ---------- CSV ----------
  const csvCell = v => { v = v == null ? '' : String(v); return /[",\n\r;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  function exportSource() {
    const F = ui.f, filtered = F.ciclo.size || F.grado.size || F.sec.size || ui.status || ui.search || ui.mod;
    const src = filtered && ui.visible && ui.view === 'list' ? ui.visible : records;
    return ui.solo ? src.filter(r => !missingOf(r).length) : src;
  }
  function exportCsv(list, nota) {
    const src = list || exportSource();
    if (!src.length) return toast('No hay registros para exportar.');
    const head = ['Nº', ...COLS.map(c => c.key)];
    const lines = [head.map(csvCell).join(',')];
    src.forEach((r, i) => lines.push([i + 1, ...COLS.map(c => r.data[c.key] || '')].map(csvCell).join(',')));
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `matricula_${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(a); a.click(); a.remove();
    store('matricula.lastexp.v1', { at: new Date().toISOString(), ids: src.map(r => r.id), ok: src.filter(r => !missingOf(r).length).map(r => r.id) });   // ok = los que iban completos al descargar
    toast(`Exportados ${src.length} registros${nota || (src === records ? '' : ' (solo el filtro actual)')}.`);
  }

  // ---------- revisión antes de exportar ----------
  const enTrabajo = d => !['Base Pacamara', 'Config', ''].includes(trim(d[V.origen]));   // la base de Pacamara sin tocar no se revisa
  const RV = { sev: new Set(['error', 'aviso']), tipo: '', sg: false, shown: 40, q: '' };
  const SEV_ICON = { error: '⛔', aviso: '⚠️', pend: '📄' };
  function reviewBase() {
    const nieCount = new Map(), nameCount = new Map();
    records.forEach(r => {
      if (!enTrabajo(r.data)) return;
      const n = trim(r.data['Est - NIE']); if (n) nieCount.set(n, (nieCount.get(n) || 0) + 1);
      const k = REVIEW.nameKey(r.data); if (k) nameCount.set(k, (nameCount.get(k) || 0) + 1);
    });
    return { nieCount, nameCount, mailOf };
  }
  const reviewOf = (rec, base) => REVIEW.check(rec.data, Object.assign({ missing: missingOf(rec), docs: { verified: isVerified(rec.data), missing: docsMissing(rec.data) } }, base));
  function openReview() {
    const src = exportSource();
    if (!src.length) return toast('No hay registros para exportar.');
    let base = reviewBase(), all = [];
    const norm = s => trim(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const compute = () => { base = reviewBase(); all = src.filter(r => enTrabajo(r.data)).map(r => ({ rec: r, sg: inSiges(r.data), issues: reviewOf(r, base) })); };
    const shownIssues = x => x.issues.filter(i => RV.sev.has(i.sev) && (!RV.tipo || i.t === RV.tipo));
    // Primero lo puntual (correos mal escritos, duplicados…), luego los que casi están completos, al final los que les falta mucho.
    const rank = x => { const v = shownIssues(x), o = v.find(i => i.t === 'obl'); return (v.some(i => i.sev === 'error' && i.t !== 'obl') ? 0 : v.some(i => i.sev === 'error') ? 1000 : 5000) + (o ? o.keys.length : 0); };
    const rowsNow = () => all.filter(x => (RV.sg || !x.sg) && shownIssues(x).length && (!RV.q || norm(listName(x.rec.data) + ' ' + (x.rec.data['Est - NIE'] || '')).includes(norm(RV.q))))
      .sort((a, b) => rank(a) - rank(b) || listName(a.rec.data).localeCompare(listName(b.rec.data), 'es'));
    const pend = new Set(), timers = new Map();
    const flushRec = rec => { if (pend.has(rec.id)) { pend.delete(rec.id); clearTimeout(timers.get(rec.id)); touch(rec); } };
    const head = h('div', {}), chipsEl = h('div', { class: 'chips' }), listEl = h('div', { class: 'rv-list' }), foot = h('div', { class: 'form-actions' });

    function issueEl(x, i, used) {
      const d = x.rec.data;
      const msg = h('div', { class: 'rv-msg' }, h('span', {}, SEV_ICON[i.sev] + ' ' + i.msg));
      if (i.fix) msg.append(h('button', { class: 'btn small', title: 'Aplicar este cambio', onclick: () => { d[i.fix.key] = i.fix.value; touch(x.rec); recheck(x); } }, 'Corregir → ' + i.fix.value));
      const keys = i.keys.filter(k => BYKEY[k] && !used.has(k) && !FIXED[k]);
      keys.slice(0, 8).forEach(k => used.add(k));
      const quien = k => k.startsWith('Resp') ? 'Responsable' : k.startsWith('Est') ? 'Estudiante' : k.startsWith('Ingreso') ? 'Datos de ingreso' : 'Matrícula';
      const grid = keys.length ? h('div', { class: 'grid rv-grid', 'data-casc-root': '' }, keys.slice(0, 8).map(k => h('div', { class: 'rv-fw' }, h('small', { class: 'rv-who' }, quien(k)), field(BYKEY[k], d, () => { pend.add(x.rec.id); clearTimeout(timers.get(x.rec.id)); timers.set(x.rec.id, setTimeout(() => flushRec(x.rec), 900)); })))) : null;
      return h('div', { class: 'rv-i sev-' + i.sev }, msg, grid, keys.length > 8 ? h('div', { class: 'note' }, 'y ' + (keys.length - 8) + ' más: abre la ficha.') : null);
    }
    function rowEl(x) {
      const d = x.rec.data, used = new Set();
      const row = h('div', { class: 'rv-row' },
        h('div', { class: 'rv-head' }, h('b', {}, listName(d)), h('span', { class: 'note' }, [secOf(d), d['Est - NIE'] && 'NIE ' + d['Est - NIE']].filter(Boolean).join(' · ')),
          x.sg ? h('span', { class: 'pill pill-ok' }, 'ya en SIGES') : null,
          h('button', { class: 'btn ghost small', onclick: () => { flushRec(x.rec); closeModal(); openRec(x.rec.id); } }, 'Abrir ficha')),
        shownIssues(x).map(i => issueEl(x, i, used)));
      row.addEventListener('focusout', () => setTimeout(() => { if (row.isConnected && !row.contains(document.activeElement)) { flushRec(x.rec); recheck(x, row); } }, 200));
      return row;
    }
    function recheck(x, row) {
      x.issues = reviewOf(x.rec, base);
      const cur = row || [...listEl.children].find(el => el._x === x);
      const was = cur && cur.isConnected;
      if (!shownIssues(x).length || (!RV.sg && x.sg)) { if (was) cur.remove(); }
      else if (was) { const n = rowEl(x); n._x = x; cur.replaceWith(n); }
      paintHead();
    }
    function paintHead() {
      const work = all, sgN = work.filter(x => x.sg).length, todo = work.filter(x => !x.sg);
      const withErr = todo.filter(x => x.issues.some(i => i.sev === 'error')).length, withAv = todo.filter(x => !x.issues.some(i => i.sev === 'error') && x.issues.some(i => i.sev === 'aviso')).length;
      head.replaceChildren(h('p', { class: 'note' }, `${work.length} registros en trabajo · ${sgN} ya en SIGES (el script los omite) · de los ${todo.length} por cargar: `,
        h('b', {}, `${todo.length - withErr - withAv} sin problemas`), `, ${withErr} con errores, ${withAv} solo con avisos.`),
        h('p', { class: 'note' }, 'Se revisan solo los registros que ya están en trabajo; la base de Pacamara sin tocar no entra.'));
      const counts = {}; all.filter(x => RV.sg || !x.sg).forEach(x => { new Set(x.issues.map(i => i.t)).forEach(t => { counts[t] = (counts[t] || 0) + 1; }); });
      chipsEl.replaceChildren(
        ...[['error', 'Errores'], ['aviso', 'Avisos'], ['pend', 'Documentos']].map(([k, l]) => h('button', { class: 'chip' + (RV.sev.has(k) ? ' on' : ''), onclick: () => { RV.sev.has(k) ? RV.sev.delete(k) : RV.sev.add(k); RV.shown = 40; paintAll(); } }, SEV_ICON[k] + ' ' + l)),
        h('span', { class: 'note', style: 'align-self:center;margin:0 4px' }, '|'),
        ...Object.entries(REVIEW.TYPES).filter(([t, m]) => RV.sev.has(m.sev) && counts[t]).map(([t, m]) => h('button', { class: 'chip' + (RV.tipo === t ? ' on' : ''), onclick: () => { RV.tipo = RV.tipo === t ? '' : t; RV.shown = 40; paintAll(); } }, `${m.label} (${counts[t]})`)));
      const fixable = all.filter(x => RV.sg || !x.sg).flatMap(x => shownIssues(x).filter(i => i.fix).map(i => ({ x, i })));
      const okList = src.filter(r => enTrabajo(r.data)).filter(r => { const x = all.find(y => y.rec === r); return x && (x.sg || !x.issues.some(i => i.sev === 'error')); });
      foot.replaceChildren(
        h('button', { class: 'btn', disabled: !fixable.length, title: 'Pone en minúsculas los correos, arregla dominios mal escritos y completa el correo del estudiante con su NIE', onclick: () => {
          const recs = new Map(); fixable.forEach(({ x, i }) => recs.set(x.rec.id, x));
          if (!confirm(`Se corregirán ${fixable.length} datos en ${recs.size} alumnos (correos). Queda el registro de cambios en cada ficha. ¿Continuar?`)) return;
          fixable.forEach(({ x, i }) => { x.rec.data[i.fix.key] = i.fix.value; });
          recs.forEach(x => touch(x.rec)); compute(); RV.shown = 40; paintAll(); toast(`Corregidos ${fixable.length} datos en ${recs.size} alumnos.`);
        } }, `Corregir automáticamente (${fixable.length})`),
        h('button', { class: 'btn ghost', onclick: () => { all.forEach(x => flushRec(x.rec)); compute(); paintAll(); } }, 'Revisar de nuevo'),
        h('button', { class: 'btn ghost', onclick: () => { closeModal(); exportCsv(src); } }, `Descargar CSV (${src.length})`),
        h('button', { class: 'btn ghost', title: 'Deja fuera a los que todavía tienen errores', onclick: () => { closeModal(); exportCsv(okList, ' (solo los que no tienen errores)'); } }, `Descargar solo sin errores (${okList.length})`),
        h('label', { class: 'note rv-chk' }, h('input', { type: 'checkbox', checked: RV.sg, onchange: e => { RV.sg = e.target.checked; RV.shown = 40; paintAll(); } }), 'Incluir los ya matriculados en SIGES'));
    }
    function paintList() {
      const rows = rowsNow();
      listEl.replaceChildren(...rows.slice(0, RV.shown).map(x => { const el = rowEl(x); el._x = x; return el; }),
        !rows.length ? h('div', { class: 'banner' }, all.length ? '✅ Nada que corregir con estos filtros.' : 'No hay registros en trabajo en lo que vas a exportar.') : null,
        rows.length > RV.shown ? h('button', { class: 'btn ghost', onclick: () => { RV.shown += 40; paintList(); } }, `Mostrar más (${rows.length - RV.shown} alumnos restantes)`) : null);
    }
    const paintAll = () => { paintHead(); paintList(); };
    const search = h('input', { type: 'search', placeholder: 'Buscar por nombre o NIE…', value: RV.q, oninput: debounce(e => { RV.q = e.target.value; RV.shown = 40; paintList(); }, 250) });
    compute();
    openModal('Revisión antes de exportar', h('div', {}, head, chipsEl, h('div', { style: 'margin:8px 0' }, search), foot, listEl));
    $('.modal-card').classList.add('wide'); paintAll();
  }
  function parseCsv(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/, 1)[0];
    const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(c => trim(c)));
  }
  function importCsv(text) {
    const rows = parseCsv(text);
    if (rows.length < 2) return toast('El CSV no tiene datos.');
    const head = rows[0].map(trim);
    const idx = head.map(n => (BYKEY[n] ? n : null));
    if (!idx.some(Boolean)) return toast('Las columnas no coinciden con la plantilla.');
    let n = 0, dup = 0;
    const nies = new Set(records.map(r => trim(r.data['Est - NIE'])).filter(Boolean));
    for (const r of rows.slice(1)) {
      if (trim(r[0]).toUpperCase() === 'EJEMPLO') continue;
      const data = {};
      idx.forEach((k, i) => { if (k && trim(r[i])) data[k] = BYKEY[k].kind === 'dui' ? trim(r[i]).replace(/\D/g, '') : trim(r[i]); });
      if (!Object.keys(data).length) continue;
      const nie = trim(data['Est - NIE']);
      if (nie && nies.has(nie)) { dup++; continue; }
      if (nie) nies.add(nie);
      const rec = { id: uid(), updated: now(), data: Object.assign(newData(), data, FIXED) };
      records.push(rec);
      if (!queue.up.includes(rec.id)) queue.up.push(rec.id);
      n++;
    }
    saveQueue(); saveRecordsNow(); flushSoon(); render();
    toast(`Importados ${n} registros` + (dup ? `; ${dup} omitidos por NIE repetido.` : '.'), 5000);
  }

  // ---------- configuración ----------
  function openConfig() {
    const url = h('input', { type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec', value: cfg.url });
    const token = h('input', { type: 'password', placeholder: 'Código de acceso (TOKEN del script)', value: cfg.token, autocomplete: 'off' });
    const defs = Object.assign({}, cfg.defaults);
    const defFields = COLS.filter(c => c.group === 'Datos de ingreso' && c.key !== 'Ingreso - Observaciones').map(c => field(c, defs));
    const body = h('div', {},
      h('h3', {}, 'Hoja de Google'),
      h('p', { class: 'note' }, 'Pega la URL de la implementación del script (Apps Script) y el código de acceso. Sin esto, los datos se guardan solo en este navegador.'),
      h('div', { class: 'grid' }, h('div', { class: 'field wide' }, h('label', {}, 'URL de la aplicación web'), url), h('div', { class: 'field wide' }, h('label', {}, 'Código de acceso'), token)),
      h('h3', { style: 'margin-top:18px' }, 'Datos de ingreso para los registros nuevos'),
      h('p', { class: 'note' }, 'Lo que pongas aquí se llena solo en cada estudiante nuevo (sede, nivel, año lectivo, grado, sección…).'),
      h('div', { class: 'grid' }, defFields),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', onclick: async () => {
          cfg.url = trim(url.value); cfg.token = trim(token.value); cfg.initSig = "";
          cfg.defaults = Object.fromEntries(Object.entries(defs).filter(([, v]) => trim(v)));
          saveCfg(); closeModal(); refreshStatus();
          if (configured()) await pull(true); else toast('Guardado (solo local).');
        } }, 'Guardar'),
        h('button', { class: 'btn ghost', onclick: closeModal }, 'Cancelar'),
        h('button', { class: 'btn ghost', onclick: async () => {
          cfg.url = trim(url.value); cfg.token = trim(token.value); cfg.initSig = "";
          try { await api('init', { columns: COLS.map(c => c.key) }); toast('Conexión correcta.'); } catch (e) { toast('Falló: ' + e.message, 6000); }
        } }, 'Probar conexión')));
    openModal('Configuración', body);
  }

  document.addEventListener('click', e => { if (ui.openMs && !e.target.closest('.ms')) { ui.openMs = ''; document.querySelectorAll('.ms[open]').forEach(d => { d.open = false; }); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && ui.view === 'form' && ui.ctrlEnter) { e.preventDefault(); ui.ctrlEnter(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.openMs) { ui.openMs = ''; document.querySelectorAll('.ms[open]').forEach(d => { d.open = false; }); } });
  // ---------- arranque ----------
  $('#btnConfig').addEventListener('click', openConfig);
  $('#btnExport').addEventListener('click', openReview);
  $('#btnOperator').addEventListener('click', openOperator);
  $('#btnNews').addEventListener('click', openNews);
  $('#btnActivity').addEventListener('click', openActivity);
  $('#btnSync').addEventListener('click', () => pull(true));
  $('#btnImport').addEventListener('click', () => $('#fileCsv').click());
  $('#fileCsv').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) importCsv(await f.text()); });
  window.addEventListener('online', flushSoon);
  window.addEventListener('beforeunload', saveRecordsNow);
  // Carga de alumnos: IndexedDB; si todavía están en localStorage (versión anterior) se pasan a IndexedDB
  try {
    const viejo = load(LS.rec, null); let got = null;
    try { got = await recLoad(); } catch (e) { recIdb = false; }
    if (got && got.length) records = got; else if (viejo) records = viejo;
    if (recIdb && viejo) { try { await recPut(records); localStorage.removeItem(LS.rec); cfg.lastFull = 0; cfg.since = ''; saveCfg(); } catch (e) { recIdb = false; } }   // la copia vieja pudo quedar atrasada por el límite: se baja todo de la hoja una vez
  } catch (e) { records = load(LS.rec, []); recIdb = false; }
  const baselineAll = () => records.forEach(r => { if (bothLoaded(r.data) && !trim(r.data[HUELLA]) && !hmem.has(r.id)) hbase(r); });
  { let ch = false; records.forEach(r => { if (applyFixed(r)) { r.updated = now(); if (!queue.up.includes(r.id)) queue.up.push(r.id); ch = true; } }); if (ch) { saveRecords(); saveQueue(); } }
  baselineAll();
  render(); paintOp(); paintNews();
  checkVersion(); setInterval(checkVersion, 2 * 60000);
  // Sincronización automática (solo si la hoja ya usa la versión nueva del script: es liviana)
  // Sondeo adaptativo: cada ~10 s si la hoja responde rápido (el tiempo de espera crece si tarda, para no atascar los guardados de los demás)
  (function sondeo() {
    const espera = Math.min(60000, Math.max(10000, pullMs * 4));
    setTimeout(async () => { try { if (!document.hidden && configured() && cfg.incr) await pull(false, true); } catch (e) { /* se reintenta */ } sondeo(); }, espera);
  })();
  // Al volver a la pestaña se sincroniza al instante (si pasaron más de 3 s)
  const alVolver = () => { if (!document.hidden && configured() && cfg.incr && Date.now() - lastPull > 3000) pull(false, true); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkVersion(); alVolver(); } });
  window.addEventListener('focus', alVolver);
  if (!cfg.operator) openOperator();
  baseLoad();
  if (configured()) pull(false); else if (fillRespNacOnce()) renderSoft();
})();
