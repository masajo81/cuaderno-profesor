// Evaluación de la práctica docente (por clase y trimestre, con los datos del cuaderno ya puestos)
// y materias pendientes de cursos anteriores (plan de recuperación, pruebas, entregas y estado).
import * as M from './model.js';
import { cursoId } from './estado.js';
import { cabeceraDoc } from './centro.js';
import * as EV from './evaluacion.js';
import * as CU from './curriculo.js';
import * as CAL from './calendario.js';
import * as SEG from './seguimiento.js';
import * as G from './graficos.js';

let X, trimPD = null;
export function instalar(ctx) {
  X = ctx;
  fichaPendientes.pestana = '';
  return { VISTAS: { practica: vPractica, pendientes: vPendientes, pendplan: vPlanPend }, SECCION: { practica: 'informes', pendientes: 'clases', pendplan: 'clases' },
    ACCIONES, FICHA: fichaPendientes, avisosHoy, tarjetaClases };
}
const hoy = () => M.iso(new Date());
const media = xs => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
const pct = (a, b) => b ? Math.round(a * 100 / b) : null;
const cabDoc = (tit, sub) => `${cabeceraDoc(sub)}<h2 class="acta-tit">${tit}</h2>`;

// =====================================================================
// 1. EVALUACIÓN DE LA PRÁCTICA DOCENTE
// =====================================================================
export const INDICADORES = [
  ['Planificación', ['La programación se ajusta al tiempo real disponible', 'La secuencia de unidades y situaciones de aprendizaje ha sido adecuada', 'He preparado con antelación materiales y recursos']],
  ['Metodología', ['Uso metodologías activas (cooperativo, proyectos, aprendizaje basado en problemas, gamificación)', 'Integro recursos digitales y explicaciones visuales (mapas, imágenes, líneas del tiempo)', 'Las actividades conectan con el entorno y los intereses del alumnado']],
  ['Evaluación', ['Los instrumentos son variados y coherentes con los criterios de evaluación', 'El alumnado conoce los criterios de calificación desde el inicio', 'Devuelvo las pruebas corregidas a tiempo y con comentarios']],
  ['Atención a la diversidad', ['Las medidas aplicadas han sido adecuadas y se han revisado', 'Adapto actividades y tiempos a los distintos ritmos']],
  ['Clima de aula', ['El clima de aula favorece el aprendizaje', 'La participación del alumnado ha sido adecuada']],
  ['Coordinación', ['Me he coordinado con el departamento y el equipo docente', 'He informado a las familias cuando ha sido necesario']]
];
const ESCALA = { 1: 'Poco', 2: 'Regular', 3: 'Bastante', 4: 'Mucho' };
const pdId = (cl, ev) => `${cl}|${ev}`;
const trimActual = () => [...CAL.TRIM].reverse().find(t => hoy() >= t.ini)?.n || 1;   // en vacaciones, el que acaba de terminar

