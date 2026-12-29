// Notas: calificar, rúbricas, exámenes, importar Excel y programación de la clase.
import * as M from './model.js';
import * as CU from './curriculo.js';
import * as EV from './evaluacion.js';
import * as CAL from './calendario.js';
import * as EX from './excel.js';
import * as COMP from './competencias.js';
import { alumnosClase, alumnosDe, alumnosVista, clasesCurso, clasesDeAlumno, clsNota, colorClase, curso, fmt, gTag, nombreAl, verColores } from './datos.js';
import { cursoId, setTabClase } from './estado.js';
import { cabecera, imprimir, pintar } from './nucleo.js';
import { botonesModal, br, dictarBtn, elegirArchivo, fechaCorta, h, modal, toast } from './ui.js';
import { tablaEstad } from './vistas.js';

// ---------- Fase 4: notas ----------
export let evSel = 1;
export function celdaDecision(clId, ev, alId, info) {
  const c = EV.CALIF(info.nota), d = `data-act="decidir" data-clase="${h(clId)}" data-e="${ev}" data-al="${alId}"`;
  if (info.suspende) return `<td>${c} <button class="icono no-imprimir" ${d} title="Suspendido por decisión tuya (calculada ${fmt(info.calculada)})${info.motivo ? ': ' + h(info.motivo) : ''}. Pulsa para cambiarlo.">✋</button></td>`;
  if (info.nota != null && EV.aprueba(info.nota) && info.nota < 5) return `<td>${c} <button class="icono no-imprimir" ${d} title="Aprueba con ${fmt(info.nota)} por la escala (desde ${fmt(EV.escala().SU)}). Pulsa si decides suspender.">⚖️</button></td>`;
  return `<td>${c}</td>`;
}
export function vNotas(cl) {
  const al = alumnosVista(cl), pr = EV.pruebasDe(cl.id, evSel), pesos = EV.ponderacion(cl.id, evSel);
  const estad = tablaEstad(cl, evSel === 0 ? a => EV.notaFinal(cl.id, a.id) : a => EV.notaEval(cl.id, evSel, a.id, pr).nota);
  const cur = CU.curriculoDe(cl.materia);
  const tiposUsados = Object.keys(EV.TIPOS).filter(t => pr.some(p => p.tipo === t) || pesos[t]);
  const evs = [1, 2, 3].map(e => `<button class="${e === evSel ? 'on' : ''}" data-act="evSel" data-e="${e}">${e}.ª ev.</button>`).join('') + `<button class="${evSel === 0 ? 'on' : ''}" data-act="evSel" data-e="0">Final</button>`;
  const cab = `<div class="fila" style="flex-wrap:wrap;gap:6px"><div class="tabs mini">${evs}</div>
    ${evSel ? `<button class="btn mini no" data-act="nuevaPrueba" data-clase="${cl.id}">+ Prueba</button>
    <button class="btn mini sec no" data-act="examenesPlan" data-clase="${cl.id}" title="Crea las columnas de los examenes previstos en la programacion">📅 Exámenes de la programación</button>
    <button class="btn mini sec no" data-act="noAcudeNP" data-clase="${cl.id}" title="Marca como «no acude nunca» a los alumnos con NP y les pone falta en las listas">🚫 NP → no acude</button>
    <button class="btn mini sec no" data-act="ponderar" data-clase="${cl.id}">⚖️ Ponderación</button>` : ''}
    <button class="btn mini sec no" data-act="importarExcel" data-clase="${cl.id}">📥 Importar Excel</button></div>`;
  if (!al.length) return `<div class="card">${cab}<div class="vacio">Sin alumnado.</div></div>`;
  if (evSel === 0) {
    const filas = al.map(a => { const ns = [1, 2, 3].map(e => EV.notaEval(cl.id, e, a.id).nota); const fi = EV.notaFinalInfo(cl.id, a.id), f = fi.nota; const c = cur ? EV.notaCriterios(cl.id, a.id, cur.criterios).nota : null;
      return `<tr class="enlace" data-href="alumno/${encodeURIComponent(a.id)}"><td>${gTag(a, verColores(cl))}${h(nombreAl(a))}</td>${ns.map(n => `<td class="${clsNota(n)}">${fmt(n)}</td>`).join('')}<td class="${clsNota(f)}"><b>${fmt(f)}</b>${fi.suspende ? ` <span class="muted small">(${fmt(fi.calculada)})</span>` : ''}</td>${celdaDecision(cl.id, 0, a.id, fi)}${cur ? `<td class="muted">${fmt(c)}</td>` : ''}</tr>`; }).join('');
    return `<div class="card" style="overflow-x:auto">${cab}<h2>Evaluación final</h2><table class="tabla notas"><thead><tr><th>Alumno/a</th><th>1.ª</th><th>2.ª</th><th>3.ª</th><th>Final</th><th></th>${cur ? '<th title="Nota calculada con los pesos de los criterios de la programación">Por criterios</th>' : ''}</tr></thead><tbody>${filas}</tbody></table>
      <p class="muted small">Final = media de las evaluaciones con nota. «Por criterios» usa los pesos de la programación y solo cuenta pruebas vinculadas a criterios.</p></div>` + estad;
  }
  // columnas: cada prueba y, tras la última parte de una suma (PP + PE), la columna con la suma sobre 10
  const cols = [];
  pr.forEach((p, i) => { cols.push({ p }); if (p.suma && pr[i + 1]?.suma !== p.suma) cols.push({ suma: EV.unidadesDeNota(pr.filter(x => x.suma === p.suma))[0] }); });
  const colsP = cols.map(c => c.p
    ? `<th class="prueba" data-href="calificar/${encodeURIComponent(c.p.id)}" title="${h(EV.TIPOS[c.p.tipo] || '')}${COMP.textoEvalua(c.p) ? ' · ' + h(COMP.textoEvalua(c.p)) : ''}"><span class="tp tp-${c.p.tipo}"></span>${h(c.p.nombre)}${EV.maxDe(c.p) !== 10 ? ` /${fmt(EV.maxDe(c.p))}` : ''}</th>`
    : `<th class="prueba suma" title="Suma de ${h(c.suma.partes.map(x => x.nombre).join(' + '))}, sobre 10">Σ ${h(c.suma.partes.map(x => x.nombre).join('+'))}</th>`).join('');
  const filas = al.map(a => {
    const ne = EV.notaEval(cl.id, evSel, a.id, pr), { nota, medias } = ne;
    return `<tr><td class="enlace" data-href="alumno/${encodeURIComponent(a.id)}">${gTag(a, verColores(cl))}${h(nombreAl(a))}</td>
      ${cols.map(c => { if (c.suma) { const v = EV.valorUnidad(c.suma, a.id); return `<td class="suma ${clsNota(v)}"><b>${fmt(v)}</b></td>`; }
        const k = EV.calif(c.p.id, a.id), v = EV.valor(k); return `<td class="${clsNota(v)}">${k?.np ? 'NP' : fmt(EV.bruto(k))}</td>`; }).join('')}
      ${tiposUsados.map(t => `<td class="med">${fmt(medias[t])}</td>`).join('')}
      <td class="${clsNota(nota)}"><b>${fmt(nota)}</b>${ne.suspende ? ` <span class="muted small">(${fmt(ne.calculada)})</span>` : ''}</td>${celdaDecision(cl.id, evSel, a.id, ne)}</tr>`;
  }).join('');
  return `<div class="card" style="overflow-x:auto">${cab}
    <p class="small">${EV.sinPonderacion(cl.id, evSel) ? '⚖️ <b>Sin ponderación</b>: cada instrumento pesa lo mismo. Pon tus porcentajes con «⚖️ Ponderación».' : `Ponderación: ${tiposUsados.map(t => `${EV.TIPOS[t]} <b>${fmt(pesos[t] || 0)} %</b>`).join(' · ')}`}</p>
    ${pr.length ? `<table class="tabla notas"><thead><tr><th>Alumno/a</th>${colsP}${tiposUsados.map(t => `<th class="med">Media ${h(EV.TIPOS[t].split(' ')[0].toLowerCase())}</th>`).join('')}<th>Nota</th><th></th></tr></thead><tbody>${filas}</tbody></table>
    <p class="muted small">Toca el nombre de una prueba para calificar rápido. Si falta un instrumento, su peso se reparte entre los demás.</p>`
    : '<div class="vacio">No hay pruebas en esta evaluación. Crea una con <b>+ Prueba</b> o importa tu Excel.</div>'}</div>` + (pr.length ? estad : '');
}

