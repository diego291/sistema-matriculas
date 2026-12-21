/* Catálogo encadenado de "Datos de ingreso" (leído de SIGES > Secciones, sede 11674).
   Nivel → Ciclo → Modalidad educativa → Modalidad Atención → Grado → Año lectivo → Sección */
(function () {
  const K = {
    nivel: 'Ingreso - Nivel', ciclo: 'Ingreso - Ciclo', mod: 'Ingreso - Modalidad educativa',
    aten: 'Ingreso - Modalidad atención', grado: 'Ingreso - Grado', anio: 'Ingreso - Año lectivo', sec: 'Ingreso - Sección',
  };
  const ORDER = [K.nivel, K.ciclo, K.mod, K.aten, K.grado, K.anio, K.sec];
  const G = (...a) => a;
  const G1 = G('Primer Grado', 'Segundo Grado', 'Tercer Grado'), G2 = G('Cuarto Grado', 'Quinto Grado', 'Sexto Grado'),
    G3 = G('Séptimo Grado', 'Octavo Grado', 'Noveno Grado');
  const REG = 'Regular', VFC = 'Vía Familiar Comunitaria', MF = 'Modalidades Flexibles', NOC = 'Nocturna';
  const DE = 'de'; // así aparece el texto en SIGES
  // TREE[nivel][ciclo][modalidad educativa][modalidad atención] = [grados]
  const TREE = {
    'Educación Inicial': { 'Inicial - Único': { [DE]: { [REG]: G('Lactancia', 'Inicial 1', 'Inicial 2', 'Inicial 3'), [VFC]: G('Lactancia', 'Inicial 1', 'Inicial 2', 'Inicial 3') } } },
    'Educación Parvularia': { 'Parvularia - Único': { [DE]: { [REG]: G('Parvularia 4', 'Parvularia 5', 'Parvularia 6'), [VFC]: G('Parvularia 4', 'Parvularia 5', 'Parvularia 6') } } },
    'Educación Básica': {
      'Ciclo I': { [DE]: { [REG]: G1, [MF]: G1 } },
      'Ciclo II': { [DE]: { [REG]: G2, [MF]: G2 } },
      'Ciclo III': { [DE]: { [REG]: G3, [MF]: G3 } },
    },
    'Educación Media': {
      'Media - Único': {
        'Bachillerato General': { [REG]: G('Primer Año', 'Segundo Año'), [NOC]: G('Primer Año', 'Segundo Año'), [MF]: G('Primer Año', 'Segundo Año') },
        'Bachillerato Técnico Productivo': { [REG]: G('Primer Año', 'Segundo Año', 'Tercer Año') },
        'Bachillerato Técnico Vocacional': { [REG]: G('Primer Año', 'Segundo Año', 'Tercer Año'), [NOC]: G('Primer Año', 'Segundo Año', 'Tercer Año', 'Cuarto Año'), [MF]: G('Primer Año', 'Segundo Año', 'Tercer Año') },
      },
    },
    'Educación Básica Acelerada': {
      'Ciclo I y II Acelerada': { [DE]: { [REG]: G('Tercer Grado', 'Cuarto Grado', 'Quinto Grado', 'Sexto Grado') } },
      'Ciclo III Acelerada': { [DE]: { [REG]: G3 } },
    },
    'Educación Inicial - Estándar de Desarrollo': { 'Inicial - Único': { [DE]: { [REG]: G('Inicial 3'), [VFC]: G('Inicial 3') } } },
    'Educación Parvularia - Estándar de Desarrollo': { 'Parvularia - Único': { [DE]: { [REG]: G('Parvularia 4', 'Parvularia 5', 'Parvularia 6'), [VFC]: G('Parvularia 4', 'Parvularia 5', 'Parvularia 6') } } },
    'Educación Básica - Estándar de Desarrollo': { 'Ciclo I': { [DE]: { [REG]: G1 } } },
    'Educación Básica - Segundo y Tercer Grado Focalizado.': { 'Ciclo I': { [DE]: { [REG]: G('Segundo Grado', 'Tercer Grado') } } },
  };
  const YEARS = (() => { const y = new Date().getFullYear(); return [String(y + 1), String(y), String(y - 1)]; })();
  // Secciones que existen en el centro (letra - turno), según SIGES > Secciones 2027
  const SECS = ['A - Matutino', 'B - Matutino', 'C - Matutino', 'D - Matutino', 'A - Vespertino', 'B - Vespertino', 'C - Vespertino', 'D - Vespertino', 'A - Jornada', 'B - Jornada', 'C - Jornada'];

  const keys = o => (o ? Object.keys(o) : []);
  /** Opciones válidas de `key` dado lo ya elegido en `d`. */
  function options(key, d) {
    const n = d[K.nivel], c = d[K.ciclo], m = d[K.mod], a = d[K.aten];
    switch (key) {
      case K.nivel: return keys(TREE);
      case K.ciclo: return keys(TREE[n]);
      case K.mod: return keys(TREE[n] && TREE[n][c]);
      case K.aten: return keys(TREE[n] && TREE[n][c] && TREE[n][c][m]);
      case K.grado: return (((TREE[n] || {})[c] || {})[m] || {})[a] || [];
      case K.anio: return YEARS;
      case K.sec: return n === 'Educación Media' ? SECS.filter(s => /Jornada/.test(s)) : SECS;   // bachillerato: solo secciones «Jornada» (como en SIGES)
    }
    return [];
  }
  /** Dado un grado (y opcionalmente el ciclo), devuelve nivel, ciclo y modalidades que lo contienen (prefiere «Regular» y niveles sin «Estándar»). */
  function pathFor(grado, ciclo) {
    let best = null;
    for (const n of keys(TREE)) for (const c of keys(TREE[n])) { if (ciclo && c !== ciclo) continue;
      for (const m of keys(TREE[n][c])) for (const a of keys(TREE[n][c][m])) {
        if (!TREE[n][c][m][a].includes(grado)) continue;
        const score = (/Estándar|Focalizado|Acelerada/.test(n) ? 0 : 2) + (a === REG ? 1 : 0);
        if (!best || score > best.score) best = { score, d: { [K.nivel]: n, [K.ciclo]: c, [K.mod]: m, [K.aten]: a } };
      } }
    return best ? best.d : null;
  }
  window.CASCADE = { K, ORDER, options, pathFor, has: k => ORDER.includes(k) };
})();
