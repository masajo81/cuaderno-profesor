// Ajustes, sincronización (PC y móvil), seguridad y carga de programación y horario.
import * as C from './crypto.js';
import * as M from './model.js';
import * as ST from './storage.js';
import { importarHorario, alumnadoFicticio } from './horario.js';
import { kvGet, kvSet } from './db.js';
import * as CU from './curriculo.js';
import * as EV from './evaluacion.js';
import * as CAL from './calendario.js';
import { curso, fmt } from './datos.js';
import { VERSION, ajustes, cursoId, revision, setCurso, setRevision } from './estado.js';
import { centro, editarCentro, tarjetaCentro } from './centro.js';
import * as HX from './horexcel.js';
import { ACCIONES, cabecera, imprimir, pintar, router } from './nucleo.js';
import { $, botonesModal, elegirArchivo, fechaCorta, h, modal, pedirPass, toast } from './ui.js';
import { TARJ } from './vistas.js';

export const copiaMovil = async () => { toast('Preparando la copia cifrada…'); return entregarArchivo(await ST.prepararCopia(), { titulo: '🗄️ Copia cifrada', ayuda: 'Guárdala fuera del móvil: <b>Compartir</b> y elige OneDrive (otra carpeta que no sea «datos»), Drive o correo; o <b>Descargar</b>. Solo se abre con tu contraseña.' }); };
// Entrega un archivo ya preparado: «Compartir» (OneDrive) o «Descargar», cada uno con su propio toque.
// Dos formas de descargar (blob y data:) porque algunos Android no guardan las descargas «blob:».
export const integrado = () => /; wv\)|BingWeb|Bing\/|FBAN|FBAV|Instagram|OneDrive|Outlook/i.test(navigator.userAgent);
export const navegador = () => { const u = navigator.userAgent; if (/BingWeb|Bing\//i.test(u)) return 'Bing'; if (integrado()) return 'un navegador integrado'; return /EdgA\//.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox\//.test(u) ? 'Firefox' : /OPR\//.test(u) ? 'Opera' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'otro'; };
export async function entregarArchivo(file, { titulo, ayuda }) {
  const bin = new File([file], file.name, { type: 'application/octet-stream' });
  const url = URL.createObjectURL(bin), share = ST.puedeCompartir(file);
  const dataUrl = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(bin); });
  const standalone = matchMedia('(display-mode: standalone)').matches;
  let hecho = '';
  await modal(`<h2>${titulo}</h2><p class="small">${ayuda}</p>
    <div style="display:flex;flex-direction:column;gap:10px;margin:12px 0">
      ${share ? '<button type="button" class="btn" id="ent-comp">📤 Compartir · elige OneDrive</button>' : ''}
      <a class="btn ${share ? 'sec' : ''} ent-d" href="${url}" download="${h(file.name)}" style="text-align:center;text-decoration:none">⬇ Descargar</a>
      <a class="btn sec ent-d" href="${dataUrl}" download="${h(file.name)}" style="text-align:center;text-decoration:none">⬇ Descargar (otro método)</a>
    </div>
    <p class="small" id="ent-est"></p>
    <p class="muted small">Si no aparece en «Descargas», mira en el navegador › ⋮ › Descargas. ${share || navegador() === 'Chrome' ? '' : integrado() ? `<b>Estás en ${navegador() === 'Bing' ? 'el navegador de la app Bing' : 'el navegador integrado de otra app'}</b>: no permite descargar ni compartir archivos. Abre la app en <b>Chrome</b> (⋮ › Abrir en Chrome, o escribe la dirección en Chrome).` : `<b>${navegador()}</b> no permite compartir archivos. En Android, abre la app con <b>Chrome</b>: allí sí aparece «Compartir» (la primera vez, «Traer de OneDrive»).`}</p>
    <p class="muted small">Diagnóstico: ${navegador()} · compartir archivos: ${share ? 'sí' : 'no'} · ${standalone ? 'app instalada' : 'pestaña'} · ${Math.round(file.size / 1024)} KB</p>
    <div class="acciones"><button class="btn sec" value="cancel">Cerrar</button></div>`, { libre: true, onOpen: f => {
    const est = t => { f.querySelector('#ent-est').textContent = t; };
    f.querySelector('#ent-comp')?.addEventListener('click', async () => {
      try { await navigator.share({ files: [file], title: file.name }); hecho = 'compartido'; est('✅ Compartido. Comprueba en OneDrive que está en la carpeta «datos» y cierra.'); }
      catch (e) { est(e.name === 'AbortError' ? 'Cancelado.' : 'No se pudo compartir. Usa «Descargar».'); }
    });
    f.querySelectorAll('.ent-d').forEach(a => a.addEventListener('click', () => { if (!hecho) hecho = 'descargado'; est('⬇ Descargando «' + file.name + '». Si no aparece, prueba el otro método.'); }));
  } });
  setTimeout(() => URL.revokeObjectURL(url), 300000);
  return hecho;
}
// Calificación con la decisión del profesor: entre el aprobado de la escala (4,6) y 5 puede suspender
// ======================================================================
// Vista: AJUSTES
// ======================================================================
export function vAjustes() {
  const e = ST.estado;
  const cursos = M.all('cursos').map(c => c.id);
  if (!cursos.includes(cursoId)) cursos.push(cursoId);
  const pc = `
    <div class="card"><h2>💾 Guardado en OneDrive (PC)</h2>
      <p class="small">${e.carpeta ? `Carpeta: <b>${h(e.carpeta.name)}</b> · ${e.permiso === 'granted' ? '✅ conectada' : '⚠️ falta permiso'}` : 'Sin carpeta conectada.'}</p>
      <p class="muted small">Se guarda automáticamente al hacer cambios. Cada media hora (y al abrir) se crea una copia con fecha en <b>copias/</b>; se conservan las 40 últimas. OneDrive guarda además su propio historial de versiones.</p>
      <div class="fila" style="flex-wrap:wrap">
        <button class="btn mini no" data-act="conectar">${e.carpeta ? 'Cambiar carpeta' : 'Conectar carpeta'}</button>
        ${e.carpeta && e.permiso !== 'granted' ? '<button class="btn mini no" data-act="reconectar">Permitir acceso</button>' : ''}
        ${e.permiso === 'granted' ? `<button class="btn mini sec no" data-act="guardarYa">Guardar y copiar ahora</button>
        <button class="btn mini sec no" data-act="traerPC">⬇ Traer cambios del móvil</button>
        <button class="btn mini sec no" data-act="verCopias">🗂 Copias de seguridad</button>` : ''}
      </div>
      <div id="copias"></div>
    </div>`;
  const movil = `
    <div class="card"><h2>🔄 Sincronizar con OneDrive (móvil)</h2>
      <p class="small">${e.pendienteEnviar ? '⚠️ Hay cambios sin enviar.' : '✅ Sin cambios pendientes.'}</p>
      <p class="muted small">Antes de sincronizar, comprueba que la app <b>OneDrive</b> tiene activa la cuenta de <b>Educacyl</b>. Los archivos van cifrados.</p>
      <div class="fila" style="flex-wrap:wrap">
        <button class="btn mini no" data-act="traerMovil">⬇ Traer de OneDrive</button>
        <button class="btn mini no" data-act="enviar">⬆ Enviar a OneDrive</button>
        ${e.pendienteEnviar ? '<button class="btn mini sec no" data-act="yaEnviado">Ya lo he subido</button>' : ''}
      </div>
      <p class="muted small">Traer: abre <b>datos › cuaderno.txt</b>. Enviar: elige OneDrive y guárdalo en <b>datos</b>.</p>
    </div>`;
  return cabecera('Ajustes') + '<h2 class="sec-aj">💾 Guardado y móvil</h2>' + (ST.esPC ? pc : movil) + `
    <h2 class="sec-aj">🗓️ Este curso: horario, programaciones e importar</h2>
    ${tarjetaCentro()}
    <div class="card"><h2>🗓️ Curso y horario</h2>
      <label class="campo">Curso escolar activo</label>
      <select data-act="cambiarCurso" id="sel-curso">${cursos.sort().reverse().map(c => `<option ${c === cursoId ? 'selected' : ''}>${h(c)}</option>`).join('')}</select>
      <div class="fila" style="margin-top:12px;flex-wrap:wrap">
        ${ST.esPC && e.permiso === 'granted' ? '<button class="btn mini sec no" data-act="horarioCarpeta">📂 Recargar horario de la carpeta</button>' : ''}
        <button class="btn mini sec no" data-act="horarioArchivo">📄 Importar horario (Excel o archivo)</button>
        <button class="btn mini sec no" data-act="plantillaHorario">⬇ Plantilla de horario en Excel</button>
        <button class="btn mini sec no" data-act="verGuia">🧭 Ver la guía de primeros pasos</button>
      </div>
      <p class="muted small">Excel: una fila por hora con Día, Inicio, Fin, Materia, Grupo y Aula. Sin grupo = guardia u otra tarea. Al importar se sustituye el horario del curso; las notas y el alumnado no se tocan.</p>
    </div>
    <div class="card"><h2>📚 Programaciones</h2>
      <p class="small">${M.all('curriculo', x => x.curso === cursoId).map(x => `<span class="chip">${h(M.get('materias', x.materia)?.nombre)} · ${x.criterios.length} criterios · ${x.unidades.length} unidades</span>`).join(' ') || '<span class="muted">Sin programaciones cargadas.</span>'}</p>
      <div class="fila" style="flex-wrap:wrap">
        ${ST.esPC && e.permiso === 'granted' ? '<button class="btn mini sec no" data-act="curriculoCarpeta">📂 Cargar de la carpeta (config/)</button>' : ''}
        <button class="btn mini sec no" data-act="curriculoArchivo">📄 Importar archivo</button>
      </div>
      <p class="muted small">También puedes crearlas o retocarlas a mano: en cada clase, pestaña <b>Programación › ✏️</b>. Se guardan cifradas y pasan al móvil con Enviar/Traer.</p>
    </div>
    ${CAL.tarjetaAjustes()}
    <div class="card"><h2>🎯 Escala de calificación</h2>
      <p class="small">${['SU', 'BI', 'NT', 'SB'].map(k => `<span class="chip">${k} desde ${fmt(EV.escala()[k])}</span>`).join(' ')}</p>
      <button class="btn mini sec no" data-act="editarEscala">✏️ Cambiar</button>
      <p class="muted small">El aprobado (SU) se puede poner en 4,6 o en 5. En la tabla de notas, ⚖️ permite suspender a un alumno concreto entre el aprobado y 5.</p>
    </div>
    <div class="card"><h2>📥 Alumnado y notas de mis Excel</h2>
      <p class="small">Elige a la vez todos los Excel de «Faltas y notas». La app reconoce cada grupo por el nombre del archivo, trae el alumnado real (y borra el ficticio) y las notas de las evaluaciones que marques.</p>
      <button class="btn mini no" data-act="importarExcel">📥 Importar mis Excel</button>
      <p class="muted small">Se procesan solo en este dispositivo.</p>
    </div>
    <h2 class="sec-aj">🧰 Recursos para cualquier curso</h2>
    <div class="card"><h2>📐 Rúbricas</h2>
      <ul class="lista">${EV.rubricas().map(R => `<li class="${R.fija ? '' : 'enlace'}" ${R.fija ? '' : `data-act="editarRubrica" data-id="${R.id}"`}><span class="nom">${h(R.nombre)}</span><span class="muted small">${R.criterios.length} criterios · niveles 1-${R.niveles}</span>${R.fija ? '<span class="chip">fija</span>' : '<span class="muted">✏️</span>'}</li>`).join('')}</ul>
      <div class="fila" style="flex-wrap:wrap"><button class="btn mini no" data-act="nuevaRubrica">+ Nueva rúbrica</button>
        <button class="btn mini sec no" data-act="rubricaWord">📄 Importar de Word</button>
        <button class="btn mini sec no" data-act="nuevaRubrica" data-base="cuaderno">⧉ Copiar la del cuaderno</button></div>
      <p class="muted small">Para trabajos, proyectos y situaciones de aprendizaje. Al crear una prueba, elige su rúbrica.</p>
    </div>
    ${TARJ.paq()}
    ${M.all('alumnos', a => a.ficticio).length || M.all('sesiones', s => s.sim).length ? `<div class="card"><h2>🧪 Simulación del 1.er trimestre</h2>
      <p class="small">Rellena el diario desde el ${fechaCorta(CAL.INICIO_LECTIVO)} hasta hoy según tu horario y tus programaciones. En 3.º ESO hay examen tras cada tema y la SA «¿Quién manda aquí?» (3 sesiones, 23-27/11, antes de las elecciones del 29/11); en 1.º Bach, examen cada dos temas; en Arte, tres exámenes (Románico y Gótico, el jueves 17/12). Cada sesión trae una actividad 💡 propuesta para revisar.</p>
      ${M.all('sesiones', s => s.sim).length ? `<p class="small">✅ Simulación activa: ${M.all('sesiones', s => s.sim).length} sesiones.</p>` : ''}
      <div class="fila" style="flex-wrap:wrap"><button class="btn mini no" data-act="simular">🧪 ${M.all('sesiones', s => s.sim).length ? 'Rehacer' : 'Hacer'} simulación</button>
      ${M.all('sesiones', s => s.sim).length ? '<button class="btn mini peligro no" data-act="borrarSim">Borrar simulación</button>' : ''}</div>
      <p class="muted small">Tus anotaciones reales no se tocan. Supone no lectivos el 12/10, 2/11, 7/12 y 8/12.</p>
    </div>` : ''}
    <h2 class="sec-aj">🔐 Seguridad y datos</h2>
    ${TARJ.priv()}
    <div class="card"><h2>🔑 Clave de recuperación</h2>
      <p class="small">${C.tieneRecuperacion() ? '✅ Creada. Con ella puedes recuperar el acceso si olvidas la contraseña (pantalla de entrada › «He olvidado la contraseña»).' : '⚠️ <b>Sin clave de recuperación.</b> Si olvidas la contraseña, los datos no se pueden abrir.'}</p>
      <button class="btn mini ${C.tieneRecuperacion() ? 'sec ' : ''}no" data-act="crearRecuperacion">🔑 ${C.tieneRecuperacion() ? 'Crear una nueva (anula la anterior)' : 'Crear clave de recuperación'}</button>
      <p class="muted small">Guárdala en papel o en un gestor de contraseñas, nunca en el mismo OneDrive. Al cambiar la contraseña hay que crear otra. Va dentro de cada archivo cifrado: también sirve en el móvil tras sincronizar.</p>
    </div>
    <div class="card"><h2>🔐 Seguridad</h2>
      <label class="campo">Bloquear tras</label>
      <select id="sel-bloqueo">${[5, 10, 15, 30, 60].map(m => `<option value="${m}" ${m === ajustes.bloqueoMin ? 'selected' : ''}>${m} minutos sin uso</option>`).join('')}</select>
      <div class="fila" style="margin-top:12px;flex-wrap:wrap">
        <button class="btn mini sec no" data-act="cambiarPass">Cambiar contraseña</button>
        <button class="btn mini sec no" data-act="bloquear">🔒 Bloquear ahora</button>
      </div>
    </div>
    <div class="card"><h2>🧰 Datos</h2>
      <div class="fila" style="flex-wrap:wrap">
        <button class="btn mini sec no" data-act="descargar">Descargar copia cifrada</button>
        <button class="btn mini peligro no" data-act="borrarTodo">Borrar datos de este dispositivo</button>
      </div>
      <p class="muted small">Versión ${VERSION}. Los datos solo se guardan en este dispositivo y en tu OneDrive, siempre cifrados.</p>
      <div class="fila" style="margin-top:12px;align-items:center"><img src="img/logo-ms.png" alt="MS Historia" style="width:64px;flex:none">${centro().logo ? `<img src="${h(centro().logo)}" alt="${h(centro().nombre)}" style="max-width:240px;width:100%">` : ''}</div>
    </div>`;
}
export function aplicarCurriculo(cfg) {
  try {
    const n = CU.importarCurriculo(cfg);
    toast(n ? `Programación cargada: ${n} materias.` : 'Ninguna materia coincide con el horario cargado.', 4000);
    pintar();
  } catch (e) { toast(e.message, 5000); }
}

