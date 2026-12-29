// Fase 7 · Informes con gráficos de resultados: visión del curso, cada clase, la tutoría y cada alumno.
// Se calcula todo en el dispositivo. Cada gráfico lleva su tabla de datos (accesible y exportable a Excel).
import * as M from './model.js';
import * as EV from './evaluacion.js';
import * as CU from './curriculo.js';
import * as COMP from './competencias.js';
import * as G from './graficos.js';

let X, claseInf = '', evInf = 0;   // 0 = final (curso)
const EVN = { 1: '1.ª ev.', 2: '2.ª ev.', 3: '3.ª ev.', 0: 'Final' };

export function instalar(ctx) {
  X = ctx;
  return { VISTAS: { informes: vInformes }, ACCIONES, FICHA: fichaAlumno };
}

const media = xs => { const v = xs.filter(n => n != null); return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null; };
const notaDe = (cl, a, ev) => ev ? EV.notaEval(cl.id, ev, a.id).nota : EV.notaFinal(cl.id, a.id);
const pct = (a, b) => b ? Math.round(100 * a / b) : null;
function resumenClase(cl, ev) {
  const al = X.alumnosClase(cl), ns = al.map(a => ({ a, n: notaDe(cl, a, ev) })).filter(x => x.n != null);
  return { al, ns, media: media(ns.map(x => x.n)), aprob: ns.filter(x => x.n >= 5).length, n: ns.length };
}
const nombreCl = cl => cl.corto || cl.nombre;

