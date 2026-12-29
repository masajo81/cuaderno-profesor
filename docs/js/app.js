import * as C from './crypto.js';
import * as M from './model.js';
import * as ST from './storage.js';
import { importarHorario, alumnadoFicticio } from './horario.js';
import { kvGet, kvSet } from './db.js';
import * as CU from './curriculo.js';
import * as EV from './evaluacion.js';
import * as SIM from './simulacion.js';
import * as TUT from './tutoria.js';
import * as CAL from './calendario.js';
import * as EX from './excel.js';
import * as REU from './reuniones.js';
import * as SEG from './seguimiento.js';
import * as INF from './informes.js';
import * as PAQ from './paquetes.js';
import * as STI from './stilus.js';
import * as COMP from './competencias.js';
import * as EXP from './expediente.js';
import * as DOC from './docente.js';
import { AYUDA, ATAJOS } from './ayuda.js';
import * as PRIV from './privacidad.js';
import * as INC from './incidencias.js';

const VERSION = '0.28.0 · Clave de recuperacion y sincronizacion segura';
const $ = (s, el = document) => el.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const br = s => h(s).replace(/\n/g, '<br>');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fechaLarga = d => cap(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
const fechaCorta = s => M.deIso(s).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const horaMin = d => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

let cursoId = null;
let fechaVista = new Date();
let ajustes = { bloqueoMin: 10 };
let revision = null;   // modo revisión: { ocultar }
let tabClase = 'diario';

// ======================================================================
// Utilidades de interfaz
// ======================================================================
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), ms);
}

// Abre un formulario modal. Devuelve los campos (objeto) o null si se cancela.
function modal(html, { onOpen, libre = false } = {}) {
  const dlg = $('#modal'), form = $('#modal-form');
  form.innerHTML = html; etiquetarIconos(form);
  dlg.returnValue = '';
  return new Promise(res => {
    dlg.onclose = () => {
      const v = dlg.returnValue;
      if (!v || v === 'cancel') return res(null);
      const datos = Object.fromEntries(new FormData(form));
      form.querySelectorAll('input[type=checkbox]').forEach(c => { datos[c.name] = c.checked; });
      datos._accion = v;
      res(datos);
    };
    dlg.showModal();
    activarDictado(form);
    onOpen?.(form);
    if (revision && !libre) {   // en modo revisión los formularios se ven pero no se guardan
      form.querySelectorAll('input, select, textarea, button[type=button]').forEach(x => { x.disabled = true; });
      form.querySelectorAll('button[value]').forEach(b => { if (b.value === 'cancel') b.textContent = 'Cerrar'; else if (b.textContent.trim() !== 'Entendido') b.remove(); });
      if (!form.querySelector('button[value]')) form.insertAdjacentHTML('beforeend', '<div class="acciones"><button class="btn" value="cancel">Cerrar</button></div>');
      form.insertAdjacentHTML('afterbegin', '<p class="aviso info">👁 Modo revisión: solo lectura.</p>');
    }
  });
}
const botonesModal = (ok = 'Guardar', extra = '') =>
  `<div class="acciones">${extra}<button class="btn sec" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">${ok}</button></div>`;
const dictarBtn = campo => SR ? `<button type="button" class="dictar" data-dictar="${campo}">🎤 Dictar</button>` : '';

function activarDictado(root) {
  root.querySelectorAll('[data-dictar]').forEach(b => b.onclick = () => {
    const ta = root.querySelector(`[name="${b.dataset.dictar}"]`);
    if (b.rec) { b.rec.stop(); return; }
    const rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = false; rec.continuous = false;
    b.rec = rec; b.classList.add('on'); b.textContent = '⏺ Escuchando…';
    rec.onresult = e => { const t = [...e.results].map(r => r[0].transcript).join(' '); ta.value = (ta.value ? ta.value.trimEnd() + ' ' : '') + t; };
    rec.onend = () => { b.rec = null; b.classList.remove('on'); b.textContent = '🎤 Dictar'; };
    rec.onerror = () => toast('No se pudo usar el micrófono.');
    rec.start();
  });
}

function elegirArchivo(accept = '', multiple = false) {
  return new Promise(res => {
    const inp = $('#file-in'); inp.value = ''; inp.accept = accept; inp.multiple = multiple;
    inp.onchange = () => res(multiple ? [...inp.files] : (inp.files[0] || null));
    inp.click();
  });
}

async function pedirPass(nombre) {
  const r = await modal(`<h2>Otra contraseña</h2>
    <p class="muted small">El archivo <b>${h(nombre)}</b> se guardó con una contraseña distinta (quizá la cambiaste en otro dispositivo). Escríbela para incorporar sus datos.</p>
    <label class="campo">Contraseña de ese archivo</label><input type="password" name="p" required autocomplete="current-password">
    ${botonesModal('Abrir')}`);
  return r?.p || null;
}

// ======================================================================
// Bloqueo, bienvenida y entrada
// ======================================================================
async function pantallaBloqueo(msg = '') {
  C.clearPassword(); M.reset();
  $('#app').classList.add('hidden'); $('#bloqueo').classList.remove('hidden');
  if (await ST.hayDatosLocales()) formEntrar(msg); else formBienvenida();
}

function formEntrar(msg) {
  $('#bloqueo-sub').textContent = msg || 'Introduce tu contraseña para abrir el cuaderno.';
  $('#bloqueo-cuerpo').innerHTML = `
    <form id="f-entrar">
      <label class="campo">Contraseña</label>
      <input type="password" name="p" required autocomplete="current-password" autofocus>
      <div class="err" id="err"></div>
      <button class="btn ancho">Abrir</button>
      <button type="button" class="btn sec ancho" id="b-olvido" style="margin-top:8px">🔑 He olvidado la contraseña</button>
    </form>`;
  $('#b-olvido').onclick = () => formRecuperar();
  $('#f-entrar').onsubmit = async e => {
    e.preventDefault();
    const p = e.target.p.value, btn = e.target.querySelector('button');
    btn.disabled = true; btn.textContent = 'Abriendo…';
    try { M.cargar(await ST.leerLocal(p)); C.setPassword(p); C.fijarRecuperacion(await ST.recLocal()); await entrar(); }
    catch (err) { $('#err').textContent = err.message === 'contraseña' ? 'Contraseña incorrecta.' : err.message; btn.disabled = false; btn.textContent = 'Abrir'; }
  };
}

// Recuperar con la clave de recuperación: abre el cuaderno y obliga a poner una contraseña nueva
async function formRecuperar() {
  const rec = await ST.recLocal();
  $('#bloqueo-sub').textContent = 'Recuperar el acceso';
  $('#bloqueo-cuerpo').innerHTML = rec ? `
    <form id="f-rec">
      <p class="small">Escribe la <b>clave de recuperación</b> que guardaste (25 letras y números; los guiones dan igual).</p>
      <label class="campo">Clave de recuperación</label>
      <input name="c" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" style="font-family:monospace">
      <label class="campo">Contraseña nueva (mínimo 8)</label><input type="password" name="n1" required minlength="8" autocomplete="new-password">
      <label class="campo">Repítela</label><input type="password" name="n2" required minlength="8" autocomplete="new-password">
      <div class="err" id="err"></div>
      <button class="btn ancho">Recuperar y cambiar la contraseña</button>
      <button type="button" class="btn sec ancho" id="b-volver" style="margin-top:8px">◀ Volver</button>
    </form>` : `
    <p class="small">Este dispositivo no tiene clave de recuperación: se crea en Ajustes › Seguridad cuando el cuaderno está abierto.</p>
    <p class="small">Sin la contraseña ni la clave, los datos cifrados no se pueden abrir. Si en otro dispositivo (PC o móvil) sí recuerdas la contraseña, ábrelo allí.</p>
    <button type="button" class="btn sec ancho" id="b-volver">◀ Volver</button>`;
  $('#b-volver').onclick = () => formEntrar();
  const f = $('#f-rec'); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault();
    if (f.n1.value !== f.n2.value) { $('#err').textContent = 'Las contraseñas nuevas no coinciden.'; return; }
    const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Comprobando…';
    try {
      const vieja = await C.recuperarPass(rec, f.c.value);
      M.cargar(await ST.leerLocal(vieja));
      C.setPassword(f.n1.value);   // la clave de recuperación anterior deja de valer
      await entrar(); await ST.guardarAhora({ forzarCopia: true });
      toast('Contraseña cambiada. Crea ahora una clave de recuperación nueva.', 6000);
      ACCIONES.crearRecuperacion();
    } catch (err) { $('#err').textContent = err.message === 'codigo' ? 'La clave de recuperación no es correcta.' : err.message; btn.disabled = false; btn.textContent = 'Recuperar y cambiar la contraseña'; }
  };
}

function formBienvenida() {
  $('#bloqueo-sub').textContent = 'Bienvenido. Elige cómo empezar en este dispositivo.';
  const otro = ST.esPC
    ? `<button type="button" class="btn sec ancho" id="b-otro">📂 Conectar carpeta de OneDrive</button>`
    : `<button type="button" class="btn sec ancho" id="b-otro">📂 Abrir cuaderno.txt de OneDrive</button>`;
  $('#bloqueo-cuerpo').innerHTML = `
    <form id="f-nuevo">
      <label class="campo">Contraseña del cuaderno</label>
      <input type="password" name="p1" required minlength="8" autocomplete="new-password" placeholder="Mínimo 8 caracteres">
      <label class="campo">Repítela</label>
      <input type="password" name="p2" required minlength="8" autocomplete="new-password">
      <p class="muted small">⚠️ Cifra todos los datos. <b>Si la olvidas no se pueden recuperar.</b> Usa la misma en el PC y en el móvil.</p>
      <div class="err" id="err"></div>
      <button class="btn ancho" value="nuevo">Empezar de cero</button>
      <div class="sep">— ¿Ya usas el cuaderno en otro dispositivo? —</div>
      ${otro}
      <p class="muted small">Escribe tu contraseña de siempre en el <b>primer campo</b> (no hace falta repetirla) y pulsa este botón.</p>
    </form>`;
  const f = $('#f-nuevo');
  f.onsubmit = async e => {
    e.preventDefault();
    if (f.p1.value !== f.p2.value) { $('#err').textContent = 'Las contraseñas no coinciden.'; return; }
    C.setPassword(f.p1.value); M.reset(); await entrar();
  };
  $('#b-otro').onclick = async () => {
    const p = f.p1.value;
    if (p.length < 8) { $('#err').textContent = 'Escribe primero tu contraseña (arriba).'; return; }
    C.setPassword(p); M.reset();
    try {
      if (ST.esPC) {
        if (!(await ST.elegirCarpeta())) return;
        const n = await ST.traerDeCarpeta();
        if (!n) { $('#err').textContent = 'En esa carpeta no hay datos del cuaderno (datos/cuaderno.txt).'; return; }
      } else {
        const file = await elegirArchivo(); if (!file) return;
        const r = await ST.importarArchivo(file, async () => null);
        if (!r) { $('#err').textContent = 'Contraseña incorrecta para ese archivo.'; return; }
        await ST.marcarEnviado();
      }
      await entrar();
    } catch (err) { C.clearPassword(); $('#err').textContent = err.message === 'contraseña' ? 'Contraseña incorrecta para ese archivo.' : err.message; }
  };
}

async function entrar() {
  $('#bloqueo').classList.add('hidden'); $('#app').classList.remove('hidden');
  cursoId = (await kvGet('cursoActivo')) || M.cursoDeFecha();
  if (!M.get('cursos', cursoId)) { const c = M.all('cursos').sort((a, b) => b.id.localeCompare(a.id))[0]; if (c) cursoId = c.id; }
  if (ST.esPC && ST.estado.permiso === 'granted') await traerPC(false);
  await ST.guardarAhora();
  ultimaActividad = Date.now();
  router();
}

async function traerPC(avisar = true) {
  try {
    const n = await ST.traerDeCarpeta(pedirPass);
    if (n) { await ST.guardarAhora(); router(); }
    if (avisar || n) toast(n ? `Incorporados ${n} cambios desde OneDrive.` : 'Todo al día.');
  } catch (e) { toast('No se pudo leer OneDrive: ' + e.message, 5000); }
}

// ---------- bloqueo automático ----------
let ultimaActividad = Date.now(), ocultoDesde = null;
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { ultimaActividad = Date.now(); }, { passive: true }));
setInterval(() => { if (C.unlocked() && Date.now() - ultimaActividad > ajustes.bloqueoMin * 60000) bloquear('Bloqueado por inactividad.'); }, 20000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { ocultoDesde = Date.now(); if (C.unlocked() && ST.hayPendiente()) ST.guardarAhora(); }
  else if (ocultoDesde && C.unlocked() && Date.now() - ocultoDesde > ajustes.bloqueoMin * 60000) bloquear('Bloqueado por inactividad.');
  // al volver al PC, trae lo que haya subido el móvil mientras tanto
  else if (C.unlocked() && ST.esPC && ST.estado.permiso === 'granted') traerPC(false);
});
addEventListener('pagehide', () => { if (C.unlocked() && ST.hayPendiente()) ST.guardarAhora(); });
async function bloquear(msg) { if (ST.hayPendiente()) await ST.guardarAhora(); $('#modal').open && $('#modal').close(); pantallaBloqueo(msg); }

// ======================================================================
// Estado de guardado (pastilla de la cabecera)
// ======================================================================
function infoEstado() {
  const e = ST.estado;
  if (e.error) return { cls: 'ko', txt: '✕ Error al guardar', ir: 'ajustes' };
  if (ST.esPC) {
    if (e.permiso === 'sin-carpeta') return { cls: 'warn', txt: '⚠ OneDrive sin conectar', ir: 'ajustes' };
    if (e.permiso !== 'granted') return { cls: 'warn', txt: '⚠ Reconectar OneDrive', ir: 'reconectar' };
    return { cls: 'ok', txt: `✓ OneDrive ${e.ultimoGuardado ? horaMin(e.ultimoGuardado) : ''}`, ir: 'ajustes' };
  }
  if (e.pendienteEnviar) return { cls: 'warn', txt: '↑ Cambios sin enviar', ir: 'ajustes' };
  return { cls: 'ok', txt: '✓ Guardado en el móvil', ir: 'ajustes' };
}
function pintarEstado() {
  const b = $('#estado'); if (!b) return;
  const i = infoEstado(); b.className = i.cls; b.textContent = i.txt; b.dataset.ir = i.ir;
}
ST.onEstado(pintarEstado);
// El PC fusionó cambios que el móvil subió mientras estaba abierto (antes de guardar encima)
ST.onEstado(() => { if (ST.fusionesFuera.n) { const n = ST.fusionesFuera.n; ST.fusionesFuera.n = 0; toast(`Incorporados ${n} cambios que llegaron de OneDrive (móvil) antes de guardar.`, 5000); if (!document.querySelector('#modal')?.open) pintar(); } });
M.onChange(() => { ST.programarGuardado(); });

