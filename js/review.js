/* Revisión previa a exportar: reglas puras (sin pantalla), para poder probarlas aparte.
   REVIEW.check(d, ctx) → lista de problemas { t, sev, msg, keys, fix }
     sev: 'error' (SIGES lo va a rechazar o falta algo), 'aviso' (revisar), 'pend' (documentos).
     fix: { key, value } cuando se puede arreglar sin preguntar (ej. correo en minúsculas). */
(() => {
  'use strict';
  const trim = v => (v == null ? '' : String(v).trim());
  const norm = s => trim(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');

  const TYPES = {
    obl:    { sev: 'error', label: 'Faltan obligatorios' },
    fmt:    { sev: 'error', label: 'Formato incorrecto' },
    mayus:  { sev: 'error', label: 'Correo con mayúsculas' },
    dup:    { sev: 'error', label: 'NIE repetido' },
    dominio:{ sev: 'aviso', label: 'Correo mal escrito' },
    relleno:{ sev: 'aviso', label: 'Correo de relleno' },
    autocor:{ sev: 'aviso', label: 'Correo del estudiante vacío' },
    niecor: { sev: 'aviso', label: 'Correo no coincide con el NIE' },
    tel:    { sev: 'aviso', label: 'Teléfono raro' },
    edad:   { sev: 'aviso', label: 'Edad no calza con el grado' },
    dupnom: { sev: 'aviso', label: 'Posible duplicado (nombre y fecha)' },
    docs:   { sev: 'pend',  label: 'Documentos pendientes' },
  };

  const DOM_FIX = {
    'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.comm': 'gmail.com', 'gmaill.com': 'gmail.com', 'gmail.vom': 'gmail.com',
    'hotmial.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'hotmail.co': 'hotmail.com',
    'yahoo.con': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'outlook.co': 'outlook.com',
  };
  const RELLENO = /^(asd|asdf|asdfg|qwe|qwerty|test|prueba|xxx|xx|aaa|abc|correo|nada|ninguno|ninguna|sin|no|na|a|aa|x)@/;
  const GRADO_EDAD = { 'Parvularia 4': 4, 'Parvularia 5': 5, 'Parvularia 6': 6, 'Primer Grado': 7, 'Segundo Grado': 8, 'Tercer Grado': 9, 'Cuarto Grado': 10, 'Quinto Grado': 11, 'Sexto Grado': 12, 'Séptimo Grado': 13, 'Octavo Grado': 14, 'Noveno Grado': 15, 'Primer Año': 16, 'Segundo Año': 17, 'Tercer Año': 18 };
  const EMAILS = [['Est - Correo electrónico', 'del estudiante'], ['Resp - Correo electrónico', 'del responsable']];
  const TELS = [['Est - Teléfono 1', 'Est'], ['Est - Teléfono 2', 'Est'], ['Resp - Teléfono 1', 'Resp'], ['Resp - Teléfono 2', 'Resp']];

  function edadA(fecha, y, m, d) {
    const k = trim(fecha).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (!k) return null;
    let a = y - +k[3]; if (m < +k[2] || (m === +k[2] && d < +k[1])) a--;
    return a;
  }
  const nameKey = d => {
    const n = norm(['Est - Primer nombre', 'Est - Segundo nombre', 'Est - Tercer nombre', 'Est - Primer apellido', 'Est - Segundo apellido', 'Est - Tercer apellido'].map(k => d[k]).filter(Boolean).join(' '));
    const f = trim(d['Est - Fecha nacimiento']);
    return n && f ? n + '|' + f : '';
  };

  /** ctx: { missing: [{key,label}], nieCount: Map, nameCount: Map, docs: {verified, missing:[…]}, mailOf(nie) } */
  function check(d, ctx) {
    const out = [], add = (t, msg, keys, fix) => out.push({ t, sev: TYPES[t].sev, msg, keys: keys || [], fix: fix || null });
    const miss = ctx.missing || [];
    const obl = miss.filter(m => !/\(formato\)$/.test(m.label)), fmt = miss.filter(m => /\(formato\)$/.test(m.label));
    if (obl.length) add('obl', 'Faltan ' + obl.length + ': ' + obl.slice(0, 6).map(m => m.label.replace(/^Resp - /, 'Resp. ').replace(/^(Est|Ingreso) - /, '')).join(', ') + (obl.length > 6 ? '…' : ''), [...new Set(obl.map(m => m.key))]);
    fmt.forEach(m => add('fmt', m.label.replace(' (formato)', '').replace(/^(Est|Resp|Ingreso) - /, '') + ': «' + trim(d[m.key]) + '» no tiene el formato que pide SIGES', [m.key]));

    const nie = trim(d['Est - NIE']);
    if (nie && (ctx.nieCount.get(nie) || 0) > 1) add('dup', 'El NIE ' + nie + ' está en ' + ctx.nieCount.get(nie) + ' registros', ['Est - NIE']);
    const nk = nameKey(d);
    if (nk && (ctx.nameCount.get(nk) || 0) > 1 && !(nie && (ctx.nieCount.get(nie) || 0) > 1)) add('dupnom', 'Mismo nombre y fecha de nacimiento en ' + ctx.nameCount.get(nk) + ' registros', []);

    for (const [k, quien] of EMAILS) {
      const raw = trim(d[k]), est = k.startsWith('Est');
      if (!raw) {
        if (est && ctx.mailOf(nie)) add('autocor', 'Vacío: se completa con ' + ctx.mailOf(nie), [k], { key: k, value: ctx.mailOf(nie) });
        continue;
      }
      let v = raw.toLowerCase();
      if (v !== raw) { add('mayus', 'Correo ' + quien + ' con mayúsculas (SIGES lo rechaza): ' + raw, [k], { key: k, value: v }); }
      const at = v.lastIndexOf('@'); if (at < 1) continue;
      const loc = v.slice(0, at), dom = v.slice(at + 1);
      if (RELLENO.test(v)) { add('relleno', 'Correo ' + quien + ' de relleno: ' + v, [k]); continue; }
      if (DOM_FIX[dom]) { add('dominio', 'Correo ' + quien + ' mal escrito: ' + v, [k], { key: k, value: loc + '@' + DOM_FIX[dom] }); continue; }
      if (est && /^clase/.test(dom) && dom !== 'clases.edu.sv') { add('dominio', 'Correo ' + quien + ' mal escrito (el dominio es clases.edu.sv): ' + v, [k], { key: k, value: loc + '@clases.edu.sv' }); continue; }
      if (est && dom === 'clases.edu.sv' && /^\d+$/.test(loc) && nie && loc !== nie) add('niecor', 'Correo ' + v + ' no coincide con el NIE ' + nie, [k], { key: k, value: ctx.mailOf(nie) });
    }

    for (const [k, quien] of TELS) {
      const v = trim(d[k]); if (!/^\d{8}$/.test(v)) continue;
      if (!/^[267]/.test(v) || /^(\d)\1{7}$/.test(v) || v === '12345678') add('tel', 'Teléfono ' + (quien === 'Est' ? 'del estudiante' : 'del responsable') + ' ' + v + ' no parece de El Salvador (debe empezar con 2, 6 o 7)', [k]);
    }

    const nom = GRADO_EDAD[trim(d['Ingreso - Grado'])], yr = +trim(d['Ingreso - Año lectivo']) || 2027;
    if (nom) {
      const e = edadA(d['Est - Fecha nacimiento'], yr, 1, 1);
      if (e != null && (e <= nom - 2 || e >= nom + 3)) add('edad', 'Tendrá ' + e + ' años en enero de ' + yr + ' y el grado ' + trim(d['Ingreso - Grado']) + ' es de ~' + nom + ': revisa fecha de nacimiento o grado', ['Est - Fecha nacimiento', 'Ingreso - Grado']);
    }

    if (ctx.docs) {
      if (ctx.docs.missing && ctx.docs.missing.length) add('docs', 'Faltan documentos: ' + ctx.docs.missing.join(', '), []);
      else if (!ctx.docs.verified) add('docs', 'Documentos sin verificar', []);
    }
    return out;
  }

  window.REVIEW = { TYPES, check, nameKey };
})();
