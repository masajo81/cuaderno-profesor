// Exportar e importar por partes (sin alumnado): rúbricas, plantillas, programaciones y ponderaciones.
// Sirve para el curso siguiente aunque cambien las materias, y para compartir con el departamento.
import * as M from './model.js';
import * as EV from './evaluacion.js';

let X;
export function instalar(ctx) { X = ctx; return { ACCIONES, tarjeta }; }

const FORMATO = 'cuaderno-paquete';
const matsCurso = () => M.all('materias', m => m.curso === X.cursoId() && m.codigo !== 'TUT').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const nomMat = m => `${m.nombre}${m.nivel ? ' · ' + (/^\d+$/.test(m.nivel) ? m.nivel + '.º' : m.nivel) + (m.etapa ? ' ' + m.etapa : '') : ''}`;

function tarjeta() {
  return `<div class="card"><h2>📦 Exportar e importar por partes</h2>
    <p class="small">Guarda en un archivo solo lo que elijas: <b>rúbricas</b>, <b>plantillas</b>, <b>programaciones</b> y <b>ponderaciones</b>. No lleva datos del alumnado. Sirve para el curso que viene (aunque cambien tus materias) y para compartirlo con el departamento.</p>
    <div class="fila" style="flex-wrap:wrap"><button class="btn mini no" data-act="paqExportar">⬇ Exportar…</button><button class="btn mini sec no" data-act="paqImportar">⬆ Importar…</button></div></div>`;
}

const chk = (name, txt, on = true, extra = '') => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> ${txt}${extra}</label>`;
const bloque = (tit, items) => items.length ? `<h3>${tit} <button type="button" class="btn mini sec no" data-todos="1">Todos</button> <button type="button" class="btn mini sec no" data-todos="0">Ninguno</button></h3><div class="paq-bloque">${items.join('')}</div>` : '';
function activarTodos(form) { form.addEventListener('click', e => { const b = e.target.closest('[data-todos]'); if (!b) return; b.parentElement.nextElementSibling.querySelectorAll('input[type=checkbox]').forEach(c => { c.checked = b.dataset.todos === '1'; }); }); }

async function exportar() {
  const rub = EV.rubricas().filter(R => !R.fija), pla = M.all('plantillas');
  const cur = M.all('curriculo', x => x.curso === X.cursoId());
  const pond = matsCurso().map(m => ({ m, ps: M.all('ponderacion', p => M.get('clases', p.clase)?.materia === m.id) })).filter(x => x.ps.length);
  if (!rub.length && !pla.length && !cur.length && !pond.length) return X.toast('No hay nada propio que exportar todavía.');
  const r = await X.modal(`<h2>⬇ Exportar por partes</h2><p class="muted small">Marca lo que quieres guardar.</p>
    ${bloque('📐 Rúbricas', rub.map(R => chk('r_' + R.id, X.h(R.nombre))))}
    ${bloque('🧩 Plantillas', pla.map(p => chk('p_' + p.id, `${X.h(p.nombre)} <span class="muted small">(${p.tipo === 'orden' ? 'orden del día' : 'mensaje'})</span>`)))}
    ${bloque('📚 Programaciones', cur.map(c => { const m = M.get('materias', c.materia); return chk('c_' + c.id, X.h(m ? nomMat(m) : c.materia), true, ` <span class="muted small">${c.unidades.length} unidades · ${c.criterios.length} criterios</span>`); }))}
    ${bloque('⚖️ Ponderación de instrumentos', pond.map(({ m }) => chk('w_' + m.id, X.h(nomMat(m)))))}
    ${X.botonesModal('Descargar')}`, { onOpen: activarTodos });
  if (!r) return;
  const paq = { formato: FORMATO, version: 1, creado: new Date().toISOString(), cursoOrigen: X.cursoId(),
    rubricas: rub.filter(R => r['r_' + R.id]).map(({ mod, ...R }) => R),
    plantillas: pla.filter(p => r['p_' + p.id]).map(({ mod, ...p }) => p),
    programaciones: cur.filter(c => r['c_' + c.id]).map(c => { const m = M.get('materias', c.materia) || {}; return { codigo: m.codigo, nombre: m.nombre, nivel: m.nivel || '', etapa: m.etapa || '', criterios: c.criterios, unidades: c.unidades, instrumentos: c.instrumentos, saberes: c.saberes, reparto: c.reparto, notas: c.notas, fuente: c.fuente }; }),
    ponderaciones: pond.filter(({ m }) => r['w_' + m.id]).map(({ m, ps }) => { const ev = {}; for (const p of ps) ev[p.ev] ??= p.pesos; return { codigo: m.codigo, nombre: m.nombre, nivel: m.nivel || '', ev }; }) };
  const n = paq.rubricas.length + paq.plantillas.length + paq.programaciones.length + paq.ponderaciones.length;
  if (!n) return X.toast('No has marcado nada.');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(paq, null, 1)], { type: 'application/json' }));
  a.download = `cuaderno_paquete_${M.iso(new Date())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  X.toast(`📦 Exportado: ${n} elementos.`, 4000);
}

