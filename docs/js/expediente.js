// Documentación para revisión (inspección, departamento, reclamaciones):
//  · Atención a la diversidad: necesidades y medidas de cada alumno, con su seguimiento.
//  · Informe de calificación de un alumno (para reclamaciones): cómo sale su nota, prueba a prueba y criterio a criterio.
//  · Dossier de una clase: programación, criterios, instrumentos, pruebas, resultados, asistencia y diversidad.
import * as M from './model.js';
import * as EV from './evaluacion.js';
import * as COMP from './competencias.js';
import * as CU from './curriculo.js';
import * as G from './graficos.js';

let X, anonimo = false;
export function instalar(ctx) {
  X = ctx;
  fichaDiversidad.pestana = '🧭 Diversidad';
  return { VISTAS: { reclama: vReclama, dossier: vDossier }, SECCION: { reclama: 'clases', dossier: 'clases' }, ACCIONES, FICHA: fichaDiversidad };
}

// ---------------- Atención a la diversidad ----------------
export const NECESIDADES = {
  acnee: 'ACNEE (necesidades educativas especiales)',
  dea: 'Dificultades específicas de aprendizaje (incluido TDAH)',
  altas: 'Altas capacidades intelectuales',
  tardia: 'Incorporación tardía al sistema educativo',
  condiciones: 'Condiciones personales o de historia escolar',
  repite: 'Repite curso (plan específico)',
  pendiente: 'Materia pendiente de cursos anteriores'
};
const NEAE = ['acnee', 'dea', 'altas', 'tardia', 'condiciones'];
export const MEDIDAS = {
  ordinaria: 'Ordinaria (metodología, materiales, tiempos, ubicación, evaluación adaptada)',
  acceso: 'Adaptación de acceso (formato de examen, más tiempo, recursos)',
  especializada: 'Especializada (apoyo de PT / AL, Orientación)',
  acs: 'Adaptación curricular significativa (ACNEE)',
  ampliacion: 'Enriquecimiento o ampliación (altas capacidades)',
  refuerzo: 'Plan de refuerzo o recuperación (repetición, pendiente)',
  otra: 'Otra medida'
};
const VALORA = { '': 'Sin valorar', eficaz: 'Eficaz', parcial: 'Eficaz en parte', no: 'No eficaz' };
const VALORA_CLS = { eficaz: 'est-j', parcial: '', no: 'alerta' };
export const diversidad = id => M.get('diversidad', id) || { id, nec: {}, medidas: [] };
const nomMat = clId => clId ? (M.get('materias', M.get('clases', clId)?.materia)?.nombre || 'Materia') : 'Todas las materias';
export const medidasDe = (alId, clId) => diversidad(alId).medidas.filter(m => !clId || !m.clase || m.clase === clId);
export const tieneACS = (alId, clId) => medidasDe(alId, clId).some(m => m.tipo === 'acs');