export function aplicarHorario(cfg) {
  try {
    const c = importarHorario(cfg);
    setCurso(c); kvSet('cursoActivo', c); M.tocar();
    toast(`Horario ${c} cargado: ${M.all('clases', x => x.curso === c).length} clases.`);
    location.hash = 'hoy'; router();
  } catch (e) { toast(e.message, 5000); }
}

// Horario desde Excel o CSV: se lee, se muestra un resumen y, si se acepta, se importa
export async function horarioExcel(f) {
  const c = M.get('cursos', cursoId) || {};
  let res;
  try { res = HX.horarioDeFilas(await HX.filasDeArchivo(f), { curso: cursoId, centro: c.centro || '', franjasPrevias: c.franjas || [] }); }
  catch (e) { return modal(`<h2>No se pudo leer el horario</h2><p class="small" style="white-space:pre-line">${h(e.message)}</p><p class="muted small">Descarga la plantilla en Ajustes › Curso y horario y copia en ella tus horas.</p>${botonesModal('Entendido')}`); }
  const r = res.resumen, hay = M.all('horario', x => x.curso === cursoId).length;
  const ok = await modal(`<h2>📄 Horario de ${h(f.name)}</h2>
    <p class="small"><b>${r.horas}</b> horas a la semana: <b>${r.clases}</b> clases${r.otras ? ` y ${r.otras} otras tareas (guardias, reuniones…)` : ''}.${r.tutoria ? ` Tutoría: <b>${h(r.tutoria)}</b>.` : ''}</p>
    <ul class="small">${r.nombres.map(n => `<li>${h(n)}</li>`).join('')}</ul>
    ${hay ? '<p class="aviso small">Se sustituye el horario actual del curso. Las clases, el alumnado y las notas que ya tienes se conservan.</p>' : ''}
    ${botonesModal('Importar')}`);
  if (ok) aplicarHorario(res.cfg);
}

