// ======================================================================
// Fase 5 · Tutoría: panel del grupo, fichas y familia, contactos con familias
// (entrevistas, llamadas, correos…), convivencia (amonestaciones y partes),
// observaciones, agenda del PAT, sesiones de evaluación y plano del aula.
// Todo se guarda en el cuaderno cifrado (colecciones tut_*).
// ======================================================================
import * as M from './model.js';
import { centro } from './centro.js';
import * as EV from './evaluacion.js';
import * as AC from './actas.js';
import * as CAL from './calendario.js';
import * as PL from './plantillas.js';
import * as G from './graficos.js';
import * as CQ from './cuestionario.js';

let X;            // utilidades de app.js (h, modal, toast…)
let CUEST = null;
let tabTut = 'resumen', evTut = 1, selPlano = null, verPlano = null, filtroContacto = '', IMPACTA = null;
const EVS = { 0: 'Inicial', 1: '1.ª', 2: '2.ª', 3: '3.ª', 4: 'Final' };
const nomMat = c => AC.MATERIAS_BACH[c] || c;

export const CONTACTO = { entrevista: '🤝 Entrevista', reunion: '👥 Reunión de familias', llamada: '📞 Llamada', correo: '✉️ Correo / mensaje Stilus', video: '🎥 Videollamada' };
export const CANAL = ['Correo electrónico', 'Mensaje de Stilus', 'Educacyl / Teams'];
// Los antiguos «Mensaje Stilus/Educacyl» pasan a «Correo / mensaje Stilus» con su canal
function unirMensajes() { const xs = M.all('tut_contactos', c => c.tipo === 'mensaje'); for (const c of xs) M.put('tut_contactos', { ...c, tipo: 'correo', canal: c.canal || 'Mensaje de Stilus' }, { silencioso: true }); if (xs.length) M.tocar(); }
export const RESULTADO = { hecho: 'Realizado', 'no-contesta': 'No asiste / no contesta', pendiente: 'Pendiente de respuesta' };
export const MOTIVO = ['Académico', 'Asistencia', 'Convivencia', 'Salud', 'Emocional', 'Orientación', 'Seguimiento', 'Otro'];
export const CONV = {
  'amon-oral': { t: 'Amonestación oral', ico: '🗣️', cls: 'leve' },
  'amon-escrita': { t: 'Amonestación escrita', ico: '📝', cls: 'leve' },
  contraria: { t: 'Conducta contraria (parte)', ico: '⚠️', cls: 'media' },
  grave: { t: 'Conducta gravemente perjudicial', ico: '⛔', cls: 'grave' },
  positivo: { t: 'Reconocimiento positivo', ico: '⭐', cls: 'pos' }
};
// Medidas habituales (Decreto 51/2007 de convivencia en CyL, mod. Decreto 23/2014). Texto libre: se pueden escribir otras.
export const MEDIDAS = ['Amonestación (verbal o escrita)', 'Comparecencia ante Jefatura de Estudios', 'Realización de tareas que reparen el daño', 'Tareas en horario no lectivo', 'Modificación temporal del horario', 'Suspensión de actividades extraescolares', 'Cambio de grupo temporal', 'Suspensión del derecho de asistencia a clases (con tareas)', 'Mediación', 'Acuerdo reeducativo', 'Ninguna (solo registro)'];
const AGENDA = { grupal: 'Sesión de tutoría grupal', familias: 'Reunión con familias', evaluacion: 'Sesión de evaluación', tutores: 'Reunión de tutores', orientacion: 'Orientación', otra: 'Otra' };
const ETIQ = ['Académico', 'Convivencia', 'Emocional', 'Salud', 'Familia', 'Otro'];
const UMBRAL_AMON = 3;

export function instalar(ctx) {
  X = ctx;
  document.addEventListener('change', onChange);
  document.addEventListener('dragstart', onDragStart);
  document.addEventListener('dragover', e => { if (e.target.closest?.('.puesto, .sin-sitio')) { e.preventDefault(); e.target.closest('.puesto, .sin-sitio').classList.add('sobre'); } });
  document.addEventListener('dragleave', e => e.target.closest?.('.puesto, .sin-sitio')?.classList.remove('sobre'));
  document.addEventListener('drop', onDrop);
  CUEST = CQ.instalar({ ...X, ficha, grupoTutoria });
  return {
    VISTAS: { tutoria: vTutoria, tutalumno: vTutAlumno, tutfam: vTutFam, ...CUEST.VISTAS },
    SECCION: { tutalumno: 'tutoria', tutfam: 'tutoria', ...CUEST.SECCION },
    ACCIONES: { ...ACCIONES, ...CUEST.ACCIONES },
    FICHA: fichaTutoria,
    avisosHoy,
    hayTutoria: () => !!grupoTutoria()
  };
}

// ---------------- datos ----------------
const grupoTutoria = () => X.gruposCurso().find(g => g.tutoria);
const ficha = id => M.get('tut_fichas', id) || { id, familia: [] };
const ordenCt = (a, b) => (b.fecha + (b.hora || '')).localeCompare(a.fecha + (a.hora || '')) || (b.creado || 0) - (a.creado || 0);
const contactosDe = id => M.all('tut_contactos', c => c.alumno === id).sort(ordenCt);
const convDe = id => M.all('tut_convivencia', c => c.alumno === id).sort((a, b) => b.fecha.localeCompare(a.fecha));
const obsDe = id => M.all('tut_obs', c => c.alumno === id).sort((a, b) => b.fecha.localeCompare(a.fecha));
const hoy = () => M.iso(new Date());
const nAmon = id => convDe(id).filter(c => c.tipo !== 'positivo').length;
const evalDe = (al, e) => M.get('tut_evals', `${al}|ev${e}`);
function resumenAl(a) {
  const cls = X.clasesDeAlumno(a);
  let F = 0, ses = 0;
  for (const cl of cls) { const st = X.statsAlumno(a.id, cl.id); F += st.F; ses += st.sesiones; }
  const notas = cls.map(cl => EV.notaFinal(cl.id, a.id)).filter(n => n != null);
  const nota = notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null;
  const ultEv = [4, 3, 2, 1].map(e => evalDe(a.id, e)).find(x => x && x.suspensas != null);
  const pct = ses ? Math.round(100 * (ses - F) / ses) : null;
  // Stilus (informe de faltas por materia): % de horas perdidas en TODAS las materias → asistencia = 100 − %.
  const rs = X.resumenStilus?.(a.id), stPct = rs?.total?.pct != null ? Math.round(100 - rs.total.pct) : null;
  const stilus = stPct != null ? { pct: stPct, desde: rs.desde, hasta: rs.hasta, I: rs.total.I ?? 0, J: rs.total.J ?? 0 } : null;
  const am = nAmon(a.id), cts = contactosDe(a.id);
  const alertas = [];
  if (am >= UMBRAL_AMON) alertas.push(`${am} incidencias`);
  // Alerta de asistencia: manda Stilus; la de mis clases solo con 5 o más listas (con pocas listas el % engaña).
  if (stilus && stilus.pct < 85) alertas.push(`asistencia ${stilus.pct} % (Stilus)`);
  else if (!stilus && pct != null && ses >= 5 && pct < 85) alertas.push(`asistencia ${pct} % en mis clases`);
  if (ultEv && ultEv.suspensas >= 3) alertas.push(`${ultEv.suspensas} suspensas`);
  if (cts[0]?.resultado === 'no-contesta') alertas.push('familia sin contactar');
  return { F, ses, pct, stilus, nota, am, cts, ultEv, alertas };
}
// Celda «% asist.»: Stilus (todas las materias) si se ha importado; si no, mis clases con la base del cálculo.
function celdaAsis(r) {
  if (r.stilus) return `<td class="${r.stilus.pct < 85 ? 'n-f' : ''}" title="Stilus, todas las materias, del ${X.fechaCorta(r.stilus.desde)} al ${X.fechaCorta(r.stilus.hasta)}: ${r.stilus.I} injustificadas y ${r.stilus.J} justificadas${r.pct != null ? ` · En mis clases: ${r.pct} % (${r.F} F en ${r.ses} listas)` : ''}">${r.stilus.pct} %<br><small class="muted">Stilus</small></td>`;
  if (r.pct == null) return '<td title="Sin listas pasadas en mis clases">—</td>';
  const poco = r.ses < 5;
  return `<td class="${!poco && r.pct < 85 ? 'n-f' : ''}" title="Mis clases: ${r.F} ${r.F === 1 ? "falta" : "faltas"} en ${r.ses} ${r.ses === 1 ? "sesión" : "sesiones"} con lista${poco ? ' (pocas listas: el % aún no es fiable)' : ''}">${r.pct} %<br><small class="muted">${r.F}/${r.ses} listas</small></td>`;
}
function textoAsis(r) {
  const mias = r.ses ? `En mis clases: ${r.F} ${r.F === 1 ? "falta" : "faltas"} en ${r.ses} ${r.ses === 1 ? "sesión" : "sesiones"} con lista (${r.pct} % asistencia${r.ses < 5 ? ', aún pocas listas' : ''})` : 'En mis clases: sin listas pasadas';
  return mias + (r.stilus ? ` · Stilus, todas las materias (${X.fechaCorta(r.stilus.desde)}–${X.fechaCorta(r.stilus.hasta)}): <b>${r.stilus.pct} %</b> asistencia, ${r.stilus.I} injustificadas y ${r.stilus.J} justificadas` : '');
}

// ---------------- vista principal ----------------
function vTutoria() {
  unirMensajes();
  const g = grupoTutoria();
  if (!g) return X.cabecera('🎓 Tutoría') + `<div class="card"><div class="vacio">No tienes ningún grupo marcado como tutoría.<br>Ve a <b>Grupos</b>, abre tu grupo y pulsa <b>☆ Marcar tutoría</b>.</div><button class="btn" data-href="grupos">Ir a Grupos</button></div>`;
  const TABS = { resumen: '📋 Resumen', familias: '👪 Familias', convivencia: '⚖️ Convivencia', plano: '🪑 Plano del aula', agenda: '🗓️ Agenda PAT', evaluaciones: '🎯 Evaluaciones', informe: '📑 Informe' };
  if (!TABS[tabTut]) tabTut = 'resumen';
  const tabs = `<div class="tabs">${Object.entries(TABS).map(([k, t]) => `<button data-act="tabTut" data-t="${k}" class="${tabTut === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const al = X.alumnosDe(g.id);
  const cuerpo = { resumen: tResumen, familias: tFamilias, convivencia: tConvivencia, plano: tPlano, agenda: tAgenda, evaluaciones: tEvaluaciones, informe: tInforme }[tabTut](g, al);
  return X.cabecera(`🎓 Tutoría · ${X.h(g.nombre)}`) + tabs + cuerpo;
}

function tResumen(g, al) {
  const R = al.map(a => ({ a, r: resumenAl(a) }));
  const conAlerta = R.filter(x => x.r.alertas.length);
  const seg = M.all('tut_contactos', c => c.seguimiento && !c.segHecho && al.some(a => a.id === c.alumno)).sort((a, b) => a.seguimiento.localeCompare(b.seguimiento));
  const prox = M.all('tut_agenda', x => x.grupo === g.id && !x.hecho && x.fecha >= hoy()).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 4);
  const al1 = id => al.find(a => a.id === id);
  return `
  <div class="rejilla">
    <div class="card"><h2>⚠️ Para vigilar (${conAlerta.length})</h2>
      ${conAlerta.length ? `<ul class="lista">${conAlerta.map(({ a, r }) => `<li class="enlace" data-href="tutalumno/${encodeURIComponent(a.id)}"><span class="nom">${X.h(X.nombreAl(a))}</span><span class="small">${r.alertas.map(t => `<span class="chip alerta">${X.h(t)}</span>`).join(' ')}</span></li>`).join('')}</ul>` : '<div class="vacio">Nada que destacar. 👍</div>'}</div>
    <div class="card"><h2>📌 Seguimientos pendientes</h2>
      ${seg.length ? `<ul class="lista">${seg.map(c => `<li><span class="small" style="width:80px">${X.fechaCorta(c.seguimiento)}</span><span class="nom enlace" data-href="tutalumno/${encodeURIComponent(c.alumno)}">${X.h(X.nombreAl(al1(c.alumno) || {}))}<br><span class="muted small">${X.h(CONTACTO[c.tipo])} · ${X.h(c.motivo || '')}</span></span><button class="btn mini sec no" data-act="segHecho" data-id="${c.id}">✓</button></li>`).join('')}</ul>` : '<div class="vacio">Sin seguimientos pendientes.</div>'}</div>
    <div class="card"><h2>🗓️ Próximo en la agenda</h2>
      ${prox.length ? `<ul class="lista">${prox.map(x => `<li><span class="small" style="width:80px">${X.fechaCorta(x.fecha)}</span><span class="nom">${X.h(x.titulo)}<br><span class="muted small">${AGENDA[x.tipo] || ''}</span></span></li>`).join('')}</ul>` : '<div class="vacio">Nada programado.</div>'}
      <button class="btn mini sec" data-act="tabTut" data-t="agenda">Ver agenda</button></div>
  </div>
  <div class="card" style="overflow-x:auto"><div class="fila"><h2>Alumnado (${al.length})</h2>
    <button class="btn mini no" data-act="nuevoContacto">+ Contacto familia</button><button class="btn mini sec no" data-act="nuevaConv">+ Incidencia</button><button class="btn mini sec no" data-act="nuevaObs">+ Observación</button></div>
    ${al.length ? `<table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th title="Faltas en mis clases">Faltas</th><th>% asist.</th><th title="Media de mis materias">Mi nota</th><th title="Media de todas las materias (última acta, sin Religión)">Media</th><th title="Suspensas en la última evaluación registrada">Susp.</th><th title="Amonestaciones y partes">⚖️</th><th title="Contactos con la familia">👪</th><th>Último contacto</th></tr></thead><tbody>
    ${R.map(({ a, r }) => `<tr class="enlace" data-href="tutalumno/${encodeURIComponent(a.id)}"><td class="izq">${X.h(X.nombreAl(a))}${a.neae ? ' <span class="chip tutor">NEAE</span>' : ''}</td>
      <td class="${r.F ? 'n-f' : ''}">${r.F || ''}</td>${celdaAsis(r)}
      <td class="${X.clsNota(r.nota)}">${X.fmt(r.nota)}</td><td class="${X.clsNota(r.ultEv?.media)}"><b>${X.fmt(r.ultEv?.media)}</b></td><td class="${r.ultEv?.suspensas >= 3 ? 'n-f' : ''}">${r.ultEv ? r.ultEv.suspensas : ''}</td>
      <td class="${r.am >= UMBRAL_AMON ? 'n-f' : ''}">${r.am || ''}</td><td>${r.cts.length || ''}</td>
      <td class="small">${r.cts[0] ? `${X.fechaCorta(r.cts[0].fecha)} · ${CONTACTO[r.cts[0].tipo].split(' ')[0]}` : '<span class="muted">—</span>'}</td></tr>`).join('')}
    </tbody></table>` : '<div class="vacio">El grupo no tiene alumnado.</div>'}
    ${al.some(a => ficha(a.id).procedencia || ficha(a.id).futuro) ? `<details style="margin-top:10px"><summary><b>🧭 Procedencia y proyecto de futuro</b></summary><table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th class="izq">Centro de procedencia</th><th class="izq">Curso anterior</th><th class="izq">Qué quiere estudiar o hacer</th></tr></thead><tbody>${al.map(a => { const f = ficha(a.id); return `<tr class="enlace" data-href="tutalumno/${encodeURIComponent(a.id)}"><td class="izq">${X.h(X.nombreAl(a))}</td><td class="izq">${X.h(f.procedencia || "")}</td><td class="izq">${X.h(f.cursoAnterior || "")}</td><td class="izq small">${X.br(f.futuro || "")}</td></tr>`; }).join("")}</tbody></table></details>` : "" }
    <p class="muted small">En rojo: asistencia bajo el 85 % (dato de Stilus si lo has importado; si no, el de tus clases con 5 listas o más), ${UMBRAL_AMON} o más incidencias, o 3 o más suspensas. Toca un nombre para abrir su ficha de tutoría.</p></div>` + CUEST.tarjeta(g, al);
}