const vistaActual = () => (location.hash.slice(1) || 'hoy').split('/')[0];
const cabecera = (titulo, extra = '', atras = '') => `
  <div class="cabecera">
    ${atras ? `<a class="icono" href="${atras}" title="Volver">←</a>` : '<img class="logo-cab" src="img/logo-ms.png" alt="">'}
    <h1>${titulo}</h1>
    <div class="der">${extra}${AYUDA[vistaActual()] ? `<button class="btn mini sec no-imprimir ayuda" data-act="ayuda" title="Guía rápida de esta pantalla">?</button>` : ""}<button class="btn mini sec no-imprimir descarga" data-act="imprimir" title="Descargar en PDF (destino «Guardar como PDF») o imprimir">⬇ PDF</button><button class="btn mini sec no-imprimir descarga" data-act="excel" title="Descargar las tablas de esta pantalla en Excel (.xlsx)">⬇ Excel</button><button id="estado"></button></div>
  </div>`;

// Imprimir o guardar como PDF cualquier pantalla (en el diálogo: destino «Guardar como PDF»).
function imprimir(horizontal = !!document.querySelector('#vista .aula, #vista .tabla.acta, #vista .tabla.notas')) {
  let st = document.getElementById('estilo-pagina');
  if (!st) { st = document.createElement('style'); st.id = 'estilo-pagina'; document.head.appendChild(st); }
  st.textContent = `@page { size: A4 ${horizontal ? 'landscape' : 'portrait'}; margin: 12mm; }`;
  document.querySelectorAll('#vista details').forEach(d => { d.dataset.abierto = d.open; d.open = true; });
  const antes = document.title; document.title = ($('#vista h1')?.innerText || 'Cuaderno').replace(/[\\/:*?"<>|]/g, '-') + ' · ' + M.iso(new Date());
  window.print();
  document.title = antes;
  document.querySelectorAll('#vista details').forEach(d => { d.open = d.dataset.abierto === 'true'; });
}

// ======================================================================
// Router
// ======================================================================
const VISTAS = { hoy: vHoy, clases: vClases, clase: vClase, grupos: vGrupos, grupo: vGrupo, horario: vHorario, ajustes: vAjustes, lista: vLista, alumno: vAlumno, calificar: vCalificar, importar: vImportar };
const SECCION = { grupos: 'clases', clase: 'clases', lista: 'hoy', grupo: 'clases', alumno: 'clases', calificar: 'clases', importar: 'clases' };
function pintar() {
  if (!C.unlocked()) return;
  EV.fijarEscala(curso()?.escala);
  CAL.fijarCalendario(curso() || { id: cursoId });
  const [v, ...args] = (location.hash.slice(1) || 'hoy').split('/');
  const fn = VISTAS[v] || vHoy;
  const sec = SECCION[v] || v;
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === sec));
  $('#nav a[data-v="tutoria"]')?.classList.toggle('hidden', !gruposCurso().some(g => g.tutoria) || ocultoRev());
  $('#vista').innerHTML = ocultoRev() && /^tut/.test(v) ? cabecera('Tutoría') + '<div class="card vacio">👁 Oculto en el modo revisión: datos confidenciales de tutoría.</div>' : fn(...args.map(decodeURIComponent));
  pintarEstado();
  etiquetarIconos($('#vista'));
}
// Accesibilidad: un botón o enlace que solo muestra un icono o una letra se lee con su «title»
const SOLO_ICONO = /^[^\p{L}]*\p{L}?[^\p{L}]*$/u;   // como mucho una letra: «F», «⚠️», «◀», «✏️»
function etiquetarIconos(raiz) {
  for (const b of raiz.querySelectorAll('button[title]:not([aria-label]), a[title]:not([aria-label])'))
    if (SOLO_ICONO.test(b.textContent.trim())) b.setAttribute('aria-label', b.title);
}
function router() { pintar(); window.scrollTo(0, 0); }
addEventListener('hashchange', router);

// ---------- Buscador rápido de alumnos (menú lateral; en el móvil, arriba de Hoy). Tecla «/» para buscar ----------
const cajaBuscar = (extra = '') => `<div class="buscar no-imprimir ${extra}"><input type="search" class="buscar-in" placeholder="🔎 Buscar alumno…" autocomplete="off" aria-label="Buscar alumno"><div class="buscar-res hidden"></div></div>`;
function resultadosBuscar(q) {
  const t = EV.sinTildes(q); if (t.length < 2) return [];
  const gs = new Map(gruposCurso().map(g => [g.id, g])), pals = t.split(' ');
  return M.all('alumnos', a => gs.has(a.grupo)).filter(a => { const n = EV.sinTildes(`${a.nombre} ${a.apellidos}`); return pals.every(p => n.includes(p)); })
    .sort((a, b) => nombreAl(a).localeCompare(nombreAl(b), 'es')).slice(0, 8).map(a => ({ a, g: gs.get(a.grupo) }));
}
function pintarBuscar(inp) {
  const box = inp.nextElementSibling, rs = resultadosBuscar(inp.value);
  box.classList.toggle('hidden', EV.sinTildes(inp.value).length < 2);
  box.innerHTML = rs.length ? rs.map(x => `<div class="buscar-fila"><button type="button" class="buscar-it" data-ir="alumno/${encodeURIComponent(x.a.id)}">${h(nombreAl(x.a))}<small>${h(x.g.nombre)}${x.a.neae ? ' · NEAE' : ''}</small></button>${x.g.tutoria ? `<button type="button" class="buscar-tut" data-ir="tutalumno/${encodeURIComponent(x.a.id)}" title="Ficha de tutoría">🎓</button>` : ''}</div>`).join('')
    : '<div class="buscar-vacio">Sin resultados</div>';
}

// ---------- Modo revisión (solo lectura, para la inspección o un compañero) ----------
let ultAvisoRev = 0;
const avisoLectura = () => { if (Date.now() - ultAvisoRev > 1500) { ultAvisoRev = Date.now(); toast('👁 Modo revisión: no se guardan cambios.'); } };
const ocultoRev = () => !!revision?.ocultar;
function aplicarRevision() {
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
  revision = null; aplicarRevision(); router(); toast('Modo revisión desactivado.');
});
const cerrarBuscar = () => document.querySelectorAll('.buscar').forEach(b => { b.querySelector('.buscar-in').value = ''; b.querySelector('.buscar-res').classList.add('hidden'); });
document.addEventListener('input', e => { if (e.target.classList?.contains('buscar-in')) pintarBuscar(e.target); });
document.addEventListener('click', e => {
  const ir = e.target.closest?.('.buscar [data-ir]'); if (ir) { location.hash = ir.dataset.ir; cerrarBuscar(); return; }
  if (!e.target.closest?.('.buscar')) document.querySelectorAll('.buscar-res').forEach(r => r.classList.add('hidden'));
});
document.addEventListener('keydown', e => {
  if (e.target.classList?.contains('buscar-in')) {
    if (e.key === 'Enter') { const p = e.target.nextElementSibling.querySelector('[data-ir]'); if (p) { location.hash = p.dataset.ir; cerrarBuscar(); e.target.blur(); } }
    if (e.key === 'Escape') { cerrarBuscar(); e.target.blur(); }
    return;
  }
  if (e.key === '/' && !e.target.closest?.('input, textarea, select, [contenteditable]') && C.unlocked()) {
    const inp = [...document.querySelectorAll('.buscar-in')].find(i => i.offsetParent); if (inp) { e.preventDefault(); inp.focus(); }
  }
});

// Acciones por delegación (data-act)
$('#vista').addEventListener('click', async e => {
  const b = e.target.closest('[data-act], #estado, [data-href]');
  if (!b) return;
  if (b.id === 'estado') { if (b.dataset.ir === 'reconectar') { if (await ST.reconectar()) { await traerPC(false); await ST.guardarAhora(); } router(); } else location.hash = 'ajustes'; return; }
  if (b.dataset.href) { location.hash = b.dataset.href; return; }
  const fn = ACCIONES[b.dataset.act];
  if (fn) await fn(b.dataset, b);
});

// ======================================================================
// Datos derivados
// ======================================================================
const curso = () => M.get('cursos', cursoId);
const clasesCurso = () => M.all('clases', c => c.curso === cursoId).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const gruposCurso = () => M.all('grupos', g => g.curso === cursoId).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const alumnosDe = gid => M.all('alumnos', a => a.grupo === gid).sort((a, b) => (a.apellidos + a.nombre).localeCompare(b.apellidos + b.nombre, 'es'));
const colorClase = cl => M.get('materias', cl?.materia)?.color || '#9aa5b5';
const sesionesDe = cid => M.all('sesiones', s => s.clase === cid).sort((a, b) => (b.fecha + String(b.franja).padStart(2, '0')).localeCompare(a.fecha + String(a.franja).padStart(2, '0')));
function ultimaSesion(cid, fecha, franja) {
  return sesionesDe(cid).find(s => (s.fecha < fecha || (s.fecha === fecha && Number(s.franja) < Number(franja))) && (s.hecho || s.pendiente));
}
const franjaInfo = n => curso()?.franjas?.find(f => String(f.n) === String(n));

// ---------- Fase 2: asistencia, marcas y tareas ----------
const ESTADOS = { F: { txt: 'Falta', cls: 'f' }, R: { txt: 'Retraso', cls: 'r' }, J: { txt: 'Justificada', cls: 'j' } };
const MARCAS = { '+': { txt: 'Positivo', ico: '👍' }, '-': { txt: 'Negativo', ico: '👎' }, T: { txt: 'Sin tarea', ico: '📕' }, M: { txt: 'Sin material', ico: '🎒' } };
const nombreAl = a => `${a.apellidos ? a.apellidos + ', ' : ''}${a.nombre}`;
// noCursa: clases que el alumno NO cursa (p. ej. de tu tutoria pero sin tu materia): solo salen en el grupo y en tutoria.
const cursa = (a, cl) => !(a.noCursa || []).includes(cl.id);
const alumnosClase = cl => cl.grupos.flatMap(g => alumnosDe(g).filter(a => cursa(a, cl)).map(a => ({ ...a, g: M.get('grupos', g)?.nombre })))
  .sort((a, b) => (a.apellidos + a.nombre).localeCompare(b.apellidos + b.nombre, 'es'));
// Color de cada grupo en clases con varios (Arte: 2.º D azul, 2.º E verde)
const PALETA_GRUPO = ['#2f7fd8', '#2a9d5c', '#d9822b', '#8e5bc8', '#c94b6d'];
function colorGrupo(gid) {
  const g = M.get('grupos', gid); if (g?.color) return g.color;
  const l = (g?.nombre || '').trim().slice(-1).toUpperCase();
  return l === 'D' ? PALETA_GRUPO[0] : l === 'E' ? PALETA_GRUPO[1] : PALETA_GRUPO[(l.charCodeAt(0) || 0) % PALETA_GRUPO.length];
}
const letraGrupo = gid => (M.get('grupos', gid)?.nombre || '').trim().split(/\s+/).pop();
const gTag = (a, si) => si ? `<span class="g-chip" style="--gc:${colorGrupo(a.grupo)}" title="${h(M.get('grupos', a.grupo)?.nombre)}">${h(letraGrupo(a.grupo))}</span>` : '';
const verColores = cl => cl.grupos.length > 1 && !grupoSel[cl.id];
const buscarSesion =(clase, fecha, franja) => M.all('sesiones', s => s.clase === clase && s.fecha === fecha && String(s.franja ?? '') === String(franja ?? ''))[0];
const clasesDeAlumno = a => clasesCurso().filter(c => c.grupos.includes(a.grupo) && cursa(a, c));
function statsAlumno(alId, claseId) {
  const st = { F: 0, R: 0, J: 0, '+': 0, '-': 0, T: 0, M: 0, sesiones: 0 };
  for (const s of M.all('sesiones', s => s.clase === claseId)) {
    if (!s.asis && !s.marcas) continue;
    st.sesiones++;
    const e = s.asis?.[alId]; if (e) st[e]++;
    for (const m of s.marcas?.[alId] || []) st[m]++;
  }
  return st;
}
function resumenAsis(s, al) {
  if (!s?.asis) return '';
  const n = { F: 0, R: 0, J: 0 };
  for (const a of al) { const e = s.asis[a.id]; if (e) n[e]++; }
  const p = (k, s, pl) => `${k} ${k === 1 ? s : pl}`;
  return `${p(al.length - n.F - n.J, 'presente', 'presentes')} · ${p(n.F, 'falta', 'faltas')} · ${p(n.R, 'retraso', 'retrasos')}${n.J ? ` · ${p(n.J, 'justificada', 'justificadas')}` : ''}`;
}
const tareasPara = (clase, fecha) => M.all('tareas', t => t.clase === clase && t.entrega === fecha);
// Próximo día (después de 'fecha') en que hay clase con este grupo, según el horario.
function siguienteClase(clase, fecha) {
  const dias = new Set(M.all('horario', x => x.curso === cursoId && x.clase === clase).map(x => x.dia));
  if (!dias.size) return '';
  const d = M.deIso(fecha);
  for (let i = 1; i <= 21; i++) { const n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i); if (dias.has(M.DIAS[n.getDay()]) && !esNoLectivo(M.iso(n))) return M.iso(n); }
  return '';
}
// Días no lectivos: calendario escolar oficial de CyL + los añadidos a mano.
const esNoLectivo = f => !!CAL.noLectivo(f);

