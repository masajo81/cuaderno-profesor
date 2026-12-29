// Documentación para revisión (inspección, departamento, reclamaciones):
//  · Atención a la diversidad: necesidades y medidas de cada alumno, con su seguimiento.
//  · Informe de calificación de un alumno (para reclamaciones): cómo sale su nota, prueba a prueba y criterio a criterio.
//  · Dossier de una clase: programación, criterios, instrumentos, pruebas, resultados, asistencia y diversidad.
import * as M from './model.js';
import * as EV from './evaluacion.js';
import * as COMP from './competencias.js';
import * as CU from './curriculo.js';
import * as G from './graficos.js';

let X, anonimo = false, conPesos = true;
export function instalar(ctx) {
  X = ctx;
  fichaDiversidad.pestana = '🧭 Diversidad';
  return { VISTAS: { reclama: vReclama, dossier: vDossier }, SECCION: { reclama: 'clases', dossier: 'clases' }, ACCIONES, FICHA: fichaDiversidad };
}

// ---------------- Atención a la diversidad ----------------
// Clasificación del alumnado con necesidad específica de apoyo educativo del fichero ATDI
// (Instrucción de 24 de agosto de 2017 de la D. G. de Innovación y Equidad Educativa, Anexo I).
export const ATDI = {
  ACNEE: { t: 'ACNEE · Necesidades educativas especiales', req: 'Informe de evaluación psicopedagógica y dictamen de escolarización', tip: {
    'Discapacidad física': ['Motóricos', 'No motóricos'], 'Discapacidad intelectual': ['Leve', 'Moderado', 'Grave', 'Profundo'],
    'Discapacidad auditiva': ['Hipoacusia media', 'Hipoacusia severa', 'Hipoacusia profunda', 'Cofosis'], 'Discapacidad visual': ['Deficiencia visual', 'Ceguera'],
    'Trastornos del espectro autista': ['Trastorno autista', 'Trastorno autista de alto funcionamiento', 'Trastorno desintegrativo infantil', 'Trastorno generalizado del desarrollo no especificado'],
    'Otras discapacidades': [], 'Trastornos de comunicación y lenguaje muy significativos': ['Trastorno específico del lenguaje / disfasia', 'Afasia'],
    'Trastornos graves de la personalidad': [], 'Trastornos graves de conducta': [] } },
  ANCE: { t: 'ANCE · Necesidades de compensación educativa', req: 'Informe de evaluación de necesidades de compensación educativa (en ESO se actualiza al final de cada curso)', tip: {
    'Incorporación tardía al sistema educativo español': ['Inmigrantes con desconocimiento del idioma', 'Inmigrantes con desfase curricular', 'Españoles con desconocimiento del idioma', 'Españoles con desfase curricular'],
    'Especiales condiciones geográficas, sociales y culturales': ['Minorías', 'Ambiente desfavorecido', 'Exclusión social', 'Temporeros / feriantes', 'Aislamiento geográfico'],
    'Especiales condiciones personales': ['Convalecencia prolongada', 'Hospitalización', 'Situación jurídica especial', 'Alto rendimiento artístico', 'Alto rendimiento deportivo'] } },
  AACC: { t: 'Altas capacidades intelectuales', req: 'Informe de evaluación psicopedagógica con medidas curriculares específicas', tip: {
    'Precocidad intelectual': [], 'Talento simple, múltiple o complejo': [], 'Superdotación intelectual': [] } },
  DA: { t: 'Dificultades de aprendizaje y/o bajo rendimiento académico', req: 'Informe de evaluación psicopedagógica', tip: {
    'Trastornos de la comunicación y del lenguaje significativos': ['Mutismo selectivo', 'Disartria', 'Disglosia', 'Disfemia'],
    'Trastornos de la comunicación y del lenguaje no significativos': ['Dislalia', 'Disfonía'],
    'Dificultades específicas de aprendizaje': ['De lectura', 'De escritura', 'De matemáticas', 'De lectoescritura'], 'Capacidad intelectual límite': [] } },
  TDAH: { t: 'TDAH · Trastorno por déficit de atención e hiperactividad', req: 'Protocolo de coordinación del TDAH (Instrucción de 31 de marzo de 2017). Con diagnóstico clínico pero sin necesidad específica de apoyo, no va en ATDI.', tip: {} }
};
// Otras situaciones que no son ATDI pero piden medidas
export const NECESIDADES = { repite: 'Repite curso (plan específico)', pendiente: 'Materia pendiente de cursos anteriores', otras: 'Otras necesidades sin informe (observadas en clase)' };
const DOCS = { iep: 'Informe de evaluación psicopedagógica', dictamen: 'Dictamen de escolarización', compensa: 'Informe de compensación educativa', tdah: 'Protocolo TDAH' };
// fichas guardadas con la primera versión (v0.21.0)
const VIEJO = { acnee: ['ACNEE'], dea: ['DA', 'Dificultades específicas de aprendizaje'], altas: ['AACC'], tardia: ['ANCE', 'Incorporación tardía al sistema educativo español'], condiciones: ['ANCE', 'Especiales condiciones personales'] };
export const grupoTxt = (d, conTip = true) => d.grupo ? ATDI[d.grupo].t.split(' · ')[0] + (conTip && d.tipologia ? ' · ' + d.tipologia : '') : '';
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
export function diversidad(id) {
  const d = { nec: {}, medidas: [], ...(M.get('diversidad', id) || { id }) };
  if (!d.grupo) { const k = Object.keys(VIEJO).find(k => d.nec[k]); if (k) { [d.grupo, d.tipologia = ''] = VIEJO[k]; } }
  if (d.atdi === true && d.enAtdi == null) d.enAtdi = true;
  return d;
}
const nomMat = clId => clId ? (M.get('materias', M.get('clases', clId)?.materia)?.nombre || 'Materia') : 'Todas las materias';
export const medidasDe = (alId, clId) => diversidad(alId).medidas.filter(m => !clId || !m.clase || m.clase === clId);
export const tieneACS = (alId, clId) => medidasDe(alId, clId).some(m => m.tipo === 'acs');