export async function traerPC(avisar = true) {
  try {
    const n = await ST.traerDeCarpeta(pedirPass);
    if (n) { await ST.guardarAhora(); router(); }
    if (avisar || n) toast(n ? `Incorporados ${n} cambios desde OneDrive.` : 'Todo al día.');
  } catch (e) { toast('No se pudo leer OneDrive: ' + e.message, 5000); }
}
// ---------- Modo revisión (solo lectura, para la inspección o un compañero) ----------
export let ultAvisoRev = 0;
export const avisoLectura = () => { if (Date.now() - ultAvisoRev > 1500) { ultAvisoRev = Date.now(); toast('👁 Modo revisión: no se guardan cambios.'); } };
export function aplicarRevision() {
  document.body.classList.toggle('revision', !!revision);
  M.fijarSoloLectura(!!revision, avisoLectura);
  let bar = $('#revision-bar');
  if (!revision) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'revision-bar'; bar.className = 'no-imprimir'; document.body.prepend(bar); }
  bar.innerHTML = `👁 <b>Modo revisión</b><span class="rev-det"> · solo lectura${revision.ocultar ? " · tutoría y diversidad ocultas" : ""}</span> <button class="btn mini" id="rev-salir">Salir</button>`;
}
document.addEventListener('click', async e => {
  if (e.target.id !== 'rev-salir') return;
  const r = await modal(`<h2>Salir del modo revisión</h2><label class="campo">Contraseña del cuaderno</label><input type="password" name="p" required autocomplete="current-password">${botonesModal('Salir')}`, { libre: true });
  if (!r) return;
  try { await ST.leerLocal(r.p); } catch { return toast('Contraseña incorrecta.'); }
  setRevision(null); aplicarRevision(); router(); toast('Modo revisión desactivado.');
});