// Datos del cuaderno para una clase en un trimestre
export function datosPD(cl, ev) {
  const T = CAL.TRIM[ev - 1], hasta = hoy() < T.fin ? hoy() : T.fin, al = X.alumnosClase(cl);
  const cur = CU.curriculoDe(cl.materia), hechas = new Set((CU.avanceDe(cl.id).hechas || []).map(Number));
  const udsTrim = (cur?.unidades || []).filter(u => Number(u.trimestre) === ev);
  const udsDadas = udsTrim.filter(u => hechas.has(Number(u.n)));
  let marcha = null; try { marcha = hoy() >= T.ini ? SEG.marcha(cl, hasta) : null; } catch { marcha = null; }
  const ns = al.map(a => EV.notaEval(cl.id, ev, a.id).nota).filter(n => n != null);
  const nsPrev = ev > 1 ? al.map(a => EV.notaEval(cl.id, ev - 1, a.id).nota).filter(n => n != null) : [];
  const ses = M.all('sesiones', s => s.clase === cl.id && s.fecha >= T.ini && s.fecha <= T.fin && !s.sim);
  const conLista = ses.filter(s => s.asis), huecos = conLista.length * al.filter(a => !a.noAcude).length;
  const faltas = conLista.reduce((n, s) => n + al.filter(a => !a.noAcude && (s.asis[a.id] === 'F' || s.asis[a.id] === 'J')).length, 0);
  const pruebas = EV.pruebasDe(cl.id, ev), porTipo = {}; for (const p of pruebas) porTipo[p.tipo] = (porTipo[p.tipo] || 0) + 1;
  const div = M.all('diversidad', d => al.some(a => a.id === d.id)).flatMap(d => (d.medidas || []).filter(m => !m.clase || m.clase === cl.id));
  const d = {
    al: al.length, udsTrim: udsTrim.length, udsDadas: udsDadas.length, pendientesUd: udsTrim.filter(u => !hechas.has(Number(u.n))).map(u => u.n),
    desfase: marcha?.dif ?? null, sesiones: ses.length, media: media(ns), aprob: pct(ns.filter(n => EV.aprueba(n)).length, ns.length), nNotas: ns.length,
    mediaPrev: media(nsPrev), aprobPrev: pct(nsPrev.filter(n => EV.aprueba(n)).length, nsPrev.length), asistencia: huecos ? 100 - pct(faltas, huecos) : null,
    pruebas: pruebas.length, porTipo, medidas: div.length, medidasEficaces: div.filter(m => m.valoracion === 'eficaz').length, medidasSinValorar: div.filter(m => !m.valoracion).length,
    dist: ['IN', 'SU', 'BI', 'NT', 'SB'].map(k => ({ label: k, v: ns.filter(n => EV.CALIF(n) === k).length }))
  };
  // Observaciones automáticas (sirven de punto de partida para «dificultades» y «propuestas de mejora»)
  const obs = [];
  if (d.desfase != null && d.desfase >= 3) obs.push(`Voy ${d.desfase} sesiones por detrás de lo programado: revisar la temporalización.`);
  if (d.desfase != null && d.desfase <= -3) obs.push(`Voy ${-d.desfase} sesiones por delante: posible ampliación o refuerzo.`);
  if (d.pendientesUd.length && hoy() > T.fin) obs.push(d.pendientesUd.length === 1 ? `Quedó sin dar la unidad ${d.pendientesUd[0]}, prevista en el trimestre.` : `Quedaron sin dar las unidades ${d.pendientesUd.join(", ")}, previstas en el trimestre.`);
  if (d.aprob != null && d.aprob < 60) obs.push(`Aprueba el ${d.aprob} % del grupo: revisar metodología, refuerzo y tipo de pruebas.`);
  if (d.aprob != null && d.aprobPrev != null && d.aprob - d.aprobPrev <= -15) obs.push(`El porcentaje de aprobados baja ${d.aprobPrev - d.aprob} puntos respecto al trimestre anterior.`);
  if (d.asistencia != null && d.asistencia < 90) obs.push(`Asistencia media del ${d.asistencia} %: coordinar con tutoría.`);
  if (Object.keys(d.porTipo).length === 1 && d.pruebas) obs.push('Solo se ha usado un tipo de instrumento: conviene variarlos.');
  if (d.medidasSinValorar) obs.push(`${d.medidasSinValorar} medidas de atención a la diversidad sin valorar.`);
  d.obs = obs;
  return d;
}

