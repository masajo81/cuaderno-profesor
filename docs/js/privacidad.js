// Privacidad y datos (qué se guarda, dónde y con qué base legal), limpieza de datos sensibles
// a final de curso y asistente para preparar el curso siguiente.
import * as M from './model.js';
import * as CAL from './calendario.js';

let X;
export function instalar(ctx) {
  X = ctx;
  return { VISTAS: { privacidad: vPrivacidad, nuevocurso: vNuevoCurso }, SECCION: { privacidad: 'ajustes', nuevocurso: 'ajustes' }, ACCIONES, tarjeta };
}
const hoy = () => M.iso(new Date());
const siguiente = c => { const y = Number(String(c).slice(0, 4)) + 1; return `${y}-${String(y + 1 - 2000).padStart(2, '0')}`; };
const alumnosDeCurso = c => { const gs = new Set(M.all('grupos', g => g.curso === c).map(g => g.id)); return M.all('alumnos', a => gs.has(a.grupo)); };

function tarjeta() {
  return `<div class="card"><h2>🛡️ Privacidad y datos</h2>
    <p class="small">Qué datos guarda el cuaderno, dónde, con qué base legal y cómo borrarlos al acabar el curso.</p>
    <div class="fila" style="flex-wrap:wrap"><button class="btn mini no" data-href="privacidad">🛡️ Abrir</button><button class="btn mini sec no" data-act="revEntrar">👁 Modo revisión</button><button class="btn mini sec no" data-href="nuevocurso">🧭 Preparar el curso siguiente</button></div></div>`;
}

// ---------- Limpieza: qué se puede borrar de un curso ----------
const LIMPIA = [
  ['cuest', 'Respuestas del cuestionario inicial', true],
  ['salud', 'Salud, NEAE y «otros» de las fichas de tutoría', true],
  ['contacto', 'Contactos: teléfonos, correos y dirección del alumno y de las familias', true],
  ['actuaciones', 'Registro de actuaciones con familias (llamadas, entrevistas…)', false],
  ['convivencia', 'Convivencia y observaciones de tutoría', false],
  ['diversidad', 'Atención a la diversidad (necesidades y medidas)', false]
];
function recuento(c) {
  const ids = new Set(alumnosDeCurso(c).map(a => a.id)), de = col => M.all(col, r => ids.has(r.alumno ?? r.id)).length;
  const fichas = M.all('tut_fichas', f => ids.has(f.id));
  return {
    alumnos: ids.size, cuest: de('tut_cuest'), salud: fichas.filter(f => f.salud || f.neae || f.otros).length,
    contacto: fichas.filter(f => f.telAlumno || f.emailAlumno || f.direccion || (f.familia || []).length).length,
    actuaciones: de('tut_contactos'), convivencia: de('tut_convivencia') + de('tut_obs'), diversidad: M.all('diversidad', d => ids.has(d.id)).length
  };
}
function limpiar(c, que) {
  const ids = new Set(alumnosDeCurso(c).map(a => a.id)); let n = 0;
  const borra = col => { for (const r of M.all(col, r => ids.has(r.alumno ?? r.id))) { M.borrar(col, r.id); n++; } };
  if (que.cuest) borra('tut_cuest');
  if (que.actuaciones) borra('tut_contactos');
  if (que.convivencia) { borra('tut_convivencia'); borra('tut_obs'); }
  if (que.diversidad) { for (const d of M.all('diversidad', d => ids.has(d.id))) { M.borrar('diversidad', d.id); n++; } for (const a of M.all('alumnos', a => ids.has(a.id) && a.neae)) M.put('alumnos', { ...a, neae: false }, { silencioso: true }); }
  if (que.salud || que.contacto) for (const f of M.all('tut_fichas', f => ids.has(f.id))) {
    const g = { ...f };
    if (que.salud) { delete g.salud; delete g.neae; delete g.otros; }
    if (que.contacto) { delete g.telAlumno; delete g.emailAlumno; delete g.direccion; g.familia = []; }
    M.put('tut_fichas', g, { silencioso: true }); n++;
  }
  M.tocar(); return n;
}