// ======================================================================
// Vista: HOY
// ======================================================================
// Avisos de otros módulos en la pantalla Hoy (reuniones, tutoría…)
const AVISOS_HOY = [];
function avisos() {
  const out = [], e = ST.estado;
  if (ST.esPC && e.permiso === 'sin-carpeta') out.push(`<div class="aviso"><span>💾 Conecta la carpeta de OneDrive para guardar ahí tus datos y las copias automáticas.</span><button class="btn mini" data-act="conectar">Conectar</button></div>`);
  if (ST.esPC && e.permiso === 'prompt') out.push(`<div class="aviso"><span>🔐 Edge pide confirmar el acceso a la carpeta de OneDrive.</span><button class="btn mini" data-act="reconectar">Permitir</button></div>`);
  if (!C.tieneRecuperacion() && !revision) out.push(`<div class="aviso"><span>🔑 Crea tu <b>clave de recuperación</b>: si olvidas la contraseña, es la única forma de abrir tus datos.</span><button class="btn mini" data-act="crearRecuperacion">Crear</button></div>`);
  if (!ST.esPC && e.pendienteEnviar) out.push(`<div class="aviso"><span>↑ Tienes cambios sin enviar a OneDrive. Comprueba que la app OneDrive tiene activa la cuenta de <b>Educacyl</b>.</span><button class="btn mini" data-act="enviar">Enviar</button></div>`);
  if (e.error) out.push(`<div class="aviso ko"><span>✕ ${h(e.error)}</span></div>`);
  const dDesc = ajustes.ultimaDescarga ? Math.floor((Date.now() - M.deIso(ajustes.ultimaDescarga)) / 864e5) : null;
  if (curso() && !revision && (dDesc == null || dDesc >= 30)) out.push(`<div class="aviso info"><span>🗄️ ${dDesc == null ? 'Aún no has guardado' : 'Hace ' + dDesc + ' días que no guardas'} una copia cifrada fuera de OneDrive (pendrive o disco). Conviene hacerlo una vez al mes.</span><button class="btn mini" data-act="descargar">⬇ Copia cifrada</button></div>`);
  const sinAl = gruposCurso().filter(g => !alumnosDe(g.id).length);
  if (curso() && sinAl.length) out.push(`<div class="aviso info"><span>👥 ${sinAl.length === 1 ? 'Un grupo no tiene' : sinAl.length + ' grupos no tienen'} alumnado: ${sinAl.map(g => h(g.nombre)).join(', ')}.</span><button class="btn mini sec" data-href="grupos">Ver grupos</button></div>`);
  return out.join('');
}

function vSinHorario() {
  return cabecera('Empezar') + avisos() + `
    <div class="card">
      <h2>Configura el curso ${h(cursoId)}</h2>
      <p class="muted">Carga tu horario: crea automáticamente tus materias, grupos y clases.</p>
      <div class="fila" style="flex-wrap:wrap">
        ${ST.esPC && ST.estado.permiso === 'granted' ? `<button class="btn" data-act="horarioCarpeta">📂 Cargar horario de la carpeta (config/)</button>` : ''}
        <button class="btn sec" data-act="horarioArchivo">📄 Importar archivo de horario</button>
        ${!ST.esPC ? `<button class="btn sec" data-act="traerMovil">⬇ Traer datos del PC (OneDrive)</button>` : ''}
      </div>
    </div>`;
}

function vHoy() {
  if (!curso()) return vSinHorario();
  const d = fechaVista, f = M.iso(d), dia = M.DIAS[d.getDay()];
  const esHoy = f === M.iso(new Date());
  const ahora = horaMin(new Date());
  const entradas = M.all('horario', x => x.curso === cursoId && x.dia === dia).sort((a, b) => a.franja - b.franja);
  const nav = `<div class="dia-nav"><button class="icono" data-act="dia" data-d="-1" title="Día anterior">◀</button>
    ${esHoy ? '' : '<button class="btn mini sec" data-act="dia" data-d="0">Hoy</button>'}
    <button class="icono" data-act="dia" data-d="1" title="Día siguiente">▶</button></div>`;
  let html = cajaBuscar('solo-movil') + cabecera(fechaLarga(d), nav + `<a class="btn mini sec no-imprimir" href="#stilus" title="Parte de faltas e importación de Stilus">🔄 Stilus</a><a class="btn mini sec no-imprimir" href="#seguimiento" title="Programado frente a real, avisos e histórico">📈 Seguimiento</a>`) + avisos() + AVISOS_HOY.map(fn => { try { return fn(f) || ''; } catch (e) { return ''; } }).join('');
  const nlHoy = CAL.noLectivo(f);
  if (nlHoy && entradas.length) return html + `<div class="card vacio">🎉 Día no lectivo: <b>${h(nlHoy)}</b>.<br><span class="muted small">Calendario escolar del curso ${h(cursoId)}${CAL.PROVISIONAL ? ' (provisional: revísalo en Ajustes)' : ''}.</span><br><br><button class="btn sec" data-act="dia" data-d="1">Ir al siguiente día ▶</button></div>`;
  if (!entradas.length) return html + `<div class="card vacio">🌤️ No tienes clases este día.<br><br><button class="btn sec" data-act="dia" data-d="1">Ir al siguiente día lectivo ▶</button></div>`;

  let siguienteMarcada = false;
  const ultimaFranja = entradas[entradas.length - 1].franja;
  for (const fr of curso().franjas) {
    if (fr.n === 'recreo') { if (entradas.some(e => e.franja < 4) && entradas.some(e => e.franja >= 4)) html += `<div class="franja"><div></div><div class="recreo">Recreo · ${fr.inicio}</div></div>`; continue; }
    if (fr.n > ultimaFranja) break;
    const e = entradas.find(x => x.franja === fr.n);
    if (!e) continue;
    let marca = '';
    if (esHoy && ahora >= fr.inicio && ahora < fr.fin) marca = 'ahora';
    else if (esHoy && ahora < fr.inicio && !siguienteMarcada) { marca = 'siguiente'; siguienteMarcada = true; }
    html += `<div class="franja"><div class="hora"><b>${fr.inicio}</b>${fr.fin}</div>${e.tipo === 'clase' ? tarjetaClase(e, fr, f, marca) : tarjetaOtra(e, fr, f, marca)}</div>`;
  }
  return html;
}

function tarjetaClase(e, fr, f, marca) {
  const cl = M.get('clases', e.clase); if (!cl) return '<div class="sesion">Clase no encontrada</div>';
  const hoy = buscarSesion(cl.id, f, fr.n);
  const prev = ultimaSesion(cl.id, f, fr.n);
  const al = alumnosClase(cl), nAl = al.length;
  const entregas = tareasPara(cl.id, f);
  return `<div class="sesion ${marca === 'ahora' ? 'ahora' : ''}" style="--c:${colorClase(cl)}">
    <div class="tit">
      <h3>${h(cl.nombre)}</h3><span class="chip">${h(e.aula || cl.aula)}</span><span class="chip">${nAl} al.</span>
      ${marca === 'ahora' ? '<span class="badge-ahora">AHORA</span>' : marca === 'siguiente' ? '<span class="chip">Siguiente</span>' : ''}
      <div class="der"><button class="btn mini ${hoy?.asis ? 'sec' : ''}" data-href="lista/${encodeURIComponent(cl.id)}/${f}/${fr.n}">🙋 Lista</button>
      <button class="btn mini ${hoy?.hecho ? 'sec' : ''}" data-act="sesion" data-clase="${cl.id}" data-fecha="${f}" data-franja="${fr.n}">${hoy?.hecho ? '✏️ Editar' : '✏️ Anotar'}</button>
      <button class="icono" data-href="clase/${encodeURIComponent(cl.id)}" title="Abrir clase">›</button></div>
    </div>
    <div class="recuerdo">
      ${(() => { const cu = CU.curriculoDe(cl.materia), a = CU.avanceDe(cl.id); const u = cu?.unidades?.find(x => x.n === a.actual); return u ? `<div class="small">📚 <b>UD ${u.n}</b> · ${h(u.titulo)}</div>` : ''; })()}
      ${entregas.map(t => `<div class="pend"><b>📌 Entregan hoy:</b> ${br(t.texto)}</div>`).join('')}
      ${hoy?.asis ? `<div class="muted small">🙋 ${resumenAsis(hoy, al)}</div>` : ''}
      ${prev ? `${prev.hecho ? `<div><b>La última vez (${fechaCorta(prev.fecha)}):</b> ${br(prev.hecho)}</div>` : ''}${prev.pendiente ? `<div class="pend"><b>Pendiente:</b> ${br(prev.pendiente)}</div>` : ''}`
             : '<div class="muted">Aún no hay sesiones anotadas en esta clase.</div>'}
      ${hoy?.hecho ? `<div class="hecho-hoy"><b>Hoy:</b> ${br(hoy.hecho)}</div>` : ''}
    </div>
  </div>`;
}

function tarjetaOtra(e, fr, f) {
  const nota = M.all('notas', n => n.fecha === f && String(n.franja) === String(fr.n))[0];
  return `<div class="sesion otra">
    <div class="tit"><h3>${e.otra === 'GUARDIA' ? '🛡️' : '🗣️'} ${h(e.nombre)}</h3>
      <div class="der"><button class="btn mini sec" data-act="nota" data-fecha="${f}" data-franja="${fr.n}" data-tipo="${h(e.otra)}" data-nombre="${h(e.nombre)}">📝 ${nota ? 'Editar nota' : 'Nota'}</button></div></div>
    ${nota?.texto ? `<div class="recuerdo"><div>${br(nota.texto)}</div></div>` : ''}
  </div>`;
}

// ======================================================================
// Vista: CLASES
// ======================================================================
function vClases() {
  if (!curso()) return vSinHorario();
  const cs = clasesCurso();
  // grupos sin ninguna clase mía (p. ej., una tutoría en la que no doy materia): también se ven aquí
  const sueltos = gruposCurso().filter(g => !cs.some(c => c.grupos.includes(g.id)));
  return cabecera('Mis clases', `<button class="btn mini" data-act="editarClase">+ Nueva clase</button>`) + `<div class="rejilla">${cs.map(cl => {
    const m = M.get('materias', cl.materia), ses = sesionesDe(cl.id), nAl = cl.grupos.reduce((n, g) => n + alumnosDe(g).length, 0);
    const tut = cl.grupos.some(g => M.get('grupos', g)?.tutoria);
    return `<div class="card clase-card" style="--c:${colorClase(cl)}" data-href="clase/${encodeURIComponent(cl.id)}">
      <h3>${h(cl.nombre)} ${tut ? '<span class="chip tutor">Tutoría</span>' : ''}</h3>
      <div class="muted small">${[m?.etapa, m?.horas ? m.horas + ' h/semana' : '', m?.decreto ? 'Decreto ' + m.decreto : ''].filter(Boolean).map(h).join(' · ')}</div>
      <div class="fila small" style="margin-top:10px"><span>👥 ${nAl} alumnos</span><span>📝 ${ses.length} sesiones</span></div>
      <div class="muted small" style="margin-top:6px">${ses[0] ? 'Última: ' + fechaCorta(ses[0].fecha) : 'Sin sesiones aún'}</div>
    </div>`;
  }).join('')}${sueltos.map(g => `<div class="card clase-card" data-href="grupo/${encodeURIComponent(g.id)}">
      <h3>${h(g.nombre)} ${g.tutoria ? '<span class="chip tutor">Tutoría</span>' : ''}</h3>
      <div class="muted small">Grupo sin clase tuya</div><div class="small" style="margin-top:10px">👥 ${alumnosDe(g.id).length} alumnos</div></div>`).join('')}</div>
    <p class="muted small">Cada clase es una materia con su grupo (o varios, como Arte D+E). El alumnado se edita en la clase › 👥 Alumnado. «+ Nueva clase» crea también el grupo y sus horas en el horario.</p>` + pendTarjeta();
}

