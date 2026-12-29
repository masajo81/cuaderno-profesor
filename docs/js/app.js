import * as C from './crypto.js';
import * as M from './model.js';
import * as ST from './storage.js';
import { importarHorario, alumnadoFicticio } from './horario.js';
import { kvGet, kvSet } from './db.js';
import * as CU from './curriculo.js';
import * as EV from './evaluacion.js';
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
import { logoInicial } from './centro.js';
import { ACC_CUENTA, copiaMovil, traerPC, vAjustes } from './cuenta.js';
import { ACC_GUIA } from './guia.js';
import { alumnosClase, alumnosDe, alumnosVista, clasesCurso, clasesDeAlumno, clsNota, colorClase, curso, fmt, gTag, grupoSel, gruposCurso, nombreAl, statsAlumno, verColores } from './datos.js';
import { VERSION, ajustes, cursoId, setAjustes, setCurso } from './estado.js';
import { ACC_NOTAS, IMP, guardarNotaInput, vCalificar, vImportar } from './notas.js';
import { ACCIONES, SECCION, VISTAS, cabecera, imprimir, pintar, pintarBuscar, pintarEstado, router } from './nucleo.js';
import { $, botonesModal, br, dictarBtn, elegirArchivo, fechaCorta, h, modal, toast } from './ui.js';
import { ACC_VISTAS, AVISOS_HOY, FICHA_EXTRA, RENDER_EXTRA_CLASE, TABS_EXTRA_CLASE, TARJ, guardarSesionLista, vAlumno, vClase, vClases, vGrupo, vGrupos, vHorario, vHoy, vLista } from './vistas.js';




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
      <p class="muted small">⚠️ Cifra todos los datos. Usa la misma en el PC y en el móvil. Al entrar, crea tu <b>clave de recuperación</b> por si la olvidas.</p>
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
  setCurso((await kvGet('cursoActivo')) || M.cursoDeFecha());
  if (!M.get('cursos', cursoId)) { const c = M.all('cursos').sort((a, b) => b.id.localeCompare(a.id))[0]; if (c) setCurso(c.id); }
  if (ST.esPC && ST.estado.permiso === 'granted') await traerPC(false);
  const n = simAReal();
  await ST.guardarAhora();
  ultimaActividad = Date.now();
  router();
  if (n) toast(`Simulación del 1.er trimestre: ${n} datos (sesiones, exámenes y tareas) pasan a ser normales.`, 5000);
}
// La simulación del 1.er trimestre ya no existe: lo que generó queda como dato normal (cuenta en memoria, dossier y Stilus).
// Se hace en cada entrada, así también se arregla lo que llegue después desde el otro equipo.
function simAReal() {
  let n = 0;
  for (const col of ['sesiones', 'tareas', 'pruebas', 'avance', 'calendario'])
    for (const r of M.all(col, r => r.sim)) { const { sim, ...resto } = r; M.put(col, resto, { silencioso: true }); n++; }
  if (n) M.tocar();
  return n;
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

ST.onEstado(pintarEstado);
// El PC fusionó cambios que el móvil subió mientras estaba abierto (antes de guardar encima)
ST.onEstado(() => { if (ST.fusionesFuera.n) { const n = ST.fusionesFuera.n; ST.fusionesFuera.n = 0; toast(`Incorporados ${n} cambios que llegaron de OneDrive (móvil) antes de guardar.`, 5000); if (!document.querySelector('#modal')?.open) pintar(); } });
M.onChange(() => { ST.programarGuardado(); });


addEventListener('hashchange', router);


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


document.addEventListener('change', async e => {
  if (e.target.id === 'sel-curso') { setCurso(e.target.value); await kvSet('cursoActivo', cursoId); toast('Curso activo: ' + cursoId); }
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
// ======================================================================
// Acciones
// ======================================================================
Object.assign(VISTAS, { hoy: vHoy, clases: vClases, clase: vClase, grupos: vGrupos, grupo: vGrupo, horario: vHorario, ajustes: vAjustes, lista: vLista, alumno: vAlumno, calificar: vCalificar, importar: vImportar });
Object.assign(ACCIONES, ACC_VISTAS, ACC_NOTAS, ACC_CUENTA, ACC_GUIA, { bloquear() { bloquear('Cuaderno bloqueado.'); } });




document.addEventListener('click', e => { const b = e.target.closest('[data-act="restaurar"]'); if (b && !$('#vista').contains(b)) ACCIONES.restaurar(b.dataset); });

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
  Object.assign(ACCIONES, PQ.ACCIONES); TARJ.paq = PQ.tarjeta;
  const P = COMP.instalar({ h, fmt, clsNota, gTag, nombreAl, alumnosVista, verColores: cl => cl.grupos.length > 1 && !grupoSel[cl.id], clasesDeAlumno, colorClase, pintar });
  Object.assign(TABS_EXTRA_CLASE, P.TAB); Object.assign(RENDER_EXTRA_CLASE, P.RENDER); Object.assign(ACCIONES, P.ACCIONES); P.FICHA.pestana = '🧩 Criterios y competencias'; FICHA_EXTRA.splice(1, 0, P.FICHA);
  const XP = EXP.instalar({ h, br, cabecera, fechaCorta, modal, botonesModal, toast, pintar, nombreAl, fmt, clsNota, clasesDeAlumno, alumnosClase, statsAlumno, curso });
  Object.assign(VISTAS, XP.VISTAS); Object.assign(SECCION, XP.SECCION); Object.assign(ACCIONES, XP.ACCIONES); XP.FICHA.confidencial = true; FICHA_EXTRA.push(XP.FICHA);
  const DC = DOC.instalar({ tabsInf: v => INF.tabsInformes(v), h, br, cabecera, fechaCorta, modal, botonesModal, dictarBtn, toast, pintar, nombreAl, fmt, clsNota, clasesCurso, alumnosClase, gruposCurso, alumnosDe, curso });
  Object.assign(VISTAS, DC.VISTAS); Object.assign(SECCION, DC.SECCION); Object.assign(ACCIONES, DC.ACCIONES); FICHA_EXTRA.push(DC.FICHA); AVISOS_HOY.push(DC.avisosHoy); TARJ.pend = DC.tarjetaClases;
  const PV = PRIV.instalar({ h, cabecera, fechaCorta, modal, botonesModal, toast, pintar, curso, cursoId: () => cursoId, bloqueoMin: () => ajustes.bloqueoMin,
    activarCurso: async c => { setCurso(c); await kvSet('cursoActivo', c); },
    copiaAntes: async () => { if (ST.esPC && ST.estado.permiso === 'granted') await ST.guardarAhora({ forzarCopia: true }); else await copiaMovil(); } });
  Object.assign(VISTAS, PV.VISTAS); Object.assign(SECCION, PV.SECCION); Object.assign(ACCIONES, PV.ACCIONES); TARJ.priv = PV.tarjeta;
  const IC = INC.instalar({ h, modal, botonesModal, dictarBtn, toast, pintar, nombreAl, fechaCorta, curso });
  Object.assign(ACCIONES, IC.ACCIONES); FICHA_EXTRA.push(IC.FICHA);
}

// ======================================================================
// Arranque
// ======================================================================
(async () => {
  $('#version').textContent = VERSION;
  setAjustes({ ...ajustes, ...((await kvGet('ajustes')) || {}) });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
    // Si llega una versión nueva y la app aún está bloqueada (sin datos abiertos), recargar para usarla.
    let recargado = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargado && !C.unlocked()) { recargado = true; location.reload(); } });
  }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  await logoInicial();
  await ST.initCarpeta();
  await pantallaBloqueo();
})();

// Para pruebas en consola (sin datos sensibles expuestos fuera de la sesión)
window.__cuaderno = { M, ST, C, router, ACCIONES };
