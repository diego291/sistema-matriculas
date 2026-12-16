// Autollenado de formularios SIGES / Pacamara desde el sistema de matrículas.
// Rellena campos; NUNCA guarda ni envía. Un campo que falle se salta y queda en el reporte.
// Uso: abre el formulario del alumno, pega este script en la consola (o instálalo en Tampermonkey) y pega los datos copiados desde el sistema.
// ==UserScript==
// @name         Autollenado matrícula
// @match        https://centros.siges.sv/*
// @match        https://cedhra.pacamara.dev/*
// @grant        none
// ==/UserScript==
(() => {
  if (window.__autollenado) { window.__autollenado.mostrar(); return; }
  const norm = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[*:¿?]/g, '').replace(/\s+/g, ' ').trim();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const SIS = /pacamara/i.test(location.host) ? 'pac' : /siges/i.test(location.host) ? 'siges' : '';
  const IDS = new Set(['Est - NIE', 'Est - NUI', 'Est - DUI', 'Est - Otra identificación', 'Resp - DUI']);
  const state = { data: null, i: 0, saltarIds: true };

  // ---------- localizar controles ----------
  const CTRL = 'input:not([type=hidden]):not([type=button]):not([type=submit]), select, textarea, .ui-selectonemenu';
  function controlOf(lab) {
    if (lab.htmlFor) {
      const el = document.getElementById(lab.htmlFor);
      if (el && el.type !== 'hidden') return el.closest('.ui-selectonemenu') || el;
      const base = document.getElementById(lab.htmlFor.replace(/_(input|focus|label)$/, ''));
      if (base) return base.closest('.ui-selectonemenu') || base;
    }
    let node = lab;
    for (let i = 0; i < 4 && node.parentElement; i++) {
      node = node.parentElement;
      const labels = node.querySelectorAll('label');
      const ctrls = [...node.querySelectorAll(CTRL)].filter(c => !lab.contains(c) && !c.closest('.ui-selectonemenu-panel'));
      if (ctrls.length && labels.length <= 1) return ctrls[0].closest('.ui-selectonemenu') || ctrls[0];
    }
    return null;
  }
  function findControl(name, scope) {
    const n = norm(name), n2 = norm(String(name).replace(/\(.*?\)/g, ''));
    const labs = [...document.querySelectorAll('label, th, .ui-outputlabel, .control-label')].filter(l => { const t = norm(l.textContent); return t === n || t === n2 || t.startsWith(n2 + ' ') || t.startsWith(n + ' '); });
    const found = labs.map(controlOf).filter(Boolean).filter((c, i, a) => a.indexOf(c) === i);
    if (!found.length) return { el: null, aviso: 'no encontré el campo en la página' };
    const el = scope === 'Resp' ? found[found.length - 1] : found[0];
    return { el, aviso: found.length > 1 ? `hay ${found.length} campos con ese nombre; usé el ${scope === 'Resp' ? 'último' : 'primero'}` : '' };
  }

  // ---------- escribir valores ----------
  function setNative(el, v) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('blur', { bubbles: true }));
  }
  const optMatch = (texts, v) => { const n = norm(v); let i = texts.findIndex(t => norm(t) === n); if (i < 0) i = texts.findIndex(t => norm(t).startsWith(n)); if (i < 0) i = texts.findIndex(t => n && norm(t).includes(n)); return i; };
  async function setValue(el, v, kind) {
    if (el.classList && el.classList.contains('ui-selectonemenu')) {
      const trig = el.querySelector('.ui-selectonemenu-trigger') || el; trig.click(); await sleep(250);
      const panel = document.getElementById(el.id + '_panel') || document.querySelector('.ui-selectonemenu-panel:not([style*="display: none"])');
      const items = panel ? [...panel.querySelectorAll('li.ui-selectonemenu-item')] : [];
      const i = optMatch(items.map(li => li.getAttribute('data-label') || li.textContent), v);
      if (i < 0) { document.body.click(); throw new Error('la lista no tiene la opción «' + v + '»'); }
      items[i].click(); await sleep(900); return;
    }
    if (el.tagName === 'SELECT') {
      const opts = [...el.options]; const i = optMatch(opts.map(o => o.textContent), v);
      if (i < 0) throw new Error('la lista no tiene la opción «' + v + '»');
      el.selectedIndex = i; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); await sleep(900); return;
    }
    if (el.type === 'checkbox') { el.checked = /^(s[ií]|true|1|x)$/i.test(String(v).trim()); el.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (el.type === 'radio') throw new Error('campo de opciones (radio): llénalo a mano');
    if (el.type === 'date') { const m = String(v).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); v = m ? `${m[3]}-${m[2]}-${m[1]}` : v; }
    setNative(el, String(v)); await sleep(60);
  }

  // ---------- rellenar un alumno ----------
  async function rellenar(al, log) {
    let ok = 0, mal = 0; const ids = [];
    for (const it of al.items) {
      if (IDS.has(it.key) && state.saltarIds) { ids.push(it); continue; }
      try {
        const { el, aviso } = findControl(it.name, it.scope);
        if (!el) throw new Error(aviso);
        await setValue(el, it.value, it.kind); ok++;
        log('ok', it.name, it.value + (aviso ? '  (' + aviso + ')' : ''));
      } catch (e) { mal++; log('mal', it.name, (e && e.message) || String(e)); }
    }
    return { ok, mal, ids };
  }

  // ---------- botón sugerido en la pantalla de Confirmación ----------
  const BTN_SALIR = 'Confirmar y salir', BTN_NUEVO = 'Confirmar y matricular nuevo estudiante', BTN_MISMA = 'Confirmar y matricular nuevo estudiante en la misma sección';
  function sugerido() {
    const D = state.data; if (!D) return null;
    const a = D.alumnos[state.i], b = D.alumnos[state.i + 1];
    if (!b) return BTN_SALIR;
    return a.grupo && a.grupo === b.grupo ? BTN_MISMA : BTN_NUEVO;
  }
  function marcarBoton() {
    const want = sugerido(); if (!want || !root.isConnected) return;
    const w = norm(want);
    document.querySelectorAll('button, a, input[type=submit]').forEach(el => {
      const t = norm(el.value || el.textContent);
      if (![norm(BTN_SALIR), norm(BTN_NUEVO), norm(BTN_MISMA)].includes(t)) return;
      const si = t === w;
      el.style.outline = si ? '4px solid #14a44d' : ''; el.style.outlineOffset = si ? '2px' : ''; el.style.opacity = si ? '' : '.55';
      el.title = si ? 'Sugerido por el autollenado' : '';
    });
  }
  setInterval(marcarBoton, 800);

  // ---------- panel ----------
  const root = document.createElement('div');
  root.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;width:380px;max-height:80vh;overflow:auto;background:#fff;color:#1b2330;border:2px solid #1f4fa3;border-radius:12px;font:13px Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.3);padding:10px';
  const btn = (t, f, pri) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = f; b.style.cssText = `margin:2px;padding:6px 10px;border-radius:6px;border:1px solid #1f4fa3;cursor:pointer;font:600 13px Arial;background:${pri ? '#1f4fa3' : '#fff'};color:${pri ? '#fff' : '#1f4fa3'}`; return b; };
  const out = document.createElement('div'); out.style.cssText = 'margin-top:8px;font-size:12px';
  function pintar() {
    root.replaceChildren();
    const h = document.createElement('div'); h.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-weight:700';
    h.append('Autollenado · ' + (SIS === 'siges' ? 'SIGES' : SIS === 'pac' ? 'Pacamara' : 'sistema sin reconocer'), btn('✕', () => root.remove()));
    root.append(h);
    if (!state.data) {
      const ta = document.createElement('textarea'); ta.placeholder = 'Pega aquí los datos copiados desde el sistema de matrículas'; ta.style.cssText = 'width:100%;height:80px;box-sizing:border-box;margin-top:6px';
      root.append(ta, btn('Cargar datos', () => cargar(ta.value), true), btn('Pegar del portapapeles', async () => { try { ta.value = await navigator.clipboard.readText(); cargar(ta.value); } catch (e) { alert('El navegador no dejó leer el portapapeles. Pega el texto en el cuadro.'); } }));
      return;
    }
    const D = state.data, al = D.alumnos[state.i];
    if (D.sistema && SIS && D.sistema !== SIS) { const w = document.createElement('div'); w.style.cssText = 'background:#fff1cc;padding:6px;margin-top:6px;border-radius:6px'; w.textContent = '⚠ Estos datos están preparados para ' + (D.sistema === 'siges' ? 'SIGES' : 'Pacamara') + ' y estás en ' + (SIS === 'siges' ? 'SIGES' : 'Pacamara') + '.'; root.append(w); }
    const sel = document.createElement('select'); sel.style.cssText = 'width:100%;margin-top:6px;padding:4px';
    D.alumnos.forEach((a, i) => { const o = document.createElement('option'); o.value = i; o.textContent = `${i + 1}. ${a.nombre}${a.completo ? '' : '  (incompleto)'}`; if (i === state.i) o.selected = true; sel.append(o); });
    sel.onchange = () => { state.i = +sel.value; out.replaceChildren(); pintar(); };
    const ck = document.createElement('label'); ck.style.cssText = 'display:block;margin-top:6px';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !state.saltarIds; cb.onchange = () => { state.saltarIds = !cb.checked; };
    ck.append(cb, ' Rellenar también NIE y DUI (si no, te los muestro para que los escribas tú)');
    const sug = document.createElement('div'); sug.style.cssText = 'margin-top:6px;padding:5px 6px;background:#e6f5ec;border-radius:6px;font-size:12px';
    sug.append('Al llegar a Confirmación usa: ', Object.assign(document.createElement('b'), { textContent: '«' + sugerido() + '»' }), al.grupo ? '' : ' (este alumno no tiene grado/sección en el sistema)');
    root.append(sel, ck, sug,
      btn('◀', () => { if (state.i > 0) { state.i--; out.replaceChildren(); pintar(); } }),
      btn('Rellenar este alumno (no guarda)', () => correr(al), true),
      btn('▶', () => { if (state.i < D.alumnos.length - 1) { state.i++; out.replaceChildren(); pintar(); } }), out);
  }
  function cargar(txt) {
    try { const d = JSON.parse(txt); if (!d.alumnos || !d.alumnos.length) throw 0; state.data = d; state.i = 0; pintar(); }
    catch (e) { alert('Esos datos no se pudieron leer. Copia de nuevo desde el sistema de matrículas.'); }
  }
  async function correr(al) {
    out.replaceChildren(); const lines = []; let busy = true;
    const resumen = document.createElement('div'); resumen.style.cssText = 'font-weight:700;margin-bottom:4px'; resumen.textContent = 'Rellenando…'; out.append(resumen);
    const log = (k, n, m) => { lines.push(`${k === 'ok' ? 'OK ' : 'FALLÓ'} | ${n} | ${m}`); const d = document.createElement('div'); d.style.cssText = `padding:2px 0;border-bottom:1px solid #eee;color:${k === 'ok' ? '#14602f' : '#9c1b1b'}`; d.textContent = (k === 'ok' ? '✔ ' : '⚠ ') + n + ': ' + m; out.append(d); };
    const r = await rellenar(al, log);
    resumen.textContent = `Listo: ${r.ok} campos rellenados, ${r.mal} para revisar a mano. Revisa y guarda tú.`;
    if (r.ids.length) { const d = document.createElement('div'); d.style.cssText = 'background:#e4ecf9;padding:6px;margin:6px 0;border-radius:6px'; d.append('Escribe tú: '); r.ids.forEach(it => { d.append(btn(`${it.name}: ${it.value} (copiar)`, () => navigator.clipboard && navigator.clipboard.writeText(it.value))); }); out.append(d); }
    out.append(btn('Copiar reporte', () => navigator.clipboard && navigator.clipboard.writeText(`${al.nombre}\n` + lines.join('\n'))));
  }
  document.body.append(root); pintar();
  window.__autollenado = { mostrar() { if (!root.isConnected) document.body.append(root); pintar(); }, _test: { norm, findControl, setValue, rellenar, state } };
})();