export function vCalificar(id) {
  const p = M.get('pruebas', id); if (!p) return cabecera('Prueba no encontrada', '', '#clases');
  const cl = M.get('clases', p.clase), al = alumnosVista(cl);
  const R = EV.rubricaDe(p), rub = !!R;
  const niv = R ? Array.from({ length: R.niveles }, (_, i) => i + 1) : [];
  const filas = al.map((a, i) => {
    const c = EV.calif(p.id, a.id) || {};
    if (rub) {
      const r = c.rub || [], n = EV.valor(c);
      return `<li class="rub-fila"><span class="nom">${gTag(a, verColores(cl))}${h(nombreAl(a))}</span>
        <span class="rub">${R.criterios.map((k, j) => `<span class="rub-c" title="${h(k.k)}"><small>${h(k.k.slice(0, 6))}</small>${niv.map(v => `<button class="${r[j] === v ? 'on' : ''}" data-act="rub" data-p="${p.id}" data-al="${a.id}" data-j="${j}" data-v="${v}" title="${h(k.d?.[v - 1] || '')}">${v}</button>`).join('')}</span>`).join('')}
        <button class="np ${c.np ? 'on' : ''}" data-act="np" data-p="${p.id}" data-al="${a.id}" title="No entregado">NP</button>
        <b class="rub-nota ${clsNota(n)}">${c.np ? '0' : fmt(n) || '—'}</b></span></li>`;
    }
    return `<li><span class="num">${i + 1}</span><span class="nom">${gTag(a, verColores(cl))}${h(nombreAl(a))}</span>
      <input class="nota-in" type="text" inputmode="decimal" data-p="${p.id}" data-al="${a.id}" value="${c.np ? 'NP' : fmt(c.nota)}" placeholder="—"></li>`;
  }).join('');
  return cabecera(h(p.nombre), `<button class="btn mini sec" data-act="editarPrueba" data-id="${p.id}">✏️ Editar</button>`, `#clase/${encodeURIComponent(p.clase)}`) + `
    <div class="card"><p class="small"><b>${h(cl.nombre)}</b> · ${p.ev}.ª evaluación · ${h(EV.TIPOS[p.tipo])}${p.fecha ? ' · ' + fechaCorta(p.fecha) : ''}${COMP.textoEvalua(p) ? ' · <b>Evalúa:</b> ' + h(COMP.textoEvalua(p)) : ''}</p>
      ${rub ? `<p class="muted small">Rúbrica <b>${h(R.nombre)}</b>: toca un nivel (1-${R.niveles}) en cada criterio. Pasa el ratón por encima para ver el descriptor. La nota sale sola cuando están todos: puntos ÷ máximo × 10${R.criterios.some(c => (Number(c.peso) || 1) !== 1) ? ' (con pesos)' : ''}. <b>NP</b> = no entregado (0).</p>
        <details class="small"><summary>Ver descriptores</summary><table class="tabla"><thead><tr><th>Criterio</th>${[...niv].reverse().map(v => `<th>${v}</th>`).join('')}</tr></thead><tbody>${R.criterios.map(k => `<tr><td><b>${h(k.k)}</b>${(Number(k.peso) || 1) !== 1 ? ` ×${k.peso}` : ''}</td>${[...niv].reverse().map(v => `<td class="izq">${h(k.d?.[v - 1] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`
        : `<p class="muted small">Nota <b>sobre ${fmt(EV.maxDe(p))}</b>${p.suma ? ` · se suma con ${h(M.all('pruebas', x => x.suma === p.suma && x.id !== p.id).map(x => x.nombre).join(' + '))} para la nota sobre 10` : ''}. Escribe la nota y pulsa Intro para pasar al siguiente. Admite coma decimal. «NP» = no presentado (cuenta 0). Vacío = sin nota.</p>`}
    </div>
    <div class="card"><ul class="lista calif">${filas}</ul></div>`;
}

export function fichaNotas(a) {
  const cls = clasesDeAlumno(a); if (!cls.some(cl => EV.pruebasDe(cl.id).length)) return '';
  return `<div class="card" style="overflow-x:auto"><h2>Notas</h2><table class="tabla"><thead><tr><th>Materia</th><th>1.ª</th><th>2.ª</th><th>3.ª</th><th>Final</th><th class="no-imprimir"></th></tr></thead><tbody>
    ${cls.map(cl => { const ns = [1, 2, 3].map(e => EV.notaEval(cl.id, e, a.id).nota), f = EV.notaFinal(cl.id, a.id);
      return `<tr><td><span class="punto" style="background:${colorClase(cl)}"></span>${h(M.get('materias', cl.materia)?.nombre)}</td>${ns.map(n => `<td class="${clsNota(n)}">${fmt(n)}</td>`).join('')}<td class="${clsNota(f)}"><b>${fmt(f)}</b> ${EV.CALIF(f)}</td><td class="no-imprimir">${EV.pruebasDe(cl.id).length ? `<button class="btn mini sec no" data-href="reclama/${encodeURIComponent(cl.id)}/${encodeURIComponent(a.id)}" title="Informe de calificación: cómo sale la nota, prueba a prueba y criterio a criterio">📄 Informe</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}

// ---------- Importar Excel (se procesa en este dispositivo) ----------
export let IMP = null;
// Adivina la clase por el nombre del archivo (p. ej. «3º A_26-27.xlsx», «BAC_1º E…», «HART_…»).
export function claseDeArchivo(nombre) {
  const n = EV.sinTildes(nombre), cls = clasesCurso();
  const por = re => cls.find(c => re.test(EV.sinTildes(c.id + ' ' + c.nombre)));
  if (/hart|arte/.test(n)) return por(/hart|arte/)?.id;
  if (/bac.*1|1º? ?e|hmc|contempor/.test(n)) return por(/hmc|contempor/)?.id;
  const m = n.match(/3\s*[ºo.]?\s*(?:eso\s*)?([a-e])(?![a-z])/); if (m) return por(new RegExp(`geh-3${m[1]}`))?.id;
  return '';
}
export function vImportar() {
  const volver = IMP?.volver ? `#clase/${encodeURIComponent(IMP.volver)}` : '#clases';
  if (!IMP) return cabecera('Importar Excel', '', volver) + `<div class="card"><div class="vacio">Vuelve a una clase y pulsa <b>📥 Importar Excel</b>.</div></div>`;
  const opTipo = t => `<option value="">— ignorar —</option>${Object.entries(EV.TIPOS).map(([k, v]) => `<option value="${k}" ${k === t ? 'selected' : ''}>${v}</option>`).join('')}`;
  const clave = x => EV.sinTildes(x);
  const tarjetas = IMP.archivos.map((f, fi) => {
    const cl = M.get('clases', f.clase);
    const existentes = cl ? alumnosClase(cl) : [];
    const mapa = new Set(existentes.filter(x => !x.ficticio).map(x => clave(`${x.apellidos}, ${x.nombre}`)));
    const hojas = f.hojas.filter(x => x.A);
    const alumnos = hojas[0]?.A.alumnos || [];
    const nuevos = alumnos.filter(x => !mapa.has(clave(x.nombre))).length;
    // Varios grupos en una clase (Arte 2.º D + 2.º E): reparto por el color de la fila
    const familias = [...new Set(alumnos.map(x => x.color).filter(Boolean))];
    if (cl?.grupos.length > 1 && familias.length >= 2 && !f.porColor) {
      const gNom = g => EV.sinTildes(M.get('grupos', g)?.nombre || '');
      const porLetra = l => cl.grupos.find(g => new RegExp(`\\b${l}$`).test(gNom(g)));
      f.porColor = {};
      familias.forEach((fam, i) => { f.porColor[fam] = (fam === 'azul' && porLetra('d')) || (fam === 'verde' && porLetra('e')) || cl.grupos[Math.min(i, cl.grupos.length - 1)]; });
    }
    if (!(cl?.grupos.length > 1)) f.porColor = null;
    const ICO = { azul: '🔵', verde: '🟢', rojo: '🔴', amarillo: '🟡', morado: '🟣' };
    const repartoColor = f.porColor ? `<div class="aviso"><span>🎨 Grupo según el color de la fila:
      ${Object.keys(f.porColor).map(fam => `<label class="check">${ICO[fam] || '⬤'} ${fam} (${alumnos.filter(x => x.color === fam).length}) →
        <select class="imp-color" data-fi="${fi}" data-fam="${fam}">${cl.grupos.map(g => `<option value="${g}" ${f.porColor[fam] === g ? 'selected' : ''}>${h(M.get('grupos', g)?.nombre)}</option>`).join('')}</select></label>`).join(' ')}
      ${alumnos.some(x => !x.color) ? `<br><span class="muted small">${alumnos.filter(x => !x.color).length} sin color → van al grupo de «Alumnado nuevo a».</span>` : ''}
      <br><b>Total: ${alumnos.length}</b></span></div>` : '';
    return `<div class="card imp-archivo" data-fi="${fi}" style="overflow-x:auto">
      <h2>📄 ${h(f.nombre)}</h2>
      <div class="fila" style="flex-wrap:wrap"><label class="campo no">Clase</label>
        <select class="imp-clase" data-fi="${fi}"><option value="">— no importar —</option>${clasesCurso().map(c => `<option value="${c.id}" ${c.id === f.clase ? 'selected' : ''}>${h(c.nombre)}</option>`).join('')}</select>
        ${cl?.grupos.length > 1 ? `<label class="campo no">Alumnado nuevo a</label><select class="imp-grupo" data-fi="${fi}">${cl.grupos.map(g => `<option value="${g}">${h(M.get('grupos', g)?.nombre)}</option>`).join('')}</select>` : ''}</div>
      ${!hojas.length ? '<div class="aviso ko"><span>No encuentro ninguna hoja con la cabecera «ALUMNOS/AS».</span></div>' : `
      <p class="small">👥 ${alumnos.length} alumnos · ${alumnos.length - nuevos} ya en el cuaderno · <b>${nuevos} nuevos</b>${existentes.some(x => x.ficticio) ? ' · se borrará el alumnado ficticio' : ''}.</p>
      ${repartoColor}
      ${hojas.map(hj => `<details ${hj.A.columnas.some(c => c.tipo && IMP.evs.includes(c.ev)) ? 'open' : ''}><summary><b>Hoja «${h(hj.nombre)}»</b> <span class="muted small">(${hj.A.columnas.filter(c => c.tipo).length} columnas con notas)</span></summary>
        <table class="tabla"><thead><tr><th>Col.</th><th class="izq">Cabecera</th><th>Notas</th><th>Ev.</th><th>Tipo</th></tr></thead><tbody>
        ${hj.A.columnas.map((c, ci) => `<tr class="${IMP.evs.includes(c.ev) ? '' : 'apagada'}"><td>${c.letra}</td><td class="izq">${h(c.cab)}${c.grupo && c.grupo !== c.cab ? ` <span class="muted small">(${h(c.grupo)})</span>` : ''}${c.escala === 10 ? ' <span class="chip" title="Solo hay 0 y 1: se pasa a 0 / 10">0/1 → 0/10</span>' : ''}${c.suma ? ' <span class="chip" title="Se suma con su pareja para la nota de examen sobre 10">sobre 5 · PP + PE</span>' : ''}</td><td>${c.n}</td>
          <td><select class="imp-ev" data-fi="${fi}" data-hj="${hj.i}" data-ci="${ci}">${[1, 2, 3].map(e => `<option ${e === c.ev ? 'selected' : ''}>${e}</option>`).join('')}</select></td>
          <td><select class="imp-tipo" data-fi="${fi}" data-hj="${hj.i}" data-ci="${ci}">${opTipo(c.tipo)}</select></td></tr>`).join('')}
        </tbody></table></details>`).join('')}`}
    </div>`;
  }).join('');
  return cabecera('📥 Importar mis Excel', '', volver) + `
    <div class="card"><p class="small">Los archivos se leen <b>solo en este dispositivo</b>: no se envían a ningún sitio. Después todo queda cifrado en tu cuaderno.</p>
      <p class="small">Evaluaciones que se importan: ${[1, 2, 3].map(e => `<label class="check"><input type="checkbox" class="imp-evs" value="${e}" ${IMP.evs.includes(e) ? 'checked' : ''}> ${e}.ª</label>`).join(' ')}</p>
      <p class="muted small">Revisa la clase de cada archivo y el tipo de cada columna. MEDIA, NOTA y TOTAL se ignoran: la app las calcula. Si vuelves a importar, se actualizan las mismas pruebas (no se duplican).</p></div>
    ${tarjetas}
    <div class="card"><button class="btn ancho" data-act="impConfirmar">Importar alumnado y notas</button></div>`;
}
// Editor de rúbricas: una línea por criterio → «Criterio [peso] | nivel máx | … | nivel 1»
export async function formRubrica(R) {
  const lineas = (R.criterios || []).map(c => [`${c.k}${(Number(c.peso) || 1) !== 1 ? ` [${c.peso}]` : ''}`, ...[...(c.d || [])].reverse()].join(' | ')).join('\n');
  const r = await modal(`<h2>${R.id ? 'Editar rúbrica' : 'Nueva rúbrica'}</h2>
    <label class="campo">Nombre</label><input name="nombre" required value="${h(R.nombre || '')}" placeholder="Exposición oral, Proyecto SA 2, Comentario de obra…">
    <label class="campo">Niveles</label><select name="niveles">${[2, 3, 4, 5, 6].map(n => `<option ${n === (R.niveles || 4) ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <label class="campo">Criterios (uno por línea)</label>
    <textarea name="crit" rows="9" style="font-size:.85rem" placeholder="Contenido [2] | Completo y riguroso | Algún error | Incompleto | Muy pobre&#10;Expresión | Clara y fluida | Correcta | Con dificultades | Confusa">${h(lineas)}</textarea>
    <p class="muted small">Formato: <b>Criterio [peso] | descriptor del nivel más alto | … | nivel 1</b>. El peso es opcional (por defecto 1). Los descriptores también son opcionales.</p>
    ${botonesModal('Guardar', R.id ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`);
  if (!r) return;
  if (r._accion === 'borrar') {
    if (M.all('pruebas', p => p.rubrica === R.id).length) return toast('Hay pruebas que usan esta rúbrica. Cámbialas antes de borrarla.', 5000);
    if (confirm('¿Borrar la rúbrica?')) { M.borrar('rubricas', R.id); toast('Rúbrica borrada.'); pintar(); } return;
  }
  const niveles = Number(r.niveles);
  const criterios = r.crit.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [cab, ...ds] = l.split('|').map(s => s.trim());
    const m = cab.match(/^(.*?)\s*\[(\d+(?:[.,]\d+)?)\]\s*$/);
    return { k: (m ? m[1] : cab).trim(), peso: m ? Number(m[2].replace(',', '.')) : 1, d: ds.slice(0, niveles).reverse() };
  });
  if (!criterios.length) return toast('Escribe al menos un criterio.');
  M.put('rubricas', { ...(R.id ? R : {}), nombre: r.nombre.trim(), niveles, criterios });
  toast('Rúbrica guardada.'); pintar();
}

// ---------- Exámenes de la programación: columnas de examen según el calendario del curso ----------
// Propone un examen por unidad (fecha prevista en el plan de la clase); el docente revisa la lista antes de crear.
export const finEv = ev => ev >= 3 ? CAL.FIN_LECTIVO.ESO : CAL.TRIM[ev - 1].fin;
export const nomExamen = n => `EX. T${n}`;
export async function examenesPlan(claseId) {
  const cl = M.get('clases', claseId), hoy = M.iso(new Date()), ev = evSel || 2;
  let plan = null; try { plan = CAL.planClase(cl, hoy); } catch (e) { plan = null; }
  const props = new Map();   // unidad → fecha
  // 1) la unidad que se está dando ahora: su examen, hoy (si no tiene otro previsto más adelante)
  const actual = CU.avanceDe(cl.id).actual ?? plan?.actual ?? null;
  // 2) exámenes del plan (también los de las 3 últimas semanas que aún no tienen columna) hasta el final de la evaluación;
  //    la unidad es la de la sesión anterior al examen
  const desde = M.iso(new Date(Date.now() - 21 * 864e5));
  const tieneExamen = n => EV.pruebasDe(cl.id).some(p => p.tipo === 'examen' && new RegExp('(^|\\D)' + n + '(\\D|$)').test(p.nombre.replace(/^\D*/, '')));
  let ud = null;
  for (const h of plan?.huecos || []) {
    if (h.tipo !== 'examen' && h.ud != null) ud = h.ud;
    if (h.tipo === 'examen' && h.fecha >= desde && h.fecha <= finEv(ev) && ud != null && !props.has(ud) && !tieneExamen(ud)) props.set(ud, h.fecha);
  }
  if (actual != null && !props.has(Number(actual)) && !tieneExamen(Number(actual))) props.set(Number(actual), hoy);
  const ya = new Set(EV.pruebasDe(cl.id).map(p => EV.sinTildes(p.nombre).replace(/[^a-z0-9]/g, '')));
  const lineas = [...props].sort((a, b) => a[1].localeCompare(b[1])).map(([n, f]) => `${nomExamen(n)} | ${f}${ya.has(EV.sinTildes(nomExamen(n)).replace(/[^a-z0-9]/g, '')) ? ' | ya existe' : ''}`).join('\n');
  const r = await modal(`<h2>📅 Exámenes de la programación · ${h(cl.nombre)}</h2>
    <p class="small">Exámenes previstos para la <b>${ev}.ª evaluación</b> según el calendario del curso (uno por unidad). Revisa la lista: una línea por examen, <b>Nombre | fecha (aaaa-mm-dd)</b>. Puedes cambiar fechas, borrar o añadir líneas.</p>
    <label class="campo">Evaluación</label><select name="ev">${[1, 2, 3].map(e => `<option value="${e}" ${e === ev ? 'selected' : ''}>${e}.ª evaluación</option>`).join('')}</select>
    <label class="campo">Exámenes</label><textarea name="lista" style="min-height:160px" placeholder="EX. T3 | ${hoy}">${h(lineas)}</textarea>
    <p class="muted small">Se llaman como las columnas de tus Excel («EX. T3»): al importar el Excel, las notas caen en la misma columna. Los que ya existen no se duplican.</p>${botonesModal('Crear')}`);
  if (!r) return;
  let n = 0;
  for (const lin of r.lista.split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
    const [nombre, fecha = ''] = lin.split('|').map(x => x.trim());
    if (!nombre) continue;
    const k = EV.sinTildes(nombre).replace(/[^a-z0-9]/g, '');
    if (EV.pruebasDe(cl.id).some(p => EV.sinTildes(p.nombre).replace(/[^a-z0-9]/g, '') === k)) continue;
    M.put('pruebas', { clase: cl.id, ev: Number(r.ev), tipo: 'examen', nombre, fecha: /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : '', criterios: [], max: 10 }); n++;
  }
  evSel = Number(r.ev); toast(n ? `Creados ${n} exámenes.` : 'No había exámenes nuevos que crear.'); pintar();
}

export async function formPrueba(p) {
  const cl = M.get('clases', p.clase), cur = CU.curriculoDe(cl?.materia);
  const sel = new Set(p.criterios || []);
  const r = await modal(`<h2>${p.id ? 'Editar prueba' : 'Nueva prueba'}</h2><p class="muted small">${h(cl?.nombre)}</p>
    <label class="campo">Nombre</label><input name="nombre" required value="${h(p.nombre || '')}" placeholder="Examen T3, Cuaderno 1.ª revisión, Mapa de Europa…">
    <div class="fila"><div style="flex:1"><label class="campo">Tipo</label><select name="tipo">${Object.entries(EV.TIPOS).map(([k, v]) => `<option value="${k}" ${k === p.tipo ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div><label class="campo">Evaluación</label><select name="ev">${[1, 2, 3].map(e => `<option ${e === Number(p.ev) ? 'selected' : ''}>${e}</option>`).join('')}</select></div></div>
    <div class="fila"><div style="flex:1"><label class="campo">Fecha</label><input type="date" name="fecha" value="${h(p.fecha || '')}"></div>
      <div><label class="campo">Nota sobre</label><input type="number" name="max" min="1" max="100" step="0.5" value="${EV.maxDe(p)}" style="width:80px"></div></div>
    ${(() => { const otras = M.all('pruebas', x => x.clase === p.clase && x.id !== p.id && x.tipo !== 'cuaderno'); const pareja = p.suma ? otras.find(x => x.suma === p.suma) : null;
      return otras.length ? `<label class="campo">Se suma con (p. ej. PP + PE)</label><select name="suma_con"><option value="">— no, va sola —</option>${otras.map(x => `<option value="${x.id}" ${pareja?.id === x.id ? 'selected' : ''}>${x.ev}.ª ev · ${h(x.nombre)}</option>`).join('')}</select>` : ''; })()}
    ${cur ? `<label class="campo">Criterios que evalúa</label><div class="crit-sel">${cur.criterios.map(c => `<label class="check" title="${h(c.texto)}"><input type="checkbox" name="c_${c.id}" ${sel.has(c.id) ? 'checked' : ''}> ${h(c.id)} <span class="muted">(${fmt(c.peso)} %)</span></label>`).join('')}</div>` : ''}
    <label class="campo">Calificar con rúbrica</label><select name="rubrica"><option value="">— sin rúbrica (nota numérica) —</option>${EV.rubricas().map(R => `<option value="${R.id}" ${(p.rubrica || (p.tipo === 'cuaderno' && !p.id ? 'cuaderno' : '')) === R.id ? 'selected' : ''}>${h(R.nombre)} · ${R.criterios.length} criterios</option>`).join('')}</select>
    <p class="muted small">Crea o importa rúbricas en <b>Ajustes › Rúbricas</b>.</p>
    ${botonesModal('Guardar', p.id ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`);
  if (!r) return;
  if (r._accion === 'borrar') {
    if (!confirm('¿Borrar la prueba y todas sus notas?')) return;
    for (const c of M.all('calif', c => c.prueba === p.id)) M.borrar('calif', c.id);
    M.borrar('pruebas', p.id); toast('Prueba borrada.'); location.hash = 'clase/' + encodeURIComponent(p.clase); return;
  }
  const criterios = cur ? cur.criterios.filter(c => r['c_' + c.id]).map(c => c.id) : (p.criterios || []);
  const max = Number(r.max) > 0 ? Number(r.max) : 10;
  let suma = null;
  if (r.suma_con) { const otra = M.get('pruebas', r.suma_con); suma = otra.suma || `s|${M.uid()}`; if (!otra.suma) M.put('pruebas', { ...otra, suma }); }
  else if (p.suma) { const resto = M.all('pruebas', x => x.suma === p.suma && x.id !== p.id); if (resto.length === 1) M.put('pruebas', { ...resto[0], suma: null }); }
  const n = M.put('pruebas', { ...p, nombre: r.nombre.trim(), tipo: r.tipo, ev: Number(r.ev), fecha: r.fecha, criterios, max, suma, rubrica: r.rubrica || (r.tipo === 'cuaderno' ? 'cuaderno' : null) });
  setTabClase('notas'); evSel = Number(r.ev);
  location.hash = 'calificar/' + encodeURIComponent(n.id); pintar();
}
export function titulo(s) { return s.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Y)\b/g, w => w.toLowerCase()); }

// ---------- Fase 3: programación (unidades y criterios) ----------
export const TRIM = { 1: '1.ª evaluación', 2: '2.ª evaluación', 3: '3.ª evaluación' };
export function vProgramacion(cl) {
  const cur = CU.curriculoDe(cl.materia);
  if (!cur) return `<div class="card"><h2>📚 Programación</h2><div class="vacio">Aún no hay programación de esta materia.<br>Créala aquí o, si tienes el archivo, cárgala en <b>Ajustes › Programaciones</b>.<br><button class="btn" data-act="editarProgramacion" data-clase="${cl.id}" style="margin-top:10px">✏️ Crear la programación</button></div></div>`;
  const av = CU.avanceDe(cl.id), usadas = CU.sesionesPorUnidad(cl.id), hechas = new Set(av.hechas || []);
  const nHechas = cur.unidades.filter(u => hechas.has(u.n)).length;
  const pct = cur.unidades.length ? Math.round(100 * nHechas / cur.unidades.length) : 0;
  const porTrim = [1, 2, 3].map(t => cur.unidades.filter(u => u.trimestre === t));
  const unidades = porTrim.map((us, i) => us.length ? `<h3 class="trim">${TRIM[i + 1]}</h3><ul class="lista unidades">${us.map(u => {
    const est = hechas.has(u.n) ? 'hecha' : av.actual === u.n ? 'actual' : '';
    const uso = usadas[u.n] || 0, plan = u.sesiones;
    const exceso = plan && uso > plan;
    return `<li class="ud ${est}"><span class="num">${u.n}</span><span class="nom">${h(u.titulo)}<br><span class="muted small">${u.cuando ? h(u.cuando) + ' · ' : ''}${plan ? `${uso}/${plan} sesiones` : `${uso} sesiones`}${exceso ? ' <b class="n-f">· pasada de tiempo</b>' : ''}</span></span>
      <span class="botones"><button class="btn mini ${est === 'actual' ? '' : 'sec'}" data-act="unidad" data-clase="${cl.id}" data-n="${u.n}" data-e="${est === 'actual' ? '' : 'actual'}" title="En curso">▶</button><button class="btn mini ${est === 'hecha' ? '' : 'sec'}" data-act="unidad" data-clase="${cl.id}" data-n="${u.n}" data-e="${est === 'hecha' ? '' : 'hecha'}" title="Dada">✓</button></span></li>`;
  }).join('')}</ul>` : '').join('');
  const sab = Object.fromEntries((cur.saberes || []).map(s => [s.id, s.texto]));
  const bloques = (cur.saberes || []).filter(s => !s.id.includes('.'));
  const saberesHtml = bloques.map(b => `<details class="bloque"><summary><b>${h(b.id)}. ${h(b.texto)}</b> <span class="muted small">(${cur.saberes.filter(s => s.id.startsWith(b.id + '.')).length})</span></summary><ul class="saberes">${cur.saberes.filter(s => s.id.startsWith(b.id + '.')).map(s => `<li class="${s.id.split('.').length > 2 ? 'sub' : ''}"><b>${h(s.id)}</b> ${h(s.texto)}</li>`).join('')}</ul></details>`).join('');
  const crit = cur.criterios.map(c => `<tr><td><b>${h(c.id)}</b></td><td class="izq small">${h(c.texto)}<div class="muted">${(c.descriptores || []).map(d => `<span class="chip">${h(d)}</span>`).join(' ')}${c.saberes?.length ? ` · Saberes: ${c.saberes.map(s => `<abbr title="${h(sab[s] || '')}">${h(s)}</abbr>`).join(', ')}` : ''}</div></td><td><b>${String(c.peso ?? '—').replace('.', ',')} %</b></td></tr>`).join('');
  return `<div class="card"><div class="fila"><h2>Unidades · ${nHechas}/${cur.unidades.length} dadas</h2><span class="chip">${pct} %</span><button class="btn mini sec no no-imprimir" data-act="editarProgramacion" data-clase="${cl.id}" style="margin-left:auto">✏️ Editar</button></div>
      <div class="barra"><span style="width:${pct}%"></span></div>
      <p class="muted small">▶ marca la unidad en curso. ✓ la da por terminada. Las sesiones se cuentan con la unidad que elijas al anotar cada clase.</p>
      ${unidades}</div>
    <div class="card" style="overflow-x:auto"><h2>Criterios de evaluación y peso</h2>
      ${cur.reparto ? `<p class="small">${Object.entries(cur.reparto).map(([k, v]) => `${h(k)}: <b>${String(v).replace('.', ',')} %</b>`).join(' · ')}</p>` : ''}
      <table class="tabla crit"><thead><tr><th>Crit.</th><th class="izq">Descripción</th><th>Peso</th></tr></thead><tbody>${crit}</tbody></table>
      ${cur.notas ? `<p class="muted small" style="margin-top:10px">📝 ${h(cur.notas)}</p>` : ''}
      <p class="muted small">Fuente: ${h(cur.fuente)}</p></div>
    ${saberesHtml ? `<div class="card"><h2>Saberes básicos (contenidos del decreto)</h2>${saberesHtml}</div>` : ''}`;
}

export function guardarNotaInput(inp) {
  const t = inp.value.trim().toUpperCase(), { p, al } = inp.dataset;
  if (!t) EV.ponerNota(p, al, null);
  else if (t === 'NP') EV.ponerNota(p, al, { np: true, nota: null, rub: null });
  else {
    const n = Number(t.replace(',', '.')), max = EV.maxDe(M.get('pruebas', p));
    if (isNaN(n) || n < 0 || n > max) { inp.classList.add('mal'); toast(`Nota entre 0 y ${fmt(max)}, o NP.`); return; }
    EV.ponerNota(p, al, { nota: n, np: false, rub: null });
  }
  inp.classList.remove('mal'); inp.classList.add('ok');
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.classList?.contains('nota-in')) return;
  e.preventDefault();
  const ins = [...document.querySelectorAll('.nota-in')], i = ins.indexOf(e.target);
  (ins[i + 1] || e.target).focus(); ins[i + 1]?.select();
});
// Lee varios Excel y analiza sus hojas de calificaciones (en este dispositivo).
export async function prepararImportacion(files, claseDefecto) {
  const archivos = [];
  for (const f of files) {
    const hojas = await EV.abrirExcel(f), res = [];
    for (const [i, s] of hojas.entries()) {
      if (!/calific/i.test(s.nombre)) continue;
      const filas = await s.leer(), A = EV.analizarHoja(filas, s.nombre === 'Calificaciones' || /^\s*calificaciones\s*$/i.test(s.nombre) ? '' : s.nombre);
      res.push({ i: res.length, nombre: s.nombre.trim(), filas, A });
    }
    archivos.push({ nombre: f.name, hojas: res, clase: (files.length === 1 && claseDefecto) || claseDeArchivo(f.name) || claseDefecto || '' });
  }
  return archivos;
}


// ---------- Acciones (data-act) ----------
// ---------- Programación a mano (sin archivo): unidades y criterios, una línea por elemento ----------
const textoUnidades = us => (us || []).map(u => [`${u.n}. ${u.titulo}`, u.trimestre || '', u.sesiones || '', u.cuando || ''].join(' | ').replace(/( \| )+$/, '')).join('\n');
const textoCriterios = cs => (cs || []).map(c => [c.id, c.texto, c.peso ?? '', (c.descriptores || []).join(' '), (c.saberes || []).join(' ')].join(' | ').replace(/( \| )+$/, '')).join('\n');
export function leerUnidades(txt, previas = []) {
  const out = [], usados = new Set(), lineas = String(txt || '').split('\n').map(x => x.trim()).filter(Boolean);
  // las unidades sin número van detrás del mayor número usado (en el texto o antes)
  let sig = Math.max(0, ...previas.map(u => u.n), ...lineas.map(l => Number((l.match(/^(\d+)\s*[.)-]/) || [])[1] || 0))) + 1;
  for (const lin of lineas) {
    const [a, t = '', s = '', cuando = ''] = lin.split('|').map(x => x.trim());
    const m = a.match(/^(\d+)\s*[.)-]\s*(.*)$/), titulo = (m ? m[2] : a).trim();
    if (!titulo) throw new Error(`Falta el título en «${lin}».`);
    let n = m ? Number(m[1]) : sig++; if (usados.has(n)) throw new Error(`El número ${n} está repetido.`); usados.add(n);
    const trimestre = t ? Number(String(t).replace(/\D/g, '')) : 1;
    if (![1, 2, 3].includes(trimestre)) throw new Error(`Trimestre no válido en «${lin}» (1, 2 o 3).`);
    const ses = s ? Number(String(s).replace(/\D/g, '')) : null;
    const prev = previas.find(u => u.n === n) || {};
    out.push({ ...prev, n, titulo, trimestre, sesiones: ses || null, cuando });
  }
  return out;
}
const textoSaberes = ss => (ss || []).map(x => `${x.id} | ${x.texto}`).join('\n');
export function leerSaberes(txt) {
  const out = [], ids = new Set();
  for (const lin of String(txt || '').split('\n').map(x => x.trim()).filter(Boolean)) {
    const i = lin.indexOf('|'), id = (i < 0 ? lin : lin.slice(0, i)).trim().toUpperCase(), texto = i < 0 ? '' : lin.slice(i + 1).trim();
    if (!/^[A-ZÑ]+(\.\d+)*$/.test(id)) throw new Error(`«${lin}»: empieza por el código del saber (p. ej., A o A.1).`);
    if (ids.has(id)) throw new Error(`El saber ${id} está repetido.`); ids.add(id);
    if (!texto) throw new Error(`Falta el texto del saber ${id}.`);
    out.push({ id, texto });
  }
  return out;
}
export function leerCriterios(txt, previos = [], saberes = null) {
  const out = [], ids = new Set(), validos = saberes?.length ? new Set(saberes.map(x => x.id)) : null;
  for (const lin of String(txt || '').split('\n').map(x => x.trim()).filter(Boolean)) {
    const [id, texto = '', peso = '', desc = '', sab] = lin.split('|').map(x => x.trim());
    if (!/^\d+(\.\d+)*$/.test(id)) throw new Error(`«${lin}»: empieza por el número del criterio (p. ej., 1.1).`);
    if (ids.has(id)) throw new Error(`El criterio ${id} está repetido.`); ids.add(id);
    if (!texto) throw new Error(`Falta el texto del criterio ${id}.`);
    const p = peso === '' ? null : Number(peso.replace(',', '.').replace('%', ''));
    if (p != null && (isNaN(p) || p < 0 || p > 100)) throw new Error(`Peso no válido en el criterio ${id}.`);
    const prev = previos.find(c => c.id === id) || {};
    // saberes: sin 5.ª parte se conservan; «-» los quita
    const sabs = sab == null || sab === '' ? (prev.saberes || []) : sab === '-' ? [] : sab.split(/[\s,;]+/).filter(Boolean).map(x => x.toUpperCase());
    const mal = validos && sabs.find(x => !validos.has(x));
    if (mal) throw new Error(`Criterio ${id}: el saber ${mal} no está en la lista de saberes.`);
    out.push({ ...prev, id, ce: Number(id.split('.')[0]), texto, peso: p, descriptores: desc ? desc.split(/[\s,;]+/).filter(Boolean).map(d => d.toUpperCase()) : (prev.descriptores || []), saberes: sabs });
  }
  return out;
}
async function editarProgramacion(clase) {
  const cl = M.get('clases', clase), mat = M.get('materias', cl.materia), cur = CU.curriculoDe(cl.materia);
  const r = await modal(`<h2>✏️ Programación · ${h(mat?.nombre || '')}</h2>
    <p class="muted small">Vale para todas tus clases de esta materia. Una línea por elemento; separa las partes con «|».</p>
    <label class="campo">Unidades: número. título | trimestre | sesiones | cuándo</label>
    <textarea name="u" rows="8" style="font-family:monospace" placeholder="1. El relieve de España | 1 | 8 | Septiembre-octubre&#10;2. Los climas | 1 | 6">${h(textoUnidades(cur?.unidades))}</textarea>
    <label class="campo">Criterios de evaluación: número | texto | peso % | competencias | saberes</label>
    <textarea name="c" rows="8" style="font-family:monospace" placeholder="1.1 | Identificar los rasgos del relieve… | 10 | CCL2 STEM4 | A.1 A.2">${h(textoCriterios(cur?.criterios))}</textarea>
    <p class="muted small">Peso, competencias y saberes son opcionales. Los pesos deberían sumar 100. Escribe «-» en saberes para quitarlos.</p>
    <details ${cur?.saberes?.length ? '' : 'open'}><summary class="campo">Saberes básicos (contenidos): código | texto</summary>
    <textarea name="s" rows="8" style="font-family:monospace;width:100%" placeholder="A | Retos del mundo actual&#10;A.1 | Fuentes de información…">${h(textoSaberes(cur?.saberes))}</textarea>
    <p class="muted small">Una letra por bloque (A, B, C) y A.1, A.2… por saber.</p></details>
    <div class="err" id="pro-err"></div>${botonesModal('Guardar')}`, {
    onOpen: f => f.querySelector('button[value=ok]').addEventListener('click', ev => {
      try { leerUnidades(f.u.value, cur?.unidades); leerCriterios(f.c.value, cur?.criterios, leerSaberes(f.s.value)); } catch (e) { ev.preventDefault(); f.querySelector('#pro-err').textContent = e.message; }
    })
  });
  if (!r) return;
  if (cur && r.u.trim() === textoUnidades(cur.unidades) && r.c.trim() === textoCriterios(cur.criterios) && r.s.trim() === textoSaberes(cur.saberes)) return toast('Sin cambios.');
  const unidades = leerUnidades(r.u, cur?.unidades), saberes = leerSaberes(r.s), criterios = leerCriterios(r.c, cur?.criterios, saberes);
  M.put('curriculo', { instrumentos: [], saberes: [], reparto: null, notas: '', ...(cur || {}), id: cl.materia, curso: cl.curso || cursoId, materia: cl.materia, unidades, criterios, saberes, fuente: cur?.fuente && !/a mano/.test(cur.fuente) ? cur.fuente + ' · retocada a mano' : (cur?.fuente || 'Introducida a mano') });
  const suma = criterios.reduce((s, c) => s + (c.peso || 0), 0);
  toast(`Programación guardada: ${unidades.length} unidades y ${criterios.length} criterios${criterios.some(c => c.peso != null) && Math.round(suma) !== 100 ? ` (los pesos suman ${String(EV.r2(suma)).replace('.', ',')} %)` : ''}.`, 5000); pintar();
}

export const ACC_NOTAS = {
  async editarProgramacion({ clase }) { await editarProgramacion(clase); },
  async nuevaRubrica({ base }) {
    const b = base ? EV.rubricaPorId(base) : null;
    await formRubrica(b ? { nombre: 'Copia de ' + b.nombre, niveles: b.niveles, criterios: b.criterios.map(c => ({ ...c, d: [...(c.d || [])] })) } : { nombre: '', niveles: 4, criterios: [] });
  },
  async editarRubrica({ id }) { await formRubrica(M.get('rubricas', id)); },
  async rubricaWord() {
    const f = await elegirArchivo('.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'); if (!f) return;
    try { await formRubrica(await EV.leerRubricaWord(f)); } catch (e) { toast(e.message, 5000); }
  },

  // ---- notas ----
  evSel({ e }) { evSel = Number(e); pintar(); },
  async examenesPlan({ clase }) { await examenesPlan(clase); },
  async nuevaPrueba({ clase }) { await formPrueba({ clase, ev: evSel, tipo: 'examen', fecha: M.iso(new Date()), criterios: [] }); },
  async editarPrueba({ id }) { await formPrueba(M.get('pruebas', id)); },
  async decidir({ clase, e, al }) {
    const ev = Number(e), a = M.get('alumnos', al), info = ev ? EV.notaEval(clase, ev, al) : EV.notaFinalInfo(clase, al);
    const id = EV.idDecision(clase, ev, al), d = M.get('decisiones', id);
    const r = await modal(`<h2>⚖️ Decidir la calificación</h2>
      <p><b>${h(nombreAl(a))}</b> · ${ev ? ev + '.ª evaluación' : 'evaluación final'} · nota calculada <b>${fmt(info.calculada)}</b></p>
      <p class="small">Por la escala aprueba desde ${fmt(EV.escala().SU)}. Si lo consideras, puedes suspender: la nota pasa a <b>${EV.notaSuspensa(info.calculada)} (IN)</b> en el cuaderno, los informes y las estadísticas.</p>
      <label class="check"><input type="checkbox" name="suspende" ${d?.suspende ? 'checked' : ''}> Suspender</label>
      <label class="campo">Motivo (sale en el informe de calificación) ${dictarBtn('motivo')}</label><textarea name="motivo" rows="2" placeholder="No ha entregado el trabajo obligatorio; no alcanza los criterios mínimos…">${h(d?.motivo || '')}</textarea>
      ${botonesModal('Guardar')}`);
    if (!r) return;
    if (r.suspende) M.put('decisiones', { id, clase, ev, alumno: al, suspende: true, motivo: r.motivo || '', fecha: M.iso(new Date()) });
    else if (d) M.borrar('decisiones', id);
    toast(r.suspende ? 'Calificación: suspenso por decisión tuya.' : 'Se aplica la escala.'); pintar();
  },
  async editarEscala() {
    const c = curso(), e = EV.escala();
    const r = await modal(`<h2>🎯 Escala de calificación · ${h(cursoId)}</h2>
      <p class="small">Nota mínima de cada calificación. <b>SU</b> es el aprobado. Se aplica a colores, aprobados, informes y estadísticas.</p>
      <div class="fila" style="flex-wrap:wrap">${['SU', 'BI', 'NT', 'SB'].map(k => `<div><label class="campo">${k}</label><input name="${k}" value="${fmt(e[k])}" style="width:70px" required></div>`).join('')}</div>
      <p class="muted small">Por defecto: SU 4,6 · BI 5,6 · NT 6,6 · SB 8,6. Entre el aprobado y 5 puedes suspender a un alumno concreto con ⚖️ en la tabla de notas.</p>
      ${botonesModal('Guardar', '<button class="btn sec" value="def" formnovalidate style="margin-right:auto">Por defecto</button>')}`);
    if (!r) return;
    let esc = null;
    if (r._accion !== 'def') {
      esc = Object.fromEntries(['SU', 'BI', 'NT', 'SB'].map(k => [k, Number(String(r[k]).replace(',', '.'))]));
      if (Object.values(esc).some(v => isNaN(v) || v < 0 || v > 10) || !(esc.SU < esc.BI && esc.BI < esc.NT && esc.NT < esc.SB)) return toast('Revisa la escala: números entre 0 y 10, de menor a mayor.');
    }
    M.put('cursos', { ...c, escala: esc }); toast('Escala guardada.'); pintar();
  },
  async ponderar({ clase }) {
    const p = EV.ponderacion(clase, evSel);
    const r = await modal(`<h2>⚖️ Ponderación · ${evSel}.ª evaluación</h2><p class="muted small">Porcentaje de cada instrumento. Lo que no uses, déjalo en 0.</p>
      ${Object.entries(EV.TIPOS).map(([k, v]) => `<div class="fila"><label class="campo no" style="flex:1">${v}</label><input type="number" step="0.5" min="0" max="100" name="${k}" value="${p[k] || 0}" style="width:90px"> %</div>`).join('')}
      <label class="check"><input type="checkbox" name="todas" value="1"> Aplicar a las tres evaluaciones</label>
      ${botonesModal('Guardar')}`);
    if (!r) return;
    const pesos = {}; for (const k of Object.keys(EV.TIPOS)) { const v = Number(r[k]); if (v > 0) pesos[k] = v; }
    const tot = Object.values(pesos).reduce((a, b) => a + b, 0);
    for (const ev of r.todas ? [1, 2, 3] : [evSel]) EV.guardarPonderacion(clase, ev, pesos);
    toast(tot === 100 ? 'Ponderación guardada.' : `Guardada. Ojo: suma ${fmt(tot)} % (se reparte en proporción).`, 4000); pintar();
  },
  rub({ p, al, j, v }) {
    const R = EV.rubricaDe(M.get('pruebas', p));
    const c = EV.calif(p, al) || {}, r = Array.from({ length: R.criterios.length }, (_, i) => c.rub?.[i] || 0);
    r[Number(j)] = r[Number(j)] === Number(v) ? 0 : Number(v);   // tocar otra vez el mismo nivel lo quita
    EV.ponerNota(p, al, { rub: r, np: false, nota: EV.notaRubrica(r, R) });
    pintar();
  },
  np({ p, al }) { const c = EV.calif(p, al); EV.ponerNota(p, al, c?.np ? null : { np: true, rub: null, nota: null }); pintar(); },
  async importarExcel({ clase }) {
    const files = await elegirArchivo('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', true); if (!files?.length) return;
    try {
      IMP = { volver: clase || null, evs: [1, 2], archivos: await prepararImportacion(files, clase) };
      location.hash = 'importar';
    } catch (e) { toast('No se pudo leer el Excel: ' + e.message, 5000); }
  },
  impConfirmar() {
    if (!IMP) return;
    const clave = x => EV.sinTildes(x);
    let nNuevos = 0, nNotas = 0, nPruebas = 0, nArch = 0, ultima = '';
    for (const f of IMP.archivos) {
      const cl = M.get('clases', f.clase); if (!cl) continue;
      const hojas = f.hojas.filter(x => x.A); if (!hojas.length) continue;
      nArch++; ultima = cl.id;
      for (const g of cl.grupos) for (const a of alumnosDe(g).filter(a => a.ficticio)) M.borrar('alumnos', a.id);
      const grupo = f.grupo || cl.grupos[0];
      const ya = {}; for (const a of alumnosClase(cl)) ya[clave(`${a.apellidos}, ${a.nombre}`)] = a.id;
      for (const hj of hojas) {
        const A = hj.A;
        const ids = A.alumnos.map(x => {
          const g = (f.porColor && x.color && f.porColor[x.color]) || grupo;
          const k = clave(x.nombre);
          if (ya[k]) { const a = M.get('alumnos', ya[k]); if (f.porColor && x.color && a.grupo !== g) M.put('alumnos', { ...a, grupo: g }, { silencioso: true }); return ya[k]; }
          const [ap, no] = x.nombre.includes(',') ? x.nombre.split(',').map(s => s.trim()) : ['', x.nombre];
          const a = M.put('alumnos', { grupo: g, apellidos: titulo(ap), nombre: titulo(no) }, { silencioso: true });
          ya[k] = a.id; nNuevos++; return a.id;
        });
        const hojaN = clave(hj.nombre).replace(/[^a-z0-9]/g, '');
        for (const c of A.columnas) {
          if (!c.tipo || !IMP.evs.includes(c.ev)) continue;
          // Si ya hay una prueba creada en la app con el mismo nombre (p. ej. «EX. T3» de la programación), se usa esa columna.
          const kNom = EV.sinTildes(c.cab || c.letra).replace(/[^a-z0-9]/g, '');
          const previa = M.all('pruebas', p => p.clase === cl.id && Number(p.ev) === c.ev && p.origen !== 'excel' && EV.sinTildes(p.nombre).replace(/[^a-z0-9]/g, '') === kNom)[0];
          const pid = previa?.id || `${cl.id}|xl|${hojaN}|${c.letra}`;
          const max = c.max || 10;
          M.put('pruebas', { ...(M.get('pruebas', pid) || { criterios: [], fecha: '' }), id: pid, clase: cl.id, ev: c.ev, tipo: c.tipo, nombre: c.cab || c.letra, origen: 'excel', orden: c.col, max, suma: c.suma ? `${cl.id}|${hojaN}|${c.suma}` : null }, { silencioso: true });
          nPruebas++;
          A.alumnos.forEach((x, j) => {
            const v = EV.aNumero(hj.filas[x.fila][c.col]); if (v == null) return;
            const n = v * (c.escala || 1);
            if (n >= 0 && n <= max) { EV.ponerNota(pid, ids[j], { nota: EV.r2(n), np: false, rub: null }); nNotas++; }
          });
        }
      }
    }
    M.tocar();
    const volver = IMP.volver || ultima; evSel = IMP.evs[0] || 1; setTabClase('notas'); IMP = null;
    toast(`Importado: ${nArch} archivos · ${nNuevos} alumnos nuevos · ${nPruebas} pruebas · ${nNotas} notas.`, 6000);
    location.hash = volver ? 'clase/' + encodeURIComponent(volver) : 'clases';
  },

};
