// Simulación del 1.er trimestre: genera el diario de sesiones según el horario y la programación,
// con exámenes intercalados. Todo queda marcado como «sim» y se puede borrar de un golpe.
import * as M from './model.js';
import * as CU from './curriculo.js';

// Días no lectivos supuestos (calendario escolar CyL 2026-27 sin confirmar).
export const FESTIVOS_SUPUESTOS = ['2026-10-12', '2026-11-02', '2026-12-07', '2026-12-08'];

// Plan por materia: unidades del 1.er trimestre, peso en sesiones y exámenes.
const PLAN = {
  GEH: { uds: [[0, 3], [1, 9], [2, 10], [3, 10]], examenes: [[[0], 'Examen T0'], [[1], 'Examen T1'], [[2], 'Examen T2'], [[3], 'Examen T3']], enCurso: null },
  HMC: { uds: [[1, 5], [2, 8], [3, 7], [4, 8], [5, 7]], examenes: [[[1, 2], 'Examen T1-2 (Antiguo Régimen y Revoluciones)'], [[3, 4], 'Examen T3-4 (Rev. Industrial e Imperialismo)']], enCurso: 5 },
  HART: { uds: [[1, 2], [2, 2], [3, 6], [4, 4], [5, 4], [6, 6], [7, 5]], examenes: [[[1, 2, 3], 'Examen T1-3 (Introducción, Prehistoria, Egipto y Clásico)'], [[4, 5], 'Examen T4-5 (Paleocristiano, Bizantino y Prerrománico)']],
    futuro: { fecha: '2026-12-17', nombre: 'Examen T6-7 (Románico y Gótico)', uds: [6, 7] }, enCurso: null }
};

export function borrarSimulacion() {
  let n = 0;
  for (const col of ['sesiones', 'tareas', 'pruebas', 'calendario']) for (const r of M.all(col, r => r.sim)) { M.borrar(col, r.id); n++; }
  for (const a of M.all('avance', a => a.sim)) M.borrar('avance', a.id);
  M.tocar();
  return n;
}

export function simular(cursoId, hoy) {
  borrarSimulacion();
  const curso = M.get('cursos', cursoId);
  const inicio = curso?.inicio || '2026-09-14';
  for (const f of FESTIVOS_SUPUESTOS) M.put('calendario', { id: 'sim|' + f, fecha: f, tipo: 'festivo', nombre: 'No lectivo (supuesto)', sim: true }, { silencioso: true });
  const festivos = new Set(FESTIVOS_SUPUESTOS);
  const res = [];
  for (const cl of M.all('clases', c => c.curso === cursoId)) {
    const cod = M.get('materias', cl.materia)?.codigo, plan = PLAN[cod], cur = CU.curriculoDe(cl.materia);
    if (!plan) continue;
    const titulo = n => cur?.unidades?.find(u => u.n === n)?.titulo || `Unidad ${n}`;
    // huecos del horario desde el inicio hasta hoy
    const franjas = M.all('horario', x => x.curso === cursoId && x.clase === cl.id);
    const huecos = [];
    for (let d = M.deIso(inicio); M.iso(d) <= hoy; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const f = M.iso(d); if (festivos.has(f)) continue;
      for (const x of franjas.filter(x => x.dia === M.DIAS[d.getDay()]).sort((a, b) => a.franja - b.franja)) huecos.push({ fecha: f, franja: x.franja });
    }
    // secuencia: unidades (peso) y exámenes (1 sesión) detrás de su última unidad
    const seq = [];
    for (const [n, w] of plan.uds) {
      seq.push({ tipo: 'ud', n, w });
      const ex = plan.examenes.find(e => e[0].at(-1) === n); if (ex) seq.push({ tipo: 'ex', uds: ex[0], nombre: ex[1] });
    }
    const nEx = seq.filter(s => s.tipo === 'ex').length, libres = Math.max(huecos.length - nEx, 0);
    const wTot = plan.uds.reduce((a, [, w]) => a + w, 0);
    const uds = seq.filter(s => s.tipo === 'ud');
    uds.forEach(s => { s.k = Math.floor(libres * s.w / wTot); s.r = libres * s.w / wTot - s.k; });
    let sobra = libres - uds.reduce((a, s) => a + s.k, 0);
    [...uds].sort((a, b) => b.r - a.r).forEach(s => { if (sobra > 0) { s.k++; sobra--; } });
    let i = 0, nSes = 0;
    for (const [j, s] of seq.entries()) {
      const cuantas = s.tipo === 'ex' ? 1 : s.k;
      for (let k = 1; k <= cuantas && i < huecos.length; k++, i++) {
        const hu = huecos[i];
        if (M.all('sesiones', x => !x.sim && x.clase === cl.id && x.fecha === hu.fecha && String(x.franja) === String(hu.franja)).length) continue;
        const sig = seq[j + 1];
        const ses = s.tipo === 'ud'
          ? { hecho: `UD ${s.n}. ${titulo(s.n)} — sesión ${k} de ${cuantas}`, pendiente: k === cuantas ? (sig?.tipo === 'ex' ? `Repasar para el ${sig.nombre.toLowerCase()}` : `Empezar UD ${sig?.n ?? ''}`) : '', unidad: s.n }
          : { hecho: `📝 ${s.nombre}`, pendiente: 'Corregir y devolver el examen', unidad: s.uds.at(-1) };
        M.put('sesiones', { id: `sim|${cl.id}|${hu.fecha}|${hu.franja}`, clase: cl.id, fecha: hu.fecha, franja: hu.franja, obs: '', sim: true, ...ses }, { silencioso: true });
        nSes++;
      }
    }
    // avance
    const hechas = plan.uds.map(([n]) => n).filter(n => n !== plan.enCurso);
    M.put('avance', { id: cl.id, hechas, actual: plan.enCurso, sim: true }, { silencioso: true });
    // examen futuro (Arte: jueves)
    if (plan.futuro) {
      const fu = plan.futuro;
      M.put('pruebas', { id: `sim|${cl.id}|${fu.fecha}`, clase: cl.id, ev: 1, tipo: 'examen', nombre: fu.nombre, fecha: fu.fecha, criterios: [], sim: true }, { silencioso: true });
      M.put('tareas', { id: `sim|t|${cl.id}|${fu.fecha}`, clase: cl.id, texto: `📝 ${fu.nombre}`, mandada: hoy, entrega: fu.fecha, sim: true }, { silencioso: true });
    }
    res.push({ clase: cl.corto || cl.nombre, sesiones: nSes, huecos: huecos.length });
  }
  M.tocar();
  return res;
}
