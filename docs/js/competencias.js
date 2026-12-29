// ======================================================================
// Desglose de la nota por criterios de evaluación, competencias específicas,
// descriptores operativos y competencias clave (LOMLOE · D 39/2022 y D 40/2022 de CyL).
// Mapa criterial: el de cada programación didáctica (criterio → instrumentos / unidades),
// y el competencial: criterio → CE → descriptores del perfil de salida → competencia clave.
// ======================================================================
import * as M from './model.js';
import * as EV from './evaluacion.js';
import * as CU from './curriculo.js';

let X;
let evSel = 0;   // 0 = curso completo; 1-3 = evaluación

// Competencias clave (Anexo I, RD 217/2022 y RD 243/2022; perfil de salida en D 39/2022 y D 40/2022).
export const CLAVE = {
  CCL: 'Comunicación lingüística', CP: 'Plurilingüe', STEM: 'Matemática y en ciencia, tecnología e ingeniería', CD: 'Digital',
  CPSAA: 'Personal, social y de aprender a aprender', CC: 'Ciudadana', CE: 'Emprendedora', CCEC: 'Conciencia y expresión culturales'
};
const claveDe = d => (String(d).match(/^(CCEC|CPSAA|STEM|CCL|CP|CD|CC|CE)/) || [])[1];

// Mapa criterial de las programaciones 2026-27 (IES Zorrilla).
//  uds: unidades en que se trabaja cada criterio (si no aparece: en todas).
//  instr: criterios que evalúa cada tipo de instrumento (si la programación los distingue).
export const MAPA = {
  GEH: { uds: { '3.4': [5], '4.1': [0, 1], '4.2': [4], '8.1': [6, 7, 8, 9], '9.1': [2, 3] } },
  HMC: { uds: { '1.1': [1, 2, 5, 7, 8, 11, 14, 17], '1.2': [2, 3, 4, 8], '2.1': [2, 4, 5, 7, 8, 10, 11, 12, 13, 14, 17], '3.2': [2, 3, 4, 5, 14],
    '6.1': [1, 3, 4, 7, 11, 14, 16], '6.2': [1, 3, 4, 5, 8, 9, 10, 13, 14, 15, 16, 17] } },
  HART: { instr: { examen: ['2.1', '3.1', '4.2', '5.2', '6.2', '7.1'], oral: ['2.1', '3.1', '4.2', '5.2', '6.2', '7.1'],
    practica: ['1.1', '2.1', '4.1', '5.1', '6.1', '8.1', '8.2'], proyecto: ['5.2', '6.1'], registro: ['1.1'] } }
};

const codDe = cl => M.get('materias', cl.materia)?.codigo || String(cl.materia).split(':').pop();
const curDe = cl => CU.curriculoDe(cl.materia);

// Unidades que cubre una prueba: por su nombre («T4-5», «UD 3», «Tema 2») o, si no lo dice, las de su trimestre.
function udsDePrueba(p, cur) {
  const r = String(p.nombre || '').match(/(?:\bT|\bUD\s*|\bTema\s*)(\d+)(?:\s*[-–y]\s*(\d+))?/i);
  if (r) { const a = Number(r[1]), b = Number(r[2] ?? r[1]); return Array.from({ length: Math.max(0, b - a) + 1 }, (_, i) => a + i); }
  return (cur?.unidades || []).filter(u => Number(u.trimestre || 1) === Number(p.ev)).map(u => u.n);
}

// Criterios que evalúa una prueba: los marcados a mano o, si no hay, los del mapa de la programación.
export function criteriosDe(p) {
  if (p.criterios?.length) return p.criterios;
  const cl = M.get('clases', p.clase); if (!cl) return [];
  const cur = curDe(cl), cod = codDe(cl), mapa = MAPA[cod]; if (!cur) return [];
  const ids = cur.criterios.map(c => c.id);
  if (mapa?.instr) return mapa.instr[p.tipo] || ids;
  if (mapa?.uds) { const us = new Set(udsDePrueba(p, cur)); return ids.filter(id => !mapa.uds[id] || mapa.uds[id].some(u => us.has(u))); }
  return ids;
}