function vPractica(clId, evS) {
  if (clId) return vInformePD(clId, Number(evS));
  const ev = trimPD || trimActual(), cls = X.clasesCurso().filter(c => !c.tutoriaLectiva);
  const filas = cls.map(cl => ({ cl, d: datosPD(cl, ev), r: M.get('practica', pdId(cl.id, ev)) }));
  const valMedia = r => { const vs = Object.values(r?.valores || {}).map(Number).filter(Boolean); return vs.length ? media(vs) : null; };
  return X.cabecera('📊 Informes · práctica docente') + X.tabsInf('doc') + `
  <div class="tabs mini no-imprimir">${[1, 2, 3].map(e => `<button class="${ev === e ? 'on' : ''}" data-act="pdTrim" data-e="${e}">${e}.º trimestre</button>`).join('')}</div>
  <div class="card"><h2>🪞 Evaluación de la práctica docente · ${ev}.º trimestre</h2>
    <p class="small">Los datos salen del cuaderno: temario, resultados, asistencia, instrumentos y diversidad. Tú completas la autoevaluación y las propuestas de mejora.</p>
    <div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Clase</th><th>Unidades</th><th>Desfase</th><th>Media</th><th>Aprobados</th><th>Asistencia</th><th>Autoevaluación</th><th></th></tr></thead><tbody>
    ${filas.map(({ cl, d, r }) => `<tr class="enlace" data-href="practica/${encodeURIComponent(cl.id)}/${ev}"><td class="izq">${X.h(cl.nombre)}</td><td>${d.udsTrim ? `${d.udsDadas} de ${d.udsTrim}` : '—'}</td>
      <td class="${d.desfase >= 3 ? 'n-f' : ''}">${d.desfase == null ? '—' : d.desfase > 0 ? `${d.desfase} detrás` : d.desfase < 0 ? `${-d.desfase} delante` : 'al día'}</td>
      <td class="${X.clsNota(d.media)}">${X.fmt(d.media)}</td><td>${d.aprob == null ? '—' : d.aprob + ' %'}</td><td>${d.asistencia == null ? '—' : d.asistencia + ' %'}</td>
      <td>${r ? `<span class="chip est-j">hecha · ${X.fmt(valMedia(r))} / 4</span>` : '<span class="chip">pendiente</span>'}</td><td>›</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

function vInformePD(clId, ev) {
  const cl = M.get('clases', clId); if (!cl) return X.cabecera('Clase no encontrada', '', '#practica');
  const d = datosPD(cl, ev), r = M.get('practica', pdId(cl.id, ev)) || {}, prev = ev > 1 ? M.get('practica', pdId(cl.id, ev - 1)) : null;
  const mat = M.get('materias', cl.materia);
  const fila = (k, v) => `<tr><td class="izq">${k}</td><td><b>${v}</b></td></tr>`;
  let i = 0;
  return X.cabecera('🪞 Práctica docente', `<button class="btn mini no-imprimir" data-act="pdEditar" data-clase="${cl.id}" data-e="${ev}">✏️ ${r.valores ? 'Editar' : 'Rellenar'} autoevaluación</button>`, '#practica') + `
  <div class="card acta-reu">
    ${cabDoc('EVALUACIÓN DE LA PRÁCTICA DOCENTE', `${ev}.º trimestre`)}
    <p><b>Materia:</b> ${X.h(mat?.nombre || '')} · <b>Grupo(s):</b> ${X.h(cl.grupos.map(g => M.get('grupos', g)?.nombre).join(' + '))} · <b>Fecha:</b> ${X.fechaCorta(r.fecha || hoy())}</p>
    <h3>1. Datos del trimestre</h3>
    <div class="rejilla graf2"><table class="tabla"><tbody>
      ${fila('Unidades previstas / dadas', d.udsTrim ? `${d.udsTrim} / ${d.udsDadas}` : '—')}
      ${fila('Desfase con lo programado', d.desfase == null ? '—' : d.desfase > 0 ? `${d.desfase} sesiones por detrás` : d.desfase < 0 ? `${-d.desfase} por delante` : 'al día')}
      ${fila('Sesiones anotadas en el diario', d.sesiones)}
      ${fila('Pruebas e instrumentos', d.pruebas ? `${d.pruebas} (${Object.entries(d.porTipo).map(([t, n]) => `${(EV.TIPOS[t] || t).split(' (')[0].toLowerCase()} ${n}`).join(', ')})` : '—')}
      ${fila('Nota media', `${X.fmt(d.media)}${d.mediaPrev != null ? ` <span class="muted small">(antes ${X.fmt(d.mediaPrev)})</span>` : ''}`)}
      ${fila('Aprobados', d.aprob == null ? '—' : `${d.aprob} %${d.aprobPrev != null ? ` <span class="muted small">(antes ${d.aprobPrev} %)</span>` : ''}`)}
      ${fila('Asistencia media', d.asistencia == null ? '—' : d.asistencia + ' %')}
      ${fila('Medidas de diversidad', d.medidas ? `${d.medidas} (${d.medidasEficaces} eficaces)` : 'ninguna registrada')}
    </tbody></table><div>${d.nNotas ? G.barras({ cats: d.dist, titulo: 'Calificaciones del trimestre' }) : ''}</div></div>
    ${d.obs.length ? `<p class="small"><b>Lo que señalan los datos:</b></p><ul class="small">${d.obs.map(o => `<li>${X.h(o)}</li>`).join('')}</ul>` : ''}
    <h3>2. Autoevaluación</h3>
    ${r.valores ? `<table class="tabla"><thead><tr><th class="izq">Indicador</th><th>Valoración</th></tr></thead><tbody>
      ${INDICADORES.map(([g, its]) => `<tr><td colspan="2" class="izq"><b>${g}</b></td></tr>` + its.map(t => { const v = r.valores[i++]; return `<tr><td class="izq small">${X.h(t)}</td><td>${v ? `${v} · ${ESCALA[v]}` : '—'}</td></tr>`; }).join('')).join('')}
      </tbody></table>` : '<p class="small muted">Sin rellenar. Pulsa «✏️ Rellenar autoevaluación».</p>'}
    ${prev?.mejoras ? `<h3>3. Revisión de las propuestas del trimestre anterior</h3><p class="small">${X.br(prev.mejoras)}</p><p class="small"><b>Grado de cumplimiento:</b> ${X.h({ si: 'Cumplidas', parte: 'En parte', no: 'No cumplidas' }[r.revPrev] || 'sin valorar')}</p>` : ''}
    <h3>${prev?.mejoras ? 4 : 3}. Logros y dificultades</h3>
    <p class="small"><b>Logros:</b> ${r.logros ? X.br(r.logros) : '—'}</p><p class="small"><b>Dificultades:</b> ${r.dificultades ? X.br(r.dificultades) : '—'}</p>
    <h3>${prev?.mejoras ? 5 : 4}. Propuestas de mejora</h3><p class="small">${r.mejoras ? X.br(r.mejoras) : '—'}</p>
    <div class="firmas-inf"><div>Fdo.: el profesor / la profesora</div></div>
  </div>`;
}

// =====================================================================
// 2. MATERIAS PENDIENTES
// =====================================================================
const ESTADO = { curso: 'En recuperación', superada: 'Superada', no: 'No superada' };
const ESTADO_CLS = { curso: '', superada: 'est-j', no: 'alerta' };
const pendDe = alId => M.all('pendientes', p => p.alumno === alId);
// Alumno de la pendiente: uno de mis grupos o uno al que no doy clase (solo nombre y grupo)
const alPend = p => p.alumno ? M.get('alumnos', p.alumno) : (p.libreNombre ? { id: '', nombre: p.libreNombre, apellidos: p.libreApellidos || '', libre: true, grupoTxt: p.libreGrupo || '' } : null);
const grupoAl = a => a.libre ? a.grupoTxt : (M.get('grupos', a.grupo)?.nombre || '');
const nomAl = a => a.libre ? `<span title="No le doy clase">${X.h(X.nombreAl(a))}</span>` : `<span class="enlace" data-href="alumno/${encodeURIComponent(a.id)}">${X.h(X.nombreAl(a))}</span>`;
const alumnosCurso = () => X.gruposCurso().flatMap(g => X.alumnosDe(g.id).map(a => ({ ...a, g: g.nombre })));
// Nota automática de una pendiente. Con partes («1.ª parte», «2.ª parte» en el nombre): en cada parte,
// prueba con su % (60 por defecto, editable) y actividades el resto;
// si falta una, cuenta la que hay. La final es la media de las partes.
// Una prueba sin parte (la de todo el curso, en mayo, o la extraordinaria) sustituye a las partes. Sin partes: media.
export const PESO_PRUEBA_PEND = 60;   // por defecto; cada pendiente puede tener el suyo (p.pesoPrueba)
const numNota = v => { const n = Number(String(v ?? '').trim().replace(',', '.')); return String(v ?? '').trim() !== '' && !isNaN(n) ? n : null; };
export function mediaPend(p) {
  const w = Math.min(100, Math.max(0, Number(p.pesoPrueba ?? PESO_PRUEBA_PEND) || 0)) / 100;
  const fs = (p.fechas || []).map(f => ({ ...f, n: numNota(f.nota), parte: (String(f.nombre || '').match(/(\d+)\s*\.?\s*[ªa]?\s*parte/i) || [])[1] })).filter(f => f.n != null);
  if (!fs.length) return null;
  if (!fs.some(f => f.parte)) return media(fs.map(f => f.n));
  const partes = {};
  const glob = fs.filter(f => !f.parte && f.tipo === 'examen');   // prueba de todo el curso (mayo) o extraordinaria: manda la última
  if (glob.length) return glob[glob.length - 1].n;
  for (const f of fs.filter(f => f.parte)) (partes[f.parte] ||= []).push(f);
  const notas = Object.values(partes).map(xs => {
    const ex = media(xs.filter(f => f.tipo === 'examen').map(f => f.n)), ac = media(xs.filter(f => f.tipo !== 'examen').map(f => f.n));
    return ex != null && ac != null ? ex * w + ac * (1 - w) : (ex ?? ac);
  });
  return Math.round(media(notas) * 100) / 100;
}
const notaPend = p => String(p.notaFinal ?? '').trim() !== '' ? Number(String(p.notaFinal).replace(',', '.')) : mediaPend(p);

function tarjetaClases() {
  const ps = M.all('pendientes'); if (!ps.length) return `<div class="card"><div class="fila"><h2>📌 Materias pendientes</h2><button class="btn mini sec no" data-href="pendientes">Abrir</button></div><p class="small muted">Alumnado con materias de cursos anteriores: plan de recuperación, pruebas y estado.</p></div>`;
  const en = ps.filter(p => (p.estado || 'curso') === 'curso').length;
  return `<div class="card enlace" data-href="pendientes"><div class="fila"><h2>📌 Materias pendientes</h2><span class="chip">${en} en recuperación</span><span class="chip est-j">${ps.filter(p => p.estado === 'superada').length} superadas</span></div></div>`;
}

function vPendientes() {
  const ps = M.all('pendientes').map(p => ({ p, a: alPend(p) })).filter(x => x.a).sort((x, y) => (x.p.estado || 'curso').localeCompare(y.p.estado || 'curso') || X.nombreAl(x.a).localeCompare(X.nombreAl(y.a), 'es'));
  const prox = ps.flatMap(x => (x.p.fechas || []).filter(f => f.fecha >= hoy()).map(f => ({ ...x, f }))).sort((a, b) => a.f.fecha.localeCompare(b.f.fecha)).slice(0, 6);
  return X.cabecera('📌 Materias pendientes', `<button class="btn mini" data-act="pendEditar">+ Añadir</button>`, '#clases') + `
  ${prox.length ? `<div class="card"><h2>📅 Próximas fechas</h2><ul class="lista">${prox.map(x => `<li><span class="small" style="width:96px">${X.fechaCorta(x.f.fecha)}</span><span class="nom">${X.h(X.nombreAl(x.a))} · ${X.h(x.f.nombre || (x.f.tipo === 'examen' ? 'Examen' : 'Entrega'))} <span class="muted small">${X.h(x.p.materia)}</span></span></li>`).join('')}</ul></div>` : ''}
  <div class="card">${ps.length ? `<div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th class="izq">Materia pendiente</th><th class="izq">Responsable</th><th>Pruebas</th><th>Nota</th><th>Estado</th><th></th></tr></thead><tbody>
    ${ps.map(({ p, a }) => { const n = notaPend(p); return `<tr><td class="izq">${nomAl(a)} <span class="muted small">${X.h(grupoAl(a))}${a.libre ? ' · no le doy clase' : ''}</span></td>
      <td class="izq small">${X.h(p.materia)}</td><td class="izq small">${p.responsable === 'otro' ? X.h(p.profesor || 'Otro profesor/a') : 'Yo'}</td>
      <td class="small">${(p.fechas || []).filter(f => f.nota !== '' && f.nota != null).length} de ${(p.fechas || []).length}</td><td class="${X.clsNota(n)}">${X.fmt(n)}</td>
      <td><span class="chip ${ESTADO_CLS[p.estado || 'curso']}">${ESTADO[p.estado || 'curso']}</span>${p.informada ? ' <span title="Familia informada">👪✔</span>' : ''}</td>
      <td class="no-imprimir"><button class="btn mini sec no" data-href="pendplan/${p.id}">📄 Plan</button> <button class="icono no" data-act="pendEditar" data-id="${p.id}">✏️</button></td></tr>`; }).join('')}
    </tbody></table></div>` : '<div class="vacio">No hay materias pendientes registradas.<br><br><button class="btn" data-act="pendEditar">+ Añadir</button></div>'}
    <p class="muted small">Cada alumno con pendiente tiene un plan de recuperación (📄) para entregar a la familia. Nota final: la que pongas o, si no, la automática (en cada parte, la prueba con su % —60 por defecto— y las actividades el resto; después, media de las partes; una prueba de todo el curso las sustituye).</p></div>`;
}

function vPlanPend(id) {
  const p = M.get('pendientes', id), a = p && alPend(p); if (!a) return X.cabecera('No encontrado', '', '#pendientes');
  const n = notaPend(p);
  return X.cabecera('📄 Plan de recuperación', `<button class="btn mini sec no-imprimir" data-act="pendEditar" data-id="${p.id}">✏️ Editar</button>`, '#pendientes') + `
  <div class="card acta-reu">${cabDoc('PLAN DE RECUPERACIÓN DE MATERIA PENDIENTE', X.h(p.materia))}
    <p><b>Alumno/a:</b> ${X.h(X.nombreAl(a))} · <b>Grupo actual:</b> ${X.h(grupoAl(a))} · <b>Materia pendiente:</b> ${X.h(p.materia)}</p>
    <p><b>Responsable del seguimiento:</b> ${p.responsable === 'otro' ? X.h(p.profesor || 'Departamento') : 'El profesor / la profesora de la materia en el curso actual'}</p>
    <h3>Plan de trabajo</h3><p>${p.plan ? X.br(p.plan) : '—'}</p>
    <h3>Calendario de pruebas y entregas</h3>${(p.fechas || []).length ? `<table class="tabla"><thead><tr><th>Fecha</th><th class="izq">Qué</th><th>Tipo</th><th>Nota</th></tr></thead><tbody>
      ${p.fechas.map(f => `<tr><td>${f.fecha ? X.fechaCorta(f.fecha) : '—'}</td><td class="izq">${X.h(f.nombre || '')}</td><td>${f.tipo === 'examen' ? 'Examen' : 'Entrega'}</td><td>${f.nota !== '' && f.nota != null ? X.h(f.nota) : '—'}</td></tr>`).join('')}</tbody></table>` : '<p>—</p>'}
    ${p.criterios ? `<h3>Criterios de calificación</h3><p>${X.br(p.criterios)}</p>` : ''}
    ${(p.estado || 'curso') !== 'curso' ? `<h3>Resultado</h3><p><b>${ESTADO[p.estado]}</b>${n != null ? ` · nota ${X.fmt(n)}` : ''}</p>` : ''}
    <div class="firmas"><div>Fdo.: el profesor / la profesora</div><div>Recibí: la familia (fecha y firma)</div></div>
  </div>`;
}

function fichaPendientes(a) {
  const ps = pendDe(a.id); if (!ps.length) return '';
  return `<div class="card"><div class="fila"><h2>📌 Materias pendientes</h2><button class="btn mini sec no" data-href="pendientes">Ver todas</button></div><ul class="lista">
    ${ps.map(p => `<li><span class="nom">${X.h(p.materia)} <span class="chip ${ESTADO_CLS[p.estado || 'curso']}">${ESTADO[p.estado || 'curso']}</span></span><button class="btn mini sec no" data-href="pendplan/${p.id}">📄 Plan</button></li>`).join('')}</ul></div>`;
}

export function avisosHoy(f = hoy()) {
  const d = M.deIso(f); d.setDate(d.getDate() + 3); const en3 = M.iso(d), out = [];
  for (const p of M.all('pendientes', p => (p.estado || 'curso') === 'curso')) for (const x of p.fechas || []) if (x.fecha >= f && x.fecha <= en3) {
    const a = alPend(p); if (a) out.push(`<div class="aviso"><span>📌 Materia pendiente: <b>${X.h(x.nombre || (x.tipo === "examen" ? "examen" : "entrega"))}</b> de ${X.h(X.nombreAl(a))} (${X.h(p.materia)}) el ${X.fechaCorta(x.fecha)}</span><button class="btn mini sec no" data-href="pendientes">Ver</button></div>`);
  }
  return out.join('');
}

// =====================================================================
const NIVELES = ['1.º ESO', '2.º ESO', '3.º ESO', '4.º ESO', '1.º Bachillerato'];
// Materias pendientes más habituales en el desplegable; «Otra…» deja escribir cualquiera
const MAT_PEND = ['Geografía e Historia · 1.º ESO', 'Geografía e Historia · 2.º ESO', 'Geografía e Historia · 3.º ESO', 'Historia del Mundo Contemporáneo · 1.º Bachillerato'];
// Plan de recuperación del Departamento (programación 2026-27, apartado de pendientes). Se rellena solo y se puede editar.
const PLAN_DEPTO = {
  plan: 'Dos entregas durante el curso de las actividades del dossier que indique el departamento (los temas se dividen en dos partes).\nDos pruebas sobre las actividades de cada parte.\nSi no se supera así: prueba de todos los contenidos del curso pendiente en la fecha que fije Jefatura de Estudios (hacia mayo).\nSi tampoco se supera: prueba extraordinaria de finales de junio, en la fecha que fije el centro.',
  criterios: 'En cada parte: prueba 60 % y actividades 40 %.\nSe supera con un 5 de media entre las dos partes, aunque una de ellas esté suspensa.',
  fechas: ' | entrega | Actividades del dossier · 1.ª parte |\n | examen | Prueba · 1.ª parte |\n | entrega | Actividades del dossier · 2.ª parte |\n | examen | Prueba · 2.ª parte |\n | examen | Prueba de todo el curso (solo si no supera) |'
};
const ACCIONES = {
  pdTrim({ e }) { trimPD = Number(e); X.pintar(); },
  async pdEditar({ clase, e }) {
    const ev = Number(e), cl = M.get('clases', clase), id = pdId(clase, ev), r = M.get('practica', id) || {}, prev = ev > 1 ? M.get('practica', pdId(clase, ev - 1)) : null;
    const d = datosPD(cl, ev); let i = 0;
    const res = await X.modal(`<h2>Autoevaluación · ${X.h(cl.nombre)} · ${ev}.º trimestre</h2>
      <p class="small muted">1 = poco · 2 = regular · 3 = bastante · 4 = mucho</p>
      ${INDICADORES.map(([g, its]) => `<h3 style="margin:10px 0 2px">${g}</h3>` + its.map(t => { const k = i++, v = r.valores?.[k]; return `<div class="fila" style="justify-content:space-between;gap:8px"><span class="small" style="flex:1">${X.h(t)}</span><span>${[1, 2, 3, 4].map(n => `<label class="check" style="display:inline-flex;margin:0 4px"><input type="radio" name="v${k}" value="${n}" ${Number(v) === n ? 'checked' : ''}>${n}</label>`).join('')}</span></div>`; }).join('')).join('')}
      ${prev?.mejoras ? `<label class="campo">Propuestas del trimestre anterior: ¿se han cumplido?</label><p class="small muted">${X.h(prev.mejoras)}</p><select name="revPrev">${[['', '—'], ['si', 'Cumplidas'], ['parte', 'En parte'], ['no', 'No cumplidas']].map(([k, t]) => `<option value="${k}" ${r.revPrev === k ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}
      <label class="campo">Logros ${X.dictarBtn?.('logros') || ''}</label><textarea name="logros" rows="2">${X.h(r.logros || '')}</textarea>
      <label class="campo">Dificultades ${X.dictarBtn?.('dificultades') || ''}</label><textarea name="dificultades" rows="3">${X.h(r.dificultades ?? d.obs.join('\n'))}</textarea>
      <label class="campo">Propuestas de mejora para el próximo trimestre ${X.dictarBtn?.('mejoras') || ''}</label><textarea name="mejoras" rows="3">${X.h(r.mejoras || '')}</textarea>
      ${X.botonesModal('Guardar')}`);
    if (!res) return;
    const valores = {}; for (let k = 0; k < i; k++) if (res['v' + k]) valores[k] = Number(res['v' + k]);
    M.put('practica', { id, clase, ev, fecha: hoy(), valores, logros: res.logros || '', dificultades: res.dificultades || '', mejoras: res.mejoras || '', revPrev: res.revPrev || '' });
    X.toast('Autoevaluación guardada.'); X.pintar();
  },
  async pendEditar({ id }) {
    const depto = EV.pesosDeSerie(cursoId), mats = depto ? MAT_PEND : [];   // cuaderno empezado de cero: sin las materias ni el plan del departamento
    const p = id ? M.get('pendientes', id) : { estado: 'curso', responsable: 'yo', materia: depto ? 'Geografía e Historia · ' + NIVELES[1] : '', fechas: [] };
    const als = alumnosCurso().sort((a, b) => (a.g + X.nombreAl(a)).localeCompare(b.g + X.nombreAl(b), 'es'));
    const fechas = (p.fechas || []).map(f => `${f.fecha || ''} | ${f.tipo === 'examen' ? 'examen' : 'entrega'} | ${f.nombre || ''} | ${f.nota ?? ''}`).join('\n');
    const r = await X.modal(`<h2>${id ? 'Editar' : 'Nueva'} materia pendiente</h2>
      <label class="campo">Alumno/a</label><select name="alumno" id="pend-al">${als.map(a => `<option value="${a.id}" ${p.alumno === a.id ? 'selected' : ''}>${X.h(a.g)} · ${X.h(X.nombreAl(a))}</option>`).join('')}<option value="" ${p.id && !p.alumno ? 'selected' : ''}>➕ Alumno/a al que no doy clase…</option></select>
      <div id="pend-libre" class="fila" style="flex-wrap:wrap"><div style="flex:2"><label class="campo">Apellidos</label><input name="libreApellidos" value="${X.h(p.libreApellidos || '')}"></div><div style="flex:1"><label class="campo">Nombre</label><input name="libreNombre" value="${X.h(p.libreNombre || '')}"></div><div style="flex:1"><label class="campo">Grupo</label><input name="libreGrupo" value="${X.h(p.libreGrupo || '')}" placeholder="4.º ESO B"></div></div>
      <label class="campo">Materia pendiente (y curso)</label><select name="materiaSel" id="pend-mat">${mats.map(m => `<option ${p.materia === m ? 'selected' : ''}>${X.h(m)}</option>`).join('')}<option value="otra" ${p.materia && !mats.includes(p.materia) ? 'selected' : ''}>${depto ? '✏️ Otra materia o curso…' : '✏️ Materia nueva…'}</option></select>
      <input name="materia" id="pend-otra" value="${X.h(p.materia && !mats.includes(p.materia) ? p.materia : '')}" placeholder="${depto ? 'Por ejemplo: Geografía e Historia · 4.º ESO' : 'Materia y curso. Por ejemplo: Matemáticas · 2.º ESO'}" style="margin-top:6px">
      <div class="fila"><div><label class="campo">Responsable</label><select name="responsable"><option value="yo" ${p.responsable !== 'otro' ? 'selected' : ''}>Yo</option><option value="otro" ${p.responsable === 'otro' ? 'selected' : ''}>Otro profesor/a</option></select></div>
        <div style="flex:1"><label class="campo">Nombre (si es otro)</label><input name="profesor" value="${X.h(p.profesor || '')}"></div></div>
      <label class="campo">Plan de trabajo</label><textarea name="plan" rows="3" placeholder="Ejemplo: cuadernillo de actividades por unidades; entrega en dos partes; examen de los contenidos mínimos…">${X.h(p.plan || '')}</textarea>
      <label class="campo">Criterios de calificación</label><textarea name="criterios" rows="2" placeholder="Ejemplo: actividades 40 % · examen 60 %. Se supera con 5.">${X.h(p.criterios || '')}</textarea>
      <label class="campo">Pruebas y entregas (una por línea: fecha | examen o entrega | nombre | nota)</label><textarea name="fechas" rows="3" placeholder="2027-01-20 | entrega | Cuadernillo 1.ª parte | 6,5&#10;2027-04-15 | examen | Examen final |">${X.h(fechas)}</textarea>
      ${depto ? `<div class="fila" style="margin-top:6px"><button type="button" class="btn mini sec" id="pend-rellenar">📋 Rellenar con el plan del departamento</button><span class="muted small">El texto gris es solo un ejemplo: escribe o pulsa el botón.</span></div>` : `<p class="muted small">El texto gris es solo un ejemplo: escribe el tuyo.</p>`}
      <div class="fila"><div><label class="campo">% de la prueba</label><input type="number" name="pesoPrueba" min="0" max="100" step="5" value="${X.h(p.pesoPrueba ?? 60)}" style="width:80px" title="En cada parte: este % la prueba y el resto las actividades"></div><div><label class="campo">Nota final</label><input name="notaFinal" value="${X.h(p.notaFinal ?? '')}" style="width:80px" placeholder="auto" title="Si la dejas vacía: en cada parte, la prueba con su % y las actividades el resto, y media de las partes. Una prueba de todo el curso sustituye a las partes."></div>
        <div style="flex:1"><label class="campo">Estado</label><select name="estado">${Object.entries(ESTADO).map(([k, t]) => `<option value="${k}" ${(p.estado || 'curso') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <label class="check"><input type="checkbox" name="informada" ${p.informada ? 'checked' : ''}> La familia ha recibido el plan</label>
      ${X.botonesModal('Guardar', id ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`, { onOpen: f => { const s = f.querySelector('#pend-al'), l = f.querySelector('#pend-libre'), ver = () => { l.style.display = s.value ? 'none' : ''; l.querySelector('[name=libreNombre]').required = !s.value; }; s.addEventListener('change', ver); ver();
      const ms = f.querySelector('#pend-mat'), mo = f.querySelector('#pend-otra'), verM = () => { mo.style.display = ms.value === 'otra' ? '' : 'none'; mo.required = ms.value === 'otra'; }; ms.addEventListener('change', verM); verM();
      const rellenar = (todo) => { for (const k of ['plan', 'criterios', 'fechas']) if (todo || !f[k].value.trim()) f[k].value = k === 'criterios' ? PLAN_DEPTO.criterios.replace('60 %', (Number(f.pesoPrueba.value) || 0) + ' %').replace('40 %', (100 - (Number(f.pesoPrueba.value) || 0)) + ' %') : PLAN_DEPTO[k]; };
      const bR = f.querySelector('#pend-rellenar'); if (bR) bR.onclick = () => { if (['plan', 'criterios', 'fechas'].some(k => f[k].value.trim()) && !confirm('¿Sustituir el plan, los criterios y las pruebas por los del departamento?')) return; rellenar(true); };
      if (!id && depto) rellenar(false); } });
    if (!r) return;
    if (r._accion === 'borrar') { if (confirm('¿Borrar esta materia pendiente?')) M.borrar('pendientes', id); return X.pintar(); }
    const fs = (r.fechas || '').split('\n').map(l => l.split('|').map(s => s.trim())).filter(x => x[0] || x[2]).map(([fecha, tipo, nombre, nota]) => ({ fecha: /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : '', tipo: /exam/i.test(tipo || '') ? 'examen' : 'entrega', nombre: nombre || '', nota: nota ?? '' }));
    const { _accion, fechas: _f, materiaSel, ...v } = r;
    v.pesoPrueba = Math.min(100, Math.max(0, String(r.pesoPrueba ?? '').trim() === '' ? PESO_PRUEBA_PEND : Number(r.pesoPrueba) || 0));
    v.materia = materiaSel === 'otra' ? (r.materia || '').trim() : materiaSel;
    if (r.alumno) { v.libreNombre = v.libreApellidos = v.libreGrupo = ''; } else v.alumno = '';
    M.put('pendientes', { ...p, ...v, informada: !!r.informada, fechas: fs });
    const dv = r.alumno && M.get('diversidad', r.alumno); if (r.alumno && !dv?.nec?.pendiente) M.put('diversidad', { id: r.alumno, medidas: [], ...(dv || {}), nec: { ...(dv?.nec || {}), pendiente: true } }, { silencioso: true });
    X.toast('Materia pendiente guardada.'); X.pintar();
  }
};
