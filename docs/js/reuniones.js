// Reuniones de trabajo: tutores con Jefatura de Estudios, Departamento de Geografía e Historia y otras.
// Cada reunión: fecha, hora, lugar, asistentes, orden del día, acuerdos, observaciones y tareas pendientes.
import * as M from './model.js';

let X, filtro = '';
export const TIPOS = {
  tutores: { t: 'Tutores con Jefatura de Estudios', ico: '🎓' },
  depto: { t: 'Departamento de Geografía e Historia', ico: '🌍' },
  ccp: { t: 'Comisión de Coordinación Pedagógica', ico: '🧭' },
  claustro: { t: 'Claustro', ico: '🏫' },
  equipo: { t: 'Equipo docente / evaluación', ico: '👥' },
  otra: { t: 'Otra reunión', ico: '📌' }
};
const hoy = () => M.iso(new Date());
const orden = (a, b) => (b.fecha + (b.hora || '')).localeCompare(a.fecha + (a.hora || ''));
const lineas = s => (s || '').split('\n').map(x => x.replace(/^\s*(\d+[.)º-]|[-•*])\s*/, '').trim()).filter(Boolean);

export function instalar(ctx) {
  X = ctx;
  return { VISTAS: { reuniones: vReuniones }, ACCIONES, proximas };
}

// Reuniones de hoy en adelante (para la pantalla Hoy)
export function proximas(desde = hoy(), dias = 7) {
  const d = M.deIso(desde); d.setDate(d.getDate() + dias); const hasta = M.iso(d);
  return M.all('reuniones', r => r.fecha >= desde && r.fecha <= hasta).sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));
}

const T = r => TIPOS[r.tipo] || TIPOS.otra;
const lista = (s, ol) => { const l = lineas(s); return l.length ? `<${ol ? 'ol' : 'ul'} class="small orden">${l.map(x => `<li>${X.h(x)}</li>`).join('')}</${ol ? 'ol' : 'ul'}>` : ''; };

function tarjeta(r) {
  const pend = (r.tareas || []).filter(t => !t.hecha).length;
  return `<div class="card reunion ${r.fecha > hoy() ? 'futura' : ''}">
    <div class="fila" style="flex-wrap:wrap"><h2>${T(r).ico} ${X.h(r.titulo || T(r).t)}</h2>
      ${r.titulo ? `<span class="chip">${X.h(T(r).t)}</span>` : ''}
      <span class="muted small">${X.fechaCorta(r.fecha)}${r.hora ? ' · ' + X.h(r.hora) : ''}${r.lugar ? ' · ' + X.h(r.lugar) : ''}</span>
      <span style="margin-left:auto" class="no-imprimir"><button class="btn mini sec" data-act="reuDuplicar" data-id="${r.id}" title="Copiar el orden del día a una nueva reunión">📄 Duplicar</button>
      <button class="icono" data-act="reuEditar" data-id="${r.id}" title="Editar">✏️</button></span></div>
    ${r.asistentes ? `<p class="small"><b>Asistentes:</b> ${X.h(r.asistentes)}</p>` : ''}
    <div class="rejilla reu-cols">
      <div><h3>📋 Orden del día</h3>${lista(r.orden, true) || '<p class="muted small">—</p>'}</div>
      <div><h3>✅ Acuerdos</h3>${lista(r.acuerdos) || '<p class="muted small">—</p>'}</div>
    </div>
    ${r.observaciones ? `<h3>📝 Observaciones</h3><div class="small">${X.br(r.observaciones)}</div>` : ''}
    ${(r.tareas || []).length ? `<h3>📌 Tareas que me tocan ${pend ? `<span class="chip alerta">${pend} pendiente${pend > 1 ? 's' : ''}</span>` : '<span class="chip est-j">hechas</span>'}</h3>
      <ul class="lista">${r.tareas.map((t, i) => `<li class="${t.hecha ? 'apagado' : ''}"><button class="icono no" data-act="reuTarea" data-id="${r.id}" data-i="${i}">${t.hecha ? '☑️' : '⬜'}</button><span class="nom small">${X.h(t.t)}${t.fecha ? ` <span class="muted">· para el ${X.fechaCorta(t.fecha)}</span>` : ''}</span></li>`).join('')}</ul>` : ''}
  </div>`;
}