async function importar() {
  const f = await X.elegirArchivo('.json,application/json'); if (!f) return;
  let paq; try { paq = JSON.parse(await f.text()); } catch (e) { return X.toast('Archivo no válido.'); }
  if (paq?.formato !== FORMATO) return X.toast('No es un archivo exportado por partes del Cuaderno.', 4000);
  const mats = matsCurso();
  const destino = (name, x) => { const pre = mats.find(m => m.codigo === x.codigo && (m.nivel || '') === (x.nivel || '')) || mats.find(m => m.codigo === x.codigo);
    return `<select name="${name}"><option value="">— No importar —</option>${mats.map(m => `<option value="${m.id}" ${pre?.id === m.id ? 'selected' : ''}>${X.h(nomMat(m))}</option>`).join('')}</select>`; };
  const ya = id => M.get('rubricas', id) || M.get('plantillas', id);
  const r = await X.modal(`<h2>⬆ Importar por partes</h2><p class="muted small">Archivo del curso ${X.h(paq.cursoOrigen || '')} · ${X.h((paq.creado || '').slice(0, 10))}. Marca lo que quieres traer.</p>
    ${bloque('📐 Rúbricas', (paq.rubricas || []).map((R, i) => chk('r' + i, X.h(R.nombre), true, ya(R.id) ? ' <span class="muted small">(ya la tienes: se actualiza)</span>' : '')))}
    ${bloque('🧩 Plantillas', (paq.plantillas || []).map((p, i) => chk('p' + i, X.h(p.nombre), true, ya(p.id) ? ' <span class="muted small">(se actualiza)</span>' : '')))}
    ${(paq.programaciones || []).length ? `<h3>📚 Programaciones</h3><p class="muted small">Elige a qué materia de ${X.h(X.cursoId())} va cada una. Si esa materia ya tiene programación, se sustituye (el avance de tus clases no se toca).</p>
      <table class="tabla paq-dest"><tbody>${paq.programaciones.map((x, i) => `<tr><td class="izq">${X.h(x.nombre)}${x.nivel ? ' · ' + X.h(x.nivel) : ''} <span class="muted small">${x.unidades?.length || 0} UD</span></td><td>→ ${destino('c' + i, x)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${(paq.ponderaciones || []).length ? `<h3>⚖️ Ponderación de instrumentos</h3><p class="muted small">Se aplica a todas las clases de la materia elegida.</p>
      <table class="tabla paq-dest"><tbody>${paq.ponderaciones.map((x, i) => `<tr><td class="izq">${X.h(x.nombre)}${x.nivel ? ' · ' + X.h(x.nivel) : ''}</td><td>→ ${destino('w' + i, x)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${mats.length ? '' : '<p class="aviso small">Este curso aún no tiene materias: las programaciones y ponderaciones no se pueden colocar. Importa antes el horario o crea las clases.</p>'}
    ${X.botonesModal('Importar')}`, { onOpen: activarTodos });
  if (!r) return;
  const c = X.cursoId(); let n = 0;
  (paq.rubricas || []).forEach((R, i) => { if (r['r' + i]) { M.put('rubricas', R, { silencioso: true }); n++; } });
  (paq.plantillas || []).forEach((p, i) => { if (r['p' + i]) { M.put('plantillas', p, { silencioso: true }); n++; } });
  (paq.programaciones || []).forEach((x, i) => { const mid = r['c' + i]; if (!mid) return;
    M.put('curriculo', { id: mid, curso: c, materia: mid, criterios: x.criterios || [], unidades: x.unidades || [], instrumentos: x.instrumentos || [], saberes: x.saberes || [], reparto: x.reparto || null, notas: x.notas || '', fuente: x.fuente || '', importadoDe: paq.cursoOrigen || '' }, { silencioso: true }); n++; });
  (paq.ponderaciones || []).forEach((x, i) => { const mid = r['w' + i]; if (!mid) return;
    for (const cl of M.all('clases', k => k.curso === c && k.materia === mid)) for (const [ev, pesos] of Object.entries(x.ev || {})) EV.guardarPonderacion(cl.id, Number(ev), pesos);
    n++; });
  M.tocar(); X.toast(n ? `📦 Importados ${n} elementos.` : 'No se ha importado nada.', 4000); X.pintar();
}

const ACCIONES = { paqExportar: exportar, paqImportar: importar };
