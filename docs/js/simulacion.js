// Simulación del 1.er trimestre: genera el diario de sesiones según el horario y la programación,
// con exámenes, situaciones de aprendizaje y actividades propuestas (para revisar).
// Todo queda marcado como «sim» y se puede borrar de un golpe.
import * as M from './model.js';
import * as CU from './curriculo.js';

// Días no lectivos supuestos (calendario escolar CyL 2026-27 sin confirmar).
export const FESTIVOS_SUPUESTOS = ['2026-10-12', '2026-10-30', '2026-11-02', '2026-12-07', '2026-12-08'];  // oficiales (Orden EDU/478/2026) hasta Navidad

// Actividades propuestas para las sesiones intermedias de cada unidad (se van alternando).
const ACTIVIDADES = {
  GEH: ['Mapa o croquis', 'Lectura de una fuente con preguntas', 'Gráfico o tabla de datos', 'Actividades del cuaderno', 'Análisis de una imagen', 'Trabajo por parejas'],
  HMC: ['Comentario de texto histórico', 'Eje cronológico', 'Esquema o mapa conceptual', 'Mapa histórico', 'Análisis de una imagen o caricatura', 'Debate guiado'],
  HART: ['Comentario de obra (modelo PAU)', 'Esquema del estilo', 'Análisis de imágenes', 'Comparación de obras', 'Vocabulario artístico']
};

// Plan por materia.
//  uds: [unidad, peso en sesiones]
//  examenes: [[unidades], nombre, opciones?]  · opciones.fecha = día exacto · opciones.despues = primer día lectivo tras esa fecha
//  sa: situaciones de aprendizaje con días fijos
//  Fechas reales tomadas del calendario de Outlook del profesor (15/09-31/12/2026). Una fecha puede depender de la clase: { 'GEH-3A': … }.
//  fijos: sesiones con fecha (exámenes de mapas…) que no cierran unidad
const PLAN = {
  GEH: {
    uds: [[0, 3], [1, 9], [2, 10], [3, 8]],
    // Octubre y noviembre (fechas exactas no anotadas: a mediados de mes) y diciembre (Outlook)
    examenes: [[[0, 1], 'Examen T0-1', { despues: '2026-10-13' }], [[2], 'Examen T2', { despues: '2026-11-15' }],
      [[3], 'Examen T3', { fecha: { 'GEH-3D': '2026-12-16', 'GEH-3E': '2026-12-17', 'GEH-3A': '2026-12-18' } }]],
    fijos: [
      { nombre: '🗺️ Examen de mapa: España político', unidad: 2, fecha: { 'GEH-3E': '2026-10-22', 'GEH-3A': '2026-10-23', 'GEH-3D': '2026-10-23' } },
      { nombre: '🗺️ Examen de mapa: Europa', unidad: 2, fecha: { 'GEH-3E': '2026-10-28', 'GEH-3D': '2026-10-28', 'GEH-3A': '2026-10-29' } }],
    sa: [{ nombre: '¿Quién manda aquí?', unidad: 2, desde: '2026-11-23', hasta: '2026-11-27', sesiones: [
      'Quién decide qué: centro, ayuntamiento, Junta de Castilla y León, Estado y UE',
      'Partidos, programas y campaña: analizamos propuestas y propaganda',
      'Simulacro de votación, recuento y debate final'] }]
  },
  HMC: { uds: [[1, 5], [2, 8], [3, 7], [4, 8], [5, 7]],
    examenes: [[[1, 2], 'Examen T1-2 (Antiguo Régimen y Revoluciones)', { fecha: '2026-10-22' }], [[3, 4], 'Examen T3-4 (Rev. Industrial e Imperialismo)', { fecha: '2026-11-25' }]] },
  HART: {
    // Antes de los exámenes de diciembre también se dieron el arte hispanomusulmán (UD 8) y el Quattrocento (parte de la UD 9)
    uds: [[1, 2], [2, 2], [3, 6], [4, 4], [5, 4], [6, 6], [7, 5], [8, 4], [9, 3]],
    examenes: [[[1, 2, 3], 'Examen T1-3 (Introducción, Prehistoria, Egipto y Clásico)'],
      [[4, 5], 'Examen T4-5 (Paleocristiano, Bizantino y Prerrománico)', { partes: [['PE · teoría', '2026-11-05'], ['PP · práctica', '2026-11-09']] }],
      [[6, 7, 8, 9], 'Examen T6-7 (Románico y Gótico)', { partes: [['PE · teoría', '2026-12-17'], ['PP · comentario', '2026-12-21']] }]]
  }
};
const fechaDe = (f, cl) => !f ? null : typeof f === 'string' ? f : f[cl.id.split(':').pop()] || null;