// Texto del lote: lista de alumnos (vista del grupo) o aviso «para N alumnos» (ficha del alumno)
const loteTxt = (c, als, conNombre, col) => conNombre ? (als.length > 1 ? `<div class="small">👥 <b>${als.length} alumnos:</b> ${chipsAl(als)}</div>` : '')
  : (c.lote ? ` <span class="chip" title="Actuación registrada a la vez para varios alumnos">👥 con ${enLote(col, c)}</span>` : '');
function filaContacto(c, conNombre, als = [c.alumno]) {
  const a = M.get('alumnos', c.alumno);
  return `<li class="contacto ${c.resultado === 'no-contesta' ? 'apagado' : ''}">
    <span class="small fecha-c">${X.fechaCorta(c.fecha)}${c.hora ? '<br>' + X.h(c.hora) : ''}</span>
    <span class="nom"><b>${X.h(CONTACTO[c.tipo] || c.tipo)}</b>${conNombre && als.length === 1 ? ` · <span class="enlace" data-href="tutalumno/${encodeURIComponent(c.alumno)}">${X.h(a ? X.nombreAl(a) : '¿?')}</span>` : ''}${loteTxt(c, als, conNombre, 'tut_contactos')}
      ${c.canal ? ` <span class="chip">${X.h(c.canal)}</span>` : ''}${c.con ? ` · con ${X.h(c.con)}` : ''}${c.inicia === 'familia' ? ' <span class="chip">la pide la familia</span>' : ''}${c.motivo ? ` <span class="chip">${X.h(c.motivo)}</span>` : ''}${c.resultado && c.resultado !== 'hecho' ? ` <span class="chip alerta">${X.h(RESULTADO[c.resultado])}</span>` : ''}
      ${c.resumen ? `<div class="small">${X.br(c.resumen)}</div>` : ''}${c.acuerdos ? `<div class="small"><b>Acuerdos:</b> ${X.br(c.acuerdos)}</div>` : ''}
      ${c.seguimiento ? `<div class="small ${c.segHecho ? 'muted' : ''}">📌 Seguimiento: ${X.fechaCorta(c.seguimiento)}${c.segHecho ? ' ✓' : ''}</div>` : ''}</span>
    <button class="icono no" data-act="editarContacto" data-id="${c.id}" title="Editar">✏️</button></li>`;
}

function tFamilias(g, al) {
  const modos = `<div class="tabs mini no-imprimir"><button class="${famModo === 'lista' ? 'on' : ''}" data-act="famModo" data-m="lista">📋 Registro</button><button class="${famModo === 'informe' ? 'on' : ''}" data-act="famModo" data-m="informe">📊 Informe de actuaciones</button></div>`;
  if (famModo === 'informe') return modos + informeFamilias(g, al);
  const ids = new Set(al.map(a => a.id));
  const todos = M.all('tut_contactos', c => ids.has(c.alumno) && (!filtroContacto || c.tipo === filtroContacto)).sort(ordenCt);
  const n = t => M.all('tut_contactos', c => ids.has(c.alumno) && c.tipo === t).length;
  const sin = al.filter(a => !contactosDe(a.id).some(contactoReal));
  return modos + avisoIntentos(al) + avisoStilus(al) + `<div class="card"><div class="fila" style="flex-wrap:wrap"><h2>Contactos con familias</h2>
      <button class="btn mini no" data-act="nuevoContacto">+ Nuevo contacto</button><button class="btn mini sec no" data-act="nuevoContacto" data-tipo="reunion" title="Marca las familias que asisten; las demás pueden quedar como «No asiste»">👥 Reunión de familias</button><button class="btn mini sec no" data-act="nuevoContacto" data-tipo="correo" title="Un mismo correo o mensaje de Stilus a varias familias">✉️ Correo / mensaje Stilus a varias familias</button></div>
    <p class="muted small">Cada actuación puede marcar a varios alumnos a la vez y se puede duplicar (📄) con otra fecha u otros alumnos.</p>
    <div class="tabs mini"><button class="${!filtroContacto ? 'on' : ''}" data-act="filtroCt" data-t="">Todos (${M.all('tut_contactos', c => ids.has(c.alumno)).length})</button>${Object.entries(CONTACTO).map(([k, t]) => `<button class="${filtroContacto === k ? 'on' : ''}" data-act="filtroCt" data-t="${k}">${t} (${n(k)})</button>`).join('')}</div>
    ${todos.length ? `<ul class="lista">${agrupar(todos).map(g => filaContacto(g.c, true, g.als)).join('')}</ul>` : '<div class="vacio">Sin contactos registrados.</div>'}</div>
    ${(() => { const r = sinContactoTrim(); return r ? `<div class="card"><h2>📆 Sin contacto este trimestre (${r.t.n}.º) · ${r.sin.length} de ${r.al.length}</h2>${r.sin.length ? `<p class="small">${chipsAl(r.sin.map(a => a.id))}</p><p class="muted small">Desde el ${X.fechaCorta(r.mitad)} (mitad del trimestre) te aviso en Hoy. Puedes registrarlas a la vez con ✉️ Correo / mensaje Stilus a varias familias.</p>` : `<p class="small">✅ Has contactado con todas las familias este trimestre.</p>`}</div>` : ""; })()}
    <div class="card"><h2>👪 Familias sin contacto todavía (${sin.length})</h2>
      ${sin.length ? `<p class="small">${sin.map(a => `<span class="chip enlace" data-href="tutalumno/${encodeURIComponent(a.id)}">${X.h(X.nombreAl(a))}</span>`).join(' ')}</p>` : '<p class="small">✅ Has contactado con todas las familias.</p>'}</div>`;
}

function filaConv(c, conNombre, als = [c.alumno]) {
  const a = M.get('alumnos', c.alumno), T = CONV[c.tipo] || { t: c.tipo, ico: '•', cls: '' };
  return `<li class="conv conv-${T.cls}"><span class="small fecha-c">${X.fechaCorta(c.fecha)}${c.franja ? '<br>' + X.h(c.franja) : ''}</span>
    <span class="nom"><b>${T.ico} ${X.h(T.t)}</b>${conNombre && als.length === 1 ? ` · <span class="enlace" data-href="tutalumno/${encodeURIComponent(c.alumno)}">${X.h(a ? X.nombreAl(a) : '¿?')}</span>` : ''}${loteTxt(c, als, conNombre, 'tut_convivencia')}${c.profesor ? ` <span class="muted small">(${X.h(c.profesor)})</span>` : ''}
      ${c.descripcion ? `<div class="small">${X.br(c.descripcion)}</div>` : ''}${c.medida ? `<div class="small"><b>Medida:</b> ${X.h(c.medida)}</div>` : ''}
      <div class="small muted">${c.familia ? `👪 Familia informada${c.via ? ' (' + X.h(c.via) + ')' : ''}` : (c.tipo !== 'positivo' ? '<span class="n-f">👪 Familia sin informar</span>' : '')}${c.jefatura ? ' · 🏫 Jefatura' : ''}${c.stilus ? ' · 💻 En Stilus' : ''}</div></span>
    <button class="icono no" data-act="editarConv" data-id="${c.id}" title="Editar">✏️</button></li>`;
}

function tConvivencia(g, al) {
  const ids = new Set(al.map(a => a.id));
  const todos = M.all('tut_convivencia', c => ids.has(c.alumno)).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const cuenta = al.map(a => ({ a, n: Object.fromEntries(Object.keys(CONV).map(k => [k, convDe(a.id).filter(c => c.tipo === k).length])) })).filter(x => Object.values(x.n).some(Boolean));
  return `<div class="card" style="overflow-x:auto"><div class="fila"><h2>⚖️ Registro de convivencia</h2><button class="btn mini no" data-act="nuevaConv">+ Amonestación / incidencia</button></div>
    ${cuenta.length ? `<table class="tabla"><thead><tr><th class="izq">Alumno/a</th>${Object.values(CONV).map(t => `<th title="${t.t}">${t.ico}</th>`).join('')}<th>Total</th></tr></thead><tbody>
      ${cuenta.map(({ a, n }) => { const tot = Object.entries(n).filter(([k]) => k !== 'positivo').reduce((s, [, v]) => s + v, 0);
        return `<tr class="enlace" data-href="tutalumno/${encodeURIComponent(a.id)}"><td class="izq">${X.h(X.nombreAl(a))}</td>${Object.keys(CONV).map(k => `<td>${n[k] || ''}</td>`).join('')}<td class="${tot >= UMBRAL_AMON ? 'n-f' : ''}"><b>${tot}</b></td></tr>`; }).join('')}
    </tbody></table>` : ''}
    ${todos.length ? `<ul class="lista">${agrupar(todos).map(g => filaConv(g.c, true, g.als)).join('')}</ul>` : '<div class="vacio">Sin incidencias registradas.</div>'}
    <p class="muted small">Tipos según el Decreto 51/2007 de convivencia de Castilla y León: conductas contrarias a las normas y conductas gravemente perjudiciales. «Total» no cuenta los reconocimientos positivos.</p></div>`;
}

function tAgenda(g) {
  const xs = M.all('tut_agenda', x => x.grupo === g.id).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const fut = xs.filter(x => x.fecha >= hoy() || !x.hecho), pas = xs.filter(x => x.fecha < hoy() && x.hecho).reverse();
  const fila = x => `<li class="${x.hecho ? 'apagado' : ''}"><button class="icono no" data-act="agendaHecho" data-id="${x.id}" title="Hecho">${x.hecho ? '☑️' : '⬜'}</button>
    <span class="small fecha-c">${X.fechaCorta(x.fecha)}${x.hora ? '<br>' + X.h(x.hora) : ''}</span><span class="nom"><b>${X.h(x.titulo)}</b> <span class="chip">${AGENDA[x.tipo] || ''}</span>${x.notas ? `<div class="small">${X.br(x.notas)}</div>` : ''}</span>
    <button class="icono no" data-act="editarAgenda" data-id="${x.id}" title="Editar">✏️</button></li>`;
  return `<div class="card"><div class="fila"><h2>🗓️ Agenda del PAT</h2><button class="btn mini no" data-act="editarAgenda">+ Actuación</button></div>
    ${fut.length ? `<ul class="lista">${fut.map(fila).join('')}</ul>` : '<div class="vacio">Nada pendiente.</div>'}</div>
    ${pas.length ? `<div class="card"><details><summary><b>Realizado (${pas.length})</b></summary><ul class="lista">${pas.map(fila).join('')}</ul></details></div>` : ''}`;
}


// ---------- Familias sin contacto en el trimestre (aviso a partir de la mitad) ----------
const contactoReal = c => !c.resultado || c.resultado === 'hecho';   // «no contesta» y «pendiente de respuesta» son intentos
function sinContactoTrim(f = hoy()) {
  const g = grupoTutoria(); if (!g) return null;
  const t = CAL.trimestreDe(f);
  const al = X.alumnosDe(g.id);
  const sin = al.filter(a => !M.all('tut_contactos', c => c.alumno === a.id && c.fecha >= t.ini && c.fecha <= t.fin && contactoReal(c)).length);
  const mitad = M.iso(new Date((M.deIso(t.ini).getTime() + M.deIso(t.fin).getTime()) / 2));
  return { t, sin, mitad, al };
}
function avisosHoy(f) { const g = grupoTutoria(); return (g ? avisoIntentos(X.alumnosDe(g.id), true) : '') + avisoTrim(f); }
function avisoTrim(f) {
  const r = sinContactoTrim(f); if (!r || !r.sin.length || f < r.mitad || f > r.t.fin) return '';
  return `<div class="aviso"><span>👪 ${r.sin.length} de ${r.al.length} familias de tu tutoría no tienen contacto este trimestre (${r.t.n}.º, hasta el ${X.fechaCorta(r.t.fin)}).</span><button class="btn mini sec" data-act="irFamilias">Ver</button></div>`;
}