// ---------- Acciones (data-act) ----------
export const ACC_CUENTA = {
  async editarCentro() { if (await editarCentro()) pintar(); },
  async empezarMano() { if (!(await editarCentro({ inicio: true }))) return; location.hash = 'clases'; pintar(); await ACCIONES.editarClase({}); },
  async curriculoCarpeta() {
    const cfg = await ST.leerConfig('curriculo');
    if (!cfg) return toast('No hay ningún config/curriculo_*.json en la carpeta.', 4000);
    aplicarCurriculo(cfg);
  },
  async curriculoArchivo() {
    const f = await elegirArchivo('.json,application/json'); if (!f) return;
    try { aplicarCurriculo(JSON.parse(await f.text())); } catch (e) { toast('Archivo no válido: ' + e.message, 4000); }
  },

  // ---- horario ----
  async horarioCarpeta() {
    const cfg = await ST.leerConfigHorario();
    if (!cfg) return toast('No hay ningún config/horario_*.json en la carpeta.', 4000);
    aplicarHorario(cfg);
  },
  async horarioArchivo() {
    const f = await elegirArchivo('.xlsx,.csv,.json,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv'); if (!f) return;
    if (/\.json$/i.test(f.name)) { try { aplicarHorario(JSON.parse(await f.text())); } catch (e) { toast('Archivo no válido: ' + e.message, 4000); } return; }
    await horarioExcel(f);
  },
  plantillaHorario() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(HX.plantilla()); a.download = 'Plantilla horario.xlsx';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Rellénala en Excel (una fila por hora) y después pulsa «Importar horario».', 5000);
  },


  // ---- guardado PC ----
  async conectar() { try { if (await ST.elegirCarpeta()) { await traerPC(false); await ST.guardarAhora({ forzarCopia: true }); toast('Carpeta conectada. Datos guardados en OneDrive.'); } } catch (e) { if (e.name !== 'AbortError') toast(e.message, 4000); } router(); },
  async reconectar() { if (await ST.reconectar()) { await traerPC(false); await ST.guardarAhora(); } router(); },
  async guardarYa() { await ST.guardarAhora({ forzarCopia: true }); toast(ST.estado.error ? 'Error: ' + ST.estado.error : 'Guardado y copia creada.'); router(); },
  async traerPC() { await traerPC(true); },
  async verCopias() {
    const lista = await ST.listarCopias();
    $('#copias').innerHTML = lista.length ? `<ul class="lista">${lista.slice(0, 15).map(n => `<li><span class="nom small">${h(n.replace('cuaderno_', '').replace('.txt', '').replace('_', ' · '))}</span><button class="btn mini sec" data-act="restaurar" data-n="${h(n)}">Restaurar</button></li>`).join('')}</ul>` : '<p class="muted small">No hay copias todavía.</p>';
  },
  async restaurar({ n }) {
    if (!confirm(`¿Restaurar la copia ${n}? Los datos actuales se sustituirán (antes se hace una copia de seguridad de lo actual).`)) return;
    try {
      await ST.guardarAhora({ forzarCopia: true });
      const obj = await ST.leerCopia(n);
      M.cargar(obj);
      const ahora = Date.now();   // re-sellar para que la restauración prevalezca al sincronizar
      for (const c of M.COLS) for (const r of Object.values(M.S.col[c])) r.mod = ahora;
      M.tocar(); await ST.guardarAhora(); toast('Copia restaurada.'); router();
    } catch (e) { toast('No se pudo restaurar: ' + e.message, 5000); }
  },

  // ---- sincronización móvil ----
  async traerMovil() {
    const f = await elegirArchivo(); if (!f) return;
    try {
      const r = await ST.importarArchivo(f, pedirPass);
      if (!r) return;
      if (r.n) { M.tocar(); }
      if (!curso()) { const c = M.all('cursos').sort((a, b) => b.id.localeCompare(a.id))[0]; if (c) { setCurso(c.id); await kvSet('cursoActivo', cursoId); } }
      toast(r.n ? `Incorporados ${r.n} cambios.` : 'Ya estaba todo al día.'); router();
    } catch (e) { toast(e.message === 'contraseña' ? 'Contraseña incorrecta.' : 'No se pudo abrir: ' + e.message, 5000); }
  },
  async enviar() {
    if (ST.esPC) { const r = await ST.exportarArchivo(); toast(r === "compartido" ? "Enviado." : r === "descargado" ? "Descargado en «Descargas»." : "Cancelado.", 5000); return router(); }
    toast("Preparando el archivo cifrado…");
    const r = await entregarArchivo(await ST.prepararEnvio(), { titulo: "⬆ Enviar a OneDrive", ayuda: "1) Pulsa <b>Compartir</b> y elige <b>OneDrive</b> (cuenta de Educacyl). 2) Guárdalo en la carpeta <b>datos</b>, sustituyendo el anterior <b>cuaderno.txt</b>. Si OneDrive no aparece, pulsa <b>Descargar</b> y súbelo desde la app OneDrive." });
    if (r === "compartido") await ST.marcarEnviado();
    if (r === "descargado") toast("Cuando lo subas a OneDrive › datos, pulsa «Ya lo he subido».", 6000);
    router();
  },
  async yaEnviado() { await ST.marcarEnviado(); router(); },

  // ---- seguridad y datos ----
  async cambiarPass() {
    const r = await modal(`<h2>Cambiar contraseña</h2>
      <label class="campo">Contraseña actual</label><input type="password" name="a" required autocomplete="current-password">
      <label class="campo">Nueva (mínimo 8)</label><input type="password" name="n1" required minlength="8" autocomplete="new-password">
      <label class="campo">Repite la nueva</label><input type="password" name="n2" required minlength="8" autocomplete="new-password">
      <p class="muted small">Cámbiala también en tus otros dispositivos. Al sincronizar se te pedirá la contraseña antigua una vez.</p>${botonesModal('Cambiar')}`);
    if (!r) return;
    try { await ST.leerLocal(r.a); } catch { return toast('La contraseña actual no es correcta.'); }
    if (r.n1 !== r.n2) return toast('Las contraseñas nuevas no coinciden.');
    const tenia = C.tieneRecuperacion();
    C.setPassword(r.n1); await ST.guardarAhora({ forzarCopia: true }); toast('Contraseña cambiada.');
    if (tenia) { toast('La clave de recuperación anterior ya no sirve: crea una nueva.', 6000); return ACCIONES.crearRecuperacion(); }
    pintar();
  },
  async crearRecuperacion() {
    if (C.tieneRecuperacion() && !confirm('Se creará una clave nueva y la anterior dejará de servir. ¿Seguir?')) return;
    const codigo = await C.crearRecuperacion();
    await ST.guardarAhora({ forzarCopia: true });
    const r = await modal(`<h2>🔑 Tu clave de recuperación</h2>
      <p class="small">Si olvidas la contraseña, esta clave abre el cuaderno. <b>Solo se muestra ahora.</b></p>
      <p style="font-family:monospace;font-size:1.25em;text-align:center;letter-spacing:1px;padding:12px;border:2px dashed var(--borde, #999);border-radius:8px;user-select:all">${codigo}</p>
      <ul class="small"><li>Apúntala en papel y guárdala en casa, o en un gestor de contraseñas.</li><li>No la guardes en OneDrive ni en el móvil junto al cuaderno.</li><li>Quien tenga la clave y tus archivos puede abrir el cuaderno: trátala como la contraseña.</li></ul>
      <label class="check"><input type="checkbox" name="ok" required> La he guardado en un lugar seguro</label>
      ${botonesModal('Hecho', '<button class="btn sec" value="imprimir" formnovalidate style="margin-right:auto">🖨 Imprimir</button>')}`);
    if (r?._accion === 'imprimir') {
      const w = window.open('', '_blank', 'width=600,height=400');
      if (w) { w.document.write(`<title>Clave de recuperación</title><body style="font-family:sans-serif;padding:24px"><h2>Cuaderno del profesor · clave de recuperación</h2><p>Creada el ${fechaCorta(M.iso(new Date()))}.</p><p style="font-family:monospace;font-size:20px;border:2px dashed #555;padding:12px;text-align:center">${codigo}</p><p>Guárdala en un lugar seguro. Sirve para recuperar el acceso si olvidas la contraseña.</p></body>`); w.document.close(); w.print(); }
    }
    pintar();
  },

  async descargar() { if (ST.esPC) await ST.descargarCopia(); else if (!(await copiaMovil())) return; ajustes.ultimaDescarga = M.iso(new Date()); await kvSet('ajustes', ajustes); pintar(); },
  async revEntrar() {
    const r = await modal(`<h2>👁 Modo revisión</h2><p class="small">Todo se puede ver y descargar; nada se puede cambiar. Para salir hace falta la contraseña.</p>
      <label class="check"><input type="checkbox" name="ocultar" checked> Ocultar tutoría y atención a la diversidad (datos confidenciales)</label>${botonesModal('Activar')}`, { libre: true });
    if (!r) return; setRevision({ ocultar: !!r.ocultar }); aplicarRevision(); location.hash = 'hoy'; router(); toast('👁 Modo revisión activado.');
  },
  async borrarTodo() {
    const r = prompt('Esto borra los datos de ESTE dispositivo (no los de OneDrive). Escribe BORRAR para confirmar.');
    if (r !== 'BORRAR') return;
    await ST.borrarLocal(); location.reload();
  },

};