// Diario agrupado por meses: el más reciente abierto, los demás plegados
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function porMes(ses, fila) {
  const g = new Map(); for (const s of ses) { const k = s.fecha.slice(0, 7); if (!g.has(k)) g.set(k, []); g.get(k).push(s); }
  return [...g.entries()].map(([k, xs], i) => `<details class="diario-mes" ${i === 0 ? 'open' : ''}><summary><b>${MESES[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}</b> <span class="muted small">· ${xs.length} ${xs.length === 1 ? 'sesión' : 'sesiones'}</span></summary>${xs.map(fila).join('')}</details>`).join('');
}
function vClase(id) {
  const cl = M.get('clases', id); if (!cl) return cabecera('Clase no encontrada', '', '#clases');
  const TABS = { diario: '📝 Diario', alumnado: '👥 Alumnado', resumen: '📊 Asistencia y actitud', ...(TABS_EXTRA_CLASE || {}) };
  if (!TABS[tabClase]) tabClase = 'diario';
  const tabs = `<div class="tabs">${Object.entries(TABS).map(([k, t]) => `<button data-act="tab" data-t="${k}" class="${tabClase === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const varios = cl.grupos.length > 1 && !grupoSel[cl.id];
  const al = alumnosVista(cl);
  const selGrupo = cl.grupos.length > 1 && tabClase !== 'diario' ? `<div class="tabs mini" style="margin:-4px 0 10px">${[['', 'Todos (' + cl.grupos.map(g => M.get('grupos', g)?.nombre.replace(/^.*?(\S+)$/, '$1')).join('+') + ')'], ...cl.grupos.map(g => [g, M.get('grupos', g)?.nombre])].map(([g, t]) => `<button class="${(grupoSel[cl.id] || '') === g ? 'on' : ''}" data-act="grupoVer" data-clase="${cl.id}" data-g="${g}">${h(t)}</button>`).join('')}</div>` : '';
  let cuerpo = '';
  if (tabClase === 'diario') {
    const ses = sesionesDe(cl.id);
    cuerpo = `<div class="card"><div class="fila"><h2>Diario de clase</h2><button class="btn mini no" data-act="sesion" data-clase="${cl.id}" data-fecha="${M.iso(new Date())}" data-franja="">+ Anotar sesión</button></div>
      ${ses.length ? porMes(ses, s => {
        const t = s.tareaId ? M.get('tareas', s.tareaId) : null;
        return `<div class="diario-item">
        <div class="fila"><span class="fecha">${fechaCorta(s.fecha)}${s.franja ? ' · ' + (franjaInfo(s.franja)?.inicio || '') : ''}</span>
        ${s.franja ? `<button class="btn mini sec no" data-href="lista/${encodeURIComponent(cl.id)}/${s.fecha}/${s.franja}">🙋 Lista</button>` : ''}
        <button class="icono no" data-act="sesion" data-clase="${cl.id}" data-fecha="${s.fecha}" data-franja="${s.franja ?? ''}" data-id="${s.id}" title="Editar">✏️</button></div>
        ${s.hecho ? `<div><b>Dado:</b> ${br(s.hecho)}</div>` : ''}
        ${s.pendiente ? `<div><b>Pendiente:</b> ${br(s.pendiente)}</div>` : ''}
        ${t ? `<div><b>📌 Tarea</b> (para el ${fechaCorta(t.entrega)}): ${br(t.texto)}</div>` : ''}
        ${s.obs ? `<div class="muted"><b>Observaciones:</b> ${br(s.obs)}</div>` : ''}
        ${s.asis ? `<div class="muted small">🙋 ${resumenAsis(s, al)}</div>` : ''}
      </div>`; }) : '<div class="vacio">Todavía no hay sesiones anotadas.</div>'}</div>`;
  } else if (tabClase === 'alumnado') {
    cuerpo = `<div class="card"><div class="fila"><h2>Alumnado (${al.length})</h2>${cl.grupos.map(g => `<button class="btn mini sec no" data-href="grupo/${encodeURIComponent(g)}">Editar ${h(M.get('grupos', g)?.nombre)}</button>`).join('')}</div>
      ${al.length ? `<ul class="lista">${al.map((a, i) => `<li class="enlace" data-href="alumno/${encodeURIComponent(a.id)}"><span class="num">${i + 1}</span><span class="nom">${gTag(a, varios)}${h(nombreAl(a))}</span>${a.neae ? '<span class="chip tutor">NEAE</span>' : ''}<span class="muted">›</span></li>`).join('')}</ul>` : '<div class="vacio">Sin alumnado. Añádelo desde el grupo.</div>'}</div>`;
  } else if (tabClase === 'resumen') {
    const filas = al.map(a => ({ a, st: statsAlumno(a.id, cl.id) }));
    const nSes = M.all('sesiones', s => s.clase === cl.id && (s.asis || s.marcas)).length;
    cuerpo = `<div class="card" style="overflow-x:auto"><h2>Asistencia y actitud · ${nSes} sesiones con lista</h2>
      ${al.length ? `<table class="tabla"><thead><tr><th>Alumno/a</th><th title="Faltas">F</th><th title="Retrasos">R</th><th title="Justificadas">J</th><th title="Positivos">👍</th><th title="Negativos">👎</th><th title="Sin tarea">📕</th><th title="Sin material">🎒</th><th>% asist.</th></tr></thead><tbody>
      ${filas.map(({ a, st }) => { const pct = nSes ? Math.round(100 * (nSes - st.F) / nSes) : null;
        return `<tr data-href="alumno/${encodeURIComponent(a.id)}" class="enlace"><td>${gTag(a, varios)}${h(nombreAl(a))}</td>
        <td class="${st.F ? 'n-f' : ''}">${st.F || ''}</td><td class="${st.R ? 'n-r' : ''}">${st.R || ''}</td><td>${st.J || ''}</td><td>${st['+'] || ''}</td><td class="${st['-'] ? 'n-f' : ''}">${st['-'] || ''}</td><td>${st.T || ''}</td><td>${st.M || ''}</td>
        <td class="${pct !== null && pct < 85 ? 'n-f' : ''}">${pct === null ? '—' : pct + ' %'}</td></tr>`; }).join('')}</tbody></table>` : '<div class="vacio">Sin alumnado.</div>'}
      <p class="muted small">En rojo: asistencia por debajo del 85 %. Toca un nombre para ver su ficha.</p></div>`;
    if (nSes) {
      const todos = alumnosClase(cl), conj = cl.grupos.length > 1 ? [...cl.grupos.map(g => [M.get('grupos', g)?.nombre, todos.filter(a => a.grupo === g)]), ['Ambos juntos', todos]] : [[cl.nombre, todos]];
      cuerpo += `<div class="card" style="overflow-x:auto"><h2>📈 Estadísticas de asistencia</h2><table class="tabla"><thead><tr><th class="izq"></th><th>Alumnos</th><th>Faltas</th><th>Retrasos</th><th>% asistencia</th><th>Bajo 85 %</th><th>👍</th><th>👎</th></tr></thead><tbody>
        ${conj.filter(([, a]) => a.length).map(([n, a]) => { const st = a.map(x => statsAlumno(x.id, cl.id)), F = st.reduce((s, x) => s + x.F, 0);
          return `<tr><td><b>${h(n)}</b></td><td>${a.length}</td><td>${F}</td><td>${st.reduce((s, x) => s + x.R, 0)}</td><td><b>${Math.round(100 * (1 - F / (nSes * a.length)))} %</b></td><td>${st.filter(x => (nSes - x.F) / nSes < 0.85).length}</td><td>${st.reduce((s, x) => s + (x['+'] || 0), 0)}</td><td>${st.reduce((s, x) => s + (x['-'] || 0), 0)}</td></tr>`; }).join('')}</tbody></table></div>`;
    }
  } else if (TABS_EXTRA_CLASE?.[tabClase]) {
    cuerpo = RENDER_EXTRA_CLASE[tabClase](cl);
  }
  const gsCl = cl.grupos.map(g => M.get('grupos', g)).filter(Boolean), esTut = gsCl.some(g => g.tutoria);
  const botonesCl = `<button class="btn mini ${esTut ? '' : 'sec'}" data-act="claseTutoria" data-id="${cl.id}" title="Marca o quita este grupo como tu tutoría">${esTut ? '★ Mi tutoría' : '☆ Marcar tutoría'}</button><button class="btn mini sec" data-act="editarClase" data-id="${cl.id}">✏️ Editar clase</button>${cl.tutoriaLectiva ? '' : `<button class="btn mini sec" data-href="dossier/${encodeURIComponent(cl.id)}" title="Programación, criterios, pruebas, resultados, asistencia y diversidad en un documento">📁 Dossier</button>`}`;
  return cabecera(`${h(cl.nombre)}${esTut ? ' <span class="chip tutor">Tutoría</span>' : ''}`, botonesCl, '#clases') + tabs + selGrupo + cuerpo;
}
// Clases con varios grupos (Arte 2.º D + 2.º E): ver uno o todos
const grupoSel = {};
const alumnosVista = cl => { const g = grupoSel[cl.id]; return g ? alumnosClase(cl).filter(a => a.grupo === g) : alumnosClase(cl); };

// Estadísticas de un conjunto de notas
function estadNotas(notas) {
  const v = notas.filter(n => n != null);
  if (!v.length) return null;
  const media = v.reduce((a, b) => a + b, 0) / v.length, ap = v.filter(n => EV.aprueba(n)).length;
  const dist = { IN: 0, SU: 0, BI: 0, NT: 0, SB: 0 }; v.forEach(n => dist[EV.CALIF(n)]++);
  return { n: v.length, media, ap, pct: Math.round(100 * ap / v.length), dist, max: Math.max(...v), min: Math.min(...v) };
}
function tablaEstad(cl, notaDe) {
  const filas = [];
  const fila = (nombre, al) => { const s = estadNotas(al.map(notaDe)); if (!s) return;
    filas.push(`<tr><td><b>${h(nombre)}</b></td><td>${s.n}</td><td class="${clsNota(s.media)}"><b>${fmt(s.media)}</b></td><td>${s.ap} <span class="muted">(${s.pct} %)</span></td>
      ${Object.entries(s.dist).map(([k, x]) => `<td>${x || ''}</td>`).join('')}<td>${fmt(s.max)}</td><td>${fmt(s.min)}</td></tr>`); };
  const todos = alumnosClase(cl);
  if (cl.grupos.length > 1) { cl.grupos.forEach(g => fila(M.get('grupos', g)?.nombre, todos.filter(a => a.grupo === g))); fila('Ambos juntos', todos); }
  else fila(cl.nombre, todos);
  if (!filas.length) return '';
  return `<div class="card" style="overflow-x:auto"><h2>📈 Estadísticas</h2><table class="tabla"><thead><tr><th class="izq"></th><th title="Alumnado con nota">Con nota</th><th>Media</th><th>Aprobados</th><th>IN</th><th>SU</th><th>BI</th><th>NT</th><th>SB</th><th>Máx.</th><th>Mín.</th></tr></thead><tbody>${filas.join('')}</tbody></table></div>`;
}
// Las fases siguientes añaden pestañas a la clase aquí.
const TABS_EXTRA_CLASE = { notas: '🎯 Notas', prog: '📚 Programación' };
const RENDER_EXTRA_CLASE = { notas: vNotas, prog: vProgramacion };