// Lo que evalúa una prueba: criterios, competencias específicas, descriptores y competencias clave.
export function evaluaPrueba(p) {
  const cl = M.get('clases', p.clase), cur = cl && curDe(cl), ids = criteriosDe(p);
  const crit = (cur?.criterios || []).filter(c => ids.includes(c.id));
  const desc = [...new Set(crit.flatMap(c => c.descriptores || []))];
  return { crit, ces: [...new Set(crit.map(c => c.ce))], desc, clave: Object.keys(CLAVE).filter(k => desc.some(d => claveDe(d) === k)), auto: !p.criterios?.length };
}
export const textoEvalua = p => { const e = evaluaPrueba(p); return e.crit.length ? `Criterios ${e.crit.map(c => c.id).join(', ')}${e.auto ? ' (mapa)' : ''} · CE ${e.ces.join(', ')} · ${e.clave.join(', ')}` : ''; };
const media = (pares) => { let s = 0, w = 0; for (const [v, p] of pares) if (v != null) { s += v * p; w += p; } return w ? s / w : null; };

// Desglose completo de un alumno en una clase.
export function desglose(cl, alumnoId, ev = null) {
  const cur = curDe(cl); if (!cur?.criterios?.length) return null;
  const { det } = EV.notaCriterios(cl.id, alumnoId, cur.criterios, ev || null);
  const crit = cur.criterios.map(c => ({ ...c, nota: det[c.id] ?? null, peso: Number(c.peso) || 0 }));
  const conNota = crit.filter(c => c.nota != null);
  const ce = {}; for (const c of crit) (ce[c.ce] ||= []).push(c);
  const ces = Object.entries(ce).map(([n, cs]) => ({ n, criterios: cs, peso: cs.reduce((s, c) => s + c.peso, 0), nota: media(cs.map(c => [c.nota, c.peso])) }));
  const desc = {}; for (const c of crit) for (const d of c.descriptores || []) (desc[d] ||= []).push(c);
  const descs = Object.entries(desc).map(([d, cs]) => ({ d, nota: media(cs.map(c => [c.nota, c.peso])), criterios: cs }));
  const clave = Object.keys(CLAVE).map(k => { const cs = crit.filter(c => (c.descriptores || []).some(d => claveDe(d) === k));
    return { k, nota: media(cs.map(c => [c.nota, c.peso])), criterios: cs, descs: descs.filter(x => claveDe(x.d) === k) }; }).filter(x => x.criterios.length);
  const mCE = media(ces.map(c => [c.nota, c.peso])), cc = clave.filter(c => c.nota != null), mClave = cc.length ? cc.reduce((s, c) => s + c.nota, 0) / cc.length : null;
  return { crit, ces, descs, clave, mCE, mClave, nota: media(conNota.map(c => [c.nota, c.peso])), cubierto: conNota.reduce((s, c) => s + c.peso, 0), total: crit.reduce((s, c) => s + c.peso, 0) };
}

export function instalar(ctx) {
  X = ctx;
  EV.usarCriterios(criteriosDe);
  return { TAB: { competencias: '🧩 Criterios y competencias' }, RENDER: { competencias: vCompetencias }, ACCIONES: { compEv({ e }) { evSel = Number(e); X.pintar(); } }, FICHA: fichaAlumno };
}