// ---------- Informe de tutoría del trimestre ----------
let trimInf = 0;
function tInforme(g, al) {
  const t = CAL.TRIM.find(x => x.n === trimInf) || CAL.trimestreDe(hoy()); trimInf = t.n;
  const dentro = c => c.fecha >= t.ini && c.fecha <= t.fin;
  const ids = new Set(al.map(a => a.id));
  const cts = M.all('tut_contactos', c => ids.has(c.alumno) && dentro(c));
  const conv = M.all('tut_convivencia', c => ids.has(c.alumno) && dentro(c));
  const ev = evalDe; const filas = al.map(a => {
    const r = resumenAl(a), e = ev(a.id, t.n), cc = conv.filter(c => c.alumno === a.id), ct = cts.filter(c => c.alumno === a.id);
    return { a, r, e, cc, ct, inc: cc.filter(c => c.tipo !== 'positivo').length, pos: cc.filter(c => c.tipo === 'positivo').length, real: ct.filter(contactoReal).length };
  });
  const porTipo = obj => Object.entries(obj).map(([k, v]) => ({ k, v })).filter(x => x.v);
  const nCt = porTipo(Object.fromEntries(Object.keys(CONTACTO).map(k => [k, agrupar(cts.filter(c => c.tipo === k)).length])));
  const nConv = porTipo(Object.fromEntries(Object.keys(CONV).map(k => [k, conv.filter(c => c.tipo === k).length])));
  const conE = filas.filter(x => x.e && x.e.suspensas != null);
  const medias = conE.filter(x => x.e.media != null);
  const pct = (a, b) => b ? Math.round(100 * a / b) + ' %' : '—';
  const sinFam = filas.filter(x => !x.real);
  const tabsT = `<div class="tabs mini no-imprimir">${CAL.TRIM.map(x => `<button class="${x.n === t.n ? 'on' : ''}" data-act="trimInf" data-n="${x.n}">${x.n}.º trimestre</button>`).join('')}</div>`;
  return tabsT + `<div class="card informe-tut">
    <h2>📑 Informe de tutoría · ${X.h(g.nombre)} · ${t.n}.º trimestre</h2>
    <p class="small muted">Del ${X.fechaCorta(t.ini)} al ${X.fechaCorta(t.fin)} · ${al.length} alumnos · elaborado el ${X.fechaCorta(hoy())}</p>
    <h3>1. Resultados académicos (${t.n}.ª evaluación)</h3>
    ${conE.length ? `<table class="tabla"><tbody>
      <tr><td class="izq">Alumnado con todo aprobado</td><td><b>${conE.filter(x => x.e.suspensas === 0).length}</b></td><td>${pct(conE.filter(x => x.e.suspensas === 0).length, conE.length)}</td></tr>
      <tr><td class="izq">Con 1 o 2 materias suspensas</td><td><b>${conE.filter(x => x.e.suspensas > 0 && x.e.suspensas < 3).length}</b></td><td>${pct(conE.filter(x => x.e.suspensas > 0 && x.e.suspensas < 3).length, conE.length)}</td></tr>
      <tr><td class="izq">Con 3 o más suspensas</td><td><b>${conE.filter(x => x.e.suspensas >= 3).length}</b></td><td>${pct(conE.filter(x => x.e.suspensas >= 3).length, conE.length)}</td></tr>
      <tr><td class="izq">Nota media del grupo</td><td colspan="2"><b>${medias.length ? X.fmt(medias.reduce((s, x) => s + x.e.media, 0) / medias.length) : '—'}</b></td></tr>
    </tbody></table>` : '<p class="small muted">Sin acta de esta evaluación (Tutoría › Evaluaciones › Importar acta).</p>'}
    <h3>2. Asistencia</h3>
    <p class="small">${filas.filter(x => x.r.alertas.some(a => /asistencia/.test(a))).length} alumnos con asistencia por debajo del 85 %. Fuente: Stilus si se ha importado; si no, mis clases.</p>
    <h3>3. Convivencia</h3>
    <p class="small">${nConv.length ? nConv.map(x => `${CONV[x.k].ico} ${CONV[x.k].t}: <b>${x.v}</b>`).join(' · ') : 'Sin incidencias registradas en el trimestre.'}</p>
    <h3>4. Relación con las familias</h3>
    <p class="small">${nCt.length ? nCt.map(x => `${CONTACTO[x.k]}: <b>${x.v}</b>`).join(' · ') : 'Sin contactos registrados.'} · Intentos sin éxito: <b>${cts.filter(c => !contactoReal(c)).length}</b> · Familias contactadas: <b>${al.length - sinFam.length} de ${al.length}</b>.${sinFam.length ? ` Sin contacto: ${sinFam.map(x => X.h(X.nombreAl(x.a))).join(', ')}.` : ''}</p>
    <h3>5. Detalle por alumno</h3>
    <div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th>% asist.</th><th>Susp.</th><th>Media</th><th title="Incidencias en el trimestre">⚖️</th><th title="Reconocimientos positivos">⭐</th><th title="Contactos con la familia en el trimestre">👪</th><th class="izq">Alertas</th></tr></thead><tbody>
      ${filas.map(x => `<tr><td class="izq">${X.h(X.nombreAl(x.a))}</td>${celdaAsis(x.r)}<td class="${x.e?.suspensas >= 3 ? 'n-f' : ''}">${x.e?.suspensas ?? ''}</td><td class="${X.clsNota(x.e?.media)}">${X.fmt(x.e?.media)}</td><td class="${x.inc >= UMBRAL_AMON ? 'n-f' : ''}">${x.inc || ''}</td><td>${x.pos || ''}</td><td class="${x.real ? '' : 'n-f'}">${x.real || '0'}</td><td class="izq small">${x.r.alertas.map(X.h).join(', ')}</td></tr>`).join('')}
    </tbody></table></div>
    <h3>6. Valoración y propuestas</h3>
    <textarea class="tev-in inf-val" data-al="${g.id}" data-k="informe${t.n}" rows="4" placeholder="Valoración del trimestre y propuestas de mejora (se guarda sola)…">${X.h(M.get('tut_evals', `${g.id}|inf${t.n}`)?.texto || '')}</textarea>
    <div class="firmas-inf"><div>Fdo.: El/la tutor/a</div></div>
  </div>
  <p class="muted small no-imprimir">Descárgalo con ⬇ PDF (para Jefatura de Estudios) o ⬇ Excel.</p>`;
}
// ---------- Acta de Stilus: revisión antes de importar ----------
const claveNom = s => EV.sinTildes(s).replace(/[^a-z, ]/g, '').replace(/\s*,\s*/g, ', ');
function revisionActa(g, al) {
  const D = IMPACTA.datos;
  const opc = sel => `<option value="">— no importar —</option><option value="nuevo" ${sel === 'nuevo' ? 'selected' : ''}>➕ Añadir al grupo</option>${al.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${X.h(X.nombreAl(a))}</option>`).join('')}`;
  const ok = D.alumnos.filter(x => IMPACTA.mapa[x.nombre] && IMPACTA.mapa[x.nombre] !== 'nuevo').length;
  return `<div class="card imp-acta"><h2>📥 Acta de Stilus: revisa antes de importar</h2>
    <p class="small">Grupo del acta: <b>${X.h(D.grupo || '¿?')}</b> · ${D.alumnos.length} alumnos · ${D.materias.length} materias (${D.materias.map(m => `<abbr title="${X.h(nomMat(m))}">${X.h(m)}</abbr>`).join(', ')})${D.competencias.length ? ' · competencias clave' : ''}.</p>
    <p class="small">Evaluación: <select id="acta-ev">${Object.entries(EVS).map(([e, t]) => `<option value="${e}" ${Number(e) === IMPACTA.ev ? 'selected' : ''}>${t}</option>`).join('')}</select>
      · <b>${ok}</b> reconocidos en tu grupo${D.alumnos.length - ok ? ` · <span class="n-f">${D.alumnos.length - ok} por revisar</span>` : ''}</p>
    <details ${D.alumnos.length - ok ? 'open' : ''}><summary class="small">Ver la correspondencia de nombres</summary>
      <table class="tabla"><tbody>${D.alumnos.map(x => `<tr class="${IMPACTA.mapa[x.nombre] && IMPACTA.mapa[x.nombre] !== 'nuevo' ? '' : 'aviso-fila'}"><td class="izq">${X.h(x.nombre)}</td><td>→</td><td class="izq"><select class="acta-al" data-n="${X.h(x.nombre)}">${opc(IMPACTA.mapa[x.nombre])}</select></td></tr>`).join('')}</tbody></table></details>
    <div class="fila" style="margin-top:8px"><button class="btn" data-act="actaConfirmar">Importar notas</button><button class="btn sec" data-act="actaCancelar">Cancelar</button></div>
    <p class="muted small">El PDF se ha leído en este dispositivo. Si vuelves a importar la misma evaluación, se actualizan las notas sin tocar tus observaciones.</p></div>`;
}

function tEvaluaciones(g, al) {
  if (IMPACTA) return revisionActa(g, al);
  const gr = M.get('tut_evals', `${g.id}|ev${evTut}|grupo`) || {};
  const R = al.map(a => ({ a, r: evalDe(a.id, evTut) || {} }));
  const mats = [...new Set(R.flatMap(x => Object.keys(x.r.notas || {})))];
  const orden = ['EF', 'FILO', 'LCL1', 'ING1'];
  mats.sort((a, b) => ((orden.indexOf(a) + 1 || 99) - (orden.indexOf(b) + 1 || 99)) || a.localeCompare(b));
  const cab = `<div class="fila" style="flex-wrap:wrap"><h2>🎯 Sesión de evaluación</h2>
      <div class="tabs mini">${Object.entries(EVS).map(([e, t]) => `<button class="${Number(e) === evTut ? 'on' : ''}" data-act="evTut" data-e="${e}">${t}</button>`).join('')}</div>
      <button class="btn mini no" data-act="importarActa">📥 Importar acta de Stilus (PDF)</button></div>`;
  if (mats.length) return tablaActa(g, R, mats, cab, gr);
  const filas = R.map(({ a, r }) => {
    return `<tr><td class="izq enlace" data-href="tutalumno/${encodeURIComponent(a.id)}">${X.h(X.nombreAl(a))}</td>
      <td><input class="tev-in" type="number" min="0" max="15" data-al="${a.id}" data-k="suspensas" value="${r.suspensas ?? ''}" style="width:56px"></td>
      <td><input class="tev-in" data-al="${a.id}" data-k="materias" value="${X.h(r.materias || '')}" placeholder="Mat, Lat…"></td>
      <td><input class="tev-in" data-al="${a.id}" data-k="obs" value="${X.h(r.obs || '')}" placeholder="Acuerdos, propuestas…" style="min-width:220px"></td></tr>`; }).join('');
  const sus = al.map(a => evalDe(a.id, evTut)?.suspensas).filter(n => n != null);
  const dist = [0, 1, 2, 3].map(n => sus.filter(s => n === 3 ? s >= 3 : s === n).length);
  return `<div class="card" style="overflow-x:auto">${cab}
    <p class="muted small">Importa el acta de Stilus para tener las notas de todas las materias, o escribe aquí solo el número de suspensas.</p>
    ${sus.length ? `<p class="small">Todo aprobado: <b>${dist[0]}</b> · 1 suspensa: <b>${dist[1]}</b> · 2: <b>${dist[2]}</b> · 3 o más: <b class="n-f">${dist[3]}</b> · Promocionarían: <b>${Math.round(100 * (dist[0] + dist[1] + dist[2]) / sus.length)} %</b></p>` : ''}
    <table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th>Suspensas</th><th>Materias</th><th class="izq">Observaciones</th></tr></thead><tbody>${filas}</tbody></table>
    <label class="campo">Acuerdos del equipo docente para el grupo</label>
    <textarea class="tev-in" data-al="${g.id}" data-k="grupo" rows="3">${X.h(gr.texto || '')}</textarea>
    <p class="muted small">Se guarda solo al salir de cada casilla. En 1.º Bach se promociona con 2 materias suspensas como máximo.</p></div>`;
}

// Tabla completa: alumnado × materias, suspensas y medias; estadística por materia y gráfico de aprobados
function tablaActa(g, R, mats, cab, gr) {
  const celda = n => typeof n === 'number' ? `<td class="${X.clsNota(n)}">${X.fmt(n)}</td>` : `<td class="muted">${X.h(n ?? '')}</td>`;
  const porMat = mats.map(m => { const v = R.map(x => x.r.notas?.[m]).filter(n => typeof n === 'number');
    return { m, n: v.length, media: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, ap: v.filter(n => EV.aprueba(n)).length }; });
  const conNotas = R.filter(x => x.r.notas && Object.keys(x.r.notas).length);
  const dist = [0, 1, 2, 3].map(n => conNotas.filter(x => n === 3 ? x.r.suspensas >= 3 : x.r.suspensas === n).length);
  const medias = conNotas.map(x => x.r.media).filter(n => n != null), mediaGrupo = medias.length ? medias.reduce((a, b) => a + b, 0) / medias.length : null;
  const filas = R.map(({ a, r }) => `<tr><td class="izq enlace" data-href="tutalumno/${encodeURIComponent(a.id)}">${X.h(X.nombreAl(a))}</td>
    ${mats.map(m => celda(r.notas?.[m])).join('')}
    <td class="${r.suspensas >= 3 ? 'n-f' : ''}"><b>${r.notas ? r.suspensas : ''}</b></td><td class="${X.clsNota(r.media)}"><b>${X.fmt(r.media)}</b></td>
    <td class="no-imprimir"><input class="tev-in" data-al="${a.id}" data-k="obs" value="${X.h(r.obs || '')}" placeholder="Acuerdos…" style="min-width:160px"></td></tr>`).join('');
  const pie = `<tr class="pie"><td class="izq"><b>Media del grupo</b></td>${porMat.map(x => `<td class="${X.clsNota(x.media)}"><b>${X.fmt(x.media)}</b></td>`).join('')}<td></td><td class="${X.clsNota(mediaGrupo)}"><b>${X.fmt(mediaGrupo)}</b></td><td class="no-imprimir"></td></tr>
    <tr class="pie"><td class="izq">% aprobados</td>${porMat.map(x => `<td class="${x.n && x.ap / x.n < 0.6 ? 'n-f' : ''}">${x.n ? Math.round(100 * x.ap / x.n) + '%' : ''}</td>`).join('')}<td></td><td></td><td class="no-imprimir"></td></tr>
    <tr class="pie"><td class="izq">Suspensos</td>${porMat.map(x => `<td>${x.n - x.ap || ''}</td>`).join('')}<td></td><td></td><td class="no-imprimir"></td></tr>`;
  const barras = porMat.filter(x => x.n).sort((a, b) => a.ap / a.n - b.ap / b.n).map(x => { const p = Math.round(100 * x.ap / x.n);
    return `<div class="barra-mat"><span class="et" title="${X.h(nomMat(x.m))}">${X.h(x.m)}</span><span class="bar"><span style="width:${p}%;background:${p < 60 ? 'var(--ko)' : p < 80 ? 'var(--warn)' : 'var(--ok)'}"></span></span><span class="small"><b>${p} %</b> · media ${X.fmt(x.media)}</span></div>`; }).join('');
  const comps = [...new Set(R.flatMap(x => Object.keys(x.r.comps || {})))];
  return `<div class="card" style="overflow-x:auto">${cab}
    <p class="small">Todo aprobado: <b>${dist[0]}</b> · 1 suspensa: <b>${dist[1]}</b> · 2: <b>${dist[2]}</b> · 3 o más: <b class="n-f">${dist[3]}</b>${conNotas.length ? ` · Promocionarían: <b>${Math.round(100 * (dist[0] + dist[1] + dist[2]) / conNotas.length)} %</b>` : ''} · Media del grupo: <b>${X.fmt(mediaGrupo)}</b></p>
    <table class="tabla acta"><thead><tr><th class="izq">Alumno/a</th>${mats.map(m => `<th title="${X.h(nomMat(m))}">${X.h(m)}</th>`).join('')}<th title="Materias suspensas">Susp.</th><th title="Media sin Religión">Media</th><th class="izq no-imprimir">Observaciones</th></tr></thead>
    <tbody>${filas}</tbody><tfoot>${pie}</tfoot></table>
    <p class="muted small">La media no incluye Religión. En 1.º Bach se promociona con 2 materias suspensas como máximo. Toca un nombre para ver su ficha con la evolución.</p></div>
  <div class="card"><h2>📊 Aprobados por materia</h2>${barras}</div>
  ${comps.length ? `<div class="card" style="overflow-x:auto"><details><summary><b>🧩 Competencias clave</b></summary><table class="tabla"><thead><tr><th class="izq">Alumno/a</th>${comps.map(c => `<th title="${X.h(c)}">${X.h(c.split(/[ ,]/)[0].slice(0, 10))}</th>`).join('')}</tr></thead>
    <tbody>${R.filter(x => x.r.comps).map(({ a, r }) => `<tr><td class="izq">${X.h(X.nombreAl(a))}</td>${comps.map(c => celda(r.comps[c])).join('')}</tr>`).join('')}</tbody></table></details></div>` : ''}
  <div class="card"><label class="campo">Acuerdos del equipo docente para el grupo</label>
    <textarea class="tev-in" data-al="${g.id}" data-k="grupo" rows="3">${X.h(gr.texto || '')}</textarea></div>`;
}

// Notas de todas las materias de un alumno, por evaluación, comparadas con la media del grupo (para las familias)
function fichaNotasAlumno(a) {
  const evs = [0, 1, 2, 3, 4].filter(e => evalDe(a.id, e)?.notas);
  if (!evs.length) return '';
  const g = M.get('grupos', a.grupo), compa = X.alumnosDe(g.id);
  const ult = evs.at(-1);
  const mats = [...new Set(evs.flatMap(e => Object.keys(evalDe(a.id, e).notas)))];
  const mediaGr = m => { const v = compa.map(x => evalDe(x.id, ult)?.notas?.[m]).filter(n => typeof n === 'number'); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };
  const celda = n => typeof n === 'number' ? `<td class="${X.clsNota(n)}">${X.fmt(n)}</td>` : `<td>${X.h(n ?? '')}</td>`;
  const tend = m => { const v = evs.map(e => evalDe(a.id, e).notas[m]).filter(n => typeof n === 'number'); return v.length > 1 ? (v.at(-1) > v.at(-2) ? '↗️' : v.at(-1) < v.at(-2) ? '↘️' : '→') : ''; };
  return `<div class="card" style="overflow-x:auto"><h2>📊 Notas de todas las materias</h2>
    <table class="tabla"><thead><tr><th class="izq">Materia</th>${evs.map(e => `<th>${EVS[e]}</th>`).join('')}<th></th><th title="Media del grupo en la ${EVS[ult]} evaluación">Grupo</th></tr></thead><tbody>
    ${mats.map(m => `<tr><td class="izq">${X.h(nomMat(m))}</td>${evs.map(e => celda(evalDe(a.id, e).notas[m])).join('')}<td>${tend(m)}</td><td class="muted">${X.fmt(mediaGr(m))}</td></tr>`).join('')}
    </tbody><tfoot><tr class="pie"><td class="izq"><b>Media</b></td>${evs.map(e => `<td class="${X.clsNota(evalDe(a.id, e).media)}"><b>${X.fmt(evalDe(a.id, e).media)}</b></td>`).join('')}<td></td><td class="muted">${X.fmt((() => { const v = compa.map(x => evalDe(x.id, ult)?.media).filter(n => n != null); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; })())}</td></tr>
    <tr class="pie"><td class="izq">Suspensas</td>${evs.map(e => `<td class="${evalDe(a.id, e).suspensas >= 3 ? 'n-f' : ''}"><b>${evalDe(a.id, e).suspensas}</b></td>`).join('')}<td></td><td></td></tr></tfoot></table>
    ${evalDe(a.id, ult).materias?.length ? `<p class="small">Pendientes en la ${EVS[ult]}: ${evalDe(a.id, ult).materias.map(m => X.h(nomMat(m))).join(', ')}.</p>` : `<p class="small">✅ Todo aprobado en la ${EVS[ult]} evaluación.</p>`}
    ${evalDe(a.id, ult).obs ? `<p class="small"><b>Acuerdos:</b> ${X.h(evalDe(a.id, ult).obs)}</p>` : ''}
    <p class="muted small">Media sin Religión. ↗️ ↘️ = cambio respecto a la evaluación anterior.</p></div>`;
}

// ---------------- ficha de tutoría del alumno ----------------
// Selector para cambiar de alumno sin salir de la ficha (desplegable + anterior / siguiente).
function selectorAlumno(a) {
  const g = M.get('grupos', a.grupo), al = X.alumnosDe(a.grupo), i = al.findIndex(x => x.id === a.id);
  const ir = x => x ? `tutalumno/${encodeURIComponent(x.id)}` : '';
  return `<div class="card no-imprimir sel-al"><div class="fila" style="gap:6px;flex-wrap:nowrap">
    <button class="btn mini sec" ${i > 0 ? `data-href="${ir(al[i - 1])}"` : 'disabled'} title="Alumno anterior">◀</button>
    <select id="tut-sel-al" aria-label="Cambiar de alumno" style="flex:1;min-width:0">${al.map((x, k) => `<option value="${X.h(x.id)}" ${x.id === a.id ? 'selected' : ''}>${k + 1}. ${X.h(X.nombreAl(x))}${nAmon(x.id) ? ` · ⚖️${nAmon(x.id)}` : ''}</option>`).join('')}</select>
    <button class="btn mini sec" ${i < al.length - 1 ? `data-href="${ir(al[i + 1])}"` : 'disabled'} title="Alumno siguiente">▶</button></div>
    <p class="muted small" style="margin:4px 0 0">${X.h(g?.nombre || '')} · ${i + 1} de ${al.length}</p></div>`;
}
function vTutAlumno(id) {
  const a = M.get('alumnos', id); if (!a) return X.cabecera('Alumno no encontrado', '', '#tutoria');
  const f = ficha(id), r = resumenAl(a);
  const dato = (k, t) => f[k] ? `<div><span class="muted small">${t}</span><br>${X.br(f[k])}</div>` : '';
  const fam = (f.familia || []).map((p, i) => `<li><span class="nom"><b>${X.h(p.nombre || '—')}</b> <span class="muted small">${X.h(p.parentesco || '')}</span>${p.preferente ? ' <span class="chip tutor">contacto preferente</span>' : ''}${p.stilus === 'si' ? ' <span class="chip est-j">Stilus ✓</span>' : p.stilus === 'no' ? ' <span class="chip alerta">sin Stilus</span>' : p.stilus === 'nose' ? ' <span class="chip">Stilus ¿?</span>' : ''}
      <div class="small">${p.tel ? `<a href="tel:${X.h(p.tel.replace(/\s/g, ''))}">📞 ${X.h(p.tel)}</a> ` : ''}${p.email ? `<a href="mailto:${X.h(p.email)}">✉️ ${X.h(p.email)}</a>` : ''}</div>${p.notas ? `<div class="small muted">${X.h(p.notas)}</div>` : ''}</span>
      <button class="icono no" data-act="familiar" data-al="${id}" data-i="${i}" title="Editar">✏️</button></li>`).join('');
  const sep = (f.separar || []).map(x => M.get('alumnos', x)).filter(Boolean);
  const tl = [...r.cts.map(c => ({ f: c.fecha, html: filaContacto(c) })), ...convDe(id).map(c => ({ f: c.fecha, html: filaConv(c) })),
    ...obsDe(id).map(o => ({ f: o.fecha, html: `<li><span class="small fecha-c">${X.fechaCorta(o.fecha)}</span><span class="nom">📝 <span class="chip">${X.h(o.etiqueta || '')}</span>${loteTxt(o, [], false, 'tut_obs')} ${X.br(o.texto)}</span><button class="icono no" data-act="editarObs" data-id="${o.id}">✏️</button></li>` }))]
    .sort((x, y) => y.f.localeCompare(x.f));
  return X.cabecera(`🎓 ${X.h(X.nombreAl(a))}`, `<button class="btn mini sec" data-href="alumno/${encodeURIComponent(id)}">Ficha de clase</button>`, '#tutoria') + selectorAlumno(a) + `
  <div class="card"><div class="fila" style="flex-wrap:wrap;gap:6px">
    <button class="btn mini no" data-act="nuevoContacto" data-al="${id}">+ Contacto familia</button>
    <button class="btn mini sec no" data-act="nuevaConv" data-al="${id}">+ Amonestación / incidencia</button>
    <button class="btn mini sec no" data-act="nuevaObs" data-al="${id}">+ Observación</button>
    <button class="btn mini sec no" data-href="tutfam/${encodeURIComponent(id)}">👪 Registro con la familia</button></div>
    <p class="small" style="margin-top:8px">${textoAsis(r)} · nota media en mis materias ${r.nota != null ? `<b>${X.fmt(r.nota)}</b>` : '—'} · ${r.am} incidencias · ${r.cts.length} contactos con la familia
    ${r.alertas.length ? '<br>' + r.alertas.map(t => `<span class="chip alerta">${X.h(t)}</span>`).join(' ') : ''}</p></div>
  ${fichaNotasAlumno(a)}
  ${X.fichaStilus ? X.fichaStilus(a) : ''}
  <div class="rejilla">
    <div class="card"><div class="fila"><h2>🧾 Datos personales</h2><button class="icono no" data-act="datosTut" data-al="${id}" title="Editar">✏️</button></div>
      <div class="datos-tut">${dato('nacimiento', 'Fecha de nacimiento')}${dato('telAlumno', 'Teléfono del alumno/a')}${dato('emailAlumno', 'Correo del alumno/a')}${dato('direccion', 'Dirección')}${dato('optativas', 'Optativas / itinerario')}${dato('procedencia', 'Centro de procedencia')}${dato('cursoAnterior', 'Curso anterior')}${dato('futuro', 'Estudios o proyecto de futuro')}${dato('repite', 'Repetición / historial')}${dato('salud', '⚕️ Salud relevante')}${dato('neae', 'NEAE / medidas')}${dato('otros', 'Otros')}</div>
      ${['nacimiento', 'telAlumno', 'emailAlumno', 'direccion', 'optativas', 'repite', 'salud', 'neae', 'otros'].some(k => f[k]) ? '' : '<div class="vacio">Sin datos. Pulsa ✏️.</div>'}</div>
    <div class="card"><div class="fila"><h2>👪 Familia</h2><button class="btn mini no" data-act="familiar" data-al="${id}">+ Añadir</button></div>
      ${fam ? `<ul class="lista">${fam}</ul>` : '<div class="vacio">Sin familiares registrados.</div>'}</div>
    <div class="card"><div class="fila"><h2>🪑 Indicaciones de sitio</h2><button class="icono no" data-act="indicSitio" data-al="${id}" title="Editar">✏️</button></div>
      <p class="small">${f.delante ? '⬆️ <b>Debe sentarse delante.</b><br>' : ''}${sep.length ? `↔️ Separar de: ${sep.map(x => X.h(X.nombreAl(x))).join(', ')}<br>` : ''}${f.motivoSitio ? X.h(f.motivoSitio) : ''}${!f.delante && !sep.length && !f.motivoSitio ? '<span class="muted">Ninguna.</span>' : ''}</p></div>
  </div>
  ${CUEST.fichaCuest(a)}
  <div class="card"><h2>Historial de tutoría</h2>${tl.length ? `<ul class="lista">${tl.map(x => x.html).join('')}</ul>` : '<div class="vacio">Sin registros todavía.</div>'}</div>`;
}

// Bloque en la ficha normal del alumno (solo alumnado de la tutoría)
function fichaTutoria(a) {
  const g = M.get('grupos', a.grupo); if (!g?.tutoria) return '';
  const r = resumenAl(a);
  return `<div class="card"><div class="fila"><h2>🎓 Tutoría</h2><button class="btn mini no" data-href="tutalumno/${encodeURIComponent(a.id)}">Abrir ficha de tutoría</button></div>
    <p class="small">${r.am} incidencias · ${r.cts.length} contactos con la familia${r.cts[0] ? ` (último: ${X.fechaCorta(r.cts[0].fecha)})` : ''}${r.alertas.length ? ' · ' + r.alertas.map(t => `<span class="chip alerta">${X.h(t)}</span>`).join(' ') : ''}</p></div>`;
}

// ---------------- formularios ----------------
const opcionesAl = (sel) => { const g = grupoTutoria(); return X.alumnosDe(g.id).map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${X.h(X.nombreAl(a))}</option>`).join(''); };
const opts = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${X.h(typeof v === 'string' ? v : v.t)}</option>`).join('');

// ---------- actuaciones para varios alumnos (lotes) y duplicados ----------
// Una actuación guardada para varios alumnos crea un registro por alumno con el mismo «lote».
const delLote = (col, c) => c?.lote ? M.all(col, x => x.lote === c.lote) : c?.id ? [c] : [];
const enLote = (col, c) => delLote(col, c).length;
// Agrupa una lista de registros por lote: [{ c, als: [ids] }]
function agrupar(xs) {
  const vistos = new Map(), out = [];
  for (const c of xs) {
    if (c.lote && vistos.has(c.lote)) { vistos.get(c.lote).als.push(c.alumno); continue; }
    const g = { c, als: [c.alumno] }; out.push(g); if (c.lote) vistos.set(c.lote, g);
  }
  return out;
}
const chipsAl = als => als.map(id => { const a = M.get('alumnos', id); return `<span class="chip enlace" data-href="tutalumno/${encodeURIComponent(id)}">${X.h(a ? X.nombreAl(a) : '¿?')}</span>`; }).join(' ');
// Casillas de alumnado con «Todos / Ninguno / Invertir»; conResto: opción de anotar a los no marcados
function campoAlumnos(sel, resto = '') {
  const al = X.alumnosDe(grupoTutoria().id);
  return `<label class="campo">Alumnado <span class="muted small" data-cuenta></span>
      <span style="float:right"><button type="button" class="btn mini sec" data-sel="todos">Todos</button> <button type="button" class="btn mini sec" data-sel="nada">Ninguno</button> <button type="button" class="btn mini sec" data-sel="inv">Invertir</button></span></label>
    <div class="al-multi">${al.map(a => `<label><input type="checkbox" name="al_${a.id}" ${sel.has(a.id) ? 'checked' : ''}> ${X.h(X.nombreAl(a))}</label>`).join('')}</div>
    ${resto ? `<label class="check"><input type="checkbox" name="_resto"> <span>${resto}</span></label>` : ''}`;
}
function activarAlumnos(form) {
  const cajas = [...form.querySelectorAll('.al-multi input')], cuenta = form.querySelector('[data-cuenta]');
  const contar = () => { if (cuenta) cuenta.textContent = `(${cajas.filter(c => c.checked).length} de ${cajas.length})`; };
  form.querySelectorAll('[data-sel]').forEach(b => b.onclick = () => { cajas.forEach(c => { c.checked = b.dataset.sel === 'todos' ? true : b.dataset.sel === 'nada' ? false : !c.checked; }); contar(); });
  cajas.forEach(c => c.onchange = contar); contar();
}
// Separa del resultado del formulario los alumnos marcados
function alumnosMarcados(d) {
  const ids = [], resto = [];
  for (const k of Object.keys(d)) if (k.startsWith('al_')) { (d[k] ? ids : resto).push(k.slice(3)); delete d[k]; }
  return { ids, resto };
}
// Guarda la actuación para cada alumno marcado (respeta los registros que ya existían en el lote)
function guardarLote(col, c, d, ids) {
  const previos = delLote(col, c), porAl = new Map(previos.map(x => [x.alumno, x]));
  const lote = ids.length > 1 ? (c.lote || M.uid()) : null;
  for (const p of previos) if (!ids.includes(p.alumno)) M.borrar(col, p.id);
  const out = ids.map(al => { const p = porAl.get(al); const r = { creado: Date.now(), ...(p || {}), ...d, alumno: al, lote }; if (!p) delete r.id; return M.put(col, r, { silencioso: true }); });
  M.tocar(); return out;
}
// Copia sin identidad: para «Duplicar» (nueva fecha, otros alumnos)
const copia = (col, c) => { const { id, lote, creado, mod, segHecho, ...resto } = c; return { ...resto, fecha: hoy(), _sel: new Set(delLote(col, c).map(x => x.alumno)), _copia: true }; };
const pieForm = (c, col) => X.botonesModal('Guardar', c.id ? `<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar${enLote(col, c) > 1 ? ` (${enLote(col, c)})` : ''}</button><button class="btn sec" value="duplicar" formnovalidate title="Crear una copia con otra fecha u otros alumnos">📄 Duplicar</button>` : '');
const tituloForm = (c, col, nuevo, editar) => c._copia ? `📄 Duplicar: ${nuevo.toLowerCase()}` : c.id ? editar + (enLote(col, c) > 1 ? ` · ${enLote(col, c)} alumnos` : '') : nuevo;
// Tras el formulario: borrar, duplicar o guardar. Devuelve los registros guardados o null.
async function cerrarForm(col, c, r, reabrir) {
  if (!r) return null;
  const n = enLote(col, c);
  if (r._accion === 'borrar') { if (confirm(n > 1 ? `¿Borrar esta actuación para los ${n} alumnos?` : '¿Borrar este registro?')) delLote(col, c).forEach(x => M.borrar(col, x.id)); X.pintar(); return null; }
  const { _accion, _resto, ...d } = r;
  const { ids, resto } = alumnosMarcados(d);
  if (_accion === 'duplicar') { const cp = copia(col, { ...c, ...d }); if (ids.length) cp._sel = new Set(ids); reabrir(cp); return null; }
  if (!ids.length) { X.toast('Marca al menos un alumno o alumna.'); reabrir({ ...c, ...d }); return null; }
  const hechos = guardarLote(col, c._copia ? {} : c, d, ids);
  if (_resto && resto.length) guardarLote(col, {}, { ...d, ...RESTO[col] }, resto);
  X.toast(ids.length > 1 ? `Guardado para ${ids.length} alumnos${_resto && resto.length ? ` y ${resto.length} anotados como ${RESTO_TXT[col]}` : ''}.` : 'Guardado.', 4000);
  X.pintar(); return hechos;
}
const RESTO = { tut_contactos: { resultado: 'no-contesta' } };
const RESTO_TXT = { tut_contactos: '«no asiste / no contesta»' };
const selDe = (col, c) => c._sel || new Set(c.id ? delLote(col, c).map(x => x.alumno) : c.alumno ? [c.alumno] : []);

// Correos de las familias de los alumnos marcados (los de contacto preferente; si no hay, todos los que tengan correo)
function correosDe(ids) {
  const out = [], sin = [];
  for (const id of ids) {
    const fam = (ficha(id).familia || []).filter(p => p.email);
    const pref = fam.filter(p => p.preferente);
    const usar = pref.length ? pref : fam;
    if (!usar.length) sin.push(id); usar.forEach(p => out.push(p.email.trim()));
  }
  return { correos: [...new Set(out)], sin };
}
function activarCorreo(form) {
  const b = form.querySelector('[data-correo]'), info = form.querySelector('[data-correo-info]'); if (!b) return;
  const marcados = () => [...form.querySelectorAll('.al-multi input')].filter(c => c.checked).map(c => c.name.slice(3));
  const pintarInfo = () => { const { correos, sin } = correosDe(marcados()); info.textContent = `${correos.length} correo${correos.length === 1 ? '' : 's'}${sin.length ? ` · ${sin.length} sin correo en la ficha` : ''}`; };
  form.querySelectorAll('.al-multi input, [data-sel]').forEach(x => x.addEventListener('click', () => setTimeout(pintarInfo)));
  pintarInfo();
  b.onclick = () => {
    const { correos } = correosDe(marcados());
    if (!correos.length) return alert('Ninguna familia marcada tiene correo en su ficha (Tutoría › alumno › Familia).');
    const q = new URLSearchParams({ bcc: correos.join(','), subject: form.asunto.value || '', body: form.resumen.value || '' }).toString().replace(/\+/g, '%20');
    location.href = 'mailto:?' + q;
  };
}
async function formContacto(c) {
  const col = 'tut_contactos', fam = ficha(c.alumno || '').familia || [];
  const r = await X.modal(`<h2>${tituloForm(c, col, 'Contacto con la familia', 'Editar contacto')}</h2>
    ${campoAlumnos(selDe(col, c), 'Anotar a las familias <b>no marcadas</b> como «No asiste / no contesta» (p. ej., reunión de familias)')}
    <div class="fila"><div style="flex:1"><label class="campo">Tipo</label><select name="tipo">${opts(CONTACTO, c.tipo || 'llamada')}</select></div>
      <div style="flex:1"><label class="campo">Vía (correo o mensaje)</label><select name="canal"><option value="">—</option>${CANAL.map(x => `<option ${x === c.canal ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      <div><label class="campo">Fecha</label><input type="date" name="fecha" required value="${c.fecha || hoy()}"></div>
      <div><label class="campo">Hora</label><input type="time" name="hora" value="${X.h(c.hora || '')}" style="width:100px"></div></div>
    <div class="fila"><div style="flex:1"><label class="campo">Con</label><input name="con" list="dl-con" value="${X.h(c.con || '')}" placeholder="Madre, padre, alumno/a…">
      <datalist id="dl-con">${['Madre', 'Padre', 'Madre y padre', 'Tutor/a legal', 'Alumno/a', 'Familia y alumno/a', 'Familias del grupo', ...fam.map(p => p.nombre)].map(x => `<option value="${X.h(x)}">`).join('')}</datalist></div>
      <div style="flex:1"><label class="campo">Lo pide</label><select name="inicia">${opts({ tutor: 'El tutor', familia: 'La familia', otro: 'Otro (Jefatura, Orientación…)' }, c.inicia || 'tutor')}</select></div></div>
    <div class="fila"><div style="flex:1"><label class="campo">Motivo</label><select name="motivo">${MOTIVO.map(m => `<option ${m === c.motivo ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      <div style="flex:1"><label class="campo">Resultado</label><select name="resultado">${opts(RESULTADO, c.resultado || 'hecho')}</select></div></div>
    <label class="campo">Asunto (para correos y mensajes)</label><input name="asunto" value="${X.h(c.asunto || '')}" placeholder="Reunión inicial de familias">
    <label class="campo">Qué se habló / texto del mensaje ${PL.selector('mensaje', 'resumen')} ${X.dictarBtn('resumen')}</label><textarea name="resumen" rows="4">${X.h(c.resumen || '')}</textarea>
    <p class="small"><button type="button" class="btn mini sec" data-correo title="Abre tu programa de correo con las direcciones de las familias marcadas en copia oculta (CCO)">📧 Abrir en mi correo (CCO a las familias marcadas)</button> <span class="muted" data-correo-info></span></p>
    <label class="campo">Acuerdos ${X.dictarBtn('acuerdos')}</label><textarea name="acuerdos" rows="2">${X.h(c.acuerdos || '')}</textarea>
    <div class="fila"><div><label class="campo">Seguimiento el</label><input type="date" name="seguimiento" value="${c.seguimiento || ''}"></div>
      <label class="check" style="margin-top:22px"><input type="checkbox" name="segHecho" ${c.segHecho ? 'checked' : ''}> seguimiento hecho</label></div>
    ${pieForm(c, col)}`, { onOpen: f => { activarAlumnos(f); PL.activar(f); activarCorreo(f); } });
  await cerrarForm(col, c, r, formContacto);
}

async function formConv(c) {
  const col = 'tut_convivencia';
  const r = await X.modal(`<h2>${tituloForm(c, col, 'Amonestación / incidencia', 'Editar registro')}</h2>
    ${campoAlumnos(selDe(col, c))}
    <div class="fila"><div style="flex:1"><label class="campo">Tipo</label><select name="tipo">${opts(CONV, c.tipo || 'amon-oral')}</select></div>
      <div><label class="campo">Fecha</label><input type="date" name="fecha" required value="${c.fecha || hoy()}"></div></div>
    <div class="fila"><div style="flex:1"><label class="campo">Hora / clase</label><input name="franja" value="${X.h(c.franja || '')}" placeholder="3.ª · Matemáticas"></div>
      <div style="flex:1"><label class="campo">Profesor/a que la pone</label><input name="profesor" value="${X.h(c.profesor || '')}"></div></div>
    <label class="campo">Qué pasó ${X.dictarBtn('descripcion')}</label><textarea name="descripcion" rows="3">${X.h(c.descripcion || '')}</textarea>
    <label class="campo">Medida</label><input name="medida" list="dl-med" value="${X.h(c.medida || '')}"><datalist id="dl-med">${MEDIDAS.map(m => `<option value="${m}">`).join('')}</datalist>
    <div class="fila" style="flex-wrap:wrap">
      <label class="check"><input type="checkbox" name="familia" ${c.familia ? 'checked' : ''}> Familia informada</label>
      <input name="via" value="${X.h(c.via || '')}" placeholder="por llamada, Stilus…" style="flex:1;min-width:140px">
      <label class="check"><input type="checkbox" name="jefatura" ${c.jefatura ? 'checked' : ''}> Comunicada a Jefatura</label>
      <label class="check"><input type="checkbox" name="stilus" ${c.stilus ? 'checked' : ''}> Anotada en Stilus</label></div>
    ${pieForm(c, col)}`, { onOpen: activarAlumnos });
  const hechos = await cerrarForm(col, c, r, formConv);
  const muchos = (hechos || []).filter(n => n.tipo !== 'positivo' && nAmon(n.alumno) >= UMBRAL_AMON);
  if (muchos.length) X.toast(`⚠️ ${muchos.map(n => `${X.nombreAl(M.get('alumnos', n.alumno) || {})} lleva ${nAmon(n.alumno)}`).join(' · ')} incidencias.`, 5000);
}

async function formObs(o) {
  const col = 'tut_obs';
  const r = await X.modal(`<h2>${tituloForm(o, col, 'Observación', 'Editar observación')}</h2>
    ${campoAlumnos(selDe(col, o))}
    <div class="fila"><div style="flex:1"><label class="campo">Etiqueta</label><select name="etiqueta">${ETIQ.map(m => `<option ${m === o.etiqueta ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      <div><label class="campo">Fecha</label><input type="date" name="fecha" required value="${o.fecha || hoy()}"></div></div>
    <label class="campo">Texto ${X.dictarBtn('texto')}</label><textarea name="texto" rows="4" required>${X.h(o.texto || '')}</textarea>
    ${pieForm(o, col)}`, { onOpen: activarAlumnos });
  await cerrarForm(col, o, r, formObs);
}

// ---------------- acciones ----------------
const ACCIONES = {
  tabTut({ t }) { tabTut = t; X.router(); },
  evTut({ e }) { evTut = Number(e); X.pintar(); },
  async importarActa({ archivo } = {}) {
    const f = archivo instanceof File ? archivo : await X.elegirArchivo('.pdf,application/pdf'); if (!f) return;
    let datos;
    try { datos = await AC.leerActa(f); } catch (e) { return X.toast(e.message, 6000); }
    const al = X.alumnosDe(grupoTutoria().id), idx = new Map(al.map(a => [claveNom(`${a.apellidos}, ${a.nombre}`), a.id]));
    const mapa = {};
    for (const x of datos.alumnos) {
      const k = claveNom(x.nombre);
      let id = idx.get(k);
      if (!id) { const [ap, no] = k.split(', '); id = al.find(a => claveNom(a.apellidos) === ap && claveNom(a.nombre).split(' ')[0] === (no || '').split(' ')[0])?.id; }
      mapa[x.nombre] = id || (al.some(a => !a.ficticio) ? '' : 'nuevo');
    }
    IMPACTA = { datos, ev: datos.ev ?? evTut, mapa };
    tabTut = 'evaluaciones'; if (!/^#tutoria$/.test(location.hash)) location.hash = 'tutoria'; X.pintar();
  },
  actaCancelar() { IMPACTA = null; X.pintar(); },
  actaConfirmar() {
    const g = grupoTutoria(), { datos, ev, mapa } = IMPACTA;
    if (Object.values(mapa).includes('nuevo')) for (const a of X.alumnosDe(g.id).filter(a => a.ficticio)) M.borrar('alumnos', a.id);
    let n = 0, nuevos = 0;
    for (const x of datos.alumnos) {
      let id = mapa[x.nombre]; if (!id) continue;
      if (id === 'nuevo') {
        const [ap, no] = x.nombre.split(',').map(s => s.trim());
        const t = s => (s || '').toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
        id = M.put('alumnos', { grupo: g.id, apellidos: t(ap), nombre: t(no) }, { silencioso: true }).id; nuevos++;
      }
      const rid = `${id}|ev${ev}`, prev = M.get('tut_evals', rid) || { id: rid, alumno: id, ev };
      const rs = AC.resumenNotas(x.notas);
      M.put('tut_evals', { ...prev, notas: x.notas, comps: x.comps, suspensas: rs.suspensas, materias: rs.materias, media: rs.media, origen: 'acta' }, { silencioso: true });
      n++;
    }
    M.tocar(); evTut = ev; IMPACTA = null;
    X.toast(`Acta importada: ${n} alumnos${nuevos ? ` (${nuevos} nuevos)` : ''} · ${datos.materias.length} materias.`, 5000); X.pintar();
  },
  filtroCt({ t }) { filtroContacto = t; X.pintar(); },
  famModo({ m }) { famModo = m; X.pintar(); },
  famStilus({ al, i }) { const f = ficha(al), fam = [...(f.familia || [])]; if (!fam[i]) return; fam[i] = { ...fam[i], stilus: 'si', stilusFecha: M.iso(new Date()) }; M.put('tut_fichas', { ...f, familia: fam }); X.toast('Marcado: ya tiene usuario de Stilus.'); X.pintar(); },
  famPer({ p }) { famPer = p; X.pintar(); },
  trimInf({ n }) { trimInf = Number(n); X.pintar(); },
  irFamilias() { tabTut = 'familias'; location.hash = 'tutoria'; X.router(); },
  nuevoContacto({ al, tipo }) { return formContacto(tipo === 'reunion' ? { tipo, con: 'Familias del grupo', motivo: 'Seguimiento', inicia: 'tutor' } : tipo ? { tipo, alumno: al, canal: tipo === 'correo' ? 'Correo electrónico' : '' } : { alumno: al }); },
  editarContacto({ id }) { return formContacto(M.get('tut_contactos', id)); },
  segHecho({ id }) { const c = M.get('tut_contactos', id); M.put('tut_contactos', { ...c, segHecho: true }); X.pintar(); },
  nuevaConv({ al }) { return formConv({ alumno: al }); },
  editarConv({ id }) { return formConv(M.get('tut_convivencia', id)); },
  nuevaObs({ al }) { return formObs({ alumno: al }); },
  editarObs({ id }) { return formObs(M.get('tut_obs', id)); },
  agendaHecho({ id }) { const x = M.get('tut_agenda', id); M.put('tut_agenda', { ...x, hecho: !x.hecho }); X.pintar(); },
  async editarAgenda({ id }, _b, copiaDe) {
    const x = copiaDe || (id ? M.get('tut_agenda', id) : { grupo: grupoTutoria().id, fecha: hoy(), tipo: 'grupal' });
    const r = await X.modal(`<h2>${copiaDe ? '📄 Duplicar actuación del PAT' : id ? 'Editar actuación' : 'Nueva actuación del PAT'}</h2>
      <label class="campo">Título</label><input name="titulo" required value="${X.h(x.titulo || '')}" placeholder="Técnicas de estudio, elección de modalidad…">
      <div class="fila"><div style="flex:1"><label class="campo">Tipo</label><select name="tipo">${opts(AGENDA, x.tipo)}</select></div>
        <div><label class="campo">Fecha</label><input type="date" name="fecha" required value="${x.fecha}"></div><div><label class="campo">Hora</label><input type="time" name="hora" value="${X.h(x.hora || '')}" style="width:100px"></div></div>
      <label class="campo">Notas ${X.dictarBtn('notas')}</label><textarea name="notas" rows="3">${X.h(x.notas || '')}</textarea>
      <label class="check"><input type="checkbox" name="hecho" ${x.hecho ? 'checked' : ''}> Hecho</label>
      ${X.botonesModal('Guardar', id ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button><button class="btn sec" value="duplicar" formnovalidate>📄 Duplicar</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') { M.borrar('tut_agenda', id); return X.pintar(); }
    if (r._accion === 'duplicar') { const { _accion, hecho, ...d } = r; return ACCIONES.editarAgenda({}, null, { grupo: x.grupo, ...d, fecha: hoy(), hecho: false }); }
    const { _accion, ...d } = r; M.put('tut_agenda', { ...x, ...d }); X.pintar();
  },
  async datosTut({ al }) {
    const f = ficha(al);
    const campo = (k, t, area) => `<label class="campo">${t}</label>${area ? `<textarea name="${k}" rows="2">${X.h(f[k] || '')}</textarea>` : `<input name="${k}" value="${X.h(f[k] || '')}">`}`;
    const r = await X.modal(`<h2>Datos personales</h2>
      <div class="fila"><div style="flex:1">${campo('nacimiento', 'Fecha de nacimiento')}</div><div style="flex:1">${campo('telAlumno', 'Teléfono del alumno/a')}</div></div>
      ${campo('emailAlumno', 'Correo del alumno/a')}${campo('direccion', 'Dirección')}${campo('optativas', 'Optativas / itinerario')}
      <div class="fila"><div style="flex:1">${campo('procedencia', 'Centro de procedencia')}</div><div style="flex:1">${campo('cursoAnterior', 'Curso anterior (año y grupo)')}</div></div>
      ${campo('futuro', 'Qué quiere estudiar o hacer en el futuro', true)}
      ${campo('repite', 'Repetición / historial', true)}${campo('salud', 'Salud relevante (alergias, medicación…)', true)}${campo('neae', 'NEAE / medidas de atención', true)}${campo('otros', 'Otros', true)}
      <p class="muted small">Datos de categoría especial (salud): anota solo lo necesario para la atención educativa.</p>
      ${X.botonesModal()}`);
    if (!r) return; const { _accion, ...d } = r; M.put('tut_fichas', { ...f, ...d }); X.pintar();
  },
  async familiar({ al, i }) {
    const f = ficha(al), fam = [...(f.familia || [])], p = i != null ? fam[Number(i)] : {};
    const r = await X.modal(`<h2>${i != null ? 'Editar familiar' : 'Nuevo familiar'}</h2>
      <div class="fila"><div style="flex:2"><label class="campo">Nombre</label><input name="nombre" required value="${X.h(p.nombre || '')}"></div>
        <div style="flex:1"><label class="campo">Parentesco</label><input name="parentesco" list="dl-par" value="${X.h(p.parentesco || '')}"><datalist id="dl-par">${['Madre', 'Padre', 'Tutor/a legal', 'Abuelo/a', 'Otro'].map(x => `<option value="${x}">`).join('')}</datalist></div></div>
      <div class="fila"><div style="flex:1"><label class="campo">Teléfono</label><input type="tel" name="tel" value="${X.h(p.tel || '')}"></div><div style="flex:1"><label class="campo">Correo</label><input type="email" name="email" value="${X.h(p.email || '')}"></div></div>
      <label class="campo">¿Tiene usuario de Stilus Familias? <span class="muted small">(ver notas y justificar faltas)</span></label><select name="stilus">${[['', 'Sin dato'], ['si', 'Sí'], ['no', 'No'], ['nose', 'No lo sabe']].map(([v, t]) => `<option value="${v}" ${(p.stilus || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <label class="campo">Notas (custodia, horario para llamar…)</label><input name="notas" value="${X.h(p.notas || '')}">
      <label class="check"><input type="checkbox" name="preferente" ${p.preferente ? 'checked' : ''}> Contacto preferente</label>
      ${X.botonesModal('Guardar', i != null ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Quitar</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') fam.splice(Number(i), 1);
    else { const { _accion, ...d } = r; if (d.stilus !== (p.stilus || '')) d.stilusFecha = M.iso(new Date()); else if (p.stilusFecha) d.stilusFecha = p.stilusFecha; if (i != null) fam[Number(i)] = d; else fam.push(d); }
    M.put('tut_fichas', { ...f, familia: fam }); X.pintar();
  },
  async indicSitio({ al }) {
    const f = ficha(al), g = grupoTutoria();
    const otros = X.alumnosDe(g.id).filter(a => a.id !== al);
    const r = await X.modal(`<h2>Indicaciones de sitio</h2>
      <label class="check"><input type="checkbox" name="delante" ${f.delante ? 'checked' : ''}> Debe sentarse en las primeras filas</label>
      <label class="campo">Separar de</label><div class="crit-sel">${otros.map(o => `<label class="check"><input type="checkbox" name="s_${o.id}" ${(f.separar || []).includes(o.id) ? 'checked' : ''}> ${X.h(X.nombreAl(o))}</label>`).join('')}</div>
      <label class="campo">Motivo / notas</label><input name="motivoSitio" value="${X.h(f.motivoSitio || '')}" placeholder="Vista, audición, atención…">
      ${X.botonesModal()}`);
    if (!r) return;
    const separar = otros.filter(o => r['s_' + o.id]).map(o => o.id);
    M.put('tut_fichas', { ...f, delante: !!r.delante, separar, motivoSitio: r.motivoSitio });
    // la separación es mutua
    for (const o of otros) { const fo = ficha(o.id), s = new Set(fo.separar || []); const tenia = s.has(al);
      if (separar.includes(o.id) && !tenia) { s.add(al); M.put('tut_fichas', { ...fo, separar: [...s] }, { silencioso: true }); }
      if (!separar.includes(o.id) && tenia) { s.delete(al); M.put('tut_fichas', { ...fo, separar: [...s] }, { silencioso: true }); } }
    M.tocar(); X.pintar();
  },
  // --- plano ---
  sitio({ s }) { clicSitio(s); },
  sinSitio({ al }) { selPlano = selPlano === 'al:' + al ? null : 'al:' + al; X.pintar(); },
  async confAula() {
    const p = planoActivo(), g = grupoTutoria();
    const r = await X.modal(`<h2>Forma del aula</h2>
      <div class="fila"><div><label class="campo">Filas</label><input type="number" name="filas" min="1" max="9" value="${p.filas}" style="width:70px"></div>
        <div><label class="campo">Mesas por fila</label><input type="number" name="bloques" min="1" max="6" value="${p.bloques}" style="width:70px"></div>
        <div><label class="campo">Puestos por mesa</label><select name="plazas">${[1, 2, 3].map(n => `<option ${n === p.plazas ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="fila"><div style="flex:1"><label class="campo">Puerta</label><select name="puerta">${opts({ izq: 'A la izquierda', der: 'A la derecha' }, p.puerta)}</select></div>
        <div style="flex:1"><label class="campo">Ventanas</label><select name="ventanas">${opts({ der: 'A la derecha', izq: 'A la izquierda' }, p.ventanas)}</select></div>
        <div style="flex:1"><label class="campo">Mesa del profesor</label><select name="profe">${opts({ izq: 'A la izquierda', der: 'A la derecha' }, p.profe || 'izq')}</select></div></div>
      <p class="muted small">Si quitas puestos ocupados, esos alumnos pasan a «Sin sitio».</p>${X.botonesModal()}`);
    if (!r) return;
    const n = { ...p, filas: Number(r.filas), bloques: Number(r.bloques), plazas: Number(r.plazas), puerta: r.puerta, ventanas: r.ventanas, profe: r.profe };
    const validos = new Set(asientos(n).map(s => s.id));
    n.sitios = Object.fromEntries(Object.entries(p.sitios || {}).filter(([s]) => validos.has(s)));
    guardarPlano(n, g); X.pintar();
  },
  vistaPlano() { const p = planoActivo(); guardarPlano({ ...p, desdeProf: !p.desdeProf }); X.pintar(); },
  async repartir() {
    const g = grupoTutoria();
    const r = await X.modal(`<h2>🔀 Nueva distribución</h2>
      <label class="campo">Criterio</label><select name="criterio">${opts({
        mezcla: 'Por calificaciones · mezclar niveles (cada mesa: uno alto con uno bajo)',
        refuerzo: 'Por calificaciones · más apoyo delante (notas bajas en las primeras filas)',
        aleatorio: 'Al azar', alfabetico: 'Por orden de lista' }, 'mezcla')}</select>
      <label class="check"><input type="checkbox" name="indic" checked> Respetar las indicaciones (delante / separar)</label>
      <label class="campo">Motivo</label><input name="motivo" value="Cambio de sitio" placeholder="Tras la 1.ª evaluación, por convivencia…">
      <p class="muted small">Las notas son la media de tus materias o, si las has anotado, las suspensas de la última sesión de evaluación. Se guarda como una distribución nueva: la anterior queda en el historial.</p>
      ${X.botonesModal('Repartir')}`);
    if (!r) return;
    const p = planoActivo();
    const { sitios, avisos } = repartir(X.alumnosDe(g.id), p, r.criterio, !!r.indic);
    M.put('tut_planos', { ...p, id: undefined, fecha: hoy(), motivo: r.motivo || 'Cambio de sitio', sitios, creado: Date.now() });
    verPlano = null; selPlano = null;
    X.toast(avisos.length ? avisos.join(' ') : 'Nueva distribución hecha.', 5000); X.pintar();
  },
  async copiaPlano() {
    const p = planoActivo();
    const r = await X.modal(`<h2>Guardar como distribución nueva</h2><label class="campo">Motivo</label><input name="motivo" required placeholder="Cambio por indicación del equipo docente…">${X.botonesModal()}`);
    if (!r) return;
    M.put('tut_planos', { ...p, id: undefined, fecha: hoy(), motivo: r.motivo, creado: Date.now() }); verPlano = null; X.pintar();
  },
  verPlano({ id }) { verPlano = id || null; selPlano = null; X.pintar(); },
  restaurarPlano({ id }) { const p = M.get('tut_planos', id); M.put('tut_planos', { ...p, id: undefined, fecha: hoy(), motivo: `Recuperada la del ${X.fechaCorta(p.fecha)}`, creado: Date.now() }); verPlano = null; X.pintar(); },
  borrarPlano({ id }) { if (confirm('¿Borrar esta distribución del historial?')) { M.borrar('tut_planos', id); verPlano = null; X.pintar(); } },
  imprimirPlano() { X.imprimir(true); }
};

function onChange(e) {
  const t = e.target;
  if (t.id === 'tut-sel-al') { location.hash = 'tutalumno/' + encodeURIComponent(t.value); return; }
  if (IMPACTA && t.id === 'acta-ev') { IMPACTA.ev = Number(t.value); return; }
  if (IMPACTA && t.matches?.('.acta-al')) { IMPACTA.mapa[t.dataset.n] = t.value; return X.pintar(); }
  if (!t.matches?.('.tev-in')) return;
  if (/^informe\d$/.test(t.dataset.k)) { M.put('tut_evals', { id: `${t.dataset.al}|inf${t.dataset.k.slice(7)}`, texto: t.value }); return; }
  if (t.dataset.k === 'grupo') { M.put('tut_evals', { id: `${t.dataset.al}|ev${evTut}|grupo`, texto: t.value }); return; }
  const id = `${t.dataset.al}|ev${evTut}`, r = M.get('tut_evals', id) || { id, alumno: t.dataset.al, ev: evTut };
  M.put('tut_evals', { ...r, [t.dataset.k]: t.dataset.k === 'suspensas' ? (t.value === '' ? null : Number(t.value)) : t.value });
}

// ======================================================================
// Plano del aula
// ======================================================================
const PLANO_DEF = { filas: 5, bloques: 3, plazas: 2, puerta: 'izq', ventanas: 'der', desdeProf: false, sitios: {} };
const planosDe = gid => M.all('tut_planos', p => p.grupo === gid).sort((a, b) => (b.fecha + String(b.creado || 0).padStart(15, '0')).localeCompare(a.fecha + String(a.creado || 0).padStart(15, '0')));
function planoActivo() {
  const g = grupoTutoria();
  if (verPlano) { const v = M.get('tut_planos', verPlano); if (v) return v; }
  return planosDe(g.id)[0] || { ...PLANO_DEF, grupo: g.id, fecha: hoy(), motivo: 'Distribución inicial' };
}
function guardarPlano(p, g = grupoTutoria()) { return M.put('tut_planos', { ...PLANO_DEF, ...p, grupo: g.id, creado: p.creado || Date.now() }); }
// Asientos ordenados de delante (fila 1) a atrás; dentro de cada fila, mesa a mesa.
function asientos(p) {
  const out = [];
  for (let f = 1; f <= p.filas; f++) for (let b = 1; b <= p.bloques; b++) for (let s = 1; s <= p.plazas; s++) out.push({ id: `f${f}m${b}p${s}`, f, b, s, mesa: `f${f}m${b}` });
  return out;
}
const puntuacion = a => {
  const r = resumenAl(a);
  if (r.ultEv?.suspensas != null) return 10 - 2 * r.ultEv.suspensas;
  return r.nota ?? 5;
};
const barajar = xs => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function repartir(al, p, criterio, indic) {
  const seats = asientos(p), avisos = [];
  let L;
  if (criterio === 'alfabetico') L = [...al];
  else if (criterio === 'aleatorio') L = barajar(al);
  else {
    const orden = barajar(al).map(a => ({ a, n: puntuacion(a) })).sort((x, y) => y.n - x.n).map(x => x.a);
    if (criterio === 'refuerzo') L = orden.reverse();
    else { // mezcla: alto + bajo en cada mesa
      const pares = []; let i = 0, j = orden.length - 1;
      while (i <= j) { const m = [orden[i++]]; for (let k = 1; k < p.plazas && i <= j; k++) m.push(orden[j--]); pares.push(m); }
      L = barajar(pares).flat();
    }
  }
  const F = Object.fromEntries(al.map(a => [a.id, ficha(a.id)]));
  if (indic) { const del = L.filter(a => F[a.id].delante); L = [...del, ...L.filter(a => !F[a.id].delante)]; }
  if (L.length > seats.length) avisos.push(`⚠️ Hay ${L.length} alumnos y ${seats.length} puestos: ${L.length - seats.length} quedan sin sitio.`);
  const sitios = {}; L.slice(0, seats.length).forEach((a, i) => { sitios[seats[i].id] = a.id; });
  if (indic) {
    const mesaDe = {}; const recalc = () => { for (const k in mesaDe) delete mesaDe[k]; for (const s of seats) if (sitios[s.id]) mesaDe[sitios[s.id]] = s; };
    const choca = (aid, s) => (F[aid].separar || []).some(o => { const so = mesaDe[o]; return so && so.mesa === s.mesa && sitios[s.id] !== o; });
    const conflicto = () => { recalc(); return seats.find(s => sitios[s.id] && choca(sitios[s.id], s)); };
    let c, n = 0;
    while ((c = conflicto()) && n++ < 400) {
      const cand = barajar(seats.filter(s => s.mesa !== c.mesa && sitios[s.id] && !F[sitios[s.id]].delante && (!F[sitios[c.id]].delante || s.f <= 2)));
      const s2 = cand[0]; if (!s2) break;
      [sitios[c.id], sitios[s2.id]] = [sitios[s2.id], sitios[c.id]];
    }
    if (conflicto()) avisos.push('⚠️ No he podido separar a todos: revisa el plano.');
  }
  return { sitios, avisos };
}

function clicSitio(sid) {
  const p = planoActivo(), sitios = { ...(p.sitios || {}) };
  if (!selPlano) { selPlano = 'seat:' + sid; return X.pintar(); }
  if (selPlano === 'seat:' + sid) { selPlano = null; return X.pintar(); }
  mover(selPlano, 'seat:' + sid, sitios, p);
}
function mover(origen, destino, sitios = { ...(planoActivo().sitios || {}) }, p = planoActivo()) {
  const [to, vo] = origen.split(':'), [td, vd] = destino.split(':');
  if (td === 'seat') {
    if (to === 'seat') { [sitios[vo], sitios[vd]] = [sitios[vd], sitios[vo]]; }
    else { for (const k in sitios) if (sitios[k] === vo) delete sitios[k]; sitios[vd] = vo; }
  } else if (td === 'tray' && to === 'seat') delete sitios[vo];
  for (const k in sitios) if (!sitios[k]) delete sitios[k];
  selPlano = null;
  guardarPlano({ ...p, sitios }); X.pintar();
}
function onDragStart(e) {
  const el = e.target.closest?.('[data-drag]'); if (!el) return;
  e.dataTransfer.setData('text/plain', el.dataset.drag); e.dataTransfer.effectAllowed = 'move';
}
function onDrop(e) {
  const d = e.target.closest?.('.puesto, .sin-sitio'); if (!d) return;
  e.preventDefault(); d.classList.remove('sobre');
  const o = e.dataTransfer.getData('text/plain'); if (!o) return;
  mover(o, d.classList.contains('puesto') ? 'seat:' + d.dataset.s : 'tray:');
}

function tPlano(g, al) {
  const p = planoActivo(), hist = planosDe(g.id), seats = asientos(p);
  const ocupado = new Set(Object.values(p.sitios || {}));
  const sinSitio = al.filter(a => !ocupado.has(a.id));
  const F = Object.fromEntries(al.map(a => [a.id, ficha(a.id)]));
  const corto = a => { const ap = (a.apellidos || '').split(' ')[0]; return `<b>${X.h(a.nombre)}</b><span>${X.h(ap)}</span>`; };
  const filas = [];
  for (let f = 1; f <= p.filas; f++) {
    const mesas = [];
    for (let b = 1; b <= p.bloques; b++) {
      const puestos = seats.filter(s => s.f === f && s.b === b).map(s => {
        const a = M.get('alumnos', p.sitios?.[s.id]);
        const sel = selPlano === 'seat:' + s.id;
        const marca = a ? `${F[a.id]?.delante ? '<i title="Debe ir delante">⬆️</i>' : ''}${(F[a.id]?.separar || []).length ? '<i title="Tiene indicación de separar">↔️</i>' : ''}` : '';
        return `<div class="puesto ${sel ? 'sel' : ''} ${a ? 'ocupado' : 'libre'}" data-act="sitio" data-s="${s.id}" ${a ? `data-drag="seat:${s.id}" draggable="true"` : ''}>
          <div class="pupitre">${a ? `<div class="etiqueta">${corto(a)}</div>${marca ? `<div class="marcas">${marca}</div>` : ''}` : '<div class="etiqueta vacia">libre</div>'}</div>
          <div class="silla"><span></span></div></div>`;
      }).join('');
      mesas.push(`<div class="mesa mesa-${p.plazas}">${puestos}</div>`);
    }
    filas.push(`<div class="fila-aula"><span class="n-fila">${f}</span>${mesas.join('')}</div>`);
  }
  if (p.desdeProf) filas.reverse();
  const mesaProf = `<div class="mesa-prof"><div class="tablero">Mesa del profesor</div><div class="silla-prof"></div></div>`, pizarra = `<div class="pizarra"><span>Pizarra</span><div class="repisa"></div></div>`;
  const profIzq = (p.profe || 'izq') === 'izq';
  const frente = `<div class="frente">${profIzq ? mesaProf + pizarra : pizarra + mesaProf}</div>`;
  const conflictos = [];
  for (const s of seats) { const a = p.sitios?.[s.id]; if (!a) continue;
    for (const o of F[a]?.separar || []) { const so = seats.find(x => p.sitios?.[x.id] === o); if (so && so.f === s.f && so.b === s.b && a < o) conflictos.push(`${X.nombreAl(M.get('alumnos', a))} y ${X.nombreAl(M.get('alumnos', o))}`); }
    if (F[a]?.delante && s.f > 2) conflictos.push(`${X.nombreAl(M.get('alumnos', a))} debería ir delante`); }
  return `<div class="card no-imprimir"><div class="fila" style="flex-wrap:wrap;gap:6px">
      <h2>🪑 ${verPlano ? `Distribución del ${X.fechaCorta(p.fecha)}` : 'Distribución actual'}</h2>
      ${verPlano ? `<button class="btn mini no" data-act="restaurarPlano" data-id="${p.id}">↩️ Volver a usar esta</button><button class="btn mini sec no" data-act="verPlano" data-id="">Ver la actual</button>`
        : `<button class="btn mini no" data-act="repartir">🔀 Repartir</button><button class="btn mini sec no" data-act="copiaPlano">📌 Guardar como nueva</button>`}
      <button class="btn mini sec no" data-act="confAula">⚙️ Forma del aula</button>
      <button class="btn mini sec no" data-act="vistaPlano">🔄 ${p.desdeProf ? 'Ver desde el alumnado' : 'Ver desde la mesa del profesor'}</button>
      <button class="btn mini sec no" data-act="imprimirPlano">🖨️ Imprimir / PDF</button></div>
    <p class="small muted">${X.h(p.motivo || '')}${p.fecha ? ' · ' + X.fechaCorta(p.fecha) : ''}. Arrastra un pupitre a otro para cambiarlos de sitio, o toca uno y luego otro.</p>
    ${conflictos.length ? `<div class="aviso"><span>⚠️ ${conflictos.map(X.h).join(' · ')}</span></div>` : ''}</div>
  <div class="aula-marco">
    <div class="aula ${p.desdeProf ? 'desde-prof' : ''} puerta-${p.puerta} ventanas-${p.ventanas}">
      <div class="titulo-aula">${X.h(g.nombre)} · ${X.h(p.motivo || '')} · ${p.fecha ? X.fechaCorta(p.fecha) : ''}</div>
      ${p.desdeProf ? '' : frente}
      <div class="suelo">${filas.join('')}</div>
      ${p.desdeProf ? frente : ''}
      <div class="ventanas"><span></span><span></span><span></span></div><div class="puerta"></div>
    </div>
  </div>
  <div class="card no-imprimir sin-sitio" data-drag-tray>
    <h2>Sin sitio (${sinSitio.length})</h2>
    ${sinSitio.length ? `<p>${sinSitio.map(a => `<span class="chip ficha-al ${selPlano === 'al:' + a.id ? 'sel' : ''}" draggable="true" data-drag="al:${a.id}" data-act="sinSitio" data-al="${a.id}">${X.h(X.nombreAl(a))}</span>`).join(' ')}</p>
      <p class="muted small">Toca un nombre y luego un pupitre, o arrástralo. Para quitar a alguien de su sitio, arrástralo aquí.</p>` : '<p class="small muted">Todo el alumnado tiene sitio. Arrastra un pupitre aquí para dejarlo libre.</p>'}
  </div>
  ${hist.length > 1 || verPlano ? `<div class="card no-imprimir"><h2>📚 Historial de distribuciones</h2><ul class="lista">${hist.map((x, i) => `<li class="${(verPlano ? verPlano === x.id : i === 0) ? 'on' : ''}">
      <span class="small fecha-c">${X.fechaCorta(x.fecha)}</span><span class="nom enlace" data-act="verPlano" data-id="${i === 0 ? '' : x.id}">${X.h(x.motivo || '')}${i === 0 ? ' <span class="chip tutor">actual</span>' : ''}</span>
      ${i ? `<button class="icono no" data-act="borrarPlano" data-id="${x.id}" title="Borrar">🗑️</button>` : ''}</li>`).join('')}</ul></div>` : ''}`;
}

// ======================================================================
// Informes de actuaciones con familias: contactos reales e intentos, del grupo y de cada alumno.
// ======================================================================
const UMBRAL_INTENTOS = 3;
let famModo = 'lista', famPer = 'curso';
const PERIODOS = () => ({ curso: { t: 'Todo el curso', ini: '0000', fin: '9999' }, ...Object.fromEntries(CAL.TRIM.map(t => [String(t.n), { t: `${t.n}.º trimestre`, ini: t.ini, fin: t.fin }])) });
function estadoFamilia(id, cts = contactosDe(id)) {
  const reales = cts.filter(contactoReal), intentos = cts.filter(c => !contactoReal(c));
  const ultReal = reales[0]?.fecha || null;
  const seguidos = intentos.filter(c => !ultReal || c.fecha > ultReal).length;   // intentos después del último contacto real
  return { reales, intentos, ultReal, ultIntento: intentos[0]?.fecha || null, seguidos };
}
const sinExito = al => al.map(a => ({ a, e: estadoFamilia(a.id) })).filter(x => x.e.seguidos >= UMBRAL_INTENTOS);
function avisoIntentos(al, conBoton = false) {
  const xs = sinExito(al); if (!xs.length) return '';
  return `<div class="aviso"><span>📵 ${xs.length === 1 ? 'Una familia acumula' : xs.length + ' familias acumulan'} ${UMBRAL_INTENTOS} o más intentos sin contacto real: ${xs.map(x => `<b class="enlace" data-href="tutfam/${encodeURIComponent(x.a.id)}">${X.h(X.nombreAl(x.a))}</b> (${x.e.seguidos})`).join(', ')}. Prueba otra vía (llamada, Stilus, carta certificada) y, si sigue sin respuesta, comunícalo a Jefatura de Estudios.</span>${conBoton ? '<button class="btn mini sec" data-act="irFamilias">Ver</button>' : ''}</div>`;
}

function informeFamilias(g, al) {
  const P = PERIODOS(), p = P[famPer] || P.curso; famPer = P[famPer] ? famPer : 'curso';
  const ids = new Set(al.map(a => a.id)), dentro = c => c.fecha >= p.ini && c.fecha <= p.fin;
  const cts = M.all('tut_contactos', c => ids.has(c.alumno) && dentro(c));
  const reales = cts.filter(contactoReal), intentos = cts.filter(c => !contactoReal(c));
  const lotes = agrupar(cts.slice().sort(ordenCt)).filter(x => x.als.length > 1);
  const filas = al.map(a => { const mios = cts.filter(c => c.alumno === a.id).sort(ordenCt); return { a, e: estadoFamilia(a.id, mios), n: Object.fromEntries(Object.keys(CONTACTO).map(k => [k, mios.filter(c => c.tipo === k && contactoReal(c)).length])) }; });
  const contactadas = filas.filter(x => x.e.reales.length).length;
  const porTipo = Object.keys(CONTACTO).map(k => ({ k, r: reales.filter(c => c.tipo === k).length, i: intentos.filter(c => c.tipo === k).length })).filter(x => x.r || x.i);
  const porVia = ['Correo electrónico', 'Mensaje de Stilus', 'Educacyl / Teams'].map(v => ({ v, n: cts.filter(c => c.tipo === 'correo' && (c.canal || 'Correo electrónico') === v).length })).filter(x => x.n);
  const meses = [...new Set(cts.map(c => c.fecha.slice(0, 7)))].sort();
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  const nomMes = m => MES[Number(m.slice(5)) - 1] + ' ' + m.slice(2, 4);
  const tabsP = `<div class="tabs mini no-imprimir">${Object.entries(P).map(([k, x]) => `<button class="${famPer === k ? 'on' : ''}" data-act="famPer" data-p="${k}">${x.t}</button>`).join('')}</div>`;
  return tabsP + `<div class="card informe-tut"><h2>📊 Actuaciones con familias · ${X.h(g.nombre)} · ${p.t}</h2>
    <p class="small muted">${al.length} alumnos · elaborado el ${X.fechaCorta(hoy())}. Contacto real = realizado. Intento = no contesta / no asiste, o pendiente de respuesta.</p>
    <div class="rejilla kpis"><div><b>${reales.length}</b><span>contactos reales</span></div><div><b>${intentos.length}</b><span>intentos sin éxito</span></div>
      <div><b>${contactadas} de ${al.length}</b><span>familias contactadas</span></div><div><b>${lotes.length}</b><span>actuaciones colectivas</span></div></div>
    ${avisoIntentos(al)}
    <div class="rejilla graf2">
      <div><h3>Por tipo de contacto</h3>${porTipo.length ? G.barrasH({ items: porTipo.map(x => ({ label: (CONTACTO[x.k] || x.k).replace(/^\S+\s/, ''), v: x.r, tip: `${CONTACTO[x.k]}: ${x.r} reales y ${x.i} intentos` })), max: Math.max(4, ...porTipo.map(x => x.r)), dec: 0, titulo: 'Contactos reales por tipo' }) : '<p class="muted small">Sin contactos en el periodo.</p>'}
        ${G.tablaDatos(['Tipo', 'Reales', 'Intentos'], porTipo.map(x => [CONTACTO[x.k] || x.k, x.r, x.i]))}
        ${porVia.length ? `<p class="small">✉️ Correo / mensaje Stilus por vía: ${porVia.map(x => `${X.h(x.v)} <b>${x.n}</b>`).join(' · ')}</p>` : ''}</div>
      <div><h3>Contactos reales por mes</h3>${meses.length ? G.barras({ cats: meses.map(m => ({ label: nomMes(m), v: reales.filter(c => c.fecha.startsWith(m)).length, tip: `${nomMes(m)}: ${reales.filter(c => c.fecha.startsWith(m)).length} reales · ${intentos.filter(c => c.fecha.startsWith(m)).length} intentos` })), titulo: 'Contactos reales por mes' }) : '<p class="muted small">Sin datos.</p>'}
        ${G.tablaDatos(['Mes', 'Reales', 'Intentos'], meses.map(m => [nomMes(m), reales.filter(c => c.fecha.startsWith(m)).length, intentos.filter(c => c.fecha.startsWith(m)).length]))}</div>
    </div>
    ${lotes.length ? `<h3>Actuaciones colectivas</h3><ul class="small">${lotes.map(x => `<li>${X.fechaCorta(x.c.fecha)} · ${X.h(CONTACTO[x.c.tipo] || x.c.tipo)}${x.c.asunto ? ' · ' + X.h(x.c.asunto) : ''}: <b>${x.als.length} familias</b> (${x.als.filter(id => contactoReal(cts.find(c => c.lote === x.c.lote && c.alumno === id))).length} con contacto real)</li>`).join('')}</ul>` : ''}
    <h3>Detalle por familia</h3>
    <div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Alumno/a</th>${Object.values(CONTACTO).map(t => `<th title="${X.h(t)}">${t.split(' ')[0]}</th>`).join('')}<th>Reales</th><th>Intentos</th><th>Último contacto</th><th>Último intento</th></tr></thead><tbody>
      ${filas.map(x => `<tr class="enlace" data-href="tutfam/${encodeURIComponent(x.a.id)}"><td class="izq">${X.h(X.nombreAl(x.a))}</td>${Object.keys(CONTACTO).map(k => `<td>${x.n[k] || ''}</td>`).join('')}
        <td class="${x.e.reales.length ? '' : 'n-f'}"><b>${x.e.reales.length}</b></td><td class="${x.e.seguidos >= UMBRAL_INTENTOS ? 'n-f' : ''}">${x.e.intentos.length || ''}</td>
        <td class="small">${x.e.ultReal ? X.fechaCorta(x.e.ultReal) : '<span class="n-f">ninguno</span>'}</td><td class="small">${x.e.ultIntento ? X.fechaCorta(x.e.ultIntento) : ''}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="muted small">Los números por tipo son contactos reales. En rojo: familias sin contacto real, o con ${UMBRAL_INTENTOS} o más intentos seguidos sin éxito. Toca una fila para ver el registro de esa familia.</p>
    <div class="firmas-inf"><div>Fdo.: El/la tutor/a</div></div></div>
  <p class="muted small no-imprimir">Descárgalo con ⬇ PDF o ⬇ Excel.</p>`;
}

// Registro individual de actuaciones con una familia (imprimible para el expediente o Jefatura)
function vTutFam(id) {
  const a = M.get('alumnos', id); if (!a) return X.cabecera('Alumno no encontrado', '', '#tutoria');
  const g = M.get('grupos', a.grupo), cts = contactosDe(id), e = estadoFamilia(id, cts);
  const fam = (ficha(id).familia || []).map(p => `${X.h(p.nombre || '')}${p.parentesco ? ' (' + X.h(p.parentesco) + ')' : ''}`).join(', ');
  const n = Object.keys(CONTACTO).map(k => ({ k, r: cts.filter(c => c.tipo === k && contactoReal(c)).length, i: cts.filter(c => c.tipo === k && !contactoReal(c)).length })).filter(x => x.r || x.i);
  return X.cabecera(`👪 Actuaciones con la familia`, `<button class="btn mini sec" data-href="tutalumno/${encodeURIComponent(id)}">Ficha de tutoría</button>`, `#tutalumno/${encodeURIComponent(id)}`) + `
  <div class="card informe-tut"><h2>Registro de actuaciones con la familia</h2>
    <p class="small"><b>Alumno/a:</b> ${X.h(X.nombreAl(a))} · <b>Grupo:</b> ${X.h(g?.nombre || '')}${fam ? ` · <b>Familia:</b> ${fam}` : ''}<br><span class="muted">${X.h(centro().nombre) || ''}${centro().nombre ? ' · ' : ''}elaborado el ${X.fechaCorta(hoy())}</span></p>
    <div class="rejilla kpis"><div><b>${e.reales.length}</b><span>contactos reales</span></div><div><b>${e.intentos.length}</b><span>intentos sin éxito</span></div>
      <div><b>${e.ultReal ? X.fechaCorta(e.ultReal) : '—'}</b><span>último contacto real</span></div><div><b>${e.seguidos}</b><span>intentos desde entonces</span></div></div>
    ${e.seguidos >= UMBRAL_INTENTOS ? `<div class="aviso"><span>📵 ${e.seguidos} intentos seguidos sin contacto real. Prueba otra vía y, si sigue sin respuesta, comunícalo a Jefatura de Estudios.</span></div>` : ''}
    ${n.length ? `<p class="small">${n.map(x => `${CONTACTO[x.k]}: <b>${x.r}</b>${x.i ? ` <span class="muted">(+${x.i} intentos)</span>` : ''}`).join(' · ')}</p>` : ''}
    <div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Fecha</th><th class="izq">Tipo</th><th>Vía</th><th>Resultado</th><th class="izq">Motivo, resumen y acuerdos</th></tr></thead><tbody>
      ${cts.length ? cts.map(c => `<tr class="${contactoReal(c) ? '' : 'apagado'}"><td class="small">${X.fechaCorta(c.fecha)}${c.hora ? ' · ' + X.h(c.hora) : ''}</td><td class="izq">${X.h(CONTACTO[c.tipo] || c.tipo)}${c.inicia === 'familia' ? ' <span class="chip">la pide la familia</span>' : ''}</td>
        <td class="small">${X.h(c.canal || '')}</td><td class="small">${contactoReal(c) ? '✓ Realizado' : `✗ ${X.h(RESULTADO[c.resultado] || c.resultado)}`}</td>
        <td class="izq small">${[c.motivo, c.asunto, c.resumen].filter(Boolean).map(X.h).join(' · ')}${c.acuerdos ? `<br><b>Acuerdos:</b> ${X.h(c.acuerdos)}` : ''}</td></tr>`).join('') : '<tr><td colspan="5" class="vacio">Sin actuaciones registradas.</td></tr>'}
    </tbody></table></div>
    <div class="firmas-inf"><div>Fdo.: El/la tutor/a</div></div></div>
  <p class="muted small no-imprimir">Descárgalo con ⬇ PDF o ⬇ Excel.</p>`;
}

// ---------- Familias sin usuario de Stilus (se marca a mano cuando se dan de alta) ----------
function avisoStilus(al) {
  const xs = al.flatMap(a => (ficha(a.id).familia || []).map((p, i) => ({ a, p, i }))).filter(x => x.p.stilus === 'no' || x.p.stilus === 'nose');
  if (!xs.length) return '';
  return `<div class="card"><h2>💻 Familias sin usuario de Stilus (${xs.length})</h2>
    <p class="muted small">No ven las notas ni pueden justificar faltas, y no reciben los mensajes de Stilus: mejor correo o llamada. Cuando se den de alta, márcalo.</p>
    <ul class="lista">${xs.map(x => `<li><span class="nom"><b class="enlace" data-href="tutalumno/${encodeURIComponent(x.a.id)}">${X.h(X.nombreAl(x.a))}</b> · ${X.h(x.p.nombre || '')} <span class="muted small">${X.h(x.p.parentesco || '')}</span> ${x.p.stilus === 'nose' ? '<span class="chip">no lo sabe</span>' : '<span class="chip alerta">sin Stilus</span>'}</span>
      <button class="btn mini sec no" data-act="famStilus" data-al="${x.a.id}" data-i="${x.i}">✓ Ya tiene Stilus</button></li>`).join('')}</ul></div>`;
}