export function borrarSimulacion() {
  for (const col of ['sesiones', 'tareas', 'pruebas', 'calendario']) for (const r of M.all(col, r => r.sim)) M.borrar(col, r.id);
  for (const a of M.all('avance', a => a.sim)) M.borrar('avance', a.id);
  M.tocar();
}

// fechasExamen (opcional): { claseId: { 'Examen T1': '2026-10-16', … } } → sustituye a las del plan (p. ej. desde el calendario de Outlook)
export function simular(cursoId, hoy, fechasExamen = {}) {
  borrarSimulacion();
  const curso = M.get('cursos', cursoId);
  const inicio = '2026-09-15';  // inicio oficial de clases en ESO y Bachillerato
  for (const f of FESTIVOS_SUPUESTOS) M.put('calendario', { id: 'sim|' + f, fecha: f, tipo: 'festivo', nombre: 'No lectivo', sim: true }, { silencioso: true });
  const festivos = new Set(FESTIVOS_SUPUESTOS);
  const res = [];
  for (const cl of M.all('clases', c => c.curso === cursoId)) {
    const cod = M.get('materias', cl.materia)?.codigo, plan = PLAN[cod], cur = CU.curriculoDe(cl.materia);
    if (!plan) continue;
    const titulo = n => cur?.unidades?.find(u => u.n === n)?.titulo || `Unidad ${n}`;
    // huecos del horario desde el inicio hasta hoy (incluido)
    const franjas = M.all('horario', x => x.curso === cursoId && x.clase === cl.id);
    const huecos = [];
    for (let d = M.deIso(inicio); M.iso(d) <= hoy; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const f = M.iso(d); if (festivos.has(f)) continue;
      for (const x of franjas.filter(x => x.dia === M.DIAS[d.getDay()]).sort((a, b) => a.franja - b.franja)) huecos.push({ fecha: f, franja: x.franja });
    }
    const ocupado = new Array(huecos.length).fill(null);
    // 1) situaciones de aprendizaje en sus días
    for (const sa of plan.sa || []) {
      let k = 0;
      huecos.forEach((hu, i) => { if (k < sa.sesiones.length && hu.fecha >= sa.desde && hu.fecha <= sa.hasta && !ocupado[i]) ocupado[i] = { tipo: 'sa', sa, k: k++ }; });
    }
    // fijos (exámenes de mapas…) en su día
    for (const fx of plan.fijos || []) {
      const f = fechaDe(fx.fecha, cl); if (!f) continue;
      const i = huecos.findIndex((hu, j) => hu.fecha === f && !ocupado[j]); if (i >= 0) ocupado[i] = { tipo: 'fijo', fx };
    }
    // 2) secuencia de unidades y exámenes; los exámenes con fecha se anclan
    const seq = [];
    for (const [n, w] of plan.uds) {
      seq.push({ tipo: 'ud', n, w });
      const ex = plan.examenes.find(e => e[0].at(-1) === n);
      if (ex) {
        const op = { ...(ex[2] || {}) }; const real = fechasExamen[cl.id]?.[ex[1]]; if (real) { op.fecha = real; delete op.despues; delete op.partes; }
        if (op.partes) for (const [parte, f] of op.partes) seq.push({ tipo: 'ex', uds: ex[0], nombre: `${ex[1]} · ${parte}`, fecha: f });
        else seq.push({ tipo: 'ex', uds: ex[0], nombre: ex[1], fecha: fechaDe(op.fecha, cl), despues: op.despues });
      }
    }
    for (const s of seq.filter(s => s.tipo === 'ex' && (s.fecha || s.despues))) {
      const i = s.fecha ? huecos.findIndex((hu, j) => hu.fecha === s.fecha && !ocupado[j]) : huecos.findIndex((hu, j) => hu.fecha > s.despues && !ocupado[j]);
      if (i >= 0) { s.idx = i; ocupado[i] = { tipo: 'ex', s }; }
      else if (s.fecha && s.fecha > hoy) s.futuro = true;     // examen aún por hacer
    }
    // 3) reparte cada tramo entre anclas
    const libresEntre = (a, b) => { const out = []; for (let i = a + 1; i < b; i++) if (!ocupado[i]) out.push(i); return out; };
    let ini = -1, tramo = [];
    const cerrarTramo = fin => {
      const libres = libresEntre(ini, fin);
      const exs = tramo.filter(s => s.tipo === 'ex' && s.idx == null && !s.futuro), uds = tramo.filter(s => s.tipo === 'ud');
      const paraUds = Math.max(libres.length - exs.length, 0), wTot = uds.reduce((a, s) => a + s.w, 0) || 1;
      uds.forEach(s => { s.k = Math.floor(paraUds * s.w / wTot); s.r = paraUds * s.w / wTot - s.k; });
      let sobra = paraUds - uds.reduce((a, s) => a + s.k, 0);
      [...uds].sort((a, b) => b.r - a.r).forEach(s => { if (sobra > 0) { s.k++; sobra--; } });
      let p = 0;
      for (const s of tramo) {
        if (s.tipo === 'ex') { if (s.idx == null && !s.futuro && p < libres.length) ocupado[libres[p++]] = { tipo: 'ex', s }; continue; }
        for (let k = 1; k <= s.k && p < libres.length; k++) ocupado[libres[p++]] = { tipo: 'ud', s, k, de: s.k };
      }
    };
    for (const s of seq) {
      tramo.push(s);
      if (s.tipo === 'ex' && s.idx != null) { cerrarTramo(s.idx); ini = s.idx; tramo = []; }
    }
    cerrarTramo(huecos.length);
    // 4) escribe las sesiones
    const act = ACTIVIDADES[cod] || ['Actividades'];
    let nSes = 0, nAct = 0, ultimaUd = null;
    huecos.forEach((hu, i) => {
      const o = ocupado[i]; if (!o) return;
      if (M.all('sesiones', x => !x.sim && x.clase === cl.id && x.fecha === hu.fecha && String(x.franja) === String(hu.franja)).length) return;
      let ses;
      if (o.tipo === 'ud') {
        const { s, k, de } = o, sig = seq[seq.indexOf(s) + 1], sigEx = sig?.tipo === 'ex' ? { ...sig, nombre: sig.nombre.replace(/ · (PE|PP).*$/, '') } : null;
        const actividad = k === 1 ? 'Presentación y conocimientos previos' : (k === de && sigEx) ? 'Repaso y dudas para el examen' : act[nAct++ % act.length];
        ses = { hecho: `UD ${s.n}. ${titulo(s.n)} — sesión ${k} de ${de}\n💡 ${actividad} (propuesta)`, pendiente: k === de ? (sigEx ? sigEx.nombre : 'Empezar la siguiente unidad') : '', unidad: s.n };
        ultimaUd = s.n;
      } else if (o.tipo === 'fijo') {
        ses = { hecho: o.fx.nombre, pendiente: 'Corregir', unidad: o.fx.unidad };
      } else if (o.tipo === 'ex') {
        ses = { hecho: `📝 ${o.s.nombre}`, pendiente: 'Corregir y devolver el examen', unidad: o.s.uds.at(-1) };
      } else {
        ses = { hecho: `🗳️ SA «${o.sa.nombre}» (${o.k + 1}/${o.sa.sesiones.length})\n💡 ${o.sa.sesiones[o.k]} (propuesta)`, pendiente: '', unidad: o.sa.unidad };
      }
      M.put('sesiones', { id: `sim|${cl.id}|${hu.fecha}|${hu.franja}`, clase: cl.id, fecha: hu.fecha, franja: hu.franja, obs: '', sim: true, ...ses }, { silencioso: true });
      nSes++;
    });
    // 5) avance: unidades con examen hecho = hechas; la última trabajada sin examen = actual
    const hecho = s => ocupado.some(o => o?.tipo === 'ex' && o.s === s);
    const exs = seq.filter(s => s.tipo === 'ex');   // un examen en dos partes (PE + PP) cuenta cuando están las dos
    const exHechos = new Set(exs.filter(s => exs.filter(x => x.uds === s.uds).every(hecho)).flatMap(s => s.uds));
    if (ultimaUd == null || exHechos.has(ultimaUd)) { const pend = exs.find(s => !exHechos.has(s.uds[0]) && exs.filter(x => x.uds === s.uds).some(hecho)); if (pend) ultimaUd = pend.uds.at(-1); }
    const actual = ultimaUd != null && !exHechos.has(ultimaUd) ? ultimaUd : null;
    const iAct = actual != null ? plan.uds.findIndex(([n]) => n === actual) : -1;
    const hechas = plan.uds.map(([n]) => n).filter((n, i) => exHechos.has(n) || (iAct >= 0 && i < iAct));
    M.put('avance', { id: cl.id, hechas, actual, sim: true }, { silencioso: true });
    // 6) exámenes futuros (ya fijados) como prueba y tarea
    for (const s of seq.filter(s => s.futuro)) {
      M.put('pruebas', { id: `sim|${cl.id}|${s.fecha}`, clase: cl.id, ev: 1, tipo: 'examen', nombre: s.nombre, fecha: s.fecha, criterios: [], sim: true }, { silencioso: true });
      M.put('tareas', { id: `sim|t|${cl.id}|${s.fecha}`, clase: cl.id, texto: `📝 ${s.nombre}`, mandada: hoy, entrega: s.fecha, sim: true }, { silencioso: true });
    }
    res.push({ clase: cl.corto || cl.nombre, sesiones: nSes, huecos: huecos.length });
  }
  M.tocar();
  return res;
}