// ---------------- pestaña de la clase ----------------
const nivel = n => n == null ? '' : EV.CALIF(n);
const UMBRAL = 1;   // diferencia (en puntos) que se resalta frente a la nota final
// Nota final de referencia: la de la evaluación elegida o la final del curso (media de las evaluaciones).
const finalDe = (cl, alumnoId, ev) => ev ? EV.notaEval(cl.id, ev, alumnoId).nota : EV.notaFinal(cl.id, alumnoId);
const signo = d => d == null ? '' : (d > 0 ? '+' : d < 0 ? '−' : '±') + X.fmt(Math.abs(d));
// Celda con la nota y, si se aparta de la final al menos UMBRAL, una flecha de variación.
function celda(n, fin = null, extra = '') {
  const d = n != null && fin != null ? n - fin : null;
  const fl = d != null && Math.abs(d) >= UMBRAL ? `<sup class="var ${d > 0 ? 'sube' : 'baja'}">${d > 0 ? '▲' : '▼'}</sup>` : '';
  return `<td class="${X.clsNota(n)}" ${d != null ? `title="${signo(d)} respecto a la nota final (${X.fmt(fin)})"` : ''} ${extra}>${X.fmt(n)}${fl}</td>`;
}
function celdaDif(d) {
  if (d == null) return '<td></td>';
  return `<td class="dif ${Math.abs(d) >= UMBRAL ? (d > 0 ? 'sube' : 'baja') : ''}">${signo(Math.round(d * 100) / 100)}</td>`;
}