function vInformes() {
  const cls = X.clasesCurso().filter(c => !c.tutoriaLectiva);
  if (!cls.length) return X.cabecera('📊 Informes') + '<div class="card vacio">Carga primero el horario y las notas.</div>';
  const sel = cls.find(c => c.id === claseInf) || cls[0];
  const evTabs = `<div class="tabs mini no-imprimir">${[1, 2, 3, 0].map(e => `<button class="${evInf === e ? 'on' : ''}" data-act="infEv" data-e="${e}">${EVN[e]}</button>`).join('')}</div>`;

  // 1) Visión del curso
  const evs = [1, 2, 3];
  const series = cls.slice(0, 8).map(cl => ({ nombre: nombreCl(cl), valores: evs.map(e => resumenClase(cl, e).media) }));
  const hayEv = series.some(s => s.valores.some(v => v != null));
  const R = cls.map(cl => ({ cl, r: resumenClase(cl, evInf) }));
  const curso = `<div class="card"><h2>🏫 Visión del curso</h2>
    <div class="rejilla graf2">
      <div><h3>Media de cada clase por evaluación</h3>${hayEv ? G.lineas({ cats: evs.map(e => EVN[e]), series, ref: 5, titulo: 'Media por evaluación' }) : '<p class="muted small">Aún sin notas de evaluación.</p>'}
        ${G.tablaDatos(['Clase', ...evs.map(e => EVN[e])], series.map(s => [s.nombre, ...s.valores]))}</div>
      <div><h3>% de aprobados · ${EVN[evInf]}</h3>${G.barrasH({ items: R.map(({ cl, r }) => ({ label: nombreCl(cl), v: pct(r.aprob, r.n), tip: `${nombreCl(cl)}: ${r.aprob} de ${r.n} aprueban` })), max: 100, unidad: ' %', dec: 0, titulo: '% de aprobados' })}
        ${G.tablaDatos(['Clase', 'Con nota', 'Aprueban', '% aprobados', 'Media'], R.map(({ cl, r }) => [nombreCl(cl), r.n, r.aprob, pct(r.aprob, r.n) ?? '', r.media]))}</div>
    </div></div>`;

  // 2) Clase seleccionada
  const filtro = `<div class="tabs mini no-imprimir">${cls.map(c => `<button class="${sel.id === c.id ? 'on' : ''}" data-act="infClase" data-c="${c.id}">${X.h(nombreCl(c))}</button>`).join('')}</div>`;
  const rc = resumenClase(sel, evInf);
  const dist = { IN: 0, SU: 0, BI: 0, NT: 0, SB: 0 }; rc.ns.forEach(x => dist[EV.CALIF(x.n)]++);
  const NOM = { IN: 'Insuficiente', SU: 'Suficiente', BI: 'Bien', NT: 'Notable', SB: 'Sobresaliente' };
  // media por criterio
  const cur = CU.curriculoDe(sel.materia);
  let crit = [];
  if (cur?.criterios?.length) {
    const ds = rc.al.map(a => COMP.desglose(sel, a.id, evInf || null)).filter(Boolean);
    crit = cur.criterios.map(c => ({ c, v: media(ds.map(d => d.crit.find(x => x.id === c.id)?.nota ?? null)) }));
  }
  // evolución prueba a prueba (media del grupo, sobre 10)
  const pruebas = EV.pruebasDe(sel.id, evInf || null).filter(p => p.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const evo = pruebas.map(p => ({ p, v: media(rc.al.map(a => { const c = EV.calif(p.id, a.id); return c ? EV.valor(c) : null; })) })).filter(x => x.v != null);
  const bajo5 = rc.ns.filter(x => x.n < 5).sort((a, b) => a.n - b.n);
  const clase = `${filtro}<div class="card"><h2>📚 ${X.h(sel.nombre)} · ${EVN[evInf]}</h2>
    <div class="rejilla kpis"><div><b>${X.fmt(rc.media)}</b><span>nota media</span></div><div><b>${pct(rc.aprob, rc.n) ?? '—'}${rc.n ? ' %' : ''}</b><span>aprueban (${rc.aprob} de ${rc.n})</span></div><div><b>${bajo5.length}</b><span>suspenden</span></div><div><b>${rc.al.length}</b><span>alumnos</span></div></div>
    <div class="rejilla graf2">
      <div><h3>Distribución de calificaciones</h3>${rc.n ? G.barras({ cats: Object.keys(dist).map(k => ({ label: k, v: dist[k], tip: `${NOM[k]}: ${dist[k]} alumnos` })), titulo: 'Distribución de calificaciones' }) : '<p class="muted small">Sin notas.</p>'}
        ${G.tablaDatos(['Calificación', 'Alumnos'], Object.keys(dist).map(k => [NOM[k], dist[k]]))}</div>
      <div><h3>Media del grupo en cada prueba</h3>${evo.length >= 2 ? G.lineas({ cats: evo.map(x => x.p.nombre.length > 12 ? x.p.nombre.slice(0, 11) + '…' : x.p.nombre), series: [{ nombre: 'Media', valores: evo.map(x => x.v) }], ref: 5, titulo: 'Media por prueba' }) : '<p class="muted small">Hacen falta al menos dos pruebas con fecha y notas.</p>'}
        ${G.tablaDatos(['Prueba', 'Fecha', 'Media'], evo.map(x => [x.p.nombre, X.fechaCorta(x.p.fecha), x.v]))}</div>
    </div>
    ${crit.length ? `<h3>Media por criterio de evaluación</h3>${G.barrasH({ items: crit.map(x => ({ label: x.c.id, v: x.v, tip: `${x.c.id} · ${x.c.texto || ''}`.slice(0, 220) + `: ${x.v == null ? 'sin evaluar' : String(x.v.toFixed(2)).replace('.', ',')}` })), ref: 5, titulo: 'Media por criterio' })}
      ${G.tablaDatos(['Criterio', 'Descripción', 'Media'], crit.map(x => [x.c.id, x.c.texto || '', x.v]))}<p class="muted small">La línea marca el 5. Los criterios sin barra aún no tienen notas.</p>` : ''}
    ${bajo5.length ? `<h3>Alumnado con la nota por debajo de 5</h3><p class="small">${bajo5.map(x => `<span class="chip enlace" data-href="alumno/${encodeURIComponent(x.a.id)}">${X.h(X.nombreAl(x.a))} · ${X.fmt(x.n)}</span>`).join(' ')}</p>` : ''}
  </div>`;

  // 3) Tutoría (actas importadas)
  const g = X.gruposCurso().find(g => g.tutoria);
  let tut = '';
  if (g) {
    const al = X.alumnosDe(g.id);
    const evT = evInf || [4, 3, 2, 1].find(e => al.some(a => M.get('tut_evals', `${a.id}|ev${e}`)?.notas)) || 1;
    const regs = al.map(a => M.get('tut_evals', `${a.id}|ev${evT}`)).filter(r => r?.notas);
    if (regs.length) {
      const mats = [...new Set(regs.flatMap(r => Object.keys(r.notas)))];
      const porMat = mats.map(m => { const v = regs.map(r => r.notas[m]).filter(n => typeof n === 'number'); return { m, n: v.length, ap: v.filter(n => n >= 5).length, media: media(v) }; }).filter(x => x.n).sort((a, b) => a.ap / a.n - b.ap / b.n);
      const sus = [0, 1, 2, 3, 4].map(k => ({ label: k === 4 ? '4+' : String(k), v: regs.filter(r => k === 4 ? r.suspensas >= 4 : r.suspensas === k).length }));
      const evoG = [1, 2, 3].map(e => media(al.map(a => M.get('tut_evals', `${a.id}|ev${e}`)?.media ?? null)));
      tut = `<div class="card"><h2>🎓 Tutoría · ${X.h(g.nombre)} · ${evT === 4 ? 'Final' : evT + '.ª evaluación'} (acta)</h2>
        <div class="rejilla graf2">
          <div><h3>% de aprobados por materia</h3>${G.barrasH({ items: porMat.map(x => ({ label: x.m, v: pct(x.ap, x.n), tip: `${x.m}: ${x.ap} de ${x.n} aprueban · media ${x.media.toFixed(2).replace('.', ',')}` })), max: 100, unidad: ' %', dec: 0, titulo: '% de aprobados por materia' })}
            ${G.tablaDatos(['Materia', 'Alumnos', 'Aprueban', '% aprobados', 'Media'], porMat.map(x => [x.m, x.n, x.ap, pct(x.ap, x.n), x.media]))}</div>
          <div><h3>Alumnado según materias suspensas</h3>${G.barras({ cats: sus, titulo: 'Materias suspensas' })}
            ${G.tablaDatos(['Suspensas', 'Alumnos'], sus.map(s => [s.label, s.v]))}
            ${evoG.filter(v => v != null).length >= 2 ? `<h3>Media del grupo por evaluación</h3>${G.lineas({ cats: ['1.ª', '2.ª', '3.ª'], series: [{ nombre: 'Media del grupo', valores: evoG }], ref: 5, alto: 170, titulo: 'Media del grupo' })}` : ''}</div>
        </div><p class="muted small">Datos del acta de Stilus importada en Tutoría › Evaluaciones (sin Religión en la media).</p></div>`;
    }
  }
  return X.cabecera('📊 Informes de resultados') + evTabs + curso + clase + tut +
    '<p class="muted small">Pasa el ratón por las barras y los puntos para ver el dato. «Ver los datos» abre la tabla de cada gráfico. Descarga con ⬇ PDF o ⬇ Excel.</p>';
}

// Gráfico en la ficha del alumno: su nota en cada prueba frente a la media del grupo
function fichaAlumno(a) {
  const out = [];
  for (const cl of X.clasesDeAlumno(a)) {
    const al = X.alumnosClase(cl);
    const ps = EV.pruebasDe(cl.id).filter(p => p.fecha && EV.calif(p.id, a.id)).sort((x, y) => x.fecha.localeCompare(y.fecha));
    if (ps.length < 2) continue;
    const suya = ps.map(p => EV.valor(EV.calif(p.id, a.id)));
    const grupo = ps.map(p => media(al.map(b => { const c = EV.calif(p.id, b.id); return c ? EV.valor(c) : null; })));
    out.push(`<div><h3>${X.h(cl.corto || cl.nombre)}</h3>${G.lineas({ cats: ps.map(p => p.nombre.length > 10 ? p.nombre.slice(0, 9) + '…' : p.nombre), series: [{ nombre: 'Su nota', valores: suya }, { nombre: 'Media grupo', valores: grupo }], ref: 5, alto: 190, titulo: 'Evolución de notas' })}</div>`);
  }
  return out.length ? `<div class="card"><h2>📈 Evolución de sus notas</h2><div class="rejilla graf2">${out.join('')}</div></div>` : '';
}

const ACCIONES = {
  infClase({ c }) { claseInf = c; X.pintar(); },
  infEv({ e }) { evInf = Number(e); X.pintar(); }
};