function fichaDiversidad(a) {
  const d = diversidad(a.id), nec = Object.keys(NECESIDADES).filter(k => d.nec?.[k]);
  return `<div class="card"><div class="fila" style="flex-wrap:wrap"><h2>🧭 Atención a la diversidad</h2>
      <span style="margin-left:auto" class="no-imprimir"><button class="btn mini sec no" data-act="divNec" data-al="${a.id}">✏️ Necesidades</button> <button class="btn mini no" data-act="divMedida" data-al="${a.id}">+ Medida</button></span></div>
    ${nec.length ? `<p>${nec.map(k => `<span class="chip tutor">${X.h(NECESIDADES[k])}</span>`).join(' ')}</p>` : '<p class="muted small">Sin necesidades registradas.</p>'}
    ${d.atdi || d.informe ? `<p class="small">${d.atdi ? '✔ Registrado en ATDI · ' : ''}${d.informe ? '✔ Con informe o dictamen de Orientación' : ''}</p>` : ''}
    ${d.notas ? `<p class="small">${X.br(d.notas)}</p>` : ''}
    ${d.medidas.length ? `<div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Materia</th><th class="izq">Medida</th><th>Desde</th><th>Revisión</th><th>Valoración</th><th></th></tr></thead><tbody>
      ${d.medidas.map((m, i) => `<tr><td class="izq small">${X.h(nomMat(m.clase))}</td><td class="izq small"><b>${X.h(MEDIDAS[m.tipo] ? MEDIDAS[m.tipo].split(' (')[0] : 'Medida')}</b>${m.texto ? '<br>' + X.br(m.texto) : ''}</td>
        <td class="small">${m.desde ? X.fechaCorta(m.desde) : '—'}</td><td class="small ${m.revision && m.revision < M.iso(new Date()) && !m.valoracion ? 'n-f' : ''}">${m.revision ? X.fechaCorta(m.revision) : '—'}</td>
        <td><span class="chip ${VALORA_CLS[m.valoracion] || ''}">${VALORA[m.valoracion || '']}</span></td><td><button class="icono no" data-act="divMedida" data-al="${a.id}" data-i="${i}" title="Editar">✏️</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">Sin medidas. Añade las que apliques (también las ordinarias: más tiempo, ubicación, examen adaptado…).</p>'}
  </div>`;
}

const ACCIONES = {
  async divNec({ al }) {
    const a = M.get('alumnos', al), d = diversidad(al);
    const r = await X.modal(`<h2>Necesidades · ${X.h(X.nombreAl(a))}</h2>
      ${Object.entries(NECESIDADES).map(([k, t]) => `<label class="check"><input type="checkbox" name="n_${k}" ${d.nec?.[k] ? 'checked' : ''}> ${X.h(t)}</label>`).join('')}
      <hr><label class="check"><input type="checkbox" name="atdi" ${d.atdi ? 'checked' : ''}> Registrado en ATDI</label>
      <label class="check"><input type="checkbox" name="informe" ${d.informe ? 'checked' : ''}> Tiene informe o dictamen de Orientación</label>
      <label class="campo">Observaciones (sin datos de salud innecesarios)</label><textarea name="notas" rows="3">${X.h(d.notas || '')}</textarea>
      <p class="muted small">Si marcas alguna de las cinco primeras, el alumno aparece como NEAE en las listas.</p>
      ${X.botonesModal('Guardar')}`);
    if (!r) return;
    const nec = {}; for (const k of Object.keys(NECESIDADES)) if (r['n_' + k]) nec[k] = true;
    M.put('diversidad', { ...d, nec, atdi: !!r.atdi, informe: !!r.informe, notas: r.notas || '' });
    const esNeae = NEAE.some(k => nec[k]); if (!!a.neae !== esNeae) M.put('alumnos', { ...a, neae: esNeae });
    X.toast('Guardado.'); X.pintar();
  },
  async divMedida({ al, i }) {
    const a = M.get('alumnos', al), d = diversidad(al), ms = [...d.medidas], m = i != null ? ms[Number(i)] : { desde: M.iso(new Date()) };
    const cls = X.clasesDeAlumno(a);
    const r = await X.modal(`<h2>${i != null ? 'Editar medida' : 'Nueva medida'} · ${X.h(X.nombreAl(a))}</h2>
      <div class="fila"><div style="flex:1"><label class="campo">Materia</label><select name="clase"><option value="">Todas las materias</option>${cls.map(c => `<option value="${c.id}" ${m.clase === c.id ? 'selected' : ''}>${X.h(M.get('materias', c.materia)?.nombre || c.nombre)}</option>`).join('')}</select></div>
        <div style="flex:2"><label class="campo">Tipo de medida</label><select name="tipo">${Object.entries(MEDIDAS).map(([k, t]) => `<option value="${k}" ${m.tipo === k ? 'selected' : ''}>${X.h(t)}</option>`).join('')}</select></div></div>
      <label class="campo">En qué consiste</label><textarea name="texto" rows="3" placeholder="Examen con letra grande y 15 minutos más; se sienta delante; esquemas de cada unidad…">${X.h(m.texto || '')}</textarea>
      <div class="fila"><div><label class="campo">Desde</label><input type="date" name="desde" value="${m.desde || ''}"></div><div><label class="campo">Revisar el</label><input type="date" name="revision" value="${m.revision || ''}"></div>
        <div style="flex:1"><label class="campo">Valoración</label><select name="valoracion">${Object.entries(VALORA).map(([k, t]) => `<option value="${k}" ${(m.valoracion || '') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      ${X.botonesModal('Guardar', i != null ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Quitar</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') ms.splice(Number(i), 1);
    else { const { _accion, ...v } = r; if (i != null) ms[Number(i)] = v; else ms.push(v); }
    M.put('diversidad', { ...d, medidas: ms }); X.toast('Medida guardada.'); X.pintar();
  },
  dosAnon() { anonimo = !anonimo; X.pintar(); }
};

// ---------------- Comunes ----------------
const pct = (a, b) => b ? Math.round(a * 100 / b) + ' %' : '—';
const cabDoc = (tit, sub) => { const c = X.curso?.() || {}; return `<div class="acta-cab"><img src="img/logo-ies.png" alt="IES Zorrilla"><div><b>IES ZORRILLA · VALLADOLID</b><br><span class="small">Curso ${X.h(c.nombre || c.id || '')}${sub ? ' · ' + sub : ''}</span></div><img src="img/logo-ms.png" alt="" style="margin-left:auto"></div><h2 class="acta-tit">${tit}</h2>`; };
const notaTxt = c => { if (!c) return '—'; if (c.np) return 'NP'; const b = EV.bruto(c); return b == null ? '—' : X.fmt(b); };
const tablaPonderacion = (clId, evs) => `<table class="tabla"><thead><tr><th class="izq">Instrumento</th>${evs.map(e => `<th>${e}.ª ev.</th>`).join('')}</tr></thead><tbody>
  ${Object.keys(EV.TIPOS).filter(t => evs.some(e => Number(EV.ponderacion(clId, e)[t]))).map(t => `<tr><td class="izq">${X.h(EV.TIPOS[t])}</td>${evs.map(e => `<td>${Number(EV.ponderacion(clId, e)[t]) || 0} %</td>`).join('')}</tr>`).join('')}</tbody></table>`;

// ---------------- Informe de calificación de un alumno ----------------
function vReclama(clId, alId) {
  const cl = M.get('clases', clId), a = M.get('alumnos', alId);
  if (!cl || !a) return X.cabecera('Informe no disponible', '', '#clases');
  const mat = M.get('materias', cl.materia), g = M.get('grupos', a.grupo), hoy = M.iso(new Date());
  const evs = [1, 2, 3].filter(e => EV.pruebasDe(cl.id, e).length);
  const bloqueEv = e => {
    const ps = EV.pruebasDe(cl.id, e), ne = EV.notaEval(cl.id, e, a.id), pesos = EV.ponderacion(cl.id, e);
    return `<h4 style="margin:10px 0 4px">${e}.ª evaluación</h4><div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Fecha</th><th class="izq">Prueba</th><th class="izq">Instrumento</th><th class="izq">Criterios que evalúa</th><th>Nota</th><th>Sobre</th></tr></thead><tbody>
      ${ps.map(p => { const c = EV.calif(p.id, a.id), cr = COMP.criteriosDe(p); return `<tr><td class="small">${p.fecha ? X.fechaCorta(p.fecha) : '—'}</td><td class="izq">${X.h(p.nombre)}${p.suma ? ` <span class="muted small">(parte de ${X.h(p.suma)})</span>` : ''}</td><td class="izq small">${X.h(EV.TIPOS[p.tipo] || p.tipo)}</td><td class="izq small">${cr.length ? X.h(cr.join(', ')) : '—'}</td><td><b>${notaTxt(c)}</b></td><td class="small">${c?.rub ? 10 : EV.maxDe(p)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <table class="tabla"><thead><tr><th class="izq">Instrumento</th><th>Media</th><th>Peso</th></tr></thead><tbody>
      ${Object.entries(ne.medias).map(([t, v]) => `<tr><td class="izq">${X.h(EV.TIPOS[t] || t)}</td><td>${X.fmt(v)}</td><td>${Number(pesos[t]) || 0} %</td></tr>`).join('')}
      <tr><td class="izq"><b>Nota de la ${e}.ª evaluación</b></td><td colspan="2"><b class="${X.clsNota(ne.nota)}">${X.fmt(ne.nota)}</b> ${EV.CALIF(ne.nota)}</td></tr></tbody></table>
      <p class="muted small">Si falta algún instrumento en la evaluación, su peso se reparte entre los demás. Las pruebas en varias partes se suman antes de hacer la media.</p>`;
  };
  const des = COMP.desglose(cl, a.id), fin = EV.notaFinal(cl.id, a.id), st = X.statsAlumno(a.id, cl.id), meds = medidasDe(a.id, cl.id);
  const tab = 'Informe de calificación de ' + X.nombreAl(a);
  return X.cabecera('📄 Informe de calificación', `<button class="btn mini sec" data-href="alumno/${encodeURIComponent(a.id)}">👤 Ficha</button>`, '#alumno/' + encodeURIComponent(a.id)) + `
  <div class="card acta-reu" data-titulo="${X.h(tab)}">
    ${cabDoc('INFORME DE CALIFICACIÓN', X.h(mat?.nombre || cl.nombre))}
    <p><b>Alumno/a:</b> ${X.h(X.nombreAl(a))} · <b>Grupo:</b> ${X.h(g?.nombre || '')} · <b>Materia:</b> ${X.h(mat?.nombre || cl.nombre)} · <b>Fecha:</b> ${X.fechaCorta(hoy)}</p>
    ${tieneACS(a.id, cl.id) ? '<p class="small"><b>Con adaptación curricular significativa:</b> la calificación se refiere a los criterios fijados en su adaptación.</p>' : ''}
    <h3>1. Criterios de calificación aplicados</h3>
    <p class="small">Ponderación de los instrumentos de evaluación, según la programación didáctica:</p>${evs.length ? tablaPonderacion(cl.id, evs) : '<p>Aún no hay pruebas.</p>'}
    <h3>2. Pruebas y notas por evaluación</h3>${evs.map(bloqueEv).join('') || '<p>—</p>'}
    <h3>3. Calificación final</h3><p><b class="${X.clsNota(fin)}">${X.fmt(fin)}</b> ${EV.CALIF(fin)} <span class="muted small">(media de las evaluaciones calificadas: ${evs.length})</span></p>
    ${des ? `<h3>4. Desglose por criterios de evaluación</h3>
      <div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Criterio</th><th class="izq">Descripción</th><th>CE</th><th>Peso</th><th>Nota</th></tr></thead><tbody>
      ${des.crit.map(c => `<tr><td><b>${X.h(c.id)}</b></td><td class="izq small">${X.h(String(c.texto || '').slice(0, 160))}${String(c.texto || '').length > 160 ? '…' : ''}</td><td>${X.h(c.ce)}</td><td>${c.peso}</td><td class="${X.clsNota(c.nota)}">${c.nota == null ? '<span class="muted">sin evaluar</span>' : X.fmt(c.nota)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="small"><b>Nota por criterios:</b> ${X.fmt(des.nota)} · evaluado el ${pct(des.cubierto, des.total)} del peso de los criterios.
      ${des.ces.length ? `<br><b>Competencias específicas:</b> ${des.ces.map(c => `CE${X.h(c.n)} ${X.fmt(c.nota)}`).join(' · ')}` : ''}
      ${des.clave.length ? `<br><b>Competencias clave:</b> ${des.clave.map(c => `${X.h(c.k)} ${X.fmt(c.nota)}`).join(' · ')}` : ''}</p>` : ''}
    <h3>${des ? 5 : 4}. Asistencia en la materia</h3><p class="small">${st.sesiones} sesiones con lista · ${st.F} faltas sin justificar · ${st.J} justificadas · ${st.R} retrasos.</p>
    ${meds.length ? `<h3>${des ? 6 : 5}. Medidas de atención a la diversidad</h3><ul class="small">${meds.map(m => `<li><b>${X.h(MEDIDAS[m.tipo]?.split(' (')[0] || 'Medida')}</b>${m.texto ? ': ' + X.h(m.texto) : ''}${m.desde ? ` (desde el ${X.fechaCorta(m.desde)})` : ''}</li>`).join('')}</ul>` : ''}
    <p class="small">Calificación obtenida aplicando los criterios de evaluación y calificación de la programación didáctica del Departamento para el curso ${X.h(X.curso?.()?.nombre || '')}.</p>
    <div class="firmas-inf"><div>Fdo.: el profesor / la profesora de la materia</div></div>
  </div>`;
}

// ---------------- Dossier de una clase ----------------
function vDossier(clId) {
  const cl = M.get('clases', clId); if (!cl) return X.cabecera('Clase no encontrada', '', '#clases');
  const mat = M.get('materias', cl.materia), cur = CU.curriculoDe(cl.materia), al = X.alumnosClase(cl);
  const nom = (a, i) => anonimo ? `Alumno/a ${i + 1}` : X.h(X.nombreAl(a));
  const ps = EV.pruebasDe(cl.id), evs = [1, 2, 3].filter(e => EV.pruebasDe(cl.id, e).length);
  const av = CU.avanceDe(cl.id), dadas = CU.sesionesPorUnidad(cl.id), hechas = new Set((av.hechas || []).map(Number));
  const notas = al.map(a => ({ a, ev: evs.map(e => EV.notaEval(cl.id, e, a.id).nota), fin: EV.notaFinal(cl.id, a.id), cri: COMP.desglose(cl, a.id)?.nota ?? null, st: X.statsAlumno(a.id, cl.id) }));
  const medGrupo = k => { const xs = notas.map(k).filter(n => n != null); return xs.length ? xs.reduce((s, n) => s + n, 0) / xs.length : null; };
  const aprob = k => { const xs = notas.map(k).filter(n => n != null); return xs.length ? `${xs.filter(n => n >= 5).length} de ${xs.length} (${pct(xs.filter(n => n >= 5).length, xs.length)})` : '—'; };
  const div = al.map((a, i) => ({ a, i, d: diversidad(a.id), ms: medidasDe(a.id, cl.id) })).filter(x => x.ms.length || Object.keys(x.d.nec || {}).length);
  const sesiones = M.all('sesiones', s => s.clase === cl.id && !s.sim).length;
  const dist = evs.map(e => { const xs = notas.map(n => n.ev[evs.indexOf(e)]).filter(n => n != null); return { e, cats: ['IN', 'SU', 'BI', 'NT', 'SB'].map(k => ({ label: k, v: xs.filter(n => EV.CALIF(n) === k).length })) }; });
  const indice = ['Datos de la clase', 'Programación y temario', 'Criterios de evaluación', 'Instrumentos y ponderación', 'Pruebas realizadas', 'Resultados', 'Asistencia', 'Atención a la diversidad'];
  const H = (i, t) => `<h3 id="dos-${i}">${i + 1}. ${t}</h3>`;
  return X.cabecera('📁 Dossier de la clase', `<label class="check no-imprimir" style="margin:0"><input type="checkbox" data-act="dosAnon" ${anonimo ? 'checked' : ''}> Sin nombres</label> <button class="btn mini sec" data-href="clase/${encodeURIComponent(cl.id)}">Volver a la clase</button>`, '#clase/' + encodeURIComponent(cl.id)) + `
  <div class="card acta-reu dossier" data-titulo="Dossier ${X.h(cl.nombre)}">
    ${cabDoc('DOSSIER DE LA CLASE · ' + X.h((mat?.nombre || cl.nombre).toUpperCase()), X.h(cl.nombre))}
    <p class="small"><b>Índice:</b> ${indice.map((t, i) => `${i + 1}. ${t}`).join(' · ')}</p>
    ${H(0, indice[0])}<p class="small"><b>Materia:</b> ${X.h(mat?.nombre || '')} · <b>Grupo(s):</b> ${X.h(cl.grupos.map(g => M.get('grupos', g)?.nombre).join(' + '))} · <b>Alumnado:</b> ${al.length} · <b>Horas semanales:</b> ${M.all('horario', h => h.clase === cl.id).length || '—'} · <b>Sesiones anotadas:</b> ${sesiones} · <b>Fecha:</b> ${X.fechaCorta(M.iso(new Date()))}</p>
    ${H(1, indice[1])}${cur?.unidades?.length ? `<table class="tabla"><thead><tr><th>UD</th><th class="izq">Título</th><th>Trim.</th><th>Sesiones previstas</th><th>Sesiones dadas</th><th>Estado</th></tr></thead><tbody>
      ${cur.unidades.map(u => `<tr><td>${u.n}</td><td class="izq">${X.h(u.titulo || '')}</td><td>${u.trimestre || '—'}</td><td>${u.sesiones ?? '—'}</td><td>${dadas[u.n] || 0}</td><td>${hechas.has(Number(u.n)) ? '✔ Dada' : Number(av.actual) === Number(u.n) ? '▶ En curso' : '<span class="muted">Pendiente</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="small">Sin programación cargada.</p>'}
    ${H(2, indice[2])}${cur?.criterios?.length ? `<table class="tabla"><thead><tr><th>Criterio</th><th>CE</th><th>Peso</th><th class="izq">Descriptores</th><th class="izq">Descripción</th></tr></thead><tbody>
      ${cur.criterios.map(c => `<tr><td><b>${X.h(c.id)}</b></td><td>${X.h(c.ce)}</td><td>${c.peso ?? '—'}</td><td class="izq small">${X.h((c.descriptores || []).join(', '))}</td><td class="izq small">${X.h(c.texto || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="small">—</p>'}
    ${H(3, indice[3])}${evs.length ? tablaPonderacion(cl.id, evs) : '<p class="small">Aún no hay pruebas.</p>'}
    ${H(4, indice[4])}${ps.length ? `<table class="tabla"><thead><tr><th>Ev.</th><th>Fecha</th><th class="izq">Prueba</th><th class="izq">Instrumento</th><th class="izq">Evalúa</th><th>Media</th><th>Aprobados</th></tr></thead><tbody>
      ${ps.map(p => { const vs = al.map(a => EV.valor(EV.calif(p.id, a.id))).filter(v => v != null); return `<tr><td>${p.ev}.ª</td><td class="small">${p.fecha ? X.fechaCorta(p.fecha) : '—'}</td><td class="izq">${X.h(p.nombre)}</td><td class="izq small">${X.h(EV.TIPOS[p.tipo] || p.tipo)}</td><td class="izq small">${X.h(COMP.textoEvalua(p) || '—')}</td><td>${vs.length ? X.fmt(vs.reduce((s, v) => s + v, 0) / vs.length) : '—'}</td><td class="small">${vs.length ? pct(vs.filter(v => v >= 5).length, vs.length) : '—'}</td></tr>`; }).join('')}</tbody></table>` : '<p class="small">—</p>'}
    ${H(5, indice[5])}${evs.length ? `<div class="rejilla graf2 no-romper">${dist.map(d => `<div><b class="small">${d.e}.ª evaluación</b>${G.barras({ cats: d.cats, titulo: `Calificaciones ${d.e}.ª evaluación` })}</div>`).join('')}</div>
      <div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Alumno/a</th>${evs.map(e => `<th>${e}.ª</th>`).join('')}<th>Final</th><th>Por criterios</th></tr></thead><tbody>
      ${notas.map((n, i) => `<tr><td class="izq">${nom(n.a, i)}${tieneACS(n.a.id, cl.id) ? ' <span class="chip">ACS</span>' : ''}</td>${n.ev.map(v => `<td class="${X.clsNota(v)}">${X.fmt(v)}</td>`).join('')}<td class="${X.clsNota(n.fin)}"><b>${X.fmt(n.fin)}</b></td><td>${X.fmt(n.cri)}</td></tr>`).join('')}
      <tr><td class="izq"><b>Media del grupo</b></td>${evs.map((e, j) => `<td><b>${X.fmt(medGrupo(n => n.ev[j]))}</b></td>`).join('')}<td><b>${X.fmt(medGrupo(n => n.fin))}</b></td><td><b>${X.fmt(medGrupo(n => n.cri))}</b></td></tr>
      <tr><td class="izq"><b>Aprobados</b></td>${evs.map((e, j) => `<td class="small">${aprob(n => n.ev[j])}</td>`).join('')}<td class="small">${aprob(n => n.fin)}</td><td class="small">${aprob(n => n.cri)}</td></tr></tbody></table></div>` : '<p class="small">—</p>'}
    ${H(6, indice[6])}<div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th>Sesiones</th><th>Faltas</th><th>Justif.</th><th>Retrasos</th><th>% asistencia</th></tr></thead><tbody>
      ${notas.map((n, i) => { const s = n.st, p = s.sesiones ? Math.round((s.sesiones - s.F - s.J) * 100 / s.sesiones) : null; return `<tr><td class="izq">${nom(n.a, i)}${n.a.noAcude ? ' <span class="chip">no acude</span>' : ''}</td><td>${s.sesiones}</td><td class="${s.F ? 'n-f' : ''}">${s.F}</td><td>${s.J}</td><td>${s.R}</td><td class="${p != null && p < 85 ? 'n-f' : ''}">${p == null ? '—' : p + ' %'}</td></tr>`; }).join('')}</tbody></table></div>
    ${H(7, indice[7])}${div.length ? `<table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th class="izq">Necesidades</th><th class="izq">Medidas en esta materia</th><th class="izq">Valoración</th></tr></thead><tbody>
      ${div.map(x => `<tr><td class="izq">${nom(x.a, al.indexOf(x.a))}</td><td class="izq small">${Object.keys(x.d.nec || {}).map(k => X.h(NECESIDADES[k]?.split(' (')[0] || k)).join(', ') || '—'}</td><td class="izq small">${x.ms.map(m => `<b>${X.h(MEDIDAS[m.tipo]?.split(' (')[0] || 'Medida')}</b>${m.texto ? ': ' + X.h(m.texto) : ''}`).join('<br>') || '—'}</td><td class="izq small">${x.ms.map(m => VALORA[m.valoracion || '']).join('<br>') || '—'}</td></tr>`).join('')}</tbody></table>`
      : '<p class="small">No hay alumnado con medidas registradas. Se añaden en la ficha de cada alumno, pestaña «🧭 Diversidad».</p>'}
    <div class="firmas-inf"><div>Fdo.: el profesor / la profesora de la materia</div></div>
  </div>`;
}