function vPrivacidad() {
  const c = X.cursoId(), r = recuento(c), n = col => M.all(col).length;
  const fila = (k, v, s = '') => `<tr><td class="izq">${k}</td><td><b>${v}</b></td><td class="izq small muted">${s}</td></tr>`;
  return X.cabecera('🛡️ Privacidad y datos', '', '#ajustes') + `
  <div class="card"><h2>🔐 Dónde están los datos</h2>
    <ul class="small">
      <li>Solo en <b>este dispositivo</b> y en <b>tu OneDrive de Educacyl</b>. No hay servidor ni base de datos externa.</li>
      <li>Siempre <b>cifrados</b> (AES-256-GCM) con una clave que sale de tu contraseña. Sin ella no se pueden leer, tampoco desde OneDrive.</li>
      <li>La web solo descarga el programa. No envía datos, no usa cookies de seguimiento ni analítica.</li>
      <li>Se bloquea tras ${X.bloqueoMin()} minutos sin uso.</li>
    </ul></div>
  <div class="card"><h2>📊 Qué hay guardado · curso ${X.h(c)}</h2>
    <table class="tabla"><tbody>
      ${fila('Alumnado del curso', r.alumnos, 'nombre, grupo y materias')}
      ${fila('Calificaciones', n('calif'), 'notas de pruebas e instrumentos')}
      ${fila('Sesiones del diario', n('sesiones'), 'lo dado, asistencia y anotaciones')}
      ${fila('Fichas de tutoría', M.all('tut_fichas').length, 'datos personales y familia')}
      ${fila('Datos de salud y NEAE', r.salud, '⚠️ categoría especial (art. 9 RGPD)')}
      ${fila('Cuestionarios iniciales', r.cuest, '⚠️ puede incluir salud y circunstancias familiares')}
      ${fila('Atención a la diversidad', r.diversidad, '⚠️ categoría especial: solo en la ficha del alumno')}
      ${fila('Actuaciones con familias', r.actuaciones, '')}
      ${fila('Convivencia y observaciones', r.convivencia, '')}
      ${fila('Materias pendientes', n('pendientes'), '')}
    </tbody></table></div>
  <div class="card"><h2>⚖️ Base legal</h2>
    <ul class="small">
      <li><b>LOE, disposición adicional 23.ª</b>: el profesorado puede recabar los datos necesarios para la función educativa y orientadora. Está sujeto al <b>deber de sigilo</b>.</li>
      <li><b>RGPD</b> (Reglamento UE 2016/679): art. 6.1.e (misión de interés público) y art. 9.2.g (categorías especiales, como la salud).</li>
      <li><b>LOPDGDD</b> (Ley Orgánica 3/2018).</li>
      <li>El responsable del tratamiento es la Consejería de Educación. Las familias ejercen sus derechos ante el centro.</li>
    </ul>
    <p class="small"><b>Buenas prácticas:</b> anota solo lo necesario · el informe y el dossier no muestran categorías de diversidad · usa «Sin nombres» para enseñar el dossier · no compartas la contraseña · borra lo sensible al acabar el curso.</p></div>
  <div class="card"><h2>🧹 Limpieza de fin de curso</h2>
    <p class="small">Borra los datos sensibles de un curso que ya no necesitas. Antes se hace una copia de seguridad. Las notas, la asistencia y el diario se conservan.</p>
    <button class="btn mini no" data-act="limpiar">🧹 Elegir qué borrar…</button></div>
  <div class="card"><h2>👁 Modo revisión</h2>
    <p class="small">Para enseñar el cuaderno a la inspección o a un compañero: todo se ve, nada se puede cambiar. Puedes ocultar tutoría y diversidad. Para salir hace falta tu contraseña.</p>
    <button class="btn mini no" data-act="revEntrar">👁 Activar modo revisión</button></div>`;
}