function vCompetencias(cl) {
  const cur = curDe(cl);
  if (!cur?.criterios?.length) return '<div class="card"><div class="vacio">Carga la programación de esta materia (Ajustes › Programaciones) para ver el desglose.</div></div>';
  const al = X.alumnosVista(cl), varios = X.verColores(cl), ev = evSel || null;
  const D = al.map(a => { const d = desglose(cl, a.id, ev), fin = finalDe(cl, a.id, ev); return { a, d, fin, dif: d.nota != null && fin != null ? d.nota - fin : null }; });
  const evs = `<div class="tabs mini no-imprimir">${[[0, 'Curso'], [1, '1.ª ev.'], [2, '2.ª ev.'], [3, '3.ª ev.']].map(([e, t]) => `<button class="${evSel === e ? 'on' : ''}" data-act="compEv" data-e="${e}">${t}</button>`).join('')}</div>`;
  const prom = f => { const v = D.map(f).filter(n => n != null); return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null; };
  const nomb = (a, link) => `<td class="izq${link ? ' enlace' : ''}" ${link ? `data-href="alumno/${encodeURIComponent(a.id)}"` : ''}>${X.gTag(a, varios)}${X.h(X.nombreAl(a))}</td>`;
  const colFin = x => `<td class="${X.clsNota(x.fin)} col-fin"><b>${X.fmt(x.fin)}</b></td>`;
  const thFin = `<th class="col-fin" title="${ev ? `Nota de la ${ev}.ª evaluación (por instrumentos)` : 'Nota final del curso (media de las evaluaciones)'}">Final</th>`;
  const pieFin = `<td class="col-fin">${X.fmt(prom(x => x.fin))}</td>`;
  const colMedia = n => `<td class="col-fin ${X.clsNota(n)}"><b>${X.fmt(n)}</b></td>`;
  const resta = (a, b) => a != null && b != null ? a - b : null;
  const crit = cur.criterios;
  const tCrit = `<table class="tabla notas comp"><thead><tr><th class="izq">Alumno/a</th>${crit.map(c => `<th title="${X.h(c.texto)} · CE ${c.ce} · ${X.fmt(c.peso)} %">${X.h(c.id)}<br><small class="muted">${X.fmt(c.peso)}%</small></th>`).join('')}<th title="Nota ponderada por los pesos de los criterios">Por criterios</th>${thFin}<th title="Nota por criterios − nota final">Dif.</th></tr></thead><tbody>
    ${D.map(x => `<tr>${nomb(x.a, true)}${x.d.crit.map(c => celda(c.nota, x.fin)).join('')}<td class="${X.clsNota(x.d.nota)}"><b>${X.fmt(x.d.nota)}</b></td>${colFin(x)}${celdaDif(x.dif)}</tr>`).join('')}</tbody>
    <tfoot><tr class="pie"><td class="izq"><b>Media</b></td>${crit.map((c, i) => celda(prom(x => x.d.crit[i].nota), prom(x => x.fin))).join('')}<td>${X.fmt(prom(x => x.d.nota))}</td>${pieFin}${celdaDif(prom(x => x.dif))}</tr></tfoot></table>`;
  const ces = D[0]?.d.ces || [];
  const tCE = `<table class="tabla notas comp"><thead><tr><th class="izq">Alumno/a</th>${ces.map(c => `<th title="Criterios ${c.criterios.map(x => x.id).join(', ')} · ${X.fmt(c.peso)} % de la nota">CE ${X.h(c.n)}<br><small class="muted">${X.fmt(c.peso)}%</small></th>`).join('')}<th class="col-fin" title="Media de las competencias específicas, ponderada con su peso">Media CE</th>${thFin}<th title="Media CE − nota final">Dif.</th></tr></thead><tbody>
    ${D.map(x => `<tr>${nomb(x.a)}${x.d.ces.map(c => celda(c.nota, x.fin)).join('')}${colMedia(x.d.mCE)}${colFin(x)}${celdaDif(resta(x.d.mCE, x.fin))}</tr>`).join('')}</tbody>
    <tfoot><tr class="pie"><td class="izq"><b>Media</b></td>${ces.map((c, i) => celda(prom(x => x.d.ces[i].nota), prom(x => x.fin))).join('')}${colMedia(prom(x => x.d.mCE))}${pieFin}${celdaDif(prom(x => resta(x.d.mCE, x.fin)))}</tr></tfoot></table>`;
  const cl0 = D[0]?.d.clave || [];
  const tClave = `<table class="tabla notas comp"><thead><tr><th class="izq">Alumno/a</th>${cl0.map(c => `<th title="${X.h(CLAVE[c.k])} · descriptores ${c.descs.map(x => x.d).join(', ')}">${c.k}</th>`).join('')}<th class="col-fin" title="Media de las competencias clave">Media CC</th>${thFin}<th title="Media CC − nota final">Dif.</th></tr></thead><tbody>
    ${D.map(x => `<tr>${nomb(x.a)}${x.d.clave.map(c => celda(c.nota, x.fin)).join('')}${colMedia(x.d.mClave)}${colFin(x)}${celdaDif(resta(x.d.mClave, x.fin))}</tr>`).join('')}</tbody>
    <tfoot><tr class="pie"><td class="izq"><b>Media</b></td>${cl0.map((c, i) => celda(prom(x => x.d.clave[i].nota), prom(x => x.fin))).join('')}${colMedia(prom(x => x.d.mClave))}${pieFin}${celdaDif(prom(x => resta(x.d.mClave, x.fin)))}</tr></tfoot></table>`;
  const barras = cl0.map((c, i) => { const n = prom(x => x.d.clave[i].nota); const p = n == null ? 0 : n * 10;
    return `<div class="barra-mat"><span class="et" title="${X.h(CLAVE[c.k])}">${c.k}</span><span class="bar"><span style="width:${p}%;background:${n == null ? '#ccc' : !EV.aprueba(n) ? 'var(--ko)' : n < 7 ? 'var(--warn)' : 'var(--ok)'}"></span></span><span class="small">${X.h(CLAVE[c.k])} · <b>${X.fmt(n)}</b></span></div>`; }).join('');
  // Resumen de variaciones: alumnos cuya nota por criterios se aparta de la final
  const sube = D.filter(x => x.dif != null && x.dif >= UMBRAL), baja = D.filter(x => x.dif != null && x.dif <= -UMBRAL), cruza = D.filter(x => x.d.nota != null && x.fin != null && (EV.aprueba(x.d.nota)) !== (EV.aprueba(x.fin)));
  const lista = xs => xs.map(x => `${X.h(X.nombreAl(x.a))} (${signo(Math.round(x.dif * 100) / 100)})`).join(', ');
  const resumen = `<div class="card"><h2>↕️ Variaciones respecto a la nota final</h2>
    <p class="small">Nota por criterios frente a la nota ${ev ? `de la ${ev}.ª evaluación` : 'final del curso'} (por instrumentos). Media del grupo: <b>${signo(prom(x => x.dif) == null ? null : Math.round(prom(x => x.dif) * 100) / 100) || '—'}</b>. Se resaltan diferencias de ${UMBRAL} punto o más (<span class="var sube">▲</span> por encima, <span class="var baja">▼</span> por debajo).</p>
    ${sube.length ? `<p class="small"><span class="var sube">▲</span> <b>Mejor por criterios (${sube.length}):</b> ${lista(sube)}</p>` : ''}
    ${baja.length ? `<p class="small"><span class="var baja">▼</span> <b>Peor por criterios (${baja.length}):</b> ${lista(baja)}</p>` : ''}
    ${cruza.length ? `<p class="small">⚠️ <b>Cambian de aprobado a suspenso o al revés (${cruza.length}):</b> ${cruza.map(x => `${X.h(X.nombreAl(x.a))} (${X.fmt(x.fin)} → ${X.fmt(x.d.nota)})`).join(', ')}</p>` : ''}
    ${!sube.length && !baja.length && !cruza.length ? '<p class="muted small">Sin variaciones importantes.</p>' : ''}</div>`;
  const pr = EV.pruebasDe(cl.id, ev), auto = pr.filter(p => !p.criterios?.length).length;
  // Qué evalúa cada prueba (criterios ●, competencias específicas y clave)
  const tPr = pr.length ? `<table class="tabla comp eval-pr"><thead><tr><th class="izq">Prueba</th><th>Ev.</th>${crit.map(c => `<th title="${X.h(c.texto)} · CE ${c.ce}">${X.h(c.id)}</th>`).join('')}<th class="izq">Comp. específicas</th><th class="izq">Comp. clave</th></tr></thead><tbody>
    ${pr.map(p => { const e = evaluaPrueba(p), s = new Set(e.crit.map(c => c.id));
      return `<tr><td class="izq enlace" data-href="calificar/${encodeURIComponent(p.id)}"><span class="tp tp-${p.tipo}"></span>${X.h(p.nombre)} <small class="muted">${X.h(EV.TIPOS[p.tipo] || '')}${e.auto ? ' · mapa' : ''}</small></td><td>${p.ev}.ª</td>${crit.map(c => `<td class="pto-c">${s.has(c.id) ? '●' : ''}</td>`).join('')}<td class="izq small">${e.ces.map(n => `<span class="chip">CE ${n}</span>`).join(' ')}</td><td class="izq small">${e.clave.map(k => `<span class="chip" title="${X.h(CLAVE[k])}">${k}</span>`).join(' ')}</td></tr>`; }).join('')}</tbody>
    <tfoot><tr class="pie"><td class="izq"><b>Pruebas por criterio</b></td><td></td>${crit.map(c => { const k = pr.filter(p => criteriosDe(p).includes(c.id)).length; return `<td class="${k ? '' : 'n-f'}">${k}</td>`; }).join('')}<td></td><td></td></tr></tfoot></table>` : '<div class="vacio">Sin pruebas en este periodo.</div>';
  return `<div class="card">${evs}<p class="small">Cada prueba cuenta en los criterios que evalúa (los marcados en la prueba o, si no hay, los del <b>mapa criterial de la programación</b>${auto ? `: ${auto} de ${pr.length} pruebas usan el mapa` : ''}). La nota de cada criterio es la media de sus pruebas; la de cada competencia específica y cada competencia clave, la media de sus criterios ponderada con su peso.</p></div>
  ${resumen}
  <div class="card" style="overflow-x:auto"><h2>🗂️ Qué evalúa cada prueba</h2>${tPr}<p class="muted small">● = criterio que evalúa la prueba. «mapa» = sin criterios marcados: se aplica el mapa de la programación (márcalos en la prueba con ✏️). En rojo, criterios sin ninguna prueba en este periodo.</p></div>
  <div class="card" style="overflow-x:auto"><h2>📏 Por criterio de evaluación</h2>${tCrit}</div>
  <div class="card" style="overflow-x:auto"><h2>🎯 Por competencia específica</h2>${tCE}</div>
  <div class="card" style="overflow-x:auto"><h2>🧩 Por competencia clave</h2>${tClave}<h3 class="sti-dia">Media del grupo</h3>${barras}
    <p class="muted small">Competencias clave del perfil de salida (D 39/2022 y D 40/2022 de Castilla y León): cada criterio aporta a las competencias de sus descriptores operativos. Pasa el ratón por un código para ver su nombre.</p></div>`;
}