function fichaDiversidad(a) {
  const d = diversidad(a.id), nec = Object.keys(NECESIDADES).filter(k => d.nec?.[k]), docs = Object.keys(DOCS).filter(k => d.docs?.[k]);
  return `<div class="card"><div class="fila" style="flex-wrap:wrap"><h2>🧭 Atención a la diversidad</h2>
      <span style="margin-left:auto" class="no-imprimir"><button class="btn mini sec no" data-act="divNec" data-al="${a.id}">✏️ Necesidades</button> <button class="btn mini no" data-act="divMedida" data-al="${a.id}">+ Medida</button></span></div>
    ${d.grupo ? `<p><span class="chip tutor">${X.h(ATDI[d.grupo].t)}</span>${d.tipologia ? ` <b>${X.h(d.tipologia)}</b>` : ''}${d.categoria ? ` · ${X.h(d.categoria)}` : ''}${d.enAtdi ? ' <span class="chip est-j">en ATDI</span>' : ' <span class="chip">sin confirmar en ATDI</span>'}</p>` : ''}
    ${d.grupo2 ? `<p class="small">Grupo secundario: <b>${X.h(ATDI[d.grupo2].t)}</b>${d.tipologia2 ? ' · ' + X.h(d.tipologia2) : ''}</p>` : ''}
    ${nec.length ? `<p>${nec.map(k => `<span class="chip">${X.h(NECESIDADES[k])}</span>`).join(' ')}</p>` : ''}
    ${!d.grupo && !nec.length ? '<p class="muted small">Sin necesidades registradas.</p>' : ''}
    ${docs.length ? `<p class="small">Documentación: ${docs.map(k => '✔ ' + DOCS[k]).join(' · ')}</p>` : ''}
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
    const opG = v => `<option value="">— Ninguno —</option>${Object.entries(ATDI).map(([k, g]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${X.h(g.t)}</option>`).join('')}`;
    const r = await X.modal(`<h2>Necesidades · ${X.h(X.nombreAl(a))}</h2>
      <p class="muted small">Clasificación del fichero ATDI (Instrucción de 24/08/2017). Anota solo lo que necesites para dar clase; el detalle lo tiene Orientación.</p>
      <label class="campo">Grupo principal</label><select name="grupo" data-cas="1">${opG(d.grupo)}</select>
      <div class="fila"><div style="flex:1"><label class="campo">Tipología</label><select name="tipologia" data-cas="1" data-v="${X.h(d.tipologia || '')}"></select></div>
        <div style="flex:1"><label class="campo">Categoría <span class="muted small">(opcional)</span></label><select name="categoria" data-cas="1" data-v="${X.h(d.categoria || '')}"></select></div></div>
      <p class="small muted" id="div-req"></p>
      <details ${d.grupo2 ? 'open' : ''}><summary class="small">Grupo secundario (solo si no deriva del principal)</summary>
        <div class="fila"><div style="flex:1"><select name="grupo2" data-cas="2">${opG(d.grupo2)}</select></div><div style="flex:1"><select name="tipologia2" data-cas="2" data-v="${X.h(d.tipologia2 || '')}"></select></div></div></details>
      <label class="check"><input type="checkbox" name="enAtdi" ${d.enAtdi ? 'checked' : ''}> Confirmado: está incluido en ATDI</label>
      <label class="campo">Documentación que consta</label><div class="fila" style="flex-wrap:wrap">${Object.entries(DOCS).map(([k, t]) => `<label class="check"><input type="checkbox" name="doc_${k}" ${d.docs?.[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div>
      <hr><label class="campo">Otras situaciones (no son ATDI)</label>
      ${Object.entries(NECESIDADES).map(([k, t]) => `<label class="check"><input type="checkbox" name="n_${k}" ${d.nec?.[k] ? 'checked' : ''}> ${X.h(t)}</label>`).join('')}
      <label class="campo">Observaciones (sin datos de salud innecesarios)</label><textarea name="notas" rows="3">${X.h(d.notas || '')}</textarea>
      <p class="muted small">Con grupo ATDI el alumno aparece como NEAE en las listas.</p>
      ${X.botonesModal('Guardar')}`, { onOpen: f => {
        const llenar = (sel, ops, v) => { sel.innerHTML = `<option value="">—</option>` + ops.map(o => `<option ${o === v ? 'selected' : ''}>${X.h(o)}</option>`).join(''); sel.disabled = !ops.length; };
        const pinta = n => { const g = f[n === 1 ? 'grupo' : 'grupo2'].value, ts = f[n === 1 ? 'tipologia' : 'tipologia2'];
          llenar(ts, g ? Object.keys(ATDI[g].tip) : [], ts.value || ts.dataset.v);
          if (n === 1) { const cs = f.categoria; llenar(cs, g && ts.value ? ATDI[g].tip[ts.value] || [] : [], cs.value || cs.dataset.v); f.querySelector('#div-req').textContent = g ? 'Requisito para ATDI: ' + ATDI[g].req + '.' : ''; } };
        f.addEventListener('change', e => { if (e.target.dataset.cas) { if (/^grupo/.test(e.target.name)) { const t = f[e.target.name === 'grupo' ? 'tipologia' : 'tipologia2']; t.value = ''; t.dataset.v = ''; if (e.target.name === 'grupo') f.categoria.dataset.v = ''; } if (e.target.name === 'tipologia') f.categoria.dataset.v = ''; pinta(Number(e.target.dataset.cas)); } });
        pinta(1); pinta(2); } });
    if (!r) return;
    const nec = {}; for (const k of Object.keys(NECESIDADES)) if (r['n_' + k]) nec[k] = true;
    const docs = {}; for (const k of Object.keys(DOCS)) if (r['doc_' + k]) docs[k] = true;
    const { atdi, informe, ...resto } = d;
    M.put('diversidad', { ...resto, nec, docs, grupo: r.grupo || '', tipologia: r.grupo ? r.tipologia || '' : '', categoria: r.grupo ? r.categoria || '' : '',
      grupo2: r.grupo2 || '', tipologia2: r.grupo2 ? r.tipologia2 || '' : '', enAtdi: !!r.enAtdi, notas: r.notas || '' });
    const esNeae = !!r.grupo; if (!!a.neae !== esNeae) M.put('alumnos', { ...a, neae: esNeae });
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
  dosAnon() { anonimo = !anonimo; X.pintar(); },
  expPesos() { conPesos = !conPesos; X.pintar(); }
};

// ---------------- Comunes ----------------
const pct = (a, b) => b ? Math.round(a * 100 / b) + ' %' : '—';
const cabDoc = (tit, sub) => { const c = X.curso?.() || {}; return `<div class="acta-cab"><img src="img/logo-ies.png" alt="IES Zorrilla"><div><b>IES ZORRILLA · VALLADOLID</b><br><span class="small">Curso ${X.h(c.nombre || c.id || '')}${sub ? ' · ' + sub : ''}</span></div><img src="img/logo-ms.png" alt="" style="margin-left:auto"></div><h2 class="acta-tit">${tit}</h2>`; };
const notaTxt = c => { if (!c) return '—'; if (c.np) return 'NP'; const b = EV.bruto(c); return b == null ? '—' : X.fmt(b); };
const tablaPonderacion = (clId, evs) => !conPesos ? `<p class="small">Instrumentos: ${Object.keys(EV.TIPOS).filter(t => evs.some(e => Number(EV.ponderacion(clId, e)[t]))).map(t => X.h(EV.TIPOS[t])).join(' · ')}.</p>` : `<table class="tabla"><thead><tr><th class="izq">Instrumento</th>${evs.map(e => `<th>${e}.ª ev.</th>`).join('')}</tr></thead><tbody>
  ${Object.keys(EV.TIPOS).filter(t => evs.some(e => Number(EV.ponderacion(clId, e)[t]))).map(t => `<tr><td class="izq">${X.h(EV.TIPOS[t])}</td>${evs.map(e => `<td>${Number(EV.ponderacion(clId, e)[t]) || 0} %</td>`).join('')}</tr>`).join('')}</tbody></table>`;

// ---------------- Informe de calificación de un alumno ----------------
// Decisión del profesor de suspender aunque la nota llegue al aprobado de la escala
const decTxt = i => i.suspende ? `<br><span class="small">Calculada: <b>${X.fmt(i.calculada)}</b>. Suspenso por decisión del profesor/a${i.motivo ? ': ' + X.h(i.motivo) : ''}.</span>` : '';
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
      <table class="tabla"><thead><tr><th class="izq">Instrumento</th><th>Media</th>${conPesos ? "<th>Peso</th>" : ""}</tr></thead><tbody>
      ${Object.entries(ne.medias).map(([t, v]) => `<tr><td class="izq">${X.h(EV.TIPOS[t] || t)}</td><td>${X.fmt(v)}</td>${conPesos ? `<td>${Number(pesos[t]) || 0} %</td>` : ""}</tr>`).join('')}
      <tr><td class="izq"><b>Nota de la ${e}.ª evaluación</b></td><td colspan="${conPesos ? 2 : 1}"><b class="${X.clsNota(ne.nota)}">${X.fmt(ne.nota)}</b> ${EV.CALIF(ne.nota)}${decTxt(ne)}</td></tr></tbody></table>
      <p class="muted small">Si falta algún instrumento en la evaluación, su peso se reparte entre los demás. Las pruebas en varias partes se suman antes de hacer la media.</p>`;
  };
  const des = COMP.desglose(cl, a.id), fi = EV.notaFinalInfo(cl.id, a.id), fin = fi.nota, st = X.statsAlumno(a.id, cl.id), meds = medidasDe(a.id, cl.id);
  const tab = 'Informe de calificación de ' + X.nombreAl(a);
  const casPesos = `<label class="check no-imprimir" style="margin:0"><input type="checkbox" data-act="expPesos" ${conPesos ? 'checked' : ''}> Con porcentajes</label> `;
  return X.cabecera('📄 Informe de calificación', casPesos + `<button class="btn mini sec" data-href="alumno/${encodeURIComponent(a.id)}">👤 Ficha</button>`, '#alumno/' + encodeURIComponent(a.id)) + `
  <div class="card acta-reu" data-titulo="${X.h(tab)}">
    ${cabDoc('INFORME DE CALIFICACIÓN', X.h(mat?.nombre || cl.nombre))}
    <p><b>Alumno/a:</b> ${X.h(X.nombreAl(a))} · <b>Grupo:</b> ${X.h(g?.nombre || '')} · <b>Materia:</b> ${X.h(mat?.nombre || cl.nombre)} · <b>Fecha:</b> ${X.fechaCorta(hoy)}</p>
    ${tieneACS(a.id, cl.id) ? '<p class="small"><b>Con adaptación curricular significativa:</b> la calificación se refiere a los criterios fijados en su adaptación.</p>' : ''}
    <h3>1. Criterios de calificación aplicados</h3>
    ${conPesos ? `<p class="small">Ponderación de los instrumentos de evaluación, según la programación didáctica:</p>` : `<p class="small no-imprimir"><span class="chip alerta">Sin porcentajes</span> Para una reclamación conviene incluirlos: muestran que se aplicó la programación.</p>`}${evs.length ? tablaPonderacion(cl.id, evs) : '<p>Aún no hay pruebas.</p>'}
    <h3>2. Pruebas y notas por evaluación</h3>${evs.map(bloqueEv).join('') || '<p>—</p>'}
    <h3>3. Calificación final</h3><p><b class="${X.clsNota(fin)}">${X.fmt(fin)}</b> ${EV.CALIF(fin)} <span class="muted small">(media de las evaluaciones calificadas: ${evs.length})</span>${decTxt(fi)}</p>
    ${des ? `<h3>4. Desglose por criterios de evaluación</h3>
      <div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Criterio</th><th class="izq">Descripción</th><th>CE</th><th>Peso</th><th>Nota</th></tr></thead><tbody>
      ${des.crit.map(c => `<tr><td><b>${X.h(c.id)}</b></td><td class="izq small">${X.h(String(c.texto || '').slice(0, 160))}${String(c.texto || '').length > 160 ? '…' : ''}</td><td>${X.h(c.ce)}</td><td>${c.peso}</td><td class="${X.clsNota(c.nota)}">${c.nota == null ? '<span class="muted">sin evaluar</span>' : X.fmt(c.nota)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="small"><b>Nota por criterios:</b> ${X.fmt(des.nota)} · evaluado el ${pct(des.cubierto, des.total)} del peso de los criterios.
      ${des.ces.length ? `<br><b>Competencias específicas:</b> ${des.ces.map(c => `CE${X.h(c.n)} ${X.fmt(c.nota)}`).join(' · ')}` : ''}
      ${des.clave.length ? `<br><b>Competencias clave:</b> ${des.clave.map(c => `${X.h(c.k)} ${X.fmt(c.nota)}`).join(' · ')}` : ''}</p>` : ''}
    <h3>${des ? 5 : 4}. Asistencia en la materia</h3><p class="small">${st.sesiones} sesiones con lista · ${st.F} faltas sin justificar · ${st.J} justificadas · ${st.R} retrasos.</p>
    ${meds.length || diversidad(a.id).grupo ? `<h3>${des ? 6 : 5}. Atención a la diversidad</h3>${diversidad(a.id).grupo ? `<p class="small">Alumnado con necesidad específica de apoyo educativo: <b>${X.h(grupoTxt(diversidad(a.id)))}</b>.</p>` : ""}<ul class="small">${meds.map(m => `<li><b>${X.h(MEDIDAS[m.tipo]?.split(' (')[0] || 'Medida')}</b>${m.texto ? ': ' + X.h(m.texto) : ''}${m.desde ? ` (desde el ${X.fechaCorta(m.desde)})` : ''}</li>`).join('')}</ul>` : ''}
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
  const aprob = k => { const xs = notas.map(k).filter(n => n != null); return xs.length ? `${xs.filter(n => EV.aprueba(n)).length} de ${xs.length} (${pct(xs.filter(n => EV.aprueba(n)).length, xs.length)})` : '—'; };
  const div = al.map((a, i) => ({ a, i, d: diversidad(a.id), ms: medidasDe(a.id, cl.id) })).filter(x => x.ms.length || x.d.grupo || Object.keys(x.d.nec || {}).length);
  const sesiones = M.all('sesiones', s => s.clase === cl.id && !s.sim).length;
  const dist = evs.map(e => { const xs = notas.map(n => n.ev[evs.indexOf(e)]).filter(n => n != null); return { e, cats: ['IN', 'SU', 'BI', 'NT', 'SB'].map(k => ({ label: k, v: xs.filter(n => EV.CALIF(n) === k).length })) }; });
  const indice = ['Datos de la clase', 'Programación y temario', 'Criterios de evaluación', 'Instrumentos y ponderación', 'Pruebas realizadas', 'Resultados', 'Asistencia', 'Atención a la diversidad'];
  const H = (i, t) => `<h3 id="dos-${i}">${i + 1}. ${t}</h3>`;
  return X.cabecera('📁 Dossier de la clase', `<label class="check no-imprimir" style="margin:0"><input type="checkbox" data-act="expPesos" ${conPesos ? 'checked' : ''}> Con porcentajes</label> <label class="check no-imprimir" style="margin:0"><input type="checkbox" data-act="dosAnon" ${anonimo ? 'checked' : ''}> Sin nombres</label> <button class="btn mini sec" data-href="clase/${encodeURIComponent(cl.id)}">Volver a la clase</button>`, '#clase/' + encodeURIComponent(cl.id)) + `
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
      ${ps.map(p => { const vs = al.map(a => EV.valor(EV.calif(p.id, a.id))).filter(v => v != null); return `<tr><td>${p.ev}.ª</td><td class="small">${p.fecha ? X.fechaCorta(p.fecha) : '—'}</td><td class="izq">${X.h(p.nombre)}</td><td class="izq small">${X.h(EV.TIPOS[p.tipo] || p.tipo)}</td><td class="izq small">${X.h(COMP.textoEvalua(p) || '—')}</td><td>${vs.length ? X.fmt(vs.reduce((s, v) => s + v, 0) / vs.length) : '—'}</td><td class="small">${vs.length ? pct(vs.filter(v => EV.aprueba(v)).length, vs.length) : '—'}</td></tr>`; }).join('')}</tbody></table>` : '<p class="small">—</p>'}
    ${H(5, indice[5])}${evs.length ? `<div class="rejilla graf2 no-romper">${dist.map(d => `<div><b class="small">${d.e}.ª evaluación</b>${G.barras({ cats: d.cats, titulo: `Calificaciones ${d.e}.ª evaluación` })}</div>`).join('')}</div>
      <div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Alumno/a</th>${evs.map(e => `<th>${e}.ª</th>`).join('')}<th>Final</th><th>Por criterios</th></tr></thead><tbody>
      ${notas.map((n, i) => `<tr><td class="izq">${nom(n.a, i)}${tieneACS(n.a.id, cl.id) ? ' <span class="chip">ACS</span>' : ''}</td>${n.ev.map(v => `<td class="${X.clsNota(v)}">${X.fmt(v)}</td>`).join('')}<td class="${X.clsNota(n.fin)}"><b>${X.fmt(n.fin)}</b></td><td>${X.fmt(n.cri)}</td></tr>`).join('')}
      <tr><td class="izq"><b>Media del grupo</b></td>${evs.map((e, j) => `<td><b>${X.fmt(medGrupo(n => n.ev[j]))}</b></td>`).join('')}<td><b>${X.fmt(medGrupo(n => n.fin))}</b></td><td><b>${X.fmt(medGrupo(n => n.cri))}</b></td></tr>
      <tr><td class="izq"><b>Aprobados</b></td>${evs.map((e, j) => `<td class="small">${aprob(n => n.ev[j])}</td>`).join('')}<td class="small">${aprob(n => n.fin)}</td><td class="small">${aprob(n => n.cri)}</td></tr></tbody></table></div>` : '<p class="small">—</p>'}
    ${H(6, indice[6])}<div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th>Sesiones</th><th>Faltas</th><th>Justif.</th><th>Retrasos</th><th>% asistencia</th></tr></thead><tbody>
      ${notas.map((n, i) => { const s = n.st, p = s.sesiones ? Math.round((s.sesiones - s.F - s.J) * 100 / s.sesiones) : null; return `<tr><td class="izq">${nom(n.a, i)}${n.a.noAcude ? ' <span class="chip">no acude</span>' : ''}</td><td>${s.sesiones}</td><td class="${s.F ? 'n-f' : ''}">${s.F}</td><td>${s.J}</td><td>${s.R}</td><td class="${p != null && p < 85 ? 'n-f' : ''}">${p == null ? '—' : p + ' %'}</td></tr>`; }).join('')}</tbody></table></div>
    ${H(7, indice[7])}${div.length ? `<table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th class="izq">Necesidades</th><th class="izq">Medidas en esta materia</th><th class="izq">Valoración</th></tr></thead><tbody>
      ${div.map(x => `<tr><td class="izq">${nom(x.a, al.indexOf(x.a))}</td><td class="izq small">${[grupoTxt(x.d), ...Object.keys(x.d.nec || {}).map(k => NECESIDADES[k]?.split(' (')[0])].filter(Boolean).map(X.h).join(', ') || '—'}</td><td class="izq small">${x.ms.map(m => `<b>${X.h(MEDIDAS[m.tipo]?.split(' (')[0] || 'Medida')}</b>${m.texto ? ': ' + X.h(m.texto) : ''}`).join('<br>') || '—'}</td><td class="izq small">${x.ms.map(m => VALORA[m.valoracion || '']).join('<br>') || '—'}</td></tr>`).join('')}</tbody></table>`
      : '<p class="small">No hay alumnado con medidas registradas. Se añaden en la ficha de cada alumno, pestaña «🧭 Diversidad».</p>'}
    <div class="firmas-inf"><div>Fdo.: el profesor / la profesora de la materia</div></div>
  </div>`;
}
