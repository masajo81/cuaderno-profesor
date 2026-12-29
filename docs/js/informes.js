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
  return { al, ns, media: media(ns.map(x => x.n)), aprob: ns.filter(x => EV.aprueba(x.n)).length, n: ns.length };
}
const nombreCl = cl => cl.corto || cl.nombre;

export const tabsInformes = act => `<div class="tabs no-imprimir">${[['res', '📊 Resultados'], ['seg', '📈 Seguimiento del temario'], ['cal', '🗓️ Calendario del curso'], ['cmp', '📅 Comparar cursos'], ['doc', '🪞 Práctica docente']].map(([k, t]) => `<button class="${act === k ? 'on' : ''}" data-act="infIr" data-v="${k}">${t}</button>`).join('')}</div>`;
const tabsInf = () => tabsInformes(vistaInf);
function vInformes() {
  if (vistaInf === "cmp") return X.cabecera("📊 Informes · comparar cursos") + tabsInf() + vComparar();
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
  const bajo5 = rc.ns.filter(x => !EV.aprueba(x.n)).sort((a, b) => a.n - b.n);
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
      const porMat = mats.map(m => { const v = regs.map(r => r.notas[m]).filter(n => typeof n === 'number'); return { m, n: v.length, ap: v.filter(n => EV.aprueba(n)).length, media: media(v) }; }).filter(x => x.n).sort((a, b) => a.ap / a.n - b.ap / b.n);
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
  return X.cabecera('📊 Informes de resultados') + tabsInf() + evTabs + curso + clase + tut +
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

// ======================================================================
// Comparar cursos: misma materia en distintos cursos escolares (fechas de exámenes, ritmo del temario, resultados).
// Se calcula con el diario (unidad de cada sesión) y las fechas de las pruebas: no depende de lo guardado en Seguimiento.
// ======================================================================
let vistaInf = 'res', cmpMat = '', cmpGrupo = '';
const claveMat = m => `${m.codigo}|${m.nivel || ''}`;
const nomGrupos = cl => cl.grupos.map(g => M.get('grupos', g)?.nombre || '').join(' + ');
// semana lectiva: se cuenta desde el lunes de la semana del primer día de clase de ese curso
const inicioCurso = c => { const fs = M.all('sesiones', s => M.get('clases', s.clase)?.curso === c).map(s => s.fecha).sort(); return fs[0] || `${c.slice(0, 4)}-09-15`; };
function semanaDe(ini, f) { const i = M.deIso(ini); i.setDate(i.getDate() - ((i.getDay() + 6) % 7)); return Math.floor((M.deIso(f) - i) / 6048e5) + 1; }

function datosClase(cl, ini) {
  const ses = M.all('sesiones', s => s.clase === cl.id && s.unidad != null && s.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const uds = {};
  for (const s of ses) { const u = (uds[s.unidad] ||= { ini: s.fecha, fin: s.fecha, n: 0 }); u.fin = s.fecha; u.n++; }
  const ultima = ses.length ? semanaDe(ini, ses.at(-1).fecha) : 0, porSem = {};
  for (const s of ses) { const w = semanaDe(ini, s.fecha); porSem[w] = Math.max(porSem[w] ?? -1, Number(s.unidad)); }
  const ritmo = []; let u = null;
  for (let w = 1; w <= 42; w++) { if (porSem[w] != null) u = Math.max(u ?? 0, porSem[w]); ritmo.push(w <= ultima ? u : null); }
  const exams = M.all('pruebas', p => p.clase === cl.id && p.tipo === 'examen' && p.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(p => ({ p, sem: semanaDe(ini, p.fecha), ud: p.ud ?? [...ses].reverse().find(s => s.fecha <= p.fecha)?.unidad ?? null }));
  const res = [1, 2, 3].map(ev => { const r = resumenClase(cl, ev); if (r.n) return r;
    const h = M.all('historico', x => x.tipo === 'resultados' && x.curso === cl.curso && x.clase === cl.nombre && x.ev === ev)[0];
    return h ? { media: h.media, aprob: h.aprobados, n: h.n } : null; });
  return { uds, ritmo, exams, res, nSes: ses.length };
}

function vComparar() {
  const mats = M.all('materias', m => m.codigo !== 'TUT');
  const claves = new Map();
  for (const m of mats) { const cls = M.all('clases', c => c.materia === m.id && !c.tutoriaLectiva); if (!cls.length) continue;
    const k = claveMat(m), e = claves.get(k) || { nombre: `${m.nombre}${m.nivel ? ' · ' + (/^\d+$/.test(m.nivel) ? m.nivel + '.º' : m.nivel) + (m.etapa ? ' ' + m.etapa : '') : ''}`, cls: [] }; e.cls.push(...cls); claves.set(k, e); }
  if (!claves.size) return '<div class="card vacio">Sin clases para comparar.</div>';
  const keys = [...claves.keys()].sort((a, b) => claves.get(a).nombre.localeCompare(claves.get(b).nombre, 'es'));
  if (!claves.has(cmpMat)) cmpMat = keys[0];
  const E = claves.get(cmpMat);
  const grupos = [...new Set(E.cls.map(nomGrupos))].sort((a, b) => a.localeCompare(b, 'es'));
  if (cmpGrupo && !grupos.includes(cmpGrupo)) cmpGrupo = '';
  const cls = E.cls.filter(c => !cmpGrupo || nomGrupos(c) === cmpGrupo).sort((a, b) => a.curso.localeCompare(b.curso) || nomGrupos(a).localeCompare(nomGrupos(b), 'es')).slice(0, 8);
  const cursos = [...new Set(cls.map(c => c.curso))];
  const ini = Object.fromEntries(cursos.map(c => [c, inicioCurso(c)]));
  const S = cls.map(cl => ({ cl, nombre: `${cl.curso} · ${nomGrupos(cl)}`, d: datosClase(cl, ini[cl.curso]) }));
  const cur = CU.curriculoDe(cls.find(c => c.curso === X.cursoId())?.materia || cls.at(-1)?.materia);
  const titulo = n => { const u = cur?.unidades?.find(x => x.n == n); return `UD ${n}${u?.titulo ? '. ' + u.titulo : ''}`; };

  const selMat = `<div class="fila no-imprimir" style="flex-wrap:wrap;gap:8px"><label class="small"><b>Materia</b> <select data-cmp="mat">${keys.map(k => `<option value="${X.h(k)}" ${k === cmpMat ? 'selected' : ''}>${X.h(claves.get(k).nombre)} (${[...new Set(claves.get(k).cls.map(c => c.curso))].join(', ')})</option>`).join('')}</select></label></div>
    <div class="tabs mini no-imprimir">${[['', 'Todos los grupos'], ...grupos.map(g => [g, g])].map(([v, t]) => `<button class="${cmpGrupo === v ? 'on' : ''}" data-act="cmpGrupo" data-g="${X.h(v)}">${X.h(t)}</button>`).join('')}</div>`;
  const aviso = cursos.length < 2 ? `<div class="aviso small"><span>ℹ️ Por ahora solo hay datos de ${X.h(cursos[0])}. Cuando tengas el curso siguiente con la misma materia, aparecerá aquí al lado para comparar.</span></div>` : '';

  // ritmo del temario
  const maxW = Math.max(4, ...S.map(s => s.d.ritmo.findLastIndex(v => v != null) + 1));
  const maxU = Math.max(2, ...S.flatMap(s => s.d.ritmo.filter(v => v != null)));
  const top = maxU % 2 ? maxU + 1 : maxU;
  const ritmo = `<div class="card"><h2>📈 Ritmo del temario</h2><p class="muted small">Unidad en la que ibas cada semana lectiva (semana 1 = la del primer día de clase).</p>
    ${S.some(s => s.d.nSes) ? G.lineas({ cats: Array.from({ length: maxW }, (_, i) => 'S' + (i + 1)), series: S.map(s => ({ nombre: s.nombre, valores: s.d.ritmo.slice(0, maxW) })), min: 0, max: top, paso: 4, fmtEje: t => t ? 'UD ' + t : '', titulo: 'Ritmo del temario', alto: 240, ancho: 620 }) : '<p class="muted small">Aún no hay sesiones con unidad en el diario.</p>'}
    ${G.tablaDatos(['Semana', ...S.map(s => s.nombre)], Array.from({ length: maxW }, (_, i) => ['S' + (i + 1), ...S.map(s => s.d.ritmo[i] == null ? '' : 'UD ' + s.d.ritmo[i])]))}</div>`;

  // fechas de cada unidad
  const nUds = [...new Set(S.flatMap(s => Object.keys(s.d.uds).map(Number)))].sort((a, b) => a - b);
  const celdaUd = (u, i) => u ? `${X.fechaCorta(u.ini)} – ${X.fechaCorta(u.fin)} <span class="muted">(${u.n} ses.)</span>` : '—';
  const unidades = nUds.length ? `<div class="card" style="overflow-x:auto"><h2>📚 Cuándo diste cada unidad</h2>
    <table class="tabla"><thead><tr><th class="izq">Unidad</th>${S.map(s => `<th>${X.h(s.nombre)}</th>`).join('')}</tr></thead><tbody>
    ${nUds.map(n => `<tr><td class="izq">${X.h(titulo(n))}</td>${S.map(s => `<td class="small">${celdaUd(s.d.uds[n])}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="muted small">Fechas de la primera y la última sesión de cada unidad en el diario, y las sesiones que llevó.</p></div>` : '';

  // fechas de exámenes: se emparejan por la unidad que evalúan (si no se sabe, por el nombre)
  const clave = (x, ya) => { const b = x.ud != null ? 'UD' + x.ud : 'N' + x.p.nombre.trim().toLowerCase(); let k = b, i = 2; while (ya.has(k)) k = b + '#' + i++; ya.add(k); return k; };
  const filasEx = new Map();
  S.forEach((s, j) => { const ya = new Set(); for (const x of s.d.exams) { const k = clave(x, ya); const f = filasEx.get(k) || { k, ud: x.ud, xs: [], sem: [] }; f.xs[j] = x; f.sem.push(x.sem); filasEx.set(k, f); } });
  const filas = [...filasEx.values()].sort((a, b) => Math.min(...a.sem) - Math.min(...b.sem));
  const dos = S.length === 2;
  const examenes = filas.length ? `<div class="card" style="overflow-x:auto"><h2>📝 Fechas de los exámenes</h2>
    <table class="tabla"><thead><tr><th class="izq">Evalúa</th>${S.map(s => `<th>${X.h(s.nombre)}</th>`).join('')}${dos ? '<th>Diferencia</th>' : ''}</tr></thead><tbody>
    ${filas.map(f => { const xs = S.map((_, j) => f.xs[j]);
      const dif = dos && xs[0] && xs[1] ? xs[1].sem - xs[0].sem : null;
      return `<tr><td class="izq small">${f.ud != null ? X.h(titulo(f.ud)) : '—'}</td>${xs.map(x => `<td class="small">${x ? `<b>${X.h(x.p.nombre)}</b><br>${X.fechaCorta(x.p.fecha)} · semana ${x.sem}` : '—'}</td>`).join('')}${dos ? `<td>${dif == null ? '—' : dif === 0 ? 'misma semana' : `${dif > 0 ? '+' : '−'}${Math.abs(dif)} sem.`}</td>` : ''}</tr>`; }).join('')}
    </tbody></table><p class="muted small">Cada fila es un examen de la misma unidad (la última dada en el diario antes del examen).${dos ? ' «+2 sem.» = el segundo curso lo hizo dos semanas lectivas más tarde.' : ''}</p></div>` : '';

  // resultados
  const hayRes = S.some(s => s.d.res.some(Boolean));
  const resultados = hayRes ? `<div class="card"><h2>🎯 Resultados por evaluación</h2>
    <div class="rejilla graf2"><div><h3>Nota media</h3>${G.lineas({ cats: ['1.ª ev.', '2.ª ev.', '3.ª ev.'], series: S.map(s => ({ nombre: s.nombre, valores: s.d.res.map(r => r?.media ?? null) })), ref: 5, titulo: 'Nota media por evaluación', alto: 200 })}</div>
    <div><h3>% de aprobados</h3>${G.lineas({ cats: ['1.ª ev.', '2.ª ev.', '3.ª ev.'], series: S.map(s => ({ nombre: s.nombre, valores: s.d.res.map(r => r?.n ? 100 * r.aprob / r.n : null) })), min: 0, max: 100, unidad: ' %', titulo: '% de aprobados', alto: 200 })}</div></div>
    ${G.tablaDatos(['Clase', ...['1.ª', '2.ª', '3.ª'].flatMap(e => [e + ' media', e + ' % aprob.'])], S.map(s => [s.nombre, ...s.d.res.flatMap(r => [r?.media ?? '', r?.n ? Math.round(100 * r.aprob / r.n) : ''])]))}</div>` : '';

  return selMat + aviso + ritmo + examenes + unidades + resultados;
}
Object.assign(ACCIONES, {
  infVista({ v }) { vistaInf = v; X.pintar(); },
  infIr({ v }) { if (v === 'seg') location.hash = 'seguimiento'; else if (v === 'cal') location.hash = 'curso'; else if (v === 'doc') location.hash = 'practica'; else { vistaInf = v; if (location.hash === '#informes') X.pintar(); else location.hash = 'informes'; } },
  cmpGrupo({ g }) { cmpGrupo = g; X.pintar(); }
});
document.addEventListener('change', e => { if (e.target.matches?.('[data-cmp="mat"]')) { cmpMat = e.target.value; cmpGrupo = ''; X.pintar(); } });