// ---------------- ficha del alumno ----------------
function fichaAlumno(a) {
  const cls = X.clasesDeAlumno(a).filter(cl => curDe(cl)?.criterios?.length && EV.pruebasDe(cl.id).length);
  if (!cls.length) return '';
  const bloques = cls.map(cl => {
    const d = desglose(cl, a.id); if (!d || d.nota == null) return '';
    const fin = finalDe(cl, a.id, null), dif = fin != null ? d.nota - fin : null;
    return `<details><summary><span class="punto" style="background:${X.colorClase(cl)}"></span><b>${X.h(M.get('materias', cl.materia)?.nombre)}</b> · por criterios <b class="${X.clsNota(d.nota)}">${X.fmt(d.nota)}</b> · final <b class="${X.clsNota(fin)}">${X.fmt(fin) || '—'}</b>${dif != null ? ` <span class="dif ${Math.abs(dif) >= UMBRAL ? (dif > 0 ? 'sube' : 'baja') : ''}">(${signo(Math.round(dif * 100) / 100)})</span>` : ''}</summary>
      <table class="tabla"><thead><tr><th>CE</th><th>Criterio</th><th class="izq">Descripción</th><th>Peso</th><th>Nota</th><th title="Nota del criterio − nota final">Dif.</th></tr></thead><tbody>
      ${d.crit.map(c => `<tr><td>${c.ce}</td><td><b>${X.h(c.id)}</b></td><td class="izq small">${X.h(c.texto.slice(0, 120))}${c.texto.length > 120 ? '…' : ''}</td><td>${X.fmt(c.peso)} %</td>${celda(c.nota, fin)}${celdaDif(c.nota != null && fin != null ? c.nota - fin : null)}</tr>`).join('')}</tbody></table>
      <p class="small">${d.ces.map(c => `<span class="chip ${X.clsNota(c.nota)}">CE ${c.n}: ${X.fmt(c.nota) || '—'}</span>`).join(' ')}</p></details>`;
  }).join('');
  // competencias clave del alumno en todas sus materias
  const tot = {}; for (const cl of cls) { const d = desglose(cl, a.id); for (const c of d?.clave || []) if (c.nota != null) (tot[c.k] ||= []).push(c.nota); }
  const clave = Object.keys(CLAVE).filter(k => tot[k]).map(k => { const n = tot[k].reduce((s, x) => s + x, 0) / tot[k].length;
    return `<div class="barra-mat"><span class="et">${k}</span><span class="bar"><span style="width:${n * 10}%;background:${!EV.aprueba(n) ? 'var(--ko)' : n < 7 ? 'var(--warn)' : 'var(--ok)'}"></span></span><span class="small">${CLAVE[k]} · <b>${X.fmt(n)}</b> ${nivel(n)}</span></div>`; }).join('');
  return `<div class="card" style="overflow-x:auto"><h2>🧩 Criterios y competencias</h2>${bloques}
    ${clave ? `<h3 class="sti-dia">Competencias clave (mis materias)</h3>${clave}` : ''}
    <p class="muted small">Calculado con el mapa criterial y competencial de cada programación. «Dif.» = nota por criterio − nota final.</p></div>`;
}