function vReuniones() {
  const todas = M.all('reuniones').sort(orden);
  const xs = todas.filter(r => !filtro || r.tipo === filtro);
  const n = k => todas.filter(r => r.tipo === k).length;
  const tabs = `<div class="tabs mini no-imprimir"><button class="${!filtro ? 'on' : ''}" data-act="reuFiltro" data-t="">Todas (${todas.length})</button>${Object.entries(TIPOS).filter(([k]) => n(k) || k === 'tutores' || k === 'depto').map(([k, v]) => `<button class="${filtro === k ? 'on' : ''}" data-act="reuFiltro" data-t="${k}">${v.ico} ${X.h(v.t)} (${n(k)})</button>`).join('')}</div>`;
  const pend = todas.flatMap(r => (r.tareas || []).map((t, i) => ({ r, t, i }))).filter(x => !x.t.hecha).sort((a, b) => (a.t.fecha || '9').localeCompare(b.t.fecha || '9'));
  const resumen = xs.length ? `<div class="card"><details><summary><b>📊 Tabla resumen (para Excel)</b></summary><div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Fecha</th><th>Hora</th><th class="izq">Reunión</th><th class="izq">Orden del día</th><th class="izq">Acuerdos</th><th class="izq">Observaciones</th></tr></thead><tbody>
    ${xs.map(r => `<tr><td>${X.fechaCorta(r.fecha)}</td><td>${X.h(r.hora || '')}</td><td class="izq">${X.h(r.titulo || T(r).t)}</td><td class="izq small">${lineas(r.orden).map((x, i) => `${i + 1}. ${X.h(x)}`).join('<br>')}</td><td class="izq small">${lineas(r.acuerdos).map(x => '• ' + X.h(x)).join('<br>')}</td><td class="izq small">${X.br(r.observaciones || '')}</td></tr>`).join('')}
    </tbody></table></div></details></div>` : '';
  return X.cabecera('🤝 Reuniones de trabajo', `<button class="btn mini no-imprimir" data-act="reuNueva" data-t="${filtro || ''}">+ Nueva reunión</button>`) + tabs +
    (pend.length ? `<div class="card"><h2>📌 Tareas pendientes de las reuniones (${pend.length})</h2><ul class="lista">${pend.map(({ r, t, i }) => `<li><button class="icono no" data-act="reuTarea" data-id="${r.id}" data-i="${i}">⬜</button><span class="nom small">${X.h(t.t)}<br><span class="muted">${T(r).ico} ${X.h(r.titulo || T(r).t)} · ${X.fechaCorta(r.fecha)}${t.fecha ? ' · para el ' + X.fechaCorta(t.fecha) : ''}</span></span></li>`).join('')}</ul></div>` : '') +
    (xs.length ? xs.map(tarjeta).join('') : `<div class="card vacio">Aún no hay reuniones${filtro ? ' de este tipo' : ''}.<br><br><button class="btn" data-act="reuNueva" data-t="${filtro || ''}">+ Nueva reunión</button></div>`) + resumen;
}

async function formReunion(r, titulo) {
  const tareas = (r.tareas || []).map(t => (t.hecha ? '[x] ' : '') + t.t + (t.fecha ? ' | ' + t.fecha : '')).join('\n');
  const res = await X.modal(`<h2>${titulo}</h2>
    <div class="fila"><div style="flex:2"><label class="campo">Tipo</label><select name="tipo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${k === r.tipo ? 'selected' : ''}>${v.ico} ${X.h(v.t)}</option>`).join('')}</select></div>
      <div><label class="campo">Fecha</label><input type="date" name="fecha" required value="${r.fecha || hoy()}"></div>
      <div><label class="campo">Hora</label><input type="time" name="hora" value="${X.h(r.hora || '')}" style="width:100px"></div></div>
    <div class="fila"><div style="flex:2"><label class="campo">Título (opcional)</label><input name="titulo" value="${X.h(r.titulo || '')}" placeholder="Reunión de tutores de 1.º Bachillerato"></div>
      <div style="flex:1"><label class="campo">Lugar</label><input name="lugar" value="${X.h(r.lugar || '')}" placeholder="Sala de profesores, Teams…"></div></div>
    <label class="campo">Asistentes</label><input name="asistentes" value="${X.h(r.asistentes || '')}" placeholder="Jefatura de Estudios, tutores de 1.º Bach…">
    <label class="campo">Orden del día (un punto por línea) ${X.dictarBtn('orden')}</label><textarea name="orden" rows="4" placeholder="Lectura y aprobación del acta anterior&#10;Seguimiento del absentismo&#10;Ruegos y preguntas">${X.h(r.orden || '')}</textarea>
    <label class="campo">Acuerdos (uno por línea) ${X.dictarBtn('acuerdos')}</label><textarea name="acuerdos" rows="4">${X.h(r.acuerdos || '')}</textarea>
    <label class="campo">Observaciones ${X.dictarBtn('observaciones')}</label><textarea name="observaciones" rows="3">${X.h(r.observaciones || '')}</textarea>
    <label class="campo">Tareas que me tocan (una por línea; «| fecha» para el plazo, «[x]» si está hecha)</label><textarea name="tareas" rows="2" placeholder="Pasar el informe de absentismo | 2027-01-20">${X.h(tareas)}</textarea>
    ${X.botonesModal('Guardar', r.id ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`);
  if (!res) return;
  if (res._accion === 'borrar') { if (confirm('¿Borrar esta reunión?')) M.borrar('reuniones', r.id); return X.pintar(); }
  const { _accion, tareas: tt, ...d } = res;
  d.tareas = (tt || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const hecha = /^\[x\]\s*/i.test(l); l = l.replace(/^\[x\]\s*/i, '');
    const [t, f] = l.split('|').map(s => s.trim());
    return { t, fecha: /^\d{4}-\d{2}-\d{2}$/.test(f || '') ? f : '', hecha };
  });
  M.put('reuniones', { ...r, ...d, creado: r.creado || Date.now() });
  X.toast('Reunión guardada.'); X.pintar();
}

const ACCIONES = {
  reuFiltro({ t }) { filtro = t; X.pintar(); },
  reuNueva({ t }) { return formReunion({ tipo: t || 'tutores', fecha: hoy() }, 'Nueva reunión'); },
  reuEditar({ id }) { return formReunion(M.get('reuniones', id), 'Editar reunión'); },
  // Copia tipo, lugar, asistentes y orden del día; acuerdos y observaciones quedan en blanco
  reuDuplicar({ id }) {
    const r = M.get('reuniones', id);
    return formReunion({ tipo: r.tipo, titulo: r.titulo, hora: r.hora, lugar: r.lugar, asistentes: r.asistentes, orden: r.orden, fecha: hoy() }, 'Nueva reunión (copia)');
  },
  reuTarea({ id, i }) {
    const r = M.get('reuniones', id), ts = [...(r.tareas || [])];
    ts[i] = { ...ts[i], hecha: !ts[i].hecha }; M.put('reuniones', { ...r, tareas: ts }); X.pintar();
  }
};