// ---------- Fase 4: notas ----------
let evSel = 1;
const fmt = n => n == null ? '' : String(EV.r2(n)).replace('.', ',');
const clsNota = n => n == null ? '' : !EV.aprueba(n) ? 'n-f' : n >= EV.escala().SB ? 'n-sb' : '';
const copiaMovil = async () => { toast('Preparando la copia cifrada…'); return entregarArchivo(await ST.prepararCopia(), { titulo: '🗄️ Copia cifrada', ayuda: 'Guárdala fuera del móvil: <b>Compartir</b> y elige OneDrive (otra carpeta que no sea «datos»), Drive o correo; o <b>Descargar</b>. Solo se abre con tu contraseña.' }); };
// Entrega un archivo ya preparado: «Compartir» (OneDrive) o «Descargar», cada uno con su propio toque.
// Dos formas de descargar (blob y data:) porque algunos Android no guardan las descargas «blob:».
const integrado = () => /; wv\)|BingWeb|Bing\/|FBAN|FBAV|Instagram|OneDrive|Outlook/i.test(navigator.userAgent);
const navegador = () => { const u = navigator.userAgent; if (/BingWeb|Bing\//i.test(u)) return 'Bing'; if (integrado()) return 'un navegador integrado'; return /EdgA\//.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox\//.test(u) ? 'Firefox' : /OPR\//.test(u) ? 'Opera' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'otro'; };
async function entregarArchivo(file, { titulo, ayuda }) {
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
function celdaDecision(clId, ev, alId, info) {
  const c = EV.CALIF(info.nota), d = `data-act="decidir" data-clase="${h(clId)}" data-e="${ev}" data-al="${alId}"`;
  if (info.suspende) return `<td>${c} <button class="icono no-imprimir" ${d} title="Suspendido por decisión tuya (calculada ${fmt(info.calculada)})${info.motivo ? ': ' + h(info.motivo) : ''}. Pulsa para cambiarlo.">✋</button></td>`;
  if (info.nota != null && EV.aprueba(info.nota) && info.nota < 5) return `<td>${c} <button class="icono no-imprimir" ${d} title="Aprueba con ${fmt(info.nota)} por la escala (desde ${fmt(EV.escala().SU)}). Pulsa si decides suspender.">⚖️</button></td>`;
  return `<td>${c}</td>`;
}
function vNotas(cl) {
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
    <p class="small">Ponderación: ${tiposUsados.map(t => `${EV.TIPOS[t]} <b>${fmt(pesos[t] || 0)} %</b>`).join(' · ')}</p>
    ${pr.length ? `<table class="tabla notas"><thead><tr><th>Alumno/a</th>${colsP}${tiposUsados.map(t => `<th class="med">Media ${h(EV.TIPOS[t].split(' ')[0].toLowerCase())}</th>`).join('')}<th>Nota</th><th></th></tr></thead><tbody>${filas}</tbody></table>
    <p class="muted small">Toca el nombre de una prueba para calificar rápido. Si falta un instrumento, su peso se reparte entre los demás.</p>`
    : '<div class="vacio">No hay pruebas en esta evaluación. Crea una con <b>+ Prueba</b> o importa tu Excel.</div>'}</div>` + (pr.length ? estad : '');
}

function vCalificar(id) {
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

function fichaNotas(a) {
  const cls = clasesDeAlumno(a); if (!cls.some(cl => EV.pruebasDe(cl.id).length)) return '';
  return `<div class="card" style="overflow-x:auto"><h2>Notas</h2><table class="tabla"><thead><tr><th>Materia</th><th>1.ª</th><th>2.ª</th><th>3.ª</th><th>Final</th><th class="no-imprimir"></th></tr></thead><tbody>
    ${cls.map(cl => { const ns = [1, 2, 3].map(e => EV.notaEval(cl.id, e, a.id).nota), f = EV.notaFinal(cl.id, a.id);
      return `<tr><td><span class="punto" style="background:${colorClase(cl)}"></span>${h(M.get('materias', cl.materia)?.nombre)}</td>${ns.map(n => `<td class="${clsNota(n)}">${fmt(n)}</td>`).join('')}<td class="${clsNota(f)}"><b>${fmt(f)}</b> ${EV.CALIF(f)}</td><td class="no-imprimir">${EV.pruebasDe(cl.id).length ? `<button class="btn mini sec no" data-href="reclama/${encodeURIComponent(cl.id)}/${encodeURIComponent(a.id)}" title="Informe de calificación: cómo sale la nota, prueba a prueba y criterio a criterio">📄 Informe</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}

// ---------- Importar Excel (se procesa en este dispositivo) ----------
let IMP = null;
// Adivina la clase por el nombre del archivo (p. ej. «3º A_26-27.xlsx», «BAC_1º E…», «HART_…»).
function claseDeArchivo(nombre) {
  const n = EV.sinTildes(nombre), cls = clasesCurso();
  const por = re => cls.find(c => re.test(EV.sinTildes(c.id + ' ' + c.nombre)));
  if (/hart|arte/.test(n)) return por(/hart|arte/)?.id;
  if (/bac.*1|1º? ?e|hmc|contempor/.test(n)) return por(/hmc|contempor/)?.id;
  const m = n.match(/3\s*[ºo.]?\s*(?:eso\s*)?([a-e])(?![a-z])/); if (m) return por(new RegExp(`geh-3${m[1]}`))?.id;
  return '';
}
function vImportar() {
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
async function formRubrica(R) {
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
const finEv = ev => ev >= 3 ? CAL.FIN_LECTIVO.ESO : CAL.TRIM[ev - 1].fin;
const nomExamen = n => `EX. T${n}`;
async function examenesPlan(claseId) {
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

async function formPrueba(p) {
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
  tabClase = 'notas'; evSel = Number(r.ev);
  location.hash = 'calificar/' + encodeURIComponent(n.id); pintar();
}
function titulo(s) { return s.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Y)\b/g, w => w.toLowerCase()); }

// ---------- Fase 3: programación (unidades y criterios) ----------
const TRIM = { 1: '1.ª evaluación', 2: '2.ª evaluación', 3: '3.ª evaluación' };
function vProgramacion(cl) {
  const cur = CU.curriculoDe(cl.materia);
  if (!cur) return `<div class="card"><h2>📚 Programación</h2><div class="vacio">Aún no está cargada la programación de esta materia.<br>Ve a <b>Ajustes › Programaciones</b> y carga <b>config/curriculo_2026-27.json</b>.</div></div>`;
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
  return `<div class="card"><div class="fila"><h2>Unidades · ${nHechas}/${cur.unidades.length} dadas</h2><span class="chip">${pct} %</span></div>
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

// ======================================================================
// Vista: PASAR LISTA (una sesión)
// ======================================================================
let selLista = false;   // modo «varios a la vez» del pase de lista
function vLista(claseId, fecha, franja) {
  const cl = M.get('clases', claseId); if (!cl) return cabecera('Clase no encontrada', '', '#hoy');
  const s = buscarSesion(claseId, fecha, franja) || {};
  const al = [...alumnosClase(cl)].sort((x, y) => (x.noAcude ? 1 : 0) - (y.noAcude ? 1 : 0)), varios = cl.grupos.length > 1;
  const fr = franjaInfo(franja);
  // los que no acuden nunca: falta puesta aunque la lista aún no se haya guardado
  const estado = a => s.asis?.[a.id] ?? (a.noAcude && !(s.okNoAcude || []).includes(a.id) ? 'F' : '');
  const filas = al.map(a => {
    const e = estado(a), ms = s.marcas?.[a.id] || [];
    return `<li class="al-fila ${e ? 'est-' + ESTADOS[e].cls : ''} ${a.noAcude ? 'no-acude' : ''}">
      ${selLista ? `<label class="sel-chk"><input type="checkbox" class="sel-al" value="${a.id}" aria-label="Marcar a ${h(nombreAl(a))}"></label>` : ''}
      <span class="nom" data-href="alumno/${encodeURIComponent(a.id)}">${gTag(a, varios)}${h(nombreAl(a))}${a.neae ? ' <span class="chip tutor">NEAE</span>' : ''}${a.noAcude ? ' <span class="chip alerta" title="No acude nunca a clase: se le pone falta al pasar lista">🚫 No acude</span>' : ''}</span>
      <span class="botones">
        ${Object.keys(ESTADOS).map(k => `<button class="b-est b-${ESTADOS[k].cls} ${e === k ? 'on' : ''}" data-act="asis" data-al="${a.id}" data-k="${k}" title="${ESTADOS[k].txt}" aria-label="${ESTADOS[k].txt}: ${h(nombreAl(a))}" aria-pressed="${e === k}">${k}</button>`).join('')}
        ${e === 'R' ? `<input type="number" class="min-ret" data-al="${a.id}" min="1" max="60" inputmode="numeric" placeholder="min" title="Minutos de retraso (opcional)" aria-label="Minutos de retraso de ${h(nombreAl(a))}" value="${s.retrasos?.[a.id] ?? ''}">` : ''}
        <span class="sep"></span>
        ${Object.entries(MARCAS).map(([k, m]) => `<button class="b-marca ${ms.includes(k) ? 'on' : ''}" data-act="marca" data-al="${a.id}" data-k="${k}" title="${m.txt}" aria-label="${m.txt}: ${h(nombreAl(a))}" aria-pressed="${ms.includes(k)}">${m.ico}</button>`).join('')}
        ${(n => `<button class="b-marca b-inc ${n ? 'on' : ''}" data-act="incLista" data-al="${a.id}" title="Incidencia de convivencia${n ? ' (' + n + ' en esta clase)' : ''}" aria-label="Incidencia de convivencia: ${h(nombreAl(a))}${n ? ', ' + n + ' anotadas' : ''}">⚠️${n > 1 ? n : ''}</button>`)(INC.deHoy(a.id, cl.id, fecha, franja).length)}
      </span></li>`;
  }).join('');
  const ctx = `data-clase="${cl.id}" data-fecha="${fecha}" data-franja="${franja}"`;
  const barra = selLista ? `<div class="card barra-varios no-imprimir"><div class="fila" style="flex-wrap:wrap;gap:6px"><b>Marcados:</b>
      <button class="btn mini sec" data-act="selTodos" data-v="1">Todos</button><button class="btn mini sec" data-act="selTodos" data-v="0">Ninguno</button>
      <span class="sep"></span>${Object.keys(ESTADOS).map(k => `<button class="b-est b-${ESTADOS[k].cls}" data-act="asisVarios" data-k="${k}" title="${ESTADOS[k].txt} a los marcados" aria-label="${ESTADOS[k].txt} a los marcados">${k}</button>`).join('')}
      ${Object.entries(MARCAS).map(([k, m]) => `<button class="b-marca" data-act="marcaVarios" data-k="${k}" title="${m.txt} a los marcados" aria-label="${m.txt} a los marcados">${m.ico}</button>`).join('')}
      <button class="btn mini sec" data-act="asisVarios" data-k="" title="Quitar falta, retraso o justificada a los marcados">✓ Presentes</button></div>
      <p class="muted small">Marca las casillas y pulsa F, R, J o una actitud: se aplica a todos los marcados a la vez.</p></div>` : '';
  return cabecera(`🙋 ${h(cl.corto || cl.nombre)}`, '', '#hoy') + `
    <div class="card lista-cab" ${ctx}>
      <div class="fila" style="flex-wrap:wrap"><span><b>${fechaLarga(M.deIso(fecha))}</b>${fr ? ' · ' + fr.inicio : ''}</span>
        <button class="btn mini sec no" data-act="todosPresentes" ${ctx}>Todos presentes</button>
        <button class="btn mini sec no ${selLista ? 'on' : ''}" data-act="selLista">☑️ Varios a la vez</button>
        <button class="btn mini no" data-act="sesion" ${ctx}>✏️ Anotar sesión</button></div>
      <p class="small" id="resumen-lista">${al.length ? (resumenAsis({ ...s, asis: Object.fromEntries(al.map(a => [a.id, estado(a)]).filter(x => x[1])) }, al) || `${al.length} presentes`) : 'Sin alumnado en esta clase.'}</p>
      <p class="muted small">Toca <b>F</b> falta · <b>R</b> retraso (puedes anotar los minutos) · <b>J</b> justificada. Sin marcar = presente. 👍 positivo · 👎 negativo · 📕 sin tarea · 🎒 sin material. <b>⚠️</b> incidencia de convivencia. Para varios alumnos a la vez: <b>☑️ Varios a la vez</b>. Para un alumno varios días: su ficha › <b>📅 Faltas de varios días</b>.</p>
    </div>${barra}
    <div class="card"><ul class="lista lista-asis" ${ctx}>${filas}</ul></div>`;
}

function guardarSesionLista(ds, fn) {
  const s = buscarSesion(ds.clase, ds.fecha, ds.franja) || { clase: ds.clase, fecha: ds.fecha, franja: Number(ds.franja) || ds.franja, hecho: '', pendiente: '', obs: '' };
  const n = { ...s, asis: { ...(s.asis || {}) }, marcas: { ...(s.marcas || {}) } };
  fn(n);
  // quien no acude nunca lleva falta salvo que se le haya quitado a mano en esta sesión
  for (const a of alumnosClase(M.get("clases", ds.clase) || { grupos: [] })) if (a.noAcude && !(a.id in n.asis) && !(n.okNoAcude || []).includes(a.id)) n.asis[a.id] = "F";
  M.put('sesiones', n);
  pintar();   // repinta sin mover el scroll
}

// ======================================================================
// Vista: FICHA DEL ALUMNO
// ======================================================================
function vAlumno(id) {
  const a = M.get('alumnos', id); if (!a) return cabecera('Alumno no encontrado', '', '#clases');
  const g = M.get('grupos', a.grupo);
  const cls = clasesDeAlumno(a);
  const eventos = [];
  for (const cl of cls) for (const s of M.all('sesiones', s => s.clase === cl.id)) {
    const e = s.asis?.[a.id], ms = s.marcas?.[a.id] || [];
    if (e || ms.length) eventos.push({ f: s.fecha, fr: s.franja, cl, e, ms, min: e === 'R' ? s.retrasos?.[a.id] : null });
  }
  eventos.sort((x, y) => (y.f + y.fr).localeCompare(x.f + x.fr));
  return cabecera(h(nombreAl(a)), `<button class="btn mini sec" data-act="alumno" data-grupo="${a.grupo}" data-id="${a.id}">✏️ Editar</button><button class="btn mini sec" data-act="faltasVariosDias" data-al="${a.id}" title="Poner falta, retraso o justificada en todas sus clases de un periodo">📅 Faltas de varios días</button>`, `#grupo/${encodeURIComponent(a.grupo)}`) + `
    <div class="card"><div class="fila" style="flex-wrap:wrap"><span><b>${h(g?.nombre)}</b> ${g?.tutoria ? '<span class="chip tutor">Tutoría</span>' : ''} ${a.neae ? '<span class="chip tutor">NEAE</span>' : ''} ${a.noAcude ? '<span class="chip alerta">🚫 No acude</span>' : ''} ${a.ficticio ? '<span class="chip ficticio">ficticio</span>' : ''}</span></div>
      ${a.obs ? `<p class="small">${br(a.obs)}</p>` : ''}</div>
    ${fichaPiezas(a)}
    <div class="card" style="overflow-x:auto"><h2>Asistencia y actitud por materia</h2>
      <table class="tabla"><thead><tr><th>Materia</th><th>F</th><th>R</th><th>J</th><th>👍</th><th>👎</th><th>📕</th><th>🎒</th></tr></thead><tbody>
      ${cls.map(cl => { const st = statsAlumno(a.id, cl.id); return `<tr><td><span class="punto" style="background:${colorClase(cl)}"></span>${h(M.get('materias', cl.materia)?.nombre)}</td><td class="${st.F ? 'n-f' : ''}">${st.F}</td><td>${st.R}</td><td>${st.J}</td><td>${st['+']}</td><td class="${st['-'] ? 'n-f' : ''}">${st['-']}</td><td>${st.T}</td><td>${st.M}</td></tr>`; }).join('')}
      </tbody></table></div>
    <div class="card"><h2>Historial</h2>
      ${eventos.length ? `<ul class="lista">${eventos.slice(0, 60).map(ev => `<li><span class="small" style="width:92px">${fechaCorta(ev.f)}</span><span class="nom small"><span class="punto" style="background:${colorClase(ev.cl)}"></span>${h(ev.cl.corto || ev.cl.nombre)}</span>
        ${ev.e ? `<span class="chip est-${ESTADOS[ev.e].cls}">${ESTADOS[ev.e].txt}${ev.min ? ' ' + ev.min + ' min' : ''}</span>` : ''}${ev.ms.map(m => `<span title="${MARCAS[m].txt}">${MARCAS[m].ico}</span>`).join('')}</li>`).join('')}</ul>` : '<div class="vacio">Sin faltas ni anotaciones.</div>'}
    </div>`;
}
// Las fases siguientes (notas, tutoría) añaden bloques a la ficha aquí.
const FICHA_EXTRA = [fichaNotas];
fichaNotas.pestana = '📝 Notas';
// Notas, criterios y evolución van juntos en una tarjeta con pestañas; lo demás (tutoría) va aparte
let tabFicha = '';
function fichaPiezas(a) {
  const ps = FICHA_EXTRA.filter(fn => !(ocultoRev() && fn.confidencial)).map(fn => ({ t: fn.pestana, html: fn(a) })).filter(x => x.html), con = ps.filter(x => x.t);
  if (!con.find(x => x.t === tabFicha)) tabFicha = con[0]?.t || '';
  const tabs = con.length > 1 ? `<div class="tabs no-imprimir">${con.map(x => `<button class="${x.t === tabFicha ? 'on' : ''}" data-act="tabFicha" data-t="${h(x.t)}">${x.t}</button>`).join('')}</div>` : '';
  return tabs + (con.find(x => x.t === tabFicha)?.html || '') + ps.filter(x => !x.t).map(x => x.html).join('');
}
let paqTarjeta = () => '';   // la pone paquetes.js
let pendTarjeta = () => '';  // la pone docente.js
let privTarjeta = () => '';  // la pone privacidad.js

// ======================================================================
// Vista: GRUPOS
// ======================================================================
function vGrupos() {
  if (!curso()) return vSinHorario();
  return cabecera('Grupos') + `<div class="rejilla">${gruposCurso().map(g => {
    const n = alumnosDe(g.id).length, cls = clasesCurso().filter(c => c.grupos.includes(g.id));
    return `<div class="card clase-card" data-href="grupo/${encodeURIComponent(g.id)}">
      <h3>${h(g.nombre)} ${g.tutoria ? '<span class="chip tutor">Tutoría</span>' : ''}</h3>
      <div class="small">👥 ${n} alumnos</div>
      <div class="muted small" style="margin-top:6px">${cls.map(c => h(M.get('materias', c.materia)?.nombre)).join(' · ')}</div>
    </div>`;
  }).join('')}</div>`;
}

function vGrupo(id) {
  const g = M.get('grupos', id); if (!g) return cabecera('Grupo no encontrado', '', '#clases');
  const al = alumnosDe(g.id);
  const extra = `<button class="btn mini sec" data-act="tutoria" data-id="${g.id}">${g.tutoria ? '★ Soy tutor' : '☆ Marcar tutoría'}</button>`;
  return cabecera(`${h(g.nombre)} ${g.tutoria ? '<span class="chip tutor">Tutoría</span>' : ''}`, extra, '#clases') + `
    <div class="card">
      <div class="fila" style="flex-wrap:wrap"><h2>Alumnado (${al.length})</h2>
        <button class="btn mini no" data-act="alumno" data-grupo="${g.id}">+ Añadir</button>
        <button class="btn mini sec no" data-act="pegar" data-grupo="${g.id}">📋 Pegar lista</button>
        ${al.length ? '' : `<button class="btn mini sec no" data-act="ficticio" data-grupo="${g.id}">🧪 Alumnado ficticio</button>`}
      </div>
      ${al.length ? `<ul class="lista">${al.map((a, i) => `<li><span class="num">${i + 1}</span>
        <span class="nom enlace" data-href="alumno/${encodeURIComponent(a.id)}">${h(nombreAl(a))}</span>
        ${a.neae ? '<span class="chip tutor">NEAE</span>' : ''}${a.ficticio ? '<span class="chip ficticio">ficticio</span>' : ''}
        <button class="icono" data-act="alumno" data-grupo="${g.id}" data-id="${a.id}" title="Editar">✏️</button></li>`).join('')}</ul>`
        : '<div class="vacio">Sin alumnado. Añádelo uno a uno, pega la lista, o usa alumnado ficticio para probar.</div>'}
      ${al.some(a => a.ficticio) ? `<button class="btn mini peligro" data-act="borrarFicticio" data-grupo="${g.id}">Borrar alumnado ficticio</button>` : ''}
    </div>`;
}

// ======================================================================
// Vista: HORARIO
// ======================================================================
function vHorario() {
  if (!curso()) return vSinHorario();
  const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'];
  const hor = M.all('horario', x => x.curso === cursoId);
  let filas = '';
  for (const fr of curso().franjas) {
    if (fr.n === 'recreo') { filas += `<tr><td class="h">${fr.inicio}</td><td colspan="5" class="ot" style="height:auto;text-align:center">Recreo</td></tr>`; continue; }
    if (!hor.some(e => e.franja === fr.n) && fr.n > 6) continue;
    filas += `<tr><td class="h">${fr.inicio}</td>${dias.map(d => {
      const e = hor.find(x => x.dia === d && x.franja === fr.n);
      if (!e) return '<td class="vacia"></td>';
      if (e.tipo === 'otra') return `<td class="ot">${h(e.nombre)}</td>`;
      const cl = M.get('clases', e.clase);
      return `<td class="cl" style="--c:${colorClase(cl)}">${h(cl?.corto || cl?.nombre)}<span class="aula-h">${h(e.aula)}</span></td>`;
    }).join('')}</tr>`;
  }
  const leyenda = M.all('materias', m => m.curso === cursoId).map(m => `<span class="chip" style="background:${m.color};color:#fff">${h(m.nombre)}</span>`).join(' ');
  return cabecera(`Horario ${h(cursoId)}`, `<button class="btn mini" data-href="curso">🗓️ Curso completo</button>`) + `<div class="card" style="overflow-x:auto">
    <table class="semana"><thead><tr><th class="h"></th>${dias.map(d => `<th>${M.DIAS_TXT[d]}</th>`).join('')}</tr></thead><tbody>${filas}</tbody></table>
    <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">${leyenda}</div></div>`;
}

// ======================================================================
// Vista: AJUSTES
// ======================================================================
function vAjustes() {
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
    <div class="card"><h2>🗓️ Curso y horario</h2>
      <label class="campo">Curso escolar activo</label>
      <select data-act="cambiarCurso" id="sel-curso">${cursos.sort().reverse().map(c => `<option ${c === cursoId ? 'selected' : ''}>${h(c)}</option>`).join('')}</select>
      <div class="fila" style="margin-top:12px;flex-wrap:wrap">
        ${ST.esPC && e.permiso === 'granted' ? '<button class="btn mini sec no" data-act="horarioCarpeta">📂 Recargar horario de la carpeta</button>' : ''}
        <button class="btn mini sec no" data-act="horarioArchivo">📄 Importar archivo de horario</button>
      </div>
    </div>
    <div class="card"><h2>📚 Programaciones</h2>
      <p class="small">${M.all('curriculo', x => x.curso === cursoId).map(x => `<span class="chip">${h(M.get('materias', x.materia)?.nombre)} · ${x.criterios.length} criterios · ${x.unidades.length} unidades</span>`).join(' ') || '<span class="muted">Sin programaciones cargadas.</span>'}</p>
      <div class="fila" style="flex-wrap:wrap">
        ${ST.esPC && e.permiso === 'granted' ? '<button class="btn mini sec no" data-act="curriculoCarpeta">📂 Cargar de la carpeta (config/)</button>' : ''}
        <button class="btn mini sec no" data-act="curriculoArchivo">📄 Importar archivo</button>
      </div>
      <p class="muted small">Se guardan cifradas dentro del cuaderno y pasan al móvil con Enviar/Traer.</p>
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
    ${paqTarjeta()}
    ${M.all('alumnos', a => a.ficticio).length || M.all('sesiones', s => s.sim).length ? `<div class="card"><h2>🧪 Simulación del 1.er trimestre</h2>
      <p class="small">Rellena el diario desde el ${fechaCorta(CAL.INICIO_LECTIVO)} hasta hoy según tu horario y tus programaciones. En 3.º ESO hay examen tras cada tema y la SA «¿Quién manda aquí?» (3 sesiones, 23-27/11, antes de las elecciones del 29/11); en 1.º Bach, examen cada dos temas; en Arte, tres exámenes (Románico y Gótico, el jueves 17/12). Cada sesión trae una actividad 💡 propuesta para revisar.</p>
      ${M.all('sesiones', s => s.sim).length ? `<p class="small">✅ Simulación activa: ${M.all('sesiones', s => s.sim).length} sesiones.</p>` : ''}
      <div class="fila" style="flex-wrap:wrap"><button class="btn mini no" data-act="simular">🧪 ${M.all('sesiones', s => s.sim).length ? 'Rehacer' : 'Hacer'} simulación</button>
      ${M.all('sesiones', s => s.sim).length ? '<button class="btn mini peligro no" data-act="borrarSim">Borrar simulación</button>' : ''}</div>
      <p class="muted small">Tus anotaciones reales no se tocan. Supone no lectivos el 12/10, 2/11, 7/12 y 8/12.</p>
    </div>` : ''}
    <h2 class="sec-aj">🔐 Seguridad y datos</h2>
    ${privTarjeta()}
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
      <div class="fila" style="margin-top:12px;align-items:center"><img src="img/logo-ms.png" alt="MS Historia" style="width:64px;flex:none"><img src="img/logo-ies.png" alt="IES Zorrilla Valladolid" style="max-width:240px;width:100%"></div>
    </div>`;
}
document.addEventListener('change', async e => {
  if (e.target.id === 'sel-curso') { cursoId = e.target.value; await kvSet('cursoActivo', cursoId); toast('Curso activo: ' + cursoId); }
  if (e.target.id === 'sel-bloqueo') { ajustes.bloqueoMin = Number(e.target.value); await kvSet('ajustes', ajustes); toast('Guardado.'); }
  if (IMP && e.target.matches('.imp-clase')) { IMP.archivos[e.target.dataset.fi].clase = e.target.value; pintar(); }
  if (IMP && e.target.matches('.imp-grupo')) IMP.archivos[e.target.dataset.fi].grupo = e.target.value;
  if (IMP && e.target.matches('.imp-color')) IMP.archivos[e.target.dataset.fi].porColor[e.target.dataset.fam] = e.target.value;
  if (IMP && e.target.matches('.imp-tipo, .imp-ev')) {
    const { fi, hj, ci } = e.target.dataset, col = IMP.archivos[fi].hojas[hj].A.columnas[ci];
    if (e.target.matches('.imp-tipo')) col.tipo = e.target.value; else { col.ev = Number(e.target.value); pintar(); }
  }
  if (IMP && e.target.matches('.imp-evs')) { IMP.evs = [...document.querySelectorAll('.imp-evs:checked')].map(x => Number(x.value)); pintar(); }
  if (e.target.classList.contains('nota-in')) guardarNotaInput(e.target);
  if (e.target.classList.contains('min-ret')) { const v = Number(e.target.value), al = e.target.dataset.al; guardarSesionLista($('.lista-asis').dataset, s => { s.retrasos = { ...(s.retrasos || {}) }; if (v > 0) s.retrasos[al] = Math.round(v); else delete s.retrasos[al]; }); }
});
function guardarNotaInput(inp) {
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
async function prepararImportacion(files, claseDefecto) {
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

// ======================================================================
// Acciones
// ======================================================================
const ACCIONES = {
  ayuda() { const v = vistaActual(), t = document.querySelector('#vista h1')?.innerText || ''; modal(`<h2>❓ ${h(t)}</h2><ul class="guia">${AYUDA[v].map(x => `<li>${h(x)}</li>`).join('')}</ul><p class="small muted">Atajos: ${ATAJOS.map(h).join(' · ')}. En cada pantalla: ⬇ PDF para descargar o imprimir.</p><div class="acciones"><button class="btn" value="ok">Entendido</button></div>`); },
  async dia({ d }) {
    if (d === '0') fechaVista = new Date();
    else { const paso = Number(d); do { fechaVista = new Date(fechaVista.getFullYear(), fechaVista.getMonth(), fechaVista.getDate() + paso); } while ([0, 6].includes(fechaVista.getDay())); }
    router();
  },
  tab({ t }) { tabClase = t; router(); },

  asis(ds) {
    const c = $('.lista-asis').dataset;
    guardarSesionLista(c, s => { if (s.asis[ds.al] === ds.k || (!s.asis[ds.al] && ds.k === 'F' && M.get('alumnos', ds.al)?.noAcude && !(s.okNoAcude || []).includes(ds.al))) { delete s.asis[ds.al]; if (M.get('alumnos', ds.al)?.noAcude) s.okNoAcude = [...new Set([...(s.okNoAcude || []), ds.al])]; } else { s.asis[ds.al] = ds.k; if (s.okNoAcude) s.okNoAcude = s.okNoAcude.filter(x => x !== ds.al); } });
  },
  marca(ds) {
    const c = $('.lista-asis').dataset;
    guardarSesionLista(c, s => {
      const l = new Set(s.marcas[ds.al] || []);
      l.has(ds.k) ? l.delete(ds.k) : l.add(ds.k);
      if (l.size) s.marcas[ds.al] = [...l]; else delete s.marcas[ds.al];
    });
  },
  tabFicha({ t }) { tabFicha = t; pintar(); },
  todosPresentes(ds) { guardarSesionLista(ds, s => { s.asis = {}; }); toast('Todos presentes.'); },
  selLista() { selLista = !selLista; pintar(); },
  selTodos({ v }) { document.querySelectorAll('.sel-al').forEach(c => { c.checked = v === '1'; }); },
  asisVarios({ k }) {
    const ids = [...document.querySelectorAll('.sel-al:checked')].map(c => c.value); if (!ids.length) return toast('Marca primero las casillas de los alumnos.');
    const c = $('.lista-asis').dataset;
    guardarSesionLista(c, s => { for (const id of ids) { if (k) s.asis[id] = k; else { delete s.asis[id]; if (M.get('alumnos', id)?.noAcude) s.okNoAcude = [...new Set([...(s.okNoAcude || []), id])]; } } });
    toast(`${k ? ESTADOS[k].txt : 'Presente'} para ${ids.length} ${ids.length === 1 ? 'alumno' : 'alumnos'}.`);
  },
  marcaVarios({ k }) {
    const ids = [...document.querySelectorAll('.sel-al:checked')].map(c => c.value); if (!ids.length) return toast('Marca primero las casillas de los alumnos.');
    const c = $('.lista-asis').dataset;
    guardarSesionLista(c, s => { for (const id of ids) s.marcas[id] = [...new Set([...(s.marcas[id] || []), k])]; });
    toast(`${MARCAS[k].txt} para ${ids.length} ${ids.length === 1 ? 'alumno' : 'alumnos'}.`);
  },
  // Faltas de un alumno en un periodo: se ponen en todas sus clases conmigo según el horario (salta los días no lectivos)
  async faltasVariosDias({ al }) {
    const a = M.get('alumnos', al), cls = clasesDeAlumno(a);
    const r = await modal(`<h2>📅 Faltas de varios días</h2><p class="small">${h(nombreAl(a))}</p>
      <div class="fila"><div><label class="campo">Desde</label><input type="date" name="desde" required value="${M.iso(new Date())}"></div><div><label class="campo">Hasta</label><input type="date" name="hasta" required value="${M.iso(new Date())}"></div>
        <div style="flex:1"><label class="campo">Tipo</label><select name="k">${Object.entries(ESTADOS).map(([k, e]) => `<option value="${k}">${k} · ${e.txt}</option>`).join('')}<option value="">Quitar (presente)</option></select></div></div>
      <label class="campo">Materias</label>${cls.map(c => `<label class="check"><input type="checkbox" name="cl_${h(c.id)}" checked> ${h(M.get('materias', c.materia)?.nombre || c.nombre)}</label>`).join('')}
      <label class="check"><input type="checkbox" name="pisar"> Cambiar también las que ya tienen otra anotación (p. ej., F → J al justificar)</label>
      ${botonesModal('Aplicar')}`);
    if (!r) return;
    if (r.hasta < r.desde) return toast('La fecha final es anterior a la inicial.');
    let n = 0;
    for (const cl of cls.filter(c => r['cl_' + c.id])) {
      const fr = M.all('horario', x => x.curso === cursoId && x.clase === cl.id);
      for (let d = M.deIso(r.desde); M.iso(d) <= r.hasta; d.setDate(d.getDate() + 1)) {
        const f = M.iso(d); if (CAL.noLectivo(f)) continue;
        for (const x of fr.filter(x => x.dia === M.DIAS[d.getDay()])) {
          const s = buscarSesion(cl.id, f, x.franja) || { clase: cl.id, fecha: f, franja: x.franja, hecho: '', pendiente: '', obs: '' };
          const asis = { ...(s.asis || {}) };
          if (asis[al] && !r.pisar && asis[al] !== r.k) continue;
          if (r.k) asis[al] = r.k; else delete asis[al];
          M.put('sesiones', { ...s, asis, marcas: { ...(s.marcas || {}) } }, { silencioso: true }); n++;
        }
      }
    }
    M.tocar(); toast(n ? `${r.k ? ESTADOS[r.k].txt : 'Presente'} en ${n} ${n === 1 ? 'clase' : 'clases'}.` : 'No hay clases tuyas en esas fechas.', 4000); pintar();
  },
  // Marca como «no acude» a quien tiene NP en alguna prueba de la clase y rellena las faltas de las listas ya pasadas
  async noAcudeNP({ clase }) {
    const cl = M.get('clases', clase), al = alumnosClase(cl);
    const pr = M.all('pruebas', p => p.clase === cl.id);
    const np = al.filter(a => !a.noAcude && pr.some(p => EV.calif(p.id, a.id)?.np));
    if (!np.length) return toast(al.some(a => a.noAcude) ? 'Los alumnos con NP ya están marcados como «no acude».' : 'No hay alumnos con NP en esta clase.', 4000);
    const r = await modal(`<h2>🚫 Alumnos con NP</h2><p class="small">Marca a quién quieres poner como <b>«no acude nunca a clase»</b>. Desde ahora llevarán falta en cada lista, y también en las listas ya pasadas en las que no tengan nada anotado.</p>
      ${np.map(a => `<label class="check"><input type="checkbox" name="a_${a.id}" checked> ${h(nombreAl(a))}</label>`).join('')}${botonesModal('Marcar')}`);
    if (!r) return;
    const ids = np.filter(a => r['a_' + a.id]).map(a => a.id); let n = 0;
    for (const id of ids) M.put('alumnos', { ...M.get('alumnos', id), noAcude: true }, { silencioso: true });
    for (const s of M.all('sesiones', s => s.clase === cl.id && (s.asis || s.marcas))) {
      const add = ids.filter(id => !s.asis?.[id]); if (!add.length) continue;
      M.put('sesiones', { ...s, asis: { ...(s.asis || {}), ...Object.fromEntries(add.map(id => [id, 'F'])) } }, { silencioso: true }); n += add.length;
    }
    M.tocar(); toast(`${ids.length} ${ids.length === 1 ? 'alumno marcado' : 'alumnos marcados'} como «no acude»${n ? ` · ${n} faltas añadidas a listas pasadas` : ''}.`, 5000); pintar();
  },

  async sesion({ clase, fecha, franja, id }) {
    const cl = M.get('clases', clase);
    let s = id ? M.get('sesiones', id) : buscarSesion(clase, fecha, franja);
    const prev = ultimaSesion(clase, fecha, franja || 99);
    const tarea = s?.tareaId ? M.get('tareas', s.tareaId) : null;
    const proxima = siguienteClase(clase, fecha);
    const cur = CU.curriculoDe(cl?.materia);
    const udSel = s?.unidad ?? CU.avanceDe(clase).actual ?? prev?.unidad ?? '';
    const r = await modal(`<h2>${h(cl?.nombre)}</h2>
      <p class="muted small">${fechaLarga(M.deIso(fecha))}${franja ? ' · ' + (franjaInfo(franja)?.inicio || '') : ''}</p>
      ${prev?.pendiente && !s ? `<div class="aviso info small">Pendiente de la última vez: ${br(prev.pendiente)}</div>` : ''}
      ${!franja ? `<label class="campo">Fecha</label><input type="date" name="fecha" value="${fecha}" required>` : ''}
      ${cur?.unidades?.length ? `<label class="campo">📚 Unidad</label><select name="unidad"><option value="">—</option>${cur.unidades.map(u => `<option value="${u.n}" ${String(udSel) === String(u.n) ? 'selected' : ''}>${u.n}. ${h(u.titulo)}</option>`).join('')}</select>` : ''}
      <label class="campo">Qué se ha dado ${dictarBtn('hecho')}</label><textarea name="hecho" placeholder="Contenidos, actividades, tareas mandadas…">${h(s?.hecho)}</textarea>
      <label class="campo">Pendiente para la próxima ${dictarBtn('pendiente')}</label><textarea name="pendiente" placeholder="Lo que falta por dar, tareas que revisar…">${h(s?.pendiente)}</textarea>
      <label class="campo">📌 Tarea mandada ${dictarBtn('tarea')}</label><textarea name="tarea" style="min-height:56px" placeholder="Ejercicios, lectura, trabajo… (opcional)">${h(tarea?.texto)}</textarea>
      <div class="fila"><label class="campo no" style="margin:6px 0">Para el día</label><input type="date" name="entrega" value="${h(tarea?.entrega || proxima || '')}"></div>
      <label class="campo">Observaciones ${dictarBtn('obs')}</label><textarea name="obs" placeholder="Incidencias, clima del aula…">${h(s?.obs)}</textarea>
      ${botonesModal('Guardar', s ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') { if (confirm('¿Borrar esta sesión (también su lista)?')) { if (s.tareaId) M.borrar('tareas', s.tareaId); M.borrar('sesiones', s.id); toast('Sesión borrada.'); } return pintar(); }
    const f = r.fecha || fecha;
    let fr = franja;
    if (!fr) { const dia = M.DIAS[M.deIso(f).getDay()]; fr = M.all('horario', x => x.curso === cursoId && x.dia === dia && x.clase === clase)[0]?.franja ?? ''; }
    if (!s && !id) s = buscarSesion(clase, f, fr);
    const ses = { ...(s || {}), clase, fecha: f, franja: fr, hecho: r.hecho.trim(), pendiente: r.pendiente.trim(), obs: r.obs.trim() };
    if ('unidad' in r) {
      ses.unidad = r.unidad === '' ? null : Number(r.unidad);
      const av = CU.avanceDe(clase);
      if (ses.unidad != null && av.actual !== ses.unidad && !(av.hechas || []).includes(ses.unidad)) CU.marcarUnidad(clase, ses.unidad, 'actual');
    }
    if (!ses.id) ses.id = M.uid();
    if (r.tarea.trim()) {
      const t = M.put('tareas', { ...(tarea || {}), clase, sesion: ses.id, texto: r.tarea.trim(), mandada: f, entrega: r.entrega || f }, { silencioso: true });
      ses.tareaId = t.id;
    } else if (tarea) { M.borrar('tareas', tarea.id); delete ses.tareaId; }
    M.put('sesiones', ses);
    toast('Sesión guardada.'); pintar();
  },

  async nota({ fecha, franja, tipo, nombre }) {
    const n = M.all('notas', x => x.fecha === fecha && String(x.franja) === String(franja))[0];
    const r = await modal(`<h2>${h(nombre)}</h2><p class="muted small">${fechaLarga(M.deIso(fecha))}</p>
      <label class="campo">${tipo === 'GUARDIA' ? 'Grupo cubierto, incidencias…' : 'Acuerdos, temas tratados…'} ${dictarBtn('texto')}</label>
      <textarea name="texto">${h(n?.texto)}</textarea>${botonesModal()}`);
    if (!r) return;
    M.put('notas', { ...(n || {}), fecha, franja, tipo, texto: r.texto.trim() }); router();
  },

  async alumno({ grupo, id }) {
    const a = id ? M.get('alumnos', id) : null;
    const r = await modal(`<h2>${a ? 'Editar alumno/a' : 'Nuevo alumno/a'}</h2>
      <label class="campo">Apellidos</label><input type="text" name="apellidos" value="${h(a?.apellidos)}" required autocomplete="off">
      <label class="campo">Nombre</label><input type="text" name="nombre" value="${h(a?.nombre)}" required autocomplete="off">
      <label class="campo"><input type="checkbox" name="neae" ${a?.neae ? 'checked' : ''}> Necesidades específicas de apoyo educativo (NEAE)</label>
      <label class="campo"><input type="checkbox" name="noAcude" ${a?.noAcude ? 'checked' : ''}> 🚫 No acude nunca a clase (absentismo): se le pone falta al pasar lista</label>
      ${(() => { const cls = clasesCurso().filter(c => c.grupos.includes(grupo)); return cls.length ? `<label class="campo">Materias que le doy</label>${cls.map(c => `<label class="check"><input type="checkbox" name="cursa_${h(c.id)}" ${!a || cursa(a, c) ? 'checked' : ''}> ${h(M.get('materias', c.materia)?.nombre || c.nombre)}</label>`).join(' ')}<p class="muted small">Desmarca si es de tu grupo (p. ej. tutoria) pero no cursa tu materia: no saldra en esa clase.</p>` : ''; })()}
      <label class="campo">Observaciones de aula</label><textarea name="obs" placeholder="Medidas de atención a la diversidad, ubicación en el aula…">${h(a?.obs)}</textarea>
      ${botonesModal('Guardar', a ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') { if (confirm(`¿Borrar a ${a.nombre} ${a.apellidos}?`)) M.borrar('alumnos', a.id); return router(); }
    M.put('alumnos', { ...(a || {}), grupo, apellidos: r.apellidos.trim(), nombre: r.nombre.trim(), neae: r.neae, noAcude: !!r.noAcude, obs: r.obs.trim(), noCursa: clasesCurso().filter(c => c.grupos.includes(grupo) && !r['cursa_' + c.id]).map(c => c.id), ficticio: false });
    router();
  },

  async pegar({ grupo }) {
    const r = await modal(`<h2>Pegar lista</h2>
      <p class="muted small">Una persona por línea, con el formato <b>Apellidos, Nombre</b> (como en las listas del centro). Puedes copiarla de una hoja de cálculo.</p>
      <textarea name="lista" style="min-height:220px" placeholder="García López, Lucía&#10;Martín Sanz, Hugo"></textarea>${botonesModal('Añadir')}`);
    if (!r) return;
    let n = 0;
    for (const lin of r.lista.split(/\r?\n/).map(l => l.replace(/\t/g, ' ').trim()).filter(Boolean)) {
      const [ap, no] = lin.includes(',') ? lin.split(',').map(x => x.trim()) : ['', lin];
      M.put('alumnos', { grupo, apellidos: ap, nombre: no }, { silencioso: true }); n++;
    }
    M.tocar(); toast(`Añadidos ${n} alumnos.`); router();
  },
  ficticio({ grupo }) { alumnadoFicticio(grupo); M.tocar(); toast('Alumnado ficticio creado (para pruebas).'); router(); },
  borrarFicticio({ grupo }) {
    if (!confirm('¿Borrar todo el alumnado ficticio de este grupo?')) return;
    alumnosDe(grupo).filter(a => a.ficticio).forEach(a => { M.S.col.alumnos[a.id] = { id: a.id, del: true, mod: Date.now() }; });
    M.tocar(); router();
  },
  tutoria({ id }) { const g = M.get('grupos', id); M.put('grupos', { ...g, tutoria: !g.tutoria }); router(); },
  // Tutoría desde la clase. En la ESO se ofrece crear la hora lectiva de tutoría con el grupo.
  async claseTutoria({ id }) {
    const cl = M.get('clases', id); let gs = cl.grupos.map(g => M.get('grupos', g)).filter(Boolean);
    if (gs.length > 1) {
      const r = await modal(`<h2>🎓 ¿De qué grupo eres tutor?</h2>${gs.map(g => `<label class="check"><input type="radio" name="g" value="${g.id}" ${g.tutoria ? 'checked' : ''} required> ${h(g.nombre)}</label>`).join('')}
        <label class="check"><input type="radio" name="g" value=""> De ninguno</label>${botonesModal('Guardar')}`);
      if (!r) return; for (const g of gs) M.put('grupos', { ...g, tutoria: g.id === r.g }, { silencioso: true }); M.tocar(); gs = gs.filter(g => g.id === r.g);
    } else { const g = gs[0]; if (!g) return; M.put('grupos', { ...g, tutoria: !g.tutoria }); gs = g.tutoria ? [] : [g]; }
    router();
    const g = gs[0]; if (!g) return toast('Ya no figura como tu tutoría.');
    toast(`🎓 ${g.nombre}: tu tutoría. Tienes su apartado en 🎓 Tutoría.`, 4000);
  },
  // Crear o editar una clase: materia, grupo(s), horas del horario y aula. Sirve para el curso que viene.
  async editarClase({ id, tutoria }) {
    const cl = id ? M.get('clases', id) : null, c = cursoId;
    if (!curso()) return toast('Crea primero el curso en Ajustes o importa el horario.');
    const mats = M.all('materias', m => m.curso === c && m.codigo !== 'TUT');
    const gs = gruposCurso(), hor = M.all('horario', x => x.curso === c);
    const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'];
    const franjas = (curso().franjas || []).filter(f => f.n !== 'recreo');
    const esTut = cl ? !!cl.tutoriaLectiva : !!tutoria;
    const selG = cl ? cl.grupos : tutoria ? [tutoria] : [];
    const celda = (d, f) => {
      const e = hor.find(x => x.dia === d && x.franja === f.n), mia = cl && e?.clase === cl.id;
      const ocup = e && !mia ? (e.tipo === 'otra' ? e.nombre : M.get('clases', e.clase)?.corto || 'ocupada') : '';
      return `<td><label class="hcel ${ocup ? 'ocup' : ''}" title="${h(ocup)}"><input type="checkbox" name="h_${d}_${f.n}" ${mia ? 'checked' : ''} ${ocup ? 'disabled' : ''}>${ocup ? `<small>${h(ocup)}</small>` : ''}</label></td>`;
    };
    const r = await modal(`<h2>${cl ? '✏️ Editar clase' : esTut ? '🎓 Hora lectiva de tutoría' : '+ Nueva clase'}</h2>
      ${esTut ? '<input type="hidden" name="materia" value="TUT">' : `<label class="campo">Materia</label><select name="materia" required>${mats.map(m => `<option value="${m.id}" ${cl?.materia === m.id ? 'selected' : ''}>${h(m.nombre)}</option>`).join('')}<option value="TUT">Tutoría (hora lectiva con el grupo)</option><option value="nueva">Otra materia (nueva)…</option></select>
      <input type="text" name="materiaNueva" placeholder="Nombre de la materia nueva (p. ej., Geografía 2º Bach)" autocomplete="off">
      <div class="fila"><div style="flex:1"><label class="campo">Etapa</label><select name="etapa"><option>ESO</option><option>Bachillerato</option></select></div><div style="flex:1"><label class="campo">Horas/semana</label><input type="number" name="horas" min="1" max="8" value="3"></div></div>`}
      <label class="campo">Grupo o grupos</label>${gs.map(g => `<label class="check"><input type="checkbox" name="g_${g.id}" ${selG.includes(g.id) ? 'checked' : ''}> ${h(g.nombre)}</label>`).join('')}
      <input type="text" name="grupoNuevo" placeholder="Grupo nuevo (p. ej., 3º ESO B); varios separados por comas" autocomplete="off">
      <label class="campo">Horas en el horario <span class="muted small">(las grises ya están ocupadas)</span></label>
      <div style="overflow-x:auto"><table class="tabla hsel"><thead><tr><th></th>${dias.map(d => `<th>${M.DIAS_TXT[d].slice(0, 3)}</th>`).join('')}</tr></thead>
        <tbody>${franjas.map(f => `<tr><td class="small">${h(f.inicio)}</td>${dias.map(d => celda(d, f)).join('')}</tr>`).join('')}</tbody></table></div>
      <label class="campo">Aula</label><input type="text" name="aula" value="${h(cl?.aula || '')}" autocomplete="off">
      ${botonesModal('Guardar', cl ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar clase</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') {
      const n = M.all('sesiones', s => s.clase === cl.id).length + M.all('pruebas', p => p.clase === cl.id).length;
      if (!confirm(`¿Borrar la clase «${cl.nombre}»?${n ? `\n\nTiene ${n} sesiones o pruebas, que dejarán de verse.` : ''}\nEl alumnado y el grupo no se borran.`)) return;
      for (const x of hor.filter(x => x.clase === cl.id)) M.borrar('horario', x.id);
      M.borrar('clases', cl.id); location.hash = 'clases'; return;
    }
    // materia
    let mid = r.materia;
    if (mid === 'TUT') { mid = `${c}:TUT`; if (!M.get('materias', mid)) M.put('materias', { id: mid, curso: c, codigo: 'TUT', nombre: 'Tutoría', etapa: 'ESO', horas: 1, color: '#8a6d1f' }, { silencioso: true }); }
    else if (mid === 'nueva') {
      const nom = (r.materiaNueva || '').trim(); if (!nom) return toast('Escribe el nombre de la materia nueva.');
      const cod = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 10) || 'MAT';
      mid = `${c}:${cod}`;
      const PAL = ['#1f6fa8', '#a83261', '#2a8a8a', '#6a4fb3', '#b4532a', '#2f7d5b'];
      if (!M.get('materias', mid)) M.put('materias', { id: mid, curso: c, codigo: cod, nombre: nom, etapa: r.etapa, horas: Number(r.horas) || null, color: PAL[mats.length % PAL.length] }, { silencioso: true });
    }
    // grupos (los nuevos se crean)
    const ids = gs.filter(g => r['g_' + g.id]).map(g => g.id);
    for (const nom of (r.grupoNuevo || '').split(',').map(s => s.trim()).filter(Boolean)) {
      const gid = `${c}:${nom}`; if (!M.get('grupos', gid)) M.put('grupos', { id: gid, curso: c, nombre: nom, tutoria: false }, { silencioso: true });
      if (!ids.includes(gid)) ids.push(gid);
    }
    if (!ids.length) return toast('Elige o escribe al menos un grupo.');
    const m = M.get('materias', mid), gn = ids.map(g => M.get('grupos', g)?.nombre || '');
    const abrev = { GEH: 'GeH', HART: 'Arte', HMC: 'HMC', TUT: 'Tutoría' }[m.codigo] || (m.nombre.split(/[\s(]/)[0] || m.codigo).slice(0, 12);
    const cid = cl?.id || `${c}:${m.codigo}-${gn.map(n => n.replace(/\s+/g, '')).join('+')}`;
    if (!cl && M.get('clases', cid)) return toast('Esa clase ya existe.');
    M.put('clases', { ...(cl || {}), id: cid, curso: c, codigo: cl?.codigo || cid.split(':')[1], materia: mid, grupos: ids, aula: r.aula.trim(),
      nombre: `${m.nombre} · ${gn.join(' + ')}`, corto: `${abrev} ${gn.map(n => n.replace(/º (ESO|Bach) /, 'º ')).join('+')}`, ...(m.codigo === 'TUT' ? { tutoriaLectiva: true } : {}) }, { silencioso: true });
    // horario: se guardan las casillas marcadas y se quitan las desmarcadas
    for (const d of dias) for (const f of franjas) {
      const hid = `${c}:${d}:${f.n}`, e = M.get('horario', hid), on = !!r[`h_${d}_${f.n}`];
      if (on && (!e || e.clase !== cid)) M.put('horario', { id: hid, curso: c, dia: d, franja: f.n, aula: r.aula.trim(), tipo: 'clase', clase: cid }, { silencioso: true });
      else if (!on && e?.clase === cid) M.borrar('horario', hid);
    }
    M.tocar(); toast(cl ? 'Clase guardada.' : 'Clase creada. Añade el alumnado en 👥 Alumnado.', 4000);
    location.hash = 'clase/' + encodeURIComponent(cid); router();
  },

  async nuevaRubrica({ base }) {
    const b = base ? EV.rubricaPorId(base) : null;
    await formRubrica(b ? { nombre: 'Copia de ' + b.nombre, niveles: b.niveles, criterios: b.criterios.map(c => ({ ...c, d: [...(c.d || [])] })) } : { nombre: '', niveles: 4, criterios: [] });
  },
  async editarRubrica({ id }) { await formRubrica(M.get('rubricas', id)); },
  async rubricaWord() {
    const f = await elegirArchivo('.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'); if (!f) return;
    try { await formRubrica(await EV.leerRubricaWord(f)); } catch (e) { toast(e.message, 5000); }
  },

  simular() {
    if (!M.all('curriculo', x => x.curso === cursoId).length && !confirm('No hay programaciones cargadas: las unidades saldrán sin título. ¿Seguir?')) return;
    const r = SIM.simular(cursoId, M.iso(new Date()));
    toast('Simulación hecha: ' + r.map(x => `${x.clase} ${x.sesiones}`).join(' · '), 6000); pintar();
  },
  borrarSim() { if (!confirm('¿Borrar todas las sesiones simuladas?')) return; SIM.borrarSimulacion(); toast('Simulación borrada.'); pintar(); },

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
    const volver = IMP.volver || ultima; evSel = IMP.evs[0] || 1; tabClase = 'notas'; IMP = null;
    toast(`Importado: ${nArch} archivos · ${nNuevos} alumnos nuevos · ${nPruebas} pruebas · ${nNotas} notas.`, 6000);
    location.hash = volver ? 'clase/' + encodeURIComponent(volver) : 'clases';
  },

  imprimir() { imprimir(); },
  excel() { const t = ($('#vista h1')?.innerText || 'Cuaderno').trim() + ' · ' + M.iso(new Date()); const n = EX.exportarVista($('#vista'), t); toast(n ? `📊 Excel descargado (${n} ${n === 1 ? 'hoja' : 'hojas'}).` : 'Esta pantalla no tiene tablas: usa ⬇ PDF.'); },
  grupoVer({ clase, g }) { grupoSel[clase] = g || ''; pintar(); },
  unidad({ clase, n, e }) { CU.marcarUnidad(clase, Number(n), e); pintar(); },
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
    const f = await elegirArchivo('.json,application/json'); if (!f) return;
    try { aplicarHorario(JSON.parse(await f.text())); } catch (e) { toast('Archivo no válido: ' + e.message, 4000); }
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
      if (!curso()) { const c = M.all('cursos').sort((a, b) => b.id.localeCompare(a.id))[0]; if (c) { cursoId = c.id; await kvSet('cursoActivo', cursoId); } }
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
  bloquear() { bloquear('Cuaderno bloqueado.'); },
  async descargar() { if (ST.esPC) await ST.descargarCopia(); else if (!(await copiaMovil())) return; ajustes.ultimaDescarga = M.iso(new Date()); await kvSet('ajustes', ajustes); pintar(); },
  async revEntrar() {
    const r = await modal(`<h2>👁 Modo revisión</h2><p class="small">Todo se puede ver y descargar; nada se puede cambiar. Para salir hace falta la contraseña.</p>
      <label class="check"><input type="checkbox" name="ocultar" checked> Ocultar tutoría y atención a la diversidad (datos confidenciales)</label>${botonesModal('Activar')}`, { libre: true });
    if (!r) return; revision = { ocultar: !!r.ocultar }; aplicarRevision(); location.hash = 'hoy'; router(); toast('👁 Modo revisión activado.');
  },
  async borrarTodo() {
    const r = prompt('Esto borra los datos de ESTE dispositivo (no los de OneDrive). Escribe BORRAR para confirmar.');
    if (r !== 'BORRAR') return;
    await ST.borrarLocal(); location.reload();
  },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act="restaurar"]'); if (b && !$('#vista').contains(b)) ACCIONES.restaurar(b.dataset); });

function aplicarCurriculo(cfg) {
  try {
    const n = CU.importarCurriculo(cfg);
    toast(n ? `Programación cargada: ${n} materias.` : 'Ninguna materia coincide con el horario cargado.', 4000);
    pintar();
  } catch (e) { toast(e.message, 5000); }
}

function aplicarHorario(cfg) {
  try {
    const c = importarHorario(cfg);
    cursoId = c; kvSet('cursoActivo', c); M.tocar();
    toast(`Horario ${c} cargado: ${M.all('clases', x => x.curso === c).length} clases.`);
    location.hash = 'hoy'; router();
  } catch (e) { toast(e.message, 5000); }
}

// ---------- Fase 5: tutoría (módulo aparte) ----------
{
  const S = STI.instalar({ CONV: TUT.CONV, h, cabecera, fechaCorta, toast, pintar, elegirArchivo, alumnosDe, nombreAl, gruposCurso, curso });
  Object.assign(VISTAS, S.VISTAS); Object.assign(SECCION, S.SECCION); Object.assign(ACCIONES, S.ACCIONES);
  const T = TUT.instalar({ h, br, cabecera, elegirArchivo, imprimir, fichaStilus: S.fichaAlumno, resumenStilus: S.resumenStilus, fechaCorta, modal, botonesModal, dictarBtn, toast, pintar, router, nombreAl, alumnosDe, statsAlumno, clasesDeAlumno, clasesCurso, gruposCurso, fmt, clsNota });
  const K = CAL.instalar({ tabsInf: v => INF.tabsInformes(v), h, cabecera, fechaCorta, clasesCurso, curso, cursoId: () => cursoId, colorClase, pintar, modal, botonesModal, toast, elegirArchivo });
  Object.assign(VISTAS, K.VISTAS); Object.assign(SECCION, K.SECCION); Object.assign(ACCIONES, K.ACCIONES);
  Object.assign(VISTAS, T.VISTAS); Object.assign(SECCION, T.SECCION); Object.assign(ACCIONES, T.ACCIONES); T.FICHA.confidencial = true; FICHA_EXTRA.push(T.FICHA);
  S.conectar({ importarActa: T.ACCIONES.importarActa });
  const RE = REU.instalar({ h, br, cabecera, fechaCorta, modal, botonesModal, dictarBtn, toast, pintar, curso, elegirArchivo });
  Object.assign(VISTAS, RE.VISTAS); Object.assign(SECCION, RE.SECCION); Object.assign(ACCIONES, RE.ACCIONES); AVISOS_HOY.push(RE.avisosHoy);
  if (T.avisosHoy) AVISOS_HOY.push(T.avisosHoy);
  const SG = SEG.instalar({ tabsInf: v => INF.tabsInformes(v), h, cabecera, fechaCorta, clasesCurso, alumnosClase, statsAlumno, cursoId: () => cursoId, nombreAl, fmt, clsNota, gruposCurso, alumnosDe, pintar });
  Object.assign(VISTAS, SG.VISTAS); Object.assign(SECCION, SG.SECCION); Object.assign(ACCIONES, SG.ACCIONES); AVISOS_HOY.unshift(SG.avisosHoy);
  const IN = INF.instalar({ cursoId: () => cursoId, h, cabecera, fechaCorta, clasesCurso, alumnosClase, clasesDeAlumno, nombreAl, fmt, gruposCurso, alumnosDe, pintar });
  Object.assign(VISTAS, IN.VISTAS); Object.assign(ACCIONES, IN.ACCIONES); IN.FICHA.pestana = '📈 Evolución'; FICHA_EXTRA.push(IN.FICHA);
  const PQ = PAQ.instalar({ h, modal, botonesModal, toast, pintar, elegirArchivo, cursoId: () => cursoId });
  Object.assign(ACCIONES, PQ.ACCIONES); paqTarjeta = PQ.tarjeta;
  const P = COMP.instalar({ h, fmt, clsNota, gTag, nombreAl, alumnosVista, verColores: cl => cl.grupos.length > 1 && !grupoSel[cl.id], clasesDeAlumno, colorClase, pintar });
  Object.assign(TABS_EXTRA_CLASE, P.TAB); Object.assign(RENDER_EXTRA_CLASE, P.RENDER); Object.assign(ACCIONES, P.ACCIONES); P.FICHA.pestana = '🧩 Criterios y competencias'; FICHA_EXTRA.splice(1, 0, P.FICHA);
  const XP = EXP.instalar({ h, br, cabecera, fechaCorta, modal, botonesModal, toast, pintar, nombreAl, fmt, clsNota, clasesDeAlumno, alumnosClase, statsAlumno, curso });
  Object.assign(VISTAS, XP.VISTAS); Object.assign(SECCION, XP.SECCION); Object.assign(ACCIONES, XP.ACCIONES); XP.FICHA.confidencial = true; FICHA_EXTRA.push(XP.FICHA);
  const DC = DOC.instalar({ tabsInf: v => INF.tabsInformes(v), h, br, cabecera, fechaCorta, modal, botonesModal, dictarBtn, toast, pintar, nombreAl, fmt, clsNota, clasesCurso, alumnosClase, gruposCurso, alumnosDe, curso });
  Object.assign(VISTAS, DC.VISTAS); Object.assign(SECCION, DC.SECCION); Object.assign(ACCIONES, DC.ACCIONES); FICHA_EXTRA.push(DC.FICHA); AVISOS_HOY.push(DC.avisosHoy); pendTarjeta = DC.tarjetaClases;
  const PV = PRIV.instalar({ h, cabecera, fechaCorta, modal, botonesModal, toast, pintar, curso, cursoId: () => cursoId, bloqueoMin: () => ajustes.bloqueoMin,
    activarCurso: async c => { cursoId = c; await kvSet('cursoActivo', c); },
    copiaAntes: async () => { if (ST.esPC && ST.estado.permiso === 'granted') await ST.guardarAhora({ forzarCopia: true }); else await copiaMovil(); } });
  Object.assign(VISTAS, PV.VISTAS); Object.assign(SECCION, PV.SECCION); Object.assign(ACCIONES, PV.ACCIONES); privTarjeta = PV.tarjeta;
  const IC = INC.instalar({ h, modal, botonesModal, dictarBtn, toast, pintar, nombreAl, fechaCorta, curso });
  Object.assign(ACCIONES, IC.ACCIONES); FICHA_EXTRA.push(IC.FICHA);
}

// ======================================================================
// Arranque
// ======================================================================
(async () => {
  $('#version').textContent = VERSION;
  ajustes = { ...ajustes, ...((await kvGet('ajustes')) || {}) };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
    // Si llega una versión nueva y la app aún está bloqueada (sin datos abiertos), recargar para usarla.
    let recargado = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargado && !C.unlocked()) { recargado = true; location.reload(); } });
  }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  await ST.initCarpeta();
  await pantallaBloqueo();
})();

// Para pruebas en consola (sin datos sensibles expuestos fuera de la sesión)
window.__cuaderno = { M, ST, C, router, ACCIONES };