// ---------- Asistente para el curso siguiente ----------
function vNuevoCurso() {
  // curso de partida: el más reciente con grupos (si ya has creado el nuevo y está vacío, el anterior)
  const conGr = M.all('cursos').map(c => c.id).filter(c => M.all('grupos', g => g.curso === c).length).sort().reverse();
  const act = conGr[0] || X.cursoId(), sig = siguiente(act), existe = !!M.get('cursos', sig);
  const calOk = !!M.get('cursos', sig)?.calendario;
  const paso = (n, ok, tit, txt, btn = '') => `<div class="card paso ${ok ? 'hecho' : ''}"><div class="fila"><span class="num">${ok ? '✓' : n}</span><div style="flex:1"><h3 style="margin:0">${tit}</h3><p class="small" style="margin:4px 0 0">${txt}</p></div>${btn ? `<div class="no-imprimir">${btn}</div>` : ''}</div></div>`;
  return X.cabecera(`🧭 Preparar el curso ${sig}`, '', '#ajustes') + `
  <p class="small">Sigue los pasos en orden. Lo del curso ${X.h(act)} no se borra: puedes volver a él desde Ajustes › Curso escolar activo.</p>
  <h2 class="sec-aj">Antes de cerrar ${X.h(act)}</h2>
  ${paso(1, false, 'Copia de seguridad', 'Descarga una copia cifrada y guárdala fuera de OneDrive (por ejemplo, en un pendrive).', '<button class="btn mini" data-act="descargar">⬇ Copia cifrada</button>')}
  ${paso(2, false, 'Exporta tus recursos', 'Rúbricas, plantillas, programaciones y ponderaciones en un archivo, sin datos del alumnado.', '<button class="btn mini" data-act="paqExportar">⬇ Exportar…</button>')}
  ${paso(3, false, 'Limpia los datos sensibles', 'Cuestionarios, salud y contactos que ya no necesitas.', '<button class="btn mini sec" data-href="privacidad">🧹 Limpieza</button>')}
  <h2 class="sec-aj">Empezar ${sig}</h2>
  ${paso(4, existe, `Crea el curso ${sig}`, existe ? 'Creado.' : 'Pasa a ser el curso activo. El de este año queda guardado.', existe ? `<button class="btn mini sec" data-act="nuevoCurso" data-c="${sig}">Activar</button>` : `<button class="btn mini" data-act="nuevoCurso" data-c="${sig}">Crear y activar</button>`)}
  ${paso(5, false, 'Carga el horario', 'Crea las materias, los grupos y las clases. La hora de tutoría de la ESO se crea sola.', '<button class="btn mini sec" data-act="horarioArchivo">📄 Horario</button>')}
  ${paso(6, false, 'Importa tus recursos', 'El archivo del paso 2: eliges a qué materia nueva va cada programación.', '<button class="btn mini sec" data-act="paqImportar">⬆ Importar…</button>')}
  ${paso(7, false, 'Carga el alumnado', 'Los Excel de «Faltas y notas» de cada grupo.', '<button class="btn mini sec" data-act="importarExcel">📥 Excel</button>')}
  ${paso(8, calOk, 'Calendario escolar', calOk ? 'El calendario del curso está guardado.' : `Hasta que lo cargues, la app usa uno estimado a partir de ${X.h(act)}. Cuando la Junta publique la Orden (suele ser en mayo), copia las fechas en Ajustes › Calendario escolar.`, existe && X.cursoId() === sig ? '<button class="btn mini sec" data-act="editarCalendario">📅 Calendario</button>' : '')}
  ${paso(9, false, 'Tutoría', 'Si tienes tutoría: marca el grupo con ☆, prepara el cuestionario inicial y el plano del aula.')}`;
}

const ACCIONES = {
  async limpiar() {
    const cursos = M.all('cursos').map(c => c.id).sort().reverse(), c0 = X.cursoId(), r0 = recuento(c0);
    const res = await X.modal(`<h2>🧹 Limpieza de datos sensibles</h2>
      <label class="campo">Curso</label><select name="curso" id="lim-curso">${cursos.map(c => `<option ${c === c0 ? 'selected' : ''}>${X.h(c)}</option>`).join('')}</select>
      <div id="lim-lista">${LIMPIA.map(([k, t, on]) => `<label class="check"><input type="checkbox" name="${k}" ${on ? 'checked' : ''}> ${t} <span class="chip" data-n="${k}">${r0[k]}</span></label>`).join('')}</div>
      <p class="small muted">Las notas, la asistencia, el diario, las actas y la programación no se tocan. Antes de borrar se guarda una copia de seguridad.</p>
      ${X.botonesModal('Borrar lo marcado')}`, {
      onOpen: f => f.querySelector('#lim-curso').addEventListener('change', e => { const r = recuento(e.target.value); f.querySelectorAll('[data-n]').forEach(s => s.textContent = r[s.dataset.n]); })
    });
    if (!res) return;
    const que = Object.fromEntries(LIMPIA.map(([k]) => [k, !!res[k]])), r = recuento(res.curso);
    const tot = LIMPIA.filter(([k]) => que[k]).reduce((s, [k]) => s + r[k], 0);
    if (!tot) return X.toast('No hay nada que borrar con esa selección.');
    const fin = CAL.FIN_LECTIVO.ESO;
    if (res.curso === X.cursoId() && hoy() < fin && !confirm(`El curso ${res.curso} aún no ha terminado (acaba el ${X.fechaCorta(fin)}). ¿Borrar de todos modos?`)) return;
    if (!confirm(`Se borrarán ${tot} registros del curso ${res.curso}: ${LIMPIA.filter(([k]) => que[k]).map(([, t]) => t.toLowerCase()).join('; ')}.\n\nNo se puede deshacer (salvo recuperando una copia de seguridad). ¿Seguir?`)) return;
    await X.copiaAntes();
    const n = limpiar(res.curso, que);
    X.toast(`Limpieza hecha: ${n} registros.`); X.pintar();
  },
  async nuevoCurso({ c }) {
    const a = X.curso() || {};   // el centro, el logo y las horas pasan al curso nuevo
    if (!M.get('cursos', c)) M.put('cursos', { id: c, nombre: c, centro: a.centro || '', localidad: a.localidad, logo: a.logo, logoMS: a.logoMS, franjas: a.franjas });
    await X.activarCurso(c); X.toast(`Curso activo: ${c}. Ahora carga el horario o crea tus clases.`); X.pintar();
  }
};
