// Incidencias de convivencia desde la lista de cualquier clase (no solo la tutoría) y su resumen en la ficha del alumno.
// Se guardan en «tut_convivencia», igual que las de tutoría: así salen en la ficha de tutoría y en el parte para Stilus.
import * as M from './model.js';
import { CONV, MEDIDAS } from './tutoria.js';

let X;
const UMBRAL = 3;   // aviso al llegar a 3 incidencias (no positivas)
export function instalar(ctx) {
  X = ctx;
  fichaConvivencia.confidencial = true;
  return { ACCIONES, FICHA: fichaConvivencia, deHoy };
}
const hoy = () => M.iso(new Date());
const deAlumno = id => M.all('tut_convivencia', c => c.alumno === id).sort((a, b) => b.fecha.localeCompare(a.fecha));
const negativas = id => deAlumno(id).filter(c => c.tipo !== 'positivo').length;
// Incidencias de un alumno en esa clase y esa hora (para marcar el botón de la lista)
export const deHoy = (al, clase, fecha, franja) => M.all('tut_convivencia', c => c.alumno === al && c.clase === clase && c.fecha === fecha && String(c.hora ?? '') === String(franja ?? ''));

async function formInc(c) {
  const a = M.get('alumnos', c.alumno), cl = M.get('clases', c.clase);
  const r = await X.modal(`<h2>⚠️ Incidencia · ${X.h(X.nombreAl(a))}</h2>
    <p class="small muted">${X.fechaCorta(c.fecha)} · ${X.h(c.franja || cl?.corto || cl?.nombre || '')}</p>
    <label class="campo">Tipo</label><select name="tipo">${Object.entries(CONV).map(([k, t]) => `<option value="${k}" ${(c.tipo || 'amon-oral') === k ? 'selected' : ''}>${t.ico} ${t.t}</option>`).join('')}</select>
    <label class="campo">Qué pasó ${X.dictarBtn('descripcion')}</label><textarea name="descripcion" rows="3" placeholder="Usa el móvil en clase tras avisarle dos veces…">${X.h(c.descripcion || '')}</textarea>
    <label class="campo">Medida</label><input name="medida" list="dl-med-inc" value="${X.h(c.medida || '')}"><datalist id="dl-med-inc">${MEDIDAS.map(m => `<option value="${X.h(m)}">`).join('')}</datalist>
    <div class="fila" style="flex-wrap:wrap">
      <label class="check"><input type="checkbox" name="familia" ${c.familia ? 'checked' : ''}> Familia informada</label>
      <label class="check"><input type="checkbox" name="jefatura" ${c.jefatura ? 'checked' : ''}> Comunicada a Jefatura</label>
      <label class="check"><input type="checkbox" name="stilus" ${c.stilus ? 'checked' : ''}> Anotada en Stilus</label></div>
    <p class="muted small">Sale en su ficha, en la tutoría de su grupo y en el parte semanal para Stilus.</p>
    ${X.botonesModal('Guardar', c.id ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`);
  if (!r) return;
  if (r._accion === 'borrar') { if (confirm('¿Borrar esta incidencia?')) M.borrar('tut_convivencia', c.id); return X.pintar(); }
  const { _accion, ...d } = r;
  M.put('tut_convivencia', { ...c, ...d, familia: !!r.familia, jefatura: !!r.jefatura, stilus: !!r.stilus });
  const n = negativas(c.alumno);
  X.toast(r.tipo !== 'positivo' && n >= UMBRAL ? `⚠️ ${X.nombreAl(a)} lleva ${n} incidencias. Conviene avisar a su tutor/a.` : 'Incidencia guardada.', n >= UMBRAL ? 6000 : 2500);
  X.pintar();
}

function fichaConvivencia(a) {
  const xs = deAlumno(a.id); if (!xs.length) return '';
  const n = xs.filter(c => c.tipo !== 'positivo').length;
  return `<div class="card"><div class="fila"><h2>⚖️ Convivencia</h2>${n >= UMBRAL ? `<span class="chip alerta">${n} incidencias</span>` : ''}</div>
    <ul class="lista">${xs.slice(0, 12).map(c => { const t = CONV[c.tipo] || { t: c.tipo, ico: '•' }, cl = M.get('clases', c.clase);
      return `<li class="enlace" data-act="incEditar" data-id="${c.id}"><span class="small" style="width:84px">${X.fechaCorta(c.fecha)}</span><span class="nom">${t.ico} ${X.h(t.t)}${cl ? ` <span class="muted small">· ${X.h(cl.corto || cl.nombre)}</span>` : ''}${c.descripcion ? `<br><span class="small">${X.h(c.descripcion)}</span>` : ''}</span>${c.stilus ? '<span class="chip est-j">Stilus ✓</span>' : ''}</li>`; }).join('')}</ul></div>`;
}

const ACCIONES = {
  // desde la lista: la clase, la fecha y la hora salen de la propia lista
  incLista({ al }) {
    const ds = document.querySelector('.lista-asis')?.dataset || {}, cl = M.get('clases', ds.clase);
    const fr = (X.curso()?.franjas || []).find(x => String(x.n) === String(ds.franja));
    return formInc({ alumno: al, clase: ds.clase, fecha: ds.fecha || hoy(), hora: ds.franja ?? '', franja: `${ds.franja ? ds.franja + '.ª' : ''}${fr ? ' (' + fr.inicio + ')' : ''} · ${cl?.corto || cl?.nombre || ''}`, profesor: 'Yo', tipo: 'amon-oral' });
  },
  incEditar({ id }) { const c = M.get('tut_convivencia', id); if (c) return formInc(c); }
};
